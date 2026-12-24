import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { recordSkillEvidence } from "../services/skillService.js";
import {
  LOCAL_UPLOAD_DIR,
  uploadLearningFile,
} from "../services/storageService.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const ReviewCreateSchema = z.object({
  rating: z.number().int().min(1).max(5),
  clarity_rating: z.number().int().min(1).max(5).default(5),
  usefulness_rating: z.number().int().min(1).max(5).default(5),
  accuracy_rating: z.number().int().min(1).max(5).default(5),
  comment: z.string().max(1000).optional().nullable(),
});

const ReportCreateSchema = z.object({
  target_type: z.enum(["course", "video", "review", "creator"]),
  target_id: z.string(),
  reason: z.string().min(5).max(1000),
});

async function recalculateCourseAndCreatorRating(
  courseId: string,
  creatorId: string
) {
  const reviews = await prisma.course_reviews.findMany({
    where: { course_id: courseId, is_flagged: false },
  });
  if (reviews.length === 0) return { avg_rating: 0, review_count: 0 };

  const avgRating =
    Math.round(
      (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100
    ) / 100;

  await prisma.learning_courses.update({
    where: { id: courseId },
    data: { review_count: reviews.length, avg_rating: avgRating },
  });

  const creatorCourses = await prisma.learning_courses.findMany({
    where: { creator_id: creatorId },
    select: { id: true },
  });
  const courseIds = creatorCourses.map((c) => c.id);
  if (courseIds.length > 0) {
    const allReviews = await prisma.course_reviews.findMany({
      where: { course_id: { in: courseIds }, is_flagged: false },
    });
    if (allReviews.length > 0) {
      const qualityAvg =
        allReviews.reduce(
          (s, r) =>
            s +
            (r.rating +
              r.clarity_rating +
              r.usefulness_rating +
              r.accuracy_rating) /
              4.0,
          0
        ) / allReviews.length;
      await prisma.creator_profiles.update({
        where: { id: creatorId },
        data: { quality_score: Math.round(qualityAvg * 100) / 100 },
      });
    }
  }

  return { avg_rating: avgRating, review_count: reviews.length };
}

router.get(
  "/courses",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    const category = req.query.category as string | undefined;
    const difficulty = req.query.difficulty as string | undefined;
    const career = req.query.career as string | undefined;
    const skill = req.query.skill as string | undefined;
    const sort = (req.query.sort as string) || "recommended";

    const where: Record<string, unknown> = {
      is_published: true,
      moderation_status: "approved",
    };
    if (category && category.toLowerCase() !== "all") where.category = category;
    if (difficulty && difficulty.toLowerCase() !== "all") {
      where.difficulty = difficulty;
    }

    let courses = await prisma.learning_courses.findMany({
      where,
      include: {
        creator_profiles: true,
        course_chapters: { include: { course_lessons: true } },
      },
    });

    if (search) {
      const s = search.toLowerCase().trim();
      courses = courses.filter(
        (c) =>
          c.title.toLowerCase().includes(s) ||
          c.description.toLowerCase().includes(s) ||
          (Array.isArray(c.skills) &&
            (c.skills as string[]).some((sk) => sk.toLowerCase().includes(s))) ||
          (Array.isArray(c.related_careers) &&
            (c.related_careers as string[]).some((rc) =>
              rc.toLowerCase().includes(s)
            ))
      );
    }

    if (career) {
      const cr = career.toLowerCase().trim();
      courses = courses.filter(
        (c) =>
          Array.isArray(c.related_careers) &&
          (c.related_careers as string[]).some((rc) =>
            rc.toLowerCase().includes(cr)
          )
      );
    }

    if (skill) {
      const skL = skill.toLowerCase().trim();
      courses = courses.filter(
        (c) =>
          Array.isArray(c.skills) &&
          (c.skills as string[]).some((sk) => sk.toLowerCase().includes(skL))
      );
    }

    const userTargetCareers = new Set<string>();
    const enrolledIds = new Set<string>();
    if (req.user) {
      const [recs, enrs] = await Promise.all([
        prisma.career_recommendations.findMany({
          where: { user_id: req.user.id },
          orderBy: { match_percentage: "desc" },
          take: 3,
          include: { careers: true },
        }),
        prisma.course_enrollments.findMany({
          where: { user_id: req.user.id },
          select: { course_id: true },
        }),
      ]);
      for (const r of recs) {
        if (r.careers?.title) userTargetCareers.add(r.careers.title.toLowerCase());
      }
      for (const e of enrs) enrolledIds.add(e.course_id);
    }

    if (sort === "trending") {
      courses.sort(
        (a, b) =>
          b.enrollment_count - a.enrollment_count || b.avg_rating - a.avg_rating
      );
    } else if (sort === "recent") {
      courses.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
    } else if (sort === "rating") {
      courses.sort(
        (a, b) => b.avg_rating - a.avg_rating || b.review_count - a.review_count
      );
    } else {
      const scoreOf = (c: (typeof courses)[number]) => {
        const hit =
          Array.isArray(c.related_careers) &&
          (c.related_careers as string[]).some((rc) =>
            userTargetCareers.has(rc.toLowerCase())
          )
            ? 1
            : 0;
        return [hit, c.avg_rating, c.enrollment_count] as const;
      };
      courses.sort((a, b) => {
        const sa = scoreOf(a);
        const sb = scoreOf(b);
        return sb[0] - sa[0] || sb[1] - sa[1] || sb[2] - sa[2];
      });
    }

    res.json(
      courses.map((c) => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        thumbnail_url: c.thumbnail_url,
        description: c.description,
        category: c.category,
        difficulty: c.difficulty,
        skills: Array.isArray(c.skills) ? c.skills : [],
        related_careers: Array.isArray(c.related_careers)
          ? c.related_careers
          : [],
        estimated_hours: c.estimated_hours,
        avg_rating: c.avg_rating,
        review_count: c.review_count,
        enrollment_count: c.enrollment_count,
        total_chapters: c.course_chapters.length,
        total_lessons: c.course_chapters.reduce(
          (sum, ch) => sum + ch.course_lessons.length,
          0
        ),
        is_enrolled: enrolledIds.has(c.id),
        creator: c.creator_profiles
          ? {
              id: c.creator_profiles.id,
              display_name: c.creator_profiles.display_name,
              is_verified: c.creator_profiles.is_verified,
              quality_score: c.creator_profiles.quality_score,
            }
          : null,
      }))
    );
  })
);

