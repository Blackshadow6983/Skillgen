import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { buildHackathonOut } from "../serializers/index.js";

const router = Router();

const CreateTeamSchema = z.object({
  hackathon_id: z.string(),
  team_name: z.string().min(1),
  description: z.string().min(1),
  roles_needed: z.array(z.string()).default([]),
  contact_info: z.string().min(1),
});

const hackathonInclude = {
  hackathon_teams: {
    include: {
      users: { include: { user_profiles: true } },
    },
  },
};

router.get(
  "/list",
  asyncHandler(async (req, res) => {
    const status = req.query.status as string | undefined;
    const mode = req.query.mode as string | undefined;
    const category = req.query.category as string | undefined;
    const search = req.query.search as string | undefined;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (mode) where.mode = mode;
    if (category) where.category = category;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { organizer: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ];
    }

    const list = await prisma.hackathons.findMany({
      where,
      orderBy: { start_date: "asc" },
      include: hackathonInclude,
    });
    res.json(list.map(buildHackathonOut));
  })
);

router.get(
  "/:hackathonId",
  asyncHandler(async (req, res) => {
    const h = await prisma.hackathons.findUnique({
      where: { id: req.params.hackathonId },
      include: hackathonInclude,
    });
    if (!h) throw new HttpError(404, "Hackathon not found.");
    res.json(buildHackathonOut(h));
  })
);

router.post(
  "/teams",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(CreateTeamSchema, req.body);
    const hackathon = await prisma.hackathons.findUnique({
      where: { id: data.hackathon_id },
    });
    if (!hackathon) throw new HttpError(404, "Hackathon not found.");

    const team = await prisma.hackathon_teams.create({
      data: {
        hackathon_id: data.hackathon_id,
        leader_id: req.user!.id,
        team_name: data.team_name,
        description: data.description,
        roles_needed: data.roles_needed,
        contact_info: data.contact_info,
      },
    });
    await prisma.user_profiles.updateMany({
      where: { user_id: req.user!.id },
      data: { reputation_points: { increment: 10 } },
    });
    const prof = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });

    res.json({
      id: team.id,
      team_name: team.team_name,
      description: team.description,
      roles_needed: Array.isArray(team.roles_needed) ? team.roles_needed : [],
      contact_info: team.contact_info,
      leader_name: prof?.full_name || "Team Lead",
      created_at: team.created_at,
    });
  })
);

export default router;
