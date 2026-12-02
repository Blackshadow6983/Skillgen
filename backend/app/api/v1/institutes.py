import csv
import io
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.models.institute_mgmt import (
    AssessmentSubmission,
    AttendanceAuditLog,
    AttendanceRecord,
    AttendanceSession,
    BatchEnrollment,
    InstituteAssessment,
    InstituteBatch,
    InstituteCertificate,
    InstituteInvitation,
    InstituteProgramme,
    InstituteTrainer,
    ProgrammeCourse,
    SkillCorrectionRequest,
    StudentSkill,
    TrainerAssignment,
)
from app.models.learning import CourseEnrollment, LearningCourse, Notification, Quiz, QuizAttempt
from app.models.organization import Institute
from app.models.user import User
from app.services.skill_service import record_skill_evidence

router = APIRouter()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _user_name(u: Optional[User], fallback: str = "User") -> str:
    if not u:
        return fallback
    if getattr(u, "profile", None) and u.profile.full_name:
        return u.profile.full_name
    return u.email.split("@")[0] if u.email else fallback


def _create_notification(
    db: Session,
    user_id: Optional[str],
    notif_type: str,
    title: str,
    body: str,
    link_url: Optional[str] = None,
) -> None:
    if not user_id:
        return
    db.add(
        Notification(
            user_id=user_id,
            title=title[:200],
            message=body,
            link_view=link_url or notif_type,
            is_read=False,
        )
    )


def _resolve_institute_actor(
    db: Session,
    current_user: User,
    require_manager: bool = False,
) -> tuple[Institute, Optional[InstituteTrainer], bool]:
    """
    Returns (institute, trainer_or_none, is_manager).
    - Institute owner or admin -> is_manager=True.
    - Active InstituteTrainer -> is_manager=False (blocked if require_manager=True).
    """
    if current_user.role in ("institute", "admin"):
        inst = db.query(Institute).filter(Institute.user_id == current_user.id).first()
        if not inst and current_user.role == "institute":
            inst = Institute(
                user_id=current_user.id,
                institute_name=f"{_user_name(current_user, 'SkillGen')} Institute",
                institute_type="College",
            )
            db.add(inst)
            db.commit()
            db.refresh(inst)
        if inst:
            return inst, None, True

    if not require_manager:
        trainer = (
            db.query(InstituteTrainer)
            .filter(
                InstituteTrainer.user_id == current_user.id,
                InstituteTrainer.status == "active",
            )
            .first()
        )
        if trainer:
            inst = db.query(Institute).filter(Institute.id == trainer.institute_id).first()
            if inst:
                return inst, trainer, False

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied. Verified institute manager or assigned trainer role required.",
    )


def _assigned_batch_ids(db: Session, trainer: Optional[InstituteTrainer]) -> Optional[set[str]]:
    if trainer is None:
        return None
    rows = db.query(TrainerAssignment.batch_id).filter(TrainerAssignment.trainer_id == trainer.id).all()
    return {r[0] for r in rows}


def _assert_batch_access(
    db: Session,
    institute_id: str,
    trainer: Optional[InstituteTrainer],
    batch_id: str,
) -> InstituteBatch:
    batch = (
        db.query(InstituteBatch)
        .filter(InstituteBatch.id == batch_id, InstituteBatch.institute_id == institute_id)
        .first()
    )
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found in this institute")
    if trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        if batch.id not in assigned:
            raise HTTPException(status_code=403, detail="Trainer is not assigned to this batch")
    return batch


# ---------- Schemas ----------

class InstituteProfileUpdate(BaseModel):
    institute_name: Optional[str] = Field(None, min_length=2, max_length=200)
    institute_type: Optional[str] = Field(None, max_length=100)
    accreditation: Optional[str] = Field(None, max_length=150)
    website: Optional[str] = Field(None, max_length=255)
    city_state: Optional[str] = Field(None, max_length=150)
    description: Optional[str] = None
    logo_url: Optional[str] = Field(None, max_length=500)
    address: Optional[str] = None
    contact_email: Optional[str] = Field(None, max_length=255)
    contact_phone: Optional[str] = Field(None, max_length=64)
    infrastructure_info: Optional[str] = None


class ProgrammeCreateIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    code: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = None
    duration_weeks: int = Field(12, ge=1, le=260)
    eligibility: Optional[str] = None
    objectives: List[str] = []
    skills_covered: List[str] = []
    status: str = Field("active", pattern="^(draft|active|archived)$")


