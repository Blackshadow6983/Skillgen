import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";

const router = Router();

const CreatorApplySchema = z.object({
  display_name: z.string().min(2).max(150),
  bio: z.string().optional().nullable(),
  expertise: z.array(z.string()).default([]),
  skills: z.array(z.string()).default([]),
  qualifications: z.string().max(300).optional().nullable(),
  social_links: z.record(z.string()).default({}),
});

const CreatorCourseCreateSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10),
  thumbnail_url: z.string().optional().nullable(),
  category: z.string().default("Engineering & Technology"),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  skills: z.array(z.string()).default([]),
  related_careers: z.array(z.string()).default([]),
  estimated_hours: z.number().gt(0).default(4),
  learning_objectives: z.array(z.string()).default([]),
  prerequisites: z.array(z.string()).default([]),
  require_sequential_unlock: z.boolean().default(false),
});

const ChapterCreateSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().optional().nullable(),
  require_quiz_pass: z.boolean().default(false),
});

const LessonCreateSchema = z.object({
  title: z.string().min(2).max(200),
  youtube_url: z.string().optional().nullable(),
  external_video_url: z.string().optional().nullable(),
  content_markdown: z.string().optional().nullable(),
  code_example: z.string().optional().nullable(),
  code_language: z.string().optional().default("python"),
  practice_exercise: z.string().optional().nullable(),
  estimated_minutes: z.number().int().min(1).max(240).default(15),
});

const MaterialAttachSchema = z.object({
  lesson_id: z.string().optional().nullable(),
  title: z.string().min(2).max(200),
  material_type: z
    .enum(["pdf", "diagram", "image", "resource", "notes"])
    .default("pdf"),
  file_url: z.string().min(1),
  file_size_bytes: z.number().int().default(0),
});

const VideoCreateSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(5),
  thumbnail_url: z.string().optional().nullable(),
  youtube_url: z.string().min(8),
  category: z.string().default("Engineering & Technology"),
  related_skills: z.array(z.string()).default([]),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  materials: z.array(z.record(z.unknown())).default([]),
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[-\s]+/g, "-");
}

async function requireCreatorProfile(userId: string) {
  const cp = await prisma.creator_profiles.findUnique({
    where: { user_id: userId },
  });
  if (!cp) {
    throw new HttpError(
      403,
      "Create a Content Creator profile first to access the Creator Studio."
    );
  }
  return cp;
}

async function notifyFollowers(
  creatorId: string,
  title: string,
  message: string,
  linkView = "learning"
) {
  const followers = await prisma.creator_followers.findMany({
    where: { creator_id: creatorId },
    select: { follower_user_id: true },
  });
  if (followers.length > 0) {
    await prisma.notifications.createMany({
      data: followers.map((f) => ({
        user_id: f.follower_user_id,
        title,
        message,
        link_view: linkView,
        is_read: false,
      })),
    });
  }
}

router.get(
  "/list",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    let creators = await prisma.creator_profiles.findMany({
      include: { learning_courses: true, creator_videos: true },
    });

    if (search) {
      const s = search.toLowerCase().trim();
      creators = creators.filter(
        (c) =>
          c.display_name.toLowerCase().includes(s) ||
          (c.bio && c.bio.toLowerCase().includes(s)) ||
          (Array.isArray(c.expertise) &&
            (c.expertise as string[]).some((ex) => ex.toLowerCase().includes(s)))
      );
    }

    const followingIds = new Set<string>();
    if (req.user) {
      const rows = await prisma.creator_followers.findMany({
        where: { follower_user_id: req.user.id },
        select: { creator_id: true },
      });
      for (const r of rows) followingIds.add(r.creator_id);
    }

    creators.sort((a, b) => {
      const qa = Math.round(a.quality_score * 10);
      const qb = Math.round(b.quality_score * 10);
      if (qb !== qa) return qb - qa;
      const va = a.is_verified ? 1 : 0;
      const vb = b.is_verified ? 1 : 0;
      if (vb !== va) return vb - va;
      const pa = a.learning_courses.filter((cr) => cr.is_published).length;
      const pb = b.learning_courses.filter((cr) => cr.is_published).length;
      return pb - pa;
    });

    res.json(
      creators.map((c) => ({
        id: c.id,
        display_name: c.display_name,
        avatar_url: c.avatar_url,
        bio: c.bio,
        expertise: Array.isArray(c.expertise) ? c.expertise : [],
        skills: Array.isArray(c.skills) ? c.skills : [],
        qualifications: c.qualifications,
        is_verified: c.is_verified,
        verification_status: c.verification_status,
        quality_score: c.quality_score,
        followers_count: c.followers_count,
        published_courses_count: c.learning_courses.filter(
          (cr) => cr.is_published
        ).length,
        videos_count: c.creator_videos.length,
        is_following: followingIds.has(c.id),
      }))
    );
  })
);

