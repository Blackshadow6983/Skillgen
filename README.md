# SkillGen — AI-Powered Career Guidance, Learning & Student Development Platform

**Discover Your Potential. Build Your Future.**

SkillGen is an intelligent, database-connected student career guidance and development platform designed to bridge the gap between academic education and industry readiness. Built for students across all disciplines — from school, diploma, and undergraduate engineering to commerce, arts, sciences, and working professionals.

### Philosophy
$$\text{DISCOVER} \longrightarrow \text{EXPLORE} \longrightarrow \text{LEARN} \longrightarrow \text{CONNECT} \longrightarrow \text{BUILD} \longrightarrow \text{GROW}$$

---

## 🚀 Key Modules & Architecture

### 1. Authentication System
* **Argon2 Password Hashing**: State-of-the-art password security with memory/time cost parameters.
* **Email OTP Verification**: Real email verification via **Resend API** with HTML template, 5-minute single-use expiration, 45-second rate limiting cooldown, and developer console fallback.
* **Educational Backgrounds**: Captures schooling, diploma, undergraduate, commerce, arts, science, and working professional streams.
* **Purpose Selection**: Allows multi-select onboarding intents (upgrading skills, career guidance, mastering a skill, etc.).
* **Password Recovery**: Secure OTP-based reset flows.

### 2. New User Onboarding
* **Interactive Feature Cards**: Guided selection across Career Guidance, Certified Courses, Communities, and Hackathons.
* **State Transition**: Manages `is_new_user`, `is_onboarded`, and `primary_purpose`. Returning users route directly to the personal dashboard.

### 3. AI-Powered Career Guidance
* **10-Dimension Modular Questionnaire**: Evaluates daily activities, academic preferences, problem solving, creative abilities, technical curiosity, social interaction, leadership, work environment, risk-taking, and long-term ambitions.
* **Recommendation Engine**: Multi-trait vector calculation matching student responses against career profiles with percentage scores, required skills, and roadmap stages.
* **Interactive Actions**: View roadmaps, save careers, compare up to 3 careers side-by-side.

### 4. Subject-Based Career Discovery
* **Unique Academic Matching**: Answers *"Which academic subjects do you enjoy studying the most?"*
* **Multi-Stream Support**: Covers Diploma Computer Engineering (DCN, DBMS, CLC, Java, Python, DSA, OS), 11th/12th Science (Mathematics, Physics, Computer Science), Commerce (Accountancy, Economics), etc.
* **5-Factor Weighted Scoring Algorithm**:
  * Subject interest rating (1–5 scale): **35%**
  * Practical skills affinity: **25%**
  * Aptitude baseline: **20%**
  * Personality & working style: **10%**
  * Career motivation & market demand: **10%**

### 5. Certified External Course Discovery
* **Verified Official Catalogues**: Curated certified tracks from **Coursera, edX, NPTEL, SWAYAM, Cisco Networking Academy, AWS Skill Builder, Microsoft Learn, and Google Cloud Skills Boost**.
* **Zero Fake Courses**: Official enrollment links only.
* **Filtering Engine**: Filter by provider, difficulty (Beginner, Intermediate, Advanced), course type (Self-Paced, University, Industry Certification), free vs paid, and certificate availability.

### 6. Peer Community & Mentorship System
* **10 Core Student Communities**: Cloud Computing, Web Development, Cybersecurity, AI, Programming & DSA, Entrepreneurship, Mechanical Engineering, Music & Rap, Gaming & Game Dev, UI/UX Design.
* **Real-Time Channels**: Channel chat with code snippets, reactions, and replies.
* **Discussion Forum**: Long-lived Q&A threads, upvoting, and *"Best Answer"* awards (+25 reputation points).
* **Mentorship Network**: Verified student mentor profiles with booking/guidance requests.
* **Student Reputation Levels**: Newcomer $\rightarrow$ Active Member $\rightarrow$ Contributor $\rightarrow$ Mentor $\rightarrow$ Community Leader.

### 7. Hackathons & Competitions
* **Verified Opportunities**: Smart India Hackathon, Google Cloud GenAI Hackathon, ETHGlobal, NASA Space Apps, etc.
* **Team Matchmaking**: Post open student teams looking for complementary skills (Frontend, ML, UI Designer).

### 8. Project Deployment & GitHub Integration
* **Repository Introspection**: Automatic framework detection (React/Vite, Next.js, Vue, FastAPI/Python, Static HTML).
* **Cloud Hosting Providers**: Vercel, Netlify, and Cloudflare Pages.
* **Deployment Terminal**: Live build logs and preview links.
* **Security**: Backend-encrypted token storage, no secrets exposed to frontend JS.

