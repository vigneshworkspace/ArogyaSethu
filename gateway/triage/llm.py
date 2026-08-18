"""The ONLY module that talks to the online LLMs (§12).

``complete`` dispatches to Groq (primary, OpenAI-compatible API) or Gemini
(fallback) and returns the RAW response text; the orchestrator owns
fence-stripping, JSON parsing, the single retry, and the YELLOW fallback, so
that logic is identical whichever backend answered (or a raw MedGemma engine
later, Job 5).
"""

import os

import httpx
from google import genai
from google.genai import types

from .prompts import MUST_CONCLUDE_INSTRUCTION, RETRY_INSTRUCTION

# specialtyHint is deliberately left as a plain nullable STRING (no enum) —
# nullable+enum handling is unreliable across Gemini schema versions. The
# pydantic validator in schemas.py (TriageLLMOutput) is the authority that
# coerces out-of-list values to null.
RESPONSE_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "level": types.Schema(type=types.Type.STRING, enum=["RED", "YELLOW", "GREEN", "BLUE"]),
        "rationale": types.Schema(type=types.Type.STRING),
        "followUpQuestion": types.Schema(type=types.Type.STRING, nullable=True),
        "specialtyHint": types.Schema(type=types.Type.STRING, nullable=True),
    },
    required=["level", "rationale"],
)

# TriageState message roles (§8.1) -> Gemini Content roles.
_ROLE_MAP = {"patient": "user", "assistant": "model"}


def _apply_instruction_suffix(
    messages: list[dict], *, retry: bool, must_conclude: bool
) -> list[str]:
    """Return the message texts with MUST_CONCLUDE / RETRY appended to the
    last patient turn when flagged (shared by both backends)."""
    texts = [m["text"] for m in messages]
    last_patient_index = None
    for index, message in enumerate(messages):
        if message["role"] == "patient":
            last_patient_index = index
    if last_patient_index is not None and (must_conclude or retry):
        suffix = ""
        if must_conclude:
            suffix += " " + MUST_CONCLUDE_INSTRUCTION
        if retry:
            suffix += " " + RETRY_INSTRUCTION
        texts[last_patient_index] = texts[last_patient_index] + suffix
    return texts


class LLMUnavailable(Exception):
    """Raised only for the "cannot even attempt this call" precondition
    (no GROQ_API_KEY and no GEMINI_API_KEY configured) — checked before any
    network call.

    A genuine Gemini API error/timeout is deliberately NOT caught here and
    NOT converted to this exception: it propagates as whatever the SDK
    raises, so the orchestrator's retry-then-fallback path (identical to an
    invalid-JSON response) handles it. Only the precondition failure short-
    circuits straight to the fallback (retrying with no key would never
    help).
    """


def gemini_complete(
    system_prompt: str,
    messages: list[dict],
    *,
    retry: bool = False,
    must_conclude: bool = False,
) -> str:
    """Call Gemini with structured-JSON output enforced; return the raw
    response text for the orchestrator to parse.

    ``messages`` is the full turn history (``{"role": "patient"|"assistant",
    "text": str}``, §8.1 shape), oldest first, ending with the current
    patient utterance. It becomes alternating user/model ``contents``; the
    last patient ("user") turn gets ``MUST_CONCLUDE_INSTRUCTION`` and/or
    ``RETRY_INSTRUCTION`` appended when flagged.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise LLMUnavailable("GEMINI_API_KEY is not set")

    client = genai.Client(api_key=api_key)
    model = os.environ.get("GEMINI_MODEL", "gemini-2.0-flash")

    texts = _apply_instruction_suffix(messages, retry=retry, must_conclude=must_conclude)

    contents = [
        types.Content(role=_ROLE_MAP[message["role"]], parts=[types.Part.from_text(text=text)])
        for message, text in zip(messages, texts)
    ]

    config = types.GenerateContentConfig(
        temperature=0.2,
        system_instruction=system_prompt,
        response_mime_type="application/json",
        response_schema=RESPONSE_SCHEMA,
    )

    response = client.models.generate_content(model=model, contents=contents, config=config)
    return response.text


def groq_complete(
    system_prompt: str,
    messages: list[dict],
    *,
    retry: bool = False,
    must_conclude: bool = False,
) -> str:
    """Call Groq (OpenAI-compatible chat completions) in JSON mode; return the
    raw response text for the orchestrator to parse.

    Same message-shaping contract as ``gemini_complete``. JSON mode
    (``response_format: json_object``) enforces valid JSON but not the §8.4
    schema — the pydantic validator downstream remains the authority, exactly
    as it is for Gemini.
    """
    api_key = os.environ.get("GROQ_API_KEY", "")
    if not api_key:
        raise LLMUnavailable("GROQ_API_KEY is not set")

    model = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
    texts = _apply_instruction_suffix(messages, retry=retry, must_conclude=must_conclude)

    chat_messages = [{"role": "system", "content": system_prompt}] + [
        {"role": "user" if message["role"] == "patient" else "assistant", "content": text}
        for message, text in zip(messages, texts)
    ]

    response = httpx.post(
        "https://api.groq.com/openai/v1/chat/completions",
        json={
            "model": model,
            "messages": chat_messages,
            "temperature": 0.2,
            "max_completion_tokens": 512,
            "response_format": {"type": "json_object"},
        },
        headers={
            "Authorization": f"Bearer {api_key}",
            # Cloudflare in front of api.groq.com 403s default python UAs.
            "User-Agent": "arogya-sethu-gateway/1.0",
        },
        timeout=30.0,
    )
    response.raise_for_status()
    return response.json()["choices"][0]["message"]["content"]


def complete(
    system_prompt: str,
    messages: list[dict],
    *,
    retry: bool = False,
    must_conclude: bool = False,
) -> str:
    """Provider chain: Groq if GROQ_API_KEY is set, else Gemini, else
    LLMUnavailable. Genuine API errors propagate for the orchestrator's
    retry-then-fallback path."""
    if os.environ.get("GROQ_API_KEY", ""):
        return groq_complete(system_prompt, messages, retry=retry, must_conclude=must_conclude)
    return gemini_complete(system_prompt, messages, retry=retry, must_conclude=must_conclude)
