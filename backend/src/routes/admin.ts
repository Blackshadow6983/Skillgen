import type { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";
import { requireAdmin } from "../middleware/auth.js";
import { fastCache } from "../utils/cache.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { hashPassword } from "../utils/security.js";
import { parseBody } from "../middleware/validate.js";
import { buildCareerOut, buildCourseOut, buildUserOut } from "../serializers/index.js";

const router = Router();
router.use(requireAdmin);

const careerInclude = {
  career_categories: true,
  career_skills: true,
  career_qualifications: true,
  career_exams: true,
  career_courses: true,
  career_subjects: true,
  career_related_roles: true,
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[-\s]+/g, "-");
}

const UserRoleUpdateSchema = z.object({
  role: z.enum([
    "student",
    "organization",
    "institute",
    "creator",
    "mentor",
    "admin",
  ]),
});

const VerifyFlagSchema = z.object({
  is_verified: z.boolean(),
});

const CourseModerationSchema = z.object({
  moderation_status: z.enum(["approved", "rejected"]),
});

const ReportResolveSchema = z.object({
  status: z.enum(["resolved", "dismissed"]),
  admin_notes: z.string().optional().nullable(),
});

const AdminCreatorAccountSchema = z.object({
  email: z.string(),
  full_name: z.string().default("Content Creator"),
  password: z.string().optional().nullable(),
  display_name: z.string(),
  bio: z.string().optional().nullable(),
  expertise: z.array(z.string()).default([]),
  qualifications: z.string().optional().nullable(),
});

const CareerCreateSchema = z.object({
  title: z.string().min(1),
  category_id: z.string(),
  description: z.string().min(1),
  sector: z.string().default("Private"),
  work_type: z.string().default("Technical"),
  minimum_education: z.string().default("Bachelor's Degree"),
  demand_level: z.string().default("High"),
  is_government: z.boolean().default(false),
  official_website: z.string().optional().nullable(),
  starting_salary: z.string().default("₹4 - ₹8 LPA"),
  experienced_salary: z.string().default("₹15 - ₹35 LPA"),
  average_salary: z.string().default("₹8 - ₹18 LPA"),
  responsibilities: z.array(z.string()).default([]),
  required_skills: z.array(z.string()).default([]),
  educational_qualifications: z.array(z.string()).default([]),
  eligibility_criteria: z.record(z.unknown()).default({}),
  advantages: z.array(z.string()).default([]),
  challenges: z.array(z.string()).default([]),
  roadmap: z.array(z.record(z.unknown())).default([]),
  future_opportunities: z.array(z.string()).default([]),
  related_professions: z.array(z.string()).default([]),
  exams: z.array(z.record(z.unknown())).default([]),
  courses: z.array(z.record(z.unknown())).default([]),
});

const CareerUpdateSchema = z.object({
  title: z.string().optional(),
  category_id: z.string().optional(),
  description: z.string().optional(),
  sector: z.string().optional(),
  work_type: z.string().optional(),
  minimum_education: z.string().optional(),
  demand_level: z.string().optional(),
  is_government: z.boolean().optional(),
  official_website: z.string().optional().nullable(),
  starting_salary: z.string().optional(),
  experienced_salary: z.string().optional(),
  average_salary: z.string().optional(),
  responsibilities: z.array(z.string()).optional(),
  required_skills: z.array(z.string()).optional(),
  educational_qualifications: z.array(z.string()).optional(),
  eligibility_criteria: z.record(z.unknown()).optional(),
  advantages: z.array(z.string()).optional(),
  challenges: z.array(z.string()).optional(),
  roadmap: z.array(z.record(z.unknown())).optional(),
  future_opportunities: z.array(z.string()).optional(),
  related_professions: z.array(z.string()).optional(),
  exams: z.array(z.record(z.unknown())).optional(),
  courses: z.array(z.record(z.unknown())).optional(),
});

const CategoryCreateSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional().nullable(),
  icon: z.string().optional().default("Briefcase"),
});

const CategoryUpdateSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional().nullable(),
  icon: z.string().optional().nullable(),
});

const AssessmentQuestionSchema = z.object({
  category: z.string().min(2).max(100),
  question_text: z.string().min(5),
  question_type: z.string().default("multiple_choice"),
  weight: z.number().min(0.1).max(10).default(1.0),
  riasec_dimension: z
    .enum([
      "Realistic",
      "Investigative",
      "Artistic",
      "Social",
      "Enterprising",
      "Conventional",
    ])
    .optional()
    .nullable(),
  target_group: z.string().default("all"),
  order_index: z.number().int().min(1).default(1),
  options: z.array(z.record(z.unknown())).min(2),
  is_active: z.boolean().default(true),
});

