import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import {
  calculateAssessmentRecommendations,
  computeQuizPlacementLevel,
  getAllCareersCached,
  getAssessmentQuestionsCached,
  getScoringWeightsCached,
} from "../services/recommendationEngine.js";
import { buildCareerOut } from "../serializers/index.js";

const router = Router();

const AssessmentSubmissionSchema = z.object({
  responses: z.record(z.unknown()),
  student_group: z.enum(["after_10th", "after_12th", "engineering"]).optional().nullable(),
  stream_or_branch: z.string().max(100).optional().nullable(),
  year_of_study: z.string().max(50).optional().nullable(),
  aptitude_score: z.number().min(0).max(100).optional().nullable(),
  skill_track: z.string().max(100).optional().nullable(),
  skill_quiz_score: z.number().min(0).max(100).optional().nullable(),
  skill_level: z.enum(["Beginner", "Intermediate"]).optional().nullable(),
});

const GuidanceQuizSubmitSchema = z.object({
  student_group: z.enum(["after_10th", "after_12th", "engineering"]).default("engineering"),
  track: z.string().min(2).max(64),
  answers: z.record(z.number().int().min(0)),
  time_taken_seconds: z.number().int().min(0).default(0),
});

const CareerCompareSchema = z.object({
  career_ids: z.array(z.string()).min(1).max(4),
});

const careerInclude = {
  career_categories: true,
  career_skills: true,
  career_qualifications: true,
  career_exams: true,
  career_courses: true,
  career_subjects: true,
  career_related_roles: true,
};

router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const cached = fastCache.get("categories:all");
    if (cached) {
      res.json(cached);
      return;
    }

    const categories = await prisma.career_categories.findMany({
      include: { _count: { select: { careers: true } } },
      orderBy: { name: "asc" },
    });

    const result = categories.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      icon: c.icon || "Briefcase",
      career_count: c._count.careers,
    }));
    fastCache.set("categories:all", result, 120);
    res.json(result);
  })
);

router.get(
  "/list",
  asyncHandler(async (req, res) => {
    const search = (req.query.search as string) || undefined;
    const categoryId = (req.query.category_id as string) || undefined;
    const sector = (req.query.sector as string) || undefined;
    const workType = (req.query.work_type as string) || undefined;
    const educationLevel = (req.query.education_level as string) || undefined;
    const sortBy = (req.query.sort_by as string) || undefined;

    const cacheKey = `careers:list:${search}:${categoryId}:${sector}:${workType}:${educationLevel}:${sortBy}`;
    const cached = fastCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    let list = [...(await getAllCareersCached())];

    if (categoryId && categoryId.toLowerCase() !== "all") {
      list = list.filter((c) => c.category_id === categoryId);
    }
    if (sector && sector.toLowerCase() !== "all") {
      list = list.filter(
        (c) => c.sector && c.sector.toLowerCase() === sector.toLowerCase()
      );
    }
    if (workType && workType.toLowerCase() !== "all") {
      list = list.filter(
        (c) =>
          c.work_type && c.work_type.toLowerCase() === workType.toLowerCase()
      );
    }
    if (educationLevel && educationLevel.toLowerCase() !== "all") {
      const elLower = educationLevel.toLowerCase();
      list = list.filter(
        (c) =>
          c.minimum_education &&
          c.minimum_education.toLowerCase().includes(elLower)
      );
    }
    if (search) {
      const sLower = search.toLowerCase().trim();
      list = list.filter(
        (c) =>
          c.title.toLowerCase().includes(sLower) ||
          (c.description && c.description.toLowerCase().includes(sLower)) ||
          (c.sector && c.sector.toLowerCase().includes(sLower)) ||
          c.career_skills.some((sk) =>
            sk.skill_name.toLowerCase().includes(sLower)
          )
      );
    }

    if (sortBy === "demand") {
      const weights: Record<string, number> = {
        "very high": 3,
        high: 2,
        moderate: 1,
        steady: 0,
      };
      list.sort(
        (a, b) =>
          (weights[(b.demand_level || "").toLowerCase()] ?? 0) -
          (weights[(a.demand_level || "").toLowerCase()] ?? 0)
      );
    } else if (sortBy === "salary") {
      list.sort((a, b) =>
        (b.average_salary || "").localeCompare(a.average_salary || "")
      );
    } else {
      list.sort((a, b) => a.title.toLowerCase().localeCompare(b.title.toLowerCase()));
    }

    const result = list.map(buildCareerOut);
    fastCache.set(cacheKey, result, 300);
    res.json(result);
  })
);

