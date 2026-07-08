import argparse
import subprocess
import json
import os

TABLES = ["users", "stores", "products"]

def export_json(args):
    print(f"Exporting up to {args.limit if args.limit else 'ALL'} rows to JSON...")
    data = {}
    
    for table in TABLES:
        limit_clause = f"LIMIT {args.limit}" if args.limit else ""
        query = f"SELECT json_agg(t) FROM (SELECT * FROM {table} {limit_clause}) t;"
        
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

    sql_statements = []
    
    for table in TABLES:
        rows = data.get(table, [])
        if not rows:
            continue
            
        # Ignore generated/virtual columns that cannot (or should not) be inserted
        IGNORE_COLUMNS = {"fts_document"}
            
        all_columns = list(rows[0].keys())
        columns = [c for c in all_columns if c not in IGNORE_COLUMNS]
        cols_str = ", ".join(f'"{c}"' for c in columns)
        
        for row in rows:
            vals = []
            for col in columns:
                val = row[col]
                if val is None:
                    vals.append("NULL")
                elif isinstance(val, (dict, list)):
                    # Dump lists/dicts as strings so Postgres can parse them into jsonb/vectors
                    clean_val = json.dumps(val).replace("'", "''")
                    vals.append(f"'{clean_val}'")
                elif isinstance(val, str):
                    # Escape single quotes in strings
                    clean_val = val.replace("'", "''")
                    vals.append(f"'{clean_val}'")
                else:
                    vals.append(str(val))
            
            vals_str = ", ".join(vals)
            # DO NOTHING prevents crashes on duplicate keys
            sql_statements.append(f"INSERT INTO {table} ({cols_str}) VALUES ({vals_str}) ON CONFLICT DO NOTHING;")
            
    if not sql_statements:
        print("No data to restore.")
        return
        
    sql_script = "\n".join(sql_statements)
    
    print("Injecting JSON data back into Postgres...")
    result = subprocess.run([
        args.tool, "exec", "-i", args.container,
        "psql", "-U", args.user, "-d", args.db
    ], input=sql_script, text=True, capture_output=True)
    
    if result.returncode == 0:
        print("✅ Restore complete.")
    else:
        print(f"❌ Restore had errors:\n{result.stderr}")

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