const GuidanceQuizQuestionSchema = z.object({
  track: z.string().min(2).max(64),
  target_group: z.enum(["school", "engineering"]).default("engineering"),
  difficulty: z.enum(["Beginner", "Intermediate"]).default("Beginner"),
  question_text: z.string().min(5),
  options: z.array(z.string()).min(2),
  correct_index: z.number().int().min(0),
  explanation: z.string().optional().nullable(),
  time_limit_seconds: z.number().int().min(15).max(300).default(60),
  is_active: z.boolean().default(true),
});

const AdminCourseSchema = z.object({
  provider_id: z.string().min(1),
  title: z.string().min(2).max(200),
  description: z.string().min(5),
  official_url: z.string().url(),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]).default("Beginner"),
  duration: z.string().optional().default("Self-Paced"),
  is_free: z.boolean().default(true),
  price_info: z.string().optional().nullable(),
  certificate_available: z.boolean().default(true),
  course_type: z.string().optional().default("Industry Certification"),
  skills: z.array(z.string()).default([]),
  related_careers: z.array(z.string()).default([]),
  rating: z.string().optional().default("4.8"),
  enrollment_count: z.string().optional().default("10k+"),
});

const ScoringWeightsUpdateSchema = z.object({
  riasec_weight: z.number().min(0).max(1),
  aptitude_weight: z.number().min(0).max(1),
  skill_weight: z.number().min(0).max(1),
});

router.get(
  "/analytics",
  asyncHandler(async (_req, res) => {
    const [
      totalUsers,
      totalCareers,
      totalSubjects,
      totalCourses,
      totalCommunities,
      totalHackathons,
      totalDeployments,
      totalMentors,
    ] = await Promise.all([
      prisma.users.count(),
      prisma.careers.count(),
      prisma.academic_subjects.count(),
      prisma.courses.count(),
      prisma.communities.count(),
      prisma.hackathons.count(),
      prisma.deployments.count(),
      prisma.mentorship_profiles.count(),
    ]);

    res.json({
      total_users: totalUsers,
      total_careers: totalCareers,
      total_subjects: totalSubjects,
      total_courses: totalCourses,
      total_communities: totalCommunities,
      total_hackathons: totalHackathons,
      total_deployments: totalDeployments,
      total_mentors: totalMentors,
    });
  })
);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    const role = req.query.role as string | undefined;

    const users = await prisma.users.findMany({
      where: {
        ...(role ? { role } : {}),
        ...(search ? { email: { contains: search, mode: "insensitive" } } : {}),
      },
      take: 50,
      include: {
        user_profiles: true,
        user_education: true,
        user_purposes: true,
        organizations: true,
        institutes: true,
        user_roles: true,
      },
    });
    res.json(users.map((u) => buildUserOut(u, true)));
  })
);

router.put(
  "/users/:userId/role",
  asyncHandler(async (req, res) => {
    const data = parseBody(UserRoleUpdateSchema, req.body);
    const user = await prisma.users.findUnique({
      where: { id: req.params.userId },
    });
    if (!user) throw new HttpError(404, "User not found.");

    await prisma.users.update({
      where: { id: user.id },
      data: { role: data.role },
    });
    res.json({
      status: "success",
      user_id: req.params.userId,
      new_role: data.role,
    });
  })
);

router.put(
  "/mentors/:mentorId/verify",
  asyncHandler(async (req, res) => {
    const data = parseBody(VerifyFlagSchema, req.body);
    const mentor = await prisma.mentorship_profiles.findUnique({
      where: { id: req.params.mentorId },
    });
    if (!mentor) throw new HttpError(404, "Mentor not found.");

    await prisma.mentorship_profiles.update({
      where: { id: mentor.id },
      data: { is_verified: data.is_verified },
    });
    res.json({
      status: "success",
      mentor_id: req.params.mentorId,
      is_verified: data.is_verified,
    });
  })
);

router.get(
  "/organizations",
  asyncHandler(async (_req, res) => {
    const orgs = await prisma.organizations.findMany({
      orderBy: { created_at: "desc" },
    });
    res.json(
      orgs.map((o) => ({
        id: o.id,
        user_id: o.user_id,
        company_name: o.company_name,
        industry: o.industry,
        website: o.website,
        company_size: o.company_size,
        location: o.location,
        is_verified: o.is_verified,
        verification_status: o.verification_status,
        created_at: o.created_at,
      }))
    );
  })
);

