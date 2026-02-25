"""
chains/event_extractor.py — Structured event extraction using Llama 3.2 via Ollama.

Given a raw document string this chain returns an ExtractedEventData Pydantic model
with all GroupSync Event fields that could be inferred, plus confidence metadata.
"""
from __future__ import annotations

import json
import os
import re
from typing import Optional

from pydantic import BaseModel, Field


# ── Output Schema ─────────────────────────────────────────────────────────────

class ExtractedEventData(BaseModel):
    """Structured event fields extracted from a document."""

    # Core identifiers
    name: Optional[str] = Field(None, description="Name / title of the event")
    venue_name: Optional[str] = Field(None, description="Venue or property name")
    description: Optional[str] = Field(None, description="Brief event description")

    # Location hints (TBO codes will be looked up from these by the planner)
    hotel_name_hint: Optional[str] = Field(None, description="Hotel name as written in the document")
    city_name_hint: Optional[str] = Field(None, description="City name as written in the document")
    country_name_hint: Optional[str] = Field(None, description="Country name as written in the document")

    # Dates (ISO 8601)
    start_date: Optional[str] = Field(None, description="Check-in / event start date, YYYY-MM-DD")
    end_date: Optional[str] = Field(None, description="Check-out / event end date, YYYY-MM-DD")
    validity_date: Optional[str] = Field(
        None, description="Booking deadline datetime, YYYY-MM-DDTHH:MM:SS"
    )

    # Guest info
    guest_nationality: Optional[str] = Field(
        None, description="ISO alpha-2 country code for guest nationality, e.g. IN, AE, GB"
    )
    estimated_rooms: Optional[int] = Field(None, description="Estimated number of rooms needed")

    # Extraction quality
    confidence_score: float = Field(
        0.0,
        ge=0.0,
        le=1.0,
        description="0–1 confidence in the overall extraction accuracy",
    )
    raw_warnings: list[str] = Field(
        default_factory=list,
        description="Field names the model is uncertain about",
    )


# ── Prompt ────────────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """\
You are a data extraction assistant for GroupSync — a hotel group booking platform.
Your task is to read an event briefing document and extract key fields needed to register
a hotel booking event on GroupSync.

Return ONLY a single valid JSON object with this exact schema (no markdown, no preamble):
{
  "name": "<event name or null>",
  "venue_name": "<venue/property name or null>",
  "description": "<1-3 sentence event description or null>",
  "hotel_name_hint": "<hotel name as stated in the document or null>",
  "city_name_hint": "<city name or null>",
  "country_name_hint": "<country name or null>",
  "start_date": "<YYYY-MM-DD or null>",
  "end_date": "<YYYY-MM-DD or null>",
  "validity_date": "<YYYY-MM-DDTHH:MM:SS or null, default to start_date minus 7 days at 23:59:59 if known>",
  "guest_nationality": "<ISO alpha-2 code e.g. IN, AE, GB — infer from context or null>",
  "estimated_rooms": <integer or null>,
  "confidence_score": <float 0.0-1.0>,
  "raw_warnings": ["list", "of", "uncertain", "field", "names"]
}

Rules:
- Use null (JSON null, not the string "null") for fields you cannot determine.
- Dates must be ISO 8601: YYYY-MM-DD for dates, YYYY-MM-DDTHH:MM:SS for datetimes.
- confidence_score: 1.0 = all fields extracted with high certainty, 0.0 = mostly guessed.
- raw_warnings: list the JSON key names where you are uncertain or guessing.
- Do NOT include any explanation outside the JSON object.
"""

_USER_TEMPLATE = """\
Extract the GroupSync event fields from the following document:

---
{document}
---

Return only the JSON object.
"""


# ── Extraction Function ───────────────────────────────────────────────────────

def _parse_llm_output(raw: str) -> ExtractedEventData:
    """Parse the LLM's JSON output, stripping any markdown fences."""
    # Strip markdown code fences if present
    clean = re.sub(r"```(?:json)?\s*", "", raw).strip()

    # Try to isolate the first {...} block
    match = re.search(r"\{.*\}", clean, re.DOTALL)
    if match:
        clean = match.group(0)

    try:
        data = json.loads(clean)
        return ExtractedEventData(**data)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"LLM returned invalid JSON: {exc}\n\nRaw output:\n{raw[:500]}") from exc


async def extract_event_from_text(document_text: str) -> ExtractedEventData:
    """
    Main extraction entry point.

    Args:
        document_text: Plain text content of the uploaded document.

    Returns:
        ExtractedEventData with all fields the model could infer.
    """
    from langchain_ollama import ChatOllama  # lazy import

    model_name = os.environ.get("OLLAMA_MODEL", "llama3.2")
    ollama_base_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434")

    llm = ChatOllama(
        model=model_name,
        base_url=ollama_base_url,
        temperature=0,          # deterministic extraction
        format="json",          # instruct Ollama to emit JSON mode
        num_predict=1024,       # sufficient for our schema
    )

    messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": _USER_TEMPLATE.format(document=document_text)},
    ]

    result = await llm.ainvoke(messages)
    raw_text: str = result.content if hasattr(result, "content") else str(result)

    extracted = _parse_llm_output(raw_text)

    # Post-process: fill validity_date default if missing but start_date is present
    if extracted.validity_date is None and extracted.start_date:
        try:
            from datetime import datetime, timedelta

            d = datetime.strptime(extracted.start_date, "%Y-%m-%d")
            deadline = d - timedelta(days=7)
            extracted.validity_date = deadline.strftime("%Y-%m-%dT23:59:59")
            extracted.raw_warnings.append(
                "validity_date (defaulted to start_date minus 7 days)"
            )
        except ValueError:
            pass  # Malformed start_date — leave validity_date as None

    return extracted
