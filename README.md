<div align="center">

# ⚒️ GROUPSYNC OS

**Full-stack Orchestrated Runtime for Generative Engines**

*GroupSync OS your stack. Ship with confidence.*

[![Django](https://img.shields.io/badge/Django-5.x-092E20?style=flat-square&logo=django)](https://djangoproject.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react)](https://react.dev)
[![LangChain](https://img.shields.io/badge/LangChain-🦜-green?style=flat-square)](https://langchain.com)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker)](https://docker.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16+pgvector-4169E1?style=flat-square&logo=postgresql)](https://postgresql.org)

</div>

---

## 🚀 Quick Start

### Prerequisites
- **Docker** + **Docker Compose** (v2)
- **Git**

### 1. Run the Setup Wizard
```bash
chmod +x scripts/setup.sh
./scripts/setup.sh
```

The interactive wizard walks you through:
- Project identity configuration
- Django / API settings (auto-generates secret key)
- PostgreSQL + pgvector database setup
- Redis cache and session configuration
- Celery worker settings
- Ollama AI model configuration (local or containerized)
- Nginx networking
- SSL setup (production only)
- Monitoring & logging

> The wizard generates `.env.dev`, `.env.prod`, both Docker Compose files, and a `.env` symlink pointing to the correct environment file.

### 2. Boot Development Environment
```bash
docker compose -f docker-compose.dev.yml up --build
```

### 3. Access Your Services

| Service | URL |
|---------|-----|
| Frontend (Vite HMR) | http://localhost |
| Django Admin | http://localhost/admin/ |
| API | http://localhost/api/ |
| Swagger UI | http://localhost/api/docs/ |
| ReDoc | http://localhost/api/redoc/ |
| OpenAPI Schema | http://localhost/api/schema/ |
| Health Check | http://localhost/api/health/ |

---

## 📁 Project Structure

```
groupsync-os/
├── apps/
│   ├── api/              # Django REST Framework backend
│   │   ├── config/       # Split settings (base, dev, prod)
│   │   ├── accounts/     # Custom User model, JWT auth
│   │   ├── core/         # Base models, pagination, exceptions
│   │   └── health/       # Health check endpoint
│   ├── agents/           # FastAPI + LangChain/LangGraph AI layer
│   │   ├── config/       # Ollama client, routes
│   │   ├── graphs/       # LangGraph state machines
│   │   ├── chains/       # LCEL chains
│   │   ├── tools/        # Custom LangChain tools
│   │   └── memory/       # pgvector memory/RAG
│   └── frontend/         # React 18 + Vite 5 + Tailwind
│       └── src/          # Pages, components, stores, API client
├── nginx/                # Reverse proxy (dev + prod configs)
├── scripts/              # Setup wizard, SSL, backups
├── docs/                 # Documentation
├── docker-compose.dev.yml
└── docker-compose.prod.yml
```

---

## 🏗️ Technology Stack

| Layer | Technology |
|-------|-----------|
| **Backend API** | Django 5.x + Django REST Framework |
| **JWT Auth** | djangorestframework-simplejwt |
| **API Docs** | drf-spectacular (OpenAPI 3.1) |
| **AI / Agents** | LangChain + LangGraph + Ollama |
| **Frontend** | React 18 + Vite 5 + TypeScript |
| **UI** | Tailwind CSS v3 + shadcn/ui |
| **State** | Zustand + TanStack Query |
| **Database** | PostgreSQL 16 + pgvector |
| **Cache** | Redis 7 |
| **Task Queue** | Celery 5 + Celery Beat |
| **Reverse Proxy** | Nginx (Alpine) |
| **Containerization** | Docker + Docker Compose |
| **SSL** | Certbot / Let's Encrypt |

---

## 🔧 Common Commands

```bash
# Run Django management commands
docker compose -f docker-compose.dev.yml exec api python manage.py <command>

# Run tests
docker compose -f docker-compose.dev.yml exec api python manage.py test
docker compose -f docker-compose.dev.yml exec frontend npm run test

# Database backup
./scripts/backup_db.sh dev

# View logs
docker compose -f docker-compose.dev.yml logs -f api
```

---

## 🚢 Production Deployment

```bash
# 1. Run setup wizard for production
./scripts/setup.sh --env production

# 2. Initialize SSL
./scripts/ssl_init.sh

# 3. Boot production
docker compose -f docker-compose.prod.yml up -d --build

# 4. Verify
curl https://yourdomain.com/api/health/

# 5. Set up SSL auto-renewal (crontab)
0 3 * * * /path/to/scripts/ssl_renew.sh >> /var/log/ssl_renew.log 2>&1
```

---

## 📄 License

This project is private. All rights reserved.