### 9. Personal Student Dashboard
* Header with search, unread notifications bell, reputation pill, and profile dropdown.
* 10-item sidebar navigation.
* Adaptive widgets: Profile completion bar, recommended careers, favourite subjects, active deployments, and upcoming hackathons.

### 10. Role-Based Admin Panel
* Protected by role checks (`role == 'admin'`).
* Platform-wide system analytics.
* User account moderation with instant role assignment.
* Mentor verification approvals.

---

## 🛠 Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS, Framer Motion, Lucide React Icons |
| **Backend** | Node.js, TypeScript 5.8, Express 4, Prisma ORM 6, Zod, Argon2, JsonWebToken, Multer, PDFKit |
| **Database** | PostgreSQL (Supabase PostgreSQL via Prisma) |
| **Email Service** | Resend API (with transparent dev fallback logging) |
| **Third-Party APIs** | GitHub REST API, Vercel API, Google Gemini / OpenAI |

---

## 📁 Repository Directory Structure

```
skillgen/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma              # Introspected PostgreSQL schema (105 models)
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts                 # Environment configuration loading
│   │   │   └── db.ts                  # Prisma PostgreSQL client instance
│   │   ├── middleware/
│   │   │   ├── auth.ts                # Auth & RBAC middleware guards
│   │   │   ├── errorHandler.ts        # FastAPI-compatible HTTP error handlers
│   │   │   └── validate.ts            # Zod request validation middleware
│   │   ├── routes/                    # 21 REST API route modules
│   │   │   ├── auth.ts                # Sign in, Sign up, OTP verify, Password reset
│   │   │   ├── onboarding.ts          # New user welcome and purpose selection
│   │   │   ├── careers.ts             # 10-dimension questionnaire & career matching
│   │   │   ├── subjects.ts            # Subject-based discovery & 5-factor scoring
│   │   │   ├── courses.ts             # External certified course catalogue
│   │   │   ├── communities.ts         # Channels, chat, forum Q&A, and mentorship
│   │   │   ├── hackathons.ts          # Hackathon catalogue & team formation
│   │   │   ├── deployments.ts         # GitHub repo detection & cloud deployment
│   │   │   ├── dashboard.ts           # Personal student dashboard overview
│   │   │   ├── learning.ts            # Guided learning courses & playlists
│   │   │   ├── quizzes.ts             # Interactive skill & aptitude quizzes
│   │   │   ├── creators.ts            # Creator showcase & follow endpoints
│   │   │   ├── cc.ts                  # Content Creator Studio APIs
│   │   │   ├── organizations.ts       # Organization workspace & internships
│   │   │   ├── institutes.ts          # Institute cohorts & syllabus analytics
│   │   │   ├── skills.ts              # Skills taxonomy & proficiency tracking
│   │   │   ├── projects.ts            # Project builder & AI project mentor
│   │   │   ├── careerPortfolio.ts     # Portfolio builder & PDF CV export
│   │   │   ├── employment.ts          # Job/internship tracking & applications
│   │   │   ├── platform.ts            # Global search, notifications & platform analytics
│   │   │   └── admin.ts               # Platform analytics & moderation
│   │   ├── serializers/
│   │   │   └── index.ts               # Consistent snake_case API serializers
│   │   ├── services/                  # Domain services (AI, PDFKit, storage, matching, skills)
│   │   ├── utils/
│   │   │   ├── cache.ts               # TTL cache helpers
│   │   │   ├── email.ts               # Resend API client & dev OTP logging
│   │   │   └── security.ts            # Argon2id hashing, OTP, JWT, AES-256-GCM encryption
│   │   ├── app.ts                     # Express app factory with Helmet, gzip & CORS
│   │   └── server.ts                  # Server process entrypoint & cache warm-up
│   ├── tests/
│   │   ├── unit.test.ts               # Security, validation & recommendation unit tests
│   │   └── api.test.ts                # Supertest Express route tests
│   ├── package.json
│   ├── tsconfig.json
│   ├── vitest.config.ts
│   ├── README.md
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/                  # SignInModal, SignUpModal, OtpModal, ForgotPassword
│   │   │   ├── common/                # Button, Input, Modal, Card, Badge, Skeleton
│   │   │   ├── layout/                # Navbar with reputation & Sidebar nav
│   │   │   └── onboarding/            # WelcomeOnboarding feature cards
│   │   ├── context/
│   │   │   ├── AuthContext.tsx        # Auth session & modal state provider
│   │   │   └── ToastContext.tsx       # Floating alert toasts
│   │   ├── services/
│   │   │   └── api.ts                 # Typed API client
│   │   ├── types/
│   │   │   └── index.ts               # TypeScript interfaces
│   │   ├── views/                     # Feature views (Overview, Careers, Subjects, etc.)
│   │   ├── App.tsx                    # Main router layout
│   │   ├── main.tsx
│   │   └── index.css                  # Theme typography, glassmorphism, scrollbars
│   ├── vite.config.ts                 # Proxies /api to http://127.0.0.1:8000
│   ├── package.json
│   └── .env.example
├── supabase/
│   ├── migrations/
│   │   └── 20261031_initial_schema.sql # PostgreSQL DDL with indexes and foreign keys
│   └── rls_policies.sql               # Supabase Row Level Security policies
├── docs/
│   ├── DEPLOYMENT.md                  # Production deployment & operations guide
│   └── SKILLGEN_WEBSITE_AUDIT_REPORT.md
├── package.json                       # Root workspace scripts
└── README.md
```

