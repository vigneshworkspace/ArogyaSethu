"""Triage brain (§8) — Python orchestrator package.

Mirrors app/src/triage/ (TypeScript) exactly: same red-flag rules file, same
tree manifest, same feature-extraction algorithm, same L3 prompt. Used by the
chat endpoint (Task 10) now, and by voice (Job 3) and eval (Job 6) later.

Submodules are imported explicitly by callers (``from triage.schemas import
...``) rather than re-exported here, so importing the package never forces an
unused dependency (e.g. ``google-genai`` from llm.py) to be importable.
"""