router.get(
  "/me/studio",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const [courses, videos] = await Promise.all([
      prisma.learning_courses.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
        include: {
          course_chapters: { include: { _count: { select: { course_lessons: true } } } },
          quizzes: true,
        },
      }),
      prisma.creator_videos.findMany({
        where: { creator_id: cp.id },
        orderBy: { created_at: "desc" },
      }),
    ]);

    res.json({
      creator: {
        id: cp.id,
        display_name: cp.display_name,
        is_verified: cp.is_verified,
        verification_status: cp.verification_status,
        quality_score: cp.quality_score,
        followers_count: cp.followers_count,
      },
      courses: courses.map((c) => ({
        id: c.id,
        title: c.title,
        difficulty: c.difficulty,
        category: c.category,
        moderation_status: c.moderation_status,
        is_published: c.is_published,
        avg_rating: c.avg_rating,
        enrollment_count: c.enrollment_count,
        chapters: c.course_chapters.map((ch) => ({
          id: ch.id,
          title: ch.title,
          lessons_count: ch._count.course_lessons,
        })),
        quizzes: c.quizzes.map((q) => ({
          id: q.id,
          title: q.title,
          quiz_category: q.quiz_category,
        })),
      })),
      videos: videos.map((v) => ({
        id: v.id,
        title: v.title,
        youtube_url: v.youtube_url,
        category: v.category,
        difficulty: v.difficulty,
        moderation_status: v.moderation_status,
      })),
    });
  })
);

router.get(
  "/me/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await prisma.notifications.findMany({
      where: { user_id: req.user!.id },
      orderBy: { created_at: "desc" },
      take: 25,
    });
    res.json(
      rows.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        link_view: n.link_view,
        is_read: n.is_read,
        created_at: n.created_at,
      }))
    );
  })
);

router.put(
  "/me/notifications/:notifId/read",
  requireAuth,
  asyncHandler(async (req, res) => {
    const n = await prisma.notifications.findFirst({
      where: { id: req.params.notifId, user_id: req.user!.id },
    });
    if (!n) throw new HttpError(404, "Notification not found.");
    await prisma.notifications.update({
      where: { id: n.id },
      data: { is_read: true },
    });
    res.json({ id: n.id, is_read: true });
  })
);

router.get(
  "/:creatorId",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const c = await prisma.creator_profiles.findUnique({
      where: { id: req.params.creatorId },
      include: { learning_courses: true, creator_videos: true },
    });
    if (!c) throw new HttpError(404, "Creator not found.");

    let isFollowing = false;
    if (req.user) {
      isFollowing =
        (await prisma.creator_followers.findFirst({
          where: { creator_id: c.id, follower_user_id: req.user.id },
        })) !== null;
    }

    const publishedIds = c.learning_courses
      .filter((cr) => cr.is_published)
      .map((cr) => cr.id);
    const [materials, reviews] =
      publishedIds.length > 0
        ? await Promise.all([
            prisma.learning_materials.findMany({
              where: { course_id: { in: publishedIds } },
              orderBy: { created_at: "desc" },
            }),
            prisma.course_reviews.findMany({
              where: { course_id: { in: publishedIds } },
              orderBy: { created_at: "desc" },
              take: 20,
            }),
          ])
        : [[], []];

    res.json({
      id: c.id,
      display_name: c.display_name,
      avatar_url: c.avatar_url,
      bio: c.bio,
      expertise: Array.isArray(c.expertise) ? c.expertise : [],
      skills: Array.isArray(c.skills) ? c.skills : [],
      qualifications: c.qualifications,
      social_links:
        c.social_links && typeof c.social_links === "object"
          ? c.social_links
          : {},
      is_verified: c.is_verified,
      verification_status: c.verification_status,
      quality_score: c.quality_score,
      followers_count: c.followers_count,
      is_following: isFollowing,
      courses: c.learning_courses
        .filter((cr) => cr.is_published)
        .map((cr) => ({
          id: cr.id,
          title: cr.title,
          description: cr.description,
          category: cr.category,
          difficulty: cr.difficulty,
          avg_rating: cr.avg_rating,
          enrollment_count: cr.enrollment_count,
        })),
      videos: c.creator_videos
        .filter((v) => v.moderation_status === "approved")
        .map((v) => ({
          id: v.id,
          title: v.title,
          description: v.description,
          youtube_url: v.youtube_url,
          thumbnail_url: v.thumbnail_url,
          difficulty: v.difficulty,
          category: v.category,
          materials: Array.isArray(v.materials) ? v.materials : [],
        })),
      materials: materials.map((m) => ({
        id: m.id,
        course_id: m.course_id,
        title: m.title,
        material_type: m.material_type,
        file_url: m.file_url,
      })),
      reviews: reviews.map((r) => ({
        id: r.id,
        course_id: r.course_id,
        rating: r.rating,
        comment: r.comment,
        created_at: r.created_at,
      })),
    });
  })
);

