import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganization } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import {
  computeOpportunityMatch,
  DEFAULT_MATCH_WEIGHTS,
  seedDemoOpportunities,
} from "../services/employmentService.js";

const router = Router();

const OpportunityCreateSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10),
  opportunity_type: z
    .enum([
      "internship",
      "micro_internship",
      "entry_level",
      "apprenticeship",
      "graduate_trainee",
      "freelance",
      "skill_programme",
      "government",
    ])
    .default("internship"),
  required_skills: z.array(z.string()).default([]),
  preferred_skills: z.array(z.string()).default([]),
  education_requirement: z.string().max(100).default("Any"),
  experience_requirement: z.string().max(100).default("Fresher"),
  location: z.string().max(150).default("Remote"),
  is_remote: z.boolean().default(true),
  compensation_text: z.string().max(150).optional().nullable(),
  external_apply_url: z.string().max(500).optional().nullable(),
});

const OpportunityApplySchema = z.object({
  cv_id: z.string().optional().nullable(),
  cover_note: z.string().min(5).max(2000),
});

const RoadmapGenerateSchema = z.object({
  target_role: z.string().min(2).max(200),
  opportunity_id: z.string().optional().nullable(),
});

async function computeReadiness(userId: string, primaryPurpose: string | null) {
  const [skills, approvedProjects, workExpCount, certCount, cvCount, pf] =
    await Promise.all([
      prisma.student_skills.findMany({ where: { student_user_id: userId } }),
      prisma.student_projects.count({
        where: { student_user_id: userId, status: "approved" },
      }),
      prisma.work_experience_records.count({
        where: { student_user_id: userId },
      }),
      prisma.institute_certificates.count({
        where: { student_user_id: userId, status: "active" },
      }),
      prisma.student_cvs.count({ where: { student_user_id: userId } }),
      prisma.student_portfolios.findUnique({
        where: { student_user_id: userId },
      }),
    ]);

  const verifiedSkills = skills.filter(
    (s) =>
      ["trainer_verified", "institute_verified"].includes(
        s.verification_status
      ) || s.score >= 55.0
  );
  const developingSkills = skills.filter(
    (s) => !verifiedSkills.some((v) => v.id === s.id)
  );

  const skillPts = Math.min(30.0, verifiedSkills.length * 7.5);
  const projPts = Math.min(25.0, approvedProjects * 12.5);
  const expCertPts = Math.min(25.0, workExpCount * 15.0 + certCount * 10.0);
  const profilePts =
    (cvCount > 0 ? 10.0 : 0.0) + (pf?.is_public ? 10.0 : pf ? 5.0 : 0.0);
  const readinessScore =
    Math.round((skillPts + projPts + expCertPts + profilePts) * 10) / 10;

  const nextSteps: string[] = [];
  if (verifiedSkills.length < 3) {
    nextSteps.push(
      "Pass quizzes or institute assessments to verify at least 3 core skills."
    );
  }
  if (approvedProjects === 0) {
    nextSteps.push(
      "Complete and get 1 practical project approved in Project Studio."
    );
  }
  if (workExpCount === 0) {
    nextSteps.push(
      "Complete an Organization Micro-Internship for verified work experience."
    );
  }
  if (cvCount === 0) {
    nextSteps.push("Generate your tailored CV in the AI CV Builder.");
  }
  if (!pf || !pf.is_public) {
    nextSteps.push("Configure and publish your Student Portfolio URL.");
  }

  return {
    readiness_score: readinessScore,
    scoring_methodology:
      "30% Verified Skills + 25% Approved Projects + 25% Verified Work Experience & Certificates + 20% CV & Portfolio Completion. Readiness scores reflect evidence completeness, not guaranteed employment.",
    selected_career_goal: primaryPurpose || "Software & Technology",
    counts: {
      verified_skills: verifiedSkills.length,
      developing_skills: developingSkills.length,
      approved_projects: approvedProjects,
      work_experience: workExpCount,
      certificates: certCount,
      cv_completed: cvCount > 0,
      portfolio_public: Boolean(pf && pf.is_public),
    },
    verified_skills: verifiedSkills.map((s) => ({
      skill_name: s.skill_name,
      level: s.proficiency_level,
      score: s.score,
    })),
    developing_skills: developingSkills.map((s) => ({
      skill_name: s.skill_name,
      level: s.proficiency_level,
      score: s.score,
    })),
    recommended_next_steps: nextSteps,
  };
}

