import argparse
import subprocess
import json
import os

TABLES = ["users", "stores", "products"]

def export_json(args):
    print(f"Exporting up to {args.limit if args.limit else 'ALL'} rows to JSON...")
    data = {}
    
    for table in TABLES:
        where_clause = " WHERE status = 'Published' AND category != 'Uncategorized'" if table == "products" else ""
        limit_clause = f" LIMIT {args.limit}" if args.limit else ""
        query = f"SELECT json_agg(t) FROM (SELECT * FROM {table}{where_clause}{limit_clause}) t;"
        
        result = subprocess.run([
            args.tool, "exec", "-i", args.container,
            "psql", "-U", args.user, "-d", args.db,
            "-t", "-A", "-c", query
        ], capture_output=True, text=True)
        
        if result.returncode != 0:
            print(f"Error exporting {table}: {result.stderr}")
            continue
            
        output = result.stdout.strip()
        if output and output != "[]":
            try:
                data[table] = json.loads(output)
            except Exception as e:
                print(f"Failed to parse JSON for {table}: {e}")
                
    with open("data.json", "w") as f:
        json.dump(data, f, indent=2)
    print("✅ JSON Export complete: data.json")

def restore_json(args):
    if not os.path.exists("data.json"):
        print("❌ data.json not found!")
        return

    with open("data.json", "r") as f:
        data = json.load(f)

    sql_statements = ["SET session_replication_role = 'replica';"]
    
    BATCH_SIZE = 1000
    
    for table in TABLES:
        rows = data.get(table, [])
        if not rows:
            continue
            
        # Ignore generated/virtual columns that cannot (or should not) be inserted
        IGNORE_COLUMNS = {"fts_document"}
            
        all_columns = list(rows[0].keys())
        columns = [c for c in all_columns if c not in IGNORE_COLUMNS]
        cols_str = ", ".join(f'"{c}"' for c in columns)
        
        update_cols = [c for c in columns if c.lower() != "id"]
        if update_cols:
            update_str = ", ".join(f'"{c}" = EXCLUDED."{c}"' for c in update_cols)
            conflict_clause = f"ON CONFLICT (id) DO UPDATE SET {update_str}"
        else:
            conflict_clause = "ON CONFLICT (id) DO NOTHING"
            
        for i in range(0, len(rows), BATCH_SIZE):
            batch = rows[i:i + BATCH_SIZE]
            val_rows = []
            for row in batch:
                vals = []
                for col in columns:
                    val = row[col]
                    if val is None:
                        vals.append("NULL")
                    elif isinstance(val, (dict, list)):
                        clean_val = json.dumps(val).replace("'", "''")
                        vals.append(f"'{clean_val}'")
                    elif isinstance(val, str):
                        clean_val = val.replace("'", "''")
                        vals.append(f"'{clean_val}'")
                    else:
                        vals.append(str(val))
                val_rows.append("(" + ", ".join(vals) + ")")
            
            batch_vals_str = ",\n".join(val_rows)
            sql_statements.append(f"INSERT INTO {table} ({cols_str}) VALUES\n{batch_vals_str}\n{conflict_clause};")
            
    if not sql_statements or len(sql_statements) <= 1:
        print("No data to restore.")
        return
        
    print("Injecting JSON data back into Postgres...")
    
    CHUNK_SIZE = 5  # 5,000 rows per execution
    has_errors = False
    
    # Exclude initial SET session_replication_role statement when slicing
    statements_to_run = sql_statements[1:]
    for i in range(0, len(statements_to_run), CHUNK_SIZE):
        chunk = ["SET session_replication_role = 'replica';"] + statements_to_run[i:i + CHUNK_SIZE]
        sql_script = "\n".join(chunk)
        
        result = subprocess.run([
            args.tool, "exec", "-i", args.container,
            "psql", "-U", args.user, "-d", args.db
        ], input=sql_script, text=True, capture_output=True)
        
        if result.returncode != 0:
            print(f"❌ Restore had errors on batch {i//CHUNK_SIZE + 1}:\n{result.stderr}")
            has_errors = True
            
    if not has_errors:
        print("✅ Restore complete.")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Export/Restore JSON data from Postgres in Docker/Podman")
    parser.add_argument("action", choices=["export", "restore"], help="Action to perform")
    parser.add_argument("--tool", "-t", required=True, choices=["podman", "docker"], help="Container CLI")
    parser.add_argument("--container", "-c", required=True, help="Container Name/ID")
    parser.add_argument("--user", "-U", required=True, help="Postgres Username")
    parser.add_argument("--db", "-d", required=True, help="Postgres Database Name")
    parser.add_argument("--limit", "-l", type=int, default=None, help="Max rows to export per table (default: all)")
    
    args = parser.parse_args()
    
    if args.action == "restore":
        restore_json(args)
    else:
        export_json(args)
