from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.institute_mgmt import (
    BatchEnrollment,
    InstituteTrainer,
    SkillCorrectionRequest,
    StudentSkill,
    TrainerAssignment,
)
from app.models.learning import Notification
from app.models.organization import Institute
from app.models.user import User
from app.services.skill_service import PROFICIENCY_LEVELS, record_skill_evidence

router = APIRouter()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SkillCorrectionRequestIn(BaseModel):
    student_skill_id: str
    requested_level: str = Field(..., pattern="^(Beginner|Basic|Intermediate|Advanced|Expert)$")
    reason: str = Field(..., min_length=5, max_length=1000)
    supporting_url: Optional[str] = Field(None, max_length=500)


class SkillCorrectionReviewIn(BaseModel):
    action: str = Field(..., pattern="^(approve|reject)$")
    review_notes: Optional[str] = Field(None, max_length=500)
    awarded_score: Optional[float] = Field(None, ge=0.0, le=100.0)


class VerifyStudentSkillIn(BaseModel):
    student_user_id: str
    skill_name: str = Field(..., min_length=1, max_length=120)
    category: str = Field("Technical", max_length=80)
    score_awarded: float = Field(..., ge=0.0, le=100.0)
    notes: Optional[str] = Field(None, max_length=500)


def _authorize_student_verifier(db: Session, current_user: User, student_user_id: str) -> Institute:
    """Only an institute manager or assigned trainer with an active enrollment for student_user_id may verify."""
    if current_user.role in ("institute", "admin"):
        inst = db.query(Institute).filter(Institute.user_id == current_user.id).first()
        if inst:
            enr = db.query(BatchEnrollment).filter(
                BatchEnrollment.institute_id == inst.id,
                BatchEnrollment.student_user_id == student_user_id,
                BatchEnrollment.status == "active",
            ).first()
            if enr:
                return inst

    trainer = db.query(InstituteTrainer).filter(
        InstituteTrainer.user_id == current_user.id,
        InstituteTrainer.status == "active",
    ).first()
    if trainer:
        assigned_batches = [
            r[0] for r in db.query(TrainerAssignment.batch_id).filter(TrainerAssignment.trainer_id == trainer.id).all()
        ]
        if assigned_batches:
            enr = db.query(BatchEnrollment).filter(
                BatchEnrollment.institute_id == trainer.institute_id,
                BatchEnrollment.batch_id.in_(assigned_batches),
                BatchEnrollment.student_user_id == student_user_id,
                BatchEnrollment.status == "active",
            ).first()
            if enr:
                inst = db.query(Institute).filter(Institute.id == trainer.institute_id).first()
                if inst:
                    return inst

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="You are not authorized to verify or review skills for this student.",
    )


@router.get("/me")
def get_my_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skills = (
        db.query(StudentSkill)
        .filter(StudentSkill.student_user_id == current_user.id)
        .order_by(StudentSkill.score.desc())
        .all()
    )

    by_category: dict[str, list] = {}
    breakdown = {lvl: 0 for lvl in PROFICIENCY_LEVELS}
    verified_count = 0

    for s in skills:
        breakdown[s.proficiency_level] = breakdown.get(s.proficiency_level, 0) + 1
        if s.verification_status in ("trainer_verified", "institute_verified"):
            verified_count += 1
        item = {
            "id": s.id,
            "skill_name": s.skill_name,
            "category": s.category,
            "proficiency_level": s.proficiency_level,
            "score": s.score,
            "verification_status": s.verification_status,
            "evidence_count": s.evidence_count,
            "last_assessed_at": s.last_assessed_at,
        }
        by_category.setdefault(s.category or "Technical", []).append(item)

    avg_score = round(sum(s.score for s in skills) / len(skills), 1) if skills else 0.0
    return {
        "summary": {
            "total_skills": len(skills),
            "verified_skills": verified_count,
            "average_score": avg_score,
            "proficiency_breakdown": breakdown,
        },
        "categories": by_category,
        "skills": [
            {
                "id": s.id,
                "skill_name": s.skill_name,
                "category": s.category,
                "proficiency_level": s.proficiency_level,
                "score": s.score,
                "verification_status": s.verification_status,
                "evidence_count": s.evidence_count,
                "last_assessed_at": s.last_assessed_at,
            }
            for s in skills
        ],
    }