router.get(
  "/opportunities",
  requireAuth,
  asyncHandler(async (req, res) => {
    await seedDemoOpportunities();
    const opportunityType = req.query.opportunity_type as string | undefined;
    const search = req.query.search as string | undefined;
    const skill = req.query.skill as string | undefined;
    const location = req.query.location as string | undefined;
    const remoteOnly = req.query.remote_only === "true";
    const eligibleOnly = req.query.eligible_only === "true";
    const includeExpired = req.query.include_expired === "true";
    const sort = (req.query.sort as string) || "match";
    if (!["match", "recent", "deadline"].includes(sort)) {
      throw new HttpError(422, "sort must be match, recent, or deadline");
    }

    const now = new Date();
    const uid = req.user!.id;

    const [
      opps,
      skillRows,
      projCount,
      expCount,
      edu,
      careerRecs,
      savedRows,
      myApps,
    ] = await Promise.all([
      prisma.employment_opportunities.findMany({
        where: {
          is_active: true,
          ...(opportunityType && opportunityType !== "all"
            ? { opportunity_type: opportunityType }
            : {}),
          ...(remoteOnly ? { is_remote: true } : {}),
        },
        orderBy: { created_at: "desc" },
      }),
      prisma.student_skills.findMany({ where: { student_user_id: uid } }),
      prisma.student_projects.count({
        where: { student_user_id: uid, status: "approved" },
      }),
      prisma.work_experience_records.count({
        where: { student_user_id: uid },
      }),
      prisma.user_education.findUnique({ where: { user_id: uid } }),
      prisma.career_recommendations.findMany({ where: { user_id: uid } }),
      prisma.saved_opportunities.findMany({
        where: { student_user_id: uid },
        select: { opportunity_id: true },
      }),
      prisma.opportunity_applications.findMany({
        where: { student_user_id: uid },
        select: { opportunity_id: true, status: true },
      }),
    ]);

    const mySkills = skillRows.map((s) => s.skill_name);
    const eduLevel = edu?.current_education || "Any";
    const interestsText = careerRecs
      .map((r) => r.why_matched || "")
      .join(" ");
    const savedIds = new Set(savedRows.map((r) => r.opportunity_id));
    const appliedMap = new Map(myApps.map((a) => [a.opportunity_id, a.status]));

    const results: Array<Record<string, unknown>> = [];
    for (const o of opps) {
      const isExpired = Boolean(
        o.application_deadline && o.application_deadline < now
      );
      if (isExpired && !includeExpired) continue;

      if (search) {
        const s = search.trim().toLowerCase();
        if (
          !o.title.toLowerCase().includes(s) &&
          !o.description.toLowerCase().includes(s) &&
          !o.organization_name.toLowerCase().includes(s)
        ) {
          continue;
        }
      }
      if (skill) {
        const sk = skill.trim().toLowerCase();
        const combined = [
          ...(Array.isArray(o.required_skills)
            ? (o.required_skills as string[])
            : []),
          ...(Array.isArray(o.preferred_skills)
            ? (o.preferred_skills as string[])
            : []),
        ];
        if (!combined.some((r) => r.toLowerCase().includes(sk))) continue;
      }
      if (
        location &&
        !(o.location || "").toLowerCase().includes(location.trim().toLowerCase())
      ) {
        continue;
      }

      const match = computeOpportunityMatch({
        opp: o,
        studentSkills: mySkills,
        studentEducation: eduLevel,
        projectCount: projCount,
        workExpCount: expCount,
        careerInterestsText: interestsText,
        weights: DEFAULT_MATCH_WEIGHTS,
      });
      if (eligibleOnly && !match.is_eligible) continue;

      results.push({
        id: o.id,
        organization_id: o.organization_id,
        title: o.title,
        organization_name: o.organization_name,
        description: o.description,
        opportunity_type: o.opportunity_type,
        required_skills: o.required_skills,
        preferred_skills: o.preferred_skills,
        education_requirement: o.education_requirement,
        experience_requirement: o.experience_requirement,
        location: o.location,
        is_remote: o.is_remote,
        compensation_text: o.compensation_text,
        application_deadline: o.application_deadline,
        is_expired: isExpired,
        external_apply_url: o.external_apply_url,
        source_name: o.source_name,
        is_demonstration: o.is_demonstration,
        last_verified_at: o.last_verified_at,
        is_saved: savedIds.has(o.id),
        my_application_status: appliedMap.get(o.id) ?? null,
        match,
      });
    }

    if (sort === "match") {
      results.sort(
        (a, b) =>
          (b.match as { match_percentage: number }).match_percentage -
          (a.match as { match_percentage: number }).match_percentage
      );
    } else if (sort === "deadline") {
      results.sort((a, b) => {
        const da = (a.application_deadline as Date | null)?.getTime() ?? now.getTime();
        const db = (b.application_deadline as Date | null)?.getTime() ?? now.getTime();
        return da - db;
      });
    }

    res.json(results);
  })
);

