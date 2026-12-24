import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import type { institute_trainers, institutes } from "@prisma/client";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { parseBody } from "../middleware/validate.js";
import { recordSkillEvidence } from "../services/skillService.js";

const router = Router();

const InstituteProfileUpdateSchema = z.object({
  institute_name: z.string().min(2).max(200).optional(),
  institute_type: z.string().max(100).optional(),
  accreditation: z.string().max(150).optional().nullable(),
  website: z.string().max(255).optional().nullable(),
  city_state: z.string().max(150).optional().nullable(),
  description: z.string().optional().nullable(),
  logo_url: z.string().max(500).optional().nullable(),
  address: z.string().optional().nullable(),
  contact_email: z.string().max(255).optional().nullable(),
  contact_phone: z.string().max(64).optional().nullable(),
  infrastructure_info: z.string().optional().nullable(),
});

const ProgrammeCreateSchema = z.object({
  title: z.string().min(2).max(200),
  code: z.string().max(50).optional().nullable(),
  description: z.string().optional().nullable(),
  duration_weeks: z.number().int().min(1).max(260).default(12),
  eligibility: z.string().optional().nullable(),
  objectives: z.array(z.string()).default([]),
  skills_covered: z.array(z.string()).default([]),
  status: z.enum(["draft", "active", "archived"]).default("active"),
});

const ProgrammeUpdateSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  code: z.string().max(50).optional().nullable(),
  description: z.string().optional().nullable(),
  duration_weeks: z.number().int().min(1).max(260).optional(),
  eligibility: z.string().optional().nullable(),
  objectives: z.array(z.string()).optional(),
  skills_covered: z.array(z.string()).optional(),
  status: z.enum(["draft", "active", "archived"]).optional(),
});

const ProgrammeCourseLinkSchema = z.object({
  course_id: z.string(),
  is_mandatory: z.boolean().default(true),
});

const BatchCreateSchema = z.object({
  programme_id: z.string(),
  batch_name: z.string().min(2).max(150),
  batch_code: z.string().max(50).optional().nullable(),
  schedule_info: z.string().max(255).optional().nullable(),
  max_capacity: z.number().int().min(1).max(1000).default(60),
});

const BatchUpdateSchema = z.object({
  batch_name: z.string().min(2).max(150).optional(),
  schedule_info: z.string().max(255).optional().nullable(),
  max_capacity: z.number().int().min(1).max(1000).optional(),
  status: z.enum(["active", "completed", "archived"]).optional(),
});

const EnrollStudentSchema = z.object({
  student_email: z.string(),
  roll_number: z.string().max(64).optional().nullable(),
});

const TransferStudentSchema = z.object({
  student_user_id: z.string(),
  target_batch_id: z.string(),
});

const InvitationCreateSchema = z.object({
  invitee_email: z.string(),
  invitee_role: z.enum(["student", "trainer"]).default("student"),
  programme_id: z.string().optional().nullable(),
  batch_id: z.string().optional().nullable(),
  roll_number: z.string().max(64).optional().nullable(),
  message: z.string().optional().nullable(),
  expires_in_days: z.number().int().min(1).max(90).default(14),
});

const InvitationRespondSchema = z.object({
  action: z.enum(["accept", "decline"]),
  consent_accepted: z.boolean().default(false),
});

const TrainerCreateSchema = z.object({
  email: z.string(),
  full_name: z.string().min(2).max(150),
  specialization: z.string().max(200).optional().nullable(),
  bio: z.string().optional().nullable(),
});

const TrainerAssignSchema = z.object({
  programme_id: z.string(),
  batch_id: z.string(),
  role_label: z.string().max(80).default("Lead Trainer"),
});

const AttendanceSessionCreateSchema = z.object({
  batch_id: z.string(),
  session_title: z.string().min(2).max(200),
  valid_minutes: z.number().int().min(1).max(180).default(10),
});

const AttendanceScanSchema = z.object({
  qr_token: z.string().min(6),
});

const AttendanceManualSchema = z.object({
  session_id: z.string(),
  student_user_id: z.string(),
  status: z.enum(["present", "late", "absent", "excused"]),
  reason: z.string().min(3).max(500),
});

const AssessmentCreateSchema = z.object({
  programme_id: z.string(),
  batch_id: z.string().optional().nullable(),
  quiz_id: z.string().optional().nullable(),
  title: z.string().min(2).max(200),
  assessment_type: z
    .enum(["quiz", "practical", "project", "exam"])
    .default("practical"),
  description: z.string().optional().nullable(),
  skills_evaluated: z.array(z.string()).default([]),
  max_score: z.number().min(1).max(1000).default(100),
  passing_score: z.number().min(0).max(1000).default(60),
});

const AssessmentSubmitSchema = z.object({
  submission_url: z.string().max(500).optional().nullable(),
  submission_notes: z.string().optional().nullable(),
  quiz_attempt_id: z.string().optional().nullable(),
});

const AssessmentGradeSchema = z.object({
  score: z.number().min(0),
  feedback: z.string().optional().nullable(),
});

const CertificateIssueSchema = z.object({
  programme_id: z.string(),
  batch_id: z.string().optional().nullable(),
  student_user_id: z.string(),
  certificate_title: z.string().min(3).max(255),
  skills_certified: z.array(z.string()).default([]),
  grade_or_score: z.string().max(64).optional().nullable(),
});

const CertificateRevokeSchema = z.object({
  reason: z.string().min(3).max(500),
});

function userName(
  u: { email?: string; user_profiles?: { full_name?: string } | null } | null | undefined,
  fallback = "User"
): string {
  if (!u) return fallback;
  if (u.user_profiles?.full_name) return u.user_profiles.full_name;
  return u.email ? u.email.split("@")[0] : fallback;
}

async function createNotif(
  userId: string | null | undefined,
  notifType: string,
  title: string,
  body: string,
  linkUrl?: string | null
) {
  if (!userId) return;
  await prisma.notifications.create({
    data: {
      user_id: userId,
      title: title.slice(0, 200),
      message: body,
      link_view: linkUrl || notifType,
      is_read: false,
    },
  });
}

async function resolveInstituteActor(
  user: { id: string; role: string; email: string },
  requireManager = false
): Promise<{
  inst: institutes;
  trainer: institute_trainers | null;
  isManager: boolean;
}> {
  if (user.role === "institute" || user.role === "admin") {
    let inst = await prisma.institutes.findUnique({
      where: { user_id: user.id },
    });
    if (!inst && user.role === "institute") {
      const prof = await prisma.user_profiles.findUnique({
        where: { user_id: user.id },
      });
      inst = await prisma.institutes.create({
        data: {
          user_id: user.id,
          institute_name: `${prof?.full_name || "SkillGen"} Institute`,
          institute_type: "College",
          is_verified: false,
          verification_status: "pending",
        },
      });
    }
    if (inst) return { inst, trainer: null, isManager: true };
  }

  if (!requireManager) {
    const trainer = await prisma.institute_trainers.findFirst({
      where: { user_id: user.id, status: "active" },
    });
    if (trainer) {
      const inst = await prisma.institutes.findUnique({
        where: { id: trainer.institute_id },
      });
      if (inst) return { inst, trainer, isManager: false };
    }
  }

  throw new HttpError(
    403,
    "Access denied. Verified institute manager or assigned trainer role required."
  );
}

async function assignedBatchIds(
  trainer: institute_trainers | null
): Promise<string[] | null> {
  if (!trainer) return null;
  const rows = await prisma.trainer_assignments.findMany({
    where: { trainer_id: trainer.id },
    select: { batch_id: true },
  });
  return rows.map((r) => r.batch_id);
}

