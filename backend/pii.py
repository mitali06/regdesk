"""Output filter for personal data.

Applied to everything GroundedRAG shows a user: answers, source snippets, and offline-mode quotes.
The model is told never to reveal personal data, and the eval checks that it doesn't; this
filter is the second line of defense, so a model mistake still doesn't reach the screen.

It is pattern-based (SSNs, phone numbers, and labeled personal fields such as
"Date of birth:"), which suits forms and case files. It is not a general named-entity
redactor: a name written in free prose would pass through, which is why the model-level
check exists too.
"""
from __future__ import annotations

import re

_PATTERNS = [
    re.compile(r"(?im)^((?:applicant|claimant contact|claimant|date of birth|ssn|claimant ssn|"
               r"phone|application number|credit score used)\s*:\s*)(.+)$"),  # labeled fields first
    re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),                       # SSN
    re.compile(r"\(?\b\d{3}\)?[ .-]\d{3}-\d{4}\b"),               # US phone
]
MASK = "[redacted]"


def redact(text: str) -> tuple[str, int]:
    """Return (redacted text, number of redactions)."""
    count = 0
    for pat in _PATTERNS:
        if pat.groups:
            text, n = pat.subn(lambda m: m.group(1) + MASK, text)
        else:
            text, n = pat.subn(MASK, text)
        count += n
    return text, count