router.put(
  "/organizations/:orgId/verify",
  asyncHandler(async (req, res) => {
    const data = parseBody(VerifyFlagSchema, req.body);
    const org = await prisma.organizations.findUnique({
      where: { id: req.params.orgId },
    });
    if (!org) throw new HttpError(404, "Organization not found.");

    const verStatus = data.is_verified ? "verified" : "rejected";
    await prisma.$transaction([
      prisma.organizations.update({
        where: { id: org.id },
        data: { is_verified: data.is_verified, verification_status: verStatus },
      }),
      prisma.admin_audit_logs.create({
        data: {
          admin_user_id: req.user!.id,
          action: "verify_organization",
          target_type: "organization",
          target_id: org.id,
          details: `status=${verStatus}`,
        },
      }),
    ]);

    res.json({
      status: "success",
      organization_id: org.id,
      is_verified: data.is_verified,
      verification_status: verStatus,
    });
  })
);

router.get(
  "/institutes",
  asyncHandler(async (_req, res) => {
    const insts = await prisma.institutes.findMany({
      orderBy: { created_at: "desc" },
    });
    res.json(
      insts.map((i) => ({
        id: i.id,
        user_id: i.user_id,
        institute_name: i.institute_name,
        institute_type: i.institute_type,
        accreditation: i.accreditation,
        city_state: i.city_state,
        website: i.website,
        is_verified: i.is_verified,
        verification_status: i.verification_status,
        created_at: i.created_at,
      }))
    );
  })
);

router.put(
  "/institutes/:instId/verify",
  asyncHandler(async (req, res) => {
    const data = parseBody(VerifyFlagSchema, req.body);
    const inst = await prisma.institutes.findUnique({
      where: { id: req.params.instId },
    });
    if (!inst) throw new HttpError(404, "Institute not found.");

    const verStatus = data.is_verified ? "verified" : "rejected";
    await prisma.institutes.update({
      where: { id: inst.id },
      data: { is_verified: data.is_verified, verification_status: verStatus },
    });
    res.json({
      status: "success",
      institute_id: inst.id,
      is_verified: data.is_verified,
      verification_status: verStatus,
    });
  })
);

router.get(
  "/creators",
  asyncHandler(async (_req, res) => {
    const creators = await prisma.creator_profiles.findMany({
      orderBy: { created_at: "desc" },
    });
    res.json(
      creators.map((c) => ({
        id: c.id,
        user_id: c.user_id,
        display_name: c.display_name,
        expertise: Array.isArray(c.expertise) ? c.expertise : [],
        is_verified: c.is_verified,
        verification_status: c.verification_status,
        quality_score: c.quality_score,
        followers_count: c.followers_count,
        created_at: c.created_at,
      }))
    );
  })
);

router.post(
  "/creators/accounts",
  asyncHandler(async (req, res) => {
    const data = parseBody(AdminCreatorAccountSchema, req.body);
    const emailNorm = data.email.trim().toLowerCase();
    let user = await prisma.users.findUnique({ where: { email: emailNorm } });

    if (!user) {
      if (!data.password || data.password.length < 8) {
        throw new HttpError(
          400,
          "Password (min 8 chars) is required when creating a new Content Creator account."
        );
      }
      const hashedPassword = await hashPassword(data.password);
      user = await prisma.users.create({
        data: {
          email: emailNorm,
          hashed_password: hashedPassword,
          is_verified: true,
          is_new_user: false,
          is_onboarded: true,
          role: "content_creator",
          is_active: true,
          user_profiles: {
            create: {
              full_name: data.full_name,
              avatar_url: `https://api.dicebear.com/7.x/bottts/svg?seed=${emailNorm}`,
              reputation_points: 10,
              reputation_level: "Newcomer",
            },
          },
        },
      });
    }

    const existingRole = await prisma.user_roles.findFirst({
      where: { user_id: user.id, role: "content_creator" },
    });
    if (!existingRole) {
      await prisma.user_roles.create({
        data: { user_id: user.id, role: "content_creator" },
      });
    }

    let cp = await prisma.creator_profiles.findUnique({
      where: { user_id: user.id },
    });
    if (!cp) {
      cp = await prisma.creator_profiles.create({
        data: {
          user_id: user.id,
          display_name: data.display_name,
          bio: data.bio ?? null,
          expertise: data.expertise,
          skills: [],
          social_links: {},
          qualifications: data.qualifications ?? null,
          is_verified: true,
          verification_status: "verified",
          quality_score: 0,
          followers_count: 0,
        },
      });
    } else {
      cp = await prisma.creator_profiles.update({
        where: { id: cp.id },
        data: {
          display_name: data.display_name || cp.display_name,
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.expertise.length > 0 ? { expertise: data.expertise } : {}),
          ...(data.qualifications !== undefined
            ? { qualifications: data.qualifications }
            : {}),
          is_verified: true,
          verification_status: "verified",
        },
      });
    }

    await prisma.admin_audit_logs.create({
      data: {
        admin_user_id: req.user!.id,
        action: "create_or_assign_creator",
        target_type: "creator",
        target_id: cp.id,
        details: `email=${emailNorm}`,
      },
    });

    res.status(201).json({
      creator_id: cp.id,
      user_id: user.id,
      email: user.email,
      primary_role: user.role,
      display_name: cp.display_name,
      is_verified: cp.is_verified,
    });
  })
);