router.post(
  "/apply",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(CreatorApplySchema, req.body);
    const existing = await prisma.creator_profiles.findUnique({
      where: { user_id: req.user!.id },
    });
    if (existing) {
      const updated = await prisma.creator_profiles.update({
        where: { id: existing.id },
        data: {
          display_name: data.display_name,
          bio: data.bio ?? null,
          expertise: data.expertise,
          skills: data.skills,
          qualifications: data.qualifications ?? null,
          social_links: data.social_links,
        },
      });
      res.status(201).json({
        id: updated.id,
        verification_status: updated.verification_status,
        display_name: updated.display_name,
      });
      return;
    }

    const prof = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });
    const cp = await prisma.creator_profiles.create({
      data: {
        user_id: req.user!.id,
        display_name: data.display_name,
        avatar_url: prof?.avatar_url ?? null,
        bio: data.bio ?? null,
        expertise: data.expertise,
        skills: data.skills,
        qualifications: data.qualifications ?? null,
        social_links: data.social_links,
        is_verified: false,
        verification_status: "pending",
        quality_score: 0.0,
        followers_count: 0,
      },
    });
    res.status(201).json({
      id: cp.id,
      verification_status: cp.verification_status,
      display_name: cp.display_name,
    });
  })
);

router.post(
  "/me/courses",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const data = parseBody(CreatorCourseCreateSchema, req.body);
    const course = await prisma.learning_courses.create({
      data: {
        creator_id: cp.id,
        title: data.title,
        slug: slugify(data.title),
        thumbnail_url: data.thumbnail_url ?? null,
        description: data.description,
        category: data.category,
        difficulty: data.difficulty,
        skills: data.skills,
        related_careers: data.related_careers,
        estimated_hours: data.estimated_hours,
        learning_objectives: data.learning_objectives,
        prerequisites: data.prerequisites,
        require_sequential_unlock: data.require_sequential_unlock,
        moderation_status: "draft",
        is_published: false,
        avg_rating: 0.0,
        review_count: 0,
        enrollment_count: 0,
      },
    });
    res.status(201).json({
      id: course.id,
      title: course.title,
      moderation_status: course.moderation_status,
    });
  })
);

router.post(
  "/me/courses/:courseId/submit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const course = await prisma.learning_courses.findUnique({
      where: { id: req.params.courseId },
    });
    if (!course) throw new HttpError(404, "Course not found.");
    if (course.creator_id !== cp.id && req.user!.role !== "admin") {
      throw new HttpError(403, "You cannot modify another creator's course.");
    }
    if (!cp.is_verified && req.user!.role !== "admin") {
      throw new HttpError(
        403,
        "Only approved Content Creators can publish courses."
      );
    }

    const updated = await prisma.learning_courses.update({
      where: { id: course.id },
      data: { moderation_status: "approved", is_published: true },
    });
    await notifyFollowers(
      cp.id,
      `New Course from ${cp.display_name}`,
      `${cp.display_name} published '${course.title}'.`,
      "courses"
    );
    res.json({
      id: updated.id,
      moderation_status: updated.moderation_status,
      is_published: updated.is_published,
    });
  })
);

router.post(
  "/me/courses/:courseId/chapters",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const data = parseBody(ChapterCreateSchema, req.body);
    const course = await prisma.learning_courses.findUnique({
      where: { id: req.params.courseId },
      include: { _count: { select: { course_chapters: true } } },
    });
    if (!course) throw new HttpError(404, "Course not found.");
    if (course.creator_id !== cp.id && req.user!.role !== "admin") {
      throw new HttpError(403, "You cannot modify another creator's course.");
    }

    const ch = await prisma.course_chapters.create({
      data: {
        course_id: course.id,
        title: data.title,
        description: data.description ?? null,
        order_index: course._count.course_chapters,
        require_quiz_pass: data.require_quiz_pass,
      },
    });
    res.status(201).json({ id: ch.id, title: ch.title });
  })
);

