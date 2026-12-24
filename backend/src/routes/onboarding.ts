import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { buildUserOut } from "../serializers/index.js";

const router = Router();

const PurposeSelectionSchema = z.object({
  primary_purpose: z.string().min(1),
});

const userInclude = {
  user_profiles: true,
  user_education: true,
  user_purposes: true,
  organizations: true,
  institutes: true,
  user_roles: true,
};

router.post(
  "/select-purpose",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(PurposeSelectionSchema, req.body);
    const updated = await prisma.users.update({
      where: { id: req.user!.id },
      data: {
        primary_purpose: data.primary_purpose,
        is_new_user: false,
        is_onboarded: true,
      },
      include: userInclude,
    });
    res.json(buildUserOut(updated));
  })
);

router.post(
  "/complete",
  requireAuth,
  asyncHandler(async (req, res) => {
    const updated = await prisma.users.update({
      where: { id: req.user!.id },
      data: {
        is_new_user: false,
        is_onboarded: true,
      },
      include: userInclude,
    });
    res.json(buildUserOut(updated));
  })
);

export default router;