router.put(
  "/creators/:creatorId/verify",
  asyncHandler(async (req, res) => {
    const data = parseBody(VerifyFlagSchema, req.body);
    const c = await prisma.creator_profiles.findUnique({
      where: { id: req.params.creatorId },
    });
    if (!c) throw new HttpError(404, "Creator not found.");

    const verStatus = data.is_verified ? "verified" : "rejected";
    await prisma.creator_profiles.update({
      where: { id: c.id },
      data: { is_verified: data.is_verified, verification_status: verStatus },
    });

    const existingRole = await prisma.user_roles.findFirst({
      where: { user_id: c.user_id, role: "content_creator" },
    });
    if (data.is_verified && !existingRole) {
      await prisma.user_roles.create({
        data: { user_id: c.user_id, role: "content_creator" },
      });
    } else if (!data.is_verified && existingRole) {
      await prisma.user_roles.delete({ where: { id: existingRole.id } });
    }

    await prisma.$transaction([
      prisma.admin_audit_logs.create({
        data: {
          admin_user_id: req.user!.id,
          action: "verify_creator",
          target_type: "creator",
          target_id: c.id,
          details: `status=${verStatus}`,
        },
      }),
      prisma.notifications.create({
        data: {
          user_id: c.user_id,
          title: "Creator Verification Update",
          message: `Your Content Creator application was ${verStatus}.`,
          link_view: data.is_verified ? "cc-overview" : "creators-discover",
          is_read: false,
        },
      }),
    ]);

    res.json({
      id: c.id,
      is_verified: data.is_verified,
      verification_status: verStatus,
    });
  })
);

router.get(
  "/learning-courses",
  asyncHandler(async (_req, res) => {
    const courses = await prisma.learning_courses.findMany({
      orderBy: { created_at: "desc" },
      include: { creator_profiles: true },
    });
    res.json(
      courses.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        difficulty: c.difficulty,
        moderation_status: c.moderation_status,
        is_published: c.is_published,
        avg_rating: c.avg_rating,
        enrollment_count: c.enrollment_count,
        creator_name: c.creator_profiles?.display_name || "Unknown",
      }))
    );
  })
);

router.put(
  "/learning-courses/:courseId/moderate",
  asyncHandler(async (req, res) => {
    const data = parseBody(CourseModerationSchema, req.body);
    const c = await prisma.learning_courses.findUnique({
      where: { id: req.params.courseId },
      include: { creator_profiles: true },
    });
    if (!c) throw new HttpError(404, "Course not found.");

    const isPublished = data.moderation_status === "approved";
    await prisma.learning_courses.update({
      where: { id: c.id },
      data: {
        moderation_status: data.moderation_status,
        is_published: isPublished,
      },
    });
    if (c.creator_profiles) {
      await prisma.notifications.create({
        data: {
          user_id: c.creator_profiles.user_id,
          title: "Course Moderation Update",
          message: `Your course '${c.title}' has been ${data.moderation_status}.`,
          link_view: "creator-hub",
          is_read: false,
        },
      });
    }
    res.json({
      id: c.id,
      moderation_status: data.moderation_status,
      is_published: isPublished,
    });
  })
);

router.get(
  "/reports",
  asyncHandler(async (_req, res) => {
    const reports = await prisma.content_reports.findMany({
      orderBy: { created_at: "desc" },
    });
    res.json(
      reports.map((r) => ({
        id: r.id,
        target_type: r.target_type,
        target_id: r.target_id,
        reason: r.reason,
        status: r.status,
        admin_notes: r.admin_notes,
        created_at: r.created_at,
      }))
    );
  })
);

router.put(
  "/reports/:reportId/resolve",
  asyncHandler(async (req, res) => {
    const data = parseBody(ReportResolveSchema, req.body);
    const r = await prisma.content_reports.findUnique({
      where: { id: req.params.reportId },
    });
    if (!r) throw new HttpError(404, "Report not found.");

    await prisma.content_reports.update({
      where: { id: r.id },
      data: { status: data.status, admin_notes: data.admin_notes ?? null },
    });

    if (data.status === "resolved" && r.target_type === "course") {
      await prisma.learning_courses.updateMany({
        where: { id: r.target_id },
        data: { is_published: false, moderation_status: "rejected" },
      });
    }
    res.json({ id: r.id, status: data.status });
  })
);