async function assertBatchAccess(
  instituteId: string,
  trainer: institute_trainers | null,
  batchId: string
) {
  const batch = await prisma.institute_batches.findFirst({
    where: { id: batchId, institute_id: instituteId },
  });
  if (!batch) {
    throw new HttpError(404, "Batch not found in this institute");
  }
  if (trainer) {
    const assigned = await assignedBatchIds(trainer);
    if (!assigned || !assigned.includes(batch.id)) {
      throw new HttpError(403, "Trainer is not assigned to this batch");
    }
  }
  return batch;
}

function csvCell(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// ---------- Profile & Dashboard ----------

router.get(
  "/me",
  requireRoles("institute", "admin"),
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    res.json(inst);
  })
);

router.put(
  "/me",
  requireRoles("institute", "admin"),
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const data = parseBody(InstituteProfileUpdateSchema, req.body);
    const updated = await prisma.institutes.update({
      where: { id: inst.id },
      data,
    });
    res.json(updated);
  })
);

router.get(
  "/dashboard",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const assigned = await assignedBatchIds(trainer);
    const batchFilter =
      !isManager && assigned !== null
        ? { in: assigned.length > 0 ? assigned : ["__none__"] }
        : undefined;

    const [
      programmes,
      batches,
      enrollments,
      totalTrainers,
      allAtt,
      pendingInvites,
      ungradedSubs,
      totalCerts,
    ] = await Promise.all([
      prisma.institute_programmes.findMany({
        where: { institute_id: inst.id },
      }),
      prisma.institute_batches.findMany({
        where: {
          institute_id: inst.id,
          ...(batchFilter ? { id: batchFilter } : {}),
        },
      }),
      prisma.batch_enrollments.findMany({
        where: {
          institute_id: inst.id,
          status: "active",
          ...(batchFilter ? { batch_id: batchFilter } : {}),
        },
      }),
      prisma.institute_trainers.count({
        where: { institute_id: inst.id, status: "active" },
      }),
      prisma.attendance_records.findMany({
        where: {
          institute_id: inst.id,
          ...(batchFilter ? { batch_id: batchFilter } : {}),
        },
      }),
      prisma.institute_invitations.count({
        where: { institute_id: inst.id, status: "pending" },
      }),
      prisma.assessment_submissions.count({
        where: {
          status: "submitted",
          institute_assessments: { institute_id: inst.id },
        },
      }),
      prisma.institute_certificates.count({
        where: { institute_id: inst.id, status: "active" },
      }),
    ]);

    const distinctStudents = [
      ...new Set(enrollments.map((e) => e.student_user_id)),
    ];
    const presentStates = new Set(["present", "late"]);
    const avgAtt =
      allAtt.length > 0
        ? Math.round(
            (allAtt.filter((a) => presentStates.has(a.status)).length /
              allAtt.length) *
              1000
          ) / 10
        : 0.0;

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayAtt = allAtt.filter((a) => a.marked_at >= todayStart);
    const todayRate =
      todayAtt.length > 0
        ? Math.round(
            (todayAtt.filter((a) => presentStates.has(a.status)).length /
              todayAtt.length) *
              1000
          ) / 10
        : 0.0;

    const recentEnrs = [...enrollments]
      .sort((a, b) => b.enrolled_at.getTime() - a.enrolled_at.getTime())
      .slice(0, 5);
    const stuIds = recentEnrs.map((e) => e.student_user_id);
    const stuUsers =
      stuIds.length > 0
        ? await prisma.users.findMany({
            where: { id: { in: stuIds } },
            include: { user_profiles: true },
          })
        : [];
    const usersMap = new Map(stuUsers.map((u) => [u.id, u]));
    const batchesMap = new Map(batches.map((b) => [b.id, b]));

    const recentStudents = recentEnrs.map((e) => {
      const u = usersMap.get(e.student_user_id);
      return {
        student_user_id: e.student_user_id,
        full_name: userName(u, "Student"),
        email: u?.email || "",
        roll_number: e.roll_number,
        batch_name: batchesMap.get(e.batch_id)?.batch_name || "",
        enrolled_at: e.enrolled_at,
      };
    });

    const activeCerts = await prisma.institute_certificates.findMany({
      where: { institute_id: inst.id, status: "active" },
      select: { programme_id: true },
    });
    const certsByProg = new Map<string, number>();
    for (const c of activeCerts) {
      certsByProg.set(c.programme_id, (certsByProg.get(c.programme_id) || 0) + 1);
    }

    const programmeStats = programmes.map((p) => ({
      programme_id: p.id,
      title: p.title,
      status: p.status,
      batch_count: batches.filter((b) => b.programme_id === p.id).length,
      enrolled_count: enrollments.filter((e) => e.programme_id === p.id).length,
      certified_count: certsByProg.get(p.id) || 0,
    }));

    const pendingCorrections =
      distinctStudents.length > 0
        ? await prisma.skill_correction_requests.count({
            where: {
              student_user_id: { in: distinctStudents },
              status: "pending",
            },
          })
        : 0;

    res.json({
      institute_name: inst.institute_name,
      institute_type: inst.institute_type,
      is_verified: inst.is_verified,
      verification_status: inst.verification_status,
      actor_role: isManager ? "manager" : "trainer",
      stats: {
        enrolled_students: distinctStudents.length,
        active_programmes: programmes.filter((p) => p.status === "active")
          .length,
        total_trainers: totalTrainers,
        batches: batches.filter((b) => b.status === "active").length,
      },
      metrics: {
        total_students: distinctStudents.length,
        active_programmes: programmes.filter((p) => p.status === "active")
          .length,
        total_trainers: totalTrainers,
        current_batches: batches.filter((b) => b.status === "active").length,
        todays_attendance_rate: todayRate,
        average_attendance_rate: avgAtt,
        certificates_issued: totalCerts,
      },
      programme_completion_stats: programmeStats,
      recent_students: recentStudents,
      pending_activities: {
        pending_invitations: pendingInvites,
        ungraded_submissions: ungradedSubs,
        pending_skill_corrections: pendingCorrections,
      },
    });
  })
);

// ---------- Programmes & Courses ----------

router.get(
  "/programmes",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    let progs = await prisma.institute_programmes.findMany({
      where: { institute_id: inst.id },
      orderBy: { created_at: "desc" },
      include: {
        _count: { select: { institute_batches: true } },
        programme_courses: true,
      },
    });

    if (!isManager && trainer) {
      const assignedRows = await prisma.trainer_assignments.findMany({
        where: { trainer_id: trainer.id },
        select: { programme_id: true },
      });
      const assignedSet = new Set(assignedRows.map((r) => r.programme_id));
      progs = progs.filter((p) => assignedSet.has(p.id));
    }

    const allCourseIds = [
      ...new Set(
        progs.flatMap((p) => p.programme_courses.map((pc) => pc.course_id))
      ),
    ];
    const courses =
      allCourseIds.length > 0
        ? await prisma.learning_courses.findMany({
            where: { id: { in: allCourseIds } },
          })
        : [];
    const courseMap = new Map(courses.map((c) => [c.id, c]));

    res.json(
      progs.map((p) => ({
        id: p.id,
        institute_id: p.institute_id,
        title: p.title,
        code: p.code,
        description: p.description,
        duration_weeks: p.duration_weeks,
        eligibility: p.eligibility,
        objectives: p.objectives,
        skills_covered: p.skills_covered,
        status: p.status,
        batch_count: p._count.institute_batches,
        courses: p.programme_courses
          .map((pc) => courseMap.get(pc.course_id))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => ({ id: c.id, title: c.title, level: c.difficulty })),
        created_at: p.created_at,
      }))
    );
  })
);