router.get(
  "/courses/:courseId",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const course = await prisma.learning_courses.findUnique({
      where: { id: req.params.courseId },
      include: {
        creator_profiles: true,
        course_chapters: {
          orderBy: { order_index: "asc" },
          include: {
            course_lessons: {
              orderBy: { order_index: "asc" },
              include: { learning_materials: true },
            },
          },
        },
        learning_materials: true,
        quizzes: true,
        course_reviews: true,
      },
    });
    if (!course) throw new HttpError(404, "Learning course not found.");

    const isOwnerOrAdmin = Boolean(
      req.user &&
        (req.user.role === "admin" ||
          course.creator_profiles?.user_id === req.user.id)
    );
    if (!course.is_published && !isOwnerOrAdmin) {
      throw new HttpError(404, "Course is not published.");
    }

    let enrollment = null;
    const completedLessonIds = new Set<string>();
    if (req.user) {
      const [enr, progRows] = await Promise.all([
        prisma.course_enrollments.findFirst({
          where: { user_id: req.user.id, course_id: course.id },
        }),
        prisma.lesson_progress.findMany({
          where: {
            user_id: req.user.id,
            course_id: course.id,
            is_completed: true,
          },
          select: { lesson_id: true },
        }),
      ]);
      enrollment = enr;
      for (const p of progRows) completedLessonIds.add(p.lesson_id);
    }

    const quizzesByChapter = new Map<string, unknown[]>();
    const courseQuizzes: unknown[] = [];
    for (const q of course.quizzes) {
      if (!q.is_published && !isOwnerOrAdmin) continue;
      const summary = {
        id: q.id,
        title: q.title,
        quiz_category: q.quiz_category,
        chapter_id: q.chapter_id,
        is_timed: q.is_timed,
        time_limit_minutes: q.time_limit_minutes,
        passing_percentage: q.passing_percentage,
        max_attempts: q.max_attempts,
      };
      if (q.chapter_id) {
        const arr = quizzesByChapter.get(q.chapter_id) || [];
        arr.push(summary);
        quizzesByChapter.set(q.chapter_id, arr);
      } else {
        courseQuizzes.push(summary);
      }
    }

    res.json({
      id: course.id,
      title: course.title,
      thumbnail_url: course.thumbnail_url,
      description: course.description,
      category: course.category,
      difficulty: course.difficulty,
      skills: Array.isArray(course.skills) ? course.skills : [],
      related_careers: Array.isArray(course.related_careers)
        ? course.related_careers
        : [],
      estimated_hours: course.estimated_hours,
      learning_objectives: Array.isArray(course.learning_objectives)
        ? course.learning_objectives
        : [],
      prerequisites: Array.isArray(course.prerequisites)
        ? course.prerequisites
        : [],
      require_sequential_unlock: course.require_sequential_unlock,
      moderation_status: course.moderation_status,
      is_published: course.is_published,
      avg_rating: course.avg_rating,
      review_count: course.review_count,
      enrollment_count: course.enrollment_count,
      creator: course.creator_profiles
        ? {
            id: course.creator_profiles.id,
            display_name: course.creator_profiles.display_name,
            avatar_url: course.creator_profiles.avatar_url,
            bio: course.creator_profiles.bio,
            is_verified: course.creator_profiles.is_verified,
            quality_score: course.creator_profiles.quality_score,
          }
        : null,
      enrollment: {
        enrolled: enrollment !== null,
        last_lesson_id: enrollment?.last_lesson_id ?? null,
        progress_percentage: enrollment?.progress_percentage ?? 0.0,
        completed_at: enrollment?.completed_at ?? null,
      },
      chapters: course.course_chapters.map((ch) => ({
        id: ch.id,
        title: ch.title,
        description: ch.description,
        order_index: ch.order_index,
        require_quiz_pass: ch.require_quiz_pass,
        quizzes: quizzesByChapter.get(ch.id) || [],
        lessons: ch.course_lessons.map((l) => ({
          id: l.id,
          title: l.title,
          order_index: l.order_index,
          youtube_url: l.youtube_url,
          external_video_url: l.external_video_url,
          content_markdown: l.content_markdown,
          code_example: l.code_example,
          code_language: l.code_language,
          practice_exercise: l.practice_exercise,
          estimated_minutes: l.estimated_minutes,
          is_completed: completedLessonIds.has(l.id),
          materials: l.learning_materials.map((m) => ({
            id: m.id,
            title: m.title,
            material_type: m.material_type,
            file_url: m.file_url,
          })),
        })),
      })),
      course_quizzes: courseQuizzes,
      reviews: course.course_reviews
        .filter((r) => !r.is_flagged)
        .map((r) => ({
          id: r.id,
          rating: r.rating,
          clarity_rating: r.clarity_rating,
          usefulness_rating: r.usefulness_rating,
          accuracy_rating: r.accuracy_rating,
          comment: r.comment,
          created_at: r.created_at,
        })),
    });
  })
);