@router.get("/me/{skill_id}")
def get_my_skill_detail(
    skill_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skill = db.query(StudentSkill).filter(
        StudentSkill.id == skill_id,
        StudentSkill.student_user_id == current_user.id,
    ).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")

    return {
        "id": skill.id,
        "skill_name": skill.skill_name,
        "category": skill.category,
        "proficiency_level": skill.proficiency_level,
        "score": skill.score,
        "verification_status": skill.verification_status,
        "evidence_count": skill.evidence_count,
        "last_assessed_at": skill.last_assessed_at,
        "evidence_items": [
            {
                "id": e.id,
                "source_type": e.source_type,
                "source_id": e.source_id,
                "source_title": e.source_title,
                "score_awarded": e.score_awarded,
                "is_verified": e.is_verified,
                "notes": e.notes,
                "created_at": e.created_at,
            }
            for e in sorted(skill.evidence_items, key=lambda x: x.created_at, reverse=True)
        ],
        "history_items": [
            {
                "id": h.id,
                "previous_level": h.previous_level,
                "new_level": h.new_level,
                "previous_score": h.previous_score,
                "new_score": h.new_score,
                "trigger_source": h.trigger_source,
                "notes": h.notes,
                "assessed_at": h.assessed_at,
            }
            for h in sorted(skill.history_items, key=lambda x: x.assessed_at, reverse=True)
        ],
        "correction_requests": [
            {
                "id": c.id,
                "requested_level": c.requested_level,
                "reason": c.reason,
                "supporting_url": c.supporting_url,
                "status": c.status,
                "review_notes": c.review_notes,
                "created_at": c.created_at,
            }
            for c in sorted(skill.correction_requests, key=lambda x: x.created_at, reverse=True)
        ],
    }


@router.post("/me/correction-request", status_code=status.HTTP_201_CREATED)
def submit_skill_correction_request(
    payload: SkillCorrectionRequestIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Students cannot self-verify skills; they submit a correction request for trainer/institute review."""
    skill = db.query(StudentSkill).filter(
        StudentSkill.id == payload.student_skill_id,
        StudentSkill.student_user_id == current_user.id,
    ).first()
    if not skill:
        raise HTTPException(status_code=404, detail="Skill not found")

    req = SkillCorrectionRequest(
        student_skill_id=skill.id,
        student_user_id=current_user.id,
        requested_level=payload.requested_level,
        reason=payload.reason,
        supporting_url=payload.supporting_url,
        status="pending",
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


@router.get("/correction-requests")
def list_institute_correction_requests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List pending skill correction requests for students enrolled in the actor's institute/batches."""
    student_ids: set[str] = set()
    if current_user.role in ("institute", "admin"):
        inst = db.query(Institute).filter(Institute.user_id == current_user.id).first()
        if inst:
            student_ids = {
                r[0]
                for r in db.query(BatchEnrollment.student_user_id)
                .filter(BatchEnrollment.institute_id == inst.id, BatchEnrollment.status == "active")
                .all()
            }
    else:
        trainer = db.query(InstituteTrainer).filter(
            InstituteTrainer.user_id == current_user.id, InstituteTrainer.status == "active"
        ).first()
        if trainer:
            assigned_batches = [
                r[0] for r in db.query(TrainerAssignment.batch_id).filter(TrainerAssignment.trainer_id == trainer.id).all()
            ]
            if assigned_batches:
                student_ids = {
                    r[0]
                    for r in db.query(BatchEnrollment.student_user_id)
                    .filter(BatchEnrollment.batch_id.in_(assigned_batches), BatchEnrollment.status == "active")
                    .all()
                }

    if not student_ids:
        return []

    reqs = (
        db.query(SkillCorrectionRequest)
        .filter(SkillCorrectionRequest.student_user_id.in_(student_ids))
        .order_by(SkillCorrectionRequest.created_at.desc())
        .all()
    )
    users = {u.id: u for u in db.query(User).filter(User.id.in_(student_ids)).all()}
    skills = {s.id: s for s in db.query(StudentSkill).filter(StudentSkill.id.in_([r.student_skill_id for r in reqs])).all()} if reqs else {}

    return [
        {
            "id": r.id,
            "student_user_id": r.student_user_id,
            "student_name": (
                users[r.student_user_id].profile.full_name
                if r.student_user_id in users and users[r.student_user_id].profile and users[r.student_user_id].profile.full_name
                else (users[r.student_user_id].email.split("@")[0] if r.student_user_id in users else "Student")
            ),
            "skill_name": skills[r.student_skill_id].skill_name if r.student_skill_id in skills else "",
            "current_level": skills[r.student_skill_id].proficiency_level if r.student_skill_id in skills else "",
            "requested_level": r.requested_level,
            "reason": r.reason,
            "supporting_url": r.supporting_url,
            "status": r.status,
            "created_at": r.created_at,
        }
        for r in reqs
    ]


@router.post("/correction-requests/{request_id}/review")
def review_skill_correction_request(
    request_id: str,
    payload: SkillCorrectionReviewIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = db.query(SkillCorrectionRequest).filter(SkillCorrectionRequest.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Correction request not found")
    if req.status != "pending":
        raise HTTPException(status_code=400, detail=f"Request is already {req.status}")

    inst = _authorize_student_verifier(db, current_user, req.student_user_id)
    skill = db.query(StudentSkill).filter(StudentSkill.id == req.student_skill_id).first()

    req.status = "approved" if payload.action == "approve" else "rejected"
    req.reviewed_by_user_id = current_user.id
    req.review_notes = payload.review_notes
    req.reviewed_at = utc_now()

    if payload.action == "approve" and skill:
        level_default_scores = {
            "Beginner": 25.0,
            "Basic": 45.0,
            "Intermediate": 68.0,
            "Advanced": 82.0,
            "Expert": 93.0,
        }
        score_val = payload.awarded_score if payload.awarded_score is not None else level_default_scores.get(req.requested_level, 65.0)
        record_skill_evidence(
            db=db,
            student_user_id=req.student_user_id,
            skill_names=[skill.skill_name],
            source_type="trainer_evaluation",
            source_id=req.id,
            source_title=f"Skill Review ({inst.institute_name})",
            score_awarded=score_val,
            weight=2.0,
            is_verified=True,
            verified_by_user_id=current_user.id,
            category=skill.category,
            notes=payload.review_notes or f"Approved correction to {req.requested_level}",
        )

    db.add(
        Notification(
            user_id=req.student_user_id,
            title=f"Skill Correction {req.status.title()}",
            message=f"Your request for {skill.skill_name if skill else 'skill'} was {req.status}.",
            link_view="skills",
            is_read=False,
        )
    )
    db.commit()
    db.refresh(req)
    return req


@router.post("/verify-student-skill")
def verify_student_skill(
    payload: VerifyStudentSkillIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    inst = _authorize_student_verifier(db, current_user, payload.student_user_id)
    updated = record_skill_evidence(
        db=db,
        student_user_id=payload.student_user_id,
        skill_names=[payload.skill_name],
        source_type="trainer_evaluation",
        source_id=f"eval-{inst.id}-{int(utc_now().timestamp())}",
        source_title=f"Trainer Verification ({inst.institute_name})",
        score_awarded=payload.score_awarded,
        weight=1.8,
        is_verified=True,
        verified_by_user_id=current_user.id,
        category=payload.category,
        notes=payload.notes,
    )
    db.add(
        Notification(
            user_id=payload.student_user_id,
            title=f"Skill Verified: {payload.skill_name}",
            message=f"{inst.institute_name} verified your {payload.skill_name} skill with score {payload.score_awarded}%.",
            link_view="skills",
            is_read=False,
        )
    )
    db.commit()
    return updated[0] if updated else {"message": "No skill recorded"}