router.get(
  "/questions/assessment",
  asyncHandler(async (_req, res) => {
    const questions = await getAssessmentQuestionsCached();
    res.json(questions.filter((q) => q.is_active !== false));
  })
);

router.get(
  "/scoring-weights",
  asyncHandler(async (_req, res) => {
    const [school, engineering, fallback] = await Promise.all([
      getScoringWeightsCached("after_10th"),
      getScoringWeightsCached("engineering"),
      getScoringWeightsCached(null),
    ]);
    res.json({ school, engineering, default: fallback });
  })
);

const GUIDANCE_TRACKS = [
  {
    track: "school_aptitude",
    title: "School Aptitude & Subject-Strength Check",
    target_group: "school",
    description: "Quantitative, logical reasoning, and core STEM check for After 10th & After 12th students.",
    time_limit_minutes: 6,
  },
  {
    track: "web_fullstack",
    title: "Web and Full-Stack Development",
    target_group: "engineering",
    description: "HTTP, React, Express, TypeScript, and PostgreSQL fundamentals.",
    time_limit_minutes: 6,
  },
  {
    track: "data_ai_ml",
    title: "Data Science and AI/ML",
    target_group: "engineering",
    description: "Model evaluation, regression/classification, SQL analytics, and neural network basics.",
    time_limit_minutes: 6,
  },
  {
    track: "cybersecurity",
    title: "Cybersecurity",
    target_group: "engineering",
    description: "CIA triad, SQL injection defense, Argon2id hashing, least privilege, and XSS/HTTP headers.",
    time_limit_minutes: 6,
  },
  {
    track: "cloud_devops",
    title: "Cloud and DevOps",
    target_group: "engineering",
    description: "Containers, CI/CD, TLS/HTTPS, reverse proxies, IaC, and connection pooling.",
    time_limit_minutes: 6,
  },
];

router.get(
  "/guidance-quizzes",
  asyncHandler(async (req, res) => {
    const track = (req.query.track as string) || undefined;
    const questions = await prisma.guidance_quiz_questions.findMany({
      where: {
        is_active: true,
        ...(track ? { track } : {}),
      },
      orderBy: [{ track: "asc" }, { id: "asc" }],
    });

    res.json({
      tracks: GUIDANCE_TRACKS,
      questions: questions.map((q) => ({
        id: q.id,
        track: q.track,
        target_group: q.target_group,
        difficulty: q.difficulty,
        question_text: q.question_text,
        options: Array.isArray(q.options) ? q.options : [],
        time_limit_seconds: q.time_limit_seconds,
      })),
    });
  })
);

