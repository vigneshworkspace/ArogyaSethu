"""L1 red-flag matcher (§8.3).

Python mirror of app/src/triage/redflags.ts (Task 3): same rules file
(gateway/rules/redflags.v1.yaml, synced byte-for-byte from app/assets/rules/
by app/scripts/sync-rules.mjs), same matching semantics, same file-order
determinism. This is the safety-critical layer — L1 runs before any model on
every utterance and an L1 RED can never be overridden (§17.1), so a malformed
rules file must fail loudly at load time rather than silently matching
nothing.
"""

from pathlib import Path
from typing import NotRequired, TypedDict

import yaml

DEFAULT_RULES_PATH = Path(__file__).parent.parent / "rules" / "redflags.v1.yaml"


class Rule(TypedDict):
    id: str
    any: list[str]
    with_any: NotRequired[list[str]]


def load_rules(path: str | Path = DEFAULT_RULES_PATH) -> list[Rule]:
    """Load and validate the red-flag rules file.

    Raises ``ValueError`` on any malformed content (missing/duplicate ids,
    empty phrase lists, wrong version, ...) — the process must not start with
    a broken safety file.
    """
    with open(path, "r", encoding="utf-8") as fh:
        try:
            data = yaml.safe_load(fh)
        except yaml.YAMLError as exc:
            raise ValueError(f"redflags rules file is not valid YAML ({path}): {exc}") from exc

    if not isinstance(data, dict) or data.get("version") != 1:
        raise ValueError(f"redflags rules file must have top-level 'version: 1' ({path})")

    raw_rules = data.get("rules")
    if not isinstance(raw_rules, list) or not raw_rules:
        raise ValueError(f"redflags rules file must contain a non-empty 'rules' list ({path})")

    rules: list[Rule] = []
    seen_ids: set[str] = set()
    for index, raw_rule in enumerate(raw_rules):
        if not isinstance(raw_rule, dict):
            raise ValueError(f"rule at index {index} is not a mapping ({path})")

        rule_id = raw_rule.get("id")
        if not isinstance(rule_id, str) or not rule_id.strip():
            raise ValueError(f"rule at index {index} is missing a non-empty 'id' ({path})")
        if rule_id in seen_ids:
            raise ValueError(f"duplicate rule id '{rule_id}' ({path})")
        seen_ids.add(rule_id)

        any_phrases = raw_rule.get("any")
        if (
            not isinstance(any_phrases, list)
            or not any_phrases
            or not all(isinstance(phrase, str) and phrase for phrase in any_phrases)
        ):
            raise ValueError(
                f"rule '{rule_id}' must have a non-empty list of non-empty 'any' phrases ({path})"
            )

        rule: Rule = {"id": rule_id, "any": any_phrases}

        with_any = raw_rule.get("with_any")
        if with_any is not None:
            if not isinstance(with_any, list) or not with_any or not all(
                isinstance(phrase, str) and phrase for phrase in with_any
            ):
                raise ValueError(f"rule '{rule_id}' has an invalid 'with_any' list ({path})")
            rule["with_any"] = with_any

        rules.append(rule)

    return rules


def _normalize(text: str) -> str:
    """Same normalization as the TS matcher: lowercase + curly apostrophe fold.

    Without folding ``'`` (U+2019, what mobile keyboards autocorrect to) to a
    plain apostrophe, phrases like "can't breathe" would never match.
    """
    return text.lower().replace("’", "'")


def scan_red_flags(utterance: str, rules: list[Rule]) -> str | None:
    """Return the first matching rule id, or ``None``.

    Runs on the FULL, untruncated utterance (§17.1) — red-flag scanning must
    see everything the patient typed, including text past any length cap
    applied later during feature extraction. A rule fires when any ``any``
    phrase is a substring AND, if ``with_any`` is present, any of those
    phrases is also a substring. Rules are evaluated in file order for
    deterministic, cross-language-identical results.
    """
    normalized = _normalize(utterance)

    for rule in rules:
        if not any(phrase in normalized for phrase in rule["any"]):
            continue
        with_any = rule.get("with_any")
        if with_any and not any(phrase in normalized for phrase in with_any):
            continue
        return rule["id"]

    return None
