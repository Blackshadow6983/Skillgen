import type { Prisma, student_cvs } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { generateCvSummaryAi, improveCvAi } from "../services/aiService.js";
import { buildCvPdf } from "../services/pdfService.js";

const router = Router();

const CvCreateSchema = z.object({
  title: z.string().min(2).max(200).default("My SkillGen CV"),
  template_name: z
    .enum(["Classic", "Modern", "Minimal", "Technical", "Fresher", "Corporate"])
    .default("Classic"),
  font_family: z.enum(["Helvetica", "Times", "Courier"]).default("Helvetica"),
  layout_style: z
    .enum(["single-column", "two-column"])
    .default("single-column"),
  target_role: z.string().max(150).optional().nullable(),
  summary_style: z
    .enum([
      "Fresher",
      "Technical",
      "Professional",
      "Creative",
      "Entry-level",
      "Experienced",
    ])
    .default("Fresher"),
  professional_summary: z.string().optional().nullable(),
  career_objective: z.string().optional().nullable(),
  manual_data: z.record(z.unknown()).default({}),
  sections_config: z
    .array(z.record(z.unknown()))
    .optional()
    .nullable(),
});

const CvUpdateSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  template_name: z
    .enum(["Classic", "Modern", "Minimal", "Technical", "Fresher", "Corporate"])
    .optional(),
  font_family: z.enum(["Helvetica", "Times", "Courier"]).optional(),
  layout_style: z.enum(["single-column", "two-column"]).optional(),
  target_role: z.string().max(150).optional().nullable(),
  summary_style: z
    .enum([
      "Fresher",
      "Technical",
      "Professional",
      "Creative",
      "Entry-level",
      "Experienced",
    ])
    .optional(),
  professional_summary: z.string().optional().nullable(),
  career_objective: z.string().optional().nullable(),
  manual_data: z.record(z.unknown()).optional(),
  sections_config: z.array(z.record(z.unknown())).optional(),
});

const PortfolioUpdateSchema = z.object({
  username: z.string().min(3).max(60).optional(),
  headline: z.string().max(200).optional().nullable(),
  about: z.string().optional().nullable(),
  template_name: z
    .enum(["Classic", "Editorial", "Minimal", "Technical"])
    .optional(),
  layout_style: z.enum(["grid", "showcase"]).optional(),
  is_public: z.boolean().optional(),
  show_contact: z.boolean().optional(),
  show_education: z.boolean().optional(),
  show_projects: z.boolean().optional(),
  show_certificates: z.boolean().optional(),
  show_experience: z.boolean().optional(),
  allow_cv_download: z.boolean().optional(),
  github_url: z.string().max(500).optional().nullable(),
  linkedin_url: z.string().max(500).optional().nullable(),
  website_url: z.string().max(500).optional().nullable(),
  section_order: z.array(z.string()).optional(),
  featured_project_ids: z.array(z.string()).optional(),
});

function defaultSections() {
  return [
    { key: "summary", label: "Professional Summary", enabled: true },
    { key: "objective", label: "Career Objective", enabled: true },
    { key: "skills", label: "Technical & Soft Skills", enabled: true },
    {
      key: "experience",
      label: "Work Experience & Micro-Internships",
      enabled: true,
    },
    { key: "projects", label: "Projects", enabled: true },
    {
      key: "education",
      label: "Education & Institute Programmes",
      enabled: true,
    },
    { key: "certificates", label: "Certificates", enabled: true },
    { key: "achievements", label: "Achievements & Languages", enabled: true },
  ];
}