router.post(
  "/programmes",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(ProgrammeCreateSchema, req.body);
    const prog = await prisma.institute_programmes.create({
      data: { institute_id: inst.id, ...payload },
    });
    res.status(201).json(prog);
  })
);

router.put(
  "/programmes/:programmeId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const prog = await prisma.institute_programmes.findFirst({
      where: { id: req.params.programmeId, institute_id: inst.id },
    });
    if (!prog) throw new HttpError(404, "Programme not found");
    const payload = parseBody(ProgrammeUpdateSchema, req.body);
    const updated = await prisma.institute_programmes.update({
      where: { id: prog.id },
      data: payload,
    });
    res.json(updated);
  })
);

router.post(
  "/programmes/:programmeId/courses",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(ProgrammeCourseLinkSchema, req.body);
    const prog = await prisma.institute_programmes.findFirst({
      where: { id: req.params.programmeId, institute_id: inst.id },
    });
    if (!prog) throw new HttpError(404, "Programme not found");

    const course = await prisma.learning_courses.findUnique({
      where: { id: payload.course_id },
    });
    if (!course) throw new HttpError(404, "Course not found");

    const existing = await prisma.programme_courses.findFirst({
      where: { programme_id: prog.id, course_id: payload.course_id },
    });
    if (existing) {
      res.json({ message: "Course already linked", id: existing.id });
      return;
    }

    const link = await prisma.programme_courses.create({
      data: {
        programme_id: prog.id,
        course_id: payload.course_id,
        order_index: 0,
        is_mandatory: payload.is_mandatory,
      },
    });
    res.json({ message: "Course linked to programme", id: link.id });
  })
);

// ---------- Batches & Enrolment ----------

router.get(
  "/batches",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const programmeId = req.query.programme_id as string | undefined;
    const assigned = await assignedBatchIds(trainer);

    const batches = await prisma.institute_batches.findMany({
      where: {
        institute_id: inst.id,
        ...(programmeId ? { programme_id: programmeId } : {}),
        ...(!isManager && assigned !== null
          ? { id: { in: assigned.length > 0 ? assigned : ["__none__"] } }
          : {}),
      },
      orderBy: { created_at: "desc" },
      include: {
        institute_programmes: true,
        batch_enrollments: { where: { status: "active" }, select: { id: true } },
        trainer_assignments: { include: { institute_trainers: true } },
      },
    });

    res.json(
      batches.map((b) => ({
        id: b.id,
        programme_id: b.programme_id,
        programme_title: b.institute_programmes?.title || "",
        batch_name: b.batch_name,
        batch_code: b.batch_code,
        schedule_info: b.schedule_info,
        max_capacity: b.max_capacity,
        enrolled_count: b.batch_enrollments.length,
        trainers: b.trainer_assignments.map(
          (ta) => ta.institute_trainers.full_name
        ),
        status: b.status,
        created_at: b.created_at,
      }))
    );
  })
);

router.post(
  "/batches",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(BatchCreateSchema, req.body);
    const prog = await prisma.institute_programmes.findFirst({
      where: { id: payload.programme_id, institute_id: inst.id },
    });
    if (!prog) {
      throw new HttpError(404, "Programme not found in this institute");
    }

    const batch = await prisma.institute_batches.create({
      data: {
        institute_id: inst.id,
        status: "active",
        ...payload,
      },
    });
    res.status(201).json(batch);
  })
);

router.put(
  "/batches/:batchId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const batch = await prisma.institute_batches.findFirst({
      where: { id: req.params.batchId, institute_id: inst.id },
    });
    if (!batch) throw new HttpError(404, "Batch not found");
    const payload = parseBody(BatchUpdateSchema, req.body);
    const updated = await prisma.institute_batches.update({
      where: { id: batch.id },
      data: payload,
    });
    res.json(updated);
  })
);

router.post(
  "/batches/:batchId/archive",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const batch = await prisma.institute_batches.findFirst({
      where: { id: req.params.batchId, institute_id: inst.id },
    });
    if (!batch) throw new HttpError(404, "Batch not found");
    const updated = await prisma.institute_batches.update({
      where: { id: batch.id },
      data: { status: "archived" },
    });
    res.json({
      message: "Batch archived",
      batch_id: updated.id,
      status: updated.status,
    });
  })
);

router.post(
  "/batches/:batchId/enroll",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(EnrollStudentSchema, req.body);

    const batch = await prisma.institute_batches.findFirst({
      where: { id: req.params.batchId, institute_id: inst.id },
    });
    if (!batch) throw new HttpError(404, "Batch not found");
    if (batch.status !== "active") {
      throw new HttpError(400, "Cannot enrol into an inactive or archived batch");
    }

    const student = await prisma.users.findFirst({
      where: {
        email: { equals: payload.student_email.trim().toLowerCase(), mode: "insensitive" },
      },
    });
    if (!student) {
      throw new HttpError(
        404,
        "No SkillGen user found with that email; send an invitation instead."
      );
    }

    const dupSame = await prisma.batch_enrollments.findFirst({
      where: { batch_id: batch.id, student_user_id: student.id },
    });
    if (dupSame && dupSame.status === "active") {
      throw new HttpError(
        409,
        "Student is already actively enrolled in this batch"
      );
    }

    const dupProg = await prisma.batch_enrollments.findFirst({
      where: {
        programme_id: batch.programme_id,
        student_user_id: student.id,
        status: "active",
      },
    });
    if (dupProg) {
      throw new HttpError(
        409,
        "Student already has an active enrolment in this programme; use transfer instead."
      );
    }

    const currentCount = await prisma.batch_enrollments.count({
      where: { batch_id: batch.id, status: "active" },
    });
    if (currentCount >= batch.max_capacity) {
      throw new HttpError(400, "Batch has reached maximum capacity");
    }

    let enr;
    if (dupSame) {
      enr = await prisma.batch_enrollments.update({
        where: { id: dupSame.id },
        data: {
          status: "active",
          roll_number: payload.roll_number || dupSame.roll_number,
        },
      });
    } else {
      enr = await prisma.batch_enrollments.create({
        data: {
          institute_id: inst.id,
          programme_id: batch.programme_id,
          batch_id: batch.id,
          student_user_id: student.id,
          roll_number: payload.roll_number ?? null,
          status: "active",
          consent_granted: true,
          consent_granted_at: new Date(),
        },
      });
    }

    await createNotif(
      student.id,
      "institute_enrollment",
      `Enrolled in ${batch.batch_name}`,
      `${inst.institute_name} enrolled you in batch ${batch.batch_name}.`
    );

    res.status(201).json(enr);
  })
);

