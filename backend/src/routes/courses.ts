import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { buildCourseOut, type SavedCourseStatusInfo } from "../serializers/index.js";

const router = Router();

const SaveCourseSchema = z.object({
  course_id: z.string(),
});

const CourseStatusSchema = z.object({
  course_id: z.string(),
  status: z.enum(["saved", "started", "completed"]),
});

async function getSavedCourseStatusMap(
  userId: string
): Promise<Map<string, SavedCourseStatusInfo>> {
  const rows = await prisma.user_saved_courses.findMany({
    where: { user_id: userId },
    select: {
      course_id: true,
      status: true,
      started_at: true,
      completed_at: true,
    },
  });
  const map = new Map<string, SavedCourseStatusInfo>();
  for (const r of rows) {
    map.set(r.course_id, {
      status: r.status || "saved",
      started_at: r.started_at ?? null,
      completed_at: r.completed_at ?? null,
    });
  }
  return map;
}

router.get(
  "/providers",
  asyncHandler(async (_req, res) => {
    const cached = fastCache.get("courses:providers");
    if (cached) {
      res.json(cached);
      return;
    }
    const providers = await prisma.course_providers.findMany();
    fastCache.set("courses:providers", providers, 300);
    res.json(providers);
  })
);

router.get(
  "/list",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    const providerId = req.query.provider_id as string | undefined;
    const difficulty = req.query.difficulty as string | undefined;
    const isFreeRaw = req.query.is_free as string | undefined;
    const certRaw = req.query.certificate_available as string | undefined;
    const courseType = req.query.course_type as string | undefined;
    const career = req.query.career as string | undefined;
    const skill = req.query.skill as string | undefined;

    const where: Record<string, unknown> = {};
    if (providerId) where.provider_id = providerId;
    if (difficulty) where.difficulty = difficulty;
    if (isFreeRaw !== undefined) where.is_free = isFreeRaw === "true";
    if (certRaw !== undefined) where.certificate_available = certRaw === "true";
    if (courseType) where.course_type = courseType;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    let courses = await prisma.courses.findMany({
      where,
      include: { course_providers: true },
    });

    if (career) {
      const cLow = career.toLowerCase();
      courses = courses.filter(
        (c) =>
          Array.isArray(c.related_careers) &&
          (c.related_careers as string[]).some((rc) =>
            rc.toLowerCase().includes(cLow)
          )
      );
    }
    if (skill) {
      const sLow = skill.toLowerCase();
      courses = courses.filter(
        (c) =>
          Array.isArray(c.skills) &&
          (c.skills as string[]).some((sk) => sk.toLowerCase().includes(sLow))
      );
    }

    let savedStatusMap = new Map<string, SavedCourseStatusInfo>();
    if (req.user) {
      savedStatusMap = await getSavedCourseStatusMap(req.user.id);
    }

    res.json(courses.map((c) => buildCourseOut(c, savedStatusMap)));
  })
);

router.post(
  "/save",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(SaveCourseSchema, req.body);
    const existing = await prisma.user_saved_courses.findFirst({
      where: { user_id: req.user!.id, course_id: data.course_id },
    });

    if (existing) {
      await prisma.user_saved_courses.delete({ where: { id: existing.id } });
      res.json({ saved: false, status: null, message: "Course removed from saved courses" });
      return;
    }

    await prisma.user_saved_courses.create({
      data: {
        user_id: req.user!.id,
        course_id: data.course_id,
        status: "saved",
      },
    });
    res.json({ saved: true, status: "saved", message: "Course saved successfully" });
  })
);

router.post(
  "/status",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(CourseStatusSchema, req.body);
    const existing = await prisma.user_saved_courses.findFirst({
      where: { user_id: req.user!.id, course_id: data.course_id },
    });

    const now = new Date();
    const startedAt =
      data.status === "started" || data.status === "completed"
        ? existing?.started_at ?? now
        : null;
    const completedAt = data.status === "completed" ? now : null;

    if (existing) {
      await prisma.user_saved_courses.update({
        where: { id: existing.id },
        data: {
          status: data.status,
          started_at: startedAt,
          completed_at: completedAt,
        },
      });
    } else {
      await prisma.user_saved_courses.create({
        data: {
          user_id: req.user!.id,
          course_id: data.course_id,
          status: data.status,
          started_at: startedAt,
          completed_at: completedAt,
        },
      });
    }

    res.json({
      saved: true,
      course_id: data.course_id,
      status: data.status,
      started_at: startedAt,
      completed_at: completedAt,
    });
  })
);

router.get(
  "/saved",
  requireAuth,
  asyncHandler(async (req, res) => {
    const savedRows = await prisma.user_saved_courses.findMany({
      where: { user_id: req.user!.id },
      include: { courses: { include: { course_providers: true } } },
    });
    const statusMap = new Map<string, SavedCourseStatusInfo>();
    for (const r of savedRows) {
      statusMap.set(r.course_id, {
        status: r.status || "saved",
        started_at: r.started_at ?? null,
        completed_at: r.completed_at ?? null,
      });
    }
    res.json(savedRows.map((r) => buildCourseOut(r.courses, statusMap)));
  })
);

router.get(
  "/recommendations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [topRec, latestAssessment] = await Promise.all([
      prisma.career_recommendations.findFirst({
        where: { user_id: req.user!.id },
        orderBy: { match_percentage: "desc" },
        include: { careers: true },
      }),
      prisma.career_assessments.findFirst({
        where: { user_id: req.user!.id },
        orderBy: { completed_at: "desc" },
      }),
    ]);
    const targetTitle = (topRec?.careers?.title || "Cloud Engineer").toLowerCase();
    const preferredLevel = (
      (req.query.level as string) ||
      latestAssessment?.skill_level ||
      ""
    ).toLowerCase();

    const courses = await prisma.courses.findMany({
      include: { course_providers: true },
    });
    let matched = courses.filter(
      (c) =>
        Array.isArray(c.related_careers) &&
        (c.related_careers as string[]).some((rc) =>
          rc.toLowerCase().includes(targetTitle)
        )
    );
    if (preferredLevel) {
      const levelMatched = matched.filter(
        (c) => (c.difficulty || "").toLowerCase() === preferredLevel
      );
      if (levelMatched.length > 0) {
        const rest = matched.filter(
          (c) => (c.difficulty || "").toLowerCase() !== preferredLevel
        );
        matched = [...levelMatched, ...rest];
      }
    }
    if (matched.length === 0) matched = courses.slice(0, 6);

    const statusMap = await getSavedCourseStatusMap(req.user!.id);

    res.json(matched.slice(0, 8).map((c) => buildCourseOut(c, statusMap)));
  })
);

export default router;
