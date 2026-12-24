import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import {
  PROFICIENCY_LEVELS,
  recordSkillEvidence,
} from "../services/skillService.js";

const router = Router();

const SkillCorrectionRequestSchema = z.object({
  student_skill_id: z.string(),
  requested_level: z.enum([
    "Beginner",
    "Basic",
    "Intermediate",
    "Advanced",
    "Expert",
  ]),
  reason: z.string().min(5).max(1000),
  supporting_url: z.string().max(500).optional().nullable(),
});

const SkillCorrectionReviewSchema = z.object({
  action: z.enum(["approve", "reject"]),
  review_notes: z.string().max(500).optional().nullable(),
  awarded_score: z.number().min(0).max(100).optional().nullable(),
});

const VerifyStudentSkillSchema = z.object({
  student_user_id: z.string(),
  skill_name: z.string().min(1).max(120),
  category: z.string().max(80).default("Technical"),
  score_awarded: z.number().min(0).max(100),
  notes: z.string().max(500).optional().nullable(),
});

async function authorizeStudentVerifier(
  currentUser: { id: string; role: string },
  studentUserId: string
) {
  if (currentUser.role === "institute" || currentUser.role === "admin") {
    const inst = await prisma.institutes.findUnique({
      where: { user_id: currentUser.id },
    });
    if (inst) {
      const enr = await prisma.batch_enrollments.findFirst({
        where: {
          institute_id: inst.id,
          student_user_id: studentUserId,
          status: "active",
        },
      });
      if (enr) return inst;
    }
  }

  const trainer = await prisma.institute_trainers.findFirst({
    where: { user_id: currentUser.id, status: "active" },
  });
  if (trainer) {
    const assignments = await prisma.trainer_assignments.findMany({
      where: { trainer_id: trainer.id },
      select: { batch_id: true },
    });
    const assignedBatches = assignments.map((a) => a.batch_id);
    if (assignedBatches.length > 0) {
      const enr = await prisma.batch_enrollments.findFirst({
        where: {
          institute_id: trainer.institute_id,
          batch_id: { in: assignedBatches },
          student_user_id: studentUserId,
          status: "active",
        },
      });
      if (enr) {
        const inst = await prisma.institutes.findUnique({
          where: { id: trainer.institute_id },
        });
        if (inst) return inst;
      }
    }
  }

  throw new HttpError(
    403,
    "You are not authorized to verify or review skills for this student."
  );
}

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const skills = await prisma.student_skills.findMany({
      where: { student_user_id: req.user!.id },
      orderBy: { score: "desc" },
    });

    const byCategory: Record<string, unknown[]> = {};
    const breakdown: Record<string, number> = {};
    for (const lvl of PROFICIENCY_LEVELS) breakdown[lvl] = 0;
    let verifiedCount = 0;

    const mapped = skills.map((s) => {
      breakdown[s.proficiency_level] =
        (breakdown[s.proficiency_level] || 0) + 1;
      if (
        ["trainer_verified", "institute_verified"].includes(
          s.verification_status
        )
      ) {
        verifiedCount += 1;
      }
      const item = {
        id: s.id,
        skill_name: s.skill_name,
        category: s.category,
        proficiency_level: s.proficiency_level,
        score: s.score,
        verification_status: s.verification_status,
        evidence_count: s.evidence_count,
        last_assessed_at: s.last_assessed_at,
      };
      const cat = s.category || "Technical";
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(item);
      return item;
    });

    const avgScore =
      skills.length > 0
        ? Math.round(
            (skills.reduce((sum, s) => sum + s.score, 0) / skills.length) * 10
          ) / 10
        : 0.0;

    res.json({
      summary: {
        total_skills: skills.length,
        verified_skills: verifiedCount,
        average_score: avgScore,
        proficiency_breakdown: breakdown,
      },
      categories: byCategory,
      skills: mapped,
    });
  })
);