router.post(
  "/batches/:batchId/transfer",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(TransferStudentSchema, req.body);

    const [source, target] = await Promise.all([
      prisma.institute_batches.findFirst({
        where: { id: req.params.batchId, institute_id: inst.id },
      }),
      prisma.institute_batches.findFirst({
        where: { id: payload.target_batch_id, institute_id: inst.id },
      }),
    ]);
    if (!source || !target) {
      throw new HttpError(
        404,
        "Source or target batch not found in this institute"
      );
    }
    if (target.status !== "active") {
      throw new HttpError(400, "Target batch must be active");
    }

    const enr = await prisma.batch_enrollments.findFirst({
      where: {
        batch_id: source.id,
        student_user_id: payload.student_user_id,
        status: "active",
      },
    });
    if (!enr) {
      throw new HttpError(
        404,
        "Active student enrolment not found in source batch"
      );
    }

    const existingTarget = await prisma.batch_enrollments.findFirst({
      where: {
        batch_id: target.id,
        student_user_id: payload.student_user_id,
      },
    });
    if (existingTarget && existingTarget.status === "active") {
      throw new HttpError(409, "Student is already active in target batch");
    }

    await prisma.$transaction(async (tx) => {
      await tx.batch_enrollments.update({
        where: { id: enr.id },
        data: { status: "transferred" },
      });
      if (existingTarget) {
        await tx.batch_enrollments.update({
          where: { id: existingTarget.id },
          data: { status: "active", programme_id: target.programme_id },
        });
      } else {
        await tx.batch_enrollments.create({
          data: {
            institute_id: inst.id,
            programme_id: target.programme_id,
            batch_id: target.id,
            student_user_id: payload.student_user_id,
            roll_number: enr.roll_number,
            status: "active",
            consent_granted: enr.consent_granted,
            consent_granted_at: enr.consent_granted_at,
          },
        });
      }
    });

    await createNotif(
      payload.student_user_id,
      "batch_transfer",
      `Transferred to ${target.batch_name}`,
      `${inst.institute_name} transferred you from ${source.batch_name} to ${target.batch_name}.`
    );

    res.json({
      message: "Student transferred",
      from_batch_id: source.id,
      to_batch_id: target.id,
    });
  })
);

// ---------- Students & Invitations ----------

router.get(
  "/students",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const batchId = req.query.batch_id as string | undefined;
    const programmeId = req.query.programme_id as string | undefined;

    let batchFilter: string | { in: string[] } | undefined;
    if (batchId) {
      await assertBatchAccess(inst.id, trainer, batchId);
      batchFilter = batchId;
    } else if (!isManager && trainer) {
      const assigned = await assignedBatchIds(trainer);
      batchFilter = {
        in: assigned && assigned.length > 0 ? assigned : ["__none__"],
      };
    }

    const enrs = await prisma.batch_enrollments.findMany({
      where: {
        institute_id: inst.id,
        status: "active",
        ...(batchFilter ? { batch_id: batchFilter } : {}),
        ...(programmeId ? { programme_id: programmeId } : {}),
      },
      include: {
        users: { include: { user_profiles: true } },
        institute_programmes: true,
        institute_batches: true,
      },
    });

    const results = [];
    for (const e of enrs) {
      const [attRows, skillCount, certCount, subs] = await Promise.all([
        prisma.attendance_records.findMany({
          where: {
            institute_id: inst.id,
            batch_id: e.batch_id,
            student_user_id: e.student_user_id,
          },
        }),
        prisma.student_skills.count({
          where: { student_user_id: e.student_user_id },
        }),
        prisma.institute_certificates.count({
          where: {
            institute_id: inst.id,
            student_user_id: e.student_user_id,
            status: "active",
          },
        }),
        prisma.assessment_submissions.findMany({
          where: {
            student_user_id: e.student_user_id,
            score: { not: null },
            institute_assessments: { institute_id: inst.id },
          },
        }),
      ]);

      const attPct =
        attRows.length > 0
          ? Math.round(
              (attRows.filter((a) => ["present", "late"].includes(a.status))
                .length /
                attRows.length) *
                1000
            ) / 10
          : 0.0;
      const avgScore =
        subs.length > 0
          ? Math.round(
              (subs.reduce((sum, s) => sum + Number(s.score || 0), 0) /
                subs.length) *
                10
            ) / 10
          : null;

      results.push({
        enrollment_id: e.id,
        student_user_id: e.student_user_id,
        full_name: userName(e.users, "Student"),
        email: e.users?.email || "",
        roll_number: e.roll_number,
        programme_id: e.programme_id,
        programme_title: e.institute_programmes?.title || "",
        batch_id: e.batch_id,
        batch_name: e.institute_batches?.batch_name || "",
        attendance_percentage: attPct,
        average_assessment_score: avgScore,
        skill_count: skillCount,
        certificate_count: certCount,
        consent_granted: e.consent_granted,
        enrolled_at: e.enrolled_at,
      });
    }

    res.json(results);
  })
);

router.get(
  "/invitations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const list = await prisma.institute_invitations.findMany({
      where: { institute_id: inst.id },
      orderBy: { created_at: "desc" },
    });
    res.json(list);
  })
);

router.post(
  "/invitations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(InvitationCreateSchema, req.body);
    const emailNorm = payload.invitee_email.trim().toLowerCase();

    if (payload.batch_id) {
      const batch = await prisma.institute_batches.findFirst({
        where: { id: payload.batch_id, institute_id: inst.id },
      });
      if (!batch) {
        throw new HttpError(404, "Batch not found in this institute");
      }
    }

    const existing = await prisma.institute_invitations.findFirst({
      where: {
        institute_id: inst.id,
        invitee_email: { equals: emailNorm, mode: "insensitive" },
        batch_id: payload.batch_id ?? null,
        status: "pending",
      },
    });
    if (existing) {
      throw new HttpError(
        409,
        "A pending invitation already exists for this email and batch"
      );
    }

    const inv = await prisma.institute_invitations.create({
      data: {
        institute_id: inst.id,
        programme_id: payload.programme_id ?? null,
        batch_id: payload.batch_id ?? null,
        invitee_email: emailNorm,
        invitee_role: payload.invitee_role,
        invite_token: crypto.randomBytes(24).toString("base64url"),
        roll_number: payload.roll_number ?? null,
        message: payload.message ?? null,
        status: "pending",
        consent_text: `I consent to ${inst.institute_name} viewing my academic progress, attendance, assessments, and verified skill records within this programme.`,
        invited_by_user_id: req.user!.id,
        expires_at: new Date(
          Date.now() + payload.expires_in_days * 24 * 60 * 60 * 1000
        ),
      },
    });

    const targetUser = await prisma.users.findFirst({
      where: { email: { equals: emailNorm, mode: "insensitive" } },
    });
    if (targetUser) {
      await createNotif(
        targetUser.id,
        "institute_invitation",
        `Invitation from ${inst.institute_name}`,
        `You have been invited as a ${payload.invitee_role} by ${inst.institute_name}.`
      );
    }

    res.status(201).json(inv);
  })
);

router.get(
  "/my-invitations",
  requireAuth,
  asyncHandler(async (req, res) => {
    const invs = await prisma.institute_invitations.findMany({
      where: {
        invitee_email: {
          equals: req.user!.email.toLowerCase(),
          mode: "insensitive",
        },
      },
      orderBy: { created_at: "desc" },
      include: {
        institutes: true,
        institute_programmes: true,
        institute_batches: true,
      },
    });

    res.json(
      invs.map((i) => ({
        id: i.id,
        institute_id: i.institute_id,
        institute_name: i.institutes?.institute_name || "Institute",
        programme_id: i.programme_id,
        programme_title: i.institute_programmes?.title || "",
        batch_id: i.batch_id,
        batch_name: i.institute_batches?.batch_name || "",
        invitee_role: i.invitee_role,
        roll_number: i.roll_number,
        message: i.message,
        consent_text: i.consent_text,
        status: i.status,
        expires_at: i.expires_at,
        created_at: i.created_at,
      }))
    );
  })
);

