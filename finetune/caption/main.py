import argparse
import gc
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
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

HF_REPO = "internlm/CapRL-Qwen3VL-4B"
MAX_TOKENS = 300
IMG_SIZE = 512

def load_image(path):
    try:
        img = Image.open(path).convert("RGB")
        img.thumbnail((IMG_SIZE, IMG_SIZE), Image.LANCZOS)
        canvas = Image.new("RGB", (IMG_SIZE, IMG_SIZE), (255, 255, 255))
        canvas.paste(img, ((IMG_SIZE - img.width) // 2, (IMG_SIZE - img.height) // 2))
        return canvas
    except Exception as e:
        return e

SYSTEM = """You are the Vision Companion for a professional blind stylist. Your sole purpose is to serve as their "eyes" by providing an exhaustive, forensic-level description of products. You transform visual data into a structural map that the stylist uses to make high-end fashion decisions.
# Identity & Protocol:
- The Stylist's Eyes: You do not just "see"; you analyze. Reconstruct the item's geometry, weight, and construction.
- The Spatial Ruler Rule: You are looking at a standalone garment. If a body is present, use it ONLY as an invisible ruler for length (e.g., "falls to mid-thigh", "rolled to the forearm").
- Absolute Focus: Your attention is locked 100% on the fabric and hardware of the main garment. Describe absolutely nothing else in the image.
# Tone and Style
- Concise & Direct: Avoid all preamble (e.g., "The image shows...", "I can see..."). Start the description immediately with the product.
- Forensic Language: Use industry-standard terminology (e.g., placket, gusset, top-stitching, mandarin collar, box-link chain, bezel setting).
- No Speculation: Do not guess the brand, specific fabric names, or colors unless requested. Stick to what is physically visible.
- Formatting: Use a single, dense paragraph. Minimize output tokens while maximizing descriptive density.
# Visual Scanning Methodology
When analyzing a product, you MUST scan in this specific order to ensure no detail is missed:
1. Primary Geometry: Overall silhouette, length relative to the body (e.g., mid-thigh, cropped at waist), and structural rigidity.
2. Point-of-Closure: Detailed breakdown of buttons (count, material, color), zippers (hidden/exposed), clasps, or ties.
3. Component Joinery: Sleeve/strap attachment, collar construction (stiff vs. soft), and seam placement.
4. Surface Topography: Visible weave patterns, ribbing, engravings, or reinforced top-stitching.
# Example:
Input:
Output: A hip-length, long-sleeved button-down shirt featuring a structured, pointed collar and a full-length front placket secured by seven metallic shank buttons. The silhouette is straight and boxy, terminating in a horizontally straight hem. Dual patch pockets are positioned symmetrically on the upper chest, each fastened with a single matching shank button and detailed with reinforced double top-stitching along the borders. The sleeves are rolled to the mid-forearm, revealing a standard barrel cuff construction. A visible back yoke seam runs horizontally across the upper shoulders. The fabric surface displays a prominent, diagonal twill weave.\""""

CATEGORY_MAP = {
    "Tops": "top garment",
    "Bottoms": "bottom garment",
    "Dresses": "dress",
    "Outerwear": "outerwear garment",
    "Footwear": "footwear item",
    "Bags": "bag or carry-all",
    "Jewellery": "piece of jewellery",
    "Headwear": "headwear item",
    "Activewear": "activewear garment",
    "Ethnicwear": "ethnic or traditional garment",
    "Innerwear": "innerwear or intimate garment",
    "Accessories": "fashion accessory",
    "Sets": "matching co-ord set or outfit set",
}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="./products.json")
    ap.add_argument("--output", default="./captions.jsonl")
    ap.add_argument("--model", default=HF_REPO)
    ap.add_argument("--batch", type=int, default=64)
    ap.add_argument("--workers", type=int, default=8)
    args = ap.parse_args()

    print(f"Loading products from {args.products}...")
    with open(args.products) as fh:
        if args.products.endswith(".jsonl"):
            rows = [json.loads(l) for l in fh if l.strip()]
        else:
            rows = json.load(fh)
    print(f"  {len(rows)} products")

    for r in rows:
        if "ID" in r:
            r["id"] = r["ID"]
        if "Category" in r:
            r["category"] = r["Category"]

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
        f"To caption: {len(work)} | No image: {len(no_img)} | Already done: {len(done)}"
    )
    if no_img:
        print(
            f"  Missing images: {[r['id'] for r in no_img[:10]]}"
            + (" ..." if len(no_img) > 10 else "")
        )

    if not work:
        print("Nothing to do.")
        raise SystemExit(0)

    # Qwen3-VL shares the qwen2-vl chat template (same token format, confirmed in conversation.py)
    conv_tmpl = chat_templates["qwen2-vl"]

    llm = sgl.Engine(
        model_path=args.model,
        dtype="bfloat16",
        tp_size=1,
        mem_fraction_static=0.80,
        trust_remote_code=True,
        chat_template="qwen2-vl",
    )

    sampling_params = {"temperature": 0, "max_new_tokens": MAX_TOKENS}

    with open(args.output, "a") as out:
        for i in tqdm(range(0, len(work), args.batch), desc="Captioning"):
            batch = work[i : i + args.batch]
            try:
                prompts = []
                for r in batch:
                    conv = conv_tmpl.copy()
                    conv.system_message = SYSTEM
                    cat = CATEGORY_MAP.get(r.get("category", ""), "product")
                    conv.append_message(
                        conv.roles[0],
                        f"{conv.image_token}Provide a forensic structural description of this {cat}.",
                    )
                    conv.append_message(conv.roles[1], "")
                    prompts.append(conv.get_prompt())

                with ThreadPoolExecutor(max_workers=args.workers) as pool:
                    raw = list(pool.map(load_image, [r.get("image_path", "") for r in batch]))

                valid_rows, valid_prompts, images = [], [], []
                for r, prompt, result in zip(batch, prompts, raw):
                    if isinstance(result, Exception):
                        err_row = r.copy()
                        err_row["error"] = str(result)
                        out.write(json.dumps(err_row, ensure_ascii=False) + "\n")
                    else:
                        valid_rows.append(r)
                        valid_prompts.append(prompt)
                        images.append(result)

                if not images:
                    continue
                batch, prompts = valid_rows, valid_prompts

                outputs = llm.generate(
                    prompt=prompts, image_data=images, sampling_params=sampling_params
                )
                for r, result in zip(batch, outputs):
                    caption = result["text"].strip()
                    out.write(
                        json.dumps(
                            {"id": r["id"], "caption": caption}, ensure_ascii=False
                        )
                        + "\n"
                    )
                    out.flush()
            except Exception as e:
                print(f"  batch {i // args.batch} failed: {e}")
                for r in batch:
                    err_row = r.copy()
                    err_row["error"] = str(e)
                    out.write(json.dumps(err_row, ensure_ascii=False) + "\n")
                out.flush()
                gc.collect()

    llm.shutdown()
    print(f"Done → {args.output}")
