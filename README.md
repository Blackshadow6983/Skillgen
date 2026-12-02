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
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic v2, Argon2-cffi, PyJWT, HTTPX |
| **Database** | Supabase PostgreSQL (with SQLite zero-config local development fallback) |
| **Email Service** | Resend API (with transparent dev fallback logging) |
| **Third-Party APIs** | GitHub REST API, Vercel API |

---

## 📁 Repository Directory Structure

```
d:\skillgen\project\
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── deps.py               # Authentication & Admin RBAC dependencies
│   │   │   └── v1/
│   │   │       ├── auth.py           # Sign in, Sign up, OTP verify, Password reset
│   │   │       ├── onboarding.py     # New user welcome and purpose selection
│   │   │       ├── careers.py        # 10-dimension questionnaire & career matching
│   │   │       ├── subjects.py       # Subject-based discovery & 5-factor scoring
│   │   │       ├── courses.py        # External certified course catalogue
│   │   │       ├── communities.py    # Channels, chat, forum Q&A, and mentorship
│   │   │       ├── hackathons.py     # Hackathon catalogue & team formation
│   │   │       ├── deployments.py    # GitHub repo detection & cloud deployment
│   │   │       ├── dashboard.py      # Personal student dashboard overview
│   │   │       └── admin.py          # Platform analytics & moderation
│   │   ├── core/
│   │   │   ├── config.py             # Pydantic BaseSettings & env loading
│   │   │   ├── security.py           # Argon2 hashing, OTP generation, and JWT
│   │   │   ├── database.py           # SQLAlchemy engine & session dependency
│   │   │   └── email.py              # Resend API client with HTML OTP template
│   │   ├── models/                   # Database models with relationships & foreign keys
│   │   ├── schemas/                  # Pydantic request/response models
│   │   ├── services/
│   │   │   ├── recommendation_engine.py # Career matching & weighted subject scoring
│   │   │   └── seed_data.py          # Initial database seeding
│   │   └── main.py                   # FastAPI app entrypoint with CORS & lifespan
│   ├── tests/
│   │   └── test_auth_and_guidance.py # Pytest test suite (9 passing tests)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/                 # SignInModal, SignUpModal, OtpModal, ForgotPassword
│   │   │   ├── common/               # Button, Input, Modal, Card, Badge, Skeleton
│   │   │   ├── layout/               # Navbar with reputation & Sidebar with 10 nav items
│   │   │   └── onboarding/           # WelcomeOnboarding 4 feature cards
│   │   ├── context/
│   │   │   ├── AuthContext.tsx       # Auth session & modal state provider
│   │   │   └── ToastContext.tsx      # Framer-motion floating alert toasts
│   │   ├── services/
│   │   │   └── api.ts                # Typed API client
│   │   ├── types/
│   │   │   └── index.ts              # TypeScript interfaces
│   │   ├── views/                    # Feature views (Overview, Careers, Subjects, etc.)
│   │   ├── App.tsx                   # Main router layout
│   │   ├── main.tsx
│   │   └── index.css                 # Dark theme typography, glassmorphism, scrollbars
│   ├── tailwind.config.js
│   ├── vite.config.ts
│   ├── package.json
│   └── .env.example
├── supabase/
│   ├── migrations/
│   │   └── 20261031_initial_schema.sql # PostgreSQL DDL with indexes and foreign keys
│   └── rls_policies.sql              # Supabase Row Level Security policies
└── README.md
```

---

## ⚡ Quick Start & Local Setup

### 1. Prerequisites
* **Node.js**: v18+ (tested on v24)
* **Python**: 3.11+ (tested on 3.12)
* **npm**: v9+

### 2. Backend Setup
```bash
cd backend

# Create and activate virtual environment
python -m venv venv
.\venv\Scripts\activate       # On Windows PowerShell
# source venv/bin/activate    # On Linux / macOS

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env

# Run automated tests
python -m pytest

# Start FastAPI server (runs on port 8000)
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup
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
* **Backend API Docs (Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)
* **Interactive ReDoc**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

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
4. Copy the connection string to `backend/.env`:
   ```env
   DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres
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

### Deploying Backend to Render / Fly.io / Railway
* **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
* **Python Version**: `3.12`
* **Environment Variables**: Add all keys from `backend/.env.example`.
