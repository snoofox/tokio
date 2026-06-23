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
MAX_TOKENS = 64
IMG_SIZE = 512

SYSTEM = "You are an expert fashion classifier. Given an image, classify it into exactly one of the following categories: Tops, Bottoms, Dresses, Outerwear, Footwear, Bags, Jewellery, Headwear, Activewear, Ethnicwear, Innerwear, Accessories. Output ONLY the category name."

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="./products.json")
    ap.add_argument("--output", default="./categories.jsonl")
    ap.add_argument("--img-dir", default="images")
    ap.add_argument("--model", default=HF_REPO)
    ap.add_argument("--batch", type=int, default=32)
    args = ap.parse_args()

    print(f"Loading products from {args.products}...")
    with open(args.products) as fh:
        rows = (
            [json.loads(l) for l in fh if l.strip()]
            if args.products.endswith(".jsonl")
            else json.load(fh)
        )

    for r in rows:
        if "ID" in r:
            r["id"] = r["ID"]

    done = set()
    if Path(args.output).exists():
        with open(args.output) as fh:
            for line in fh:
                try:
                    done.add(json.loads(line)["id"])
                except Exception:
                    pass

    work, no_img = [], []
    for r in rows:
        if r["id"] in done:
            continue
        if "image_path" not in r:
            safe_id = str(r["id"]).replace("/", "_").replace(":", "_")
            r["image_path"] = str(Path(args.img_dir) / f"{safe_id}.jpg")
        img = Path(r["image_path"])
        if img.exists() and img.stat().st_size > 512:
            work.append(r)
        else:
            no_img.append(r)

    print(
        f"To classify: {len(work)} | No image: {len(no_img)} | Already done: {len(done)}"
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

    sampling_params = {
        "temperature": 0.0,
        "max_new_tokens": MAX_TOKENS,
    }

    def extract_category(text):
        """Clean up the model output."""
        text = text.strip()
        for cat in [
            "Tops",
            "Bottoms",
            "Dresses",
            "Outerwear",
            "Footwear",
            "Bags",
            "Jewellery",
            "Headwear",
            "Activewear",
            "Ethnicwear",
            "Innerwear",
            "Accessories",
        ]:
            if cat in text:
                return cat
        return text.split()[0] if text else "Unknown"

    with open(args.output, "a") as out:
        for i in tqdm(range(0, len(work), args.batch), desc="Classifying"):
            batch = work[i : i + args.batch]
            try:
                prompts = []
                for r in batch:
                    conv = conv_tmpl.copy()
                    conv.system_message = SYSTEM
                    conv.append_message(
                        conv.roles[0],
                        f"{conv.image_token}What is the fashion category of this item?",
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
                    category = extract_category(result["text"])
                    out.write(
                        json.dumps(
                            {"id": r["id"], "category": category}, ensure_ascii=False
                        )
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
