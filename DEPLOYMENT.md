# SkillGen Production Deployment & Operations Guide

## 1. Architecture Overview
- **Frontend**: React + TypeScript + Vite (`frontend/`)
- **Backend**: FastAPI + SQLAlchemy (`backend/`)
- **Database & Storage**: Supabase PostgreSQL + Supabase Storage
- **AI Providers**: Google Gemini (`GEMINI_API_KEY`) with OpenAI (`OPENAI_API_KEY`) and deterministic fallback support

## 2. Required Environment Variables (`backend/.env`)
| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Supabase pooler or direct) | Yes |
| `JWT_SECRET_KEY` | Strong 256-bit secret for signing JWT access tokens | Yes |
| `FIELD_ENCRYPTION_KEY` | AES-256-GCM key for encrypting PII fields at rest | Yes |
| `ALLOWED_ORIGINS` | Comma-separated or JSON list of allowed frontend origins | Yes |
| `SUPABASE_URL` | Supabase project URL for Storage uploads | Recommended |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase key for bucket operations | Recommended |
| `GEMINI_API_KEY` | Primary AI provider for Career Guidance, Quizzes, Project Mentor, CV Summary | Optional (fallback active) |
| `OPENAI_API_KEY` | Secondary configurable AI provider | Optional |
| `RESEND_API_KEY` | Transactional email delivery for OTPs & critical alerts | Optional (logs dev OTP when unset) |
| `PROJECT_AI_DAILY_LIMIT` | Per-student daily AI Project Assistant cap (default: `20`) | Optional |

Never commit real `.env` files or secret keys to version control.

## 3. Database Migrations (Non-Destructive)
All Phase 1–6 models use additive tables and nullable `ALTER TABLE` extensions:
```bash
cd backend
python -c "from app.core.database import engine, Base; import app.models; Base.metadata.create_all(bind=engine)"
```

## 4. Production Build & Startup
### Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 4
```
Health check endpoint: `GET /health` -> returns `200 OK` with database connectivity status.

### Frontend
```bash
cd frontend
npm ci
npm run build
```
Serve `frontend/dist/` via CDN/reverse proxy (Nginx, Vercel, Cloudflare Pages) with HTTPS enabled and `/api/v1/*` proxied to the FastAPI backend.

## 5. Backups, Security & Troubleshooting
- **Backups**: Enable automated daily Supabase PostgreSQL snapshots and point-in-time recovery (PITR).
- **Security**: Backend enforces RBAC (`student`, `organization`, `institute`, `trainer`, `admin`), OWASP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`), Argon2id password hashing, and AES-256-GCM PII encryption.
- **Troubleshooting**:
  - If `/health` reports SQLite fallback, verify `DATABASE_URL` and network egress to Supabase port `6543`/`5432`.
  - If CORS blocks requests in production, add the exact frontend HTTPS origin to `ALLOWED_ORIGINS`.
