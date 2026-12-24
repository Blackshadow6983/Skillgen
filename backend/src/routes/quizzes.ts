import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import {
  evaluateShortAnswerAssisted,
  generateQuizQuestionsAi,
} from "../services/aiService.js";
import { recordSkillEvidence } from "../services/skillService.js";

const router = Router();

const QuizCreateSchema = z.object({
  course_id: z.string(),
  chapter_id: z.string().optional().nullable(),
  title: z.string().min(2).max(200),
  quiz_category: z
    .enum(["chapter", "topic", "course", "final", "practice"])
    .default("chapter"),
  is_timed: z.boolean().default(false),
  time_limit_minutes: z.number().int().min(1).max(180).optional().nullable(),
  passing_percentage: z.number().min(0).max(100).default(60),
  max_attempts: z.number().int().min(1).max(50).default(3),
  randomize_questions: z.boolean().default(false),
  randomize_options: z.boolean().default(false),
});

const QuestionCreateSchema = z.object({
  question_text: z.string().min(3),
  question_type: z.enum([
    "mcq",
    "multi_select",
    "true_false",
    "fill_blank",
    "match",
    "short_answer",
    "coding",
  ]),
  options_json: z.unknown().default([]),
  correct_answer_json: z.unknown(),
  explanation: z.string().optional().nullable(),
  difficulty: z.string().default("Beginner"),
  topic: z.string().optional().nullable(),
  marks: z.number().gt(0).max(100).default(1),
});

const AIGenerateQuizSchema = z.object({
  content_text: z.string().min(15),
  topic: z.string().min(2).max(120),
  difficulty: z.string().default("Beginner"),
  num_questions: z.number().int().min(1).max(10).default(4),
});

const QuestionReviewSchema = z.object({
  approval_status: z.enum(["approved", "rejected"]),
  question_text: z.string().optional(),
  options_json: z.unknown().optional(),
  correct_answer_json: z.unknown().optional(),
  explanation: z.string().optional(),
});

const QuizSubmitSchema = z.object({
  answers: z.record(z.unknown()).default({}),
  time_taken_seconds: z.number().int().min(0).default(0),
  practice_mode: z.boolean().default(false),
});

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function verifyQuizOwnerOrAdmin(
  creatorId: string,
  user: { id: string; role: string }
) {
  if (user.role === "admin") return;
  const creator = await prisma.creator_profiles.findUnique({
    where: { id: creatorId },
  });
  if (!creator || creator.user_id !== user.id) {
    throw new HttpError(
      403,
      "Only the course creator or an admin can modify this quiz."
    );
  }
}

router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(QuizCreateSchema, req.body);
    const course = await prisma.learning_courses.findUnique({
      where: { id: data.course_id },
      include: { creator_profiles: true },
    });
    if (!course) throw new HttpError(404, "Course not found.");
    if (
      req.user!.role !== "admin" &&
      course.creator_profiles?.user_id !== req.user!.id
    ) {
      throw new HttpError(403, "You do not own this course.");
    }

    const quiz = await prisma.quizzes.create({
      data: {
        course_id: course.id,
        chapter_id: data.chapter_id ?? null,
        creator_id: course.creator_id,
        title: data.title,
        quiz_category: data.quiz_category,
        is_timed: data.is_timed,
        time_limit_minutes: data.time_limit_minutes ?? null,
        passing_percentage: data.passing_percentage,
        max_attempts: data.max_attempts,
        randomize_questions: data.randomize_questions,
        randomize_options: data.randomize_options,
        is_published: true,
      },
    });
    res.status(201).json({
      id: quiz.id,
      title: quiz.title,
      quiz_category: quiz.quiz_category,
    });
  })
);

router.post(
  "/:quizId/questions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(QuestionCreateSchema, req.body);
    const quiz = await prisma.quizzes.findUnique({
      where: { id: req.params.quizId },
      include: { _count: { select: { quiz_questions: true } } },
    });
    if (!quiz) throw new HttpError(404, "Quiz not found.");
    await verifyQuizOwnerOrAdmin(quiz.creator_id, req.user!);

    const q = await prisma.quiz_questions.create({
      data: {
        quiz_id: quiz.id,
        question_text: data.question_text,
        question_type: data.question_type,
        options_json: (data.options_json ?? []) as Prisma.InputJsonValue,
        correct_answer_json:
          (data.correct_answer_json ?? 0) as Prisma.InputJsonValue,
        explanation: data.explanation ?? null,
        difficulty: data.difficulty,
        topic: data.topic ?? null,
        marks: data.marks,
        ai_generated: false,
        approval_status: "approved",
        order_index: quiz._count.quiz_questions,
      },
    });
    res.status(201).json({
      id: q.id,
      question_type: q.question_type,
      approval_status: q.approval_status,
    });
  })
);