router.post(
  "/courses/:courseId/enroll",
  requireAuth,
  asyncHandler(async (req, res) => {
    const course = await prisma.learning_courses.findFirst({
      where: { id: req.params.courseId, is_published: true },
    });
    if (!course) throw new HttpError(404, "Published course not found.");

    const existing = await prisma.course_enrollments.findFirst({
      where: { user_id: req.user!.id, course_id: course.id },
    });
    if (existing) {
      res.json({
        enrolled: true,
        progress_percentage: existing.progress_percentage,
      });
      return;
    }

    await prisma.$transaction([
      prisma.course_enrollments.create({
        data: {
          user_id: req.user!.id,
          course_id: course.id,
          progress_percentage: 0.0,
        },
      }),
      prisma.learning_courses.update({
        where: { id: course.id },
        data: { enrollment_count: { increment: 1 } },
      }),
    ]);
    res.json({ enrolled: true, progress_percentage: 0.0 });
  })
);

router.post(
  "/lessons/:lessonId/access",
  requireAuth,
  asyncHandler(async (req, res) => {
    const lesson = await prisma.course_lessons.findUnique({
      where: { id: req.params.lessonId },
      include: { course_chapters: true },
    });
    if (!lesson) throw new HttpError(404, "Lesson not found.");
    const courseId = lesson.course_chapters.course_id;

    await prisma.course_enrollments.updateMany({
      where: { user_id: req.user!.id, course_id: courseId },
      data: { last_lesson_id: lesson.id },
    });

    const prog = await prisma.lesson_progress.findFirst({
      where: { user_id: req.user!.id, lesson_id: lesson.id },
    });
    if (!prog) {
      const created = await prisma.lesson_progress.create({
        data: {
          user_id: req.user!.id,
          lesson_id: lesson.id,
          course_id: courseId,
          is_completed: false,
          exercise_completed: false,
        },
      });
      res.json({
        lesson_id: lesson.id,
        is_completed: created.is_completed,
      });
      return;
    }

    await prisma.lesson_progress.update({
      where: { id: prog.id },
      data: { last_accessed_at: new Date() },
    });
    res.json({ lesson_id: lesson.id, is_completed: prog.is_completed });
  })
);