async function collectStudentRecords(userId: string, email: string) {
  const [
    profile,
    education,
    skills,
    projects,
    workExps,
    certs,
    courseEnrs,
    batchEnrs,
  ] = await Promise.all([
    prisma.user_profiles.findUnique({ where: { user_id: userId } }),
    prisma.user_education.findUnique({ where: { user_id: userId } }),
    prisma.student_skills.findMany({ where: { student_user_id: userId } }),
    prisma.student_projects.findMany({ where: { student_user_id: userId } }),
    prisma.work_experience_records.findMany({
      where: { student_user_id: userId },
    }),
    prisma.institute_certificates.findMany({
      where: { student_user_id: userId, status: "active" },
      include: { institutes: true },
    }),
    prisma.course_enrollments.findMany({
      where: { user_id: userId, progress_percentage: { gte: 100 } },
      include: { learning_courses: true },
    }),
    prisma.batch_enrollments.findMany({
      where: { student_user_id: userId, status: "active" },
      include: { institute_programmes: true },
    }),
  ]);

  const fullName = profile?.full_name || email.split("@")[0];
  const eduList: Array<{
    level: string;
    institution: string;
    branch: string;
    verified: boolean;
  }> = [];

  if (education) {
    eduList.push({
      level: education.current_education,
      institution: education.institution_name || "",
      branch: education.current_course_branch || "",
      verified: false,
    });
  }
  for (const b of batchEnrs) {
    eduList.push({
      level: "Institute Programme",
      institution: b.institute_programmes?.title || "SkillGen Institute",
      branch: b.roll_number ? `Roll #${b.roll_number}` : "Enrolled",
      verified: true,
    });
  }

  return {
    personal: {
      full_name: fullName,
      email,
      bio: profile?.bio || "",
      avatar_url: profile?.avatar_url ?? null,
    },
    education: eduList,
    verified_skills: skills.map((s) => ({
      skill_name: s.skill_name,
      proficiency_level: s.proficiency_level,
      score: s.score,
      verification_status: s.verification_status,
    })),
    completed_courses: courseEnrs
      .map((e) => e.learning_courses?.title)
      .filter((t): t is string => Boolean(t)),
    projects: projects.map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description ?? undefined,
      technologies: Array.isArray(p.technologies)
        ? (p.technologies as string[])
        : [],
      github_url: p.github_url,
      live_url: p.live_url,
      evaluation_score: p.evaluation_score,
      verification_status: p.verification_status,
      verified: p.status === "approved",
      completed_at: p.completed_at,
    })),
    work_experience: workExps.map((w) => ({
      id: w.id,
      title: w.assignment_title,
      organization: w.organization_name,
      summary: w.performance_feedback || w.assignment_description || undefined,
      skills: w.skills_demonstrated,
      working_hours: w.working_hours,
      certificate_code: w.certificate_code,
      verified: true,
    })),
    certificates: [
      ...certs.map((c) => ({
        id: c.id,
        title: c.certificate_title,
        issuer: c.institutes?.institute_name || "SkillGen Institute",
        verification_code: c.verification_code,
        verified: true,
      })),
      ...workExps
        .filter((w) => w.certificate_code)
        .map((w) => ({
          id: w.id,
          title: `${w.assignment_title} Completion`,
          issuer: w.organization_name,
          verification_code: w.certificate_code || "",
          verified: true,
        })),
    ],
  };
}

