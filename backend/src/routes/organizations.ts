import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireOrganization } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { recordSkillEvidence } from "../services/skillService.js";

const router = Router();

const OrganizationUpdateSchema = z.object({
  company_name: z.string().min(2).max(200).optional(),
  industry: z.string().max(120).optional().nullable(),
  website: z.string().max(255).optional().nullable(),
  company_size: z.string().max(80).optional().nullable(),
  description: z.string().optional().nullable(),
  contact_email: z.string().max(255).optional().nullable(),
  location: z.string().max(200).optional().nullable(),
  representative_name: z.string().max(150).optional().nullable(),
  representative_role: z.string().max(100).optional().nullable(),
  verification_doc_url: z.string().max(500).optional().nullable(),
});

const MicroAssignmentCreateSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10),
  category: z.string().max(100).default("Software Development"),
  required_skills: z.array(z.string()).default([]),
  required_education: z.string().max(100).default("Any"),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  positions_available: z.number().int().min(1).max(100).default(1),
  estimated_workload: z.string().max(120).default("5-10 hrs/week"),
  expected_hours_per_week: z.number().int().min(1).max(45).default(10),
  duration_weeks: z.number().int().min(1).max(26).default(2),
  location: z.string().max(150).default("Remote"),
  is_remote: z.boolean().default(true),
  compensation_type: z
    .enum(["paid", "unpaid", "stipend", "fixed"])
    .default("stipend"),
  compensation_amount: z.string().max(120).optional().nullable(),
  educational_value: z.string().optional().nullable(),
  deliverables: z.array(z.string()).default([]),
  evaluation_criteria: z.array(z.string()).default([]),
  required_documents: z.array(z.string()).default([]),
});

const ApplicationCreateSchema = z.object({
  statement: z.string().min(10).max(2000),
  portfolio_url: z.string().max(500).optional().nullable(),
});

const ApplicationStatusSchema = z.object({
  status: z.enum(["under_review", "shortlisted", "selected", "rejected"]),
  reviewer_notes: z.string().optional().nullable(),
  supervisor_name: z.string().optional().nullable(),
  instructions: z.string().optional().nullable(),
});

const AssignmentSubmitSchema = z.object({
  submission_notes: z.string().min(5),
  github_url: z.string().max(500).optional().nullable(),
  attachment_urls: z.array(z.string()).default([]),
});

const AssignmentReviewSchema = z.object({
  decision: z.enum(["approved", "revision_requested", "rejected"]),
  performance_score: z.number().min(0).max(100).optional().nullable(),
  review_feedback: z.string().min(3),
  working_hours: z.number().int().min(1).max(500).optional().nullable(),
});

const AssignmentMessageSchema = z.object({
  workspace_id: z.string().optional().nullable(),
  message_type: z
    .enum(["question", "reply", "announcement", "reminder", "revision"])
    .default("question"),
  content: z.string().min(2).max(2000),
});

const OrganizationReportSchema = z.object({
  organization_id: z.string(),
  assignment_id: z.string().optional().nullable(),
  reason_category: z.enum([
    "fake_org",
    "misleading",
    "exploitative_unpaid",
    "fraudulent_payment",
    "inappropriate",
  ]),
  details: z.string().min(10).max(2000),
});

function userName(
  u: { email?: string; user_profiles?: { full_name?: string } | null } | null | undefined,
  fallback = "Student"
): string {
  if (!u) return fallback;
  if (u.user_profiles?.full_name) return u.user_profiles.full_name;
  return u.email ? u.email.split("@")[0] : fallback;
}

async function notifyUser(
  userId: string | null | undefined,
  title: string,
  message: string,
  linkView = "micro-internships"
) {
  if (!userId) return;
  await prisma.notifications.create({
    data: {
      user_id: userId,
      title: title.slice(0, 200),
      message,
      link_view: linkView,
      is_read: false,
    },
  });
}

