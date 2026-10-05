"""Channel-agnostic AI service.

This module is the single source of truth for all AI replies. It is
deliberately transport-agnostic: it knows nothing about HTTP requests, SMS,
or who is calling. That lets the SAME logic serve:

  1. The in-app REST endpoints today (ai/views.py -> /api/ai/chat, /api/ai/symptoms).
  2. A future SMS webhook (Phase 2) — see the worked example at the bottom of
     this file. The SMS gateway view would parse the inbound text + sender's
     language and call `AIService.chat(prompt, language)` UNCHANGED.

Key properties (from the PRD):
  * Multilingual — replies in the patient's language (en / hi / es).
  * Safe — the LLM keys live server-side (settings.GROQ_API_KEY /
    settings.GEMINI_API_KEY), never the browser. Provider order: Groq first,
    then Gemini, then a canned fallback so the demo still works offline / on
    a fresh clone with no keys at all.
  * Disclaimered — every reply ends with a "guidance, not a diagnosis" note.
"""
from __future__ import annotations

import json
import logging
from typing import Any, Iterator

from django.conf import settings

logger = logging.getLogger(__name__)

# Supported languages match the frontend i18n set (data/translations.ts),
# plus "es" kept for the legacy SMS design docs.
_LANGUAGE_NAMES = {
    "en": "English",
    "hi": "Hindi",
    "bn": "Bengali",
    "te": "Telugu",
    "mr": "Marathi",
    "ta": "Tamil",
    "ur": "Urdu",
    "gu": "Gujarati",
    "kn": "Kannada",
    "or": "Odia",
    "ml": "Malayalam",
    "pa": "Punjabi",
    "as": "Assamese",
    "es": "Spanish",
}
SUPPORTED_LANGUAGES = set(_LANGUAGE_NAMES)
DEFAULT_LANGUAGE = "en"

# "Guidance, not a diagnosis" safeguard appended to every reply, localized.
_DISCLAIMERS = {
    "en": (
        "\n\nNote: This is general guidance, not a diagnosis. "
        "Please consult a qualified doctor."
    ),
    "hi": (
        "\n\nनोट: यह केवल सामान्य जानकारी है, कोई निदान नहीं। "
        "कृपया किसी योग्य डॉक्टर से सलाह लें।"
    ),
    "es": (
        "\n\nNota: Esta es orientación general, no un diagnóstico. "
        "Consulte a un médico calificado."
    ),
}

# Canned fallback replies used when no GEMINI_API_KEY is configured or the
# upstream call fails. Keeps the demo working with zero external dependencies.
_FALLBACK_CHAT = {
    "en": "Thank you for your message. A health worker will review it shortly. "
    "For urgent symptoms, please visit the nearest clinic.",
    "hi": "आपके संदेश के लिए धन्यवाद। एक स्वास्थ्यकर्मी जल्द ही इसकी समीक्षा करेगा। "
    "गंभीर लक्षणों के लिए निकटतम क्लिनिक जाएँ।",
    "es": "Gracias por tu mensaje. Un trabajador de salud lo revisará pronto. "
    "Para síntomas urgentes, visita la clínica más cercana.",
}
_FALLBACK_SYMPTOMS = {
    "en": "Based on what you described, monitor your symptoms, stay hydrated, "
    "and rest. Seek care if symptoms worsen or persist beyond a few days.",
    "hi": "आपके बताए अनुसार, अपने लक्षणों पर नज़र रखें, पर्याप्त पानी पिएँ और आराम करें। "
    "यदि लक्षण बढ़ें या कुछ दिनों से अधिक बने रहें तो डॉक्टर से मिलें।",
    "es": "Según lo que describes, vigila tus síntomas, mantente hidratado y "
    "descansa. Busca atención si empeoran o persisten varios días.",
}

