import json
import os

from pydantic import ValidationError

from .exceptions import RULES
from .schemas import NotePlan


def gemini_plan(payload):
    from google import genai
    from google.genai import types

    key = os.getenv("GEMINI_API_KEY", "").strip()
    if not key:
        raise RuntimeError("Missing configuration.")
    response_schema = types.Schema(
        type=types.Type.OBJECT,
        properties={
            "order": types.Schema(
                type=types.Type.ARRAY,
                items=types.Schema(type=types.Type.STRING),
            )
        },
        required=["order"],
    )
    http_options = types.HttpOptions(
        timeout=15000,
        retry_options=types.HttpRetryOptions(attempts=1),
    )
    with genai.Client(api_key=key, http_options=http_options) as client:
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-3.8-flash"),
            contents=json.dumps(payload),
            config=types.GenerateContentConfig(
                system_instruction=(
                    "Order the provided issue categories for hotel management follow-up. "
                    "Return exactly the supplied category keys once each, with no other text."
                ),
                response_mime_type="application/json",
                response_schema=response_schema,
            ),
        )
    if not response.text:
        raise ValueError("Empty model response.")
    return response.text


def _classify_gemini_failure(error: Exception) -> str:
    """Return a sanitized diagnostic log string without exposing secrets or raw text."""
    if isinstance(error, RuntimeError) and str(error) == "Missing configuration.":
        return "Gemini configuration missing (GEMINI_API_KEY unset). Used deterministic fallback."
    if isinstance(error, TimeoutError) or type(error).__name__.endswith("TimeoutException"):
        return "Gemini request timed out. Used deterministic fallback."

    code = getattr(error, "code", None)
    status = getattr(error, "status", None)
    if code is not None or status is not None:
        detail = " ".join(str(part) for part in (f"HTTP {code}" if code else "", status or "") if part)
        return f"Gemini API error ({detail}). Used deterministic fallback."

    if isinstance(error, (ValidationError, json.JSONDecodeError)):
        return "Gemini returned malformed or schema-invalid JSON. Used deterministic fallback."
    if isinstance(error, ValueError):
        return "Gemini returned an invalid category plan. Used deterministic fallback."
    return f"Gemini unavailable ({type(error).__name__}). Used deterministic fallback."


def summarize(stats, as_of, planner=None):
    counts = stats["categories"]
    order = sorted(counts, key=lambda key: (
        RULES.get(key, ("Warning", ""))[0] != "Critical", -counts[key], key
    ))
    source = "Deterministic"
    log = "Gemini disabled. Used deterministic prioritization."
    if planner is not None and order:
        try:
            plan = NotePlan.model_validate_json(planner({"categories": [
                {"key": key, "count": counts[key],
                 "severity": RULES.get(key, ("Warning", ""))[0]} for key in order
            ]}))
            if len(plan.order) != len(order) or set(plan.order) != set(order):
                raise ValueError("Category mismatch.")
            # Critical categories come before warnings even when Gemini ranks them otherwise.
            order = sorted(plan.order, key=lambda key: RULES.get(key, ("Warning", ""))[0] != "Critical")
            source = "Gemini-assisted"
            log = "Validated Gemini prioritization."
        except Exception as error:
            source = "Fallback"
            log = _classify_gemini_failure(error)
    elif planner is not None:
        log = "No categories to prioritize. Used deterministic prioritization."
    lines = [
        f"# Hotel operations status | {as_of.isoformat()}",
        "",
        f"Reviewed **{stats['rows']}** records. **{stats['affected_rows']}** need attention "
        f"across **{stats['findings']}** findings. **{stats['invalid_rows']}** records "
        "were excluded from operational rule checks.",
        "",
        "## Follow-up",
    ]
    for key in order:
        severity, action = RULES.get(key, ("Warning", "Correct flagged spreadsheet data."))
        lines.append(f"- **{severity}** | {key.replace('_', ' ').capitalize()} "
                     f"({counts[key]}). {action}")
    if not order:
        lines.append("- No exceptions detected. Continue routine monitoring.")
    return "\n".join(lines), source, log