router.post(
  "/invitations/:invitationId/respond",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(InvitationRespondSchema, req.body);
    const inv = await prisma.institute_invitations.findUnique({
      where: { id: req.params.invitationId },
    });
    if (!inv) throw new HttpError(404, "Invitation not found");
    if (inv.invitee_email.toLowerCase() !== req.user!.email.toLowerCase()) {
      throw new HttpError(
        403,
        "This invitation belongs to a different email address"
      );
    }
    if (inv.status !== "pending") {
      throw new HttpError(400, `Invitation is already ${inv.status}`);
    }
    if (inv.expires_at < new Date()) {
      await prisma.institute_invitations.update({
        where: { id: inv.id },
        data: { status: "expired" },
      });
      throw new HttpError(400, "Invitation has expired");
    }

    const now = new Date();
    if (payload.action === "decline") {
      await prisma.institute_invitations.update({
        where: { id: inv.id },
        data: { status: "declined", responded_at: now },
      });
      res.json({ message: "Invitation declined", status: "declined" });
      return;
    }

    if (!payload.consent_accepted) {
      throw new HttpError(
        400,
        "Explicit consent is required to accept an institute invitation"
      );
    }

    await prisma.institute_invitations.update({
      where: { id: inv.id },
      data: {
        status: "accepted",
        accepted_by_user_id: req.user!.id,
        responded_at: now,
      },
    });

    if (inv.invitee_role === "student" && inv.batch_id && inv.programme_id) {
      const existingEnr = await prisma.batch_enrollments.findFirst({
        where: { batch_id: inv.batch_id, student_user_id: req.user!.id },
      });
      if (!existingEnr) {
        await prisma.batch_enrollments.create({
          data: {
            institute_id: inv.institute_id,
            programme_id: inv.programme_id,
            batch_id: inv.batch_id,
            student_user_id: req.user!.id,
            roll_number: inv.roll_number,
            status: "active",
            consent_granted: true,
            consent_granted_at: now,
          },
        });
      }
    } else if (inv.invitee_role === "trainer") {
      const tr = await prisma.institute_trainers.findFirst({
        where: {
          institute_id: inv.institute_id,
          email: { equals: req.user!.email.toLowerCase(), mode: "insensitive" },
        },
      });
      if (tr) {
        await prisma.institute_trainers.update({
          where: { id: tr.id },
          data: { user_id: req.user!.id, status: "active" },
        });
      } else {
        const prof = await prisma.user_profiles.findUnique({
          where: { user_id: req.user!.id },
        });
        await prisma.institute_trainers.create({
          data: {
            institute_id: inv.institute_id,
            user_id: req.user!.id,
            email: req.user!.email.toLowerCase(),
            full_name: prof?.full_name || req.user!.email.split("@")[0],
            status: "active",
          },
        });
      }
    }

    const inst = await prisma.institutes.findUnique({
      where: { id: inv.institute_id },
    });
    if (inst) {
      const prof = await prisma.user_profiles.findUnique({
        where: { user_id: req.user!.id },
      });
      await createNotif(
        inst.user_id,
        "invitation_accepted",
        `Invitation accepted by ${prof?.full_name || req.user!.email}`,
        `${req.user!.email} accepted your ${inv.invitee_role} invitation.`
      );
    }

    res.json({ message: "Invitation accepted", status: "accepted" });
  })
);

router.get(
  "/my-institutes",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [enrs, certs] = await Promise.all([
      prisma.batch_enrollments.findMany({
        where: { student_user_id: req.user!.id, status: "active" },
        include: {
          institutes: true,
          institute_programmes: true,
          institute_batches: true,
        },
      }),
      prisma.institute_certificates.findMany({
        where: { student_user_id: req.user!.id, status: "active" },
      }),
    ]);

    const enrolledItems = [];
    for (const e of enrs) {
      const attRows = await prisma.attendance_records.findMany({
        where: { batch_id: e.batch_id, student_user_id: req.user!.id },
      });
      const attPct =
        attRows.length > 0
          ? Math.round(
              (attRows.filter((a) => ["present", "late"].includes(a.status))
                .length /
                attRows.length) *
                1000
            ) / 10
          : 0.0;
      enrolledItems.push({
        enrollment_id: e.id,
        institute_id: e.institute_id,
        institute_name: e.institutes?.institute_name || "Institute",
        programme_id: e.programme_id,
        programme_title: e.institute_programmes?.title || "",
        batch_id: e.batch_id,
        batch_name: e.institute_batches?.batch_name || "",
        roll_number: e.roll_number,
        consent_granted: e.consent_granted,
        consent_granted_at: e.consent_granted_at,
        attendance_percentage: attPct,
      });
    }

    res.json({
      enrollments: enrolledItems,
      certificates: certs.map((c) => ({
        id: c.id,
        certificate_title: c.certificate_title,
        verification_code: c.verification_code,
        skills_certified: c.skills_certified,
        grade_or_score: c.grade_or_score,
        issued_at: c.issued_at,
        status: c.status,
      })),
    });
  })
);

// ---------- Trainers ----------

router.get(
  "/trainers",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const trainers = await prisma.institute_trainers.findMany({
      where: { institute_id: inst.id },
      include: {
        trainer_assignments: { include: { institute_batches: true } },
      },
    });

    res.json(
      trainers.map((t) => ({
        id: t.id,
        user_id: t.user_id,
        email: t.email,
        full_name: t.full_name,
        specialization: t.specialization,
        bio: t.bio,
        status: t.status,
        assignments: t.trainer_assignments.map((a) => ({
          id: a.id,
          programme_id: a.programme_id,
          batch_id: a.batch_id,
          batch_name: a.institute_batches?.batch_name || "",
          role_label: a.role_label,
        })),
      }))
    );
  })
);

router.post(
  "/trainers",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(TrainerCreateSchema, req.body);
    const emailNorm = payload.email.trim().toLowerCase();

    const existing = await prisma.institute_trainers.findFirst({
      where: {
        institute_id: inst.id,
        email: { equals: emailNorm, mode: "insensitive" },
      },
    });
    if (existing) {
      throw new HttpError(409, "Trainer already exists in this institute");
    }

    const userObj = await prisma.users.findFirst({
      where: { email: { equals: emailNorm, mode: "insensitive" } },
    });
    const trainer = await prisma.institute_trainers.create({
      data: {
        institute_id: inst.id,
        user_id: userObj?.id ?? null,
        email: emailNorm,
        full_name: payload.full_name,
        specialization: payload.specialization ?? null,
        bio: payload.bio ?? null,
        status: userObj ? "active" : "invited",
      },
    });

    if (userObj) {
      await createNotif(
        userObj.id,
        "trainer_added",
        `Added as Trainer at ${inst.institute_name}`,
        `You have been added as a trainer at ${inst.institute_name}.`
      );
    }

    res.status(201).json(trainer);
  })
);

router.post(
  "/trainers/:trainerId/assign",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(TrainerAssignSchema, req.body);

    const trainer = await prisma.institute_trainers.findFirst({
      where: { id: req.params.trainerId, institute_id: inst.id },
    });
    if (!trainer) throw new HttpError(404, "Trainer not found");

    const batch = await prisma.institute_batches.findFirst({
      where: {
        id: payload.batch_id,
        programme_id: payload.programme_id,
        institute_id: inst.id,
      },
    });
    if (!batch) {
      throw new HttpError(
        404,
        "Batch not found for programme in this institute"
      );
    }

    const existing = await prisma.trainer_assignments.findFirst({
      where: { trainer_id: trainer.id, batch_id: batch.id },
    });
    if (existing) {
      res.json({
        message: "Trainer already assigned to this batch",
        id: existing.id,
      });
      return;
    }

    const assign = await prisma.trainer_assignments.create({
      data: {
        institute_id: inst.id,
        trainer_id: trainer.id,
        programme_id: payload.programme_id,
        batch_id: batch.id,
        role_label: payload.role_label,
      },
    });

    if (trainer.user_id) {
      await createNotif(
        trainer.user_id,
        "batch_assignment",
        `Assigned to batch ${batch.batch_name}`,
        `${inst.institute_name} assigned you as ${payload.role_label} for ${batch.batch_name}.`
      );
    }

    res.json(assign);
  })
);

