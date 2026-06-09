import base64
import signal
import threading
import types
from io import BytesIO
from multiprocessing.synchronize import Event as MpEvent

import msgpack
import numpy as np
import onnxruntime as ort
import open_clip
import zmq
from config import CLIP_MODEL, INFERENCE_ZMQ_ADDR, ORT_THREADS, setup_logger
from huggingface_hub import hf_hub_download
from PIL import Image
from utils import _norm

log = setup_logger(__name__)


def main(
    ready_event: threading.Event | MpEvent | None = None,
    shutdown_event: threading.Event | MpEvent | None = None,
) -> None:
    vision_model_path = hf_hub_download(
        repo_id="Marqo/marqo-fashionCLIP", filename="onnx/vision_model.onnx"
    )
    text_model_path = hf_hub_download(
        repo_id="Marqo/marqo-fashionCLIP", filename="onnx/text_model.onnx"
    )

    log.info("Loading ONNX sessions...")
    _sess_opts = ort.SessionOptions()
    _sess_opts.inter_op_num_threads = ORT_THREADS
    _sess_opts.intra_op_num_threads = ORT_THREADS
    _sess_opts.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL

    vision_sess = ort.InferenceSession(
        vision_model_path, sess_options=_sess_opts, providers=["CPUExecutionProvider"]
    )
    text_sess = ort.InferenceSession(
        text_model_path, sess_options=_sess_opts, providers=["CPUExecutionProvider"]
    )

    _vision_inputs = [i.name for i in vision_sess.get_inputs()]
    _text_inputs = [i.name for i in text_sess.get_inputs()]

    log.info("Loading tokenizer and preprocessor...")
    tokenizer = open_clip.get_tokenizer(CLIP_MODEL)
    _, _, preprocess_fn = open_clip.create_model_and_transforms(CLIP_MODEL)

    def vectorize_text(txt: str) -> list[float]:
        tokens = tokenizer([txt]).numpy().astype(np.int64)
        vec = text_sess.run(None, {_text_inputs[0]: tokens})[0][0]  # type: ignore
        return _norm(vec)

    def vectorize_image(img: Image.Image) -> list[float]:
        tensor = preprocess_fn(img).unsqueeze(0).numpy().astype(np.float32)  # type: ignore
        vec = vision_sess.run(None, {_vision_inputs[0]: tensor})[0][0]  # type: ignore
        return _norm(vec)

    log.info(f"Binding ZMQ ROUTER to {INFERENCE_ZMQ_ADDR}...")
    ctx = zmq.Context()
    sock = ctx.socket(zmq.ROUTER)
    sock.bind(INFERENCE_ZMQ_ADDR)

    if ready_event:
        ready_event.set()

    log.info("Inference service ready")

    poller = zmq.Poller()
    poller.register(sock, zmq.POLLIN)

    # Allow standalone run to shutdown cleanly
    standalone_shutdown = False
    if shutdown_event is None:

        def handle_sig(sig: int, frame: types.FrameType | None) -> None:
            nonlocal standalone_shutdown
            standalone_shutdown = True

        signal.signal(signal.SIGINT, handle_sig)
        signal.signal(signal.SIGTERM, handle_sig)

    while True:
        if shutdown_event is not None and shutdown_event.is_set():
            break
        if standalone_shutdown:
            break

        socks = dict(poller.poll(timeout=100))
        if sock in socks and socks[sock] == zmq.POLLIN:
            try:
                # ROUTER receives [identity, payload]
                parts = sock.recv_multipart(flags=zmq.NOBLOCK)
                if len(parts) < 2:
                    continue

                # ZMQ ROUTER prepends the connection identity.
                # Our DEALERs might send additional envelope frames (e.g., req_id).
                # The payload is always the last frame.
                envelope = parts[:-1]
                payload_bytes = parts[-1]

                res: dict[str, str | list[float] | None] = {"error": None}

                try:
                    payload = msgpack.unpackb(payload_bytes)
                    res["text"] = None
                    res["image"] = None

                    if "text" in payload and payload["text"]:
                        res["text"] = vectorize_text(payload["text"])

                    if "base64_image" in payload and payload["base64_image"]:
                        img = Image.open(
                            BytesIO(base64.b64decode(payload["base64_image"]))
                        ).convert("RGB")
                        res["image"] = vectorize_image(img)

                    if not res["text"] and not res["image"]:
                        res["error"] = (
                            "Invalid payload: must provide text or base64_image"
                        )
                except Exception as e:
                    res["error"] = str(e)

                # Echo back the entire envelope (identity + req_id) followed by the response
                reply = envelope + [msgpack.packb(res)]
                sock.send_multipart(reply)

            except zmq.ZMQError as e:
                if e.errno != zmq.EAGAIN:
                    log.error(f"ZMQ Error: {e}")
            except Exception as e:
                log.error(f"Inference processing error: {e}")

    sock.close()
    ctx.term()
    log.info("Inference service shut down")


if __name__ == "__main__":
    main()
