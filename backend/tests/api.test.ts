import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { clearRateLimitStore } from "../src/middleware/rateLimit.js";
import { createAccessToken } from "../src/utils/security.js";

const mockUser = {
  id: "user-student-1",
  email: "student@skillgen.io",
  hashed_password: "hash",
  is_verified: true,
  is_new_user: false,
  is_onboarded: true,
  primary_purpose: "career_guidance",
  role: "student",
  is_active: true,
  created_at: new Date(),
  updated_at: new Date(),
  user_roles: [],
  user_profiles: {
    id: "prof-1",
    user_id: "user-student-1",
    full_name: "Test Student",
    phone_number: null,
    date_of_birth: null,
    address: null,
    avatar_url: null,
    bio: "Learner",
    reputation_points: 10,
    reputation_level: "Newcomer",
    created_at: new Date(),
    updated_at: new Date(),
  },
  user_education: {
    id: "edu-1",
    user_id: "user-student-1",
    current_education: "Undergraduate",
    institution_name: "SkillGen Univ",
    current_course_branch: "CS",
    current_year_semester: "3rd Year",
    created_at: new Date(),
  },
  user_purposes: [],
  organizations: null,
  institutes: null,
};

const revokedTokenSet = new Set<string>();

vi.mock("../src/config/db.js", () => ({
  prisma: {
    $queryRaw: vi.fn(async () => [{ "?column?": 1 }]),
    revoked_tokens: {
      findUnique: vi.fn(async ({ where }: { where: { token_hash: string } }) =>
        revokedTokenSet.has(where.token_hash)
          ? { token_hash: where.token_hash, user_id: "user-student-1", expires_at: new Date(Date.now() + 60_000), revoked_at: new Date() }
          : null
      ),
      upsert: vi.fn(async ({ create }: { create: { token_hash: string } }) => {
        revokedTokenSet.add(create.token_hash);
        return create;
      }),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    },
    users: {
      findFirst: vi.fn(async ({ where }: { where?: { id?: string } }) => {
        if (where?.id === "user-student-1") return mockUser;
        return null;
      }),
      findUnique: vi.fn(async ({ where }: { where?: { id?: string } }) => {
        if (where?.id === "user-student-1") return mockUser;
        return null;
      }),
    },
    career_categories: {
      findMany: vi.fn(async () => [
        {
          id: "cat-1",
          name: "Engineering & Technology",
          description: "Tech careers",
          icon: "Code",
          _count: { careers: 10 },
        },
      ]),
    },
    assessment_questions: {
      findMany: vi.fn(async () => [
        {
          id: "q1",
          category: "technical",
          question_text: "What do you enjoy?",
          question_type: "multiple_choice",
          weight: 1,
          options: [{ text: "Coding", traits: { technical: 1 } }],
          order_index: 1,
        },
      ]),
    },
    education_streams: {
      findMany: vi.fn(async () => [
        {
          id: "stream-1",
          name: "Computer Science",
          code: "CS",
          description: "CS Stream",
          academic_subjects: [],
        },
      ]),
    },
    guidance_scoring_weights: {
      findUnique: vi.fn(async ({ where }: { where: { group_key: string } }) => ({
        id: "w-eng",
        group_key: where.group_key,
        riasec_weight: 0.55,
        aptitude_weight: 0,
        skill_weight: 0.45,
        updated_at: new Date(),
      })),
    },
    guidance_quiz_questions: {
      findMany: vi.fn(async () => [
        {
          id: "gq-1",
          track: "web_fullstack",
          target_group: "engineering",
          difficulty: "Beginner",
          question_text: "Which status is Created?",
          options: ["200", "201", "404", "500"],
          correct_index: 1,
          explanation: "201 Created",
          time_limit_seconds: 45,
          is_active: true,
          created_at: new Date(),
        },
      ]),
    },
    careers: {
      findMany: vi.fn(async () => [
        {
          id: "c-web",
          category_id: "cat-1",
          title: "Software Engineer",
          slug: "software-engineer",
          description: "Builds web apps",
          sector: "Private",
          work_type: "Technical",
          minimum_education: "B.Tech",
          demand_level: "Very High",
          is_government: false,
          official_website: "https://skillgen.io",
          starting_salary: "6 LPA",
          experienced_salary: "25 LPA",
          average_salary: "12 LPA",
          responsibilities: [],
          required_skills: ["TypeScript", "React", "PostgreSQL"],
          educational_qualifications: ["B.Tech CS"],
          eligibility_criteria: {},
          advantages: [],
          challenges: [],
          roadmap: [],
          future_opportunities: [],
          related_professions: [],
          created_at: new Date(),
          updated_at: new Date(),
          last_verified_at: new Date(),
          has_skill_quiz: true,
          skill_track: "web_fullstack",
          career_categories: { id: "cat-1", name: "Engineering & Technology", description: "", icon: "Cpu" },
          career_skills: [],
          career_qualifications: [],
          career_exams: [],
          career_courses: [],
          career_subjects: [],
          career_related_roles: [],
        },
        {
          id: "c-agri",
          category_id: "cat-2",
          title: "Agronomist",
          slug: "agronomist",
          description: "Crop research",
          sector: "Both",
          work_type: "Hybrid",
          minimum_education: "B.Sc Agri",
          demand_level: "High",
          is_government: true,
          official_website: "https://icar.org.in",
          starting_salary: "4 LPA",
          experienced_salary: "14 LPA",
          average_salary: "8 LPA",
          responsibilities: [],
          required_skills: ["Soil Science"],
          educational_qualifications: ["B.Sc Agri"],
          eligibility_criteria: {},
          advantages: [],
          challenges: [],
          roadmap: [],
          future_opportunities: [],
          related_professions: [],
          created_at: new Date(),
          updated_at: new Date(),
          last_verified_at: new Date(),
          has_skill_quiz: false,
          skill_track: null,
          career_categories: { id: "cat-2", name: "Agriculture", description: "", icon: "Sprout" },
          career_skills: [],
          career_qualifications: [],
          career_exams: [],
          career_courses: [],
          career_subjects: [],
          career_related_roles: [],
        },
      ]),
    },
    career_subject_mappings: { findMany: vi.fn(async () => []) },
    academic_subjects: { findMany: vi.fn(async () => []) },
    user_saved_courses: {
      findFirst: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({ id: "usc-1", ...data })),
    },
  },
}));

