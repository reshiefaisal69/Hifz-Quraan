"""Hifz Quraan speech server.

Turns a short recording of Quran recitation into Arabic text with a Whisper
model fine-tuned on recitation, run by faster-whisper (CTranslate2, int8) on
the CPU. The Hifz Quraan app calls it through its own server (/api/recite/*),
never straight from the browser, so the token below stays secret.

Audio is checked in memory and never written to disk or logged.

Settings (environment variables, see speech-server.env.example):
  SPEECH_TOKEN   required; the app sends it as "Authorization: Bearer <token>"
  MODEL_DIR      the converted model (see convert-model.sh)
  MODEL_NAME     shown in /healthz, e.g. the Hugging Face id it came from
  CPU_THREADS    default 2 (Oracle's free Ampere server has 2 cores)
  BEAM_SIZE      default 1 (fastest); 2-5 is a little more accurate and slower
  MAX_WAITING    checks allowed to queue behind the running one; default 2
"""

from __future__ import annotations

import asyncio
import hmac
import os
import time
from contextlib import asynccontextmanager
from typing import Callable, Protocol

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

SAMPLE_RATE = 16000
MAX_SECONDS = 30
MAX_BYTES = SAMPLE_RATE * 2 * MAX_SECONDS  # 16-bit samples


class Transcriber(Protocol):
    def __call__(self, audio: np.ndarray) -> str: ...


def load_whisper(model_dir: str, threads: int, beam_size: int) -> Transcriber:
    """Loads the converted model once; returns a function that transcribes 16 kHz audio."""
    from faster_whisper import WhisperModel  # imported here so tests don't need it

    model = WhisperModel(model_dir, device="cpu", compute_type="int8", cpu_threads=threads)

    def transcribe(audio: np.ndarray) -> str:
        segments, _ = model.transcribe(
            audio,
            language="ar",
            task="transcribe",
            beam_size=beam_size,
            temperature=0.0,
            without_timestamps=True,
            condition_on_previous_text=False,
            vad_filter=False,
        )
        return " ".join(s.text.strip() for s in segments).strip()

    return transcribe


def pcm16_to_float(body: bytes) -> np.ndarray:
    """16-bit little-endian mono PCM to float32 in [-1, 1]."""
    if len(body) % 2:
        body = body[:-1]
    return np.frombuffer(body, dtype="<i2").astype(np.float32) / 32768.0


def create_app(
    transcriber_factory: Callable[[], Transcriber],
    token: str,
    model_name: str = "",
    max_waiting: int = 2,
) -> FastAPI:
    if not token or len(token) < 16:
        raise RuntimeError("Set SPEECH_TOKEN to a long random value (at least 16 characters).")

    state: dict[str, object] = {"transcriber": None, "waiting": 0}
    lock = asyncio.Lock()

    def transcriber() -> Transcriber:
        if state["transcriber"] is None:
            state["transcriber"] = transcriber_factory()
        return state["transcriber"]  # type: ignore[return-value]

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        # Load the model and run it once, so the first real check isn't slow.
        await asyncio.to_thread(lambda: transcriber()(np.zeros(SAMPLE_RATE, dtype=np.float32)))
        yield

    app = FastAPI(title="Hifz Quraan speech server", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    @app.get("/healthz")
    async def healthz() -> dict:
        return {"ok": True, "model": model_name, "busy": lock.locked(), "waiting": state["waiting"]}

    @app.post("/v1/transcribe")
    async def transcribe(request: Request) -> JSONResponse:
        auth = request.headers.get("authorization", "")
        if not hmac.compare_digest(auth.encode(), f"Bearer {token}".encode()):
            raise HTTPException(status_code=401, detail="unauthorized")
        length = int(request.headers.get("content-length") or 0)
        if length > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"audio longer than {MAX_SECONDS} s")
        body = await request.body()
        if len(body) > MAX_BYTES:
            raise HTTPException(status_code=413, detail=f"audio longer than {MAX_SECONDS} s")
        if len(body) < SAMPLE_RATE // 5 * 2:
            raise HTTPException(status_code=400, detail="audio too short")
        # One check at a time (the server has two cores); a few may wait.
        # Beyond that, say "busy" at once so the app can use its own model.
        if lock.locked() and int(state["waiting"]) >= max_waiting:
            raise HTTPException(status_code=503, detail="busy")
        audio = pcm16_to_float(body)
        state["waiting"] = int(state["waiting"]) + 1
        queued = True
        try:
            async with lock:
                state["waiting"] = int(state["waiting"]) - 1
                queued = False
                started = time.perf_counter()
                text = await asyncio.to_thread(transcriber(), audio)
                ms = round((time.perf_counter() - started) * 1000)
        finally:
            if queued:
                state["waiting"] = int(state["waiting"]) - 1
        return JSONResponse({"text": text, "ms": ms, "model": model_name}, headers={"Cache-Control": "no-store"})

    return app


def from_env() -> FastAPI:
    model_dir = os.environ.get("MODEL_DIR", "/opt/hifz-speech/model")
    threads = int(os.environ.get("CPU_THREADS", "2"))
    beam = int(os.environ.get("BEAM_SIZE", "1"))
    return create_app(
        lambda: load_whisper(model_dir, threads, beam),
        token=os.environ.get("SPEECH_TOKEN", ""),
        model_name=os.environ.get("MODEL_NAME", ""),
        max_waiting=int(os.environ.get("MAX_WAITING", "2")),
    )


app = from_env() if os.environ.get("SPEECH_SERVER_NO_AUTOSTART") != "1" else None