router.get(
  "/org-reports",
  asyncHandler(async (_req, res) => {
    const reports = await prisma.organization_reports.findMany({
      orderBy: { created_at: "desc" },
      include: { organizations: true },
    });
    res.json(
      reports.map((r) => ({
        id: r.id,
        organization_id: r.organization_id,
        company_name: r.organizations?.company_name || "Organization",
        assignment_id: r.assignment_id,
        reason_category: r.reason_category,
        details: r.details,
        status: r.status,
        admin_notes: r.admin_notes,
        created_at: r.created_at,
      }))
    );
  })
);

router.put(
  "/org-reports/:reportId/moderate",
  asyncHandler(async (req, res) => {
    const action = req.query.action as string;
    if (
      !["suspend_assignment", "suspend_organization", "dismiss"].includes(
        action
      )
    ) {
      throw new HttpError(422, "Invalid action query parameter");
    }
    const adminNotes = (req.query.admin_notes as string) || null;
    const rep = await prisma.organization_reports.findUnique({
      where: { id: req.params.reportId },
    });
    if (!rep) throw new HttpError(404, "Organization report not found");

    let nextStatus = "dismissed";
    if (action === "suspend_assignment" && rep.assignment_id) {
      await prisma.micro_assignments.updateMany({
        where: { id: rep.assignment_id },
        data: { status: "suspended" },
      });
      nextStatus = "resolved";
    } else if (action === "suspend_organization") {
      await prisma.$transaction([
        prisma.organizations.updateMany({
          where: { id: rep.organization_id },
          data: { is_verified: false, verification_status: "suspended" },
        }),
        prisma.micro_assignments.updateMany({
          where: { organization_id: rep.organization_id },
          data: { status: "suspended" },
        }),
      ]);
      nextStatus = "resolved";
    }

    await prisma.$transaction([
      prisma.organization_reports.update({
        where: { id: rep.id },
        data: {
          status: nextStatus,
          admin_notes: adminNotes,
          resolved_at: new Date(),
        },
      }),
      prisma.admin_audit_logs.create({
        data: {
          admin_user_id: req.user!.id,
          action: `moderate_org_report:${action}`,
          target_type: "organization_report",
          target_id: rep.id,
          details: adminNotes,
        },
      }),
    ]);

    res.json({ id: rep.id, status: nextStatus, action });
  })
);