router.get(
  "/me/:skillId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const skill = await prisma.student_skills.findFirst({
      where: { id: req.params.skillId, student_user_id: req.user!.id },
      include: {
        skill_evidence: { orderBy: { created_at: "desc" } },
        skill_assessment_history: { orderBy: { assessed_at: "desc" } },
        skill_correction_requests: { orderBy: { created_at: "desc" } },
      },
    });
    if (!skill) throw new HttpError(404, "Skill not found");

    res.json({
      id: skill.id,
      skill_name: skill.skill_name,
      category: skill.category,
      proficiency_level: skill.proficiency_level,
      score: skill.score,
      verification_status: skill.verification_status,
      evidence_count: skill.evidence_count,
      last_assessed_at: skill.last_assessed_at,
      evidence_items: skill.skill_evidence.map((e) => ({
        id: e.id,
        source_type: e.source_type,
        source_id: e.source_id,
        source_title: e.source_title,
        score_awarded: e.score_awarded,
        is_verified: e.is_verified,
        notes: e.notes,
        created_at: e.created_at,
      })),
      history_items: skill.skill_assessment_history.map((h) => ({
        id: h.id,
        previous_level: h.previous_level,
        new_level: h.new_level,
        previous_score: h.previous_score,
        new_score: h.new_score,
        trigger_source: h.trigger_source,
        notes: h.notes,
        assessed_at: h.assessed_at,
      })),
      correction_requests: skill.skill_correction_requests.map((c) => ({
        id: c.id,
        requested_level: c.requested_level,
        reason: c.reason,
        supporting_url: c.supporting_url,
        status: c.status,
        review_notes: c.review_notes,
        created_at: c.created_at,
      })),
    });
  })
);

router.post(
  "/me/correction-request",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(SkillCorrectionRequestSchema, req.body);
    const skill = await prisma.student_skills.findFirst({
      where: {
        id: payload.student_skill_id,
        student_user_id: req.user!.id,
      },
    });
    if (!skill) throw new HttpError(404, "Skill not found");

    const reqRow = await prisma.skill_correction_requests.create({
      data: {
        student_skill_id: skill.id,
        student_user_id: req.user!.id,
        requested_level: payload.requested_level,
        reason: payload.reason,
        supporting_url: payload.supporting_url ?? null,
        status: "pending",
      },
    });
    res.status(201).json(reqRow);
  })
);

router.get(
  "/correction-requests",
  requireAuth,
  asyncHandler(async (req, res) => {
    let studentIds: string[] = [];
    if (req.user!.role === "institute" || req.user!.role === "admin") {
      const inst = await prisma.institutes.findUnique({
        where: { user_id: req.user!.id },
      });
      if (inst) {
        const enrs = await prisma.batch_enrollments.findMany({
          where: { institute_id: inst.id, status: "active" },
          select: { student_user_id: true },
        });
        studentIds = [...new Set(enrs.map((e) => e.student_user_id))];
      }
    } else {
      const trainer = await prisma.institute_trainers.findFirst({
        where: { user_id: req.user!.id, status: "active" },
      });
      if (trainer) {
        const assigns = await prisma.trainer_assignments.findMany({
          where: { trainer_id: trainer.id },
          select: { batch_id: true },
        });
        const batches = assigns.map((a) => a.batch_id);
        if (batches.length > 0) {
          const enrs = await prisma.batch_enrollments.findMany({
            where: { batch_id: { in: batches }, status: "active" },
            select: { student_user_id: true },
          });
          studentIds = [...new Set(enrs.map((e) => e.student_user_id))];
        }
      }
    }

    if (studentIds.length === 0) {
      res.json([]);
      return;
    }

    const reqs = await prisma.skill_correction_requests.findMany({
      where: { student_user_id: { in: studentIds } },
      orderBy: { created_at: "desc" },
      include: {
        users_skill_correction_requests_student_user_idTousers: {
          include: { user_profiles: true },
        },
        student_skills: true,
      },
    });

    res.json(
      reqs.map((r) => {
        const u = r.users_skill_correction_requests_student_user_idTousers;
        return {
          id: r.id,
          student_user_id: r.student_user_id,
          student_name:
            u?.user_profiles?.full_name ||
            (u?.email ? u.email.split("@")[0] : "Student"),
          skill_name: r.student_skills?.skill_name || "",
          current_level: r.student_skills?.proficiency_level || "",
          requested_level: r.requested_level,
          reason: r.reason,
          supporting_url: r.supporting_url,
          status: r.status,
          created_at: r.created_at,
        };
      })
    );
  })
);