router.post(
  "/guidance-quizzes/submit",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(GuidanceQuizSubmitSchema, req.body);
    const questions = await prisma.guidance_quiz_questions.findMany({
      where: { track: data.track, is_active: true },
      orderBy: { id: "asc" },
    });
    if (questions.length === 0) {
      throw new HttpError(404, `No questions found for quiz track '${data.track}'.`);
    }

    let correctCount = 0;
    const feedback = questions.map((q) => {
      const selected = data.answers[q.id];
      const isCorrect = selected === q.correct_index;
      if (isCorrect) correctCount += 1;
      return {
        question_id: q.id,
        is_correct: isCorrect,
        selected_index: selected ?? null,
        correct_index: q.correct_index,
        explanation: q.explanation ?? null,
      };
    });

    const scorePercentage =
      Math.round((correctCount / questions.length) * 1000) / 10;
    const placedLevel =
      data.track === "school_aptitude"
        ? null
        : computeQuizPlacementLevel(scorePercentage);

    let attemptId = `guest-quiz-${Date.now()}`;
    if (req.user) {
      const saved = await prisma.guidance_quiz_attempts.create({
        data: {
          user_id: req.user.id,
          student_group: data.student_group,
          track: data.track,
          score_percentage: scorePercentage,
          correct_count: correctCount,
          total_questions: questions.length,
          placed_level: placedLevel,
          time_taken_seconds: data.time_taken_seconds,
        },
      });
      attemptId = saved.id;
    }

    res.json({
      attempt_id: attemptId,
      track: data.track,
      student_group: data.student_group,
      score_percentage: scorePercentage,
      correct_count: correctCount,
      total_questions: questions.length,
      placed_level: placedLevel,
      time_taken_seconds: data.time_taken_seconds,
      feedback,
    });
  })
);

router.post(
  "/assessment/submit",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(AssessmentSubmissionSchema, req.body);
    const currentUser = req.user;

    const { recommendations: recommendationsData, riasec_scores, weights_used } =
      await calculateAssessmentRecommendations(
        currentUser ? currentUser.id : "guest",
        data.responses,
        {
          studentGroup: data.student_group,
          streamOrBranch: data.stream_or_branch,
          yearOfStudy: data.year_of_study,
          aptitudeScore: data.aptitude_score,
          skillTrack: data.skill_track,
          skillQuizScore: data.skill_quiz_score,
          skillLevel: data.skill_level,
        }
      );

    let assessmentId = `guest-assessment-${Date.now()}`;
    const topRecSnapshot = recommendationsData.slice(0, 6).map((item) => ({
      career_id: item.career.id,
      title: item.career.title,
      match_percentage: item.match_percentage,
      scoring_basis: item.scoring_basis,
    }));

    if (currentUser) {
      const assessment = await prisma.career_assessments.create({
        data: {
          user_id: currentUser.id,
          responses: data.responses as Prisma.InputJsonValue,
          student_group: data.student_group ?? null,
          stream_or_branch: data.stream_or_branch ?? null,
          year_of_study: data.year_of_study ?? null,
          riasec_scores: riasec_scores as Prisma.InputJsonValue,
          aptitude_score: data.aptitude_score ?? null,
          skill_track: data.skill_track ?? null,
          skill_quiz_score: data.skill_quiz_score ?? null,
          skill_level: data.skill_level ?? null,
          weights_snapshot: weights_used as unknown as Prisma.InputJsonValue,
          top_recommendations: topRecSnapshot as Prisma.InputJsonValue,
        },
      });
      assessmentId = assessment.id;

      await prisma.career_recommendations.deleteMany({
        where: { user_id: currentUser.id },
      });

      const createdRecs = await prisma.$transaction(
        recommendationsData.map((item) =>
          prisma.career_recommendations.create({
            data: {
              assessment_id: assessmentId,
              user_id: currentUser.id,
              career_id: item.career.id,
              match_percentage: item.match_percentage,
              why_matched: item.why_matched,
              saved: false,
              matching_traits: item.matching_traits,
              skills_acquired: item.skills_acquired,
              skills_to_develop: item.skills_to_develop,
              matched_subjects: item.matched_subjects,
            },
          })
        )
      );

      res.json({
        assessment_id: assessmentId,
        student_group: data.student_group ?? null,
        stream_or_branch: data.stream_or_branch ?? null,
        year_of_study: data.year_of_study ?? null,
        riasec_scores,
        weights_used,
        aptitude_score: data.aptitude_score ?? null,
        skill_track: data.skill_track ?? null,
        skill_quiz_score: data.skill_quiz_score ?? null,
        skill_level: data.skill_level ?? null,
        recommendations: recommendationsData.map((item, idx) => ({
          id: createdRecs[idx].id,
          career: buildCareerOut(item.career),
          match_percentage: item.match_percentage,
          why_matched: item.why_matched,
          saved: false,
          matching_traits: item.matching_traits,
          skills_acquired: item.skills_acquired,
          skills_to_develop: item.skills_to_develop,
          matched_subjects: item.matched_subjects,
          education_required: item.education_required,
          scoring_basis: item.scoring_basis,
          is_interest_based: item.is_interest_based,
          has_skill_quiz: item.has_skill_quiz,
          recommended_course_level: item.recommended_course_level,
        })),
      });
      return;
    }

    res.json({
      assessment_id: assessmentId,
      student_group: data.student_group ?? null,
      stream_or_branch: data.stream_or_branch ?? null,
      year_of_study: data.year_of_study ?? null,
      riasec_scores,
      weights_used,
      aptitude_score: data.aptitude_score ?? null,
      skill_track: data.skill_track ?? null,
      skill_quiz_score: data.skill_quiz_score ?? null,
      skill_level: data.skill_level ?? null,
      recommendations: recommendationsData.map((item) => ({
        id: `guest-${item.career.id}`,
        career: buildCareerOut(item.career),
        match_percentage: item.match_percentage,
        why_matched: item.why_matched,
        saved: false,
        matching_traits: item.matching_traits,
        skills_acquired: item.skills_acquired,
        skills_to_develop: item.skills_to_develop,
        matched_subjects: item.matched_subjects,
        education_required: item.education_required,
        scoring_basis: item.scoring_basis,
        is_interest_based: item.is_interest_based,
        has_skill_quiz: item.has_skill_quiz,
        recommended_course_level: item.recommended_course_level,
      })),
    });
  })
);

