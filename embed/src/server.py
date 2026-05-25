import asyncio
import base64
import uuid
from contextlib import asynccontextmanager
from io import BytesIO
from typing import Any, cast

import msgpack
import zmq
import zmq.asyncio
from config import INFERENCE_ZMQ_ADDR, PORT, setup_logger
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from utils import ensure_collections, get_image

log = setup_logger(__name__)


class EmbedReq(BaseModel):
    text: str | None = None
    image_url: str | None = None
    base64_image: str | None = None


zmq_ctx: zmq.asyncio.Context | None = None
zmq_sock: zmq.asyncio.Socket | None = None
pending_requests: dict[bytes, asyncio.Future] = {}
read_task: asyncio.Task | None = None


async def read_loop() -> None:
    assert zmq_sock is not None
    while True:
        try:
            parts = await zmq_sock.recv_multipart()
            if len(parts) >= 2:
                req_id = parts[0]
                payload = msgpack.unpackb(parts[1])
                fut = pending_requests.get(req_id)
                if fut and not fut.done():
                    fut.set_result(payload)
        except asyncio.CancelledError:
            break
        except Exception as e:
            log.error(f"ZMQ read loop error: {e}")
            await asyncio.sleep(0.1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global zmq_ctx, zmq_sock, read_task
    log.info("API starting")
    ensure_collections()

    zmq_ctx = zmq.asyncio.Context()
    zmq_sock = zmq_ctx.socket(zmq.DEALER)
    zmq_sock.connect(INFERENCE_ZMQ_ADDR)

    read_task = asyncio.create_task(read_loop())

    yield

    log.info("API shutting down")
    if read_task:
        read_task.cancel()
        try:
            await read_task
        except asyncio.CancelledError:
            pass
    if zmq_sock:
        zmq_sock.close()
    if zmq_ctx:
        zmq_ctx.term()


app = FastAPI(lifespan=lifespan)


async def _send_inference_req(payload: dict[str, Any]) -> dict[str, Any]:
    assert zmq_sock is not None
    req_id = uuid.uuid4().bytes
    fut = asyncio.get_running_loop().create_future()
    pending_requests[req_id] = fut

    try:
        await zmq_sock.send_multipart([req_id, msgpack.packb(payload)])
        res = await asyncio.wait_for(fut, timeout=15.0)
        return cast(dict[str, Any], res)
    except asyncio.TimeoutError:
        if not fut.done():
            fut.cancel()
        raise HTTPException(status_code=504, detail="Inference service timeout")
    except Exception as e:
        if not fut.done():
            fut.cancel()
        raise HTTPException(status_code=500, detail=f"Inference service error: {e}")
    finally:
        # Always remove from dictionary to prevent memory leaks
        pending_requests.pop(req_id, None)


def _fetch_image(url: str) -> str:
    img = get_image(url)
    buffered = BytesIO()
    img.save(buffered, format="JPEG")
    return base64.b64encode(buffered.getvalue()).decode("utf-8")


@app.post("/embed")
async def embed(req: EmbedReq) -> dict[str, list[float] | None]:
    if not req.text and not req.image_url and not req.base64_image:
        raise HTTPException(400, "text, image_url, or base64_image required")
    if sum([bool(req.text), bool(req.image_url), bool(req.base64_image)]) > 1:
        raise HTTPException(400, "only one of text, image_url, or base64_image allowed")

    payload: dict[str, Any] = {}
    try:
        if req.text:
            payload["text"] = req.text
        elif req.base64_image:
            payload["base64_image"] = req.base64_image
        else:
            # get_image is blocking so run it in a threadpool
            payload["base64_image"] = await asyncio.to_thread(
                _fetch_image, cast(str, req.image_url)
            )
    except Exception as e:
        log.error(f"Failed to prepare payload: {e}")
        raise HTTPException(500, str(e))

    res = await _send_inference_req(payload)
    if res.get("error"):
        raise HTTPException(500, res["error"])

    return {"text": res.get("text"), "image": res.get("image")}


def start_server() -> None:
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=int(cast(str, PORT)))


if __name__ == "__main__":
    start_server()
