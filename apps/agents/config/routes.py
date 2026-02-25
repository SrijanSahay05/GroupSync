"""
FORGE — Agents API Routes
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()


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
    import os
    import httpx

    ollama_url = os.environ.get("OLLAMA_BASE_URL", "http://host.docker.internal:11434")
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.get(f"{ollama_url}/api/tags", timeout=10.0)
            resp.raise_for_status()
            return resp.json()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Ollama unavailable: {str(e)}")