router.get(
  "/history/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [assessments, quizAttempts] = await Promise.all([
      prisma.career_assessments.findMany({
        where: { user_id: req.user!.id },
        orderBy: { completed_at: "asc" },
      }),
      prisma.guidance_quiz_attempts.findMany({
        where: { user_id: req.user!.id },
        orderBy: { created_at: "asc" },
      }),
    ]);

    res.json({
      assessments: assessments.map((a) => ({
        id: a.id,
        completed_at: a.completed_at,
        student_group: a.student_group ?? null,
        stream_or_branch: a.stream_or_branch ?? null,
        year_of_study: a.year_of_study ?? null,
        riasec_scores: a.riasec_scores ?? null,
        aptitude_score: a.aptitude_score ?? null,
        skill_track: a.skill_track ?? null,
        skill_quiz_score: a.skill_quiz_score ?? null,
        skill_level: a.skill_level ?? null,
        weights_snapshot: a.weights_snapshot ?? null,
        top_recommendations: Array.isArray(a.top_recommendations)
          ? a.top_recommendations
          : [],
      })),
      quiz_attempts: quizAttempts,
    });
  })
);

router.get(
  "/recommendations/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const recs = await prisma.career_recommendations.findMany({
      where: { user_id: req.user!.id },
      orderBy: { match_percentage: "desc" },
      take: 15,
      include: { careers: { include: careerInclude } },
    });

    if (recs.length === 0) {
      const allCareers = await prisma.careers.findMany({
        take: 10,
        include: careerInclude,
      });
      res.json(
        allCareers.map((c) => {
          const reqSkills = Array.isArray(c.required_skills)
            ? (c.required_skills as string[])
            : [];
          return {
            id: c.id,
            career: buildCareerOut(c),
            match_percentage: 88.0,
            why_matched:
              "High demand career aligning with foundational learning tracks.",
            saved: false,
            matching_traits: ["Foundational Track", "High Industry Demand"],
            skills_acquired: reqSkills.slice(0, 2),
            skills_to_develop:
              reqSkills.length > 2 ? reqSkills.slice(2, 5) : reqSkills,
            matched_subjects: c.career_subjects
              .slice(0, 3)
              .map((s) => s.subject_name),
            education_required: c.minimum_education,
          };
        })
      );
      return;
    }

    res.json(
      recs.map((r) => ({
        id: r.id,
        career: buildCareerOut(r.careers),
        match_percentage: r.match_percentage,
        why_matched: r.why_matched,
        saved: r.saved,
        matching_traits: Array.isArray(r.matching_traits)
          ? r.matching_traits
          : [],
        skills_acquired: Array.isArray(r.skills_acquired)
          ? r.skills_acquired
          : [],
        skills_to_develop: Array.isArray(r.skills_to_develop)
          ? r.skills_to_develop
          : [],
        matched_subjects: Array.isArray(r.matched_subjects)
          ? r.matched_subjects
          : [],
        education_required: r.careers.minimum_education,
        has_skill_quiz: Boolean(r.careers.has_skill_quiz),
        is_interest_based: !r.careers.has_skill_quiz,
      }))
    );
  })
);

