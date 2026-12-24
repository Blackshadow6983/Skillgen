import { Router } from "express";
import { z } from "zod";
import {
  requireAdmin,
  requireAuth,
  requireInstitute,
  requireOrganization,
} from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";

const router = Router();

const NotificationPrefSchema = z.object({
  in_app_enabled: z.boolean().optional(),
  email_enabled: z.boolean().optional(),
  categories_muted: z.array(z.string()).optional(),
});

router.get(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const unreadOnly = req.query.unread_only === "true";
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
    const offset = Math.max(0, Number(req.query.offset || 0));

    const where = {
      user_id: req.user!.id,
      ...(unreadOnly ? { is_read: false } : {}),
    };

    const [total, unreadCount, items] = await Promise.all([
      prisma.notifications.count({ where }),
      prisma.notifications.count({
        where: { user_id: req.user!.id, is_read: false },
      }),
      prisma.notifications.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: offset,
        take: limit,
      }),
    ]);

    res.json({
      total,
      unread_count: unreadCount,
      items: items.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        link_view: n.link_view,
        is_read: n.is_read,
        created_at: n.created_at,
      })),
    });
  })
);

router.post(
  "/notifications/:notifId/read",
  requireAuth,
  asyncHandler(async (req, res) => {
    const n = await prisma.notifications.findFirst({
      where: { id: req.params.notifId, user_id: req.user!.id },
    });
    if (!n) throw new HttpError(404, "Notification not found");
    await prisma.notifications.update({
      where: { id: n.id },
      data: { is_read: true },
    });
    res.json({ id: n.id, is_read: true });
  })
);

router.post(
  "/notifications/read-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.notifications.updateMany({
      where: { user_id: req.user!.id, is_read: false },
      data: { is_read: true },
    });
    res.json({ marked_all_read: true });
  })
);

router.delete(
  "/notifications/:notifId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const n = await prisma.notifications.findFirst({
      where: { id: req.params.notifId, user_id: req.user!.id },
    });
    if (!n) throw new HttpError(404, "Notification not found");
    await prisma.notifications.delete({ where: { id: n.id } });
    res.json({ deleted: true });
  })
);

router.get(
  "/notifications/preferences",
  requireAuth,
  asyncHandler(async (req, res) => {
    let pref = await prisma.notification_preferences.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!pref) {
      pref = await prisma.notification_preferences.create({
        data: {
          user_id: req.user!.id,
          in_app_enabled: true,
          email_enabled: true,
          categories_muted: [],
        },
      });
    }
    res.json(pref);
  })
);

router.put(
  "/notifications/preferences",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(NotificationPrefSchema, req.body);
    let pref = await prisma.notification_preferences.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!pref) {
      pref = await prisma.notification_preferences.create({
        data: {
          user_id: req.user!.id,
          in_app_enabled: payload.in_app_enabled ?? true,
          email_enabled: payload.email_enabled ?? true,
          categories_muted: payload.categories_muted ?? [],
        },
      });
    } else {
      pref = await prisma.notification_preferences.update({
        where: { id: pref.id },
        data: payload,
      });
    }
    res.json(pref);
  })
);

