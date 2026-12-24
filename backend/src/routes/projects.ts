import type {
  project_milestones,
  project_reviews,
  project_submissions,
  student_projects,
} from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { settings } from "../config/env.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { assistProjectStepAi } from "../services/aiService.js";
import { recordSkillEvidence } from "../services/skillService.js";

const router = Router();

const StartProjectSchema = z.object({
  template_id: z.string().optional().nullable(),
  title: z.string().min(2).max(200).optional().nullable(),
  description: z.string().optional().nullable(),
  category: z.string().default("Web Development"),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  technologies: z.array(z.string()).default([]),
  skills_targeted: z.array(z.string()).default([]),
});

const UpdateProjectSchema = z.object({
  notes: z.string().optional().nullable(),
  github_url: z.string().max(500).optional().nullable(),
  live_url: z.string().max(500).optional().nullable(),
  screenshots: z.array(z.string()).optional(),
  attached_files: z.array(z.string()).optional(),
  is_public_portfolio: z.boolean().optional(),
});

const SubmitProjectSchema = z.object({
  deliverable_notes: z.string().min(5),
  github_url: z.string().max(500).optional().nullable(),
  live_url: z.string().max(500).optional().nullable(),
  screenshots: z.array(z.string()).default([]),
  attached_files: z.array(z.string()).default([]),
});

const ProjectAiAssistSchema = z.object({
  mode: z
    .enum(["explain", "tasks", "debug", "review", "architecture"])
    .default("explain"),
  question: z.string().min(3).max(1500),
  code_snippet: z.string().default(""),
});

const ProjectEvaluateSchema = z.object({
  functionality_score: z.number().min(0).max(100),
  code_quality_score: z.number().min(0).max(100),
  design_score: z.number().min(0).max(100),
  documentation_score: z.number().min(0).max(100),
  feedback: z.string().min(3),
  suggestions: z.string().optional().nullable(),
  decision: z.enum(["approved", "needs_revision"]),
});

type ProjectFull = student_projects & {
  project_milestones: project_milestones[];
  project_submissions: project_submissions[];
  project_reviews: project_reviews[];
};

const projectInclude = {
  project_milestones: { orderBy: { order_index: "asc" as const } },
  project_submissions: { orderBy: { version_number: "desc" as const } },
  project_reviews: { orderBy: { created_at: "desc" as const } },
};

function serializeProject(proj: ProjectFull) {
  return {
    id: proj.id,
    student_user_id: proj.student_user_id,
    template_id: proj.template_id,
    title: proj.title,
    description: proj.description,
    category: proj.category,
    difficulty: proj.difficulty,
    technologies: proj.technologies,
    skills_targeted: proj.skills_targeted,
    status: proj.status,
    progress_percentage: proj.progress_percentage,
    notes: proj.notes,
    github_url: proj.github_url,
    live_url: proj.live_url,
    screenshots: proj.screenshots,
    attached_files: proj.attached_files,
    is_public_portfolio: proj.is_public_portfolio,
    evaluation_score: proj.evaluation_score,
    verification_status: proj.verification_status,
    reviewer_feedback: proj.reviewer_feedback,
    completed_at: proj.completed_at,
    created_at: proj.created_at,
    milestones: proj.project_milestones.map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      order_index: m.order_index,
      is_completed: m.is_completed,
      completed_at: m.completed_at,
    })),
    submissions: proj.project_submissions.map((s) => ({
      id: s.id,
      version_number: s.version_number,
      deliverable_notes: s.deliverable_notes,
      github_url: s.github_url,
      live_url: s.live_url,
      submitted_at: s.submitted_at,
    })),
    reviews: proj.project_reviews.map((r) => ({
      id: r.id,
      reviewer_type: r.reviewer_type,
      overall_score: r.overall_score,
      functionality_score: r.functionality_score,
      code_quality_score: r.code_quality_score,
      design_score: r.design_score,
      documentation_score: r.documentation_score,
      feedback: r.feedback,
      suggestions: r.suggestions,
      decision: r.decision,
      created_at: r.created_at,
    })),
  };
}

