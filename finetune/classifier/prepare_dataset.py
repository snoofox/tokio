import json
import argparse

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--qdrant", default="qdrant_dump.jsonl", help="The 3GB dump from Qdrant")
    parser.add_argument("--labels", default="clean_labels.jsonl", help="The high-confidence output from Snorlax")
    parser.add_argument("--output", default="vectors.jsonl", help="The output file for train_classifier.py")
    args = parser.parse_args()

    print(f"Loading clean labels from {args.labels}...")
    clean_map = {}
    with open(args.labels) as f:
        for line in f:
            if not line.strip():
                continue
            data = json.loads(line)
            # The ID in your database/JSONL
            pid = str(data.get("id"))
            # The new, accurate category from the VLM
            clean_map[pid] = data.get("suggested_category")
            
    print(f"Loaded {len(clean_map)} clean labels.")
    print(f"Scanning Qdrant dump {args.qdrant} (this might take a minute for 3GB)...")
    
    matches = 0
    with open(args.qdrant) as f_in, open(args.output, "w") as f_out:
        for line in f_in:
            if not line.strip():
                continue
                
            rec = json.loads(line)
            payload = rec.get("payload") or {}
            
            # Qdrant stores your database ID in payload["pid"]
            pid = str(payload.get("pid"))
            
            # If this product is in our perfectly clean >90% dataset
            if pid in clean_map:
                # Overwrite the old garbage category with the new perfect category
                payload["category"] = clean_map[pid]
                
                # Write out exactly what train_classifier.py expects
                # (it only needs the payload and the vector dict)
                out_rec = {
                    "payload": payload,
                    "vector": rec.get("vector")
                }
                f_out.write(json.dumps(out_rec) + "\n")
                matches += 1

    print(f"Done! Wrote {matches} matched vectors to {args.output}")
    print(f"You can now run: python finetune/classifier/train_classifier.py")

if __name__ == "__main__":
    main()
