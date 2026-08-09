"""Plain language, on every state, always.

Two rules, both learned the hard way by other people:

1. No model call in the hot path. Status text is templated, so it appears the
   instant the state changes rather than three seconds later.
2. Never go silent. Every stage has a hardcoded line. If something upstream
   fails or returns nothing, the user still sees words. A demo that stalls with
   a blank screen reads as broken even when the system is working fine.

The only sentences that come from a model are the failure explanations, and
those arrive on `Verdict.user_facing` — already written by the Inspector in the
same call that produced the technical diagnosis. If that field is empty, we fall
back to a template here.
"""

from __future__ import annotations

import contextlib
import itertools
import threading

#: Rotated rather than random so a run is reproducible.
_FALLBACKS = {
    "interviewer": [
        "Working out what you actually need.",
        "Turning that into something I can build.",
    ],
    "architect": [
        "Deciding the details you didn't mention.",
        "Working out what you'd expect it to do.",
        "Writing down how I'll prove this worked.",
        "Deciding what this should not do, so it stays simple.",
        "Nearly ready to build.",
    ],
    "build": [
        "Building it now.",
        "Writing the page.",
        "Putting the pieces together.",
        "Still building — this is the slow part.",
    ],
    "deploy": [
        "Putting it online.",
        "Getting you a link.",
    ],
    "verify": [
        "Trying it out the way a person would.",
        "Typing into it and clicking things to make sure it works.",
    ],
    "repair": [
        "That didn't work. Fixing it.",
        "Something's off. Having another go.",
    ],
    "done": [
        "Done.",
        "All set.",
    ],
}

_STAGE_ALIASES = {
    "spec": "architect",
    "attempt 1": "build",
}


class Narrator:
    """Turns orchestration events into sentences a non-technical person reads."""

    def __init__(self, speak: bool = False, voice_id: str = "lqv3n6xura0p"):
        self.speak = speak
        self.voice_id = voice_id
        self.lines: list[str] = []
        self._cycles = {k: itertools.cycle(v) for k, v in _FALLBACKS.items()}
        self._last = ""

    def for_stage(self, stage: str, detail: str = "") -> str:
        key = _STAGE_ALIASES.get(stage, stage)
        if key.startswith("attempt"):
            key = "repair" if not key.endswith("1") else "build"
        if detail and not _looks_technical(detail):
            return self._emit(detail)
        cycle = self._cycles.get(key)
        return self._emit(next(cycle) if cycle else detail or "Working on it.")

    def for_failure(self, user_facing: str) -> str:
        """The Inspector wrote this. Only fall back if it didn't."""
        return self._emit(user_facing.strip() or next(self._cycles["repair"]))

    @contextlib.contextmanager
    def working(self, trace, stage: str, every: float = 7.0):
        """Keep talking while a slow stage runs.

        The Architect takes anywhere from 15 to 45 seconds — server-side variance
        we do not control. A screen that sits motionless for 45 seconds reads as
        broken no matter how well the system is working, and on a recording there
        is no way to explain that away. So we say something every few seconds
        from the fallback rotation until the stage finishes.

        Purely cosmetic and deliberately so: it spawns no model call, and if the
        thread dies the run is unaffected.
        """
        stop = threading.Event()

        def tick() -> None:
            while not stop.wait(every):
                line = self.for_stage(stage)
                if line:
                    trace.narrate(line)

        t = threading.Thread(target=tick, daemon=True)
        t.start()
        try:
            yield
        finally:
            stop.set()

    def _emit(self, text: str) -> str:
        if text == self._last:  # never repeat a line back to back
            return text
        self._last = text
        self.lines.append(text)
        if self.speak:
            self._say(text)
        return text

    def _say(self, text: str) -> None:
        """Grok Voice. Failure here must never interrupt a run."""
        try:
            from blocks import llm

            audio = llm.tts(text, voice_id=self.voice_id)
            _play(audio)
        except Exception:  # noqa: BLE001 - narration is never load-bearing
            pass


def _looks_technical(text: str) -> bool:
    lowered = text.lower()
    return any(
        w in lowered
        for w in ("null", "undefined", "dom", "selector", "testid", "traceback",
                  "exception", ".html", ".js", "stderr")
    )


def _play(mp3: bytes) -> None:
    import subprocess
    import tempfile

    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as f:
        f.write(mp3)
        path = f.name
    subprocess.Popen(
        ["afplay", path],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
