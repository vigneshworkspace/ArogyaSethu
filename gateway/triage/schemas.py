"""Pydantic schemas for the triage brain (§8.1 / §8.4 / §8.5).

Field names are snake_case (Pythonic) with camelCase aliases so the wire
format matches app/src/triage/types.ts exactly, mirroring how
djangorestframework-camel-case does it on the Django side. ``populate_by_name
=True`` lets callers construct instances with either naming convention;
``model_dump(by_alias=True)`` produces the camelCase JSON that ships on the
wire.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Level = Literal["RED", "YELLOW", "GREEN", "BLUE"]

LEVEL_ORDER: dict[Level, int] = {"RED": 3, "YELLOW": 2, "GREEN": 1, "BLUE": 0}

# The ten §8.4 specialty values. Kept in sync BY HAND with the specialty list
# embedded verbatim inside prompts.SYSTEM_PROMPT_TEMPLATE — that template is
# frozen PRD text (§8.4) so this tuple is not interpolated into it; if the PRD
# ever changes the specialty list, update both places.
SPECIALTIES: tuple[str, ...] = (
    "General Physician",
    "Cardiologist",
    "Neurologist",
    "Pediatrician",
    "Dermatologist",
    "Orthopedic",
    "Gastroenterologist",
    "Pulmonologist",
    "ENT",
    "Gynecologist",
)


def max_level(a: Level | None, b: Level | None) -> Level | None:
    """Null-safe max by LEVEL_ORDER.

    Used to enforce the level floor (§8.2 step 5, §17.2): a level may only
    ever rise, never fall, once any layer has proposed it.
    """
    if a is None:
        return b
    if b is None:
        return a
    return a if LEVEL_ORDER[a] >= LEVEL_ORDER[b] else b


class TriageLLMOutput(BaseModel):
    """Parsed shape of the L3 JSON response (§8.4).

    ``specialty_hint`` is validated against ``SPECIALTIES``; any value outside
    that list (including the model hallucinating something like "Wizard") is
    coerced to ``None`` rather than rejected — the JSON is otherwise valid and
    should not trigger a retry over a field the app treats as optional
    metadata.
    """

    model_config = ConfigDict(populate_by_name=True)

    level: Level
    rationale: str
    follow_up_question: str | None = Field(default=None, alias="followUpQuestion")
    specialty_hint: str | None = Field(default=None, alias="specialtyHint")

    @field_validator("specialty_hint")
    @classmethod
    def _coerce_unknown_specialty(cls, value: str | None) -> str | None:
        if value is not None and value not in SPECIALTIES:
            return None
        return value


class TranscriptMessage(BaseModel):
    """One turn of the conversation transcript (§8.1 ``TriageState.messages``)."""

    role: Literal["patient", "assistant"]
    text: str


class TriageResultModel(BaseModel):
    """Terminal triage result (§8.5), camelCase on the wire.

    ``specialty_hint`` and ``red_flag_hit`` are always-present-but-nullable
    (no default -> required field, ``None`` is a valid value). ``cough_
    result_id`` mirrors the TS ``coughResultId?:`` optional key: it may be
    entirely absent, so it defaults to ``None``.
    """

    model_config = ConfigDict(populate_by_name=True)

    session_id: str = Field(alias="sessionId")
    level: Level
    rationale: str
    specialty_hint: str | None = Field(alias="specialtyHint")
    layer_used: Literal["L1", "L2", "L3", "fallback"] = Field(alias="layerUsed")
    red_flag_hit: str | None = Field(alias="redFlagHit")
    used_stub: bool = Field(alias="usedStub")
    llm_mode: Literal["gemini", "medgemma-local", "none"] = Field(alias="llmMode")
    transcript: list[TranscriptMessage]
    cough_result_id: str | None = Field(default=None, alias="coughResultId")
    created_at: str = Field(alias="createdAt")