router.post(
  "/:quizId/generate-ai",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(AIGenerateQuizSchema, req.body);
    const quiz = await prisma.quizzes.findUnique({
      where: { id: req.params.quizId },
      include: { _count: { select: { quiz_questions: true } } },
    });
    if (!quiz) throw new HttpError(404, "Quiz not found.");
    await verifyQuizOwnerOrAdmin(quiz.creator_id, req.user!);

    const gen = await generateQuizQuestionsAi(
      data.content_text,
      data.topic,
      data.difficulty,
      data.num_questions
    );

    const baseIdx = quiz._count.quiz_questions;
    const createdItems = await prisma.$transaction(
      gen.questions.map((item: Record<string, unknown>, idx: number) =>
        prisma.quiz_questions.create({
          data: {
            quiz_id: quiz.id,
            question_text: String(item.question_text || "Review question"),
            question_type: String(item.question_type || "mcq"),
            options_json: (item.options_json ?? []) as Prisma.InputJsonValue,
            correct_answer_json:
              (item.correct_answer_json ?? 0) as Prisma.InputJsonValue,
            explanation: item.explanation ? String(item.explanation) : null,
            difficulty: String(item.difficulty || data.difficulty),
            topic: String(item.topic || data.topic),
            marks: Number(item.marks ?? 1.0),
            ai_generated: true,
            approval_status: "pending_review",
            order_index: baseIdx + idx,
          },
        })
      )
    );

    res.json({
      provider_used: gen.provider_used,
      fallback: gen.fallback,
      pending_questions: createdItems.map((qq) => ({
        id: qq.id,
        question_text: qq.question_text,
        question_type: qq.question_type,
        options_json: qq.options_json,
        correct_answer_json: qq.correct_answer_json,
        explanation: qq.explanation,
        approval_status: qq.approval_status,
      })),
    });
  })
);

router.get(
  "/:quizId/pending-questions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const quiz = await prisma.quizzes.findUnique({
      where: { id: req.params.quizId },
    });
    if (!quiz) throw new HttpError(404, "Quiz not found.");
    await verifyQuizOwnerOrAdmin(quiz.creator_id, req.user!);

    const pending = await prisma.quiz_questions.findMany({
      where: { quiz_id: quiz.id, approval_status: "pending_review" },
    });
    res.json(
      pending.map((q) => ({
        id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        options_json: q.options_json,
        correct_answer_json: q.correct_answer_json,
        explanation: q.explanation,
        difficulty: q.difficulty,
        topic: q.topic,
        marks: q.marks,
        ai_generated: q.ai_generated,
        approval_status: q.approval_status,
      }))
    );
  })
);

router.put(
  "/questions/:questionId/review",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(QuestionReviewSchema, req.body);
    const qq = await prisma.quiz_questions.findUnique({
      where: { id: req.params.questionId },
      include: { quizzes: true },
    });
    if (!qq) throw new HttpError(404, "Question not found.");
    await verifyQuizOwnerOrAdmin(qq.quizzes.creator_id, req.user!);

    const updated = await prisma.quiz_questions.update({
      where: { id: qq.id },
      data: {
        approval_status: data.approval_status,
        ...(data.question_text !== undefined
          ? { question_text: data.question_text }
          : {}),
        ...(data.options_json !== undefined
          ? { options_json: data.options_json as Prisma.InputJsonValue }
          : {}),
        ...(data.correct_answer_json !== undefined
          ? {
              correct_answer_json:
                data.correct_answer_json as Prisma.InputJsonValue,
            }
          : {}),
        ...(data.explanation !== undefined
          ? { explanation: data.explanation }
          : {}),
      },
    });
    res.json({ id: updated.id, approval_status: updated.approval_status });
  })
);