router.get(
  "/opportunities/:oppId/skill-gap",
  requireAuth,
  asyncHandler(async (req, res) => {
    const opp = await prisma.employment_opportunities.findUnique({
      where: { id: req.params.oppId },
    });
    if (!opp) throw new HttpError(404, "Opportunity not found");

    const [skillRows, courses, tpls] = await Promise.all([
      prisma.student_skills.findMany({
        where: { student_user_id: req.user!.id },
      }),
      prisma.learning_courses.findMany({ where: { is_published: true } }),
      prisma.project_templates.findMany({ where: { is_published: true } }),
    ]);

    const stuSet = new Set(skillRows.map((s) => s.skill_name.toLowerCase()));
    const combined = [
      ...(Array.isArray(opp.required_skills)
        ? (opp.required_skills as string[])
        : []),
      ...(Array.isArray(opp.preferred_skills)
        ? (opp.preferred_skills as string[])
        : []),
    ];
    const possessed = combined.filter((s) => stuSet.has(s.toLowerCase()));
    const missing = combined.filter((s) => !stuSet.has(s.toLowerCase()));
    const missingLower = new Set(missing.map((m) => m.toLowerCase()));

    const recCourses = courses
      .filter(
        (c) =>
          Array.isArray(c.skills) &&
          (c.skills as string[]).some((sk) =>
            missingLower.has(sk.toLowerCase())
          )
      )
      .slice(0, 4)
      .map((c) => ({ id: c.id, title: c.title, difficulty: c.difficulty }));

    const recProjects = tpls
      .filter(
        (p) =>
          Array.isArray(p.required_skills) &&
          (p.required_skills as string[]).some((sk) =>
            missingLower.has(sk.toLowerCase())
          )
      )
      .slice(0, 4)
      .map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        difficulty: p.difficulty,
      }));

    res.json({
      opportunity_id: opp.id,
      title: opp.title,
      possessed_skills: possessed,
      missing_skills: missing,
      recommended_courses: recCourses,
      recommended_projects: recProjects,
    });
  })
);

router.post(
  "/opportunities/:oppId/save",
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await prisma.saved_opportunities.findFirst({
      where: {
        opportunity_id: req.params.oppId,
        student_user_id: req.user!.id,
      },
    });
    if (existing) {
      await prisma.saved_opportunities.delete({ where: { id: existing.id } });
      res.json({ saved: false });
      return;
    }
    await prisma.saved_opportunities.create({
      data: {
        opportunity_id: req.params.oppId,
        student_user_id: req.user!.id,
      },
    });
    res.json({ saved: true });
  })
);

router.post(
  "/opportunities/:oppId/apply",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(OpportunityApplySchema, req.body);
    const opp = await prisma.employment_opportunities.findFirst({
      where: { id: req.params.oppId, is_active: true },
    });
    if (!opp) throw new HttpError(404, "Opportunity not found");
    if (opp.external_apply_url && !opp.organization_id) {
      throw new HttpError(
        400,
        "This is an external opportunity. Use the official external link to apply."
      );
    }
    if (opp.application_deadline && opp.application_deadline < new Date()) {
      throw new HttpError(400, "Application deadline has passed");
    }

    const dup = await prisma.opportunity_applications.findFirst({
      where: { opportunity_id: opp.id, student_user_id: req.user!.id },
    });
    if (dup) {
      throw new HttpError(409, "Already applied to this opportunity");
    }

    const appObj = await prisma.opportunity_applications.create({
      data: {
        opportunity_id: opp.id,
        student_user_id: req.user!.id,
        cv_id: payload.cv_id ?? null,
        cover_note: payload.cover_note,
        status: "applied",
      },
    });

    if (opp.organization_id) {
      const org = await prisma.organizations.findUnique({
        where: { id: opp.organization_id },
      });
      if (org) {
        await prisma.notifications.create({
          data: {
            user_id: org.user_id,
            title: `New Applicant: ${opp.title}`.slice(0, 200),
            message: `A student applied for ${opp.title}.`,
            link_view: "org-assignments",
            is_read: false,
          },
        });
      }
    }

    res.status(201).json(appObj);
  })
);

router.get(
  "/my-applications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const apps = await prisma.opportunity_applications.findMany({
      where: { student_user_id: req.user!.id },
      include: { employment_opportunities: true },
    });
    res.json(
      apps.map((a) => ({
        id: a.id,
        opportunity_id: a.opportunity_id,
        title: a.employment_opportunities?.title || "",
        organization_name:
          a.employment_opportunities?.organization_name || "",
        status: a.status,
        applied_at: a.applied_at,
      }))
    );
  })
);

