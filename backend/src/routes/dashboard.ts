import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { buildUserOut } from "../serializers/index.js";

const router = Router();

router.get(
  "/overview",
  requireAuth,
  asyncHandler(async (req, res) => {
    const uid = req.user!.id;
    const fullUser = await prisma.users.findUnique({
      where: { id: uid },
      include: {
        user_profiles: true,
        user_education: true,
        user_purposes: true,
        organizations: true,
        institutes: true,
        user_roles: true,
      },
    });
    if (!fullUser) throw new HttpError(401, "User not found");

    let completionPoints = 20;
    if (fullUser.user_profiles?.full_name) completionPoints += 20;
    if (fullUser.user_profiles?.bio) completionPoints += 15;
    if (fullUser.user_education?.current_education) completionPoints += 25;
    if (fullUser.user_purposes && fullUser.user_purposes.length > 0) {
      completionPoints += 20;
    }
    const profileCompletion = Math.min(100, completionPoints);

    const [
      recs,
      subjects,
      allCourses,
      memberships,
      hackathons,
      deployments,
      savedCoursesCount,
      enrolledCourses,
      quizAttempts,
      skills,
      projects,
      appsCount,
      ongoingWs,
      workExpCount,
      certCount,
      cvCount,
      pf,
      roadmapCount,
      recentNotifs,
      unreadNotifCount,
    ] = await Promise.all([
      prisma.career_recommendations.findMany({
        where: { user_id: uid },
        orderBy: { match_percentage: "desc" },
        take: 3,
        include: { careers: { include: { career_categories: true } } },
      }),
      prisma.user_subject_interests.findMany({
        where: { user_id: uid },
        orderBy: { interest_rating: "desc" },
        take: 5,
        include: { academic_subjects: true },
      }),
      prisma.courses.findMany({
        take: 4,
        include: { course_providers: true },
      }),
      prisma.community_members.findMany({
        where: { user_id: uid },
        include: { communities: true },
      }),
      prisma.hackathons.findMany({
        where: { status: "upcoming" },
        orderBy: { start_date: "asc" },
        take: 3,
      }),
      prisma.deployments.findMany({
        where: { user_id: uid },
        orderBy: { created_at: "desc" },
        take: 3,
      }),
      prisma.user_saved_courses.count({ where: { user_id: uid } }),
      prisma.course_enrollments.findMany({ where: { user_id: uid } }),
      prisma.quiz_attempts.findMany({
        where: { user_id: uid },
        orderBy: { submitted_at: "desc" },
        take: 5,
      }),
      prisma.student_skills.findMany({ where: { student_user_id: uid } }),
      prisma.student_projects.findMany({ where: { student_user_id: uid } }),
      prisma.assignment_applications.count({
        where: { student_user_id: uid },
      }),
      prisma.assignment_workspaces.count({
        where: {
          student_user_id: uid,
          status: { in: ["active", "submitted", "revision_requested"] },
        },
      }),
      prisma.work_experience_records.count({
        where: { student_user_id: uid },
      }),
      prisma.institute_certificates.count({
        where: { student_user_id: uid, status: "active" },
      }),
      prisma.student_cvs.count({ where: { student_user_id: uid } }),
      prisma.student_portfolios.findUnique({
        where: { student_user_id: uid },
      }),
      prisma.career_roadmaps.count({ where: { student_user_id: uid } }),
      prisma.notifications.findMany({
        where: { user_id: uid },
        orderBy: { created_at: "desc" },
        take: 5,
      }),
      prisma.notifications.count({
        where: { user_id: uid, is_read: false },
      }),
    ]);

    const completedCourses = enrolledCourses.filter(
      (e) => e.progress_percentage >= 100
    ).length;
    const activeProjects = projects.filter((p) =>
      ["in_progress", "needs_revision"].includes(p.status)
    );
    const approvedProjects = projects.filter((p) => p.status === "approved");

    const nextActions: Array<{
      title: string;
      view: string;
      priority: string;
    }> = [];
    if (enrolledCourses.length === 0) {
      nextActions.push({
        title: "Enrol in your first Interactive Learning course",
        view: "learning",
        priority: "high",
      });
    }
    if (quizAttempts.length === 0) {
      nextActions.push({
        title: "Take a chapter quiz to verify your first skill",
        view: "learning",
        priority: "high",
      });
    }
    if (activeProjects.length > 0) {
      nextActions.push({
        title: `Continue and submit your project: ${activeProjects[0].title}`,
        view: "project-studio",
        priority: "medium",
      });
    } else if (approvedProjects.length === 0) {
      nextActions.push({
        title: "Start a practical project in Project Development Studio",
        view: "project-studio",
        priority: "medium",
      });
    }
    if (workExpCount === 0 && ongoingWs === 0) {
      nextActions.push({
        title: "Apply for a verified Organization Micro-Internship",
        view: "micro-internships",
        priority: "medium",
      });
    }
    if (cvCount === 0) {
      nextActions.push({
        title: "Generate your tailored CV in AI CV Builder",
        view: "cv-portfolio",
        priority: "medium",
      });
    }
    if (!pf || !pf.is_public) {
      nextActions.push({
        title: "Publish your Student Portfolio URL",
        view: "cv-portfolio",
        priority: "low",
      });
    }

    const communitiesOut = memberships.map((m) => ({
      id: m.communities.id,
      name: m.communities.name,
      category: m.communities.category,
      logo_url: m.communities.logo_url,
      role: m.role,
      member_count: m.communities.member_count,
    }));

    const deploymentsOut = deployments.map((d) => ({
      id: d.id,
      project_name: d.project_name,
      framework: d.framework,
      provider: d.provider,
      status: d.status,
      live_url: d.live_url,
    }));

    res.json({
      user: buildUserOut(fullUser),
      profile_completion: profileCompletion,
      recommended_careers: recs.map((r) => ({
        id: r.careers.id,
        title: r.careers.title,
        category: r.careers.career_categories?.name || "Technology",
        match_percentage: r.match_percentage,
        demand_level: r.careers.demand_level,
        average_salary: r.careers.average_salary,
        why_matched: r.why_matched,
        saved: r.saved,
      })),
      favourite_subjects: subjects.map((s) => ({
        id: s.academic_subjects.id,
        name: s.academic_subjects.name,
        code: s.academic_subjects.code,
        category: s.academic_subjects.category,
        rating: s.interest_rating,
      })),
      recommended_courses: allCourses.map((c) => ({
        id: c.id,
        title: c.title,
        provider_name: c.course_providers.name,
        provider_logo: c.course_providers.logo_url,
        difficulty: c.difficulty,
        duration: c.duration,
        is_free: c.is_free,
        certificate_available: c.certificate_available,
        official_url: c.official_url,
      })),
      joined_communities: communitiesOut,
      upcoming_hackathons: hackathons.map((h) => ({
        id: h.id,
        title: h.title,
        organizer: h.organizer,
        mode: h.mode,
        prize_pool: h.prize_pool,
        registration_deadline: h.registration_deadline,
        official_url: h.official_url,
      })),
      active_deployments: deploymentsOut,
      metrics: {
        reputation_points: fullUser.user_profiles?.reputation_points ?? 10,
        reputation_level:
          fullUser.user_profiles?.reputation_level || "Newcomer",
        saved_courses_count: savedCoursesCount,
        communities_count: communitiesOut.length,
        deployments_count: deploymentsOut.length,
      },
      unified: {
        enrolled_courses_count: enrolledCourses.length,
        completed_courses_count: completedCourses,
        recent_quizzes: quizAttempts.map((q) => ({
          quiz_id: q.quiz_id,
          percentage: q.percentage,
          passed: q.passed,
        })),
        skills_count: skills.length,
        verified_skills_count: skills.filter(
          (s) =>
            ["trainer_verified", "institute_verified"].includes(
              s.verification_status
            ) || s.score >= 55
        ).length,
        active_projects_count: activeProjects.length,
        approved_projects_count: approvedProjects.length,
        micro_internship_applications: appsCount,
        ongoing_assignments_count: ongoingWs,
        verified_work_experience_count: workExpCount,
        certificates_count: certCount,
        cv_completed: cvCount > 0,
        portfolio_public: Boolean(pf && pf.is_public),
        roadmaps_count: roadmapCount,
        unread_notifications: unreadNotifCount,
        recent_notifications: recentNotifs.map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          link_view: n.link_view,
          is_read: n.is_read,
          created_at: n.created_at,
        })),
        next_actions: nextActions.slice(0, 5),
      },
    });
  })
);

export default router;