router.get(
  "/search",
  requireAuth,
  asyncHandler(async (req, res) => {
    const q = (req.query.q as string) || "";
    if (!q.trim()) throw new HttpError(422, "Search query q is required");
    const category = (req.query.category as string) || "all";
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 5)));
    const term = q.trim().toLowerCase();
    const results: Record<string, unknown[]> = {};

    if (category === "all" || category === "courses") {
      const courses = await prisma.learning_courses.findMany({
        where: { is_published: true },
      });
      results.courses = courses
        .filter(
          (c) =>
            c.title.toLowerCase().includes(term) ||
            (c.description || "").toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((c) => ({
          id: c.id,
          title: c.title,
          category: c.category,
          difficulty: c.difficulty,
          view: "learning",
        }));
    }

    if (category === "all" || category === "creators") {
      const creators = await prisma.creator_profiles.findMany({
        where: { is_verified: true },
      });
      results.creators = creators
        .filter(
          (c) =>
            c.display_name.toLowerCase().includes(term) ||
            (c.bio || "").toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((c) => ({
          id: c.id,
          title: c.display_name,
          category: c.qualifications || "Verified Creator",
          view: "creator-hub",
        }));
    }

    if (category === "all" || category === "skills") {
      const mySkills = await prisma.student_skills.findMany({
        where: { student_user_id: req.user!.id },
      });
      results.skills = mySkills
        .filter((s) => s.skill_name.toLowerCase().includes(term))
        .slice(0, limit)
        .map((s) => ({
          id: s.id,
          title: s.skill_name,
          category: s.proficiency_level,
          view: "skills",
        }));
    }

    if (category === "all" || category === "projects") {
      const tpls = await prisma.project_templates.findMany({
        where: { is_published: true },
      });
      results.projects = tpls
        .filter(
          (p) =>
            p.title.toLowerCase().includes(term) ||
            (p.description || "").toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((p) => ({
          id: p.id,
          title: p.title,
          category: p.category,
          difficulty: p.difficulty,
          view: "project-studio",
        }));
    }

    if (category === "all" || category === "institutes") {
      const insts = await prisma.institutes.findMany({
        where: { is_verified: true },
      });
      results.institutes = insts
        .filter((i) => i.institute_name.toLowerCase().includes(term))
        .slice(0, limit)
        .map((i) => ({
          id: i.id,
          title: i.institute_name,
          category: i.city_state || i.institute_type,
          view: "my-institutes",
        }));
    }

    if (category === "all" || category === "organizations") {
      const orgs = await prisma.organizations.findMany({
        where: { is_verified: true },
      });
      results.organizations = orgs
        .filter((o) => o.company_name.toLowerCase().includes(term))
        .slice(0, limit)
        .map((o) => ({
          id: o.id,
          title: o.company_name,
          category: o.industry || "Organization",
          view: "micro-internships",
        }));
    }

    if (category === "all" || category === "micro_internships") {
      const assigns = await prisma.micro_assignments.findMany({
        where: { status: "open", organizations: { is_verified: true } },
      });
      results.micro_internships = assigns
        .filter(
          (a) =>
            a.title.toLowerCase().includes(term) ||
            (a.description || "").toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((a) => ({
          id: a.id,
          title: a.title,
          category: a.category,
          view: "micro-internships",
        }));
    }

    if (category === "all" || category === "opportunities") {
      const opps = await prisma.employment_opportunities.findMany({
        where: { is_active: true },
      });
      results.opportunities = opps
        .filter(
          (o) =>
            o.title.toLowerCase().includes(term) ||
            o.organization_name.toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((o) => ({
          id: o.id,
          title: o.title,
          category: o.organization_name,
          view: "employment",
        }));
    }

    if (category === "all" || category === "communities") {
      const comms = await prisma.communities.findMany();
      results.communities = comms
        .filter(
          (c) =>
            c.name.toLowerCase().includes(term) ||
            (c.description || "").toLowerCase().includes(term)
        )
        .slice(0, limit)
        .map((c) => ({
          id: c.id,
          title: c.name,
          category: c.category,
          view: "communities",
        }));
    }

    const totalHits = Object.values(results).reduce(
      (sum, arr) => sum + arr.length,
      0
    );
    res.json({ query: q, total_hits: totalHits, results });
  })
);

router.get(
  "/analytics/student",
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.user!.id;
    const [enrs, quizzes, skills, projects, workExp, pf] = await Promise.all([
      prisma.course_enrollments.findMany({ where: { user_id: uid } }),
      prisma.quiz_attempts.findMany({
        where: { user_id: uid },
        orderBy: { submitted_at: "asc" },
      }),
      prisma.student_skills.findMany({ where: { student_user_id: uid } }),
      prisma.student_projects.findMany({ where: { student_user_id: uid } }),
      prisma.work_experience_records.count({
        where: { student_user_id: uid },
      }),
      prisma.student_portfolios.findUnique({
        where: { student_user_id: uid },
      }),
    ]);

    const pfVisits = pf
      ? await prisma.portfolio_analytics.count({
          where: { portfolio_id: pf.id },
        })
      : 0;

    res.json({
      courses_enrolled: enrs.length,
      courses_completed: enrs.filter((e) => e.progress_percentage >= 100.0)
        .length,
      quiz_attempts_count: quizzes.length,
      average_quiz_score:
        quizzes.length > 0
          ? Math.round(
              (quizzes.reduce((s, q) => s + q.percentage, 0) / quizzes.length) *
                10
            ) / 10
          : 0.0,
      quiz_trend: quizzes
        .slice(-10)
        .map((q) => ({ percentage: q.percentage, passed: q.passed })),
      skills_acquired: skills.length,
      projects_completed: projects.filter((p) => p.status === "approved").length,
      assignments_completed: workExp,
      portfolio_visits: pfVisits,
    });
  })
);