router.post(
  "/opportunities",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await prisma.organizations.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!org) throw new HttpError(404, "Organization profile not found");
    if (!org.is_verified) {
      throw new HttpError(
        403,
        "Only verified organizations can publish employment opportunities"
      );
    }

    const payload = parseBody(OpportunityCreateSchema, req.body);
    const opp = await prisma.employment_opportunities.create({
      data: {
        organization_id: org.id,
        organization_name: org.company_name,
        source_name: "SkillGen Verified Organization",
        is_demonstration: false,
        last_verified_at: new Date(),
        is_active: true,
        ...payload,
      },
    });
    res.status(201).json(opp);
  })
);

router.get(
  "/organization/opportunities",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await prisma.organizations.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!org) throw new HttpError(404, "Organization profile not found");

    const opps = await prisma.employment_opportunities.findMany({
      where: { organization_id: org.id },
      orderBy: { created_at: "desc" },
      include: { _count: { select: { opportunity_applications: true } } },
    });
    res.json(
      opps.map((o) => ({
        id: o.id,
        title: o.title,
        opportunity_type: o.opportunity_type,
        location: o.location,
        is_remote: o.is_remote,
        compensation_text: o.compensation_text,
        is_active: o.is_active,
        applicant_count: o._count.opportunity_applications,
        created_at: o.created_at,
      }))
    );
  })
);

router.get(
  "/readiness",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(
      await computeReadiness(req.user!.id, req.user!.primary_purpose ?? null)
    );
  })
);

router.get(
  "/roadmaps",
  requireAuth,
  asyncHandler(async (req, res) => {
    const list = await prisma.career_roadmaps.findMany({
      where: { student_user_id: req.user!.id },
      orderBy: { updated_at: "desc" },
    });
    res.json(list);
  })
);

router.post(
  "/roadmaps/generate",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(RoadmapGenerateSchema, req.body);
    const readiness = await computeReadiness(
      req.user!.id,
      req.user!.primary_purpose ?? null
    );
    const steps = [
      {
        id: "step-1",
        category: "Skills",
        title: `Verify core skills for ${payload.target_role}`,
        completed: readiness.counts.verified_skills >= 3,
      },
      {
        id: "step-2",
        category: "Courses",
        title: "Complete 1+ structured Interactive Learning course",
        completed: false,
      },
      {
        id: "step-3",
        category: "Projects",
        title: "Build and get 1 portfolio project approved in Project Studio",
        completed: readiness.counts.approved_projects >= 1,
      },
      {
        id: "step-4",
        category: "Assessments",
        title: "Pass chapter quizzes and institute assessments (>= 70%)",
        completed: false,
      },
      {
        id: "step-5",
        category: "Experience",
        title:
          "Complete 1 Organization Micro-Internship for verified experience",
        completed: readiness.counts.work_experience >= 1,
      },
      {
        id: "step-6",
        category: "CV & Portfolio",
        title: "Generate role-tailored CV PDF and publish Portfolio URL",
        completed:
          readiness.counts.cv_completed && readiness.counts.portfolio_public,
      },
      {
        id: "step-7",
        category: "Opportunities",
        title: `Apply to eligible ${payload.target_role} opportunities`,
        completed: false,
      },
    ];

    const rm = await prisma.career_roadmaps.create({
      data: {
        student_user_id: req.user!.id,
        target_role: payload.target_role,
        opportunity_id: payload.opportunity_id ?? null,
        readiness_score: readiness.readiness_score,
        steps: steps as Prisma.InputJsonValue,
      },
    });
    res.status(201).json(rm);
  })
);

router.post(
  "/roadmaps/:roadmapId/steps/:stepId/toggle",
  requireAuth,
  asyncHandler(async (req, res) => {
    const rm = await prisma.career_roadmaps.findFirst({
      where: {
        id: req.params.roadmapId,
        student_user_id: req.user!.id,
      },
    });
    if (!rm) throw new HttpError(404, "Roadmap not found");

    const curSteps = Array.isArray(rm.steps)
      ? (rm.steps as Array<Record<string, unknown>>)
      : [];
    const updatedSteps = curSteps.map((s) =>
      s.id === req.params.stepId ? { ...s, completed: !s.completed } : s
    );

    const updated = await prisma.career_roadmaps.update({
      where: { id: rm.id },
      data: { steps: updatedSteps as Prisma.InputJsonValue },
    });
    res.json(updated);
  })
);

export default router;