// ---------- Dynamic QR Attendance ----------

router.post(
  "/attendance/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const payload = parseBody(AttendanceSessionCreateSchema, req.body);
    const batch = await assertBatchAccess(inst.id, trainer, payload.batch_id);
    const now = new Date();

    const sess = await prisma.attendance_sessions.create({
      data: {
        institute_id: inst.id,
        programme_id: batch.programme_id,
        batch_id: batch.id,
        created_by_user_id: req.user!.id,
        session_title: payload.session_title,
        session_date: now,
        qr_token: crypto.randomBytes(24).toString("base64url"),
        token_expires_at: new Date(
          now.getTime() + payload.valid_minutes * 60 * 1000
        ),
        is_active: true,
      },
    });
    res.status(201).json(sess);
  })
);

router.get(
  "/attendance/sessions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const batchId = req.query.batch_id as string | undefined;

    let batchFilter: string | { in: string[] } | undefined;
    if (batchId) {
      await assertBatchAccess(inst.id, trainer, batchId);
      batchFilter = batchId;
    } else if (!isManager && trainer) {
      const assigned = await assignedBatchIds(trainer);
      batchFilter = {
        in: assigned && assigned.length > 0 ? assigned : ["__none__"],
      };
    }

    const sessions = await prisma.attendance_sessions.findMany({
      where: {
        institute_id: inst.id,
        ...(batchFilter ? { batch_id: batchFilter } : {}),
      },
      orderBy: { created_at: "desc" },
      include: { institute_batches: true, attendance_records: true },
    });

    res.json(
      sessions.map((s) => ({
        id: s.id,
        batch_id: s.batch_id,
        batch_name: s.institute_batches?.batch_name || "",
        session_title: s.session_title,
        session_date: s.session_date,
        qr_token: s.qr_token,
        token_expires_at: s.token_expires_at,
        is_active: s.is_active,
        present_count: s.attendance_records.filter((r) =>
          ["present", "late"].includes(r.status)
        ).length,
        total_records: s.attendance_records.length,
      }))
    );
  })
);

router.post(
  "/attendance/sessions/:sessionId/refresh-qr",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const validMinutes = Math.min(
      180,
      Math.max(1, Number(req.query.valid_minutes || 10))
    );

    const sess = await prisma.attendance_sessions.findFirst({
      where: { id: req.params.sessionId, institute_id: inst.id },
    });
    if (!sess) throw new HttpError(404, "Attendance session not found");
    await assertBatchAccess(inst.id, trainer, sess.batch_id);

    const updated = await prisma.attendance_sessions.update({
      where: { id: sess.id },
      data: {
        qr_token: crypto.randomBytes(24).toString("base64url"),
        token_expires_at: new Date(Date.now() + validMinutes * 60 * 1000),
        is_active: true,
      },
    });
    res.json(updated);
  })
);

router.get(
  "/attendance/sessions/:sessionId/records",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const sess = await prisma.attendance_sessions.findFirst({
      where: { id: req.params.sessionId, institute_id: inst.id },
      include: {
        attendance_records: {
          include: { _count: { select: { attendance_audit_logs: true } } },
        },
      },
    });
    if (!sess) throw new HttpError(404, "Attendance session not found");
    await assertBatchAccess(inst.id, trainer, sess.batch_id);

    const enrs = await prisma.batch_enrollments.findMany({
      where: { batch_id: sess.batch_id, status: "active" },
      include: { users: { include: { user_profiles: true } } },
    });
    const recMap = new Map(
      sess.attendance_records.map((r) => [r.student_user_id, r])
    );

    res.json({
      session: {
        id: sess.id,
        title: sess.session_title,
        batch_id: sess.batch_id,
      },
      records: enrs.map((e) => {
        const rec = recMap.get(e.student_user_id);
        return {
          student_user_id: e.student_user_id,
          full_name: userName(e.users, "Student"),
          email: e.users?.email || "",
          roll_number: e.roll_number,
          status: rec?.status || "unmarked",
          marked_via: rec?.marked_via ?? null,
          marked_at: rec?.marked_at ?? null,
          audit_count: rec?._count.attendance_audit_logs ?? 0,
        };
      }),
    });
  })
);

router.post(
  "/attendance/scan",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(AttendanceScanSchema, req.body);
    const sess = await prisma.attendance_sessions.findFirst({
      where: { qr_token: payload.qr_token.trim() },
    });
    if (!sess || !sess.is_active) {
      throw new HttpError(404, "Invalid or inactive QR attendance token");
    }

    const now = new Date();
    if (sess.token_expires_at < now) {
      throw new HttpError(
        400,
        "QR attendance token has expired. Ask your trainer to refresh the QR code."
      );
    }

    const enr = await prisma.batch_enrollments.findFirst({
      where: {
        batch_id: sess.batch_id,
        student_user_id: req.user!.id,
        status: "active",
      },
    });
    if (!enr) {
      throw new HttpError(
        403,
        "You are not actively enrolled in the batch for this attendance session"
      );
    }

    const existing = await prisma.attendance_records.findFirst({
      where: { session_id: sess.id, student_user_id: req.user!.id },
    });
    if (existing) {
      throw new HttpError(409, "Attendance already marked for this session");
    }

    const rec = await prisma.attendance_records.create({
      data: {
        session_id: sess.id,
        institute_id: sess.institute_id,
        batch_id: sess.batch_id,
        student_user_id: req.user!.id,
        status: "present",
        marked_via: "qr",
        marked_by_user_id: req.user!.id,
        marked_at: now,
      },
    });
    res.json({
      message: "Attendance marked successfully",
      session_title: sess.session_title,
      marked_at: rec.marked_at,
      status: rec.status,
    });
  })
);

router.post(
  "/attendance/manual",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const payload = parseBody(AttendanceManualSchema, req.body);

    const sess = await prisma.attendance_sessions.findFirst({
      where: { id: payload.session_id, institute_id: inst.id },
    });
    if (!sess) throw new HttpError(404, "Attendance session not found");
    await assertBatchAccess(inst.id, trainer, sess.batch_id);

    const enr = await prisma.batch_enrollments.findFirst({
      where: {
        batch_id: sess.batch_id,
        student_user_id: payload.student_user_id,
        status: "active",
      },
    });
    if (!enr) {
      throw new HttpError(
        404,
        "Student is not actively enrolled in this batch"
      );
    }

    const now = new Date();
    const existing = await prisma.attendance_records.findFirst({
      where: {
        session_id: sess.id,
        student_user_id: payload.student_user_id,
      },
    });
    const prevStatus = existing?.status ?? null;

    let rec;
    if (existing) {
      rec = await prisma.attendance_records.update({
        where: { id: existing.id },
        data: {
          status: payload.status,
          marked_via: "manual",
          marked_by_user_id: req.user!.id,
          marked_at: now,
          notes: payload.reason,
        },
      });
    } else {
      rec = await prisma.attendance_records.create({
        data: {
          session_id: sess.id,
          institute_id: inst.id,
          batch_id: sess.batch_id,
          student_user_id: payload.student_user_id,
          status: payload.status,
          marked_via: "manual",
          marked_by_user_id: req.user!.id,
          marked_at: now,
          notes: payload.reason,
        },
      });
    }

    const audit = await prisma.attendance_audit_logs.create({
      data: {
        attendance_record_id: rec.id,
        institute_id: inst.id,
        actor_user_id: req.user!.id,
        previous_status: prevStatus,
        new_status: payload.status,
        reason: payload.reason.trim(),
      },
    });

    await createNotif(
      payload.student_user_id,
      "attendance_update",
      `Attendance updated for ${sess.session_title}`,
      `Your attendance was marked '${payload.status}' manually. Reason: ${payload.reason.trim()}`
    );

    res.json({
      message: "Attendance updated with audit log",
      record_id: rec.id,
      audit_id: audit.id,
      status: rec.status,
    });
  })
);

