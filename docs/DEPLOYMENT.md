# SkillGen Production Deployment & Operations Guide

## 1. Architecture Overview
- **Frontend**: React + TypeScript + Vite (`frontend/`)
- **Backend**: Node.js + Express + TypeScript + Prisma ORM (`backend/`)
- **Database & Storage**: Supabase PostgreSQL + Supabase Storage
- **AI Providers**: Google Gemini (`GEMINI_API_KEY`) with OpenAI (`OPENAI_API_KEY`) and deterministic fallback support

## 2. Required Environment Variables (`backend/.env`)
| Variable | Purpose | Required |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string (`?pgbouncer=true` required on Supabase port `6543`) | Yes |
| `SECRET_KEY` (or `JWT_SECRET_KEY`) | Strong secret for signing JWT access tokens | Yes |
| `ENCRYPTION_KEY` (or `FIELD_ENCRYPTION_KEY`) | AES-256-GCM key for encrypting PII & provider tokens at rest | Yes |
| `ALLOWED_ORIGINS` | Comma-separated or JSON list of allowed frontend origins | Yes |
| `PORT` | HTTP server listen port (default: `8000`) | Optional |
| `SUPABASE_URL` | Supabase project URL for Storage uploads | Recommended |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase key for bucket operations | Recommended |
| `GEMINI_API_KEY` | Primary AI provider for Career Guidance, Quizzes, Project Mentor, CV Summary | Optional (fallback active) |
| `OPENAI_API_KEY` | Secondary configurable AI provider | Optional |
| `RESEND_API_KEY` | Transactional email delivery for OTPs & critical alerts | Optional (logs dev OTP when unset) |

Never commit real `.env` files or secret keys to version control.

## 3. Database Schema & Prisma Client (Non-Destructive)
Database tables are managed via `supabase/migrations/` and introspected into `backend/prisma/schema.prisma`:
```bash
cd backend
npm run prisma:generate
```
- When re-introspecting with `npm run prisma:pull`, point `DATABASE_URL` at the Supabase session pooler (port `5432`) without `?pgbouncer=true`, then restore `?pgbouncer=true` on port `6543` for runtime.
- Do **not** run destructive reset commands (`prisma migrate reset` or `prisma db push --force-reset`) against a live database.

## 4. Production Build & Startup
### Backend (`backend/`)
```bash
cd backend
npm ci
npm run build
npm start
```
`npm start` executes `node dist/server.js` on `PORT` (default `8000`).
Health check endpoint: `GET /health` -> returns `200 OK` with database connectivity status.

### Frontend (`frontend/`)
```bash
cd frontend
npm ci
npm run build
```
Serve `frontend/dist/` via CDN/reverse proxy (Nginx, Vercel, Cloudflare Pages) with HTTPS enabled and `/api/*` proxied to the Express backend.

## 5. Backups, Security & Troubleshooting
- **Backups**: Enable automated daily Supabase PostgreSQL snapshots and point-in-time recovery (PITR).
- **Security**: Backend enforces RBAC (`student`, `organization`, `institute`, `trainer`, `creator`, `admin`), Helmet security headers, Argon2id password hashing, and AES-256-GCM PII/token encryption.
- **Troubleshooting**:
  - If Prisma reports prepared-statement errors (`prepared statement "s1" already exists`) on Supabase port `6543`, ensure `?pgbouncer=true` is appended to `DATABASE_URL`.
  - If `/health` fails database checks, verify `DATABASE_URL` and network egress to Supabase port `6543`/`5432`.
  - If CORS blocks requests in production, add the exact frontend HTTPS origin to `ALLOWED_ORIGINS`.
