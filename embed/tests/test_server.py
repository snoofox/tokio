import os
import sys
import pytest
import contextlib
from unittest.mock import AsyncMock
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '../src')))
import server

@contextlib.asynccontextmanager
async def dummy_lifespan(app):
    yield

server.app.router.lifespan_context = dummy_lifespan

@pytest.fixture
def client():
    with TestClient(server.app) as c:
        yield c

@pytest.fixture
def mock_send(mocker):
    return mocker.patch('server._send_inference_req', new_callable=AsyncMock)

def test_embed_missing_input(client):
    res = client.post("/embed", json={})
    assert res.status_code == 400

def test_embed_multiple_inputs(client):
    res = client.post("/embed", json={"text": "a", "image_url": "b"})
    assert res.status_code == 400

def test_embed_text_success(client, mock_send):
    mock_send.return_value = {"text": [0.5]*512, "image": None, "error": None}
    res = client.post("/embed", json={"text": "shoes"})
    assert res.status_code == 200
    assert len(res.json()["text"]) == 512

def test_embed_timeout(client, mock_send):
    from fastapi import HTTPException
    mock_send.side_effect = HTTPException(status_code=504, detail="Inference timeout")
    res = client.post("/embed", json={"text": "shoes"})
    assert res.status_code == 504

def test_embed_error(client, mock_send):
    from fastapi import HTTPException
    # Inference errors surface as a 500 from _send_inference_req
    mock_send.side_effect = HTTPException(status_code=500, detail="some inference error")
    res = client.post("/embed", json={"text": "shoes"})
    assert res.status_code == 500
    assert "some inference error" in res.json()["detail"]

def test_embed_invalid_base64(client):
    # Tests that invalid base64 fails safely at decode and returns 500
    res = client.post("/embed", json={"base64_image": "!!!this_is_not_base64!!!"})
    assert res.status_code == 500

@pytest.mark.asyncio
async def test_read_loop_unpack_error(mocker):
    import asyncio
    mocker.patch("server.zmq_sock")
    server.zmq_sock.recv_multipart = AsyncMock(side_effect=[[b"req_id", b"invalid_msgpack"], asyncio.CancelledError()])
    fut = asyncio.Future()
    server.pending_requests[b"req_id"] = fut
    
    await server.read_loop()
    
    assert fut.done()
    assert fut.exception() is not None