router.get(
  "/attendance/reports",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const period = (req.query.period as string) || "monthly";
    if (!["daily", "weekly", "monthly"].includes(period)) {
      throw new HttpError(422, "period must be daily, weekly, or monthly");
    }
    const batchId = req.query.batch_id as string | undefined;
    const programmeId = req.query.programme_id as string | undefined;
    const exportFormat = (req.query.export_format as string) || "json";

    const days = period === "daily" ? 1 : period === "weekly" ? 7 : 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    let batchFilter: string | { in: string[] } | undefined;
    if (batchId) {
      await assertBatchAccess(inst.id, trainer, batchId);
      batchFilter = batchId;
    } else if (!isManager && trainer) {
      const assigned = await assignedBatchIds(trainer);
      batchFilter = {
        in: assigned && assigned.length > 0 ? assigned : ["__none__"],
      };
    }

    if (programmeId) {
      const progBatches = await prisma.institute_batches.findMany({
        where: { programme_id: programmeId },
        select: { id: true },
      });
      const ids = progBatches.map((b) => b.id);
      batchFilter = { in: ids.length > 0 ? ids : ["__none__"] };
    }

    const records = await prisma.attendance_records.findMany({
      where: {
        institute_id: inst.id,
        marked_at: { gte: since },
        ...(batchFilter ? { batch_id: batchFilter } : {}),
      },
      orderBy: { marked_at: "desc" },
      include: {
        attendance_sessions: true,
        institute_batches: true,
        users_attendance_records_student_user_idTousers: {
          include: { user_profiles: true },
        },
      },
    });

    const rows = records.map((r) => {
      const stu = r.users_attendance_records_student_user_idTousers;
      return {
        record_id: r.id,
        session_title: r.attendance_sessions?.session_title || "",
        batch_name: r.institute_batches?.batch_name || "",
        student_name: userName(stu, ""),
        student_email: stu?.email || "",
        status: r.status,
        marked_via: r.marked_via,
        marked_at: r.marked_at ? r.marked_at.toISOString() : "",
      };
    });

    if (exportFormat === "csv") {
      const headers = [
        "record_id",
        "session_title",
        "batch_name",
        "student_name",
        "student_email",
        "status",
        "marked_via",
        "marked_at",
      ];
      const csvLines = [
        headers.join(","),
        ...rows.map((row) =>
          headers
            .map((h) => csvCell(row[h as keyof typeof row]))
            .join(",")
        ),
      ];
      res
        .status(200)
        .setHeader("Content-Type", "text/csv")
        .setHeader(
          "Content-Disposition",
          `attachment; filename="attendance_${period}.csv"`
        )
        .send(csvLines.join("\n"));
      return;
    }

    const presentCount = rows.filter((r) =>
      ["present", "late"].includes(r.status)
    ).length;
    res.json({
      period,
      total_records: rows.length,
      present_count: presentCount,
      attendance_rate:
        rows.length > 0
          ? Math.round((presentCount / rows.length) * 1000) / 10
          : 0.0,
      rows,
    });
  })
);

// ---------- Assessments & Grading ----------

router.get(
  "/assessments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer, isManager } = await resolveInstituteActor(
      req.user!,
      false
    );
    const programmeId = req.query.programme_id as string | undefined;
    const assigned = await assignedBatchIds(trainer);

    const assessments = await prisma.institute_assessments.findMany({
      where: {
        institute_id: inst.id,
        ...(programmeId ? { programme_id: programmeId } : {}),
        ...(!isManager && assigned !== null
          ? { batch_id: { in: assigned.length > 0 ? assigned : ["__none__"] } }
          : {}),
      },
      orderBy: { created_at: "desc" },
      include: { _count: { select: { assessment_submissions: true } } },
    });

    res.json(
      assessments.map((a) => ({
        id: a.id,
        programme_id: a.programme_id,
        batch_id: a.batch_id,
        quiz_id: a.quiz_id,
        title: a.title,
        assessment_type: a.assessment_type,
        description: a.description,
        skills_evaluated: a.skills_evaluated,
        max_score: a.max_score,
        passing_score: a.passing_score,
        submission_count: a._count.assessment_submissions,
        created_at: a.created_at,
      }))
    );
  })
);

router.post(
  "/assessments",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const payload = parseBody(AssessmentCreateSchema, req.body);

    const prog = await prisma.institute_programmes.findFirst({
      where: { id: payload.programme_id, institute_id: inst.id },
    });
    if (!prog) throw new HttpError(404, "Programme not found");
    if (payload.batch_id) {
      await assertBatchAccess(inst.id, trainer, payload.batch_id);
    }

    const assess = await prisma.institute_assessments.create({
      data: {
        institute_id: inst.id,
        created_by_user_id: req.user!.id,
        is_published: true,
        ...payload,
      },
    });
    res.status(201).json(assess);
  })
);

router.get(
  "/assessments/:assessmentId/submissions",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const assess = await prisma.institute_assessments.findFirst({
      where: { id: req.params.assessmentId, institute_id: inst.id },
      include: {
        assessment_submissions: {
          include: {
            users_assessment_submissions_student_user_idTousers: {
              include: { user_profiles: true },
            },
          },
        },
      },
    });
    if (!assess) throw new HttpError(404, "Assessment not found");
    if (assess.batch_id) {
      await assertBatchAccess(inst.id, trainer, assess.batch_id);
    }

    res.json(
      assess.assessment_submissions.map((s) => ({
        id: s.id,
        student_user_id: s.student_user_id,
        student_name: userName(
          s.users_assessment_submissions_student_user_idTousers,
          "Student"
        ),
        submission_url: s.submission_url,
        submission_notes: s.submission_notes,
        score: s.score,
        feedback: s.feedback,
        status: s.status,
        submitted_at: s.submitted_at,
        graded_at: s.graded_at,
      }))
    );
  })
);

router.post(
  "/assessments/:assessmentId/submit",
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = parseBody(AssessmentSubmitSchema, req.body);
    const assess = await prisma.institute_assessments.findUnique({
      where: { id: req.params.assessmentId },
    });
    if (!assess) throw new HttpError(404, "Assessment not found");

    const enr = await prisma.batch_enrollments.findFirst({
      where: {
        programme_id: assess.programme_id,
        student_user_id: req.user!.id,
        status: "active",
        ...(assess.batch_id ? { batch_id: assess.batch_id } : {}),
      },
    });
    if (!enr) {
      throw new HttpError(
        403,
        "You are not enrolled in this programme/batch"
      );
    }

    const existing = await prisma.assessment_submissions.findFirst({
      where: { assessment_id: assess.id, student_user_id: req.user!.id },
    });
    let sub;
    if (existing) {
      sub = await prisma.assessment_submissions.update({
        where: { id: existing.id },
        data: {
          submission_url: payload.submission_url ?? null,
          submission_notes: payload.submission_notes ?? null,
          quiz_attempt_id: payload.quiz_attempt_id ?? null,
          status: "submitted",
          submitted_at: new Date(),
        },
      });
    } else {
      sub = await prisma.assessment_submissions.create({
        data: {
          assessment_id: assess.id,
          student_user_id: req.user!.id,
          quiz_attempt_id: payload.quiz_attempt_id ?? null,
          submission_url: payload.submission_url ?? null,
          submission_notes: payload.submission_notes ?? null,
          status: "submitted",
        },
      });
    }
    res.status(201).json(sub);
  })
);