router.post(
  "/compare",
  asyncHandler(async (req, res) => {
    const data = parseBody(CareerCompareSchema, req.body);
    const careers = await prisma.careers.findMany({
      where: { id: { in: data.career_ids } },
      include: careerInclude,
    });
    if (careers.length === 0) {
      throw new HttpError(404, "No careers found matching provided IDs.");
    }
    res.json(careers.map(buildCareerOut));
  })
);

router.post(
  "/save/:careerId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const careerId = req.params.careerId;
    const career = await prisma.careers.findUnique({ where: { id: careerId } });
    if (!career) throw new HttpError(404, "Career not found.");

    const savedEntry = await prisma.user_saved_careers.findFirst({
      where: { user_id: req.user!.id, career_id: careerId },
    });
    const rec = await prisma.career_recommendations.findFirst({
      where: { user_id: req.user!.id, career_id: careerId },
    });

    if (savedEntry) {
      await prisma.user_saved_careers.delete({ where: { id: savedEntry.id } });
      if (rec) {
        await prisma.career_recommendations.update({
          where: { id: rec.id },
          data: { saved: false },
        });
      }
      res.json({ saved: false, message: "Career removed from saved list" });
      return;
    }

    await prisma.user_saved_careers.create({
      data: { user_id: req.user!.id, career_id: career.id },
    });
    if (rec) {
      await prisma.career_recommendations.update({
        where: { id: rec.id },
        data: { saved: true },
      });
    } else {
      await prisma.career_recommendations.create({
        data: {
          user_id: req.user!.id,
          career_id: career.id,
          match_percentage: 85.0,
          why_matched: "Saved by student for personal career planning.",
          saved: true,
          matching_traits: [],
          skills_acquired: [],
          skills_to_develop: [],
          matched_subjects: [],
        },
      });
    }
    res.json({ saved: true, message: "Career saved successfully" });
  })
);

router.get(
  "/saved/list",
  requireAuth,
  asyncHandler(async (req, res) => {
    const saved = await prisma.user_saved_careers.findMany({
      where: { user_id: req.user!.id },
      include: { careers: { include: careerInclude } },
    });
    res.json(saved.map((item) => buildCareerOut(item.careers)));
  })
);

router.get(
  "/:careerId",
  asyncHandler(async (req, res) => {
    const careerId = req.params.careerId;
    const cacheKey = `career:single:${careerId}`;
    const cached = fastCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const career = await prisma.careers.findFirst({
      where: { OR: [{ id: careerId }, { slug: careerId }] },
      include: careerInclude,
    });
    if (!career) throw new HttpError(404, "Career not found.");

    const result = buildCareerOut(career);
    fastCache.set(cacheKey, result, 120);
    res.json(result);
  })
);

export default router;
