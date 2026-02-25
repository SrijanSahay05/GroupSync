"""
GroupSync — Agents API Routes
"""
import os

import httpx
from fastapi import APIRouter, File, HTTPException, UploadFile
from pydantic import BaseModel

router = APIRouter()


# ── Existing: generic LLM invocation ─────────────────────────────────────────

class AgentRequest(BaseModel):
    """Request model for agent invocation."""
    message: str
    conversation_id: str | None = None
    model: str | None = None


class AgentResponse(BaseModel):
    """Response model for agent invocation."""
    response: str
    conversation_id: str | None = None
    metadata: dict = {}


@router.post("/invoke", response_model=AgentResponse)
async def invoke_agent(request: AgentRequest):
    """
    Invoke an AI agent with the given message.
    This is a placeholder — implement your agent logic in graphs/ or chains/.
    """
    try:
        from config import get_llm

        llm = get_llm(model=request.model)
        result = llm.invoke(request.message)

        return AgentResponse(
            response=result.content,
            conversation_id=request.conversation_id,
            metadata={"model": request.model or "default"},
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/models")
async def list_models():
    """List available Ollama models."""
    ollama_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434")
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(f"{ollama_url}/api/tags", timeout=10.0)
            resp.raise_for_status()
            return resp.json()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Ollama unavailable: {str(e)}")


# ── Event Ingestion ───────────────────────────────────────────────────────────

@router.get("/ingest/health")
async def ingest_health():
    """
    Check that Ollama is reachable and the configured model is available.
    Returns 200 if ready, 503 if Ollama is down or the model is missing.
    """
    ollama_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434")
    model_name = os.environ.get("OLLAMA_MODEL", "llama3.2")

    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(f"{ollama_url}/api/tags", timeout=8.0)
            resp.raise_for_status()
            tags = resp.json()

        available = [m.get("name", "") for m in tags.get("models", [])]
        # Accept both "llama3.2" and "llama3.2:latest" style names
        model_ready = any(
            m == model_name or m.startswith(f"{model_name}:")
            for m in available
        )

        if not model_ready:
            raise HTTPException(
                status_code=503,
                detail=(
                    f"Model '{model_name}' not found in Ollama. "
                    f"Available: {available}. "
                    f"Run: ollama pull {model_name}"
                ),
            )

        return {
            "status": "ready",
            "ollama_url": ollama_url,
            "model": model_name,
            "available_models": available,
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Ollama unavailable: {exc}")


@router.post("/ingest/event")
async def ingest_event(file: UploadFile = File(...)):
    """
    Upload a PDF or plain-text event briefing document.
    Returns ExtractedEventData with all GroupSync event fields the model could infer.

    - Accepts: .pdf, .txt, .md
    - Max size: ~10 MB (document text truncated to 12 000 chars internally)
    - Model: Ollama llama3.2 (configurable via OLLAMA_MODEL env)
    """
    # Validate content type / extension before reading bytes
    filename = file.filename or ""
    allowed_exts = (".pdf", ".txt", ".md", ".text")
    if not any(filename.lower().endswith(ext) for ext in allowed_exts):
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{filename}'. Upload a PDF or plain-text file.",
        )

    raw_bytes = await file.read()
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=422, detail="Uploaded file is empty.")
    if len(raw_bytes) > 10 * 1024 * 1024:  # 10 MB guard
        raise HTTPException(status_code=413, detail="File too large (max 10 MB).")

    # Step 1: Extract text
    try:
        from tools.pdf_reader import extract_text
        document_text = extract_text(filename, raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # Step 2: Run LLM extraction chain
    try:
        from chains.event_extractor import extract_event_from_text
        extracted = await extract_event_from_text(document_text)
    except ValueError as exc:
        raise HTTPException(status_code=502, detail=f"LLM extraction failed: {exc}")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=503,
            detail=(
                f"Could not reach Ollama or the model timed out: {exc}. "
                "Ensure Ollama is running and 'llama3.2' is pulled."
            ),
        )

    return extracted.model_dump()