router.post(
  "/correction-requests/:requestId/review",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(SkillCorrectionReviewSchema, req.body);
    const reqRow = await prisma.skill_correction_requests.findUnique({
      where: { id: req.params.requestId },
    });
    if (!reqRow) throw new HttpError(404, "Correction request not found");
    if (reqRow.status !== "pending") {
      throw new HttpError(400, `Request is already ${reqRow.status}`);
    }

    const inst = await authorizeStudentVerifier(
      req.user!,
      reqRow.student_user_id
    );
    const skill = await prisma.student_skills.findUnique({
      where: { id: reqRow.student_skill_id },
    });

    const newStatus = payload.action === "approve" ? "approved" : "rejected";
    const updated = await prisma.skill_correction_requests.update({
      where: { id: reqRow.id },
      data: {
        status: newStatus,
        reviewed_by_user_id: req.user!.id,
        review_notes: payload.review_notes ?? null,
        reviewed_at: new Date(),
      },
    });

    if (payload.action === "approve" && skill) {
      const defaults: Record<string, number> = {
        Beginner: 25,
        Basic: 45,
        Intermediate: 68,
        Advanced: 82,
        Expert: 93,
      };
      const scoreVal =
        payload.awarded_score ?? defaults[reqRow.requested_level] ?? 65;
      await recordSkillEvidence({
        studentUserId: reqRow.student_user_id,
        skillNames: [skill.skill_name],
        sourceType: "trainer_evaluation",
        sourceId: reqRow.id,
        sourceTitle: `Skill Review (${inst.institute_name})`,
        scoreAwarded: scoreVal,
        weight: 2.0,
        isVerified: true,
        verifiedByUserId: req.user!.id,
        category: skill.category,
        notes:
          payload.review_notes ||
          `Approved correction to ${reqRow.requested_level}`,
      });
    }

    await prisma.notifications.create({
      data: {
        user_id: reqRow.student_user_id,
        title: `Skill Correction ${newStatus === "approved" ? "Approved" : "Rejected"}`,
        message: `Your request for ${skill?.skill_name || "skill"} was ${newStatus}.`,
        link_view: "skills",
        is_read: false,
      },
    });

    res.json(updated);
  })
);

router.post(
  "/verify-student-skill",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(VerifyStudentSkillSchema, req.body);
    const inst = await authorizeStudentVerifier(
      req.user!,
      payload.student_user_id
    );
    const updated = await recordSkillEvidence({
      studentUserId: payload.student_user_id,
      skillNames: [payload.skill_name],
      sourceType: "trainer_evaluation",
      sourceId: `eval-${inst.id}-${Math.floor(Date.now() / 1000)}`,
      sourceTitle: `Trainer Verification (${inst.institute_name})`,
      scoreAwarded: payload.score_awarded,
      weight: 1.8,
      isVerified: true,
      verifiedByUserId: req.user!.id,
      category: payload.category,
      notes: payload.notes ?? null,
    });

    await prisma.notifications.create({
      data: {
        user_id: payload.student_user_id,
        title: `Skill Verified: ${payload.skill_name}`,
        message: `${inst.institute_name} verified your ${payload.skill_name} skill with score ${payload.score_awarded}%.`,
        link_view: "skills",
        is_read: false,
      },
    });

    res.json(updated[0] || { message: "No skill recorded" });
  })
);

export default router;
