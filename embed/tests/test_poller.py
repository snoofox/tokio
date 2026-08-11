import os
import sys
from unittest.mock import MagicMock

import msgpack
import numpy as np
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../src")))
import poller


def setup_mocks(mocker):
    mocker.patch("poller._fetch_image", return_value=b"img")
    poller_mock = mocker.patch("poller.zmq.Poller").return_value
    mocker.patch("poller.clf.predict_proba", return_value=[np.array([0.9, 0.1])])
    mocker.patch("poller.le.inverse_transform", return_value=["Shoes"])
    mocker.patch(
        "poller.gender_clf.predict_proba", return_value=[np.array([0.99, 0.01])]
    )
    mocker.patch("poller.gender_le.inverse_transform", return_value=["Men"])

    conn = MagicMock()
    cursor = conn.cursor.return_value.__enter__.return_value
    sock = MagicMock()
    return conn, cursor, sock, poller_mock


def test_process_product_success(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.return_value = ("Title", ["http://a.com"], "Men")
    zmq_poller.poll.return_value = [(sock, 1)]

    sent_req_id = {}
    sock.send_multipart.side_effect = lambda frames: (
        sent_req_id.update(req_id=frames[0]) or MagicMock()
    )
    sock.recv_multipart.side_effect = lambda: [
        sent_req_id["req_id"],
        msgpack.packb({"image": [0.1] * 512, "text": [0.2] * 512}),
    ]

    poller.process_product("123", conn, sock)

    sock.send_multipart.assert_called_once()
    assert sent_req_id["req_id"].startswith(b"123:")
    assert sock.send_multipart.call_args[0][0][0] == sent_req_id["req_id"]

    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == "Shoes"
    assert args[2] == "Published"
    assert args[5] == "123"


def test_process_product_timeout(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.side_effect = [("Title", ["http://a.com"], "Men"), (0,)]
    zmq_poller.poll.return_value = {}

    poller.process_product("123", conn, sock)

    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == 1
    assert args[2] == "123"


def test_process_product_stale_response_discarded(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.return_value = ("Title", ["http://a.com"], "Women")
    zmq_poller.poll.side_effect = [[(sock, 1)], [(sock, 1)]]

    sent_req_id = {}
    sock.send_multipart.side_effect = lambda frames: (
        sent_req_id.update(req_id=frames[0]) or MagicMock()
    )
    recv_value = {"n": 0}

    def fake_recv():
        recv_value["n"] += 1
        if recv_value["n"] == 1:
            return [b"999", msgpack.packb({"image": [0.1] * 512, "text": [0.1] * 512})]
        return [
            sent_req_id["req_id"],
            msgpack.packb({"image": [0.2] * 512, "text": [0.2] * 512}),
        ]

    sock.recv_multipart.side_effect = fake_recv

    poller.process_product("456", conn, sock)

    assert sock.recv_multipart.call_count == 2
    args = cur.execute.call_args_list[-1][0][1]
    assert args[5] == "456"


def test_process_product_malformed_input(mocker):
    conn, cur, sock, _ = setup_mocks(mocker)
    cur.fetchone.side_effect = [("Title", None, "Men"), (0,)]

    poller.process_product("123", conn, sock)

    sock.send_multipart.assert_not_called()
    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == 1


def test_process_product_empty_title_rejected(mocker):
    conn, cur, sock, _ = setup_mocks(mocker)
    cur.fetchone.return_value = ("   ", ["http://a.com"], "Men")

    poller.process_product("123", conn, sock)

    sock.send_multipart.assert_not_called()
    sql = cur.execute.call_args_list[-1][0][0]
    assert "status = 'Rejected'" in sql
    assert cur.execute.call_args_list[-1][0][1] == ["123"]


def test_process_product_invalid_envelope(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.side_effect = [("Title", ["http://a.com"], "Men"), (0,)]
    mocker.patch("poller.time.time", side_effect=[100.0, 100.0, 100.1, 400.0, 400.0])
    zmq_poller.poll.return_value = [(sock, 1)]
    sock.recv_multipart.return_value = [
        msgpack.packb({"image": [0.1] * 512, "text": [0.1] * 512})
    ]

    poller.process_product("123", conn, sock)

    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == 1


def test_snooze_exponential_backoff(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)

    cur.fetchone.return_value = (None,)
    poller._snooze("123", conn)
    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == 1  # rc
    assert args[1] == 30  # delay_sec = 2^1 * 15

    cur.fetchone.return_value = (3,)
    poller._snooze("456", conn)
    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == 4  # rc
    assert args[1] == 240  # delay_sec = 2^4 * 15 = 16 * 15


def test_start_poller_db_reconnect(mocker):
    mock_connect = mocker.patch("poller.psycopg2.connect")
    mock_conn1 = MagicMock()
    mock_conn2 = MagicMock()
    mock_connect.side_effect = [mock_conn1, mock_conn2]

    mock_cur1 = mock_conn1.cursor.return_value.__enter__.return_value
    mock_cur1.execute.side_effect = poller.psycopg2.Error("Connection dropped")

    mock_cur2 = mock_conn2.cursor.return_value.__enter__.return_value
    mock_cur2.fetchone.return_value = None

    mocker.patch("poller.zmq.Context")

    shutdown = MagicMock()
    shutdown.is_set.return_value = False
    shutdown.wait.side_effect = [False, True]

    poller.start_poller(shutdown)

    assert mock_connect.call_count == 2


def test_process_product_http_error(mocker):
    conn, cur, sock, _ = setup_mocks(mocker)
    cur.fetchone.return_value = ("Title", ["http://a.com"], "Men")

    mocker.patch("poller._fetch_image", side_effect=poller.httpx.HTTPError("Bad URL"))
    mock_snooze = mocker.patch("poller._snooze")

    poller.process_product("123", conn, sock)

    mock_snooze.assert_called_once_with("123", conn)


def test_process_product_garbage_stays_rejected(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.return_value = ("Title", ["http://a.com"], "unknown")
    zmq_poller.poll.return_value = [(sock, 1)]

    mocker.patch("poller.le.inverse_transform", return_value=["Garbage"])
    mocker.patch("poller.gender_clf.predict_proba", return_value=[np.array([0.5, 0.5])])
    mocker.patch("poller.gender_le.inverse_transform", return_value=["unknown"])

    sent = {}
    sock.send_multipart.side_effect = lambda frames: (
        sent.update(req_id=frames[0]) or MagicMock()
    )
    sock.recv_multipart.side_effect = lambda: [
        sent["req_id"],
        msgpack.packb({"image": [0.1] * 512, "text": [0.2] * 512}),
    ]

    poller.process_product("123", conn, sock)

    args = cur.execute.call_args_list[-1][0][1]
    assert args[0] == "Garbage"  # category
    assert args[2] == "Rejected"  # status stays Rejected despite gender uncertainty


def test_process_product_operational_error_snoozes(mocker):
    conn, cur, sock, zmq_poller = setup_mocks(mocker)
    cur.fetchone.return_value = ("Title", ["http://a.com"], "Men")
    zmq_poller.poll.return_value = [(sock, 1)]

    sent = {}
    sock.send_multipart.side_effect = lambda frames: (
        sent.update(req_id=frames[0]) or MagicMock()
    )
    sock.recv_multipart.side_effect = lambda: [
        sent["req_id"],
        msgpack.packb({"image": [0.1] * 512, "text": [0.2] * 512}),
    ]
    mock_snooze = mocker.patch("poller._snooze")

    verr = poller.psycopg2.OperationalError("connection lost")
    calls = {"n": 0}

    def raiser(sql, *args):
        calls["n"] += 1
        if calls["n"] >= 2:  # the 2nd execute is the final UPDATE
            raise verr

    cur.execute.side_effect = raiser

    with pytest.raises(poller.psycopg2.OperationalError):
        poller.process_product("123", conn, sock)

    mock_snooze.assert_called_once_with("123", conn)
