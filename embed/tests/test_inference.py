import os
import sys
import threading
from unittest.mock import MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../src")))

import inference
import msgpack


def mock_hf_hub_download(*args, **kwargs):
    return "fake_path"


def setup_mocks(mocker):
    mocker.patch("inference.hf_hub_download", side_effect=mock_hf_hub_download)
    ort_session_mock = mocker.patch("inference.ort.InferenceSession").return_value
    input_mock = MagicMock()
    input_mock.name = "input_0"
    ort_session_mock.get_inputs.return_value = [input_mock]
    import numpy as np

    ort_session_mock.run.return_value = np.array([[[0.5] * 512]])

    tokenizer_mock = MagicMock()
    tokenizer_mock.return_value.numpy.return_value.astype.return_value = [1, 2, 3]
    mocker.patch("inference.open_clip.get_tokenizer", return_value=tokenizer_mock)

    prep_mock = MagicMock()
    mocker.patch(
        "inference.open_clip.create_model_and_transforms",
        return_value=(None, None, prep_mock),
    )

    ctx_mock = mocker.patch("inference.zmq.Context").return_value
    sock = MagicMock()
    ctx_mock.socket.return_value = sock

    poller_mock = mocker.patch("inference.zmq.Poller").return_value
    return sock, poller_mock


def test_inference_main_success(mocker):
    sock, poller_mock = setup_mocks(mocker)

    ready = threading.Event()
    shutdown = threading.Event()

    sock.recv_multipart.return_value = [b"id", b"req", msgpack.packb({"text": "test"})]

    def shutdown_after_poll(*args, **kwargs):
        shutdown.set()
        return [(sock, 1)]

    poller_mock.poll.side_effect = shutdown_after_poll

    inference.main(ready, shutdown)

    assert ready.is_set()
    sock.send_multipart.assert_called_once()
    reply = sock.send_multipart.call_args[0][0]
    assert reply[0] == b"id"
    assert reply[1] == b"req"
    res = msgpack.unpackb(reply[2])
    assert res["error"] is None
    assert res["text"] == [0.5] * 512


def test_inference_main_invalid_payload(mocker):
    sock, poller_mock = setup_mocks(mocker)

    ready = threading.Event()
    shutdown = threading.Event()

    def shutdown_after_poll(*args, **kwargs):
        shutdown.set()
        return [(sock, 1)]

    poller_mock.poll.side_effect = shutdown_after_poll
    sock.recv_multipart.return_value = [b"id", b"req", msgpack.packb({})]

    inference.main(ready, shutdown)

    reply = sock.send_multipart.call_args[0][0]
    res = msgpack.unpackb(reply[2])
    assert "Invalid payload" in res["error"]

def test_inference_main_malformed_envelope(mocker):
    sock, poller_mock = setup_mocks(mocker)

    ready = threading.Event()
    shutdown = threading.Event()

    def shutdown_after_poll(*args, **kwargs):
        shutdown.set()
        return [(sock, 1)]

    poller_mock.poll.side_effect = shutdown_after_poll
    # Malformed envelope: < 2 frames
    sock.recv_multipart.return_value = [b"identity_only_no_payload"]

    inference.main(ready, shutdown)

    # Should gracefully continue and not send a reply
    sock.send_multipart.assert_not_called()