async function getOrgForUser(userId: string) {
  const org = await prisma.organizations.findUnique({
    where: { user_id: userId },
  });
  if (!org) throw new HttpError(404, "Organization profile not found.");
  return org;
}

function serializeOrgProfile(org: Awaited<ReturnType<typeof getOrgForUser>>) {
  return {
    id: org.id,
    company_name: org.company_name,
    industry: org.industry,
    website: org.website,
    company_size: org.company_size,
    description: org.description,
    contact_email: org.contact_email,
    location: org.location,
    is_verified: org.is_verified,
    verification_status: org.verification_status,
  };
}

function computeStudentMatch(
  assign: { required_skills: unknown; difficulty: string },
  mySkills: Array<{ skill_name: string }>
) {
  const skillSet = new Set(mySkills.map((s) => s.skill_name.toLowerCase()));
  const req = Array.isArray(assign.required_skills)
    ? (assign.required_skills as string[])
    : [];
  const matching = req.filter((r) => skillSet.has(r.toLowerCase()));
  const missing = req.filter((r) => !skillSet.has(r.toLowerCase()));
  const pct =
    req.length > 0
      ? Math.round((matching.length / Math.max(1, req.length)) * 1000) / 10
      : 75.0;
  const prep =
    missing.length > 0
      ? `Review ${missing.join(", ")} before applying.`
      : "Your existing skill profile covers all listed requirements.";
  const elig =
    req.length === 0 || matching.length >= 1 || assign.difficulty === "Beginner"
      ? "Eligible"
      : "Build Missing Skills First";
  return {
    match_percentage: pct,
    matching_skills: matching,
    missing_skills: missing,
    recommended_preparation: prep,
    eligibility_status: elig,
    advisory_note:
      "Match percentage is advisory only and does not guarantee selection.",
  };
}

router.get(
  "/me",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    res.json(serializeOrgProfile(org));
  })
);

router.put(
  "/me",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const data = parseBody(OrganizationUpdateSchema, req.body);
    const updated = await prisma.organizations.update({
      where: { id: org.id },
      data,
    });
    res.json(serializeOrgProfile(updated));
  })
);

router.get(
  "/dashboard",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const assignments = await prisma.micro_assignments.findMany({
      where: { organization_id: org.id },
      include: { _count: { select: { assignment_applications: true } } },
    });
    const aIds = assignments.map((a) => a.id);

    const [apps, workspaces, subs, exps] = await Promise.all([
      aIds.length > 0
        ? prisma.assignment_applications.findMany({
            where: { assignment_id: { in: aIds } },
          })
        : [],
      prisma.assignment_workspaces.findMany({
        where: { organization_id: org.id },
      }),
      aIds.length > 0
        ? prisma.assignment_submissions.findMany({
            where: { assignment_id: { in: aIds } },
          })
        : [],
      prisma.work_experience_records.findMany({
        where: { organization_id: org.id },
      }),
    ]);

    const certs = exps.filter((e) => e.certificate_code);
    const sortedAssigns = [...assignments].sort(
      (a, b) => b.created_at.getTime() - a.created_at.getTime()
    );

    res.json({
      organization: serializeOrgProfile(org),
      stats: {
        posted_assignments: assignments.length,
        active_tasks: assignments.filter((a) => a.status === "open").length,
        total_applications: apps.length,
        selected_students: apps.filter((a) => a.status === "selected").length,
        ongoing_assignments: workspaces.filter((w) =>
          ["active", "submitted", "revision_requested"].includes(w.status)
        ).length,
        submitted_work: subs.length,
        pending_reviews: subs.filter((s) => s.status === "submitted").length,
        completed_assignments: workspaces.filter((w) =>
          ["approved", "completed"].includes(w.status)
        ).length,
        issued_certificates: certs.length,
      },
      recent_assignments: sortedAssigns.slice(0, 5).map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        compensation_type: a.compensation_type,
        compensation_amount: a.compensation_amount,
        application_count: a._count.assignment_applications,
        created_at: a.created_at,
      })),
    });
  })
);