router.get(
  "/templates",
  asyncHandler(async (req, res) => {
    const category = req.query.category as string | undefined;
    const difficulty = req.query.difficulty as string | undefined;
    const search = req.query.search as string | undefined;

    let items = await prisma.project_templates.findMany({
      where: {
        is_published: true,
        ...(category && category !== "All" ? { category } : {}),
        ...(difficulty && difficulty !== "All" ? { difficulty } : {}),
      },
      orderBy: [{ difficulty: "asc" }, { title: "asc" }],
    });

    if (search) {
      const s = search.trim().toLowerCase();
      items = items.filter(
        (p) =>
          p.title.toLowerCase().includes(s) ||
          p.description.toLowerCase().includes(s) ||
          (Array.isArray(p.required_skills) &&
            (p.required_skills as string[]).some((sk) =>
              sk.toLowerCase().includes(s)
            ))
      );
    }

    res.json(items);
  })
);

router.get(
  "/recommendations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.user!.id;
    const [
      templates,
      mySkills,
      completedProjects,
      careerRecs,
      enrolledCourses,
    ] = await Promise.all([
      prisma.project_templates.findMany({ where: { is_published: true } }),
      prisma.student_skills.findMany({ where: { student_user_id: uid } }),
      prisma.student_projects.count({
        where: { student_user_id: uid, status: "approved" },
      }),
      prisma.career_recommendations.findMany({
        where: { user_id: uid },
      }),
      prisma.course_enrollments.findMany({
        where: { user_id: uid },
        include: { learning_courses: true },
      }),
    ]);

    const skillSet = new Set(mySkills.map((s) => s.skill_name.toLowerCase()));
    const hasIntermediate = mySkills.some((s) =>
      ["Intermediate", "Advanced", "Expert"].includes(s.proficiency_level)
    );
    const careerText = careerRecs
      .map((c) => c.why_matched || "")
      .join(" ")
      .toLowerCase();

    const courseSkills = new Set<string>();
    for (const enr of enrolledCourses) {
      const skills = Array.isArray(enr.learning_courses?.skills)
        ? (enr.learning_courses.skills as string[])
        : [];
      for (const sk of skills) courseSkills.add(sk.toLowerCase());
    }

    const recs: Array<{
      template: (typeof templates)[number];
      relevance_score: number;
      why_recommended: string;
      matching_skills: string[];
      skills_to_develop: string[];
    }> = [];

    for (const tpl of templates) {
      const reqSkills = Array.isArray(tpl.required_skills)
        ? (tpl.required_skills as string[])
        : [];
      const matching = reqSkills.filter(
        (r) =>
          skillSet.has(r.toLowerCase()) || courseSkills.has(r.toLowerCase())
      );
      const missing = reqSkills.filter(
        (r) =>
          !skillSet.has(r.toLowerCase()) && !courseSkills.has(r.toLowerCase())
      );

      if (
        tpl.difficulty === "Advanced" &&
        !hasIntermediate &&
        completedProjects === 0 &&
        matching.length < 2
      ) {
        continue;
      }

      const score =
        matching.length * 25 +
        (careerText.includes(tpl.category.toLowerCase()) ? 15 : 0) +
        (tpl.difficulty === "Beginner" ? 10 : 5);
      const reasonParts: string[] = [];
      if (matching.length > 0) {
        reasonParts.push(
          `Builds on your existing skills: ${matching.join(", ")}`
        );
      }
      if (missing.length > 0) {
        reasonParts.push(`Helps develop: ${missing.join(", ")}`);
      }
      if (reasonParts.length === 0) {
        reasonParts.push(
          `Strong ${tpl.difficulty} starting point in ${tpl.category}`
        );
      }

      recs.push({
        template: tpl,
        relevance_score: Math.min(100, score),
        why_recommended: reasonParts.join(" • "),
        matching_skills: matching,
        skills_to_develop: missing.length > 0 ? missing : reqSkills,
      });
    }

    recs.sort((a, b) => b.relevance_score - a.relevance_score);
    res.json(recs.slice(0, 6));
  })
);

