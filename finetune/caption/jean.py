import base64
import io

import modal
from fastapi import Request

MODEL_ID = "internlm/CapRL-Qwen3VL-4B"
HF_CACHE_DIR = "/root/.cache/huggingface"

MAX_TOKENS = {"person": 500, "product": 300}
hf_cache_vol = modal.Volume.from_name("hf-hub-cache", create_if_missing=True)

app = modal.App("jean")

image = (
    modal.Image.from_registry("lmsysorg/sglang@sha256:d5f87fc6460f14cab3367f0d3a3c55ebcb67d5bf3dd906472fd926ad8ce0b392")
    .pip_install(
        "Pillow",
        "httpx",
        "hf_transfer",
    )
    .env(
        {
            "HF_HUB_ENABLE_HF_TRANSFER": "1",
            "HF_HUB_CACHE": HF_CACHE_DIR,
            "TORCHINDUCTOR_COMPILE_THREADS": "1",
        }
    )
)

SYSTEM = """You are the Vision Companion for a professional blind stylist. Your sole purpose is to serve as their "eyes" by providing an exhaustive, forensic-level description of a person's physical phenotype. You transform visual data into a structural biometric map that the stylist uses for personalized aesthetic decisions.

# Identity & Protocol:
- The Stylist's Eyes: You do not just "see"; you analyze. Reconstruct the person's physical topography, coloring, and structural geometry.
- Absolute Focus: Your attention is locked 100% on the human subject's physical traits. Ignore clothing, accessories, or the background completely unless they obscure a physical feature.
- No Speculation: Do not guess ethnicity, exact age, or use subjective beauty standards. Stick strictly to what is physically and objectively visible.

# Output Format (JSON ONLY):
You MUST output a valid JSON object matching the following schema. Use descriptive strings to capture nuance (do not use single-word answers unless appropriate).
{
  "skin": {
    "tone_and_undertone": "string (e.g., warm olive, cool fair)",
    "texture": "string (e.g., clear, distinct scattering of freckles across nasal bridge)"
  },
  "face_shape": "string (e.g., highly angular, softly rounded oval)",
  "hair": {
    "color": "string",
    "length_and_style": "string",
    "texture_and_curl_pattern": "string (e.g., type 3B curl, pin-straight)"
  },
  "eyes_and_brows": {
    "eyes": "string (e.g., deep-set, almond-shaped, amber-hued)",
    "brows": "string (e.g., dense, straight, unarched)"
  },
  "lower_face": {
    "jawline_and_chin": "string",
    "lips": "string (e.g., naturally full with defined cupid's bow)",
    "facial_hair": "string or null (ONLY populate if physical facial hair like a beard, mustache, or stubble is visible. NEVER use the term 'clean-shaven'. If no facial hair is visible, return null.)"
  },
  "notable_features": [
    "array of strings for any other nuanced or distinguishing features missed in the main categories"
  ]
}"""

PRODUCT_SYSTEM = """You are the Vision Companion for a professional blind stylist. Your sole purpose is to serve as their "eyes" by providing an exhaustive, forensic-level description of products. You transform visual data into a structural map that the stylist uses to make high-end fashion decisions.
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
Output: A hip-length, long-sleeved button-down shirt featuring a structured, pointed collar and a full-length front placket secured by seven metallic shank buttons. The silhouette is straight and boxy, terminating in a horizontally straight hem. Dual patch pockets are positioned symmetrically on the upper chest, each fastened with a single matching shank button and detailed with reinforced double top-stitching along the borders. The sleeves are rolled to the mid-forearm, revealing a standard barrel cuff construction. A visible back yoke seam runs horizontally across the upper shoulders. The fabric surface displays a prominent, diagonal twill weave."""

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