const { app } = await import("../src/app.js");

describe("Express API Contract & RBAC", () => {
  it("serves /health and / root endpoints", async () => {
    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("healthy");
    expect(health.body.database).toBe("connected");
    expect(health.body.runtime).toBe("node-express");
    expect(health.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(health.headers["x-frame-options"]).toBe("DENY");

    const root = await request(app).get("/");
    expect(root.status).toBe(200);
    expect(root.body.health).toBe("/health");
  });

  it("returns 422 FastAPI-compatible validation detail on invalid sign-up", async () => {
    const res = await request(app).post("/api/v1/auth/sign-up").send({
      email: "not-an-email",
      password: "123",
    });
    expect(res.status).toBe(422);
    expect(Array.isArray(res.body.detail)).toBe(true);
    expect(res.body.detail[0]).toHaveProperty("loc");
    expect(res.body.detail[0]).toHaveProperty("msg");
  });

  it("enforces 401 on protected routes when unauthenticated", async () => {
    const routes = [
      "/api/v1/auth/me",
      "/api/v1/dashboard/overview",
      "/api/v1/careers/saved/list",
      "/api/v1/courses/saved",
      "/api/v1/deployments/list",
      "/api/v1/admin/analytics",
      "/api/v1/skills/me",
      "/api/v1/projects/my-projects",
    ];
    for (const r of routes) {
      const res = await request(app).get(r);
      expect(res.status).toBe(401);
      expect(typeof res.body.detail).toBe("string");
    }
  });

  it("enforces 403 RBAC for student tokens on admin, org, institute, and CC routes", async () => {
    const token = createAccessToken("user-student-1", 15);
    const authHeader = { Authorization: `Bearer ${token}` };

    const meRes = await request(app).get("/api/v1/auth/me").set(authHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe("student@skillgen.io");

    for (const restricted of [
      "/api/v1/admin/analytics",
      "/api/v1/organizations/me",
      "/api/v1/institutes/me",
      "/api/v1/platform/analytics/admin",
    ]) {
      const res = await request(app).get(restricted).set(authHeader);
      expect(res.status).toBe(403);
    }
  });

  it("serves public career categories, assessment questions, and streams", async () => {
    const cats = await request(app).get("/api/v1/careers/categories");
    expect(cats.status).toBe(200);
    expect(cats.body[0].name).toBe("Engineering & Technology");

    const qs = await request(app).get("/api/v1/careers/questions/assessment");
    expect(qs.status).toBe(200);
    expect(qs.body.length).toBe(1);

    const streams = await request(app).get("/api/v1/subjects/streams");
    expect(streams.status).toBe(200);
    expect(streams.body[0].code).toBe("CS");
  });

  it("enforces rate limiting (429 + Retry-After) on repeated auth sign-in attempts", async () => {
    clearRateLimitStore("auth_signin");
    try {
      for (let i = 0; i < 10; i++) {
        const attempt = await request(app).post("/api/v1/auth/sign-in").send({
          email: "brute@skillgen.io",
          password: "WrongPassword123!",
        });
        expect(attempt.status).toBe(401);
      }

      const blocked = await request(app).post("/api/v1/auth/sign-in").send({
        email: "brute@skillgen.io",
        password: "WrongPassword123!",
      });
      expect(blocked.status).toBe(429);
      expect(blocked.headers["retry-after"]).toBeDefined();
      expect(typeof blocked.body.detail).toBe("string");
    } finally {
      clearRateLimitStore("auth_signin");
    }
  });

  it("revokes JWT access token server-side on POST /api/v1/auth/sign-out", async () => {
    const token = createAccessToken("user-student-1", 15);
    const authHeader = { Authorization: `Bearer ${token}` };

    const beforeSignOut = await request(app).get("/api/v1/auth/me").set(authHeader);
    expect(beforeSignOut.status).toBe(200);

    const signOutRes = await request(app).post("/api/v1/auth/sign-out").set(authHeader);
    expect(signOutRes.status).toBe(200);
    expect(signOutRes.body.status).toBe("success");

    const afterSignOut = await request(app).get("/api/v1/auth/me").set(authHeader);
    expect(afterSignOut.status).toBe(401);
  });

  it("supports guest RIASEC assessment, engineering timed skill quiz, interest-based flags, and course status tracking", async () => {
    const weights = await request(app).get("/api/v1/careers/scoring-weights");
    expect(weights.status).toBe(200);
    expect(weights.body.engineering).toBeDefined();

    const quizzes = await request(app).get("/api/v1/careers/guidance-quizzes?track=web_fullstack");
    expect(quizzes.status).toBe(200);
    expect(quizzes.body.questions[0].correct_index).toBeUndefined();

    const quizRes = await request(app)
      .post("/api/v1/careers/guidance-quizzes/submit")
      .send({
        student_group: "engineering",
        track: "web_fullstack",
        answers: { "gq-1": 1 },
        time_taken_seconds: 12,
      });
    expect(quizRes.status).toBe(200);
    expect(quizRes.body.score_percentage).toBe(100);
    expect(quizRes.body.placed_level).toBe("Intermediate");

    const assessRes = await request(app)
      .post("/api/v1/careers/assessment/submit")
      .send({
        responses: { q1: 0 },
        student_group: "engineering",
        stream_or_branch: "Computer",
        skill_track: "web_fullstack",
        skill_quiz_score: 100,
        skill_level: "Intermediate",
      });
    expect(assessRes.status).toBe(200);
    expect(assessRes.body.riasec_scores).toHaveProperty("Realistic");
    const agri = assessRes.body.recommendations.find(
      (r: any) => r.career.title === "Agronomist"
    );
    const swe = assessRes.body.recommendations.find(
      (r: any) => r.career.title === "Software Engineer"
    );
    expect(agri.is_interest_based).toBe(true);
    expect(swe.is_interest_based).toBe(false);
    expect(swe.recommended_course_level).toBe("Intermediate");

    const token = createAccessToken("user-student-1", 15);
    const statusRes = await request(app)
      .post("/api/v1/courses/status")
      .set({ Authorization: `Bearer ${token}` })
      .send({ course_id: "course-1", status: "completed" });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.status).toBe("completed");
  });
});
