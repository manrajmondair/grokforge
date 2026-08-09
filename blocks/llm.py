"""xAI client. Chat with strict JSON schemas, vision, speech in, speech out.

Deliberately zero-dependency (urllib only) — one less thing to install on three
laptops at hour zero, and one less thing to break during a demo.

Measured on 2026-08-08 against api.x.ai:
    grok-4.5              aliases grok-build-latest. 500k ctx, vision. Default.
    grok-build-0.1        aliases grok-code-fast-1. Cheaper, but streams badly.
    reasoning_effort=low  cuts a full app generation from 37s to 20s.

`reasoning_effort` defaults to "high" server-side, which is the single biggest
latency trap in this project.
"""

from __future__ import annotations

import json
import mimetypes
import os
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path
from typing import Any

BASE = "https://api.x.ai/v1"

# Model roles. Everything is Grok; these names say what each one is *for*.
MODEL_REASONING = "grok-4.5"  # Interviewer, Architect, Inspector (needs vision)
MODEL_BUILD = "grok-4.5"      # Builder — alias grok-build-latest
MODEL_FAST = "grok-build-0.1"  # alias grok-code-fast-1, when cost matters
VOICE_DEFAULT = "lqv3n6xura0p"  # Adarsh — custom voice from xAI console

#: Transport-level failures that are the environment's fault, not the artifact's.
#: The Foreman must not spend an attempt on these.
FLAKE_STATUSES = {408, 409, 425, 429, 500, 502, 503, 504}


class XAIError(RuntimeError):
    def __init__(self, message: str, status: int | None = None, body: str = ""):
        super().__init__(message)
        self.status = status
        self.body = body

    @property
    def is_flake(self) -> bool:
        return self.status in FLAKE_STATUSES if self.status else True


def _api_key() -> str:
    key = os.environ.get("XAI_API_KEY")
    if not key:
        # Convenience: read .env without requiring python-dotenv.
        env = Path(__file__).resolve().parent.parent / ".env"
        if env.exists():
            for line in env.read_text().splitlines():
                line = line.strip()
                if line.startswith("XAI_API_KEY=") and not line.startswith("#"):
                    key = line.split("=", 1)[1].strip()
                    os.environ["XAI_API_KEY"] = key
                    break
    if not key:
        raise XAIError("XAI_API_KEY is not set. Put it in .env or export it.")
    return key


def _post(
    path: str,
    payload: dict[str, Any],
    *,
    timeout: int,
    conv_id: str | None = None,
    raw_response: bool = False,
) -> Any:
    headers = {
        "Authorization": f"Bearer {_api_key()}",
        "Content-Type": "application/json",
    }
    if conv_id:
        # Routes a conversation to the same server so prompt caching actually
        # hits. Without it, repair attempts re-pay full input price.
        headers["x-grok-conv-id"] = conv_id

    req = urllib.request.Request(
        f"{BASE}{path}", data=json.dumps(payload).encode(), headers=headers
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.read() if raw_response else json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")[:1000]
        raise XAIError(f"xAI {e.code}: {body}", status=e.code, body=body) from e
    except urllib.error.URLError as e:
        raise XAIError(f"network: {e.reason}", status=None) from e


def _with_retries(fn, attempts: int = 3, base_delay: float = 1.5):
    last: Exception | None = None
    for i in range(attempts):
        try:
            return fn()
        except XAIError as e:
            last = e
            if not e.is_flake or i == attempts - 1:
                raise
            time.sleep(base_delay * (2**i))
    raise last  # pragma: no cover


# ── Chat ──────────────────────────────────────────────────────────────────────


def chat_json(
    system: str,
    user: str,
    schema: dict[str, Any],
    *,
    model: str = MODEL_REASONING,
    temperature: float = 0.3,
    reasoning_effort: str | None = None,
    image_path: str | None = None,
    schema_name: str = "response",
    timeout: int = 180,
    conv_id: str | None = None,
) -> tuple[dict[str, Any], float]:
    """One call, guaranteed-shaped JSON back. Returns (parsed, seconds).

    `schema` must be a strict JSON Schema: every property required and
    `additionalProperties: false`, or the API rejects it.
    """
    content: Any = user
    if image_path:
        content = [
            {"type": "text", "text": user},
            {"type": "image_url", "image_url": {"url": _data_uri(image_path)}},
        ]

    payload: dict[str, Any] = {
        "model": model,
        "temperature": temperature,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": content},
        ],
        "response_format": {
            "type": "json_schema",
            "json_schema": {"name": schema_name, "strict": True, "schema": schema},
        },
    }
    if reasoning_effort:
        payload["reasoning_effort"] = reasoning_effort

    t0 = time.time()
    data = _with_retries(
        lambda: _post("/chat/completions", payload, timeout=timeout, conv_id=conv_id)
    )
    text = data["choices"][0]["message"]["content"]
    return json.loads(text), time.time() - t0


def _data_uri(path: str) -> str:
    import base64

    mime = mimetypes.guess_type(path)[0] or "image/png"
    b64 = base64.b64encode(Path(path).read_bytes()).decode()
    return f"data:{mime};base64,{b64}"


def new_conv_id() -> str:
    """Stable id for one run, so repair attempts reuse the cached prompt prefix."""
    return uuid.uuid4().hex


# ── Voice ─────────────────────────────────────────────────────────────────────


def tts(text: str, *, voice_id: str = VOICE_DEFAULT, language: str = "en") -> bytes:
    """Grok Voice text-to-speech. Returns mp3 bytes."""
    return _with_retries(
        lambda: _post(
            "/tts",
            {"text": text, "voice_id": voice_id, "language": language},
            timeout=60,
            raw_response=True,
        )
    )


def stt(audio_path: str | Path) -> str:
    """Grok Voice speech-to-text. Multipart, hand-rolled to stay dependency-free."""
    audio_path = Path(audio_path)
    boundary = f"----grokblocks{uuid.uuid4().hex}"
    mime = mimetypes.guess_type(str(audio_path))[0] or "audio/mpeg"

    body = b"".join(
        [
            f"--{boundary}\r\n".encode(),
            f'Content-Disposition: form-data; name="file"; '
            f'filename="{audio_path.name}"\r\n'.encode(),
            f"Content-Type: {mime}\r\n\r\n".encode(),
            audio_path.read_bytes(),
            f"\r\n--{boundary}--\r\n".encode(),
        ]
    )

    req = urllib.request.Request(
        f"{BASE}/stt",
        data=body,
        headers={
            "Authorization": f"Bearer {_api_key()}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r).get("text", "")
    except urllib.error.HTTPError as e:
        body_txt = e.read().decode(errors="replace")[:500]
        raise XAIError(f"stt {e.code}: {body_txt}", status=e.code) from e


def preflight() -> tuple[bool, str]:
    """Fail fast at startup rather than mid-demo."""
    try:
        req = urllib.request.Request(
            f"{BASE}/models", headers={"Authorization": f"Bearer {_api_key()}"}
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            ids = {m["id"] for m in json.load(r).get("data", [])}
        missing = {MODEL_REASONING, MODEL_BUILD} - ids
        if missing:
            return False, f"models unavailable on this key: {sorted(missing)}"
        return True, f"xAI OK ({len(ids)} models)"
    except Exception as e:  # noqa: BLE001 - preflight must never raise
        return False, f"xAI unreachable: {e}"
