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
  * Safe — the Gemini key lives server-side (settings.GEMINI_API_KEY), never
    the browser. If no key is configured, we return a canned fallback so the
    demo still works offline / on a fresh clone.
  * Disclaimered — every reply ends with a "guidance, not a diagnosis" note.
"""
from __future__ import annotations

import logging

from django.conf import settings

logger = logging.getLogger(__name__)

# Supported languages match the frontend i18n set (data/translations.ts).
SUPPORTED_LANGUAGES = {"en", "hi", "es"}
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

_LANGUAGE_NAMES = {"en": "English", "hi": "Hindi", "es": "Spanish"}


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

    @classmethod
    def _generate(cls, system_prompt: str, user_prompt: str, language: str) -> str:
        """Call Google GenAI; return raw model text (no disclaimer yet).

        Raises on any failure so callers can fall back to canned text.
        """
        api_key = getattr(settings, "GEMINI_API_KEY", "")
        if not api_key:
            raise RuntimeError("GEMINI_API_KEY not configured")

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