class AIService:
    """Stateless façade over the LLM. All methods are class/staticmethods so
    any caller (REST view, SMS webhook, management command) can use it without
    instantiating or wiring dependencies."""

    @staticmethod
    def _normalize_language(language: str | None) -> str:
        lang = (language or DEFAULT_LANGUAGE).lower().strip()
        return lang if lang in SUPPORTED_LANGUAGES else DEFAULT_LANGUAGE

    @staticmethod
    def _with_disclaimer(text: str, language: str) -> str:
        return text.rstrip() + _DISCLAIMERS.get(language, _DISCLAIMERS["en"])

    @staticmethod
    def _groq_chat(messages: list[dict[str, Any]], tools: list[dict[str, Any]] | None = None) -> dict[str, Any]:
        """POST to Groq's OpenAI-compatible chat completions endpoint.

        Returns the first choice's `message` dict (may contain `content` and/or
        `tool_calls`). Raises on any failure so callers can fall back.
        # ponytail: stdlib urllib, no groq SDK — one POST, no new dependency.
        """
        import urllib.request

        api_key = getattr(settings, "GROQ_API_KEY", "")
        if not api_key:
            raise RuntimeError("GROQ_API_KEY not configured")

        payload: dict[str, Any] = {
            "model": getattr(settings, "GROQ_MODEL", "llama-3.3-70b-versatile"),
            "messages": messages,
            "temperature": 0.4,
            "max_completion_tokens": 1024,
        }
        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"
        request = urllib.request.Request(
            "https://api.groq.com/openai/v1/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                # Cloudflare in front of api.groq.com rejects urllib's default
                # "Python-urllib/x.y" UA with 403 "error code: 1010".
                "User-Agent": "arogya-sethu/1.0",
            },
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            data = json.loads(response.read().decode("utf-8"))
        return data["choices"][0]["message"]

    @classmethod
    def _generate(cls, system_prompt: str, user_prompt: str, language: str) -> str:
        """Call the configured LLM (Groq first, then Gemini); return raw text.

        Raises on any failure so callers can fall back to canned text.
        """
        if getattr(settings, "GROQ_API_KEY", ""):
            lang_name = _LANGUAGE_NAMES.get(language, "English")
            reply = cls._groq_chat(
                [
                    {"role": "system", "content": f"{system_prompt}\n\nAlways respond in {lang_name}."},
                    {"role": "user", "content": user_prompt},
                ]
            )
            return (reply.get("content") or "").strip()

        api_key = getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            raise RuntimeError("no AI provider configured (GROQ_API_KEY / GEMINI_API_KEY)")

        # Imported lazily so the package is optional at runtime.
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        lang_name = _LANGUAGE_NAMES.get(language, "English")
        full_prompt = (
            f"{system_prompt}\n\n"
            f"Always respond in {lang_name}.\n\n"
            f"User: {user_prompt}"
        )
        response = client.models.generate_content(
            model=getattr(settings, "GEMINI_MODEL", "gemini-1.5-flash"),
            contents=full_prompt,
            config=types.GenerateContentConfig(temperature=0.4),
        )
        return (response.text or "").strip()

    @classmethod
    def chat(cls, prompt: str, language: str | None = None) -> str:
        """General medical-information chat (MedChat).

        This is THE function the PRD calls for: takes a prompt + language,
        returns a reply. Same signature for REST today and SMS tomorrow.
        """
        language = cls._normalize_language(language)
        system_prompt = (
            "You are a friendly health information assistant for rural patients. "
            "Give simple, practical, non-alarming guidance. Never prescribe "
            "specific drugs or doses. Keep it short and clear."
        )
        try:
            reply = cls._generate(system_prompt, prompt, language)
            if not reply:
                raise RuntimeError("empty model response")
        except Exception as exc:  # noqa: BLE001 — fall back gracefully
            logger.warning("AIService.chat falling back to canned reply: %s", exc)
            reply = _FALLBACK_CHAT.get(language, _FALLBACK_CHAT["en"])
        return cls._with_disclaimer(reply, language)

    @classmethod
    def analyze_symptoms(cls, symptoms: str, language: str | None = None) -> str:
        """Symptom-checker guidance (SymptomChecker)."""
        language = cls._normalize_language(language)
        system_prompt = (
            "You are a triage assistant for rural patients. Given described "
            "symptoms, explain possible common causes in plain language, give "
            "safe self-care steps, and clearly state when to see a doctor or "
            "go to a clinic urgently. Do NOT give a definitive diagnosis."
        )
        try:
            reply = cls._generate(system_prompt, symptoms, language)
            if not reply:
                raise RuntimeError("empty model response")
        except Exception as exc:  # noqa: BLE001
            logger.warning("AIService.analyze_symptoms falling back: %s", exc)
            reply = _FALLBACK_SYMPTOMS.get(language, _FALLBACK_SYMPTOMS["en"])
        return cls._with_disclaimer(reply, language)

    # ------------------------------------------------------------------
    # MedChat with tools (search doctors / request location / start call /
    # analyze uploaded X-ray or cough audio via the mock ML slots).
    # ------------------------------------------------------------------

    _CHAT_SYSTEM_PROMPT = (
        "You are MedChat, a friendly health assistant for rural patients on the "
        "Arogya Sethu telehealth platform. Give simple, practical, non-alarming "
        "guidance. Never prescribe specific drugs or doses, never give a "
        "definitive diagnosis.\n"
        "You have tools: search_doctors finds verified doctors on this platform "
        "(use it whenever the user wants a doctor); request_location asks the "
        "user's device for their location when you need to find doctors nearby "
        "and no city was given; start_video_call connects the user to a chosen "
        "doctor — only after they clearly asked to connect.\n"
        "If an uploaded X-ray or cough recording was analyzed, the result is in "
        "the [Context] block — explain it in plain words and remind the user it "
        "is a screening aid, not a diagnosis."
    )

    @classmethod
    def chat_turn(
        cls,
        message: str,
        language: str | None = None,
        history: list[dict[str, str]] | None = None,
        location: dict[str, Any] | None = None,
        image=None,
        audio=None,
    ) -> dict[str, Any]:
        """One MedChat turn. Returns {"reply": str, "actions": [ui actions]}.

        Attachments are analyzed by the mock ML slots (ai/ml_mocks.py)
        deterministically — the LLM then explains the result; it does not decide
        whether to run them. TODO(user): real models drop into ml_mocks.py.
        """
        from . import ml_mocks

        language = cls._normalize_language(language)
        actions: list[dict[str, Any]] = []
        context_notes: list[str] = []
        analyses: list[dict[str, Any]] = []

        for kind, upload in (("xray", image), ("cough", audio)):
            if upload is None:
                continue
            analyze = ml_mocks.analyze_xray if kind == "xray" else ml_mocks.analyze_cough
            analysis = analyze(getattr(upload, "name", "upload"), getattr(upload, "size", 0) or 0)
            analyses.append(analysis)
            actions.append({"type": "analysis", "analysis": analysis})
            context_notes.append(f"Uploaded {kind} analyzed by the screening model: {json.dumps(analysis)}")
        if location and location.get("lat") is not None:
            context_notes.append(
                f"The user's current location is lat {location.get('lat')}, lng {location.get('lng')}."
            )

        try:
            reply = cls._generate_with_tools(message, language, history or [], context_notes, actions)
            if not reply:
                raise RuntimeError("empty model response")
        except Exception as exc:  # noqa: BLE001 — keyless/offline demo path
            logger.warning("AIService.chat_turn falling back: %s", exc)
            reply = cls._fallback_turn(message, language, actions, analyses)
        return {"reply": cls._with_disclaimer(reply, language), "actions": actions}

    @classmethod
    def _generate_with_tools(
        cls,
        message: str,
        language: str,
        history: list[dict[str, str]],
        context_notes: list[str],
        actions: list[dict[str, Any]],
    ) -> str:
        """LLM function-calling loop (Groq first, then Gemini). Raises on any failure."""
        from . import tools as chat_tools

        if getattr(settings, "GROQ_API_KEY", ""):
            return cls._groq_tool_loop(message, language, history, context_notes, actions)

        api_key = getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            raise RuntimeError("no AI provider configured (GROQ_API_KEY / GEMINI_API_KEY)")

        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        lang_name = _LANGUAGE_NAMES.get(language, "English")
        config = types.GenerateContentConfig(
            temperature=0.4,
            tools=[types.Tool(function_declarations=chat_tools.TOOL_DECLARATIONS)],
            system_instruction=(
                f"{cls._CHAT_SYSTEM_PROMPT}\n\nAlways respond in {lang_name}."
            ),
        )

        contents: list[Any] = []
        for h in history[-12:]:
            text = (h.get("text") or "").strip()
            if not text:
                continue
            role = "model" if h.get("role") == "ai" else "user"
            contents.append(types.Content(role=role, parts=[types.Part.from_text(text=text)]))
        user_text = message
        if context_notes:
            user_text += "\n\n[Context]\n" + "\n".join(context_notes)
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text=user_text)]))

        model = getattr(settings, "GEMINI_MODEL", "gemini-1.5-flash")
        for _ in range(4):  # tool rounds cap
            response = client.models.generate_content(model=model, contents=contents, config=config)
            calls = response.function_calls or []
            if not calls:
                return (response.text or "").strip()
            contents.append(response.candidates[0].content)
            parts = [
                types.Part.from_function_response(
                    name=call.name,
                    response={"result": chat_tools.execute_tool(call.name, dict(call.args or {}), actions)},
                )
                for call in calls
            ]
            contents.append(types.Content(role="user", parts=parts))
        return ""  # too many tool rounds — treated as empty by caller

    @classmethod
    def _groq_tool_loop(
        cls,
        message: str,
        language: str,
        history: list[dict[str, str]],
        context_notes: list[str],
        actions: list[dict[str, Any]],
    ) -> str:
        """Groq (OpenAI-style) function-calling loop. Raises on any failure."""
        from . import tools as chat_tools

        lang_name = _LANGUAGE_NAMES.get(language, "English")
        messages: list[dict[str, Any]] = [
            {"role": "system", "content": f"{cls._CHAT_SYSTEM_PROMPT}\n\nAlways respond in {lang_name}."}
        ]
        for h in history[-12:]:
            text = (h.get("text") or "").strip()
            if not text:
                continue
            role = "assistant" if h.get("role") == "ai" else "user"
            messages.append({"role": role, "content": text})
        user_text = message
        if context_notes:
            user_text += "\n\n[Context]\n" + "\n".join(context_notes)
        messages.append({"role": "user", "content": user_text})

        openai_tools = [{"type": "function", "function": decl} for decl in chat_tools.TOOL_DECLARATIONS]
        for _ in range(4):  # tool rounds cap
            reply = cls._groq_chat(messages, tools=openai_tools)
            calls = reply.get("tool_calls") or []
            if not calls:
                return (reply.get("content") or "").strip()
            messages.append(reply)
            for call in calls:
                fn = call.get("function") or {}
                try:
                    args = json.loads(fn.get("arguments") or "{}")
                except ValueError:
                    args = {}
                result = chat_tools.execute_tool(fn.get("name") or "", args, actions)
                messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": call.get("id"),
                        "name": fn.get("name"),
                        "content": json.dumps(result),
                    }
                )
        return ""  # too many tool rounds — treated as empty by caller

    @classmethod
    def _fallback_turn(
        cls,
        message: str,
        language: str,
        actions: list[dict[str, Any]],
        analyses: list[dict[str, Any]],
    ) -> str:
        """Keyless/offline demo routing: attachments and doctor intent still work."""
        from . import tools as chat_tools

        if analyses:
            lines = []
            for a in analyses:
                label = "X-ray" if a.get("kind") == "xray" else "Cough recording"
                lines.append(f"{label}: {a.get('impression')} (confidence {a.get('confidence')}%)")
            return "Here is what the screening model found:\n" + "\n".join(lines)

        lowered = message.lower()
        if any(k in lowered for k in ("doctor", "specialist", "clinic", "डॉक्टर", "consult")):
            result = chat_tools.execute_tool("search_doctors", {}, actions)
            if result.get("count"):
                return "Here are verified doctors available on the platform — tap one to view or call."
        return _FALLBACK_CHAT.get(language, _FALLBACK_CHAT["en"])

    @classmethod
    def chat_stream(
        cls,
        message: str,
        language: str | None = None,
        history: list[dict[str, str]] | None = None,
        location: dict[str, Any] | None = None,
        image=None,
        audio=None,
    ) -> Iterator[str]:
        """SSE lines for one chat turn: text chunks, then actions, then [DONE].

        # ponytail: fake-streams the finished reply in word chunks; swap to
        # generate_content_stream if real token latency ever matters.
        """
        result = cls.chat_turn(message, language, history, location, image, audio)
        words = result["reply"].split(" ")
        for i in range(0, len(words), 6):
            chunk = " ".join(words[i : i + 6])
            if i + 6 < len(words):
                chunk += " "
            yield f"data: {json.dumps({'text': chunk})}\n\n"
        if result["actions"]:
            yield f"data: {json.dumps({'actions': result['actions']})}\n\n"
        yield "data: [DONE]\n\n"


# ---------------------------------------------------------------------------
# FUTURE: SMS webhook (Phase 2) — illustrative only, not wired into urls yet.
# When the SMS channel ships, a gateway (e.g. Twilio / an India-friendly
# provider) will POST inbound texts to a webhook view. That view extracts the
# message body + the sender's preferred language and calls the SAME service:
#
#     from ai.services import AIService
#
#     def sms_webhook(request):
#         body = request.POST["Body"]              # inbound SMS text
#         language = lookup_language(request.POST["From"])  # sender preference
#         reply = AIService.chat(body, language)   # <-- identical call path
#         return sms_gateway_response(reply)       # send the reply back as SMS
#
# No change to AIService is needed — that is the point of keeping it
# channel-agnostic.
# ---------------------------------------------------------------------------
