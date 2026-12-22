import os
import struct
import threading
import time

os.environ["SPEECH_SERVER_NO_AUTOSTART"] = "1"

import numpy as np  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import app as server  # noqa: E402

TOKEN = "t" * 32
AUTH = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/octet-stream"}


def pcm(seconds: float, value: int = 1000) -> bytes:
    return struct.pack(f"<{int(16000 * seconds)}h", *([value] * int(16000 * seconds)))


class FakeModel:
    def __init__(self, delay: float = 0.0):
        self.calls: list[np.ndarray] = []
        self.delay = delay

    def __call__(self, audio: np.ndarray) -> str:
        self.calls.append(audio)
        time.sleep(self.delay)
        return "قل هو الله احد"


def client(model: FakeModel, **kw) -> TestClient:
    return TestClient(server.create_app(lambda: model, token=TOKEN, model_name="test-model", **kw))


def test_transcribes_pcm_audio():
    model = FakeModel()
    with client(model) as c:
        r = c.post("/v1/transcribe", content=pcm(2), headers=AUTH)
    assert r.status_code == 200
    assert r.json()["text"] == "قل هو الله احد"
    assert r.json()["model"] == "test-model"
    assert r.headers["cache-control"] == "no-store"
    audio = model.calls[-1]
    assert audio.dtype == np.float32 and len(audio) == 32000
    assert abs(float(audio[0]) - 1000 / 32768) < 1e-6


def test_warms_up_on_start():
    model = FakeModel()
    with client(model):
        pass
    assert len(model.calls) == 1 and len(model.calls[0]) == 16000


def test_refuses_without_the_token():
    with client(FakeModel()) as c:
        assert c.post("/v1/transcribe", content=pcm(1)).status_code == 401
        bad = {**AUTH, "Authorization": "Bearer wrong"}
        assert c.post("/v1/transcribe", content=pcm(1), headers=bad).status_code == 401


def test_refuses_too_long_or_too_short_audio():
    with client(FakeModel()) as c:
        assert c.post("/v1/transcribe", content=pcm(31), headers=AUTH).status_code == 413
        assert c.post("/v1/transcribe", content=pcm(0.1), headers=AUTH).status_code == 400


def test_says_busy_instead_of_queueing_too_many():
    model = FakeModel(delay=0.5)
    with client(model, max_waiting=0) as c:
        results: list[int] = []
        first = threading.Thread(target=lambda: results.append(c.post("/v1/transcribe", content=pcm(1), headers=AUTH).status_code))
        first.start()
        time.sleep(0.15)
        second = c.post("/v1/transcribe", content=pcm(1), headers=AUTH).status_code
        first.join()
    assert results == [200]
    assert second == 503


def test_health_check():
    with client(FakeModel()) as c:
        body = c.get("/healthz").json()
    assert body == {"ok": True, "model": "test-model", "busy": False, "waiting": 0}


def test_needs_a_long_token():
    try:
        server.create_app(lambda: FakeModel(), token="short")
    except RuntimeError:
        return
    raise AssertionError("expected a RuntimeError")