router.get(
  "/careers",
  asyncHandler(async (req, res) => {
    const search = req.query.search as string | undefined;
    const categoryId = req.query.category_id as string | undefined;
    const sector = req.query.sector as string | undefined;

    const careers = await prisma.careers.findMany({
      where: {
        ...(categoryId ? { category_id: categoryId } : {}),
        ...(sector ? { sector } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { description: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { title: "asc" },
      include: careerInclude,
    });
    res.json(careers.map(buildCareerOut));
  })
);

router.post(
  "/careers",
  asyncHandler(async (req, res) => {
    const data = parseBody(CareerCreateSchema, req.body);
    const existing = await prisma.careers.findUnique({
      where: { title: data.title },
    });
    if (existing) {
      throw new HttpError(400, "A career with this title already exists.");
    }

    const career = await prisma.careers.create({
      data: {
        title: data.title,
        slug: slugify(data.title),
        category_id: data.category_id,
        description: data.description,
        sector: data.sector,
        work_type: data.work_type,
        minimum_education: data.minimum_education,
        demand_level: data.demand_level,
        is_government: data.is_government,
        official_website: data.official_website ?? null,
        starting_salary: data.starting_salary,
        experienced_salary: data.experienced_salary,
        average_salary: data.average_salary,
        responsibilities: data.responsibilities,
        required_skills: data.required_skills,
        educational_qualifications: data.educational_qualifications,
        eligibility_criteria: data.eligibility_criteria as Prisma.InputJsonValue,
        advantages: data.advantages,
        challenges: data.challenges,
        roadmap: data.roadmap as Prisma.InputJsonValue,
        future_opportunities: data.future_opportunities,
        related_professions: data.related_professions,
        career_exams: {
          create: data.exams.map((ex) => ({
            exam_name: String(ex.exam_name || "Entrance Exam"),
            conducting_body: ex.conducting_body
              ? String(ex.conducting_body)
              : null,
            exam_level: String(ex.exam_level || "National"),
            official_url: ex.official_url ? String(ex.official_url) : null,
          })),
        },
        career_courses: {
          create: data.courses.map((crs) => ({
            course_title: String(crs.course_title || "Certified Course"),
            provider: String(crs.provider || "NPTEL"),
            url: crs.url ? String(crs.url) : null,
          })),
        },
        career_skills: {
          create: data.required_skills.map((sk) => ({
            skill_name: sk,
            skill_type: data.work_type === "Technical" ? "Technical" : "Core",
          })),
        },
      },
      include: careerInclude,
    });

    fastCache.clear();
    res.status(201).json(buildCareerOut(career));
  })
);

router.put(
  "/careers/:careerId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.careers.findUnique({
      where: { id: req.params.careerId },
    });
    if (!existing) throw new HttpError(404, "Career not found.");

    const data = parseBody(CareerUpdateSchema, req.body);

    await prisma.$transaction(async (tx) => {
      if (data.required_skills !== undefined) {
        await tx.career_skills.deleteMany({
          where: { career_id: existing.id },
        });
        if (data.required_skills.length > 0) {
          await tx.career_skills.createMany({
            data: data.required_skills.map((sk) => ({
              career_id: existing.id,
              skill_name: sk,
              skill_type: "Core",
            })),
          });
        }
      }

      if (data.exams !== undefined) {
        await tx.career_exams.deleteMany({
          where: { career_id: existing.id },
        });
        if (data.exams.length > 0) {
          await tx.career_exams.createMany({
            data: data.exams.map((ex) => ({
              career_id: existing.id,
              exam_name: String(ex.exam_name || "Entrance Exam"),
              conducting_body: ex.conducting_body
                ? String(ex.conducting_body)
                : null,
              exam_level: String(ex.exam_level || "National"),
              official_url: ex.official_url ? String(ex.official_url) : null,
            })),
          });
        }
      }

      const { exams: _e, courses: _c, eligibility_criteria: _ec, roadmap: _rm, ...scalarData } = data;
      await tx.careers.update({
        where: { id: existing.id },
        data: {
          ...(scalarData as Prisma.careersUncheckedUpdateInput),
          ...(data.title !== undefined ? { slug: slugify(data.title) } : {}),
          ...(data.eligibility_criteria !== undefined
            ? {
                eligibility_criteria:
                  data.eligibility_criteria as Prisma.InputJsonValue,
              }
            : {}),
          ...(data.roadmap !== undefined
            ? { roadmap: data.roadmap as Prisma.InputJsonValue }
            : {}),
        },
      });
    });

    const updated = await prisma.careers.findUnique({
      where: { id: existing.id },
      include: careerInclude,
    });
    fastCache.clear();
    res.json(buildCareerOut(updated!));
  })
);

router.delete(
  "/careers/:careerId",
  asyncHandler(async (req, res) => {
    const career = await prisma.careers.findUnique({
      where: { id: req.params.careerId },
    });
    if (!career) throw new HttpError(404, "Career not found.");
    const title = career.title;
    await prisma.careers.delete({ where: { id: career.id } });
    fastCache.clear();
    res.json({
      status: "success",
      message: `Career '${title}' successfully deleted.`,
    });
  })
);

router.post(
  "/categories",
  asyncHandler(async (req, res) => {
    const data = parseBody(CategoryCreateSchema, req.body);
    const existing = await prisma.career_categories.findUnique({
      where: { name: data.name },
    });
    if (existing) throw new HttpError(400, "Category already exists.");

    const cat = await prisma.career_categories.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        icon: data.icon || "Briefcase",
      },
    });
    fastCache.clear();
    res.status(201).json({
      id: cat.id,
      name: cat.name,
      description: cat.description,
      icon: cat.icon,
      career_count: 0,
    });
  })
);

router.put(
  "/categories/:categoryId",
  asyncHandler(async (req, res) => {
    const cat = await prisma.career_categories.findUnique({
      where: { id: req.params.categoryId },
    });
    if (!cat) throw new HttpError(404, "Category not found.");

    const data = parseBody(CategoryUpdateSchema, req.body);
    const updated = await prisma.career_categories.update({
      where: { id: cat.id },
      data,
      include: { _count: { select: { careers: true } } },
    });
    fastCache.clear();
    res.json({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      icon: updated.icon,
      career_count: updated._count.careers,
    });
  })
);

router.delete(
  "/categories/:categoryId",
  asyncHandler(async (req, res) => {
    const cat = await prisma.career_categories.findUnique({
      where: { id: req.params.categoryId },
      include: { _count: { select: { careers: true } } },
    });
    if (!cat) throw new HttpError(404, "Category not found.");

    if (cat._count.careers > 0) {
      throw new HttpError(
        400,
        `Cannot delete category '${cat.name}' because it contains ${cat._count.careers} careers. Reassign or delete the careers first.`
      );
    }

    const name = cat.name;
    await prisma.career_categories.delete({ where: { id: cat.id } });
    fastCache.clear();
    res.json({ status: "success", message: `Category '${name}' deleted.` });
  })
);