router.post(
  "/assignments",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    if (!org.is_verified) {
      throw new HttpError(
        403,
        "Only verified organizations can publish micro-internships. Please complete verification first."
      );
    }
    const payload = parseBody(MicroAssignmentCreateSchema, req.body);
    if (
      payload.compensation_type === "unpaid" &&
      (!payload.educational_value ||
        payload.educational_value.trim().length < 10)
    ) {
      throw new HttpError(
        400,
        "Unpaid micro-internships must clearly state meaningful educational value."
      );
    }

    const assign = await prisma.micro_assignments.create({
      data: {
        organization_id: org.id,
        status: "open",
        ...payload,
      },
    });
    res.status(201).json(assign);
  })
);

router.get(
  "/my-assignments",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const items = await prisma.micro_assignments.findMany({
      where: { organization_id: org.id },
      orderBy: { created_at: "desc" },
      include: { _count: { select: { assignment_applications: true } } },
    });
    res.json(
      items.map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        difficulty: a.difficulty,
        required_skills: a.required_skills,
        compensation_type: a.compensation_type,
        compensation_amount: a.compensation_amount,
        estimated_workload: a.estimated_workload,
        duration_weeks: a.duration_weeks,
        location: a.location,
        is_remote: a.is_remote,
        status: a.status,
        application_count: a._count.assignment_applications,
        created_at: a.created_at,
      }))
    );
  })
);

router.get(
  "/assignments/discover",
  requireAuth,
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    const skill = req.query.skill as string | undefined;
    const location = req.query.location as string | undefined;
    const remoteOnly = req.query.remote_only === "true";
    const compensationType = req.query.compensation_type as string | undefined;
    const maxDurationWeeks = req.query.max_duration_weeks
      ? Number(req.query.max_duration_weeks)
      : undefined;
    const education = req.query.education as string | undefined;

    const where: Record<string, unknown> = {
      status: "open",
      organizations: { is_verified: true },
    };
    if (compensationType && compensationType !== "all") {
      where.compensation_type = compensationType;
    }
    if (remoteOnly) where.is_remote = true;
    if (maxDurationWeeks) where.duration_weeks = { lte: maxDurationWeeks };
    if (education && education !== "Any") {
      where.required_education = { contains: education, mode: "insensitive" };
    }

    let items = await prisma.micro_assignments.findMany({
      where,
      orderBy: { created_at: "desc" },
      include: { organizations: true },
    });

    if (search) {
      const s = search.trim().toLowerCase();
      items = items.filter(
        (a) =>
          a.title.toLowerCase().includes(s) ||
          a.description.toLowerCase().includes(s) ||
          a.category.toLowerCase().includes(s)
      );
    }
    if (skill) {
      const sk = skill.trim().toLowerCase();
      items = items.filter(
        (a) =>
          Array.isArray(a.required_skills) &&
          (a.required_skills as string[]).some((r) =>
            r.toLowerCase().includes(sk)
          )
      );
    }
    if (location) {
      const loc = location.trim().toLowerCase();
      items = items.filter((a) =>
        (a.location || "").toLowerCase().includes(loc)
      );
    }

    const [mySkills, savedRows, myApps] = await Promise.all([
      prisma.student_skills.findMany({
        where: { student_user_id: req.user!.id },
      }),
      prisma.saved_assignments.findMany({
        where: { student_user_id: req.user!.id },
        select: { assignment_id: true },
      }),
      prisma.assignment_applications.findMany({
        where: { student_user_id: req.user!.id },
        select: { assignment_id: true, status: true },
      }),
    ]);

    const savedIds = new Set(savedRows.map((r) => r.assignment_id));
    const appliedMap = new Map(myApps.map((a) => [a.assignment_id, a.status]));

    const results = items.map((a) => ({
      id: a.id,
      organization_id: a.organization_id,
      company_name: a.organizations.company_name || "Verified Organization",
      company_verified: a.organizations.is_verified,
      company_industry: a.organizations.industry || "",
      company_website: a.organizations.website || "",
      title: a.title,
      description: a.description,
      category: a.category,
      required_skills: a.required_skills,
      required_education: a.required_education,
      difficulty: a.difficulty,
      positions_available: a.positions_available,
      estimated_workload: a.estimated_workload,
      expected_hours_per_week: a.expected_hours_per_week,
      duration_weeks: a.duration_weeks,
      location: a.location,
      is_remote: a.is_remote,
      compensation_type: a.compensation_type,
      compensation_amount: a.compensation_amount,
      educational_value: a.educational_value,
      deliverables: a.deliverables,
      evaluation_criteria: a.evaluation_criteria,
      is_saved: savedIds.has(a.id),
      my_application_status: appliedMap.get(a.id) ?? null,
      match: computeStudentMatch(a, mySkills),
    }));

    results.sort((a, b) => b.match.match_percentage - a.match.match_percentage);
    res.json(results);
  })
);

