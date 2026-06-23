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
        "uninstall",
        "-y",
        "nvidia-nccl-cu12",
        "torch",
        "torchvision",
        "torchaudio",
    ],
    check=True,
)

subprocess.run(
    [
        sys.executable,
        "-m",
        "pip",
        "-q",
        "install",
        "sglang[all]",
        "torchvision",
        "torchaudio",
        "tqdm",
        "Pillow",
        "--extra-index-url",
        "https://download.pytorch.org/whl/cu130",
    ],
    check=True,
)

import sglang as sgl
from PIL import Image
from tqdm.auto import tqdm

HF_REPO = "Qwen/Qwen3.5-4B"
MAX_TOKENS = 64

SYSTEM = "You are an expert fashion classifier. Given an image, classify it into exactly one of the following categories: Tops, Bottoms, Dresses, Outerwear, Footwear, Bags, Jewellery, Headwear, Activewear, Ethnicwear, Innerwear, Accessories. Output ONLY the category name."

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--products", default="./products.json")
    ap.add_argument("--output", default="./categories.jsonl")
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

    work = [
        r
        for r in rows
        if r["id"] not in done and Path(r.get("image_path", "")).exists()
    ]
    if not work:
        print("Nothing to do.")
        sys.exit(0)

    print(f"Classifying {len(work)} items...")

    llm = sgl.Engine(
        model_path=args.model,
        dtype="bfloat16",
        tp_size=1,
        mem_fraction_static=0.80,
        trust_remote_code=True,
        log_level="warning",
    )

    sampling_params = {
        "temperature": 0.0,
        "max_new_tokens": MAX_TOKENS,
        "chat_template_kwargs": {"enable_thinking": False},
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
                images = []

                for r in batch:
                    # Load image
                    img = Image.open(r["image_path"]).convert("RGB")

                    # Build conversation using standard OpenAI messages
                    messages = [
                        {"role": "system", "content": SYSTEM},
                        {
                            "role": "user",
                            "content": [
                                {"type": "image"},
                                {
                                    "type": "text",
                                    "text": "What is the fashion category of this item?",
                                },
                            ],
                        },
                    ]

                    prompt = messages
                    prompts.append(prompt)
                    images.append([img])

                outputs = llm.generate(
                    prompts, sampling_params=sampling_params, image_data=images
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