// =============================================================================
// SYNOPSIS P1 ADMIN: QUESTIONS, CURATED COURSES & SCORING WEIGHTS MANAGEMENT
// =============================================================================

router.get(
  "/questions",
  asyncHandler(async (_req, res) => {
    const questions = await prisma.assessment_questions.findMany({
      orderBy: { order_index: "asc" },
    });
    res.json(questions);
  })
);

router.post(
  "/questions",
  asyncHandler(async (req, res) => {
    const data = parseBody(AssessmentQuestionSchema, req.body);
    const created = await prisma.assessment_questions.create({
      data: {
        category: data.category,
        question_text: data.question_text,
        question_type: data.question_type,
        weight: data.weight,
        riasec_dimension: data.riasec_dimension ?? null,
        target_group: data.target_group,
        order_index: data.order_index,
        options: data.options as Prisma.InputJsonValue,
        is_active: data.is_active,
      },
    });
    fastCache.clear();
    res.status(201).json(created);
  })
);

router.put(
  "/questions/:questionId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.assessment_questions.findUnique({
      where: { id: req.params.questionId },
    });
    if (!existing) throw new HttpError(404, "Assessment question not found.");
    const data = parseBody(AssessmentQuestionSchema.partial(), req.body);
    const updated = await prisma.assessment_questions.update({
      where: { id: existing.id },
      data: {
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.question_text !== undefined ? { question_text: data.question_text } : {}),
        ...(data.question_type !== undefined ? { question_type: data.question_type } : {}),
        ...(data.weight !== undefined ? { weight: data.weight } : {}),
        ...(data.riasec_dimension !== undefined ? { riasec_dimension: data.riasec_dimension } : {}),
        ...(data.target_group !== undefined ? { target_group: data.target_group } : {}),
        ...(data.order_index !== undefined ? { order_index: data.order_index } : {}),
        ...(data.options !== undefined ? { options: data.options as Prisma.InputJsonValue } : {}),
        ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
      },
    });
    fastCache.clear();
    res.json(updated);
  })
);

router.delete(
  "/questions/:questionId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.assessment_questions.findUnique({
      where: { id: req.params.questionId },
    });
    if (!existing) throw new HttpError(404, "Assessment question not found.");
    await prisma.assessment_questions.delete({ where: { id: existing.id } });
    fastCache.clear();
    res.json({ status: "success", message: "Assessment question deleted." });
  })
);

router.get(
  "/guidance-questions",
  asyncHandler(async (req, res) => {
    const track = (req.query.track as string) || undefined;
    const rows = await prisma.guidance_quiz_questions.findMany({
      where: track ? { track } : undefined,
      orderBy: [{ track: "asc" }, { created_at: "asc" }],
    });
    res.json(rows);
  })
);

router.post(
  "/guidance-questions",
  asyncHandler(async (req, res) => {
    const data = parseBody(GuidanceQuizQuestionSchema, req.body);
    if (data.correct_index >= data.options.length) {
      throw new HttpError(400, "correct_index must point to an option.");
    }
    const created = await prisma.guidance_quiz_questions.create({
      data: {
        track: data.track,
        target_group: data.target_group,
        difficulty: data.difficulty,
        question_text: data.question_text,
        options: data.options as Prisma.InputJsonValue,
        correct_index: data.correct_index,
        explanation: data.explanation ?? null,
        time_limit_seconds: data.time_limit_seconds,
        is_active: data.is_active,
      },
    });
    res.status(201).json(created);
  })
);

router.put(
  "/guidance-questions/:questionId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.guidance_quiz_questions.findUnique({
      where: { id: req.params.questionId },
    });
    if (!existing) throw new HttpError(404, "Quiz question not found.");
    const data = parseBody(GuidanceQuizQuestionSchema.partial(), req.body);
    const updated = await prisma.guidance_quiz_questions.update({
      where: { id: existing.id },
      data: {
        ...(data.track !== undefined ? { track: data.track } : {}),
        ...(data.target_group !== undefined ? { target_group: data.target_group } : {}),
        ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
        ...(data.question_text !== undefined ? { question_text: data.question_text } : {}),
        ...(data.options !== undefined ? { options: data.options as Prisma.InputJsonValue } : {}),
        ...(data.correct_index !== undefined ? { correct_index: data.correct_index } : {}),
        ...(data.explanation !== undefined ? { explanation: data.explanation } : {}),
        ...(data.time_limit_seconds !== undefined ? { time_limit_seconds: data.time_limit_seconds } : {}),
        ...(data.is_active !== undefined ? { is_active: data.is_active } : {}),
      },
    });
    res.json(updated);
  })
);

