# SkillGen Express Backend (`backend/`)

Node.js + TypeScript + Express + Prisma API backend for the SkillGen PERN stack, maintaining API contract parity with `/api/v1/*`.

## Prerequisites

- **Node.js** 18+ (tested with TypeScript 5.8 + Express 4 + Prisma 6)
- **PostgreSQL** (Supabase PostgreSQL configured via `DATABASE_URL`)

## Setup & Commands

```bash
cd backend
npm install
cp .env.example .env   # Fill in DATABASE_URL and secrets
npm run prisma:generate
npm run dev            # Development server with watch mode on http://127.0.0.1:8000
```

### Build, Start & Test

```bash
npm run build          # Compile TypeScript to dist/
npm start              # Run compiled dist/server.js on PORT (default 8000)
npm test               # Run isolated Vitest + Supertest suite
```

## Database & Supabase Notes

- **Runtime (`PORT 6543` transaction pooler):** Set `DATABASE_URL` with `?pgbouncer=true` to avoid prepared-statement conflicts (`prepared statement "s1" already exists`).
- **Prisma Introspection (`PORT 5432` session pooler):** `npm run prisma:pull` (`prisma db pull`) requires a direct or port `5432` session pooler connection string without `?pgbouncer=true`.
- **Schema Preservation:** Never run `prisma migrate reset` or `prisma db push --force-reset` against the shared Supabase PostgreSQL database. After re-introspecting, preserve client-side `@default(uuid())` and `@default(now())`/`@updatedAt` attributes on `prisma/schema.prisma`, then run `npm run prisma:generate`.

## Directory Layout

- `src/app.ts` — Express application factory (`createApp`, Helmet, gzip, CORS, `/health`, `/api/v1/*` routing)
- `src/server.ts` — Server process bootstrap (`warmUpCaches` and HTTP listener on `PORT`)
- `src/config/` — Environment configuration (`env.ts`) and Prisma client (`db.ts`)
- `src/middleware/` — Auth & RBAC guards (`auth.ts`), Zod request validation (`validate.ts`), and error formatting (`errorHandler.ts`)
- `src/routes/` — 21 REST route modules (`auth`, `onboarding`, `careers`, `subjects`, `courses`, `communities`, `hackathons`, `deployments`, `dashboard`, `learning`, `quizzes`, `creators`, `cc`, `organizations`, `institutes`, `skills`, `projects`, `careerPortfolio`, `employment`, `platform`, `admin`)
- `src/serializers/` — Response DTO serializers (`index.ts`)
- `src/services/` — Domain services (`aiService.ts`, `recommendationEngine.ts`, `skillService.ts`, `pdfService.ts`, `employmentService.ts`, `storageService.ts`, `deploymentProviders.ts`)
- `src/utils/` — Security & AES-256-GCM encryption (`security.ts`), transactional email (`email.ts`), and TTL caching (`cache.ts`)
- `prisma/schema.prisma` — Introspected PostgreSQL models (105 models)
- `tests/` — Isolated Vitest unit and Supertest route tests (`unit.test.ts`, `api.test.ts`)
