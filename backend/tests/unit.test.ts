import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { resolveRuntimeSecrets, settings } from "../src/config/env.js";
import { sendOtpEmail } from "../src/utils/email.js";
import {
  createAccessToken,
  decodeAccessToken,
  decryptField,
  encryptField,
  generateOtp,
  hashOtp,
  hashPassword,
  hashToken,
  maskSensitiveData,
  verifyOtp,
  verifyPassword,
} from "../src/utils/security.js";
import {
  evaluateShortAnswerAssisted,
  generateQuizQuestionsAi,
  improveCvAi,
} from "../src/services/aiService.js";
import {
  detectFramework,
  sanitizeLogLine,
  verifyVercelWebhookSignature,
} from "../src/services/deploymentProviders.js";
import { computeOpportunityMatch } from "../src/services/employmentService.js";
import { buildCvPdf } from "../src/services/pdfService.js";
import { computeProficiency } from "../src/services/skillService.js";
import {
  computeQuizPlacementLevel,
  computeRiasecScores,
} from "../src/services/recommendationEngine.js";

describe("Security & Crypto Parity", () => {
  it("hashes and verifies passwords with Argon2id and legacy seeded lookup", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass!", hash)).toBe(false);

    // Seeded admin hash verified purely via Argon2id (no plaintext lookup)
    const seededAdminHash =
      "$argon2id$v=19$m=19456,t=2,p=1$GzXqTiYc43EMDdYnmMdhXw$/JJJ4MCO/rQ9G+/RBnT/ZARdv3sUOogwtTM8yFZYBVI";
    expect(await verifyPassword("AdminPass123!", seededAdminHash)).toBe(true);
    expect(await verifyPassword("WrongAdmin!", seededAdminHash)).toBe(false);
  });

  it("blocks insecure or missing secrets in production and blocks dev OTP fallback in production", async () => {
    expect(() =>
      resolveRuntimeSecrets({
        APP_ENV: "production",
        DATABASE_URL: "postgresql://db",
      } as NodeJS.ProcessEnv)
    ).toThrow(/SECRET_KEY/);

    expect(() =>
      resolveRuntimeSecrets({
        APP_ENV: "production",
        SECRET_KEY: "a".repeat(32),
        ENCRYPTION_KEY: "b".repeat(32),
      } as NodeJS.ProcessEnv)
    ).toThrow(/DATABASE_URL/);

    const ok = resolveRuntimeSecrets({
      APP_ENV: "production",
      SECRET_KEY: "x".repeat(40),
      ENCRYPTION_KEY: "y".repeat(40),
      DATABASE_URL: "postgresql://db",
    } as NodeJS.ProcessEnv);
    expect(ok.isProduction).toBe(true);
    expect(ok.secretKey).toBe("x".repeat(40));

    const prevEnv = settings.APP_ENV;
    const prevKey = settings.RESEND_API_KEY;
    try {
      settings.APP_ENV = "production";
      settings.RESEND_API_KEY = "";
      const emailRes = await sendOtpEmail("student@example.com", "123456", "Test");
      expect(emailRes.success).toBe(false);
      expect(emailRes.meta.dev_mode).toBe(false);
      expect(emailRes.meta.otp).toBeUndefined();
    } finally {
      settings.APP_ENV = prevEnv;
      settings.RESEND_API_KEY = prevKey;
    }
  });

  it("generates, hashes, and verifies 6-digit OTPs", async () => {
    const otp = generateOtp();
    expect(otp).toMatch(/^\d{6}$/);
    const hashed = await hashOtp(otp);
    expect(await verifyOtp(otp, hashed)).toBe(true);
    expect(await verifyOtp("000000", hashed)).toBe(false);
  });

  it("issues and decodes JWT access tokens with unique jti and SHA-256 hash", () => {
    const token = createAccessToken("user-123", 10);
    const token2 = createAccessToken("user-123", 10);
    const decoded = decodeAccessToken(token);
    const decoded2 = decodeAccessToken(token2);
    expect(decoded?.sub).toBe("user-123");
    expect(typeof decoded?.jti).toBe("string");
    expect(decoded?.jti).not.toBe(decoded2?.jti);
    expect(hashToken(token)).toMatch(/^[a-f0-9]{64}$/);
    expect(decodeAccessToken("invalid.token.value")).toBeNull();
  });

  it("encrypts, decrypts, and masks PII using $enc$v1$ AES-256-GCM", () => {
    const phone = "+91-9876543210";
    const enc = encryptField(phone);
    expect(enc?.startsWith("$enc$v1$")).toBe(true);
    expect(decryptField(enc)).toBe(phone);
    expect(maskSensitiveData(enc, "phone")).toBe("**********3210");
    expect(maskSensitiveData(encryptField("2002-05-14"), "dob")).toBe(
      "****-**-**"
    );
    expect(maskSensitiveData(encryptField("123 Main Street"), "address")).toBe(
      "123 ****"
    );
    // Legacy unencrypted string passes through safely
    expect(decryptField("plain-legacy")).toBe("plain-legacy");
  });
});