router.post(
  "/lessons/:lessonId/complete",
  requireAuth,
  asyncHandler(async (req, res) => {
    const lesson = await prisma.course_lessons.findUnique({
      where: { id: req.params.lessonId },
      include: { course_chapters: true },
    });
    if (!lesson) throw new HttpError(404, "Lesson not found.");
    const courseId = lesson.course_chapters.course_id;
    const now = new Date();

    let enr = await prisma.course_enrollments.findFirst({
      where: { user_id: req.user!.id, course_id: courseId },
    });
    if (!enr) {
      enr = await prisma.course_enrollments.create({
        data: {
          user_id: req.user!.id,
          course_id: courseId,
          progress_percentage: 0.0,
        },
      });
      await prisma.learning_courses.updateMany({
        where: { id: courseId },
        data: { enrollment_count: { increment: 1 } },
      });
    }

    const prog = await prisma.lesson_progress.findFirst({
      where: { user_id: req.user!.id, lesson_id: lesson.id },
    });
    if (!prog) {
      await prisma.lesson_progress.create({
        data: {
          user_id: req.user!.id,
          lesson_id: lesson.id,
          course_id: courseId,
          is_completed: true,
          exercise_completed: true,
          completed_at: now,
          last_accessed_at: now,
        },
      });
    } else {
      await prisma.lesson_progress.update({
        where: { id: prog.id },
        data: {
          is_completed: true,
          exercise_completed: true,
          completed_at: prog.completed_at || now,
          last_accessed_at: now,
        },
      });
    }

    const [allChapters, completedCount] = await Promise.all([
      prisma.course_chapters.findMany({
        where: { course_id: courseId },
        include: { _count: { select: { course_lessons: true } } },
      }),
      prisma.lesson_progress.count({
        where: {
          user_id: req.user!.id,
          course_id: courseId,
          is_completed: true,
        },
      }),
    ]);

    const totalLessons = allChapters.reduce(
      (sum, ch) => sum + ch._count.course_lessons,
      0
    );
    const pct =
      Math.round((completedCount / Math.max(1, totalLessons)) * 1000) / 10;

    await prisma.course_enrollments.update({
      where: { id: enr.id },
      data: {
        last_lesson_id: lesson.id,
        progress_percentage: pct,
        completed_at: pct >= 100.0 && !enr.completed_at ? now : enr.completed_at,
      },
    });

    if (pct >= 100.0 && !enr.completed_at) {
      const courseObj = await prisma.learning_courses.findUnique({
        where: { id: courseId },
      });
      if (
        courseObj &&
        Array.isArray(courseObj.skills) &&
        courseObj.skills.length > 0
      ) {
        await recordSkillEvidence({
          studentUserId: req.user!.id,
          skillNames: courseObj.skills as string[],
          sourceType: "course_completion",
          sourceId: courseObj.id,
          sourceTitle: courseObj.title,
          scoreAwarded: 45.0,
          weight: 1.0,
          category: courseObj.category || "Technical",
          notes: "100% course lessons completed",
        });
      }
    }

    res.json({
      lesson_id: lesson.id,
      is_completed: true,
      completed_lessons: completedCount,
      total_lessons: totalLessons,
      progress_percentage: pct,
    });
  })
);

router.post(
  "/courses/:courseId/reviews",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(ReviewCreateSchema, req.body);
    const course = await prisma.learning_courses.findFirst({
      where: { id: req.params.courseId, is_published: true },
      include: { creator_profiles: true },
    });
    if (!course) throw new HttpError(404, "Published course not found.");

    if (course.creator_profiles?.user_id === req.user!.id) {
      throw new HttpError(400, "Creators cannot review their own course.");
    }

    const existing = await prisma.course_reviews.findFirst({
      where: { course_id: course.id, user_id: req.user!.id },
    });
    if (existing) {
      throw new HttpError(
        400,
        "You have already submitted a review for this course."
      );
    }

    await prisma.course_reviews.create({
      data: {
        course_id: course.id,
        user_id: req.user!.id,
        rating: data.rating,
        clarity_rating: data.clarity_rating,
        usefulness_rating: data.usefulness_rating,
        accuracy_rating: data.accuracy_rating,
        comment: data.comment ?? null,
        is_flagged: false,
      },
    });

    const stats = await recalculateCourseAndCreatorRating(
      course.id,
      course.creator_id
    );
    res.json({ status: "success", ...stats });
  })
);

router.post(
  "/upload",
  requireAuth,
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const folder = (req.query.folder as string) || "materials";
    if (!["materials", "thumbnails", "pdfs"].includes(folder)) {
      throw new HttpError(400, "Invalid upload folder.");
    }
    if (!req.file) {
      throw new HttpError(400, "File is required.");
    }
    res.json(await uploadLearningFile(req.file, folder));
  })
);

