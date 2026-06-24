import argparse
import gc
import json
import subprocess
import sys
from pathlib import Path

subprocess.run(
    [
        sys.executable,
        "-m",
        "pip",
        "-q",
        "install",
        "sglang[all]",
        "tqdm",
        "Pillow",
    ],
    check=True,
)

import sglang as sgl
from PIL import Image
from sglang.srt.parser.conversation import chat_templates
from tqdm.auto import tqdm

HF_REPO = "Qwen/Qwen3-VL-4B-Instruct"
MAX_TOKENS = 16
IMG_SIZE = 512

SYSTEM = """You are a strict fashion product classifier for an e-commerce database.

TASK: Look at the image and classify the item into exactly one of three categories.

RULE 1 — OUTPUT FORMAT: You MUST output exactly one word: "Accessories", "Jewellery", or "Uncategorized". No punctuation, no explanation, no other text. Any other output is a failure.

RULE 2 — Jewellery: Label as "Jewellery" if the item is a piece of jewellery worn on the body. This includes:
- Rings, necklaces, bracelets, anklets, chains
- Earrings, ear cuffs, studs
- Brooches, pendants, charms
- Body jewellery

RULE 3 — Accessories: Label as "Accessories" if the item is wearable or personally carried but is NOT jewellery. This includes:
- Bags, purses, wallets, backpacks
- Hats, caps, headbands, scarves, hair accessories
- Belts, ties, pocket squares
- Sunglasses, watches
- Socks, gloves, mittens
- Any clothing item that doesn't clearly fit another category

RULE 4 — Uncategorized: Label as "Uncategorized" if the item is NOT wearable and NOT a personal carry item. This includes:
- Home decor (vases, candles, wall art, cushions, figurines)
- Furniture or household items
- Food or beverages
- Electronics or gadgets
- Toys or stationery
- Any object a person would not wear or carry on their body

RULE 5 — When in doubt: If you are unsure, label it "Uncategorized"."""

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", default="./accessories.jsonl")
    ap.add_argument("--output", default="./output.jsonl")
    ap.add_argument("--model", default=HF_REPO)
    ap.add_argument("--batch", type=int, default=256)
    args = ap.parse_args()

    print(f"Loading items from {args.input}...")
    with open(args.input) as fh:
        rows = [json.loads(l) for l in fh if l.strip()]

    for r in rows:
        if "ID" in r:
            r["id"] = r["ID"]

    done: set[str] = set()
    if Path(args.output).exists():
        with open(args.output) as fh:
            for line in fh:
                try:
                    done.add(json.loads(line)["id"])
                except Exception:
                    pass
        print(f"Resuming — {len(done)} already done")

    work, no_img = [], []
    for r in rows:
        if r["id"] in done:
            continue
        img = Path(r.get("image_path", ""))
        if img.exists() and img.stat().st_size > 512:
            work.append(r)
        else:
            no_img.append(r)

    print(
        f"To audit: {len(work)} | No image: {len(no_img)} | Already done: {len(done)}"
    )
    if no_img:
        print(
            f"  Missing images: {[r['id'] for r in no_img[:10]]}"
            + (" ..." if len(no_img) > 10 else "")
        )

    if not work:
        print("Nothing to do.")
        raise SystemExit(0)

    conv_tmpl = chat_templates["qwen2-vl"]

    llm = sgl.Engine(
        model_path=args.model,
        dtype="bfloat16",
        tp_size=1,
        mem_fraction_static=0.80,
        trust_remote_code=True,
        log_level="warning",
        chat_template="qwen2-vl",
    )

    sampling_params = {"temperature": 0.0, "max_new_tokens": MAX_TOKENS}

    def parse_label(text: str) -> str:
        text = text.strip()
        if "Uncategorized" in text:
            return "Uncategorized"
        if "Jewellery" in text:
            return "Jewellery"
        if "Accessories" in text:
            return "Accessories"
        return "Uncategorized"

    with open(args.output, "a") as out:
        for i in tqdm(range(0, len(work), args.batch), desc="Auditing"):
            batch = work[i : i + args.batch]
            try:
                prompts = []
                for r in batch:
                    conv = conv_tmpl.copy()
                    conv.system_message = SYSTEM
                    conv.append_message(
                        conv.roles[0],
                        f"{conv.image_token}Is this something a human can wear?",
                    )
                    conv.append_message(conv.roles[1], "")
                    prompts.append(conv.get_prompt())

                images = []
                for r in batch:
                    img = Image.open(r["image_path"]).convert("RGB")
                    img.thumbnail((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
                    canvas = Image.new("RGB", (IMG_SIZE, IMG_SIZE), (255, 255, 255))
                    canvas.paste(
                        img, ((IMG_SIZE - img.width) // 2, (IMG_SIZE - img.height) // 2)
                    )
                    images.append(canvas)

                outputs = llm.generate(
                    prompt=prompts, sampling_params=sampling_params, image_data=images
                )

                for r, result in zip(batch, outputs):
                    label = parse_label(result["text"])
                    out.write(
                        json.dumps({"id": r["id"], "category": label}, ensure_ascii=False)
                        + "\n"
                    )
                out.flush()

            except Exception as e:
                print(f"  batch {i // args.batch} failed: {e}")
                for r in batch:
                    out.write(json.dumps({"id": r["id"], "error": str(e)}) + "\n")
                out.flush()
                gc.collect()

    llm.shutdown()
    print(f"Done → {args.output}")