class ProgrammeUpdateIn(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    code: Optional[str] = Field(None, max_length=50)
    description: Optional[str] = None
    duration_weeks: Optional[int] = Field(None, ge=1, le=260)
    eligibility: Optional[str] = None
    objectives: Optional[List[str]] = None
    skills_covered: Optional[List[str]] = None
    status: Optional[str] = Field(None, pattern="^(draft|active|archived)$")


class ProgrammeCourseLinkIn(BaseModel):
    course_id: str
    is_mandatory: bool = True


class BatchCreateIn(BaseModel):
    programme_id: str
    batch_name: str = Field(..., min_length=2, max_length=150)
    batch_code: Optional[str] = Field(None, max_length=50)
    schedule_info: Optional[str] = Field(None, max_length=255)
    max_capacity: int = Field(60, ge=1, le=1000)


class BatchUpdateIn(BaseModel):
    batch_name: Optional[str] = Field(None, min_length=2, max_length=150)
    schedule_info: Optional[str] = Field(None, max_length=255)
    max_capacity: Optional[int] = Field(None, ge=1, le=1000)
    status: Optional[str] = Field(None, pattern="^(active|completed|archived)$")


class EnrollStudentIn(BaseModel):
    student_email: str
    roll_number: Optional[str] = Field(None, max_length=64)


class TransferStudentIn(BaseModel):
    student_user_id: str
    target_batch_id: str


class InvitationCreateIn(BaseModel):
    invitee_email: str
    invitee_role: str = Field("student", pattern="^(student|trainer)$")
    programme_id: Optional[str] = None
    batch_id: Optional[str] = None
    roll_number: Optional[str] = Field(None, max_length=64)
    message: Optional[str] = None
    expires_in_days: int = Field(14, ge=1, le=90)


class InvitationRespondIn(BaseModel):
    action: str = Field(..., pattern="^(accept|decline)$")
    consent_accepted: bool = False


class TrainerCreateIn(BaseModel):
    email: str
    full_name: str = Field(..., min_length=2, max_length=150)
    specialization: Optional[str] = Field(None, max_length=200)
    bio: Optional[str] = None


class TrainerAssignIn(BaseModel):
    programme_id: str
    batch_id: str
    role_label: str = Field("Lead Trainer", max_length=80)


class AttendanceSessionCreateIn(BaseModel):
    batch_id: str
    session_title: str = Field(..., min_length=2, max_length=200)
    valid_minutes: int = Field(10, ge=1, le=180)


class AttendanceScanIn(BaseModel):
    qr_token: str = Field(..., min_length=6)


class AttendanceManualIn(BaseModel):
    session_id: str
    student_user_id: str
    status: str = Field(..., pattern="^(present|late|absent|excused)$")
    reason: str = Field(..., min_length=3, max_length=500)


class AssessmentCreateIn(BaseModel):
    programme_id: str
    batch_id: Optional[str] = None
    quiz_id: Optional[str] = None
    title: str = Field(..., min_length=2, max_length=200)
    assessment_type: str = Field("practical", pattern="^(quiz|practical|project|exam)$")
    description: Optional[str] = None
    skills_evaluated: List[str] = []
    max_score: float = Field(100.0, ge=1.0, le=1000.0)
    passing_score: float = Field(60.0, ge=0.0, le=1000.0)


class AssessmentSubmitIn(BaseModel):
    submission_url: Optional[str] = Field(None, max_length=500)
    submission_notes: Optional[str] = None
    quiz_attempt_id: Optional[str] = None


class AssessmentGradeIn(BaseModel):
    score: float = Field(..., ge=0.0)
    feedback: Optional[str] = None


class CertificateIssueIn(BaseModel):
    programme_id: str
    batch_id: Optional[str] = None
    student_user_id: str
    certificate_title: str = Field(..., min_length=3, max_length=255)
    skills_certified: List[str] = []
    grade_or_score: Optional[str] = Field(None, max_length=64)


class CertificateRevokeIn(BaseModel):
    reason: str = Field(..., min_length=3, max_length=500)


# ---------- Profile & Dashboard ----------

@router.get("/me")
def get_my_institute(
    current_user: User = Depends(require_roles("institute", "admin")),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    return inst


@router.put("/me")
def update_my_institute(
    payload: InstituteProfileUpdate,
    current_user: User = Depends(require_roles("institute", "admin")),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(inst, field, value)
    db.commit()
    db.refresh(inst)
    return inst


@router.get("/dashboard")
def get_institute_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    assigned_batches = _assigned_batch_ids(db, trainer)

    prog_q = db.query(InstituteProgramme).filter(InstituteProgramme.institute_id == inst.id)
    batch_q = db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id)
    enr_q = db.query(BatchEnrollment).filter(BatchEnrollment.institute_id == inst.id, BatchEnrollment.status == "active")

    if not is_manager and assigned_batches is not None:
        batch_q = batch_q.filter(InstituteBatch.id.in_(assigned_batches or {"__none__"}))
        enr_q = enr_q.filter(BatchEnrollment.batch_id.in_(assigned_batches or {"__none__"}))

    programmes = prog_q.all()
    batches = batch_q.all()
    enrollments = enr_q.all()

    distinct_students = {e.student_user_id for e in enrollments}
    total_trainers = db.query(InstituteTrainer).filter(InstituteTrainer.institute_id == inst.id, InstituteTrainer.status == "active").count()

    # Attendance metrics
    att_q = db.query(AttendanceRecord).filter(AttendanceRecord.institute_id == inst.id)
    if not is_manager and assigned_batches is not None:
        att_q = att_q.filter(AttendanceRecord.batch_id.in_(assigned_batches or {"__none__"}))
    all_att = att_q.all()
    present_states = {"present", "late"}
    avg_att = round((sum(1 for a in all_att if a.status in present_states) / len(all_att)) * 100.0, 1) if all_att else 0.0

    today_start = utc_now().replace(hour=0, minute=0, second=0, microsecond=0)
    today_att = [a for a in all_att if _ensure_aware(a.marked_at) >= today_start]
    today_rate = round((sum(1 for a in today_att if a.status in present_states) / len(today_att)) * 100.0, 1) if today_att else 0.0

    # Recently enrolled students
    recent_enrs = sorted(enrollments, key=lambda x: x.enrolled_at, reverse=True)[:5]
    student_ids = [e.student_user_id for e in recent_enrs]
    users_map = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}
    batches_map = {b.id: b for b in batches}
    recent_students = [
        {
            "student_user_id": e.student_user_id,
            "full_name": _user_name(users_map.get(e.student_user_id), "Student"),
            "email": users_map[e.student_user_id].email if e.student_user_id in users_map else "",
            "roll_number": e.roll_number,
            "batch_name": batches_map[e.batch_id].batch_name if e.batch_id in batches_map else "",
            "enrolled_at": e.enrolled_at,
        }
        for e in recent_enrs
    ]

    # Programme completion stats
    programme_stats = []
    for p in programmes:
        p_batches = [b for b in batches if b.programme_id == p.id]
        p_enrs = [e for e in enrollments if e.programme_id == p.id]
        certs = db.query(InstituteCertificate).filter(
            InstituteCertificate.institute_id == inst.id,
            InstituteCertificate.programme_id == p.id,
            InstituteCertificate.status == "active",
        ).count()
        programme_stats.append({
            "programme_id": p.id,
            "title": p.title,
            "status": p.status,
            "batch_count": len(p_batches),
            "enrolled_count": len(p_enrs),
            "certified_count": certs,
        })

    pending_invites = db.query(InstituteInvitation).filter(
        InstituteInvitation.institute_id == inst.id,
        InstituteInvitation.status == "pending",
    ).count()
    ungraded_subs = (
        db.query(AssessmentSubmission)
        .join(InstituteAssessment, AssessmentSubmission.assessment_id == InstituteAssessment.id)
        .filter(InstituteAssessment.institute_id == inst.id, AssessmentSubmission.status == "submitted")
        .count()
    )
    pending_corrections = (
        db.query(SkillCorrectionRequest)
        .filter(
            SkillCorrectionRequest.student_user_id.in_(distinct_students or {"__none__"}),
            SkillCorrectionRequest.status == "pending",
        )
        .count()
    )

    return {
        "institute_name": inst.institute_name,
        "institute_type": inst.institute_type,
        "is_verified": inst.is_verified,
        "verification_status": inst.verification_status,
        "actor_role": "manager" if is_manager else "trainer",
        "stats": {
            "enrolled_students": len(distinct_students),
            "active_programmes": sum(1 for p in programmes if p.status == "active"),
            "total_trainers": total_trainers,
            "batches": sum(1 for b in batches if b.status == "active"),
        },
        "metrics": {
            "total_students": len(distinct_students),
            "active_programmes": sum(1 for p in programmes if p.status == "active"),
            "total_trainers": total_trainers,
            "current_batches": sum(1 for b in batches if b.status == "active"),
            "todays_attendance_rate": today_rate,
            "average_attendance_rate": avg_att,
            "certificates_issued": db.query(InstituteCertificate).filter(
                InstituteCertificate.institute_id == inst.id, InstituteCertificate.status == "active"
            ).count(),
        },
        "programme_completion_stats": programme_stats,
        "recent_students": recent_students,
        "pending_activities": {
            "pending_invitations": pending_invites,
            "ungraded_submissions": ungraded_subs,
            "pending_skill_corrections": pending_corrections,
        },
    }


# ---------- Programmes & Courses ----------

@router.get("/programmes")
def list_programmes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    progs = db.query(InstituteProgramme).filter(InstituteProgramme.institute_id == inst.id).order_by(InstituteProgramme.created_at.desc()).all()
    if not is_manager and trainer is not None:
        assigned_progs = {r[0] for r in db.query(TrainerAssignment.programme_id).filter(TrainerAssignment.trainer_id == trainer.id).all()}
        progs = [p for p in progs if p.id in assigned_progs]

    result = []
    for p in progs:
        linked = db.query(ProgrammeCourse).filter(ProgrammeCourse.programme_id == p.id).all()
        course_ids = [lc.course_id for lc in linked]
        courses = db.query(LearningCourse).filter(LearningCourse.id.in_(course_ids)).all() if course_ids else []
        result.append({
            "id": p.id,
            "institute_id": p.institute_id,
            "title": p.title,
            "code": p.code,
            "description": p.description,
            "duration_weeks": p.duration_weeks,
            "eligibility": p.eligibility,
            "objectives": p.objectives,
            "skills_covered": p.skills_covered,
            "status": p.status,
            "batch_count": len(p.batches),
            "courses": [{"id": c.id, "title": c.title, "level": c.difficulty} for c in courses],
            "created_at": p.created_at,
        })
    return result


@router.post("/programmes", status_code=status.HTTP_201_CREATED)
def create_programme(
    payload: ProgrammeCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    prog = InstituteProgramme(institute_id=inst.id, **payload.model_dump())
    db.add(prog)
    db.commit()
    db.refresh(prog)
    return prog


@router.put("/programmes/{programme_id}")
def update_programme(
    programme_id: str,
    payload: ProgrammeUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    prog = db.query(InstituteProgramme).filter(
        InstituteProgramme.id == programme_id, InstituteProgramme.institute_id == inst.id
    ).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(prog, k, v)
    db.commit()
    db.refresh(prog)
    return prog


@router.post("/programmes/{programme_id}/courses")
def link_course_to_programme(
    programme_id: str,
    payload: ProgrammeCourseLinkIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    prog = db.query(InstituteProgramme).filter(
        InstituteProgramme.id == programme_id, InstituteProgramme.institute_id == inst.id
    ).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found")
    course = db.query(LearningCourse).filter(LearningCourse.id == payload.course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    existing = db.query(ProgrammeCourse).filter(
        ProgrammeCourse.programme_id == programme_id, ProgrammeCourse.course_id == payload.course_id
    ).first()
    if existing:
        return {"message": "Course already linked", "id": existing.id}
    link = ProgrammeCourse(programme_id=programme_id, course_id=payload.course_id, is_mandatory=payload.is_mandatory)
    db.add(link)
    db.commit()
    db.refresh(link)
    return {"message": "Course linked to programme", "id": link.id}


# ---------- Batches & Enrolment ----------

@router.get("/batches")
def list_batches(
    programme_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    q = db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id)
    if programme_id:
        q = q.filter(InstituteBatch.programme_id == programme_id)
    if not is_manager and trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        q = q.filter(InstituteBatch.id.in_(assigned or {"__none__"}))
    batches = q.order_by(InstituteBatch.created_at.desc()).all()

    progs_map = {p.id: p.title for p in db.query(InstituteProgramme).filter(InstituteProgramme.institute_id == inst.id).all()}
    result = []
    for b in batches:
        active_students = db.query(BatchEnrollment).filter(
            BatchEnrollment.batch_id == b.id, BatchEnrollment.status == "active"
        ).count()
        assigned_trainers = (
            db.query(InstituteTrainer.full_name)
            .join(TrainerAssignment, TrainerAssignment.trainer_id == InstituteTrainer.id)
            .filter(TrainerAssignment.batch_id == b.id)
            .all()
        )
        result.append({
            "id": b.id,
            "programme_id": b.programme_id,
            "programme_title": progs_map.get(b.programme_id, ""),
            "batch_name": b.batch_name,
            "batch_code": b.batch_code,
            "schedule_info": b.schedule_info,
            "max_capacity": b.max_capacity,
            "enrolled_count": active_students,
            "trainers": [t[0] for t in assigned_trainers],
            "status": b.status,
            "created_at": b.created_at,
        })
    return result


@router.post("/batches", status_code=status.HTTP_201_CREATED)
def create_batch(
    payload: BatchCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    prog = db.query(InstituteProgramme).filter(
        InstituteProgramme.id == payload.programme_id, InstituteProgramme.institute_id == inst.id
    ).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found in this institute")
    batch = InstituteBatch(institute_id=inst.id, **payload.model_dump())
    db.add(batch)
    db.commit()
    db.refresh(batch)
    return batch


@router.put("/batches/{batch_id}")
def update_batch(
    batch_id: str,
    payload: BatchUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    batch = db.query(InstituteBatch).filter(InstituteBatch.id == batch_id, InstituteBatch.institute_id == inst.id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(batch, k, v)
    db.commit()
    db.refresh(batch)
    return batch


@router.post("/batches/{batch_id}/archive")
def archive_batch(
    batch_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    batch = db.query(InstituteBatch).filter(InstituteBatch.id == batch_id, InstituteBatch.institute_id == inst.id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    batch.status = "archived"
    db.commit()
    return {"message": "Batch archived", "batch_id": batch.id, "status": batch.status}


@router.post("/batches/{batch_id}/enroll", status_code=status.HTTP_201_CREATED)
def enroll_student_in_batch(
    batch_id: str,
    payload: EnrollStudentIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    batch = db.query(InstituteBatch).filter(InstituteBatch.id == batch_id, InstituteBatch.institute_id == inst.id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    if batch.status != "active":
        raise HTTPException(status_code=400, detail="Cannot enrol into an inactive or archived batch")

    student = db.query(User).filter(func.lower(User.email) == payload.student_email.strip().lower()).first()
    if not student:
        raise HTTPException(status_code=404, detail="No SkillGen user found with that email; send an invitation instead.")

    # Prevent duplicate enrolment in the same batch or active duplicate in the same programme
    dup_same = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == batch.id,
        BatchEnrollment.student_user_id == student.id,
    ).first()
    if dup_same and dup_same.status == "active":
        raise HTTPException(status_code=409, detail="Student is already actively enrolled in this batch")

    dup_prog = db.query(BatchEnrollment).filter(
        BatchEnrollment.programme_id == batch.programme_id,
        BatchEnrollment.student_user_id == student.id,
        BatchEnrollment.status == "active",
    ).first()
    if dup_prog:
        raise HTTPException(status_code=409, detail="Student already has an active enrolment in this programme; use transfer instead.")

    current_count = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == batch.id, BatchEnrollment.status == "active"
    ).count()
    if current_count >= batch.max_capacity:
        raise HTTPException(status_code=400, detail="Batch has reached maximum capacity")

    if dup_same:
        dup_same.status = "active"
        dup_same.roll_number = payload.roll_number or dup_same.roll_number
        enr = dup_same
    else:
        enr = BatchEnrollment(
            institute_id=inst.id,
            programme_id=batch.programme_id,
            batch_id=batch.id,
            student_user_id=student.id,
            roll_number=payload.roll_number,
            status="active",
            consent_granted=True,
        )
        db.add(enr)

    _create_notification(
        db,
        student.id,
        "institute_enrollment",
        f"Enrolled in {batch.batch_name}",
        f"{inst.institute_name} enrolled you in batch {batch.batch_name}.",
    )
    db.commit()
    db.refresh(enr)
    return enr


@router.post("/batches/{batch_id}/transfer")
def transfer_student_batch(
    batch_id: str,
    payload: TransferStudentIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    source = db.query(InstituteBatch).filter(InstituteBatch.id == batch_id, InstituteBatch.institute_id == inst.id).first()
    target = db.query(InstituteBatch).filter(InstituteBatch.id == payload.target_batch_id, InstituteBatch.institute_id == inst.id).first()
    if not source or not target:
        raise HTTPException(status_code=404, detail="Source or target batch not found in this institute")
    if target.status != "active":
        raise HTTPException(status_code=400, detail="Target batch must be active")

    enr = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == source.id,
        BatchEnrollment.student_user_id == payload.student_user_id,
        BatchEnrollment.status == "active",
    ).first()
    if not enr:
        raise HTTPException(status_code=404, detail="Active student enrolment not found in source batch")

    existing_target = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == target.id,
        BatchEnrollment.student_user_id == payload.student_user_id,
    ).first()
    if existing_target and existing_target.status == "active":
        raise HTTPException(status_code=409, detail="Student is already active in target batch")

    enr.status = "transferred"
    if existing_target:
        existing_target.status = "active"
        existing_target.programme_id = target.programme_id
        new_enr = existing_target
    else:
        new_enr = BatchEnrollment(
            institute_id=inst.id,
            programme_id=target.programme_id,
            batch_id=target.id,
            student_user_id=payload.student_user_id,
            roll_number=enr.roll_number,
            status="active",
            consent_granted=enr.consent_granted,
            consent_granted_at=enr.consent_granted_at,
        )
        db.add(new_enr)

    _create_notification(
        db,
        payload.student_user_id,
        "batch_transfer",
        f"Transferred to {target.batch_name}",
        f"{inst.institute_name} transferred you from {source.batch_name} to {target.batch_name}.",
    )
    db.commit()
    return {"message": "Student transferred", "from_batch_id": source.id, "to_batch_id": target.id}


# ---------- Students & Invitations ----------

@router.get("/students")
def list_institute_students(
    batch_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    q = db.query(BatchEnrollment).filter(BatchEnrollment.institute_id == inst.id, BatchEnrollment.status == "active")
    if batch_id:
        _assert_batch_access(db, inst.id, trainer, batch_id)
        q = q.filter(BatchEnrollment.batch_id == batch_id)
    elif not is_manager and trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        q = q.filter(BatchEnrollment.batch_id.in_(assigned or {"__none__"}))
    if programme_id:
        q = q.filter(BatchEnrollment.programme_id == programme_id)

    enrs = q.all()
    student_ids = list({e.student_user_id for e in enrs})
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}
    progs = {p.id: p.title for p in db.query(InstituteProgramme).filter(InstituteProgramme.institute_id == inst.id).all()}
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id).all()}

    results = []
    for e in enrs:
        u = users.get(e.student_user_id)
        att_rows = db.query(AttendanceRecord).filter(
            AttendanceRecord.institute_id == inst.id,
            AttendanceRecord.batch_id == e.batch_id,
            AttendanceRecord.student_user_id == e.student_user_id,
        ).all()
        att_pct = round((sum(1 for a in att_rows if a.status in ("present", "late")) / len(att_rows)) * 100.0, 1) if att_rows else 0.0
        skill_count = db.query(StudentSkill).filter(StudentSkill.student_user_id == e.student_user_id).count()
        cert_count = db.query(InstituteCertificate).filter(
            InstituteCertificate.institute_id == inst.id,
            InstituteCertificate.student_user_id == e.student_user_id,
            InstituteCertificate.status == "active",
        ).count()
        subs = (
            db.query(AssessmentSubmission)
            .join(InstituteAssessment, AssessmentSubmission.assessment_id == InstituteAssessment.id)
            .filter(
                InstituteAssessment.institute_id == inst.id,
                AssessmentSubmission.student_user_id == e.student_user_id,
                AssessmentSubmission.score.isnot(None),
            )
            .all()
        )
        avg_score = round(sum(s.score for s in subs) / len(subs), 1) if subs else None

        results.append({
            "enrollment_id": e.id,
            "student_user_id": e.student_user_id,
            "full_name": _user_name(u, "Student"),
            "email": u.email if u else "",
            "roll_number": e.roll_number,
            "programme_id": e.programme_id,
            "programme_title": progs.get(e.programme_id, ""),
            "batch_id": e.batch_id,
            "batch_name": batches.get(e.batch_id, ""),
            "attendance_percentage": att_pct,
            "average_assessment_score": avg_score,
            "skill_count": skill_count,
            "certificate_count": cert_count,
            "consent_granted": e.consent_granted,
            "enrolled_at": e.enrolled_at,
        })
    return results


@router.get("/invitations")
def list_institute_invitations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    return (
        db.query(InstituteInvitation)
        .filter(InstituteInvitation.institute_id == inst.id)
        .order_by(InstituteInvitation.created_at.desc())
        .all()
    )


@router.post("/invitations", status_code=status.HTTP_201_CREATED)
def create_invitation(
    payload: InvitationCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    email_norm = payload.invitee_email.strip().lower()

    if payload.batch_id:
        batch = db.query(InstituteBatch).filter(
            InstituteBatch.id == payload.batch_id, InstituteBatch.institute_id == inst.id
        ).first()
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found in this institute")

    existing = db.query(InstituteInvitation).filter(
        InstituteInvitation.institute_id == inst.id,
        func.lower(InstituteInvitation.invitee_email) == email_norm,
        InstituteInvitation.batch_id == payload.batch_id,
        InstituteInvitation.status == "pending",
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="A pending invitation already exists for this email and batch")

    inv = InstituteInvitation(
        institute_id=inst.id,
        programme_id=payload.programme_id,
        batch_id=payload.batch_id,
        invitee_email=email_norm,
        invitee_role=payload.invitee_role,
        invite_token=secrets.token_urlsafe(24),
        roll_number=payload.roll_number,
        message=payload.message,
        consent_text=(
            f"I consent to {inst.institute_name} viewing my academic progress, attendance, assessments, "
            "and verified skill records within this programme."
        ),
        invited_by_user_id=current_user.id,
        expires_at=utc_now() + timedelta(days=payload.expires_in_days),
    )
    db.add(inv)

    target_user = db.query(User).filter(func.lower(User.email) == email_norm).first()
    if target_user:
        _create_notification(
            db,
            target_user.id,
            "institute_invitation",
            f"Invitation from {inst.institute_name}",
            f"You have been invited as a {payload.invitee_role} by {inst.institute_name}.",
        )

    db.commit()
    db.refresh(inv)
    return inv


@router.get("/my-invitations")
def get_my_invitations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    invs = (
        db.query(InstituteInvitation)
        .filter(func.lower(InstituteInvitation.invitee_email) == current_user.email.lower())
        .order_by(InstituteInvitation.created_at.desc())
        .all()
    )
    inst_ids = list({i.institute_id for i in invs})
    insts = {i.id: i for i in db.query(Institute).filter(Institute.id.in_(inst_ids)).all()} if inst_ids else {}
    prog_ids = [i.programme_id for i in invs if i.programme_id]
    progs = {p.id: p.title for p in db.query(InstituteProgramme).filter(InstituteProgramme.id.in_(prog_ids)).all()} if prog_ids else {}
    batch_ids = [i.batch_id for i in invs if i.batch_id]
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.id.in_(batch_ids)).all()} if batch_ids else {}

    return [
        {
            "id": i.id,
            "institute_id": i.institute_id,
            "institute_name": insts[i.institute_id].institute_name if i.institute_id in insts else "Institute",
            "programme_id": i.programme_id,
            "programme_title": progs.get(i.programme_id, ""),
            "batch_id": i.batch_id,
            "batch_name": batches.get(i.batch_id, ""),
            "invitee_role": i.invitee_role,
            "roll_number": i.roll_number,
            "message": i.message,
            "consent_text": i.consent_text,
            "status": i.status,
            "expires_at": i.expires_at,
            "created_at": i.created_at,
        }
        for i in invs
    ]


@router.post("/invitations/{invitation_id}/respond")
def respond_to_invitation(
    invitation_id: str,
    payload: InvitationRespondIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inv = db.query(InstituteInvitation).filter(InstituteInvitation.id == invitation_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Invitation not found")
    if inv.invitee_email.lower() != current_user.email.lower():
        raise HTTPException(status_code=403, detail="This invitation belongs to a different email address")
    if inv.status != "pending":
        raise HTTPException(status_code=400, detail=f"Invitation is already {inv.status}")
    if _ensure_aware(inv.expires_at) < utc_now():
        inv.status = "expired"
        db.commit()
        raise HTTPException(status_code=400, detail="Invitation has expired")

    now = utc_now()
    if payload.action == "decline":
        inv.status = "declined"
        inv.responded_at = now
        db.commit()
        return {"message": "Invitation declined", "status": "declined"}

    if not payload.consent_accepted:
        raise HTTPException(status_code=400, detail="Explicit consent is required to accept an institute invitation")

    inv.status = "accepted"
    inv.accepted_by_user_id = current_user.id
    inv.responded_at = now

    if inv.invitee_role == "student" and inv.batch_id and inv.programme_id:
        existing_enr = db.query(BatchEnrollment).filter(
            BatchEnrollment.batch_id == inv.batch_id,
            BatchEnrollment.student_user_id == current_user.id,
        ).first()
        if not existing_enr:
            db.add(
                BatchEnrollment(
                    institute_id=inv.institute_id,
                    programme_id=inv.programme_id,
                    batch_id=inv.batch_id,
                    student_user_id=current_user.id,
                    roll_number=inv.roll_number,
                    status="active",
                    consent_granted=True,
                    consent_granted_at=now,
                )
            )
    elif inv.invitee_role == "trainer":
        tr = db.query(InstituteTrainer).filter(
            InstituteTrainer.institute_id == inv.institute_id,
            func.lower(InstituteTrainer.email) == current_user.email.lower(),
        ).first()
        if tr:
            tr.user_id = current_user.id
            tr.status = "active"
        else:
            db.add(
                InstituteTrainer(
                    institute_id=inv.institute_id,
                    user_id=current_user.id,
                    email=current_user.email.lower(),
                    full_name=_user_name(current_user),
                    status="active",
                )
            )

    inst = db.query(Institute).filter(Institute.id == inv.institute_id).first()
    if inst:
        _create_notification(
            db,
            inst.user_id,
            "invitation_accepted",
            f"Invitation accepted by {_user_name(current_user)}",
            f"{current_user.email} accepted your {inv.invitee_role} invitation.",
        )

    db.commit()
    return {"message": "Invitation accepted", "status": "accepted"}


@router.get("/my-institutes")
def get_my_enrolled_institutes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enrs = db.query(BatchEnrollment).filter(
        BatchEnrollment.student_user_id == current_user.id,
        BatchEnrollment.status == "active",
    ).all()
    inst_ids = list({e.institute_id for e in enrs})
    insts = {i.id: i for i in db.query(Institute).filter(Institute.id.in_(inst_ids)).all()} if inst_ids else {}
    progs = {p.id: p.title for p in db.query(InstituteProgramme).filter(InstituteProgramme.id.in_([e.programme_id for e in enrs])).all()} if enrs else {}
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.id.in_([e.batch_id for e in enrs])).all()} if enrs else {}
    certs = db.query(InstituteCertificate).filter(
        InstituteCertificate.student_user_id == current_user.id,
        InstituteCertificate.status == "active",
    ).all()

    enrolled_items = []
    for e in enrs:
        att_rows = db.query(AttendanceRecord).filter(
            AttendanceRecord.batch_id == e.batch_id,
            AttendanceRecord.student_user_id == current_user.id,
        ).all()
        att_pct = round((sum(1 for a in att_rows if a.status in ("present", "late")) / len(att_rows)) * 100.0, 1) if att_rows else 0.0
        enrolled_items.append({
            "enrollment_id": e.id,
            "institute_id": e.institute_id,
            "institute_name": insts[e.institute_id].institute_name if e.institute_id in insts else "Institute",
            "programme_id": e.programme_id,
            "programme_title": progs.get(e.programme_id, ""),
            "batch_id": e.batch_id,
            "batch_name": batches.get(e.batch_id, ""),
            "roll_number": e.roll_number,
            "consent_granted": e.consent_granted,
            "consent_granted_at": e.consent_granted_at,
            "attendance_percentage": att_pct,
        })

    return {
        "enrollments": enrolled_items,
        "certificates": [
            {
                "id": c.id,
                "certificate_title": c.certificate_title,
                "verification_code": c.verification_code,
                "skills_certified": c.skills_certified,
                "grade_or_score": c.grade_or_score,
                "issued_at": c.issued_at,
                "status": c.status,
            }
            for c in certs
        ],
    }


# ---------- Trainers ----------

@router.get("/trainers")
def list_trainers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    trainers = db.query(InstituteTrainer).filter(InstituteTrainer.institute_id == inst.id).all()
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id).all()}
    return [
        {
            "id": t.id,
            "user_id": t.user_id,
            "email": t.email,
            "full_name": t.full_name,
            "specialization": t.specialization,
            "bio": t.bio,
            "status": t.status,
            "assignments": [
                {
                    "id": a.id,
                    "programme_id": a.programme_id,
                    "batch_id": a.batch_id,
                    "batch_name": batches.get(a.batch_id, ""),
                    "role_label": a.role_label,
                }
                for a in t.assignments
            ],
        }
        for t in trainers
    ]


@router.post("/trainers", status_code=status.HTTP_201_CREATED)
def add_trainer(
    payload: TrainerCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    email_norm = payload.email.strip().lower()
    existing = db.query(InstituteTrainer).filter(
        InstituteTrainer.institute_id == inst.id, func.lower(InstituteTrainer.email) == email_norm
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Trainer already exists in this institute")

    user_obj = db.query(User).filter(func.lower(User.email) == email_norm).first()
    trainer = InstituteTrainer(
        institute_id=inst.id,
        user_id=user_obj.id if user_obj else None,
        email=email_norm,
        full_name=payload.full_name,
        specialization=payload.specialization,
        bio=payload.bio,
        status="active" if user_obj else "invited",
    )
    db.add(trainer)
    if user_obj:
        _create_notification(
            db,
            user_obj.id,
            "trainer_added",
            f"Added as Trainer at {inst.institute_name}",
            f"You have been added as a trainer at {inst.institute_name}.",
        )
    db.commit()
    db.refresh(trainer)
    return trainer


@router.post("/trainers/{trainer_id}/assign")
def assign_trainer_to_batch(
    trainer_id: str,
    payload: TrainerAssignIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    trainer = db.query(InstituteTrainer).filter(
        InstituteTrainer.id == trainer_id, InstituteTrainer.institute_id == inst.id
    ).first()
    if not trainer:
        raise HTTPException(status_code=404, detail="Trainer not found")
    batch = db.query(InstituteBatch).filter(
        InstituteBatch.id == payload.batch_id,
        InstituteBatch.programme_id == payload.programme_id,
        InstituteBatch.institute_id == inst.id,
    ).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found for programme in this institute")

    existing = db.query(TrainerAssignment).filter(
        TrainerAssignment.trainer_id == trainer.id, TrainerAssignment.batch_id == batch.id
    ).first()
    if existing:
        return {"message": "Trainer already assigned to this batch", "id": existing.id}

    assign = TrainerAssignment(
        institute_id=inst.id,
        trainer_id=trainer.id,
        programme_id=payload.programme_id,
        batch_id=batch.id,
        role_label=payload.role_label,
    )
    db.add(assign)
    if trainer.user_id:
        _create_notification(
            db,
            trainer.user_id,
            "batch_assignment",
            f"Assigned to batch {batch.batch_name}",
            f"{inst.institute_name} assigned you as {payload.role_label} for {batch.batch_name}.",
        )
    db.commit()
    db.refresh(assign)
    return assign


# ---------- Dynamic QR Attendance ----------

@router.post("/attendance/sessions", status_code=status.HTTP_201_CREATED)
def create_attendance_session(
    payload: AttendanceSessionCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    batch = _assert_batch_access(db, inst.id, trainer, payload.batch_id)

    now = utc_now()
    session = AttendanceSession(
        institute_id=inst.id,
        programme_id=batch.programme_id,
        batch_id=batch.id,
        created_by_user_id=current_user.id,
        session_title=payload.session_title,
        session_date=now,
        qr_token=secrets.token_urlsafe(24),
        token_expires_at=now + timedelta(minutes=payload.valid_minutes),
        is_active=True,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


@router.get("/attendance/sessions")
def list_attendance_sessions(
    batch_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    q = db.query(AttendanceSession).filter(AttendanceSession.institute_id == inst.id)
    if batch_id:
        _assert_batch_access(db, inst.id, trainer, batch_id)
        q = q.filter(AttendanceSession.batch_id == batch_id)
    elif not is_manager and trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        q = q.filter(AttendanceSession.batch_id.in_(assigned or {"__none__"}))

    sessions = q.order_by(AttendanceSession.created_at.desc()).all()
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id).all()}
    return [
        {
            "id": s.id,
            "batch_id": s.batch_id,
            "batch_name": batches.get(s.batch_id, ""),
            "session_title": s.session_title,
            "session_date": s.session_date,
            "qr_token": s.qr_token,
            "token_expires_at": s.token_expires_at,
            "is_active": s.is_active,
            "present_count": sum(1 for r in s.records if r.status in ("present", "late")),
            "total_records": len(s.records),
        }
        for s in sessions
    ]


@router.post("/attendance/sessions/{session_id}/refresh-qr")
def refresh_attendance_qr(
    session_id: str,
    valid_minutes: int = Query(10, ge=1, le=180),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    sess = db.query(AttendanceSession).filter(
        AttendanceSession.id == session_id, AttendanceSession.institute_id == inst.id
    ).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Attendance session not found")
    _assert_batch_access(db, inst.id, trainer, sess.batch_id)

    sess.qr_token = secrets.token_urlsafe(24)
    sess.token_expires_at = utc_now() + timedelta(minutes=valid_minutes)
    sess.is_active = True
    db.commit()
    db.refresh(sess)
    return sess


@router.get("/attendance/sessions/{session_id}/records")
def get_session_attendance_records(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    sess = db.query(AttendanceSession).filter(
        AttendanceSession.id == session_id, AttendanceSession.institute_id == inst.id
    ).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Attendance session not found")
    _assert_batch_access(db, inst.id, trainer, sess.batch_id)

    enrs = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == sess.batch_id, BatchEnrollment.status == "active"
    ).all()
    records_by_student = {r.student_user_id: r for r in sess.records}
    student_ids = [e.student_user_id for e in enrs]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}

    rows = []
    for e in enrs:
        u = users.get(e.student_user_id)
        rec = records_by_student.get(e.student_user_id)
        rows.append({
            "student_user_id": e.student_user_id,
            "full_name": _user_name(u, "Student"),
            "email": u.email if u else "",
            "roll_number": e.roll_number,
            "status": rec.status if rec else "unmarked",
            "marked_via": rec.marked_via if rec else None,
            "marked_at": rec.marked_at if rec else None,
            "audit_count": len(rec.audit_logs) if rec else 0,
        })
    return {"session": {"id": sess.id, "title": sess.session_title, "batch_id": sess.batch_id}, "records": rows}


@router.post("/attendance/scan")
def student_scan_qr_attendance(
    payload: AttendanceScanIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sess = db.query(AttendanceSession).filter(AttendanceSession.qr_token == payload.qr_token.strip()).first()
    if not sess or not sess.is_active:
        raise HTTPException(status_code=404, detail="Invalid or inactive QR attendance token")

    now = utc_now()
    if _ensure_aware(sess.token_expires_at) < now:
        raise HTTPException(status_code=400, detail="QR attendance token has expired. Ask your trainer to refresh the QR code.")

    enr = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == sess.batch_id,
        BatchEnrollment.student_user_id == current_user.id,
        BatchEnrollment.status == "active",
    ).first()
    if not enr:
        raise HTTPException(status_code=403, detail="You are not actively enrolled in the batch for this attendance session")

    existing = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == sess.id,
        AttendanceRecord.student_user_id == current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=409, detail="Attendance already marked for this session")

    rec = AttendanceRecord(
        session_id=sess.id,
        institute_id=sess.institute_id,
        batch_id=sess.batch_id,
        student_user_id=current_user.id,
        status="present",
        marked_via="qr",
        marked_by_user_id=current_user.id,
        marked_at=now,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"message": "Attendance marked successfully", "session_title": sess.session_title, "marked_at": rec.marked_at, "status": rec.status}


@router.post("/attendance/manual")
def manual_attendance_correction(
    payload: AttendanceManualIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    sess = db.query(AttendanceSession).filter(
        AttendanceSession.id == payload.session_id, AttendanceSession.institute_id == inst.id
    ).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Attendance session not found")
    _assert_batch_access(db, inst.id, trainer, sess.batch_id)

    enr = db.query(BatchEnrollment).filter(
        BatchEnrollment.batch_id == sess.batch_id,
        BatchEnrollment.student_user_id == payload.student_user_id,
        BatchEnrollment.status == "active",
    ).first()
    if not enr:
        raise HTTPException(status_code=404, detail="Student is not actively enrolled in this batch")

    now = utc_now()
    rec = db.query(AttendanceRecord).filter(
        AttendanceRecord.session_id == sess.id,
        AttendanceRecord.student_user_id == payload.student_user_id,
    ).first()

    prev_status = rec.status if rec else None
    if rec:
        rec.status = payload.status
        rec.marked_via = "manual"
        rec.marked_by_user_id = current_user.id
        rec.marked_at = now
        rec.notes = payload.reason
    else:
        rec = AttendanceRecord(
            session_id=sess.id,
            institute_id=inst.id,
            batch_id=sess.batch_id,
            student_user_id=payload.student_user_id,
            status=payload.status,
            marked_via="manual",
            marked_by_user_id=current_user.id,
            marked_at=now,
            notes=payload.reason,
        )
        db.add(rec)
        db.flush()

    audit = AttendanceAuditLog(
        attendance_record_id=rec.id,
        institute_id=inst.id,
        actor_user_id=current_user.id,
        previous_status=prev_status,
        new_status=payload.status,
        reason=payload.reason.strip(),
    )
    db.add(audit)
    _create_notification(
        db,
        payload.student_user_id,
        "attendance_update",
        f"Attendance updated for {sess.session_title}",
        f"Your attendance was marked '{payload.status}' manually. Reason: {payload.reason.strip()}",
    )
    db.commit()
    return {"message": "Attendance updated with audit log", "record_id": rec.id, "audit_id": audit.id, "status": rec.status}


@router.get("/attendance/reports")
def get_attendance_reports(
    period: str = Query("monthly", pattern="^(daily|weekly|monthly)$"),
    batch_id: Optional[str] = None,
    programme_id: Optional[str] = None,
    export_format: str = Query("json", pattern="^(json|csv)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    days = 1 if period == "daily" else (7 if period == "weekly" else 30)
    since = utc_now() - timedelta(days=days)

    q = db.query(AttendanceRecord).filter(
        AttendanceRecord.institute_id == inst.id,
        AttendanceRecord.marked_at >= since,
    )
    if batch_id:
        _assert_batch_access(db, inst.id, trainer, batch_id)
        q = q.filter(AttendanceRecord.batch_id == batch_id)
    elif not is_manager and trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        q = q.filter(AttendanceRecord.batch_id.in_(assigned or {"__none__"}))

    if programme_id:
        prog_batches = [b.id for b in db.query(InstituteBatch).filter(InstituteBatch.programme_id == programme_id).all()]
        q = q.filter(AttendanceRecord.batch_id.in_(prog_batches or ["__none__"]))

    records = q.order_by(AttendanceRecord.marked_at.desc()).all()
    student_ids = list({r.student_user_id for r in records})
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}
    batches = {b.id: b.batch_name for b in db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id).all()}
    sessions = {s.id: s.session_title for s in db.query(AttendanceSession).filter(AttendanceSession.institute_id == inst.id).all()}

    rows = [
        {
            "record_id": r.id,
            "session_title": sessions.get(r.session_id, ""),
            "batch_name": batches.get(r.batch_id, ""),
            "student_name": _user_name(users.get(r.student_user_id), ""),
            "student_email": users[r.student_user_id].email if r.student_user_id in users else "",
            "status": r.status,
            "marked_via": r.marked_via,
            "marked_at": r.marked_at.isoformat() if r.marked_at else "",
        }
        for r in records
    ]

    if export_format == "csv":
        buf = io.StringIO()
        writer = csv.DictWriter(
            buf,
            fieldnames=["record_id", "session_title", "batch_name", "student_name", "student_email", "status", "marked_via", "marked_at"],
        )
        writer.writeheader()
        writer.writerows(rows)
        return Response(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="attendance_{period}.csv"'},
        )

    present_count = sum(1 for r in records if r.status in ("present", "late"))
    return {
        "period": period,
        "total_records": len(records),
        "present_count": present_count,
        "attendance_rate": round((present_count / len(records)) * 100.0, 1) if records else 0.0,
        "rows": rows,
    }


# ---------- Assessments & Grading ----------

@router.get("/assessments")
def list_assessments(
    programme_id: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, is_manager = _resolve_institute_actor(db, current_user, require_manager=False)
    q = db.query(InstituteAssessment).filter(InstituteAssessment.institute_id == inst.id)
    if programme_id:
        q = q.filter(InstituteAssessment.programme_id == programme_id)
    if not is_manager and trainer is not None:
        assigned = _assigned_batch_ids(db, trainer)
        q = q.filter(InstituteAssessment.batch_id.in_(assigned or {"__none__"}))
    assessments = q.order_by(InstituteAssessment.created_at.desc()).all()
    return [
        {
            "id": a.id,
            "programme_id": a.programme_id,
            "batch_id": a.batch_id,
            "quiz_id": a.quiz_id,
            "title": a.title,
            "assessment_type": a.assessment_type,
            "description": a.description,
            "skills_evaluated": a.skills_evaluated,
            "max_score": a.max_score,
            "passing_score": a.passing_score,
            "submission_count": len(a.submissions),
            "created_at": a.created_at,
        }
        for a in assessments
    ]


@router.post("/assessments", status_code=status.HTTP_201_CREATED)
def create_assessment(
    payload: AssessmentCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    prog = db.query(InstituteProgramme).filter(
        InstituteProgramme.id == payload.programme_id, InstituteProgramme.institute_id == inst.id
    ).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found")
    if payload.batch_id:
        _assert_batch_access(db, inst.id, trainer, payload.batch_id)

    assess = InstituteAssessment(
        institute_id=inst.id,
        created_by_user_id=current_user.id,
        **payload.model_dump(),
    )
    db.add(assess)
    db.commit()
    db.refresh(assess)
    return assess


@router.get("/assessments/{assessment_id}/submissions")
def list_assessment_submissions(
    assessment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    assess = db.query(InstituteAssessment).filter(
        InstituteAssessment.id == assessment_id, InstituteAssessment.institute_id == inst.id
    ).first()
    if not assess:
        raise HTTPException(status_code=404, detail="Assessment not found")
    if assess.batch_id:
        _assert_batch_access(db, inst.id, trainer, assess.batch_id)

    student_ids = [s.student_user_id for s in assess.submissions]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}
    return [
        {
            "id": s.id,
            "student_user_id": s.student_user_id,
            "student_name": _user_name(users.get(s.student_user_id), "Student"),
            "submission_url": s.submission_url,
            "submission_notes": s.submission_notes,
            "score": s.score,
            "feedback": s.feedback,
            "status": s.status,
            "submitted_at": s.submitted_at,
            "graded_at": s.graded_at,
        }
        for s in assess.submissions
    ]


@router.post("/assessments/{assessment_id}/submit", status_code=status.HTTP_201_CREATED)
def submit_institute_assessment(
    assessment_id: str,
    payload: AssessmentSubmitIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assess = db.query(InstituteAssessment).filter(InstituteAssessment.id == assessment_id).first()
    if not assess:
        raise HTTPException(status_code=404, detail="Assessment not found")

    enr_q = db.query(BatchEnrollment).filter(
        BatchEnrollment.programme_id == assess.programme_id,
        BatchEnrollment.student_user_id == current_user.id,
        BatchEnrollment.status == "active",
    )
    if assess.batch_id:
        enr_q = enr_q.filter(BatchEnrollment.batch_id == assess.batch_id)
    if not enr_q.first():
        raise HTTPException(status_code=403, detail="You are not enrolled in this programme/batch")

    existing = db.query(AssessmentSubmission).filter(
        AssessmentSubmission.assessment_id == assess.id,
        AssessmentSubmission.student_user_id == current_user.id,
    ).first()
    if existing:
        existing.submission_url = payload.submission_url
        existing.submission_notes = payload.submission_notes
        existing.quiz_attempt_id = payload.quiz_attempt_id
        existing.status = "submitted"
        existing.submitted_at = utc_now()
        sub = existing
    else:
        sub = AssessmentSubmission(
            assessment_id=assess.id,
            student_user_id=current_user.id,
            quiz_attempt_id=payload.quiz_attempt_id,
            submission_url=payload.submission_url,
            submission_notes=payload.submission_notes,
            status="submitted",
        )
        db.add(sub)
    db.commit()
    db.refresh(sub)
    return sub


@router.post("/assessments/{assessment_id}/submissions/{submission_id}/grade")
def grade_institute_assessment(
    assessment_id: str,
    submission_id: str,
    payload: AssessmentGradeIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, trainer, _ = _resolve_institute_actor(db, current_user, require_manager=False)
    assess = db.query(InstituteAssessment).filter(
        InstituteAssessment.id == assessment_id, InstituteAssessment.institute_id == inst.id
    ).first()
    if not assess:
        raise HTTPException(status_code=404, detail="Assessment not found")
    if assess.batch_id:
        _assert_batch_access(db, inst.id, trainer, assess.batch_id)

    sub = db.query(AssessmentSubmission).filter(
        AssessmentSubmission.id == submission_id, AssessmentSubmission.assessment_id == assess.id
    ).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    sub.score = min(payload.score, assess.max_score)
    sub.feedback = payload.feedback
    sub.status = "graded"
    sub.graded_by_user_id = current_user.id
    sub.graded_at = utc_now()

    pct = round((sub.score / max(1.0, assess.max_score)) * 100.0, 1)
    if assess.skills_evaluated:
        record_skill_evidence(
            db=db,
            student_user_id=sub.student_user_id,
            skill_names=assess.skills_evaluated,
            source_type="institute_assessment",
            source_id=assess.id,
            source_title=f"{assess.title} ({inst.institute_name})",
            score_awarded=pct,
            weight=1.5,
            is_verified=True,
            verified_by_user_id=current_user.id,
            notes=payload.feedback or f"Graded {sub.score}/{assess.max_score}",
        )

    _create_notification(
        db,
        sub.student_user_id,
        "assessment_graded",
        f"Assessment graded: {assess.title}",
        f"You scored {sub.score}/{assess.max_score} ({pct}%).",
    )
    db.commit()
    db.refresh(sub)
    return sub


# ---------- Certificates & Public Verification ----------

@router.get("/certificates")
def list_certificates(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    certs = db.query(InstituteCertificate).filter(InstituteCertificate.institute_id == inst.id).order_by(InstituteCertificate.issued_at.desc()).all()
    student_ids = [c.student_user_id for c in certs]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()} if student_ids else {}
    return [
        {
            "id": c.id,
            "programme_id": c.programme_id,
            "student_user_id": c.student_user_id,
            "student_name": _user_name(users.get(c.student_user_id), "Student"),
            "certificate_title": c.certificate_title,
            "verification_code": c.verification_code,
            "skills_certified": c.skills_certified,
            "grade_or_score": c.grade_or_score,
            "status": c.status,
            "issued_at": c.issued_at,
        }
        for c in certs
    ]


@router.post("/certificates", status_code=status.HTTP_201_CREATED)
def issue_certificate(
    payload: CertificateIssueIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    prog = db.query(InstituteProgramme).filter(
        InstituteProgramme.id == payload.programme_id, InstituteProgramme.institute_id == inst.id
    ).first()
    if not prog:
        raise HTTPException(status_code=404, detail="Programme not found in this institute")

    enr = db.query(BatchEnrollment).filter(
        BatchEnrollment.institute_id == inst.id,
        BatchEnrollment.programme_id == prog.id,
        BatchEnrollment.student_user_id == payload.student_user_id,
    ).first()
    if not enr:
        raise HTTPException(status_code=400, detail="Student is not enrolled in this programme at your institute")

    dup = db.query(InstituteCertificate).filter(
        InstituteCertificate.institute_id == inst.id,
        InstituteCertificate.programme_id == prog.id,
        InstituteCertificate.student_user_id == payload.student_user_id,
        InstituteCertificate.status == "active",
    ).first()
    if dup:
        raise HTTPException(status_code=409, detail="An active certificate has already been issued to this student for this programme")

    code = f"SG-{secrets.token_hex(5).upper()}"
    skills = payload.skills_certified or prog.skills_covered or []
    cert = InstituteCertificate(
        institute_id=inst.id,
        programme_id=prog.id,
        batch_id=payload.batch_id or enr.batch_id,
        student_user_id=payload.student_user_id,
        issued_by_user_id=current_user.id,
        certificate_title=payload.certificate_title,
        verification_code=code,
        skills_certified=skills,
        grade_or_score=payload.grade_or_score,
        status="active",
    )
    db.add(cert)
    db.flush()

    if skills:
        record_skill_evidence(
            db=db,
            student_user_id=payload.student_user_id,
            skill_names=skills,
            source_type="certificate",
            source_id=cert.id,
            source_title=f"{cert.certificate_title} ({inst.institute_name})",
            score_awarded=82.0,
            weight=1.5,
            is_verified=True,
            verified_by_user_id=current_user.id,
            notes=f"Certified via {code}",
        )

    _create_notification(
        db,
        payload.student_user_id,
        "certificate_issued",
        f"Certificate Issued: {cert.certificate_title}",
        f"{inst.institute_name} issued your certificate (Code: {code}).",
    )
    db.commit()
    db.refresh(cert)
    return cert


@router.post("/certificates/{certificate_id}/revoke")
def revoke_certificate(
    certificate_id: str,
    payload: CertificateRevokeIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst, _, _ = _resolve_institute_actor(db, current_user, require_manager=True)
    cert = db.query(InstituteCertificate).filter(
        InstituteCertificate.id == certificate_id, InstituteCertificate.institute_id == inst.id
    ).first()
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found")
    cert.status = "revoked"
    cert.revoked_at = utc_now()
    cert.revoke_reason = payload.reason
    db.commit()
    return {"message": "Certificate revoked", "verification_code": cert.verification_code, "status": cert.status}


@router.get("/certificates/verify/{verification_code}")
def public_verify_certificate(
    verification_code: str,
    db: Session = Depends(get_db),
):
    """
    Public verification endpoint: NO authentication required.
    Returns ONLY public verification fields; never leaks private student/institute contact info.
    """
    cert = db.query(InstituteCertificate).filter(
        InstituteCertificate.verification_code == verification_code.strip().upper()
    ).first()
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate verification code not found")

    inst = db.query(Institute).filter(Institute.id == cert.institute_id).first()
    prog = db.query(InstituteProgramme).filter(InstituteProgramme.id == cert.programme_id).first()
    student = db.query(User).filter(User.id == cert.student_user_id).first()

    return {
        "valid": cert.status == "active",
        "status": cert.status,
        "verification_code": cert.verification_code,
        "certificate_title": cert.certificate_title,
        "student_name": _user_name(student, "Verified Learner"),
        "institute_name": inst.institute_name if inst else "Verified Institute",
        "institute_verified": inst.is_verified if inst else False,
        "programme_title": prog.title if prog else "",
        "skills_certified": cert.skills_certified,
        "grade_or_score": cert.grade_or_score,
        "issued_at": cert.issued_at,
        "revoked_at": cert.revoked_at,
    }
