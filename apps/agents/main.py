"""
FORGE — Agents Service (FastAPI)
AI Agent layer powered by LangChain, LangGraph, and Ollama.
"""
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config.logging import configure_logging, RequestLoggingMiddleware

# Configure logging before creating the app
configure_logging()

app = FastAPI(
    title="FORGE Agents Service",
    description="AI Agent layer powered by LangChain, LangGraph, and Ollama",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# Add request logging middleware
app.add_middleware(RequestLoggingMiddleware)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("DJANGO_CORS_ORIGINS", "http://localhost:80").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    """Health check for the agents service."""
    return {
        "status": "healthy",
        "service": "agents",
        "version": "1.0.0",
    }


@app.get("/")
async def root():
    """Root endpoint."""
    return {
        "service": "FORGE Agents",
        "version": "1.0.0",
        "docs": "/docs",
    }


# Import and include routers
from config.routes import router as agents_router  # noqa: E402

app.include_router(agents_router, prefix="/api/agents", tags=["agents"])