function mergeCvPayload(
  cv: student_cvs,
  records: Awaited<ReturnType<typeof collectStudentRecords>>
) {
  const manual =
    cv.manual_data && typeof cv.manual_data === "object"
      ? (cv.manual_data as Record<string, unknown>)
      : {};
  const techSkills = records.verified_skills.map((s) => s.skill_name);
  const extraTech = Array.isArray(manual.extra_technical_skills)
    ? (manual.extra_technical_skills as string[])
    : [];
  for (const extra of extraTech) {
    if (!techSkills.includes(extra)) techSkills.push(`${extra} (Declared)`);
  }

  const manualProjects = Array.isArray(manual.manual_projects)
    ? (manual.manual_projects as Array<Record<string, unknown>>)
    : [];
  const allProjects = [
    ...records.projects,
    ...manualProjects.map((mp) => ({ ...mp, verified: false })),
  ];

  const manualExp = Array.isArray(manual.manual_experience)
    ? (manual.manual_experience as Array<Record<string, unknown>>)
    : [];
  const allExp = [
    ...records.work_experience,
    ...manualExp.map((me) => ({ ...me, verified: false })),
  ];

  const achievements = [
    ...(Array.isArray(manual.achievements)
      ? (manual.achievements as string[])
      : []),
    ...(Array.isArray(manual.languages) ? (manual.languages as string[]) : []),
  ];

  const sectionsCfg =
    Array.isArray(cv.sections_config) && cv.sections_config.length > 0
      ? (cv.sections_config as Array<{ key: string; enabled?: boolean }>)
      : defaultSections();

  return {
    id: cv.id,
    title: cv.title,
    template_name: cv.template_name,
    font_family: cv.font_family,
    layout_style: cv.layout_style,
    target_role: cv.target_role,
    summary_style: cv.summary_style,
    professional_summary: cv.professional_summary ?? undefined,
    career_objective: cv.career_objective ?? undefined,
    is_default: cv.is_default,
    sections_config: sectionsCfg,
    personal: {
      ...records.personal,
      location: String(manual.location || ""),
      github_url: String(manual.github_url || ""),
      portfolio_url: String(manual.portfolio_url || ""),
    },
    education: records.education,
    technical_skills: techSkills,
    soft_skills: Array.isArray(manual.soft_skills)
      ? (manual.soft_skills as string[])
      : [],
    projects: allProjects,
    work_experience: allExp,
    certificates: records.certificates,
    achievements,
    manual_data: manual,
  };
}

async function getOrCreatePortfolio(userId: string, email: string) {
  const pf = await prisma.student_portfolios.findUnique({
    where: { student_user_id: userId },
  });
  if (pf) return pf;

  const baseSlug =
    email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "learner";
  let candidate = baseSlug.slice(0, 60);
  let suffix = 1;
  while (
    await prisma.student_portfolios.findUnique({
      where: { username: candidate },
    })
  ) {
    candidate = `${baseSlug.slice(0, 50)}-${suffix}`;
    suffix += 1;
  }

  const prof = await prisma.user_profiles.findUnique({
    where: { user_id: userId },
  });
  return prisma.student_portfolios.create({
    data: {
      student_user_id: userId,
      username: candidate,
      headline: `${prof?.full_name || email.split("@")[0]} — SkillGen Learner`,
      template_name: "Classic",
      layout_style: "grid",
      is_public: false,
      show_contact: false,
      show_education: true,
      show_projects: true,
      show_certificates: true,
      show_experience: true,
      allow_cv_download: false,
      section_order: [
        "about",
        "skills",
        "projects",
        "experience",
        "certificates",
        "education",
      ],
      featured_project_ids: [],
    },
  });
}

router.get(
  "/cvs/profile-snapshot",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json(await collectStudentRecords(req.user!.id, req.user!.email));
  })
);

router.get(
  "/cvs",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [cvs, records] = await Promise.all([
      prisma.student_cvs.findMany({
        where: { student_user_id: req.user!.id },
        orderBy: { updated_at: "desc" },
      }),
      collectStudentRecords(req.user!.id, req.user!.email),
    ]);
    res.json(cvs.map((cv) => mergeCvPayload(cv, records)));
  })
);

router.post(
  "/cvs",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(CvCreateSchema, req.body);
    const count = await prisma.student_cvs.count({
      where: { student_user_id: req.user!.id },
    });

    const cv = await prisma.student_cvs.create({
      data: {
        student_user_id: req.user!.id,
        title: payload.title,
        template_name: payload.template_name,
        font_family: payload.font_family,
        layout_style: payload.layout_style,
        target_role: payload.target_role ?? null,
        summary_style: payload.summary_style,
        professional_summary: payload.professional_summary ?? null,
        career_objective: payload.career_objective ?? null,
        manual_data: payload.manual_data as Prisma.InputJsonValue,
        sections_config: (payload.sections_config ||
          defaultSections()) as Prisma.InputJsonValue,
        is_default: count === 0,
      },
    });
    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    res.status(201).json(mergeCvPayload(cv, records));
  })
);

