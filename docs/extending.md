# Building on GROUPSYNC OS — Extension Guide

This guide covers the canonical patterns for every type of extension the boilerplate supports. Follow these patterns and your code will inherit all the infrastructure (auth, pagination, error handling, task queuing, observability) for free.

---

## Table of Contents

1. [Adding a Django App](#1-adding-a-django-app)
2. [Adding a REST API Endpoint](#2-adding-a-rest-api-endpoint)
3. [Adding a Celery Task](#3-adding-a-celery-task)
4. [Adding a Scheduled Task (Celery Beat)](#4-adding-a-scheduled-task-celery-beat)
5. [Adding a FastAPI Agent Chain](#5-adding-a-fastapi-agent-chain)
6. [Adding a LangGraph Agent](#6-adding-a-langgraph-agent)
7. [Adding a Custom LangChain Tool](#7-adding-a-custom-langchain-tool)
8. [Adding RAG / Vector Memory](#8-adding-rag--vector-memory)
9. [Adding a React Page](#9-adding-a-react-page)
10. [Adding a Zustand Store](#10-adding-a-zustand-store)
11. [Adding a shadcn/ui Component](#11-adding-a-shadcnui-component)
12. [Adding an Axios API Module](#12-adding-an-axios-api-module)

---

## 1. Adding a Django App

### Create the app

```bash
docker compose -f docker-compose.dev.yml exec api python manage.py startapp <app_name>
```

This creates the app directory inside the container at `/app/<app_name>`. Because `./apps/api` is volume-mounted, the files appear on your host immediately.

### Register it

```python
# apps/api/config/settings/base.py
LOCAL_APPS = [
    "accounts",
    "core",
    "health",
    "<app_name>",   # add here
]
```

### Extend base models

Always inherit from `core` base models instead of `models.Model` directly:

```python
# apps/api/<app_name>/models.py
from core.models import TimeStampedModel, SoftDeleteModel

class Article(TimeStampedModel):
    title = models.CharField(max_length=255)
    body  = models.TextField()
    author = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="articles",
    )

class Draft(SoftDeleteModel):
    """Draft supports soft delete — call draft.soft_delete() instead of delete()."""
    title = models.CharField(max_length=255)
```

`TimeStampedModel` gives you a UUID PK, `created_at`, and `updated_at`.
`SoftDeleteModel` additionally gives you `is_deleted`, `deleted_at`, `soft_delete()`, and `restore()`.

### Generate and apply migrations

```bash
docker compose -f docker-compose.dev.yml exec api python manage.py makemigrations <app_name>
docker compose -f docker-compose.dev.yml exec api python manage.py migrate
```

---

## 2. Adding a REST API Endpoint

### Serializer

```python
# apps/api/<app_name>/serializers.py
from rest_framework import serializers
from .<app_name>.models import Article

class ArticleSerializer(serializers.ModelSerializer):
    class Meta:
        model  = Article
        fields = ("id", "title", "body", "author", "created_at", "updated_at")
        read_only_fields = ("id", "author", "created_at", "updated_at")
```

### View

Use DRF generic views and plug in core pagination and permissions:

```python
# apps/api/<app_name>/views.py
from rest_framework import generics, permissions
from core.pagination import StandardPagination
from core.permissions import IsOwner
from .models import Article
from .serializers import ArticleSerializer

class ArticleListCreateView(generics.ListCreateAPIView):
    serializer_class   = ArticleSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class   = StandardPagination

    def get_queryset(self):
        return Article.objects.filter(author=self.request.user)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

class ArticleDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class   = ArticleSerializer
    permission_classes = [permissions.IsAuthenticated, IsOwner]

    def get_queryset(self):
        return Article.objects.filter(author=self.request.user)
```

### URLs

```python
# apps/api/<app_name>/urls.py
from django.urls import path
from . import views

urlpatterns = [
    path("",         views.ArticleListCreateView.as_view(), name="article-list"),
    path("<uuid:pk>/", views.ArticleDetailView.as_view(),    name="article-detail"),
]
```

### Wire into the root URL conf

```python
# apps/api/config/urls.py
from django.urls import path, include

urlpatterns = [
    ...
    path("api/<app_name>/", include("<app_name>.urls")),
]
```

### Error responses

All errors are automatically wrapped by `core.exceptions.custom_exception_handler` into:

```json
{
  "error": {
    "code": "not_found",
    "message": "Not found.",
    "details": { "detail": "Not found." }
  }
}
```

Raise `core.exceptions.ServiceUnavailable` when an upstream service is not reachable.

### Writing tests

```python
# apps/api/<app_name>/tests.py
from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

User = get_user_model()

class ArticleTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user(
            email="test@example.com", password="testpass123"
        )
        self.client.force_authenticate(user=self.user)

    def test_create_article(self):
        resp = self.client.post("/api/articles/", {"title": "Hello", "body": "World"})
        self.assertEqual(resp.status_code, 201)
        self.assertEqual(resp.data["title"], "Hello")
```

Run with:

```bash
docker compose -f docker-compose.dev.yml exec api python manage.py test <app_name>
```

---

## 3. Adding a Celery Task

```python
# apps/api/<app_name>/tasks.py
from celery import shared_task
import logging

logger = logging.getLogger(__name__)

@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def process_article(self, article_id: str):
    """
    Long-running task example.
    Called with: process_article.delay(str(article.id))
    """
    try:
        from .models import Article
        article = Article.objects.get(id=article_id)
        # ... do expensive work ...
        logger.info("Processed article %s", article_id)
    except Article.DoesNotExist:
        logger.warning("Article %s not found, skipping", article_id)
    except Exception as exc:
        logger.error("Error processing article %s: %s", article_id, exc)
        raise self.retry(exc=exc)
```

Celery auto-discovers tasks via `app.autodiscover_tasks()` — no registration needed, just create the file.

Invoke from a view:

```python
from .<app_name>.tasks import process_article

# Fire and forget
process_article.delay(str(article.id))

# With a countdown (seconds)
process_article.apply_async(args=[str(article.id)], countdown=30)
```

---

## 4. Adding a Scheduled Task (Celery Beat)

Periodic tasks are stored in PostgreSQL and managed from Django Admin → Periodic Tasks.

1. Define the task function in `tasks.py` (same as above).
2. Open the Django Admin at `/admin/`.
3. Navigate to **Periodic Tasks → Add**.
4. Set the task path (`<app_name>.tasks.process_article`), interval, and any arguments.

Alternatively, register a schedule programmatically in a migration or a management command using `django_celery_beat.models.PeriodicTask` and `IntervalSchedule`.

---

## 5. Adding a FastAPI Agent Chain

LCEL (LangChain Expression Language) chains are the simplest agent pattern — linear pipelines of prompt → LLM → output parser.

```python
# apps/agents/chains/summarise.py
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from config import get_llm

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a concise summariser. Summarise the following text in 3 bullet points."),
    ("human", "{text}"),
])

def build_summarise_chain(model: str | None = None):
    llm = get_llm(model=model)
    return prompt | llm | StrOutputParser()
```

Register a route that uses it:

```python
# apps/agents/config/routes.py  (add to existing router)
from chains.summarise import build_summarise_chain

class SummariseRequest(BaseModel):
    text: str
    model: str | None = None

@router.post("/summarise")
async def summarise(request: SummariseRequest):
    chain = build_summarise_chain(model=request.model)
    result = await chain.ainvoke({"text": request.text})
    return {"summary": result}
```

---

## 6. Adding a LangGraph Agent

LangGraph is suited for multi-step, conditional, or cyclical agent loops.

```python
# apps/agents/graphs/research.py
from typing import TypedDict, Annotated
from langgraph.graph import StateGraph, END
from langchain_core.messages import HumanMessage, AIMessage
from config import get_llm

class ResearchState(TypedDict):
    messages: list
    sources:  list[str]
    final:    str

def call_llm(state: ResearchState) -> ResearchState:
    llm = get_llm()
    response = llm.invoke(state["messages"])
    state["messages"].append(response)
    return state

def should_continue(state: ResearchState) -> str:
    last = state["messages"][-1]
    if isinstance(last, AIMessage) and "DONE" in last.content:
        return "end"
    return "continue"

def build_research_graph():
    g = StateGraph(ResearchState)
    g.add_node("agent", call_llm)
    g.set_entry_point("agent")
    g.add_conditional_edges("agent", should_continue, {"continue": "agent", "end": END})
    return g.compile()
```

Expose it via a route:

```python
# apps/agents/config/routes.py
from graphs.research import build_research_graph
from langchain_core.messages import HumanMessage

@router.post("/research")
async def research(request: AgentRequest):
    graph = build_research_graph()
    state = {"messages": [HumanMessage(content=request.message)], "sources": [], "final": ""}
    result = await graph.ainvoke(state)
    return {"response": result["messages"][-1].content}
```

---

## 7. Adding a Custom LangChain Tool

```python
# apps/agents/tools/calculator.py
from langchain_core.tools import tool

@tool
def add_numbers(a: float, b: float) -> float:
    """Add two numbers together. Use this when the user asks for a sum."""
    return a + b

@tool
def web_search(query: str) -> str:
    """Search the web for real-time information. Returns a string of results."""
    # integrate with SerpAPI, Tavily, etc.
    raise NotImplementedError("Wire up your search API here.")
```

Pass tools to the LLM using `llm.bind_tools([add_numbers, web_search])` or in a LangGraph node via a `ToolNode`.

---

## 8. Adding RAG / Vector Memory

```python
# apps/agents/memory/store.py
from langchain_postgres import PGVector
from langchain_core.documents import Document
from config import get_embeddings
import os

def get_vector_store(collection: str = "default") -> PGVector:
    connection_string = (
        f"postgresql+psycopg2://{os.environ['POSTGRES_USER']}"
        f":{os.environ['POSTGRES_PASSWORD']}"
        f"@{os.environ['POSTGRES_HOST']}"
        f":{os.environ['POSTGRES_PORT']}"
        f"/{os.environ['POSTGRES_DB']}"
    )
    return PGVector(
        collection_name=collection,
        connection=connection_string,
        embeddings=get_embeddings(),
    )

def add_documents(docs: list[Document], collection: str = "default"):
    store = get_vector_store(collection)
    store.add_documents(docs)

def similarity_search(query: str, k: int = 4, collection: str = "default") -> list[Document]:
    store = get_vector_store(collection)
    return store.similarity_search(query, k=k)
```

Wire the retriever into a chain:

```python
from memory.store import get_vector_store
from langchain_core.runnables import RunnablePassthrough
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from config import get_llm

def build_rag_chain(collection: str = "default"):
    retriever = get_vector_store(collection).as_retriever()
    prompt = ChatPromptTemplate.from_messages([
        ("system", "Answer using only the following context:\n\n{context}"),
        ("human", "{question}"),
    ])
    return (
        {"context": retriever, "question": RunnablePassthrough()}
        | prompt
        | get_llm()
        | StrOutputParser()
    )
```

---

## 9. Adding a React Page

### Create the page component

```tsx
// apps/frontend/src/pages/MyPage.tsx
import { PageWrapper } from "@/components/layout/PageWrapper"

export default function MyPage() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold">My Page</h1>
    </div>
  )
}
```

### Register the route

```tsx
// apps/frontend/src/router/index.tsx
import MyPage from "@/pages/MyPage"

// inside <Routes>
<Route path="/my-page" element={<MyPage />} />
```

### Protected route pattern

To redirect unauthenticated users, wrap the route element:

```tsx
// apps/frontend/src/router/index.tsx
import { Navigate } from "react-router-dom"
import { useAuthStore } from "@/stores/authStore"

function RequireAuth({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />
}

// Usage
<Route path="/my-page" element={<RequireAuth><MyPage /></RequireAuth>} />
```

---

## 10. Adding a Zustand Store

```typescript
// apps/frontend/src/stores/notificationsStore.ts
import { create } from "zustand"

interface Notification {
  id:      string
  message: string
  type:    "info" | "success" | "error"
}

interface NotificationsState {
  notifications: Notification[]
  add:    (n: Omit<Notification, "id">) => void
  remove: (id: string) => void
  clear:  () => void
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  notifications: [],

  add: (n) =>
    set((s) => ({
      notifications: [...s.notifications, { ...n, id: crypto.randomUUID() }],
    })),

  remove: (id) =>
    set((s) => ({
      notifications: s.notifications.filter((n) => n.id !== id),
    })),

  clear: () => set({ notifications: [] }),
}))
```

Use the `persist` middleware (same as `authStore`) if the state should survive page refreshes.

---

## 11. Adding a shadcn/ui Component

Run from inside the `apps/frontend/` directory on your host (not in Docker, since shadcn writes files):

```bash
cd apps/frontend
npx shadcn-ui@latest add <component-name>

# Examples
npx shadcn-ui@latest add dialog
npx shadcn-ui@latest add table
npx shadcn-ui@latest add toast
```

The component file lands in `src/components/ui/<component>.tsx` and is immediately importable:

```tsx
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog"
```

---

## 12. Adding an Axios API Module

All API calls should go through the pre-configured Axios instance in `src/api/client.ts` so token injection and refresh happen automatically.

```typescript
// apps/frontend/src/api/articles.ts
import apiClient from "./client"
import type { Article } from "@/types"

export async function listArticles(): Promise<Article[]> {
  const { data } = await apiClient.get<Article[]>("/articles/")
  return data
}

export async function createArticle(payload: { title: string; body: string }): Promise<Article> {
  const { data } = await apiClient.post<Article>("/articles/", payload)
  return data
}

export async function deleteArticle(id: string): Promise<void> {
  await apiClient.delete(`/articles/${id}/`)
}
```

Wrap calls with **TanStack Query** in your components:

```tsx
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { listArticles, createArticle } from "@/api/articles"

// In a component:
const { data: articles, isLoading } = useQuery({
  queryKey: ["articles"],
  queryFn:  listArticles,
})

const queryClient = useQueryClient()
const create = useMutation({
  mutationFn: createArticle,
  onSuccess:  () => queryClient.invalidateQueries({ queryKey: ["articles"] }),
})
```

---

## Checklist for a New Feature

- [ ] Created a Django app and added it to `LOCAL_APPS`
- [ ] Model inherits `TimeStampedModel` or `SoftDeleteModel`
- [ ] Migrations generated and applied
- [ ] DRF serializer covers all public fields with correct `read_only_fields`
- [ ] View uses appropriate generic class and correct `permission_classes`
- [ ] URL registered in `config/urls.py`
- [ ] Tests written and passing (`manage.py test <app_name>`)
- [ ] Long-running logic offloaded to a Celery task
- [ ] Frontend API module created in `src/api/`
- [ ] TanStack Query used for data fetching — no raw `useEffect` with `fetch`
- [ ] New page registered in `src/router/index.tsx`
- [ ] Protected routes wrapped in `RequireAuth` if they need auth
