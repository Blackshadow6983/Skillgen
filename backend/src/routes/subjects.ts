import { Router } from "express";
import { z } from "zod";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { calculateSubjectRecommendations } from "../services/recommendationEngine.js";

const router = Router();

const SubjectRatingsSchema = z.object({
  stream_id: z.string(),
  ratings: z.array(
    z.object({
      subject_id: z.string(),
      interest_rating: z.number().int().min(1).max(5),
    })
  ),
});

router.get(
  "/streams",
  asyncHandler(async (_req, res) => {
    const cached = fastCache.get("subjects:streams:all");
    if (cached) {
      res.json(cached);
      return;
    }
    const streams = await prisma.education_streams.findMany({
      include: { academic_subjects: true },
    });
    const out = streams.map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      description: s.description,
      subjects: s.academic_subjects,
    }));
    fastCache.set("subjects:streams:all", out, 300);
    res.json(out);
  })
);

router.get(
  "/streams/:streamId/subjects",
  asyncHandler(async (req, res) => {
    const stream = await prisma.education_streams.findUnique({
      where: { id: req.params.streamId },
      include: { academic_subjects: true },
    });
    if (!stream) throw new HttpError(404, "Education stream not found.");
    res.json(stream.academic_subjects);
  })
);

router.post(
  "/match-careers",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(SubjectRatingsSchema, req.body);
    const currentUser = req.user;

    if (currentUser) {
      for (const r of data.ratings) {
        const existing = await prisma.user_subject_interests.findFirst({
          where: {
            user_id: currentUser.id,
            subject_id: r.subject_id,
          },
        });
        if (existing) {
          await prisma.user_subject_interests.update({
            where: { id: existing.id },
            data: { interest_rating: r.interest_rating },
          });
        } else {
          await prisma.user_subject_interests.create({
            data: {
              user_id: currentUser.id,
              subject_id: r.subject_id,
              interest_rating: r.interest_rating,
            },
          });
        }
      }
    }

    const ratingsTuples: Array<[string, number]> = data.ratings.map((r) => [
      r.subject_id,
      r.interest_rating,
    ]);
    const results = await calculateSubjectRecommendations(ratingsTuples);
    res.json(results);
  })
);

router.get(
  "/my-interests",
  requireAuth,
  asyncHandler(async (req, res) => {
    const interests = await prisma.user_subject_interests.findMany({
      where: { user_id: req.user!.id },
      include: { academic_subjects: true },
    });
    res.json(
      interests.map((i) => ({
        subject_id: i.subject_id,
        subject_name: i.academic_subjects.name,
        subject_code: i.academic_subjects.code,
        interest_rating: i.interest_rating,
      }))
    );
  })
);

export default router;