router.get(
  "/assignments/:assignmentId/applications",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const assign = await prisma.micro_assignments.findFirst({
      where: { id: req.params.assignmentId, organization_id: org.id },
    });
    if (!assign) {
      throw new HttpError(404, "Assignment not found in your organization");
    }

    const statusFilter = req.query.status_filter as string | undefined;
    const apps = await prisma.assignment_applications.findMany({
      where: {
        assignment_id: assign.id,
        ...(statusFilter ? { status: statusFilter } : {}),
      },
      orderBy: [{ match_score: "desc" }, { applied_at: "desc" }],
      include: { users: { include: { user_profiles: true } } },
    });

    res.json(
      apps.map((a) => ({
        id: a.id,
        assignment_id: a.assignment_id,
        student_user_id: a.student_user_id,
        student_name: userName(a.users, "Student"),
        statement: a.statement,
        relevant_skills: a.relevant_skills,
        relevant_projects: a.relevant_projects,
        education_summary: a.education_summary,
        portfolio_url: a.portfolio_url,
        certificates_summary: a.certificates_summary,
        match_score: a.match_score,
        status: a.status,
        reviewer_notes: a.reviewer_notes,
        applied_at: a.applied_at,
      }))
    );
  })
);

router.post(
  "/applications/:applicationId/decision",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const payload = parseBody(ApplicationStatusSchema, req.body);

    const appObj = await prisma.assignment_applications.findUnique({
      where: { id: req.params.applicationId },
    });
    if (!appObj) throw new HttpError(404, "Application not found");

    const assign = await prisma.micro_assignments.findFirst({
      where: { id: appObj.assignment_id, organization_id: org.id },
    });
    if (!assign) throw new HttpError(403, "Cross-organization access denied");

    const updated = await prisma.assignment_applications.update({
      where: { id: appObj.id },
      data: {
        status: payload.status,
        ...(payload.reviewer_notes
          ? { reviewer_notes: payload.reviewer_notes }
          : {}),
      },
    });

    if (payload.status === "selected") {
      const existingWs = await prisma.assignment_workspaces.findFirst({
        where: {
          assignment_id: assign.id,
          student_user_id: appObj.student_user_id,
        },
      });
      if (!existingWs) {
        const deliverables = Array.isArray(assign.deliverables) &&
          assign.deliverables.length > 0
          ? (assign.deliverables as string[])
          : ["Review brief", "Submit final deliverable"];
        const checklist = deliverables.map((d) => ({ title: d, done: false }));
        await prisma.assignment_workspaces.create({
          data: {
            assignment_id: assign.id,
            organization_id: org.id,
            student_user_id: appObj.student_user_id,
            supervisor_name:
              payload.supervisor_name ||
              org.representative_name ||
              org.company_name,
            supervisor_email: org.contact_email || req.user!.email,
            instructions: payload.instructions || assign.description,
            task_checklist: checklist,
            status: "active",
          },
        });
      }
    }

    await notifyUser(
      appObj.student_user_id,
      `Application ${payload.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}: ${assign.title}`,
      `${org.company_name} updated your application status to ${payload.status.replace(/_/g, " ")}.`
    );

    res.json(updated);
  })
);