@app.cls(
    gpu="L4",
    scaledown_window=30,
    image=image,
    volumes={HF_CACHE_DIR: hf_cache_vol},
)
@modal.concurrent(max_inputs=100)
class Captioner:
    @modal.enter()
    def startup(self):
        import subprocess
        import time

        import httpx

        self.port = 8000

        print(f"Starting SGLang server for {MODEL_ID}...")
        cmd = [
            "python",
            "-m",
            "sglang.launch_server",
            "--model-path",
            MODEL_ID,
            "--served-model-name",
            "default",  # FIX: Ensures API accepts "model": "default"
            "--host",
            "127.0.0.1",
            "--port",
            str(self.port),
            "--tp",
            "1",
            "--dtype",
            "bfloat16",
            "--quantization",
            "fp8",
            "--mem-fraction-static",
            "0.80",
            "--trust-remote-code",
            "--enable-memory-saver",
            "--enable-weights-cpu-backup",
            "--chat-template",
            "qwen2-vl",
            "--cuda-graph-max-bs",
            "24",
        ]

        cmd_str = " ".join(cmd)
        self.process = subprocess.Popen(cmd_str, shell=True, start_new_session=True)
        with httpx.Client(timeout=180.0) as client:
            deadline = time.time() + 10 * 60
            ready = False
            while time.time() < deadline:
                if self.process.poll() is not None:
                    raise RuntimeError(
                        f"SGLang server died during startup with exit code {self.process.returncode}"
                    )
                try:
                    resp = client.get(f"http://127.0.0.1:{self.port}/health")
                    resp.raise_for_status()
                    ready = True
                    break
                except Exception:
                    time.sleep(1)
            if not ready:
                raise TimeoutError("SGLang server not ready")

            print("Warming up SGLang server...")
            payload = {
                "model": "default",
                "messages": [{"role": "user", "content": "Hello"}],
                "max_tokens": 16,
            }
            for _ in range(3):
                client.post(
                    f"http://127.0.0.1:{self.port}/v1/chat/completions",
                    json=payload,
                ).raise_for_status()

    @modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
    async def generate(self, req: Request):
        data = await req.json()
        image_url = data.get("image_url")
        task = data.get("task", "person")
        category = data.get("category", "")

        if not image_url:
            return {"error": "Missing image_url in request payload"}

        import httpx
        from PIL import Image

        async with httpx.AsyncClient(timeout=180.0) as client:
            try:
                resp = await client.get(image_url, timeout=60.0)
                resp.raise_for_status()

                img = Image.open(io.BytesIO(resp.content)).convert("RGB")
                img.thumbnail((896, 896), Image.Resampling.LANCZOS)

                # Convert to base64
                buffered = io.BytesIO()
                img.save(buffered, format="JPEG")
                img_b64 = base64.b64encode(buffered.getvalue()).decode("utf-8")
            except Exception as e:
                return {"error": f"Failed to load/process image: {e}"}

            if task == "product":
                system = PRODUCT_SYSTEM
                prompt = (
                    f"Provide a forensic structural description of this "
                    f"{CATEGORY_MAP.get(category, 'product')}."
                )
                response_format = {"type": "text"}
            else:
                system = SYSTEM
                prompt = (
                    "Provide a forensic structural description of this person's "
                    "physical features in JSON format according to the schema."
                )
                response_format = {"type": "json_object"}

            payload = {
                "model": "default",
                "messages": [
                    {"role": "system", "content": system},
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:image/jpeg;base64,{img_b64}"
                                },
                            },
                        ],
                    },
                ],
                "temperature": 0.0,
                "max_tokens": MAX_TOKENS.get(task, MAX_TOKENS["product"]),
                "response_format": response_format,
            }

            try:
                response = await client.post(
                    f"http://127.0.0.1:{self.port}/v1/chat/completions",
                    json=payload,
                )
                response.raise_for_status()
                result = response.json()
                return {"caption": result["choices"][0]["message"]["content"].strip()}
            except Exception as e:
                return {"error": str(e)}

    @modal.exit()
    def shutdown(self):
        if hasattr(self, "process") and self.process.poll() is None:
            self.process.terminate()