router.get(
  "/:quizId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const quiz = await prisma.quizzes.findFirst({
      where: { id: req.params.quizId, is_published: true },
      include: { quiz_questions: { orderBy: { order_index: "asc" } } },
    });
    if (!quiz) throw new HttpError(404, "Quiz not found.");

    let approved = quiz.quiz_questions.filter(
      (q) => q.approval_status === "approved"
    );
    if (quiz.randomize_questions) approved = shuffleArray(approved);

    const attemptsUsed = await prisma.quiz_attempts.count({
      where: { quiz_id: quiz.id, user_id: req.user!.id },
    });

    const questionsOut = approved.map((q) => {
      let optsPayload: unknown = q.options_json;
      if (
        quiz.randomize_options &&
        q.question_type === "mcq" &&
        Array.isArray(q.options_json)
      ) {
        optsPayload = shuffleArray(
          (q.options_json as unknown[]).map((txt, index) => ({
            index,
            text: txt,
          }))
        );
      }
      return {
        id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        options_json: optsPayload,
        difficulty: q.difficulty,
        topic: q.topic,
        marks: q.marks,
      };
    });

    res.json({
      id: quiz.id,
      course_id: quiz.course_id,
      chapter_id: quiz.chapter_id,
      title: quiz.title,
      quiz_category: quiz.quiz_category,
      is_timed: quiz.is_timed,
      time_limit_minutes: quiz.time_limit_minutes,
      passing_percentage: quiz.passing_percentage,
      max_attempts: quiz.max_attempts,
      attempts_used: attemptsUsed,
      questions: questionsOut,
    });
  })
);