router.get(
  "/workspaces",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const wss = await prisma.assignment_workspaces.findMany({
      where: { organization_id: org.id },
      include: {
        micro_assignments: true,
        users: { include: { user_profiles: true } },
        assignment_submissions: { orderBy: { version_number: "desc" } },
      },
    });

    res.json(
      wss.map((w) => ({
        id: w.id,
        assignment_id: w.assignment_id,
        assignment_title: w.micro_assignments?.title || "",
        student_user_id: w.student_user_id,
        student_name: userName(w.users, "Student"),
        supervisor_name: w.supervisor_name,
        status: w.status,
        started_at: w.started_at,
        submissions: w.assignment_submissions.map((s) => ({
          id: s.id,
          version_number: s.version_number,
          submission_notes: s.submission_notes,
          github_url: s.github_url,
          attachment_urls: s.attachment_urls,
          status: s.status,
          performance_score: s.performance_score,
          review_feedback: s.review_feedback,
          submitted_at: s.submitted_at,
        })),
      }))
    );
  })
);

router.post(
  "/submissions/:submissionId/review",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const payload = parseBody(AssignmentReviewSchema, req.body);

    const sub = await prisma.assignment_submissions.findUnique({
      where: { id: req.params.submissionId },
    });
    if (!sub) throw new HttpError(404, "Submission not found");

    const ws = await prisma.assignment_workspaces.findFirst({
      where: { id: sub.workspace_id, organization_id: org.id },
    });
    if (!ws) throw new HttpError(403, "Cross-organization access denied");

    const [assign, student] = await Promise.all([
      prisma.micro_assignments.findUnique({ where: { id: ws.assignment_id } }),
      prisma.users.findUnique({
        where: { id: sub.student_user_id },
        include: { user_profiles: true },
      }),
    ]);

    const now = new Date();
    const updatedSub = await prisma.assignment_submissions.update({
      where: { id: sub.id },
      data: {
        status: payload.decision,
        performance_score: payload.performance_score ?? null,
        review_feedback: payload.review_feedback,
        reviewed_by_user_id: req.user!.id,
        reviewed_at: now,
      },
    });

    const nextWsStatus =
      payload.decision === "approved" ? "completed" : payload.decision;
    await prisma.assignment_workspaces.update({
      where: { id: ws.id },
      data: {
        status: nextWsStatus,
        ...(payload.decision === "approved" ? { completed_at: now } : {}),
      },
    });

    let workExpCreated = false;
    if (payload.decision === "approved") {
      const existingExp = await prisma.work_experience_records.findFirst({
        where: {
          assignment_id: ws.assignment_id,
          student_user_id: ws.student_user_id,
        },
      });
      if (!existingExp) {
        await prisma.work_experience_records.create({
          data: {
            organization_id: org.id,
            assignment_id: ws.assignment_id,
            student_user_id: ws.student_user_id,
            student_name: userName(student, "Student"),
            organization_name: org.company_name,
            assignment_title: assign?.title || "Micro-Internship",
            assignment_description: assign?.description || "",
            skills_demonstrated: Array.isArray(assign?.required_skills)
              ? (assign.required_skills as string[])
              : [],
            start_date: ws.started_at,
            completion_date: now,
            working_hours:
              payload.working_hours ||
              (assign
                ? assign.expected_hours_per_week * assign.duration_weeks
                : 10),
            compensation_type: assign?.compensation_type || "stipend",
            supervisor_name: ws.supervisor_name,
            performance_score: payload.performance_score ?? null,
            performance_feedback: payload.review_feedback,
            verification_status: "verified",
            is_public: true,
          },
        });
        workExpCreated = true;
      }

      if (
        assign &&
        Array.isArray(assign.required_skills) &&
        assign.required_skills.length > 0
      ) {
        const scoreVal = Math.min(88.0, Number(payload.performance_score || 80));
        await recordSkillEvidence({
          studentUserId: ws.student_user_id,
          skillNames: assign.required_skills as string[],
          sourceType: "organization_assignment",
          sourceId: ws.assignment_id,
          sourceTitle: `${assign.title} @ ${org.company_name}`,
          scoreAwarded: scoreVal,
          weight: 1.5,
          isVerified: true,
          verifiedByUserId: req.user!.id,
          category: assign.category,
          notes: `Approved by ${org.company_name}: ${payload.review_feedback.slice(0, 120)}`,
        });
      }

      await notifyUser(
        ws.student_user_id,
        `Work Approved & Verified Experience Created: ${assign?.title || "Assignment"}`,
        `${org.company_name} approved your submission and added verified work experience to your SkillGen profile.`
      );
    } else {
      await notifyUser(
        ws.student_user_id,
        `Submission ${payload.decision.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}: ${assign?.title || "Assignment"}`,
        `Feedback from ${org.company_name}: ${payload.review_feedback.slice(0, 150)}`
      );
    }

    res.json({
      submission: updatedSub,
      workspace_status: nextWsStatus,
      work_experience_created: workExpCreated,
    });
  })
);