---

## ⚡ Quick Start & Local Setup

### 1. Prerequisites
* **Node.js**: v18+ (tested on v24)
* **npm**: v9+
* **PostgreSQL**: Supabase PostgreSQL instance

### Root Commands (from repository root)
```bash
npm run install:all   # Install backend & frontend dependencies
npm run build         # Build backend & frontend
npm test              # Run backend test suite
npm run lint          # Run frontend linter
npm run dev:backend   # Start Express API (port 8000)
npm run dev:frontend  # Start Vite frontend (port 5173)
```

### 2. Backend Setup (`backend/`)
```bash
cd backend

# Install dependencies
npm install

# Configure environment variables
cp .env.example .env

# Generate Prisma client
npm run prisma:generate

# Run automated tests
npm test

# Build TypeScript output
npm run build

# Start Express dev server (runs on port 8000)
npm run dev
```

### 3. Frontend Setup (`frontend/`)
```bash
cd frontend

# Install packages
npm install

# Build production bundle to verify correctness
npm run build

# Start Vite dev server (runs on port 5173 with proxy to backend port 8000)
npm run dev
```

### 4. Access the Application
* **Frontend Web App**: [http://localhost:5173](http://localhost:5173)
* **Backend Health Check**: [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health)
* **Backend API Base**: [http://127.0.0.1:8000/api/v1](http://127.0.0.1:8000/api/v1)

---

## 🔑 Default Credentials & Developer Mode

The platform comes pre-seeded with verified test accounts:

| Role | Email | Password | Permissions |
|---|---|---|---|
| **Administrator** | `admin@skillgen.io` | `AdminPass123!` | Full admin panel, analytics, user role updates |
| **Verified Mentor** | `rohan.mentor@skillgen.io` | `MentorPass123!` | Cloud architecture mentor profile & guidance |
| **Verified Mentor** | `priya.mentor@skillgen.io` | `MentorPass123!` | AI / ML specialist mentor profile |

### Developer OTP Fallback
When running locally without a Resend API key configured:
* The backend generates a cryptographically secure 6-digit OTP and logs it to the terminal:
  `[SkillGen Email] Developer OTP for user@email.com: [123456]`
* The OTP verification modal includes an **Auto-Fill** helper card for immediate, zero-friction developer testing.

---

## 🗄️ Supabase PostgreSQL Configuration

1. Log into your [Supabase Dashboard](https://supabase.com).
2. Create a new PostgreSQL database project.
3. In the SQL Editor, execute:
   * [`supabase/migrations/20261031_initial_schema.sql`](supabase/migrations/20261031_initial_schema.sql)
   * [`supabase/rls_policies.sql`](supabase/rls_policies.sql)
4. Copy the connection string to `backend/.env` (use `?pgbouncer=true` on port `6543` for runtime):
   ```env
   DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:6543/postgres?pgbouncer=true
   SUPABASE_URL=https://[YOUR-PROJECT-REF].supabase.co
   SUPABASE_ANON_KEY=[YOUR-ANON-KEY]
   ```

---

## 📧 Resend Email Configuration

1. Sign up at [Resend.com](https://resend.com) and generate an API key.
2. In `backend/.env`, set:
   ```env
   RESEND_API_KEY=re_1234567890abcdef
   RESEND_FROM_EMAIL=onboarding@resend.dev  # Or your verified domain
   ```
3. When configured, SkillGen sends branded HTML emails containing the single-use 6-digit OTP code directly to students' inboxes.

---

## 🚀 Cloud Deployment Guide

### Deploying Frontend to Vercel
```bash
cd frontend
npx vercel
```
* **Build Command**: `npm run build`
* **Output Directory**: `dist`
* **Framework Preset**: `Vite`

### Deploying Backend (`backend/`) to Render / Fly.io / Railway
* **Build Command**: `npm ci && npm run prisma:generate && npm run build`
* **Start Command**: `npm start`
* **Node Version**: `18+`
* **Environment Variables**: Add all keys from `backend/.env.example`.
