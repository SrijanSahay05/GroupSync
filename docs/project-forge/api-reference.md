# API Reference

Base URL (development): `http://localhost/api/`

All endpoints return JSON. All authenticated endpoints require the `Authorization: Bearer <access_token>` header.

---

## Authentication

### Register

```
POST /api/auth/register/
```

**Request body**

```json
{
  "email":            "user@example.com",
  "password":         "securepassword",
  "password_confirm": "securepassword",
  "first_name":       "Jane",      // optional
  "last_name":        "Doe"        // optional
}
```

**Response — 201 Created**

```json
{
  "user": {
    "id":          "550e8400-e29b-41d4-a716-446655440000",
    "email":       "user@example.com",
    "first_name":  "Jane",
    "last_name":   "Doe",
    "full_name":   "Jane Doe",
    "date_joined": "2024-01-15T10:30:00Z"
  },
  "tokens": {
    "access":  "<JWT access token>",
    "refresh": "<JWT refresh token>"
  }
}
```

---

### Login

```
POST /api/auth/login/
```

**Request body**

```json
{
  "email":    "user@example.com",
  "password": "securepassword"
}
```

**Response — 200 OK**

```json
{
  "access":  "<JWT access token>",
  "refresh": "<JWT refresh token>",
  "user": {
    "id":          "550e8400-e29b-41d4-a716-446655440000",
    "email":       "user@example.com",
    "first_name":  "Jane",
    "last_name":   "Doe",
    "full_name":   "Jane Doe",
    "date_joined": "2024-01-15T10:30:00Z"
  }
}
```

---

### Refresh Token

```
POST /api/auth/refresh/
```

**Request body**

```json
{
  "refresh": "<JWT refresh token>"
}
```

**Response — 200 OK**

```json
{
  "access":  "<new JWT access token>",
  "refresh": "<new JWT refresh token>"
}
```

Refresh tokens are rotated on each use. The old refresh token is immediately blacklisted.

---

### Logout

```
POST /api/auth/logout/
Authorization: Bearer <access_token>
```

**Request body**

```json
{
  "refresh": "<JWT refresh token>"
}
```

**Response — 200 OK**

```json
{
  "detail": "Successfully logged out."
}
```

The supplied refresh token is added to the blacklist. Subsequent attempts to use it will return 401.

---

### Profile

```
GET /api/auth/profile/
Authorization: Bearer <access_token>
```

**Response — 200 OK**

```json
{
  "id":          "550e8400-e29b-41d4-a716-446655440000",
  "email":       "user@example.com",
  "first_name":  "Jane",
  "last_name":   "Doe",
  "full_name":   "Jane Doe",
  "date_joined": "2024-01-15T10:30:00Z"
}
```

```
PUT /api/auth/profile/
Authorization: Bearer <access_token>
```

**Request body** (all fields optional)

```json
{
  "first_name": "Janet",
  "last_name":  "Smith"
}
```

Email and id are read-only and cannot be updated via this endpoint.

---

## Health

```
GET /api/health/
```

No authentication required.

**Response — 200 OK (all healthy)**

```json
{
  "status":    "healthy",
  "timestamp": "2024-01-15T10:30:00.123456+00:00",
  "version":   "1.0.0",
  "services": {
    "database": "ok",
    "redis":    "ok",
    "celery":   "ok",
    "ollama":   "ok"
  }
}
```

**Response — 503 Service Unavailable (degraded)**

```json
{
  "status":    "degraded",
  "timestamp": "2024-01-15T10:30:00.123456+00:00",
  "version":   "1.0.0",
  "services": {
    "database": "ok",
    "redis":    "error: Connection refused",
    "celery":   "error: no workers",
    "ollama":   "unavailable"
  }
}
```

Notes:
- `ollama: "unavailable"` does **not** change the overall `status` to `degraded` — it is an optional dependency.
- All other service failures set `status` to `"degraded"` and return HTTP 503.

---

## Agents

Base path: `/api/agents/`

All agent endpoints are served by FastAPI on port 8001, proxied through Nginx.

---

### Invoke Agent

```
POST /api/agents/invoke
```

**Request body**

```json
{
  "message":         "Summarise the key themes in climate change research.",
  "conversation_id": "abc-123",   // optional — for multi-turn conversations
  "model":           "llama3.2"   // optional — overrides OLLAMA_DEFAULT_MODEL
}
```

**Response — 200 OK**

```json
{
  "response":        "The key themes in climate change research include...",
  "conversation_id": "abc-123",
  "metadata": {
    "model": "llama3.2"
  }
}
```

**Response — 500 Internal Server Error**

```json
{
  "detail": "<error message from Ollama or LangChain>"
}
```

---

### List Available Models

```
GET /api/agents/models
```

Proxies to the Ollama `/api/tags` endpoint and returns all locally available models.

**Response — 200 OK**

```json
{
  "models": [
    {
      "name":       "llama3.2:latest",
      "model":      "llama3.2:latest",
      "size":       2019393189,
      "digest":     "a80c4f17acd5...",
      "details": {
        "format":    "gguf",
        "family":    "llama",
        "parameter_size": "3.2B",
        "quantization_level": "Q4_K_M"
      }
    }
  ]
}
```

**Response — 503 Service Unavailable**

```json
{
  "detail": "Ollama unavailable: <reason>"
}
```

---

## Common Error Format

All Django API errors follow a consistent envelope enforced by `core.exceptions.custom_exception_handler`:

```json
{
  "error": {
    "code":    "authentication_failed",
    "message": "Given token not valid for any token type.",
    "details": {
      "detail": "Given token not valid for any token type.",
      "code":   "token_not_valid",
      "messages": [...]
    }
  }
}
```

| HTTP Status | Common `code` values | Trigger |
|-------------|---------------------|---------|
| 400 | `invalid`, `validation_error` | Malformed request, failed serializer validation |
| 401 | `authentication_failed`, `not_authenticated` | Missing or invalid token |
| 403 | `permission_denied` | Authenticated but not authorised |
| 404 | `not_found` | Resource does not exist |
| 429 | `throttled` | Rate limit exceeded |
| 500 | `error` | Unhandled server error |
| 503 | `service_unavailable` | External dependency unreachable |

---

## Pagination

List endpoints that use `StandardPagination` return:

```json
{
  "count":    42,
  "next":     "http://localhost/api/articles/?page=2",
  "previous": null,
  "results":  [ ... ]
}
```

| Query parameter | Default | Max |
|-----------------|---------|-----|
| `page` | 1 | — |
| `page_size` | 20 | 100 |

To use `SmallPagination` (max 50) or `LargePagination` (max 200), set `pagination_class` on the view explicitly.

---

## Rate Limiting

Default throttle rates applied globally:

| Client type | Rate |
|-------------|------|
| Anonymous | 100 requests / hour |
| Authenticated user | 1000 requests / hour |

Override per view with `throttle_classes` and `throttle_scope`:

```python
from rest_framework.throttling import UserRateThrottle

class BurstRateThrottle(UserRateThrottle):
    scope = "burst"

# settings/base.py
DEFAULT_THROTTLE_RATES = {
    "anon":  "100/hour",
    "user":  "1000/hour",
    "burst": "60/minute",
}
```

---

## OpenAPI Documentation

Interactive documentation is auto-generated by **drf-spectacular** and available at:

| Format | URL |
|--------|-----|
| Swagger UI | http://localhost/api/docs/ |
| ReDoc | http://localhost/api/redoc/ |
| Raw OpenAPI 3.1 JSON | http://localhost/api/schema/ |

The FastAPI agents service also has its own Swagger UI at `/api/agents/docs` (served by FastAPI natively).
