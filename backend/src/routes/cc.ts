import { Router } from "express";
import { z } from "zod";
import { requireApprovedContentCreator } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";

const router = Router();

const CreatorProfileUpdateSchema = z.object({
  display_name: z.string().min(2).max(150).optional(),
  bio: z.string().optional().nullable(),
  expertise: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  qualifications: z.string().optional().nullable(),
  avatar_url: z.string().optional().nullable(),
});

router.use(requireApprovedContentCreator);

router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const [courses, videos] = await Promise.all([
      prisma.learning_courses.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
      }),
      prisma.creator_videos.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
      }),
    ]);
    const courseIds = courses.map((c) => c.id);
    const [enrollments, reviews, quizzes] =
      courseIds.length > 0
        ? await Promise.all([
            prisma.course_enrollments.findMany({
              where: { course_id: { in: courseIds } },
            }),
            prisma.course_reviews.findMany({
              where: { course_id: { in: courseIds } },
            }),
            prisma.quizzes.findMany({
              where: { course_id: { in: courseIds } },
            }),
          ])
        : [[], [], []];

    const avgRating =
      reviews.length > 0
        ? Math.round(
            (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100
          ) / 100
        : 0.0;

    res.json({
      creator: {
        id: cp.id,
        display_name: cp.display_name,
        avatar_url: cp.avatar_url,
        bio: cp.bio,
        expertise: Array.isArray(cp.expertise) ? cp.expertise : [],
        skills: Array.isArray(cp.skills) ? cp.skills : [],
        qualifications: cp.qualifications,
        is_verified: cp.is_verified,
        verification_status: cp.verification_status,
        followers_count: cp.followers_count,
        quality_score: cp.quality_score,
      },
      metrics: {
        total_courses: courses.length,
        published_courses: courses.filter((c) => c.is_published).length,
        total_videos: videos.length,
        total_enrollments: enrollments.length,
        followers_count: cp.followers_count,
        average_rating: avgRating,
        total_reviews: reviews.length,
        total_quizzes: quizzes.length,
      },
    });
  })
);

router.get(
  "/content",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const [courses, videos] = await Promise.all([
      prisma.learning_courses.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
        include: {
          course_chapters: {
            orderBy: { order_index: "asc" },
            include: { _count: { select: { course_lessons: true } } },
          },
          quizzes: {
            include: { _count: { select: { quiz_questions: true } } },
          },
        },
      }),
      prisma.creator_videos.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
      }),
    ]);

    res.json({
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        difficulty: c.difficulty,
        category: c.category,
        thumbnail_url: c.thumbnail_url,
        is_published: c.is_published,
        moderation_status: c.moderation_status,
        chapters: c.course_chapters.map((ch) => ({
          id: ch.id,
          title: ch.title,
          lesson_count: ch._count.course_lessons,
        })),
        quizzes: c.quizzes.map((q) => ({
          id: q.id,
          title: q.title,
          question_count: q._count.quiz_questions,
        })),
        created_at: c.created_at,
      })),
      videos: videos.map((v) => ({
        id: v.id,
        title: v.title,
        description: v.description,
        youtube_url: v.youtube_url,
        thumbnail_url: v.thumbnail_url,
        category: v.category,
        difficulty: v.difficulty,
        moderation_status: v.moderation_status,
        created_at: v.created_at,
      })),
    });
  })
);

router.get(
  "/followers",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const rows = await prisma.creator_followers.findMany({
      where: { creator_id: cp.id },
      orderBy: { created_at: "desc" },
      include: { users: { include: { user_profiles: true } } },
    });
    res.json({
      total: rows.length,
      followers: rows.map((r) => ({
        id: r.id,
        name: r.users?.user_profiles?.full_name || "Learner",
        followed_at: r.created_at,
      })),
    });
  })
);

router.get(
  "/reviews",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const courses = await prisma.learning_courses.findMany({
      where: { creator_id: cp.id },
      select: { id: true, title: true },
    });
    const cMap = new Map(courses.map((c) => [c.id, c.title]));
    if (cMap.size === 0) {
      res.json({ average_rating: 0.0, total: 0, reviews: [] });
      return;
    }

    const reviews = await prisma.course_reviews.findMany({
      where: { course_id: { in: [...cMap.keys()] } },
      orderBy: { created_at: "desc" },
    });
    const avg =
      reviews.length > 0
        ? Math.round(
            (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100
          ) / 100
        : 0.0;

    res.json({
      average_rating: avg,
      total: reviews.length,
      reviews: reviews.map((r) => ({
        id: r.id,
        course_id: r.course_id,
        course_title: cMap.get(r.course_id) || "",
        rating: r.rating,
        clarity_rating: r.clarity_rating,
        usefulness_rating: r.usefulness_rating,
        comment: r.comment,
        created_at: r.created_at,
      })),
    });
  })
);

router.get(
  "/analytics",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const courses = await prisma.learning_courses.findMany({
      where: { creator_id: cp.id },
    });
    let totalEnr = 0;
    let totalComp = 0;
    const perCourse: Array<Record<string, unknown>> = [];

    for (const c of courses) {
      const [enrs, revs, quizzes] = await Promise.all([
        prisma.course_enrollments.findMany({ where: { course_id: c.id } }),
        prisma.course_reviews.findMany({ where: { course_id: c.id } }),
        prisma.quizzes.findMany({
          where: { course_id: c.id },
          select: { id: true },
        }),
      ]);
      const comp = enrs.filter((e) => e.progress_percentage >= 100.0).length;
      const avgR =
        revs.length > 0
          ? Math.round(
              (revs.reduce((s, r) => s + r.rating, 0) / revs.length) * 10
            ) / 10
          : 0.0;
      const qIds = quizzes.map((q) => q.id);
      const attempts =
        qIds.length > 0
          ? await prisma.quiz_attempts.count({
              where: { quiz_id: { in: qIds } },
            })
          : 0;
      totalEnr += enrs.length;
      totalComp += comp;
      perCourse.push({
        course_id: c.id,
        title: c.title,
        enrollments: enrs.length,
        completions: comp,
        average_rating: avgR,
        quiz_attempts: attempts,
      });
    }

    res.json({
      total_enrollments: totalEnr,
      total_completions: totalComp,
      completion_rate:
        totalEnr > 0 ? Math.round((totalComp / totalEnr) * 1000) / 10 : 0.0,
      followers_count: cp.followers_count,
      courses: perCourse,
    });
  })
);

router.put(
  "/profile",
  asyncHandler(async (req, res) => {
    const cp = req.creatorProfile!;
    const data = parseBody(CreatorProfileUpdateSchema, req.body);
    const updated = await prisma.creator_profiles.update({
      where: { id: cp.id },
      data,
    });
    res.json(updated);
  })
);

router.get(
  "/notifications",
  asyncHandler(async (req, res) => {
    const rows = await prisma.notifications.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: "desc" },
      take: 30,
    });
    res.json(rows);
  })
);

export default router;
