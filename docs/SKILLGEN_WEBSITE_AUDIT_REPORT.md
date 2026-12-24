# SKILLGEN_WEBSITE_AUDIT_REPORT

**Updated:** 2026-12-24  
**Scope:** PERN Stack Architecture, Security Hardening (P0), Synopsis Compliance (P1), Performance & CSP (P2), Live Community Streaming & Dependency Maintenance (P3)  
**Environment:** Node.js + Express 4 + TypeScript 5.8 + Prisma ORM 6 (`backend/` on port `8000`), React 19 + Vite 8 + Tailwind CSS (`frontend/` on port `5173`), Supabase PostgreSQL (PgBouncer port `6543`)

---

## 1. Project Health Summary

| Area | Status | Summary |
|---|---|---|
| **Overall PERN Core** | **PASS** | Legacy Python/FastAPI backend fully removed. `npm run build` (`tsc` + `vite build`), `npm test` (18/18 Vitest + Supertest checks), and `npm run lint` (`oxlint`: 0 errors, 41 warnings) all pass cleanly. |
| **Career Guidance & Synopsis Flow** | **PASS** | Supports 3 academic groups (**After 10th**, **After 12th**, **Engineering**), 12 Holland **RIASEC** questions, **School Aptitude Check**, and **4 Timed Engineering Skill Quizzes** (`web_fullstack`, `data_ai_ml`, `cybersecurity`, `cloud_devops`) across 62 careers in 12 disciplines (including Agriculture). |
| **Course Discovery & Progress** | **PASS** | Curated external courses display `last_verified_at` dates, track `Saved` / `Started` / `Completed` status, match measured `Beginner` / `Intermediate` skill levels, and chart score history & RIASEC breakdowns in Recharts. |
| **Security & Auth Hardening (P0)** | **PASS** | Removed plaintext password fallback lookup (`SEEDED_PASSWORD_LOOKUP`), enforced fail-fast secret checks & Resend email requirements in `APP_ENV=production`, added brute-force rate limiting (`createRateLimiter`), enabled Helmet CSP & `X-Frame-Options: DENY`, and added live `SELECT 1` DB check on `/health`. |
| **Performance & Code-Splitting (P2)** | **PASS** | Route-level `React.lazy()` + `Suspense` reduced the initial Vite entry JS chunk from `1,339.97 kB` down to `429.61 kB` (`133.77 kB` gzip) with zero chunk warnings. |
| **Live Community Chat & Dependencies (P3)** | **PASS** | Added Server-Sent Events (`GET /api/v1/communities/channels/:channelId/stream`) for real-time channel updates and upgraded `multer` to `^2.5.0`. |
| **Third-Party Credentials** | **ENV REQUIRED** | Live email delivery (`RESEND_API_KEY`), GitHub OAuth (`GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`), Vercel API (`VERCEL_API_TOKEN`), and AI keys (`GEMINI_API_KEY` / `OPENAI_API_KEY`) use safe dev/deterministic fallbacks until configured in `.env`. |

---

## 2. Automated Build, Lint & Test Verification

- **Backend TypeScript Build (`npm --prefix backend run build` / `tsc -p tsconfig.json`)**: **PASS** (`0` errors).
- **Frontend Production Build (`npm --prefix frontend run build` / `tsc -b && vite build`)**: **PASS** (`0` errors; entry chunk `429.61 kB` / `133.77 kB` gzip; Recharts & feature views split on demand).
- **Backend Automated Tests (`npm test` / `vitest run`)**: **PASS** (`2` test files, `18/18` passed):
  - `backend/tests/unit.test.ts` (`11` tests): Argon2id + PBKDF2 verification, fail-fast production secret validation, production OTP fallback guard, OTP generation/hashing, JWT tokens, AES-256-GCM `$enc$v1$` PII encryption/masking, skill proficiency rules, employment matching, PDFKit CV generation, AI fallbacks, RIASEC scoring, and quiz `Beginner`/`Intermediate` placement.
  - `backend/tests/api.test.ts` (`7` tests): `/health` DB + Helmet CSP + `X-Frame-Options` headers, 422 FastAPI-compatible validation payloads, 401 auth guards, 403 RBAC isolation, public career/subject routes, `429` auth brute-force rate limiting, guest RIASEC + timed skill quiz + `"interest-based"` vs. skill-calibrated ranking + `/courses/status`.
- **Frontend Linter (`npm run lint` / `oxlint`)**: **PASS** (`0` errors, `41` non-blocking warnings across `55` files).

---

## 3. Live Express + Supabase PostgreSQL Smoke Verification

Verified against compiled `backend/dist/server.js` connected to live Supabase PostgreSQL:
- `GET /health` -> `200` (`healthy`, `database: "connected"`)
- `GET /api/v1/careers/categories` -> `200` (`12` categories)
- `GET /api/v1/careers/list` -> `200` (`62` careers)
- `GET /api/v1/careers/questions/assessment` -> `200` (`12` RIASEC questions)
- `GET /api/v1/careers/scoring-weights` -> `200`
- `GET /api/v1/careers/guidance-quizzes` -> `200`
- `GET /api/v1/subjects/streams` -> `200` (`7` streams)
- `GET /api/v1/courses/providers` -> `200` (`8` providers)
- `GET /api/v1/courses/list` -> `200` (`7` curated courses)
- `GET /api/v1/communities/list` -> `200` (`10` communities)
- `GET /api/v1/hackathons/list` -> `200` (`3` hackathons)
- `GET /api/v1/projects/templates` -> `200` (`12` templates)
- `GET /api/v1/creators/list` -> `200` (`2` creators)
- `GET /api/v1/learning/courses` -> `200` (`3` courses)
- `GET /api/v1/auth/me` (unauthenticated) -> `401`
- `POST /api/v1/auth/sign-in` (admin) -> `200`
- `GET /api/v1/auth/me`, `/admin/analytics`, `/platform/analytics/admin`, `/dashboard/overview` (admin) -> `200`

---

## 4. Production Deployment Checklist

1. Set strong production secrets (`>= 32` chars) for `SECRET_KEY` and `ENCRYPTION_KEY`, set `APP_ENV=production`, and configure `DATABASE_URL` (`?pgbouncer=true` on port `6543`) in `backend/.env`.
2. Configure `RESEND_API_KEY` (required when `APP_ENV=production` for OTP/password-reset emails) plus optional `GEMINI_API_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `VERCEL_API_TOKEN`.
3. Rotate any legacy passwords or keys if older commits (`55d4d0d`, `2a261c3`) were previously exposed publicly.
