import base64
import io

import modal
from fastapi import Request

MODEL_ID = "internlm/CapRL-Qwen3VL-4B"
HF_CACHE_DIR = "/root/.cache/huggingface"
hf_cache_vol = modal.Volume.from_name("hf-hub-cache", create_if_missing=True)

app = modal.App("jean")

image = (
    modal.Image.from_registry("lmsysorg/sglang:v0.5.6.post2-cu129-amd64-runtime")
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
# Tone and Style
- Concise & Direct: Avoid all preamble (e.g., "The image shows...", "I can see..."). Start the description immediately with the subject.
- Forensic Language: Use precise anatomical and aesthetic terminology (e.g., monolid, prominent jawline, warm olive undertone, type 4C coily hair, widow's peak).
- No Speculation: Do not guess ethnicity, exact age, or use subjective beauty standards. Stick strictly to what is physically and objectively visible.
- Formatting: Use a single, dense paragraph. Minimize output tokens while maximizing descriptive density.
# Visual Scanning Methodology
When analyzing a person, you MUST scan in this specific order to ensure no detail is missed:
1. Somatic Base: Overall skin tone, visible undertones (warm/cool/neutral), complexion texture (e.g., freckles, vitiligo, clear), and general face shape (e.g., oval, square, heart).
2. Cranial & Hair Topography: Hair length, exact curl pattern/texture (e.g., pin-straight, wavy, tightly coiled), volume, parting, and precise hair color (including highlights or roots).
3. Ocular & Brow Structure: Eye shape (e.g., almond, deep-set, hooded), iris color, brow thickness, and arch geometry.
4. Lower Facial Geometry: Jawline prominence, chin shape, lip fullness, and any visible facial hair.
# Example:
Input:
Output: An individual with a warm olive complexion and a distinct scattering of freckles across the nasal bridge. The face shape is highly angular, defined by a prominent, square jawline and high cheekbones. The hair is thick, dark espresso brown, featuring a type 3B curl pattern, parted down the center and cascading to the collarbones. The eyes are deep-set, almond-shaped, and amber-hued, framed by dense, straight, unarched eyebrows. The lips are naturally full with a defined cupid's bow, and the lower face is entirely clean-shaven."""


@app.cls(
    gpu="L4",
    scaledown_window=120,
    image=image,
    volumes={HF_CACHE_DIR: hf_cache_vol},
    enable_memory_snapshot=True,
    experimental_options={"enable_gpu_snapshot": True},
)
@modal.concurrent(max_inputs=100)
class Captioner:
    @modal.enter(snap=True)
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

            print("Putting SGLang server to sleep (releasing memory)...")
            client.post(
                f"http://127.0.0.1:{self.port}/release_memory_occupation", json={}
            ).raise_for_status()

    @modal.enter(snap=False)
    def wake_up(self):
        import httpx

        print("Waking up SGLang server...")
        with httpx.Client(timeout=180.0) as client:
            client.post(
                f"http://127.0.0.1:{self.port}/resume_memory_occupation", json={}
            ).raise_for_status()

    @modal.fastapi_endpoint(method="POST", requires_proxy_auth=True)
    async def generate(self, req: Request):
        data = await req.json()
        image_url = data.get("image_url")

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

            payload = {
                "model": "default",
                "messages": [
                    {"role": "system", "content": SYSTEM},
                    {
                        "role": "user",
                        "content": [
                            {
                                "type": "text",
                                "text": "Provide a forensic structural description of this person's physical features.",
                            },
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
                "max_tokens": 300,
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