router.put(
  "/cvs/:cvId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    const payload = parseBody(CvUpdateSchema, req.body);
    const { manual_data: _md, sections_config: _sc, ...scalarFields } = payload;
    const updated = await prisma.student_cvs.update({
      where: { id: cv.id },
      data: {
        ...scalarFields,
        ...(payload.manual_data !== undefined
          ? { manual_data: payload.manual_data as Prisma.InputJsonValue }
          : {}),
        ...(payload.sections_config !== undefined
          ? { sections_config: payload.sections_config as Prisma.InputJsonValue }
          : {}),
      },
    });
    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    res.json(mergeCvPayload(updated, records));
  })
);

router.delete(
  "/cvs/:cvId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");
    await prisma.student_cvs.delete({ where: { id: cv.id } });
    res.json({ deleted: true });
  })
);

router.post(
  "/cvs/:cvId/duplicate",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    const copy = await prisma.student_cvs.create({
      data: {
        student_user_id: req.user!.id,
        title: `${cv.title} (Copy)`,
        template_name: cv.template_name,
        font_family: cv.font_family,
        layout_style: cv.layout_style,
        target_role: cv.target_role,
        summary_style: cv.summary_style,
        professional_summary: cv.professional_summary,
        career_objective: cv.career_objective,
        manual_data: (cv.manual_data ?? {}) as Prisma.InputJsonValue,
        sections_config: (cv.sections_config ??
          defaultSections()) as Prisma.InputJsonValue,
        is_default: false,
      },
    });
    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    res.status(201).json(mergeCvPayload(copy, records));
  })
);

router.post(
  "/cvs/:cvId/set-default",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    await prisma.$transaction([
      prisma.student_cvs.updateMany({
        where: { student_user_id: req.user!.id },
        data: { is_default: false },
      }),
      prisma.student_cvs.update({
        where: { id: cv.id },
        data: { is_default: true },
      }),
    ]);
    res.json({ default_cv_id: cv.id });
  })
);

router.post(
  "/cvs/:cvId/ai-summary",
  requireAuth,
  asyncHandler(async (req, res) => {
    const style = (req.query.style as string) || "Fresher";
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    const eduStr =
      records.education.map((e) => e.level).join(", ") || "Learner";
    const aiRes = await generateCvSummaryAi(
      records.personal.full_name,
      eduStr,
      cv.target_role || "Entry-Level Role",
      style,
      records.verified_skills.map((s) => s.skill_name),
      records.projects.map((p) => p.title),
      records.work_experience.map((w) => `${w.title} at ${w.organization}`)
    );

    await prisma.student_cvs.update({
      where: { id: cv.id },
      data: { professional_summary: aiRes.summary, summary_style: style },
    });
    res.json(aiRes);
  })
);

router.post(
  "/cvs/:cvId/ai-improve",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    res.json(
      await improveCvAi(
        cv.target_role || "",
        cv.professional_summary || "",
        records.verified_skills.map((s) => s.skill_name),
        records.projects.map((p) => p.title),
        records.work_experience.map((w) => w.title)
      )
    );
  })
);

router.get(
  "/cvs/:cvId/export-pdf",
  requireAuth,
  asyncHandler(async (req, res) => {
    const cv = await prisma.student_cvs.findFirst({
      where: { id: req.params.cvId, student_user_id: req.user!.id },
    });
    if (!cv) throw new HttpError(404, "CV not found");

    const records = await collectStudentRecords(req.user!.id, req.user!.email);
    const merged = mergeCvPayload(cv, records);
    const pdfBytes = await buildCvPdf(merged, cv.font_family);
    const safeName =
      cv.title
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "") || "SkillGen_CV";

    res
      .status(200)
      .setHeader("Content-Type", "application/pdf")
      .setHeader(
        "Content-Disposition",
        `attachment; filename="${safeName}.pdf"`
      )
      .send(pdfBytes);
  })
);

router.get(
  "/portfolio/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [pf, records] = await Promise.all([
      getOrCreatePortfolio(req.user!.id, req.user!.email),
      collectStudentRecords(req.user!.id, req.user!.email),
    ]);
    res.json({ portfolio: pf, records });
  })
);