router.post(
  "/me/chapters/:chapterId/lessons",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const data = parseBody(LessonCreateSchema, req.body);
    const ch = await prisma.course_chapters.findUnique({
      where: { id: req.params.chapterId },
      include: {
        learning_courses: true,
        _count: { select: { course_lessons: true } },
      },
    });
    if (!ch) throw new HttpError(404, "Chapter not found.");
    if (ch.learning_courses.creator_id !== cp.id && req.user!.role !== "admin") {
      throw new HttpError(403, "You cannot modify another creator's chapter.");
    }

    const lesson = await prisma.course_lessons.create({
      data: {
        chapter_id: ch.id,
        title: data.title,
        order_index: ch._count.course_lessons,
        youtube_url: data.youtube_url ?? null,
        external_video_url: data.external_video_url ?? null,
        content_markdown: data.content_markdown ?? null,
        code_example: data.code_example ?? null,
        code_language: data.code_language ?? "python",
        practice_exercise: data.practice_exercise ?? null,
        estimated_minutes: data.estimated_minutes,
      },
    });
    res.status(201).json({ id: lesson.id, title: lesson.title });
  })
);

router.post(
  "/me/courses/:courseId/materials",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const data = parseBody(MaterialAttachSchema, req.body);
    const course = await prisma.learning_courses.findUnique({
      where: { id: req.params.courseId },
    });
    if (!course) throw new HttpError(404, "Course not found.");
    if (course.creator_id !== cp.id && req.user!.role !== "admin") {
      throw new HttpError(403, "You cannot modify another creator's course.");
    }

    const mat = await prisma.learning_materials.create({
      data: {
        course_id: course.id,
        lesson_id: data.lesson_id ?? null,
        title: data.title,
        material_type: data.material_type,
        file_url: data.file_url,
        file_size_bytes: data.file_size_bytes,
      },
    });
    res
      .status(201)
      .json({ id: mat.id, title: mat.title, file_url: mat.file_url });
  })
);

router.post(
  "/me/videos",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await requireCreatorProfile(req.user!.id);
    const data = parseBody(VideoCreateSchema, req.body);
    if (!cp.is_verified && req.user!.role !== "admin") {
      throw new HttpError(
        403,
        "Only approved Content Creators can publish videos."
      );
    }

    const video = await prisma.creator_videos.create({
      data: {
        creator_id: cp.id,
        title: data.title,
        description: data.description,
        thumbnail_url: data.thumbnail_url ?? null,
        youtube_url: data.youtube_url,
        category: data.category,
        related_skills: data.related_skills,
        difficulty: data.difficulty,
        materials: data.materials as Prisma.InputJsonValue,
        moderation_status: "approved",
        view_count: 0,
      },
    });

    await notifyFollowers(
      cp.id,
      `New Video by ${cp.display_name}`,
      `${cp.display_name} uploaded '${video.title}'.`,
      "courses"
    );

    res.status(201).json({
      id: video.id,
      title: video.title,
      moderation_status: video.moderation_status,
    });
  })
);

router.post(
  "/:creatorId/follow",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cp = await prisma.creator_profiles.findUnique({
      where: { id: req.params.creatorId },
    });
    if (!cp) throw new HttpError(404, "Creator not found.");
    if (cp.user_id === req.user!.id) {
      throw new HttpError(400, "You cannot follow your own creator profile.");
    }

    const existing = await prisma.creator_followers.findFirst({
      where: { creator_id: cp.id, follower_user_id: req.user!.id },
    });
    if (existing) {
      const nextCount = Math.max(0, cp.followers_count - 1);
      await prisma.$transaction([
        prisma.creator_followers.delete({ where: { id: existing.id } }),
        prisma.creator_profiles.update({
          where: { id: cp.id },
          data: { followers_count: nextCount },
        }),
      ]);
      res.json({ following: false, followers_count: nextCount });
      return;
    }

    const nextCount = cp.followers_count + 1;
    await prisma.$transaction([
      prisma.creator_followers.create({
        data: { creator_id: cp.id, follower_user_id: req.user!.id },
      }),
      prisma.creator_profiles.update({
        where: { id: cp.id },
        data: { followers_count: nextCount },
      }),
    ]);
    res.json({ following: true, followers_count: nextCount });
  })
);

export default router;