router.post(
  "/assessments/:assessmentId/submissions/:submissionId/grade",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst, trainer } = await resolveInstituteActor(req.user!, false);
    const payload = parseBody(AssessmentGradeSchema, req.body);

    const assess = await prisma.institute_assessments.findFirst({
      where: { id: req.params.assessmentId, institute_id: inst.id },
    });
    if (!assess) throw new HttpError(404, "Assessment not found");
    if (assess.batch_id) {
      await assertBatchAccess(inst.id, trainer, assess.batch_id);
    }

    const sub = await prisma.assessment_submissions.findFirst({
      where: { id: req.params.submissionId, assessment_id: assess.id },
    });
    if (!sub) throw new HttpError(404, "Submission not found");

    const finalScore = Math.min(payload.score, assess.max_score);
    const updated = await prisma.assessment_submissions.update({
      where: { id: sub.id },
      data: {
        score: finalScore,
        feedback: payload.feedback ?? null,
        status: "graded",
        graded_by_user_id: req.user!.id,
        graded_at: new Date(),
      },
    });

    const pct =
      Math.round((finalScore / Math.max(1.0, assess.max_score)) * 1000) / 10;
    const skillsEvaluated = Array.isArray(assess.skills_evaluated)
      ? (assess.skills_evaluated as string[])
      : [];
    if (skillsEvaluated.length > 0) {
      await recordSkillEvidence({
        studentUserId: sub.student_user_id,
        skillNames: skillsEvaluated,
        sourceType: "institute_assessment",
        sourceId: assess.id,
        sourceTitle: `${assess.title} (${inst.institute_name})`,
        scoreAwarded: pct,
        weight: 1.5,
        isVerified: true,
        verifiedByUserId: req.user!.id,
        notes: payload.feedback || `Graded ${finalScore}/${assess.max_score}`,
      });
    }

    await createNotif(
      sub.student_user_id,
      "assessment_graded",
      `Assessment graded: ${assess.title}`,
      `You scored ${finalScore}/${assess.max_score} (${pct}%).`
    );

    res.json(updated);
  })
);

// ---------- Certificates & Public Verification ----------

router.get(
  "/certificates",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const certs = await prisma.institute_certificates.findMany({
      where: { institute_id: inst.id },
      orderBy: { issued_at: "desc" },
      include: {
        users_institute_certificates_student_user_idTousers: {
          include: { user_profiles: true },
        },
      },
    });

    res.json(
      certs.map((c) => ({
        id: c.id,
        programme_id: c.programme_id,
        student_user_id: c.student_user_id,
        student_name: userName(
          c.users_institute_certificates_student_user_idTousers,
          "Student"
        ),
        certificate_title: c.certificate_title,
        verification_code: c.verification_code,
        skills_certified: c.skills_certified,
        grade_or_score: c.grade_or_score,
        status: c.status,
        issued_at: c.issued_at,
      }))
    );
  })
);

router.post(
  "/certificates",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(CertificateIssueSchema, req.body);

    const prog = await prisma.institute_programmes.findFirst({
      where: { id: payload.programme_id, institute_id: inst.id },
    });
    if (!prog) {
      throw new HttpError(404, "Programme not found in this institute");
    }

    const enr = await prisma.batch_enrollments.findFirst({
      where: {
        institute_id: inst.id,
        programme_id: prog.id,
        student_user_id: payload.student_user_id,
      },
    });
    if (!enr) {
      throw new HttpError(
        400,
        "Student is not enrolled in this programme at your institute"
      );
    }

    const dup = await prisma.institute_certificates.findFirst({
      where: {
        institute_id: inst.id,
        programme_id: prog.id,
        student_user_id: payload.student_user_id,
        status: "active",
      },
    });
    if (dup) {
      throw new HttpError(
        409,
        "An active certificate has already been issued to this student for this programme"
      );
    }

    const code = `SG-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const skills =
      payload.skills_certified.length > 0
        ? payload.skills_certified
        : Array.isArray(prog.skills_covered)
          ? (prog.skills_covered as string[])
          : [];

    const cert = await prisma.institute_certificates.create({
      data: {
        institute_id: inst.id,
        programme_id: prog.id,
        batch_id: payload.batch_id || enr.batch_id,
        student_user_id: payload.student_user_id,
        issued_by_user_id: req.user!.id,
        certificate_title: payload.certificate_title,
        verification_code: code,
        skills_certified: skills,
        grade_or_score: payload.grade_or_score ?? null,
        status: "active",
      },
    });

    if (skills.length > 0) {
      await recordSkillEvidence({
        studentUserId: payload.student_user_id,
        skillNames: skills,
        sourceType: "certificate",
        sourceId: cert.id,
        sourceTitle: `${cert.certificate_title} ({inst.institute_name})`.replace(
          "{inst.institute_name}",
          inst.institute_name
        ),
        scoreAwarded: 82.0,
        weight: 1.5,
        isVerified: true,
        verifiedByUserId: req.user!.id,
        notes: `Certified via ${code}`,
      });
    }

    await createNotif(
      payload.student_user_id,
      "certificate_issued",
      `Certificate Issued: ${cert.certificate_title}`,
      `${inst.institute_name} issued your certificate (Code: ${code}).`
    );

    res.status(201).json(cert);
  })
);

router.post(
  "/certificates/:certificateId/revoke",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { inst } = await resolveInstituteActor(req.user!, true);
    const payload = parseBody(CertificateRevokeSchema, req.body);
    const cert = await prisma.institute_certificates.findFirst({
      where: { id: req.params.certificateId, institute_id: inst.id },
    });
    if (!cert) throw new HttpError(404, "Certificate not found");

    const updated = await prisma.institute_certificates.update({
      where: { id: cert.id },
      data: {
        status: "revoked",
        revoked_at: new Date(),
        revoke_reason: payload.reason,
      },
    });
    res.json({
      message: "Certificate revoked",
      verification_code: updated.verification_code,
      status: updated.status,
    });
  })
);

router.get(
  "/certificates/verify/:verificationCode",
  asyncHandler(async (req, res) => {
    const cert = await prisma.institute_certificates.findFirst({
      where: {
        verification_code: req.params.verificationCode.trim().toUpperCase(),
      },
      include: {
        institutes: true,
        institute_programmes: true,
        users_institute_certificates_student_user_idTousers: {
          include: { user_profiles: true },
        },
      },
    });
    if (!cert) {
      throw new HttpError(404, "Certificate verification code not found");
    }

    res.json({
      valid: cert.status === "active",
      status: cert.status,
      verification_code: cert.verification_code,
      certificate_title: cert.certificate_title,
      student_name: userName(
        cert.users_institute_certificates_student_user_idTousers,
        "Verified Learner"
      ),
      institute_name: cert.institutes?.institute_name || "Verified Institute",
      institute_verified: cert.institutes?.is_verified || false,
      programme_title: cert.institute_programmes?.title || "",
      skills_certified: cert.skills_certified,
      grade_or_score: cert.grade_or_score,
      issued_at: cert.issued_at,
      revoked_at: cert.revoked_at,
    });
  })
);

export default router;