router.delete(
  "/guidance-questions/:questionId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.guidance_quiz_questions.findUnique({
      where: { id: req.params.questionId },
    });
    if (!existing) throw new HttpError(404, "Quiz question not found.");
    await prisma.guidance_quiz_questions.delete({ where: { id: existing.id } });
    res.json({ status: "success", message: "Quiz question deleted." });
  })
);

router.get(
  "/courses",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.courses.findMany({
      include: { course_providers: true },
      orderBy: { title: "asc" },
    });
    res.json(rows.map((c) => buildCourseOut(c, new Set<string>())));
  })
);

router.post(
  "/courses",
  asyncHandler(async (req, res) => {
    const data = parseBody(AdminCourseSchema, req.body);
    const provider = await prisma.course_providers.findUnique({
      where: { id: data.provider_id },
    });
    if (!provider) throw new HttpError(404, "Course provider not found.");

    const created = await prisma.courses.create({
      data: {
        provider_id: data.provider_id,
        title: data.title,
        description: data.description,
        official_url: data.official_url,
        difficulty: data.difficulty,
        duration: data.duration,
        is_free: data.is_free,
        price_info: data.price_info ?? (data.is_free ? "Free" : "Paid"),
        certificate_available: data.certificate_available,
        course_type: data.course_type,
        skills: data.skills as Prisma.InputJsonValue,
        related_careers: data.related_careers as Prisma.InputJsonValue,
        rating: data.rating,
        enrollment_count: data.enrollment_count,
        last_verified_at: new Date(),
      },
      include: { course_providers: true },
    });
    fastCache.clear();
    res.status(201).json(buildCourseOut(created, new Set<string>()));
  })
);

router.put(
  "/courses/:courseId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.courses.findUnique({
      where: { id: req.params.courseId },
    });
    if (!existing) throw new HttpError(404, "Course not found.");
    const data = parseBody(AdminCourseSchema.partial(), req.body);
    const updated = await prisma.courses.update({
      where: { id: existing.id },
      data: {
        ...(data.provider_id !== undefined ? { provider_id: data.provider_id } : {}),
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.official_url !== undefined ? { official_url: data.official_url } : {}),
        ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
        ...(data.duration !== undefined ? { duration: data.duration } : {}),
        ...(data.is_free !== undefined ? { is_free: data.is_free } : {}),
        ...(data.price_info !== undefined ? { price_info: data.price_info } : {}),
        ...(data.certificate_available !== undefined ? { certificate_available: data.certificate_available } : {}),
        ...(data.course_type !== undefined ? { course_type: data.course_type } : {}),
        ...(data.skills !== undefined ? { skills: data.skills as Prisma.InputJsonValue } : {}),
        ...(data.related_careers !== undefined ? { related_careers: data.related_careers as Prisma.InputJsonValue } : {}),
        last_verified_at: new Date(),
      },
      include: { course_providers: true },
    });
    fastCache.clear();
    res.json(buildCourseOut(updated, new Set<string>()));
  })
);

router.delete(
  "/courses/:courseId",
  asyncHandler(async (req, res) => {
    const existing = await prisma.courses.findUnique({
      where: { id: req.params.courseId },
    });
    if (!existing) throw new HttpError(404, "Course not found.");
    await prisma.courses.delete({ where: { id: existing.id } });
    fastCache.clear();
    res.json({ status: "success", message: `Course '${existing.title}' deleted.` });
  })
);

router.get(
  "/weights",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.guidance_scoring_weights.findMany({
      orderBy: { group_key: "asc" },
    });
    res.json(rows);
  })
);

router.put(
  "/weights/:groupKey",
  asyncHandler(async (req, res) => {
    const groupKey = req.params.groupKey;
    if (!["school", "engineering", "default"].includes(groupKey)) {
      throw new HttpError(400, "groupKey must be school, engineering, or default.");
    }
    const data = parseBody(ScoringWeightsUpdateSchema, req.body);
    const total = data.riasec_weight + data.aptitude_weight + data.skill_weight;
    if (total <= 0) {
      throw new HttpError(400, "Weights must sum to a positive value.");
    }
    const updated = await prisma.guidance_scoring_weights.upsert({
      where: { group_key: groupKey },
      update: {
        riasec_weight: data.riasec_weight,
        aptitude_weight: data.aptitude_weight,
        skill_weight: data.skill_weight,
      },
      create: {
        group_key: groupKey,
        riasec_weight: data.riasec_weight,
        aptitude_weight: data.aptitude_weight,
        skill_weight: data.skill_weight,
      },
    });
    fastCache.clear();
    res.json(updated);
  })
);

export default router;
