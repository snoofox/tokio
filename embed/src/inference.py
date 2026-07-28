import signal
import threading
import types
import typing
from io import BytesIO
from multiprocessing.synchronize import Event as MpEvent

import msgpack
import numpy as np
import onnxruntime as ort
import open_clip
import zmq
from config import CLIP_MODEL, INFERENCE_ZMQ_ADDR, ORT_THREADS, setup_logger
from exceptions import InvalidEnvelopeError
from huggingface_hub import hf_hub_download
from PIL import Image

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
        output = typing.cast(
            list[typing.Any], text_sess.run(None, {_text_inputs[0]: tokens})
        )
        vec = output[0][0]
        return vec.tolist()

    def vectorize_image(img: Image.Image) -> list[float]:
        preprocess_callable = typing.cast(
            typing.Callable[[Image.Image], typing.Any], preprocess_fn
        )
        tensor = preprocess_callable(img).unsqueeze(0).numpy().astype(np.float32)
        output_vis = typing.cast(
            list[typing.Any], vision_sess.run(None, {_vision_inputs[0]: tensor})
        )
        vec = output_vis[0][0]
        return vec.tolist()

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
        if socks.get(sock) == zmq.POLLIN:
            try:
                # ROUTER receives [identity, payload]
                parts = sock.recv_multipart(flags=zmq.NOBLOCK)
                if len(parts) < 2:
                    continue

                # ROUTER prepends connection identity.
                # Payload is always the last frame.
                envelope = parts[:-1]
                payload_bytes = parts[-1]

                res: dict[str, str | list[float] | None] = {"error": None}

                try:
                    payload = msgpack.unpackb(payload_bytes)
                    if not isinstance(payload, dict):
                        raise InvalidEnvelopeError("Payload must be a dictionary")

                    res["text"] = None
                    res["image"] = None

                    if text := payload.get("text"):
                        res["text"] = vectorize_text(str(text))

                    if image_bytes := payload.get("image_bytes"):
                        img_bytes = typing.cast(bytes, image_bytes)
                        with Image.open(BytesIO(img_bytes)) as img_obj:
                            img = img_obj.convert("RGB")
                        res["image"] = vectorize_image(img)

                    if not res["text"] and not res["image"]:
                        res["error"] = (
                            "Invalid payload: must provide text or image_bytes"
                        )
                except Exception as e:  # noqa: BLE001, PIE786
                    res["error"] = str(e)

                # Echo back the entire envelope (identity + req_id) followed by the response
                reply = envelope + [msgpack.packb(res)]
                sock.send_multipart(reply)

            except zmq.ZMQError as e:
                if e.errno != zmq.EAGAIN:
                    log.error(f"ZMQ Error: {e}")
            except Exception:
                log.exception("Inference processing error")

    sock.setsockopt(zmq.LINGER, 0)
    sock.close()
    ctx.term()
    log.info("Inference service shut down")


if __name__ == "__main__":
    main()
