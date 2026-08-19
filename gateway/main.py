"""AI gateway (§12): health + the one SSE chat/triage endpoint.

``POST /v1/chat/stream`` serves BOTH app screens:
  * MedChat consumes the ``token`` frames as the assistant's visible reply.
  * Triage L3 consumes the terminal ``result`` frame (discriminated on
    ``'level' in payload``: concluded verdict vs. follow-up question).

The streamed text is therefore the USER-FACING sentence (follow-up question
when the model asked one, rationale when it concluded) — never the raw §8.4
JSON, which would render as garbage in MedChat.
"""

import json
import os

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from sse_starlette.sse import EventSourceResponse

from triage import llm, prompts
from triage.schemas import TriageLLMOutput, max_level

app = FastAPI(title="Arogya Sethu AI Gateway", version="0.1.0")

# The native app is not subject to CORS, but the Expo web target is: without this
# the browser blocks the SSE POST at preflight and every turn fails. Origins come
# from GATEWAY_CORS_ORIGINS (comma-separated); the default covers `expo start --web`.
_CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get(
        "GATEWAY_CORS_ORIGINS",
        "http://localhost:8081,http://localhost:8082,http://localhost:8083,http://localhost:19006",
    ).split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# §8.4 rule 3: at most one follow-up per turn; conclude after this many.
MAX_FOLLOW_UPS = 3

FALLBACK_RATIONALE = (
    "We could not fully analyze your answers right now, so out of caution "
    "please see a doctor today."
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "slots": {
            "groq": "ready" if os.environ.get("GROQ_API_KEY") else "missing-key",
            "gemini": "ready" if os.environ.get("GEMINI_API_KEY") else "missing-key",
            "stt": "not-installed",
            "tts": "not-installed",
            "tree": "stub",
            "redflags": "client-side",
        },
    }


def _strip_fences(raw: str) -> str:
    """Remove a ```json ... ``` fence if the model wrapped its JSON in one."""
    text = (raw or "").strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[-1] if "\n" in text else ""
        if text.rstrip().endswith("```"):
            text = text.rstrip()[:-3]
    return text.strip()


def _word_chunks(text: str, size: int = 6):
    words = text.split(" ")
    for i in range(0, len(words), size):
        chunk = " ".join(words[i : i + size])
        if i + size < len(words):
            chunk += " "
        yield chunk


@app.post("/v1/chat/stream")
async def chat_stream(request: Request):
    # ponytail: presence-only bearer check — local dev service. Upgrade path:
    # verify against Clerk JWKS like backend/core/authentication.py.
    if not request.headers.get("authorization", "").startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Bearer token required")

    body = await request.json()
    messages = [
        {"role": m.get("role"), "text": (m.get("text") or "").strip()}
        for m in (body.get("messages") or [])
        if m.get("role") in ("patient", "assistant") and (m.get("text") or "").strip()
    ]
    if not messages:
        raise HTTPException(status_code=400, detail="messages is required")
    session_id = body.get("sessionId") or ""
    features = body.get("features") or {}
    level_floor = body.get("levelFloor")

    asked = sum(1 for m in messages if m["role"] == "assistant")
    remaining = max(0, MAX_FOLLOW_UPS - asked)
    must_conclude = remaining == 0
    system_prompt = prompts.build_system_prompt(level_floor, remaining, features)

    def _attempt(retry: bool) -> TriageLLMOutput:
        raw = llm.complete(
            system_prompt, messages, retry=retry, must_conclude=must_conclude
        )
        return TriageLLMOutput.model_validate(json.loads(_strip_fences(raw)))

    parsed: TriageLLMOutput | None = None
    try:
        parsed = _attempt(retry=False)
    except llm.LLMUnavailable:
        parsed = None  # no keys at all — straight to fallback
    except Exception:  # invalid JSON / API error: the single §8.4 retry
        try:
            parsed = _attempt(retry=True)
        except Exception:
            parsed = None

    if parsed is not None and parsed.follow_up_question and not must_conclude:
        reply_text = parsed.follow_up_question
        result: dict = {"followUpQuestion": parsed.follow_up_question}
    elif parsed is not None:
        level = max_level(level_floor, parsed.level) or parsed.level
        reply_text = parsed.rationale
        result = {
            "sessionId": session_id,
            "level": level,
            "layerUsed": "L3",
            "rationale": parsed.rationale,
            "specialtyHint": parsed.specialty_hint,
            "redFlagHit": None,
            "usedStub": False,
            # Wire literal for "online gateway LLM" (frozen contract shared
            # with app/src/triage/types.ts) — kept as "gemini" even when Groq
            # answered; the actual backend is a server-side detail.
            "llmMode": "gemini",
        }
    else:
        # YELLOW fallback (§8.2): never leave the patient with nothing.
        reply_text = FALLBACK_RATIONALE
        result = {
            "sessionId": session_id,
            "level": max_level(level_floor, "YELLOW") or "YELLOW",
            "layerUsed": "fallback",
            "rationale": FALLBACK_RATIONALE,
            "specialtyHint": None,
            "redFlagHit": None,
            "usedStub": True,
            "llmMode": "none",
        }

    async def events():
        for chunk in _word_chunks(reply_text):
            yield {"event": "token", "data": json.dumps({"text": chunk})}
        yield {"event": "result", "data": json.dumps(result)}

    return EventSourceResponse(events())