router.post(
  "/work-experience/:expId/certificate",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const exp = await prisma.work_experience_records.findFirst({
      where: { id: req.params.expId, organization_id: org.id },
    });
    if (!exp) {
      throw new HttpError(404, "Verified work experience record not found");
    }
    if (exp.certificate_code) {
      res.json(exp);
      return;
    }

    const code = `SG-EXP-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const updated = await prisma.work_experience_records.update({
      where: { id: exp.id },
      data: { certificate_code: code, certificate_issued_at: new Date() },
    });

    await notifyUser(
      exp.student_user_id,
      `Completion Certificate Issued: ${exp.assignment_title}`,
      `${org.company_name} issued your micro-internship completion certificate (${code}).`
    );
    res.json(updated);
  })
);

router.get(
  "/work-experience/org",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await getOrgForUser(req.user!.id);
    const list = await prisma.work_experience_records.findMany({
      where: { organization_id: org.id },
      orderBy: { completion_date: "desc" },
    });
    res.json(list);
  })
);

router.get(
  "/work-experience/verify/:certificateCode",
  asyncHandler(async (req, res) => {
    const exp = await prisma.work_experience_records.findFirst({
      where: {
        certificate_code: req.params.certificateCode.trim().toUpperCase(),
      },
    });
    if (!exp) {
      throw new HttpError(404, "Experience certificate code not found");
    }
    res.json({
      valid: true,
      certificate_code: exp.certificate_code,
      student_name: exp.student_name,
      organization_name: exp.organization_name,
      assignment_title: exp.assignment_title,
      skills_demonstrated: exp.skills_demonstrated,
      completion_date: exp.completion_date,
      working_hours: exp.working_hours,
      compensation_type: exp.compensation_type,
      verification_status: exp.verification_status,
    });
  })
);

router.post(
  "/assignments/:assignmentId/save",
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await prisma.saved_assignments.findFirst({
      where: {
        assignment_id: req.params.assignmentId,
        student_user_id: req.user!.id,
      },
    });
    if (existing) {
      await prisma.saved_assignments.delete({ where: { id: existing.id } });
      res.json({ saved: false });
      return;
    }
    await prisma.saved_assignments.create({
      data: {
        assignment_id: req.params.assignmentId,
        student_user_id: req.user!.id,
      },
    });
    res.json({ saved: true });
  })
);

router.post(
  "/assignments/:assignmentId/apply",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(ApplicationCreateSchema, req.body);
    const assign = await prisma.micro_assignments.findFirst({
      where: { id: req.params.assignmentId, status: "open" },
    });
    if (!assign) {
      throw new HttpError(404, "Open micro-internship assignment not found");
    }
    const org = await prisma.organizations.findFirst({
      where: { id: assign.organization_id, is_verified: true },
    });
    if (!org) throw new HttpError(403, "Organization is not verified");

    const dup = await prisma.assignment_applications.findFirst({
      where: { assignment_id: assign.id, student_user_id: req.user!.id },
    });
    if (dup) {
      throw new HttpError(409, "You have already applied to this assignment");
    }

    const [mySkills, myProjs, myCerts, edu] = await Promise.all([
      prisma.student_skills.findMany({
        where: { student_user_id: req.user!.id },
      }),
      prisma.student_projects.findMany({
        where: { student_user_id: req.user!.id, status: "approved" },
      }),
      prisma.institute_certificates.findMany({
        where: { student_user_id: req.user!.id, status: "active" },
      }),
      prisma.user_education.findUnique({ where: { user_id: req.user!.id } }),
    ]);

    const eduLevel = edu?.current_education || "Learner";
    const match = computeStudentMatch(assign, mySkills);

    const appObj = await prisma.assignment_applications.create({
      data: {
        assignment_id: assign.id,
        student_user_id: req.user!.id,
        statement: payload.statement,
        relevant_skills: mySkills.map((s) => s.skill_name),
        relevant_projects: myProjs.map((p) => p.title),
        education_summary: eduLevel,
        portfolio_url: payload.portfolio_url ?? null,
        certificates_summary: myCerts.map((c) => c.certificate_title),
        match_score: match.match_percentage,
        status: "applied",
      },
    });

    const prof = await prisma.user_profiles.findUnique({
      where: { user_id: req.user!.id },
    });
    await notifyUser(
      org.user_id,
      `New Application: ${assign.title}`,
      `${prof?.full_name || req.user!.email.split("@")[0]} applied for ${assign.title}.`,
      "org-assignments"
    );

    res.status(201).json(appObj);
  })
);

router.get(
  "/my-applications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const apps = await prisma.assignment_applications.findMany({
      where: { student_user_id: req.user!.id },
      orderBy: { applied_at: "desc" },
      include: { micro_assignments: true },
    });
    res.json(
      apps.map((a) => ({
        id: a.id,
        assignment_id: a.assignment_id,
        assignment_title: a.micro_assignments?.title || "",
        status: a.status,
        match_score: a.match_score,
        reviewer_notes: a.reviewer_notes,
        applied_at: a.applied_at,
      }))
    );
  })
);

router.get(
  "/my-workspaces",
  requireAuth,
  asyncHandler(async (req, res) => {
    const wss = await prisma.assignment_workspaces.findMany({
      where: { student_user_id: req.user!.id },
      include: {
        micro_assignments: true,
        organizations: true,
        assignment_submissions: { orderBy: { version_number: "desc" } },
      },
    });

    res.json(
      wss.map((w) => ({
        id: w.id,
        assignment_id: w.assignment_id,
        assignment_title: w.micro_assignments?.title || "",
        organization_name: w.organizations?.company_name || "",
        supervisor_name: w.supervisor_name,
        supervisor_email: w.supervisor_email,
        instructions: w.instructions,
        task_checklist: w.task_checklist,
        status: w.status,
        started_at: w.started_at,
        completed_at: w.completed_at,
        submissions: w.assignment_submissions.map((s) => ({
          id: s.id,
          version_number: s.version_number,
          submission_notes: s.submission_notes,
          github_url: s.github_url,
          status: s.status,
          performance_score: s.performance_score,
          review_feedback: s.review_feedback,
          submitted_at: s.submitted_at,
        })),
      }))
    );
  })
);

router.post(
  "/workspaces/:workspaceId/submit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(AssignmentSubmitSchema, req.body);
    const ws = await prisma.assignment_workspaces.findFirst({
      where: {
        id: req.params.workspaceId,
        student_user_id: req.user!.id,
      },
      include: {
        organizations: true,
        _count: { select: { assignment_submissions: true } },
      },
    });
    if (!ws) throw new HttpError(404, "Assignment workspace not found");
    if (["approved", "completed"].includes(ws.status)) {
      throw new HttpError(
        400,
        "Assignment is already completed and approved"
      );
    }

    const version = ws._count.assignment_submissions + 1;
    const [sub] = await prisma.$transaction([
      prisma.assignment_submissions.create({
        data: {
          workspace_id: ws.id,
          assignment_id: ws.assignment_id,
          student_user_id: req.user!.id,
          version_number: version,
          submission_notes: payload.submission_notes,
          github_url: payload.github_url ?? null,
          attachment_urls: payload.attachment_urls,
          status: "submitted",
        },
      }),
      prisma.assignment_workspaces.update({
        where: { id: ws.id },
        data: { status: "submitted" },
      }),
    ]);

    if (ws.organizations) {
      const prof = await prisma.user_profiles.findUnique({
        where: { user_id: req.user!.id },
      });
      await notifyUser(
        ws.organizations.user_id,
        `Submission v${version} Received`,
        `${prof?.full_name || req.user!.email.split("@")[0]} submitted work (v${version}) for review.`,
        "org-reviews"
      );
    }

    res.status(201).json(sub);
  })
);

router.get(
  "/my-work-experience",
  requireAuth,
  asyncHandler(async (req, res) => {
    const list = await prisma.work_experience_records.findMany({
      where: { student_user_id: req.user!.id },
      orderBy: { completion_date: "desc" },
    });
    res.json(list);
  })
);

router.get(
  "/assignments/:assignmentId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const assign = await prisma.micro_assignments.findUnique({
      where: { id: req.params.assignmentId },
    });
    if (!assign) throw new HttpError(404, "Assignment not found");

    const [isOrgOwner, isParticipant] = await Promise.all([
      prisma.organizations.findFirst({
        where: { id: assign.organization_id, user_id: req.user!.id },
      }),
      prisma.assignment_workspaces.findFirst({
        where: { assignment_id: assign.id, student_user_id: req.user!.id },
      }),
    ]);

    if (!isOrgOwner && !isParticipant) {
      throw new HttpError(
        403,
        "Only assignment participants and the owning organization can access messages"
      );
    }

    const msgs = await prisma.assignment_messages.findMany({
      where: { assignment_id: assign.id },
      orderBy: { created_at: "asc" },
    });
    res.json(msgs);
  })
);

router.post(
  "/assignments/:assignmentId/messages",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(AssignmentMessageSchema, req.body);
    const assign = await prisma.micro_assignments.findUnique({
      where: { id: req.params.assignmentId },
    });
    if (!assign) throw new HttpError(404, "Assignment not found");

    const [org, ws] = await Promise.all([
      prisma.organizations.findUnique({
        where: { id: assign.organization_id },
      }),
      prisma.assignment_workspaces.findFirst({
        where: { assignment_id: assign.id, student_user_id: req.user!.id },
      }),
    ]);

    const isOrgOwner = Boolean(org && org.user_id === req.user!.id);
    if (!isOrgOwner && !ws) {
      throw new HttpError(
        403,
        "Only assignment participants and the owning organization can post messages"
      );
    }

    const msg = await prisma.assignment_messages.create({
      data: {
        assignment_id: assign.id,
        workspace_id: payload.workspace_id || ws?.id || null,
        sender_user_id: req.user!.id,
        sender_role: isOrgOwner ? "organization" : "student",
        message_type: payload.message_type,
        content: payload.content,
      },
    });
    res.status(201).json(msg);
  })
);

router.post(
  "/reports",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(OrganizationReportSchema, req.body);
    const org = await prisma.organizations.findUnique({
      where: { id: payload.organization_id },
    });
    if (!org) throw new HttpError(404, "Organization not found");

    const rep = await prisma.organization_reports.create({
      data: {
        reporter_user_id: req.user!.id,
        organization_id: org.id,
        assignment_id: payload.assignment_id ?? null,
        reason_category: payload.reason_category,
        details: payload.details,
        status: "open",
      },
    });
    res.status(201).json(rep);
  })
);

export default router;