router.put(
  "/portfolio/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const pf = await getOrCreatePortfolio(req.user!.id, req.user!.email);
    const data = parseBody(PortfolioUpdateSchema, req.body);

    if (data.username) {
      const slug = data.username
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-+|-+$/g, "");
      if (slug.length < 3) {
        throw new HttpError(
          400,
          "Username must contain at least 3 alphanumeric characters"
        );
      }
      const dup = await prisma.student_portfolios.findFirst({
        where: {
          username: { equals: slug, mode: "insensitive" },
          id: { not: pf.id },
        },
      });
      if (dup) {
        throw new HttpError(409, "This portfolio username is already taken");
      }
      data.username = slug;
    }

    const updated = await prisma.student_portfolios.update({
      where: { id: pf.id },
      data,
    });
    res.json(updated);
  })
);

router.get(
  "/portfolio/me/analytics",
  requireAuth,
  asyncHandler(async (req, res) => {
    const pf = await getOrCreatePortfolio(req.user!.id, req.user!.email);
    const events = await prisma.portfolio_analytics.findMany({
      where: { portfolio_id: pf.id },
    });
    const referrers: Record<string, number> = {};
    for (const ev of events) {
      const ref = ev.referrer_source || "direct";
      referrers[ref] = (referrers[ref] || 0) + 1;
    }
    res.json({
      portfolio_visits: events.filter((e) => e.event_type === "portfolio_visit")
        .length,
      project_views: events.filter((e) => e.event_type === "project_view")
        .length,
      profile_views: events.filter((e) => e.event_type === "profile_view")
        .length,
      referrers,
    });
  })
);

router.get(
  "/portfolio/public/:username",
  asyncHandler(async (req, res) => {
    const referrer = (req.query.referrer as string) || "direct";
    const pf = await prisma.student_portfolios.findFirst({
      where: {
        username: {
          equals: req.params.username.trim().toLowerCase(),
          mode: "insensitive",
        },
      },
    });
    if (!pf) throw new HttpError(404, "Portfolio not found");
    if (!pf.is_public) throw new HttpError(403, "This portfolio is private");

    const user = await prisma.users.findUnique({
      where: { id: pf.student_user_id },
    });
    if (!user) throw new HttpError(404, "Portfolio owner not found");

    const records = await collectStudentRecords(user.id, user.email);
    await prisma.portfolio_analytics.create({
      data: {
        portfolio_id: pf.id,
        event_type: "portfolio_visit",
        referrer_source: referrer.slice(0, 120),
      },
    });

    const featuredIds = Array.isArray(pf.featured_project_ids)
      ? (pf.featured_project_ids as string[])
      : [];

    res.json({
      username: pf.username,
      full_name: records.personal.full_name,
      headline: pf.headline,
      about: pf.about,
      template_name: pf.template_name,
      layout_style: pf.layout_style,
      contact_email: pf.show_contact ? records.personal.email : null,
      github_url: pf.github_url,
      linkedin_url: pf.linkedin_url,
      website_url: pf.website_url,
      skills: records.verified_skills,
      education: pf.show_education ? records.education : [],
      projects: pf.show_projects
        ? records.projects.filter(
            (p) => featuredIds.length === 0 || featuredIds.includes(p.id)
          )
        : [],
      experience: pf.show_experience ? records.work_experience : [],
      certificates: pf.show_certificates ? records.certificates : [],
    });
  })
);

router.get(
  "/privacy/export-my-data",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [records, cvCount, pf] = await Promise.all([
      collectStudentRecords(req.user!.id, req.user!.email),
      prisma.student_cvs.count({ where: { student_user_id: req.user!.id } }),
      prisma.student_portfolios.findUnique({
        where: { student_user_id: req.user!.id },
      }),
    ]);

    res.json({
      exported_at: new Date().toISOString(),
      records,
      cv_count: cvCount,
      portfolio_username: pf?.username ?? null,
    });
  })
);

export default router;