router.get(
  "/analytics/institute",
  requireInstitute,
  asyncHandler(async (req, res) => {
    const inst = await prisma.institutes.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!inst) throw new HttpError(404, "Institute not found");

    const [enrs, att, certs, progsCount, batchesCount] = await Promise.all([
      prisma.batch_enrollments.findMany({
        where: { institute_id: inst.id, status: "active" },
      }),
      prisma.attendance_records.findMany({ where: { institute_id: inst.id } }),
      prisma.institute_certificates.count({
        where: { institute_id: inst.id, status: "active" },
      }),
      prisma.institute_programmes.count({ where: { institute_id: inst.id } }),
      prisma.institute_batches.count({ where: { institute_id: inst.id } }),
    ]);

    const distinctStudents = new Set(enrs.map((e) => e.student_user_id)).size;
    const presentCount = att.filter((a) =>
      ["present", "late"].includes(a.status)
    ).length;

    res.json({
      total_enrolled_students: distinctStudents,
      programmes_count: progsCount,
      batches_count: batchesCount,
      attendance_records: att.length,
      attendance_rate:
        att.length > 0
          ? Math.round((presentCount / att.length) * 1000) / 10
          : 0.0,
      certificates_issued: certs,
    });
  })
);

router.get(
  "/analytics/organization",
  requireOrganization,
  asyncHandler(async (req, res) => {
    const org = await prisma.organizations.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!org) throw new HttpError(404, "Organization not found");

    const assigns = await prisma.micro_assignments.findMany({
      where: { organization_id: org.id },
      select: { id: true },
    });
    const aIds = assigns.map((a) => a.id);
    const [apps, subs] =
      aIds.length > 0
        ? await Promise.all([
            prisma.assignment_applications.findMany({
              where: { assignment_id: { in: aIds } },
            }),
            prisma.assignment_submissions.findMany({
              where: { assignment_id: { in: aIds } },
            }),
          ])
        : [[], []];

    const approvedSubs = subs.filter((s) => s.status === "approved");
    const scored = approvedSubs
      .map((s) => s.performance_score)
      .filter((v): v is number => v !== null && v !== undefined);

    res.json({
      assignments_published: assigns.length,
      applications_received: apps.length,
      students_selected: apps.filter((a) => a.status === "selected").length,
      submissions_total: subs.length,
      submission_approval_rate:
        subs.length > 0
          ? Math.round((approvedSubs.length / subs.length) * 1000) / 10
          : 0.0,
      average_evaluation_score:
        scored.length > 0
          ? Math.round(
              (scored.reduce((a, b) => a + b, 0) / scored.length) * 10
            ) / 10
          : 0.0,
    });
  })
);

router.get(
  "/analytics/admin",
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const [
      totalUsers,
      activeStudents,
      verifiedInstitutes,
      verifiedOrgs,
      activeCreators,
      publishedCourses,
      quizAttempts,
      studentProjects,
      microAssignments,
      employmentOpportunities,
      openOrgReports,
    ] = await Promise.all([
      prisma.users.count(),
      prisma.users.count({ where: { role: "student", is_active: true } }),
      prisma.institutes.count({ where: { is_verified: true } }),
      prisma.organizations.count({ where: { is_verified: true } }),
      prisma.creator_profiles.count({ where: { is_verified: true } }),
      prisma.learning_courses.count({ where: { is_published: true } }),
      prisma.quiz_attempts.count(),
      prisma.student_projects.count(),
      prisma.micro_assignments.count(),
      prisma.employment_opportunities.count(),
      prisma.organization_reports.count({ where: { status: "open" } }),
    ]);

    res.json({
      total_users: totalUsers,
      active_students: activeStudents,
      verified_institutes: verifiedInstitutes,
      verified_organizations: verifiedOrgs,
      active_creators: activeCreators,
      published_courses: publishedCourses,
      quiz_attempts: quizAttempts,
      student_projects: studentProjects,
      micro_assignments: microAssignments,
      employment_opportunities: employmentOpportunities,
      open_org_reports: openOrgReports,
    });
  })
);

router.get(
  "/admin/audit-logs",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit || 50)));
    const logs = await prisma.admin_audit_logs.findMany({
      orderBy: { created_at: "desc" },
      take: limit,
    });
    res.json(logs);
  })
);

export default router;