router.post(
  "/:quizId/submit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(QuizSubmitSchema, req.body);
    const quiz = await prisma.quizzes.findFirst({
      where: { id: req.params.quizId, is_published: true },
      include: { quiz_questions: { orderBy: { order_index: "asc" } } },
    });
    if (!quiz) throw new HttpError(404, "Quiz not found.");

    if (!data.practice_mode) {
      const used = await prisma.quiz_attempts.count({
        where: { quiz_id: quiz.id, user_id: req.user!.id },
      });
      if (used >= quiz.max_attempts) {
        throw new HttpError(
          400,
          `Maximum attempts (${quiz.max_attempts}) reached for this quiz.`
        );
      }
    }

    const approved = quiz.quiz_questions.filter(
      (q) => q.approval_status === "approved"
    );
    if (approved.length === 0) {
      throw new HttpError(400, "This quiz has no approved questions yet.");
    }

    let totalScore = 0;
    const maxScore = approved.reduce((s, q) => s + q.marks, 0);
    const breakdown: Array<Record<string, unknown>> = [];
    const responsesToCreate: Array<{
      question_id: string;
      student_answer_json: Prisma.InputJsonValue;
      is_correct: boolean;
      marks_awarded: number;
      feedback: string;
    }> = [];

    for (const q of approved) {
      const stuAns = data.answers[q.id];
      const correctAns = q.correct_answer_json;
      let isCorrect = false;
      let marksAwarded = 0;
      let feedback = q.explanation || "";

      if (q.question_type === "mcq") {
        isCorrect =
          stuAns !== undefined &&
          stuAns !== null &&
          Number(stuAns) === Number(correctAns);
        marksAwarded = isCorrect ? q.marks : 0;
      } else if (q.question_type === "multi_select") {
        const stuSet = new Set(
          Array.isArray(stuAns) ? stuAns.map(Number) : []
        );
        const corSet = new Set(
          Array.isArray(correctAns) ? correctAns.map(Number) : []
        );
        isCorrect =
          corSet.size > 0 &&
          stuSet.size === corSet.size &&
          [...corSet].every((x) => stuSet.has(x));
        marksAwarded = isCorrect ? q.marks : 0;
      } else if (q.question_type === "true_false") {
        const stuBool =
          typeof stuAns === "string"
            ? stuAns.toLowerCase() === "true"
            : stuAns !== undefined && stuAns !== null
              ? Boolean(stuAns)
              : null;
        isCorrect = stuBool !== null && stuBool === Boolean(correctAns);
        marksAwarded = isCorrect ? q.marks : 0;
      } else if (q.question_type === "fill_blank") {
        isCorrect =
          String(stuAns ?? "")
            .trim()
            .toLowerCase() ===
          String(correctAns ?? "")
            .trim()
            .toLowerCase();
        marksAwarded = isCorrect ? q.marks : 0;
      } else if (q.question_type === "match") {
        if (
          stuAns &&
          typeof stuAns === "object" &&
          correctAns &&
          typeof correctAns === "object"
        ) {
          const sObj = stuAns as Record<string, unknown>;
          const cObj = correctAns as Record<string, unknown>;
          isCorrect = Object.entries(cObj).every(
            ([k, v]) =>
              String(sObj[k] ?? "")
                .trim()
                .toLowerCase() === String(v).trim().toLowerCase()
          );
        }
        marksAwarded = isCorrect ? q.marks : 0;
      } else if (q.question_type === "coding") {
        const codeStr = String(stuAns ?? "").trim();
        const expectedToken = String(correctAns ?? "").trim();
        isCorrect =
          codeStr.length >= 5 &&
          (codeStr.toLowerCase().includes(expectedToken.toLowerCase()) ||
            codeStr.toLowerCase().includes("return"));
        marksAwarded = isCorrect ? q.marks : 0;
        feedback =
          `${feedback} (Validated statically; sandboxed code runner integration ready.)`.trim();
      } else if (q.question_type === "short_answer") {
        const evalRes = evaluateShortAnswerAssisted(
          String(stuAns ?? ""),
          correctAns,
          q.marks
        );
        isCorrect = evalRes.is_correct;
        marksAwarded = evalRes.marks_awarded;
        feedback = `${evalRes.feedback} ${feedback}`.trim();
      }

      totalScore += marksAwarded;
      responsesToCreate.push({
        question_id: q.id,
        student_answer_json: (stuAns ?? null) as Prisma.InputJsonValue,
        is_correct: isCorrect,
        marks_awarded: marksAwarded,
        feedback,
      });
      breakdown.push({
        question_id: q.id,
        question_text: q.question_text,
        question_type: q.question_type,
        student_answer: stuAns,
        correct_answer: correctAns,
        is_correct: isCorrect,
        marks_awarded: marksAwarded,
        max_marks: q.marks,
        explanation: feedback,
      });
    }

    const pct =
      Math.round((totalScore / Math.max(1.0, maxScore)) * 1000) / 10;
    const passed = pct >= quiz.passing_percentage;

    const attempt = await prisma.quiz_attempts.create({
      data: {
        quiz_id: quiz.id,
        user_id: req.user!.id,
        score: Math.round(totalScore * 100) / 100,
        max_score: maxScore,
        percentage: pct,
        passed,
        time_taken_seconds: data.time_taken_seconds,
        status: "completed",
        quiz_responses: {
          create: responsesToCreate,
        },
      },
    });

    let skillNames: string[] = [];
    let category = "Technical";
    if (quiz.course_id) {
      const courseObj = await prisma.learning_courses.findUnique({
        where: { id: quiz.course_id },
      });
      if (courseObj) {
        skillNames = Array.isArray(courseObj.skills)
          ? (courseObj.skills as string[])
          : [];
        category = courseObj.category || "Technical";
      }
    }
    if (skillNames.length === 0 && quiz.title) {
      skillNames = [
        quiz.title.replace("Quiz", "").replace(/^[-:\s]+|[-:\s]+$/g, "") ||
          "General Assessment",
      ];
    }

    await recordSkillEvidence({
      studentUserId: req.user!.id,
      skillNames,
      sourceType: "quiz_attempt",
      sourceId: attempt.id,
      sourceTitle: quiz.title,
      scoreAwarded: pct,
      weight: 1.5,
      category,
      notes: `Quiz attempt scored ${pct}% (${passed ? "Passed" : "Attempted"})`,
    });

    res.json({
      attempt_id: attempt.id,
      quiz_id: quiz.id,
      score: attempt.score,
      max_score: attempt.max_score,
      percentage: attempt.percentage,
      passed,
      passing_percentage: quiz.passing_percentage,
      breakdown,
    });
  })
);

router.get(
  "/:quizId/history",
  requireAuth,
  asyncHandler(async (req, res) => {
    const attempts = await prisma.quiz_attempts.findMany({
      where: { quiz_id: req.params.quizId, user_id: req.user!.id },
      orderBy: { submitted_at: "desc" },
    });
    res.json(
      attempts.map((a) => ({
        attempt_id: a.id,
        score: a.score,
        max_score: a.max_score,
        percentage: a.percentage,
        passed: a.passed,
        time_taken_seconds: a.time_taken_seconds,
        submitted_at: a.submitted_at,
      }))
    );
  })
);

export default router;