describe("Services & Scoring Engines", () => {
  it("caps passive course completion skill proficiency at Basic (<=49)", () => {
    const now = new Date();
    const [score, level, status] = computeProficiency([
      {
        id: "1",
        student_skill_id: "s1",
        student_user_id: "u1",
        source_type: "course_completion",
        source_id: "c1",
        source_title: "Course 1",
        score_awarded: 95,
        weight: 1,
        is_verified: false,
        verified_by_user_id: null,
        notes: null,
        created_at: now,
      },
    ]);
    expect(score).toBeLessThanOrEqual(49);
    expect(level).toBe("Basic");
    expect(status).toBe("evidence_backed");
  });

  it("grants Expert proficiency only with >=90 score and >=2 assessed evidences", () => {
    const now = new Date();
    const [score, level, status] = computeProficiency([
      {
        id: "1",
        student_skill_id: "s1",
        student_user_id: "u1",
        source_type: "quiz_attempt",
        source_id: "q1",
        source_title: "Quiz 1",
        score_awarded: 95,
        weight: 1,
        is_verified: false,
        verified_by_user_id: null,
        notes: null,
        created_at: now,
      },
      {
        id: "2",
        student_skill_id: "s1",
        student_user_id: "u1",
        source_type: "trainer_evaluation",
        source_id: "t1",
        source_title: "Eval",
        score_awarded: 92,
        weight: 1,
        is_verified: true,
        verified_by_user_id: "trainer-1",
        notes: null,
        created_at: now,
      },
    ]);
    expect(score).toBe(93.5);
    expect(level).toBe("Expert");
    expect(status).toBe("trainer_verified");
  });

  it("computes employment opportunity match and education eligibility", () => {
    const now = new Date();
    const res = computeOpportunityMatch({
      opp: {
        id: "o1",
        organization_id: null,
        title: "Backend Intern",
        organization_name: "Acme",
        description: "Node + SQL",
        opportunity_type: "internship",
        required_skills: ["Node.js", "SQL"],
        preferred_skills: ["TypeScript"],
        education_requirement: "Undergraduate",
        experience_requirement: "Fresher",
        location: "Remote",
        is_remote: true,
        compensation_text: null,
        application_deadline: null,
        external_apply_url: null,
        source_name: "Test",
        is_demonstration: false,
        last_verified_at: now,
        is_active: true,
        created_at: now,
      },
      studentSkills: ["Node.js", "SQL", "TypeScript"],
      studentEducation: "Undergraduate",
      projectCount: 2,
      workExpCount: 1,
    });
    expect(res.is_eligible).toBe(true);
    expect(res.match_percentage).toBeGreaterThan(80);
    expect(res.missing_skills).toEqual([]);
  });

  it("generates a valid PDF buffer for CV export", async () => {
    const buf = await buildCvPdf(
      {
        personal: { full_name: "Test Student", email: "test@example.com" },
        professional_summary: "Focused software engineering learner.",
        technical_skills: ["TypeScript", "PostgreSQL"],
      },
      "Helvetica"
    );
    expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buf.length).toBeGreaterThan(500);
  });

  it("provides deterministic AI fallbacks and deployment sanitization", async () => {
    const quiz = await generateQuizQuestionsAi(
      "PostgreSQL provides ACID transactions and relational integrity for structured backends.",
      "PostgreSQL",
      "Beginner",
      2
    );
    expect(quiz.questions.length).toBe(2);

    const shortEval = evaluateShortAnswerAssisted(
      "PostgreSQL supports ACID relational schemas",
      "PostgreSQL ACID relational",
      2
    );
    expect(shortEval.is_correct).toBe(true);

    const cvImprove = await improveCvAi("Backend Engineer", "", ["SQL"], [], []);
    expect(cvImprove.suggestions.length).toBeGreaterThan(1);

    expect(sanitizeLogLine("Using token ghp_1234567890abcdef in build")).toBe(
      "Using token [REDACTED] in build"
    );
    expect(detectFramework("my-vite-app", "TypeScript")).toBe("React / Vite");

    // Webhook signature check returns false when secret is unconfigured
    expect(
      verifyVercelWebhookSignature(
        Buffer.from("{}"),
        crypto.createHmac("sha1", "x").update("{}").digest("hex")
      )
    ).toBe(false);
  });

  it("computes Holland RIASEC scores and quiz Beginner/Intermediate placement", () => {
    expect(computeQuizPlacementLevel(69.9)).toBe("Beginner");
    expect(computeQuizPlacementLevel(70)).toBe("Intermediate");
    expect(computeQuizPlacementLevel(95)).toBe("Intermediate");

    const scores = computeRiasecScores(
      [
        {
          id: "q-r",
          category: "tech",
          question_text: "Hands-on systems",
          question_type: "multiple_choice",
          weight: 1,
          riasec_dimension: "Realistic",
          target_group: "all",
          is_active: true,
          order_index: 1,
          options: [
            {
              text: "Build networks",
              traits: { technical: 1 },
              riasec: { Realistic: 1, Investigative: 0.4 },
            },
          ],
        },
      ],
      { "q-r": 0 }
    );
    expect(scores.Realistic).toBeGreaterThan(70);
    expect(scores).toHaveProperty("Conventional");
    expect(scores).toHaveProperty("Enterprising");
  });
});