router.post(
  "/start",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(StartProjectSchema, req.body);
    let tpl = null;
    if (payload.template_id) {
      tpl = await prisma.project_templates.findUnique({
        where: { id: payload.template_id },
      });
      if (!tpl) throw new HttpError(404, "Project template not found");
    }

    const defaultMilestones = [
      {
        title: "Requirements & Architecture",
        description: "Define scope and technical design",
      },
      {
        title: "Core Implementation",
        description: "Build primary features and tests",
      },
      {
        title: "Documentation & Submission",
        description: "Finalize README, demo links, and submit",
      },
    ];
    const tplMilestones =
      tpl && Array.isArray(tpl.milestones_template) && tpl.milestones_template.length > 0
        ? (tpl.milestones_template as Array<{ title?: string; description?: string }>)
        : defaultMilestones;

    const proj = await prisma.student_projects.create({
      data: {
        student_user_id: req.user!.id,
        template_id: tpl?.id ?? null,
        title: payload.title || tpl?.title || "Custom SkillGen Project",
        description: payload.description || tpl?.description || "",
        category: tpl?.category || payload.category,
        difficulty: tpl?.difficulty || payload.difficulty,
        technologies:
          payload.technologies.length > 0
            ? payload.technologies
            : Array.isArray(tpl?.recommended_technologies)
              ? (tpl.recommended_technologies as string[])
              : [],
        skills_targeted:
          payload.skills_targeted.length > 0
            ? payload.skills_targeted
            : Array.isArray(tpl?.required_skills)
              ? (tpl.required_skills as string[])
              : [],
        status: "in_progress",
        progress_percentage: 0.0,
        screenshots: [],
        attached_files: [],
        is_public_portfolio: false,
        verification_status: "unverified",
        project_milestones: {
          create: tplMilestones.map((m, idx) => ({
            title: m.title || `Milestone ${idx + 1}`,
            description: m.description || "",
            order_index: idx,
            is_completed: false,
          })),
        },
      },
      include: projectInclude,
    });

    res.status(201).json(serializeProject(proj));
  })
);

router.get(
  "/my-projects",
  requireAuth,
  asyncHandler(async (req, res) => {
    const projs = await prisma.student_projects.findMany({
      where: { student_user_id: req.user!.id },
      orderBy: { updated_at: "desc" },
      include: projectInclude,
    });
    res.json(projs.map(serializeProject));
  })
);

router.put(
  "/my-projects/:projectId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const proj = await prisma.student_projects.findFirst({
      where: { id: req.params.projectId, student_user_id: req.user!.id },
    });
    if (!proj) throw new HttpError(404, "Project workspace not found");

    const data = parseBody(UpdateProjectSchema, req.body);
    if (data.is_public_portfolio === true && proj.status !== "approved") {
      throw new HttpError(
        400,
        "Only approved projects can be published to your public portfolio"
      );
    }

    const updated = await prisma.student_projects.update({
      where: { id: proj.id },
      data,
      include: projectInclude,
    });
    res.json(serializeProject(updated));
  })
);

router.post(
  "/my-projects/:projectId/milestones/:milestoneId/toggle",
  requireAuth,
  asyncHandler(async (req, res) => {
    const proj = await prisma.student_projects.findFirst({
      where: { id: req.params.projectId, student_user_id: req.user!.id },
    });
    if (!proj) throw new HttpError(404, "Project workspace not found");

    const ms = await prisma.project_milestones.findFirst({
      where: { id: req.params.milestoneId, student_project_id: proj.id },
    });
    if (!ms) throw new HttpError(404, "Milestone not found");

    const nextDone = !ms.is_completed;
    await prisma.project_milestones.update({
      where: { id: ms.id },
      data: {
        is_completed: nextDone,
        completed_at: nextDone ? new Date() : null,
      },
    });

    const allMs = await prisma.project_milestones.findMany({
      where: { student_project_id: proj.id },
    });
    const doneCount = allMs.filter((m) => m.is_completed).length;
    const pct =
      Math.round((doneCount / Math.max(1, allMs.length)) * 1000) / 10;

    const updated = await prisma.student_projects.update({
      where: { id: proj.id },
      data: { progress_percentage: pct },
      include: projectInclude,
    });
    res.json(serializeProject(updated));
  })
);

