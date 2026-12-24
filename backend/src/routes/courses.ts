import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { buildCourseOut } from "../serializers/index.js";

const router = Router();

const SaveCourseSchema = z.object({
  course_id: z.string(),
});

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

    const savedIds = new Set<string>();
    if (req.user) {
      const savedRows = await prisma.user_saved_courses.findMany({
        where: { user_id: req.user.id },
        select: { course_id: true },
      });
      for (const r of savedRows) savedIds.add(r.course_id);
    }

    res.json(courses.map((c) => buildCourseOut(c, savedIds)));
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
      res.json({ saved: false, message: "Course removed from saved courses" });
      return;
    }

    await prisma.user_saved_courses.create({
      data: { user_id: req.user!.id, course_id: data.course_id },
    });
    res.json({ saved: true, message: "Course saved successfully" });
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
    const savedIds = new Set(savedRows.map((r) => r.course_id));
    res.json(savedRows.map((r) => buildCourseOut(r.courses, savedIds)));
  })
);

router.get(
  "/recommendations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const topRec = await prisma.career_recommendations.findFirst({
      where: { user_id: req.user!.id },
      orderBy: { match_percentage: "desc" },
      include: { careers: true },
    });
    const targetTitle = (topRec?.careers?.title || "Cloud Engineer").toLowerCase();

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
    if (matched.length === 0) matched = courses.slice(0, 6);

    const savedRows = await prisma.user_saved_courses.findMany({
      where: { user_id: req.user!.id },
      select: { course_id: true },
    });
    const savedIds = new Set(savedRows.map((r) => r.course_id));

    res.json(matched.slice(0, 8).map((c) => buildCourseOut(c, savedIds)));
  })
);

export default router;
