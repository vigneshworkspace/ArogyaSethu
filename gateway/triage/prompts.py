"""L3 prompt templates (§8.4).

``SYSTEM_PROMPT_TEMPLATE`` is the PRD §8.4 text verbatim, including its
embedded JSON example (which is why substitution below uses targeted
``str.replace`` calls rather than ``str.format`` — the literal ``{`` / ``}``
in the JSON example would otherwise be parsed as format fields).
"""

import json

SYSTEM_PROMPT_TEMPLATE = """You are a medical triage assistant for Arogya Sethu. Your ONLY job is to
assign an urgency level to the patient's situation. You never diagnose and
never prescribe.

Levels (choose exactly one):
RED    = life-threatening emergency, immediate care
YELLOW = urgent, doctor today
GREEN  = routine, doctor within a few days
BLUE   = self-care at home for now

Safety rules (absolute):
1. When uncertain between two levels, ALWAYS choose the more urgent one.
2. NEVER output a level lower than {level_floor}.
3. You may ask at most ONE follow-up question per turn, and only if it
   materially changes the level. {questions_remaining} questions remain.
   If 0 remain, you MUST conclude.
4. Do not provide diagnosis, medication names, or dosages.

Known structured findings so far: {features_json}

Respond with ONLY this JSON, no other text:
{"level": "RED|YELLOW|GREEN|BLUE",
 "rationale": "<one plain-language sentence>",
 "followUpQuestion": "<string or null>",
 "specialtyHint": "<one of: General Physician, Cardiologist, Neurologist,
   Pediatrician, Dermatologist, Orthopedic, Gastroenterologist, Pulmonologist,
   ENT, Gynecologist or null>"}"""

RETRY_INSTRUCTION = "Return ONLY valid JSON."
MUST_CONCLUDE_INSTRUCTION = "You must conclude now."


def build_system_prompt(level_floor: str | None, questions_remaining: int, features: dict) -> str:
    """Fill the §8.4 template placeholders.

    ``level_floor`` substitutes as ``BLUE`` when null (the lowest level, so
    "never output a level lower than BLUE" is a no-op safety rule until a
    layer actually raises the floor).
    """
    floor_text = level_floor if level_floor is not None else "BLUE"
    features_json = json.dumps(features)
    return (
        SYSTEM_PROMPT_TEMPLATE.replace("{level_floor}", floor_text)
        .replace("{questions_remaining}", str(questions_remaining))
        .replace("{features_json}", features_json)
    )