router.post(
  "/my-projects/:projectId/submit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(SubmitProjectSchema, req.body);
    const proj = await prisma.student_projects.findFirst({
      where: { id: req.params.projectId, student_user_id: req.user!.id },
      include: { _count: { select: { project_submissions: true } } },
    });
    if (!proj) throw new HttpError(404, "Project workspace not found");

    const version = proj._count.project_submissions + 1;
    await prisma.project_submissions.create({
      data: {
        student_project_id: proj.id,
        student_user_id: req.user!.id,
        version_number: version,
        deliverable_notes: payload.deliverable_notes,
        github_url: payload.github_url || proj.github_url,
        live_url: payload.live_url || proj.live_url,
        screenshots:
          payload.screenshots.length > 0
            ? payload.screenshots
            : (proj.screenshots as string[]),
        attached_files:
          payload.attached_files.length > 0
            ? payload.attached_files
            : (proj.attached_files as string[]),
      },
    });

    const updated = await prisma.student_projects.update({
      where: { id: proj.id },
      data: {
        ...(payload.github_url ? { github_url: payload.github_url } : {}),
        ...(payload.live_url ? { live_url: payload.live_url } : {}),
        status: "submitted",
      },
      include: projectInclude,
    });

    await prisma.notifications.create({
      data: {
        user_id: req.user!.id,
        title: `Project Submitted: ${proj.title}`.slice(0, 200),
        message: `Submission v${version} recorded for review.`,
        link_view: "project-studio",
        is_read: false,
      },
    });

    res.status(201).json(serializeProject(updated));
  })
);

router.post(
  "/my-projects/:projectId/ai-assist",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(ProjectAiAssistSchema, req.body);
    const proj = await prisma.student_projects.findFirst({
      where: { id: req.params.projectId, student_user_id: req.user!.id },
    });
    if (!proj) throw new HttpError(404, "Project workspace not found");

    const dailyLimit = settings.PROJECT_AI_DAILY_LIMIT;
    const todayStr = new Date().toISOString().slice(0, 10);
    const usedToday = await prisma.project_ai_usage.count({
      where: { student_user_id: req.user!.id, usage_date: todayStr },
    });
    if (usedToday >= dailyLimit) {
      throw new HttpError(
        429,
        `Daily AI Project Assistant limit (${dailyLimit}) reached. Try again tomorrow.`
      );
    }

    const aiRes = await assistProjectStepAi(
      proj.title,
      Array.isArray(proj.technologies) ? (proj.technologies as string[]) : [],
      payload.mode,
      payload.question,
      payload.code_snippet
    );

    await prisma.project_ai_usage.create({
      data: {
        student_user_id: req.user!.id,
        student_project_id: proj.id,
        assistant_mode: payload.mode,
        prompt_summary: payload.question.slice(0, 250),
        usage_date: todayStr,
      },
    });

    res.json({
      ...aiRes,
      remaining_today: Math.max(0, dailyLimit - usedToday - 1),
      note: "AI Assistant provides guided mentorship; implement and verify your own work.",
    });
  })
);

router.post(
  "/my-projects/:projectId/automated-check",
  requireAuth,
  asyncHandler(async (req, res) => {
    const proj = await prisma.student_projects.findFirst({
      where: { id: req.params.projectId, student_user_id: req.user!.id },
    });
    if (!proj) throw new HttpError(404, "Project workspace not found");

    const hasRepo = Boolean(
      proj.github_url && proj.github_url.toLowerCase().includes("github.com")
    );
    const hasLive = Boolean(proj.live_url);
    const hasNotes = Boolean(proj.notes && proj.notes.trim().length >= 20);
    const msScore = proj.progress_percentage || 0.0;

    const funcScore =
      Math.round(Math.min(100.0, msScore * 0.8 + (hasLive ? 20.0 : 0.0)) * 10) /
      10;
    const codeScore = hasRepo ? 75.0 : 30.0;
    const hasShots =
      Array.isArray(proj.screenshots) && proj.screenshots.length > 0;
    const designScore = hasShots || hasLive ? 75.0 : 45.0;
    const docScore = hasNotes ? 80.0 : 40.0;
    const overall =
      Math.round(
        ((funcScore + codeScore + designScore + docScore) / 4.0) * 10
      ) / 10;

    const suggestions: string[] = [];
    if (!hasRepo) suggestions.push("Attach a valid GitHub repository URL.");
    if (msScore < 100.0) {
      suggestions.push(
        "Complete all project milestones before final submission."
      );
    }
    if (!hasNotes) {
      suggestions.push("Add architectural/implementation notes for reviewers.");
    }

    await prisma.project_reviews.create({
      data: {
        student_project_id: proj.id,
        reviewer_user_id: null,
        reviewer_type: "automated",
        functionality_score: funcScore,
        code_quality_score: codeScore,
        design_score: designScore,
        documentation_score: docScore,
        overall_score: overall,
        feedback:
          "Advisory automated readiness check only — does not substitute for human trainer/institute verification.",
        suggestions:
          suggestions.join(" ") || "Ready for human trainer/institute review.",
        decision: "advisory",
      },
    });

    const updated = await prisma.student_projects.update({
      where: { id: proj.id },
      data: {
        ...(proj.verification_status === "unverified"
          ? { verification_status: "ai_checked" }
          : {}),
      },
      include: projectInclude,
    });
    res.json(serializeProject(updated));
  })
);

