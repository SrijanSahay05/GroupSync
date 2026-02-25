"""
tools/pdf_reader.py — Extract plain text from an uploaded PDF or TXT file.

Returns at most MAX_CHARS characters to keep Llama 3.2 within its context window.
"""
from __future__ import annotations

import io

MAX_CHARS = 12_000  # ~ 3 000 tokens at 4 chars/token


def _read_pdf(data: bytes) -> str:
    """Extract text from a PDF byte buffer using pypdf."""
    try:
        import pypdf  # lazy import so the module loads even if pypdf is absent

        reader = pypdf.PdfReader(io.BytesIO(data))
        parts: list[str] = []
        for page in reader.pages:
            text = page.extract_text() or ""
            parts.append(text.strip())
        return "\n\n".join(parts)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Could not read PDF: {exc}") from exc


def extract_text(filename: str, data: bytes) -> str:
    """
    Determine file type by extension and extract text.

    Returns:
        Truncated plain text (max MAX_CHARS characters).

    Raises:
        ValueError: if the file type is unsupported or unreadable.
    """
    lower = filename.lower()

    if lower.endswith(".pdf"):
        text = _read_pdf(data)
    elif lower.endswith((".txt", ".md", ".text")):
        try:
            text = data.decode("utf-8", errors="replace")
        except Exception as exc:  # noqa: BLE001
            raise ValueError(f"Could not decode text file: {exc}") from exc
    else:
        raise ValueError(
            f"Unsupported file type: '{filename}'. "
            "Please upload a PDF (.pdf) or plain text (.txt / .md) file."
        )

    text = text.strip()
    if not text:
        raise ValueError("The uploaded document appears to be empty or image-only.")

    # Truncate with a clear notice so the LLM knows the document was cut
    if len(text) > MAX_CHARS:
        text = text[:MAX_CHARS] + "\n\n[Document truncated at 12,000 characters]"

    return text