router.get(
  "/files/:folder/:filename",
  asyncHandler(async (req, res) => {
    const { folder, filename } = req.params;
    if (
      !["materials", "thumbnails", "pdfs"].includes(folder) ||
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\") ||
      path.basename(filename) !== filename
    ) {
      throw new HttpError(400, "Invalid file path.");
    }
    const filePath = path.join(LOCAL_UPLOAD_DIR, folder, filename);
    if (!fs.existsSync(filePath)) {
      throw new HttpError(404, "File not found.");
    }
    res.sendFile(filePath);
  })
);

router.post(
  "/reports",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(ReportCreateSchema, req.body);
    const report = await prisma.content_reports.create({
      data: {
        reporter_user_id: req.user!.id,
        target_type: data.target_type,
        target_id: data.target_id,
        reason: data.reason,
        status: "open",
      },
    });
    res.json({ status: "submitted", report_id: report.id });
  })
);

router.get(
  "/my-dashboard",
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.user!.id;
    const [enrollments, attempts, followed, recentLessons, savedExternalCount] =
      await Promise.all([
        prisma.course_enrollments.findMany({
          where: { user_id: uid },
          include: { learning_courses: true },
        }),
        prisma.quiz_attempts.findMany({
          where: { user_id: uid },
          orderBy: { submitted_at: "desc" },
          take: 10,
          include: { quizzes: true },
        }),
        prisma.creator_followers.findMany({
          where: { follower_user_id: uid },
          include: { creator_profiles: true },
        }),
        prisma.lesson_progress.findMany({
          where: { user_id: uid },
          orderBy: { last_accessed_at: "desc" },
          take: 5,
        }),
        prisma.user_saved_courses.count({ where: { user_id: uid } }),
      ]);

    const enrolledList: Array<Record<string, unknown>> = [];
    const completedList: Array<Record<string, unknown>> = [];
    for (const enr of enrollments) {
      if (!enr.learning_courses) continue;
      const item = {
        course_id: enr.learning_courses.id,
        title: enr.learning_courses.title,
        difficulty: enr.learning_courses.difficulty,
        thumbnail_url: enr.learning_courses.thumbnail_url,
        progress_percentage: enr.progress_percentage,
        last_lesson_id: enr.last_lesson_id,
        completed_at: enr.completed_at,
      };
      enrolledList.push(item);
      if (enr.progress_percentage >= 100.0 || enr.completed_at) {
        completedList.push(item);
      }
    }

    const lIds = recentLessons.map((lp) => lp.lesson_id);
    const lessonMap = new Map<string, string>();
    if (lIds.length > 0) {
      const lessons = await prisma.course_lessons.findMany({
        where: { id: { in: lIds } },
        select: { id: true, title: true },
      });
      for (const l of lessons) lessonMap.set(l.id, l.title);
    }

    const overallProgress =
      enrolledList.length > 0
        ? Math.round(
            (enrolledList.reduce(
              (s, e) => s + Number(e.progress_percentage),
              0
            ) /
              enrolledList.length) *
              10
          ) / 10
        : 0.0;

    const activeDays = new Set(
      recentLessons
        .filter((lp) => lp.last_accessed_at)
        .map((lp) => lp.last_accessed_at.toISOString().slice(0, 10))
    );

    res.json({
      enrolled_courses: enrolledList,
      completed_courses: completedList,
      overall_progress_percentage: overallProgress,
      learning_streak_days: activeDays.size,
      saved_external_courses_count: savedExternalCount,
      recent_quiz_attempts: attempts.map((a) => ({
        id: a.id,
        quiz_id: a.quiz_id,
        quiz_title: a.quizzes?.title || "Quiz",
        score: a.score,
        max_score: a.max_score,
        percentage: a.percentage,
        passed: a.passed,
        submitted_at: a.submitted_at,
      })),
      recently_accessed_lessons: recentLessons.map((lp) => ({
        lesson_id: lp.lesson_id,
        lesson_title: lessonMap.get(lp.lesson_id) || "Lesson",
        course_id: lp.course_id,
        is_completed: lp.is_completed,
        last_accessed_at: lp.last_accessed_at,
      })),
      followed_creators: followed
        .filter((f) => f.creator_profiles)
        .map((f) => ({
          id: f.creator_profiles.id,
          display_name: f.creator_profiles.display_name,
          is_verified: f.creator_profiles.is_verified,
          quality_score: f.creator_profiles.quality_score,
        })),
    });
  })
);

export default router;
