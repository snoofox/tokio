import argparse
import subprocess

QUERY = """
COPY (
    SELECT json_build_object(
        'vector', json_build_object(
            'img', (SELECT array_agg(v) FROM unnest(img_embedding::real[]) v),
            'txt', (SELECT array_agg(v) FROM unnest(txt_embedding::real[]) v)
        ),
        'payload', json_build_object(
            'id',       id,
            'category', category,
            'gender',   gender
        )
    )
    FROM products
    WHERE embedded_at IS NOT NULL
      AND img_embedding IS NOT NULL
      AND txt_embedding IS NOT NULL
      AND deleted_at  IS NULL
) TO STDOUT;
"""


def main():
    parser = argparse.ArgumentParser(
        description="Dump product vectors to vectors.jsonl"
    )
    parser.add_argument("--tool", "-t", required=True, choices=["podman", "docker"])
    parser.add_argument("--container", "-c", required=True, help="Container name/ID")
    parser.add_argument("--user", "-U", required=True, help="Postgres username")
    parser.add_argument("--db", "-d", required=True, help="Postgres database name")
    parser.add_argument(
        "--out",
        "-o",
        default="classifier/vectors.jsonl",
        help="Output file (default: classifier/vectors.jsonl)",
    )
    parser.add_argument(
        "--limit", "-l", type=int, default=None, help="Max rows (default: all)"
    )
    args = parser.parse_args()

    query = QUERY.rstrip()
    if args.limit:
        # Inject LIMIT before the closing paren of the subquery
        query = query.replace(
            "AND deleted_at  IS NULL",
            f"AND deleted_at  IS NULL\n      LIMIT {args.limit}",
        )

    result = subprocess.run(
        [
            args.tool,
            "exec",
            "-i",
            args.container,
            "psql",
            "-U",
            args.user,
            "-d",
            args.db,
            "-t",
            "-A",
            "-c",
            query,
        ],
        capture_output=True,
        text=True,
    )

    if result.returncode != 0:
        print(f"Error: {result.stderr}")
        return

    rows = [l for l in result.stdout.splitlines() if l.strip()]
    with open(args.out, "w") as f:
        for row in rows:
            f.write(row + "\n")

    print(f"✅ Wrote {len(rows)} rows to {args.out}")


if __name__ == "__main__":
    main()
