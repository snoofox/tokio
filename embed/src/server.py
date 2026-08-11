import asyncio
import base64
import random
import typing
import uuid
from contextlib import asynccontextmanager
from typing import TypedDict, cast

import httpx
import msgpack
import zmq
import zmq.asyncio
from config import (
    IMAGE_PROXIES,
    INFERENCE_TIMEOUT,
    INFERENCE_ZMQ_ADDR,
    PORT,
    setup_logger,
)
from exceptions import InferenceError
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

log = setup_logger(__name__)

MAX_IMAGE_BYTES: int = 10 * 1024 * 1024  # 10 MB decoded image cap for base64 input


class EmbedReq(BaseModel):
    text: str | None = None
    image_url: str | None = None
    base64_image: str | None = None


class InferenceRes(TypedDict):
    text: list[float] | None
    image: list[float] | None
    error: str | None


zmq_ctx: zmq.asyncio.Context | None = None
zmq_sock: zmq.asyncio.Socket | None = None
pending_requests: "dict[bytes, asyncio.Future[dict[str, typing.Any]]]" = {}
read_task: "asyncio.Task[None] | None" = None
axios: httpx.AsyncClient | None = None


async def read_loop() -> None:
    assert zmq_sock is not None
    while True:
        try:
            parts = await zmq_sock.recv_multipart()
            if len(parts) >= 2:
                req_id = parts[0]
                try:
                    payload = msgpack.unpackb(parts[1])
                    fut = pending_requests.get(req_id)
                    if fut and not fut.done():
                        fut.set_result(payload)
                except Exception as unpack_err:  # noqa: BLE001
                    fut = pending_requests.get(req_id)
                    if fut and not fut.done():
                        fut.set_exception(unpack_err)
        except asyncio.CancelledError:
            break
        except Exception as e:  # noqa: BLE001
            log.error(f"ZMQ read loop error: {e}")
            await asyncio.sleep(0.1)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global zmq_ctx, zmq_sock, read_task, axios
    log.info("API starting")

    axios = httpx.AsyncClient(timeout=10.0, follow_redirects=True)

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
        zmq_sock.setsockopt(zmq.LINGER, 0)
        zmq_sock.close()
    if zmq_ctx:
        zmq_ctx.term()
    if axios:
        await axios.aclose()


app = FastAPI(lifespan=lifespan)


async def _send_inference_req(
    payload: dict[str, str | bytes],
) -> InferenceRes:
    assert zmq_sock is not None
    req_id = uuid.uuid4().bytes
    fut = asyncio.get_running_loop().create_future()
    pending_requests[req_id] = fut

    try:
        await zmq_sock.send_multipart([req_id, msgpack.packb(payload)])
        res = await asyncio.wait_for(fut, timeout=INFERENCE_TIMEOUT)
        if error := res.get("error"):
            raise InferenceError(error)
        return cast(InferenceRes, res)
    except asyncio.TimeoutError:
        raise HTTPException(status_code=504, detail="Inference timeout")
    except InferenceError as e:
        log.error(f"Inference error for {req_id.hex()}: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:  # noqa: BLE001
        log.error(f"Unexpected service error for {req_id.hex()}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")
    finally:
        pending_requests.pop(req_id, None)


async def _fetch_image_async(url: str) -> bytes:
    assert axios is not None
    if IMAGE_PROXIES:
        url = f"{random.choice(IMAGE_PROXIES)}{url}"

    hdrs = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "gzip, deflate, br",
        "Connection": "keep-alive",
    }

    r = await axios.get(url, headers=hdrs, timeout=10.0)
    r.raise_for_status()

    return r.content


@app.post("/embed")
async def embed(req: EmbedReq) -> dict[str, list[float] | None]:
    if not req.text and not req.image_url and not req.base64_image:
        raise HTTPException(400, "text, image_url, or base64_image required")
    if sum([bool(req.text), bool(req.image_url), bool(req.base64_image)]) > 1:
        raise HTTPException(400, "only one of text, image_url, or base64_image allowed")

    payload: dict[str, str | bytes] = {}
    try:
        if req.text:
            payload["text"] = req.text
        elif req.base64_image:
            img = base64.b64decode(req.base64_image, validate=True)
            if len(img) > MAX_IMAGE_BYTES:
                raise HTTPException(413, "base64 image too large")
            payload["image_bytes"] = img
        else:
            payload["image_bytes"] = await _fetch_image_async(cast(str, req.image_url))
    except HTTPException:
        raise
    except Exception as e:  # noqa: BLE001
        log.error(f"Failed to prepare payload: {e}")
        raise HTTPException(500, str(e))

    res = await _send_inference_req(payload)
    return {"text": res.get("text"), "image": res.get("image")}


def start_server() -> None:
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=int(cast(str, PORT)))


if __name__ == "__main__":
    start_server()