router.post(
  "/:projectId/evaluate",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(ProjectEvaluateSchema, req.body);

    let reviewerType: string | null = null;
    if (req.user!.role === "admin" || req.user!.role === "institute") {
      reviewerType = req.user!.role === "institute" ? "institute" : "trainer";
    } else if (req.user!.role === "organization") {
      reviewerType = "organization";
    } else {
      const tr = await prisma.institute_trainers.findFirst({
        where: { user_id: req.user!.id, status: "active" },
      });
      if (tr) reviewerType = "trainer";
    }

    if (!reviewerType) {
      throw new HttpError(
        403,
        "Only authorized trainers, institutes, or admins can evaluate projects"
      );
    }

    const proj = await prisma.student_projects.findUnique({
      where: { id: req.params.projectId },
    });
    if (!proj) throw new HttpError(404, "Student project not found");

    if (reviewerType === "institute") {
      const inst = await prisma.institutes.findUnique({
        where: { user_id: req.user!.id },
      });
      if (inst) {
        const enr = await prisma.batch_enrollments.findFirst({
          where: {
            institute_id: inst.id,
            student_user_id: proj.student_user_id,
            status: "active",
          },
        });
        if (!enr) {
          throw new HttpError(
            403,
            "Student is not enrolled in your institute"
          );
        }
      }
    }

    const overall =
      Math.round(
        ((payload.functionality_score +
          payload.code_quality_score +
          payload.design_score +
          payload.documentation_score) /
          4.0) *
          10
      ) / 10;

    await prisma.project_reviews.create({
      data: {
        student_project_id: proj.id,
        reviewer_user_id: req.user!.id,
        reviewer_type: reviewerType,
        functionality_score: payload.functionality_score,
        code_quality_score: payload.code_quality_score,
        design_score: payload.design_score,
        documentation_score: payload.documentation_score,
        overall_score: overall,
        feedback: payload.feedback,
        suggestions: payload.suggestions ?? null,
        decision: payload.decision,
      },
    });

    const updated = await prisma.student_projects.update({
      where: { id: proj.id },
      data: {
        evaluation_score: overall,
        reviewer_feedback: payload.feedback,
        status: payload.decision,
        ...(payload.decision === "approved"
          ? {
              verification_status: `${reviewerType}_verified`,
              completed_at: new Date(),
            }
          : {}),
      },
      include: projectInclude,
    });

    if (
      payload.decision === "approved" &&
      Array.isArray(proj.skills_targeted) &&
      proj.skills_targeted.length > 0
    ) {
      await recordSkillEvidence({
        studentUserId: proj.student_user_id,
        skillNames: proj.skills_targeted as string[],
        sourceType: "project",
        sourceId: proj.id,
        sourceTitle: `Project: ${proj.title}`,
        scoreAwarded: Math.min(85.0, overall),
        weight: 1.4,
        isVerified: true,
        verifiedByUserId: req.user!.id,
        category: proj.category,
        notes: `Approved (${overall}%): ${payload.feedback.slice(0, 120)}`,
      });
    }

    await prisma.notifications.create({
      data: {
        user_id: proj.student_user_id,
        title: `Project Reviewed: ${proj.title}`.slice(0, 200),
        message: `Your project received ${overall}% (${payload.decision.replace(/_/g, " ")}).`,
        link_view: "project-studio",
        is_read: false,
      },
    });

    res.json(serializeProject(updated));
  })
);

router.get(
  "/portfolio/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [projects, experiences] = await Promise.all([
      prisma.student_projects.findMany({
        where: { student_user_id: req.user!.id, status: "approved" },
        orderBy: { completed_at: "desc" },
        include: projectInclude,
      }),
      prisma.work_experience_records.findMany({
        where: { student_user_id: req.user!.id },
        orderBy: { completion_date: "desc" },
      }),
    ]);
    res.json({
      approved_projects: projects.map(serializeProject),
      verified_experience: experiences,
    });
  })
);

export default router;
