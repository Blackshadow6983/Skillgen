import request from "supertest";
import { describe, expect, it, vi } from "vitest";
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

vi.mock("../src/config/db.js", () => ({
  prisma: {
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
  },
}));

const { app } = await import("../src/app.js");

describe("Express API Contract & RBAC", () => {
  it("serves /health and / root endpoints", async () => {
    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body.status).toBe("healthy");
    expect(health.body.runtime).toBe("node-express");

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
});
