import secrets
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_organization, get_current_user
from app.core.database import get_db
from app.models.institute_mgmt import InstituteCertificate, StudentSkill
from app.models.learning import Notification
from app.models.organization import Organization
from app.models.phase4 import (
    AssignmentApplication,
    AssignmentMessage,
    AssignmentSubmission,
    AssignmentWorkspace,
    MicroAssignment,
    OrganizationReport,
    SavedAssignment,
    StudentProject,
    WorkExperienceRecord,
)
from app.models.user import User
from app.schemas.auth import OrganizationProfileOut
from app.services.skill_service import record_skill_evidence

router = APIRouter()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _user_name(u: Optional[User], fallback: str = "Student") -> str:
    if not u:
        return fallback
    if getattr(u, "profile", None) and u.profile.full_name:
        return u.profile.full_name
    return u.email.split("@")[0] if u.email else fallback


def _notify(db: Session, user_id: Optional[str], title: str, message: str, link_view: str = "micro-internships") -> None:
    if not user_id:
        return
    db.add(Notification(user_id=user_id, title=title[:200], message=message, link_view=link_view, is_read=False))


def _get_org_for_user(db: Session, user: User) -> Organization:
    org = db.query(Organization).filter(Organization.user_id == user.id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization profile not found.")
    return org


# ---------- Schemas ----------

class OrganizationUpdateIn(BaseModel):
    company_name: Optional[str] = Field(None, min_length=2, max_length=200)
    industry: Optional[str] = Field(None, max_length=120)
    website: Optional[str] = Field(None, max_length=255)
    company_size: Optional[str] = Field(None, max_length=80)
    description: Optional[str] = None
    contact_email: Optional[str] = Field(None, max_length=255)
    location: Optional[str] = Field(None, max_length=200)
    representative_name: Optional[str] = Field(None, max_length=150)
    representative_role: Optional[str] = Field(None, max_length=100)
    verification_doc_url: Optional[str] = Field(None, max_length=500)


class MicroAssignmentCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10)
    category: str = Field("Software Development", max_length=100)
    required_skills: List[str] = []
    required_education: str = Field("Any", max_length=100)
    difficulty: str = Field("Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    positions_available: int = Field(1, ge=1, le=100)
    estimated_workload: str = Field("5-10 hrs/week", max_length=120)
    expected_hours_per_week: int = Field(10, ge=1, le=45)
    duration_weeks: int = Field(2, ge=1, le=26)
    location: str = Field("Remote", max_length=150)
    is_remote: bool = True
    compensation_type: str = Field("stipend", pattern="^(paid|unpaid|stipend|fixed)$")
    compensation_amount: Optional[str] = Field(None, max_length=120)
    educational_value: Optional[str] = None
    deliverables: List[str] = []
    evaluation_criteria: List[str] = []
    required_documents: List[str] = []


class ApplicationCreateIn(BaseModel):
    statement: str = Field(..., min_length=10, max_length=2000)
    portfolio_url: Optional[str] = Field(None, max_length=500)


class ApplicationStatusIn(BaseModel):
    status: str = Field(..., pattern="^(under_review|shortlisted|selected|rejected)$")
    reviewer_notes: Optional[str] = None
    supervisor_name: Optional[str] = None
    instructions: Optional[str] = None


class AssignmentSubmitIn(BaseModel):
    submission_notes: str = Field(..., min_length=5)
    github_url: Optional[str] = Field(None, max_length=500)
    attachment_urls: List[str] = []


class AssignmentReviewIn(BaseModel):
    decision: str = Field(..., pattern="^(approved|revision_requested|rejected)$")
    performance_score: Optional[float] = Field(None, ge=0.0, le=100.0)
    review_feedback: str = Field(..., min_length=3)
    working_hours: Optional[int] = Field(None, ge=1, le=500)


class AssignmentMessageIn(BaseModel):
    workspace_id: Optional[str] = None
    message_type: str = Field("question", pattern="^(question|reply|announcement|reminder|revision)$")
    content: str = Field(..., min_length=2, max_length=2000)


class OrganizationReportIn(BaseModel):
    organization_id: str
    assignment_id: Optional[str] = None
    reason_category: str = Field(..., pattern="^(fake_org|misleading|exploitative_unpaid|fraudulent_payment|inappropriate)$")
    details: str = Field(..., min_length=10, max_length=2000)


# ---------- Organization Profile & Extended Dashboard ----------

@router.get("/me", response_model=OrganizationProfileOut)
def get_my_organization_profile(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    return _get_org_for_user(db, current_user)


@router.put("/me", response_model=OrganizationProfileOut)
def update_my_organization_profile(
    data: OrganizationUpdateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(org, k, v)
    db.commit()
    db.refresh(org)
    return org


@router.get("/dashboard")
def get_organization_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    assignments = db.query(MicroAssignment).filter(MicroAssignment.organization_id == org.id).all()
    a_ids = [a.id for a in assignments]

    apps = db.query(AssignmentApplication).filter(AssignmentApplication.assignment_id.in_(a_ids)).all() if a_ids else []
    workspaces = db.query(AssignmentWorkspace).filter(AssignmentWorkspace.organization_id == org.id).all()
    subs = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id.in_(a_ids)).all() if a_ids else []
    exps = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.organization_id == org.id).all()
    certs = [e for e in exps if e.certificate_code]

    return {
        "organization": OrganizationProfileOut.model_validate(org),
        "stats": {
            "posted_assignments": len(assignments),
            "active_tasks": sum(1 for a in assignments if a.status == "open"),
            "total_applications": len(apps),
            "selected_students": sum(1 for a in apps if a.status == "selected"),
            "ongoing_assignments": sum(1 for w in workspaces if w.status in ("active", "submitted", "revision_requested")),
            "submitted_work": len(subs),
            "pending_reviews": sum(1 for s in subs if s.status == "submitted"),
            "completed_assignments": sum(1 for w in workspaces if w.status in ("approved", "completed")),
            "issued_certificates": len(certs),
        },
        "recent_assignments": [
            {
                "id": a.id,
                "title": a.title,
                "status": a.status,
                "compensation_type": a.compensation_type,
                "compensation_amount": a.compensation_amount,
                "application_count": len(a.applications),
                "created_at": a.created_at,
            }
            for a in sorted(assignments, key=lambda x: x.created_at, reverse=True)[:5]
        ],
    }


# ---------- Organization: Post & Manage Micro-Internships ----------

@router.post("/assignments", status_code=status.HTTP_201_CREATED)
def create_micro_assignment(
    payload: MicroAssignmentCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    if not org.is_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only verified organizations can publish micro-internships. Please complete verification first.",
        )
    if payload.compensation_type == "unpaid" and not (payload.educational_value and len(payload.educational_value.strip()) >= 10):
        raise HTTPException(
            status_code=400,
            detail="Unpaid micro-internships must clearly state meaningful educational value.",
        )

    assign = MicroAssignment(
        organization_id=org.id,
        status="open",
        **payload.model_dump(),
    )
    db.add(assign)
    db.commit()
    db.refresh(assign)
    return assign


@router.get("/my-assignments")
def list_my_org_assignments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    items = (
        db.query(MicroAssignment)
        .filter(MicroAssignment.organization_id == org.id)
        .order_by(MicroAssignment.created_at.desc())
        .all()
    )
    return [
        {
            "id": a.id,
            "title": a.title,
            "category": a.category,
            "difficulty": a.difficulty,
            "required_skills": a.required_skills,
            "compensation_type": a.compensation_type,
            "compensation_amount": a.compensation_amount,
            "estimated_workload": a.estimated_workload,
            "duration_weeks": a.duration_weeks,
            "location": a.location,
            "is_remote": a.is_remote,
            "status": a.status,
            "application_count": len(a.applications),
            "created_at": a.created_at,
        }
        for a in items
    ]


@router.get("/assignments/{assignment_id}/applications")
def list_assignment_applications(
    assignment_id: str,
    status_filter: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    assign = db.query(MicroAssignment).filter(
        MicroAssignment.id == assignment_id, MicroAssignment.organization_id == org.id
    ).first()
    if not assign:
        raise HTTPException(status_code=404, detail="Assignment not found in your organization")

    q = db.query(AssignmentApplication).filter(AssignmentApplication.assignment_id == assign.id)
    if status_filter:
        q = q.filter(AssignmentApplication.status == status_filter)
    apps = q.order_by(AssignmentApplication.match_score.desc(), AssignmentApplication.applied_at.desc()).all()

    stu_ids = [a.student_user_id for a in apps]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(stu_ids)).all()} if stu_ids else {}
    return [
        {
            "id": a.id,
            "assignment_id": a.assignment_id,
            "student_user_id": a.student_user_id,
            "student_name": _user_name(users.get(a.student_user_id), "Student"),
            "statement": a.statement,
            "relevant_skills": a.relevant_skills,
            "relevant_projects": a.relevant_projects,
            "education_summary": a.education_summary,
            "portfolio_url": a.portfolio_url,
            "certificates_summary": a.certificates_summary,
            "match_score": a.match_score,
            "status": a.status,
            "reviewer_notes": a.reviewer_notes,
            "applied_at": a.applied_at,
        }
        for a in apps
    ]


@router.post("/applications/{application_id}/decision")
def decide_application(
    application_id: str,
    payload: ApplicationStatusIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    app_obj = db.query(AssignmentApplication).filter(AssignmentApplication.id == application_id).first()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found")

    assign = db.query(MicroAssignment).filter(
        MicroAssignment.id == app_obj.assignment_id, MicroAssignment.organization_id == org.id
    ).first()
    if not assign:
        raise HTTPException(status_code=403, detail="Cross-organization access denied")

    app_obj.status = payload.status
    if payload.reviewer_notes:
        app_obj.reviewer_notes = payload.reviewer_notes

    if payload.status == "selected":
        existing_ws = db.query(AssignmentWorkspace).filter(
            AssignmentWorkspace.assignment_id == assign.id,
            AssignmentWorkspace.student_user_id == app_obj.student_user_id,
        ).first()
        if not existing_ws:
            checklist = [{"title": d, "done": False} for d in (assign.deliverables or ["Review brief", "Submit final deliverable"])]
            ws = AssignmentWorkspace(
                assignment_id=assign.id,
                organization_id=org.id,
                student_user_id=app_obj.student_user_id,
                supervisor_name=payload.supervisor_name or org.representative_name or _user_name(current_user, org.company_name),
                supervisor_email=org.contact_email or current_user.email,
                instructions=payload.instructions or assign.description,
                task_checklist=checklist,
                status="active",
            )
            db.add(ws)

    _notify(
        db,
        app_obj.student_user_id,
        f"Application {payload.status.replace('_', ' ').title()}: {assign.title}",
        f"{org.company_name} updated your application status to {payload.status.replace('_', ' ')}.",
    )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@router.get("/workspaces")
def list_org_workspaces(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    wss = db.query(AssignmentWorkspace).filter(AssignmentWorkspace.organization_id == org.id).all()
    a_map = {a.id: a for a in db.query(MicroAssignment).filter(MicroAssignment.organization_id == org.id).all()}
    stu_ids = [w.student_user_id for w in wss]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(stu_ids)).all()} if stu_ids else {}

    return [
        {
            "id": w.id,
            "assignment_id": w.assignment_id,
            "assignment_title": a_map[w.assignment_id].title if w.assignment_id in a_map else "",
            "student_user_id": w.student_user_id,
            "student_name": _user_name(users.get(w.student_user_id), "Student"),
            "supervisor_name": w.supervisor_name,
            "status": w.status,
            "started_at": w.started_at,
            "submissions": [
                {
                    "id": s.id,
                    "version_number": s.version_number,
                    "submission_notes": s.submission_notes,
                    "github_url": s.github_url,
                    "attachment_urls": s.attachment_urls,
                    "status": s.status,
                    "performance_score": s.performance_score,
                    "review_feedback": s.review_feedback,
                    "submitted_at": s.submitted_at,
                }
                for s in sorted(w.submissions, key=lambda x: x.version_number, reverse=True)
            ],
        }
        for w in wss
    ]


@router.post("/submissions/{submission_id}/review")
def review_assignment_submission(
    submission_id: str,
    payload: AssignmentReviewIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    sub = db.query(AssignmentSubmission).filter(AssignmentSubmission.id == submission_id).first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")

    ws = db.query(AssignmentWorkspace).filter(
        AssignmentWorkspace.id == sub.workspace_id, AssignmentWorkspace.organization_id == org.id
    ).first()
    if not ws:
        raise HTTPException(status_code=403, detail="Cross-organization access denied")

    assign = db.query(MicroAssignment).filter(MicroAssignment.id == ws.assignment_id).first()
    student = db.query(User).filter(User.id == sub.student_user_id).first()
    now = utc_now()

    sub.status = payload.decision
    sub.performance_score = payload.performance_score
    sub.review_feedback = payload.review_feedback
    sub.reviewed_by_user_id = current_user.id
    sub.reviewed_at = now
    ws.status = "completed" if payload.decision == "approved" else payload.decision

    created_exp = None
    if payload.decision == "approved":
        ws.completed_at = now
        existing_exp = db.query(WorkExperienceRecord).filter(
            WorkExperienceRecord.assignment_id == ws.assignment_id,
            WorkExperienceRecord.student_user_id == ws.student_user_id,
        ).first()
        if not existing_exp:
            created_exp = WorkExperienceRecord(
                organization_id=org.id,
                assignment_id=ws.assignment_id,
                student_user_id=ws.student_user_id,
                student_name=_user_name(student, "Student"),
                organization_name=org.company_name,
                assignment_title=assign.title if assign else "Micro-Internship",
                assignment_description=assign.description if assign else "",
                skills_demonstrated=assign.required_skills if assign else [],
                start_date=ws.started_at,
                completion_date=now,
                working_hours=payload.working_hours or ((assign.expected_hours_per_week * assign.duration_weeks) if assign else 10),
                compensation_type=assign.compensation_type if assign else "stipend",
                supervisor_name=ws.supervisor_name,
                performance_score=payload.performance_score,
                performance_feedback=payload.review_feedback,
                verification_status="verified",
            )
            db.add(created_exp)
            db.flush()

        # Update Central Skill Repository with verified organization assignment evidence
        if assign and assign.required_skills:
            score_val = min(88.0, float(payload.performance_score or 80.0))
            record_skill_evidence(
                db=db,
                student_user_id=ws.student_user_id,
                skill_names=assign.required_skills,
                source_type="organization_assignment",
                source_id=ws.assignment_id,
                source_title=f"{assign.title} @ {org.company_name}",
                score_awarded=score_val,
                weight=1.5,
                is_verified=True,
                verified_by_user_id=current_user.id,
                category=assign.category,
                notes=f"Approved by {org.company_name}: {payload.review_feedback[:120]}",
            )

        _notify(
            db,
            ws.student_user_id,
            f"Work Approved & Verified Experience Created: {assign.title if assign else 'Assignment'}",
            f"{org.company_name} approved your submission and added verified work experience to your SkillGen profile.",
        )
    else:
        _notify(
            db,
            ws.student_user_id,
            f"Submission {payload.decision.replace('_', ' ').title()}: {assign.title if assign else 'Assignment'}",
            f"Feedback from {org.company_name}: {payload.review_feedback[:150]}",
        )

    db.commit()
    db.refresh(sub)
    return {"submission": sub, "workspace_status": ws.status, "work_experience_created": created_exp is not None}


@router.post("/work-experience/{exp_id}/certificate")
def issue_work_experience_certificate(
    exp_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    exp = db.query(WorkExperienceRecord).filter(
        WorkExperienceRecord.id == exp_id, WorkExperienceRecord.organization_id == org.id
    ).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Verified work experience record not found")
    if exp.certificate_code:
        return exp

    exp.certificate_code = f"SG-EXP-{secrets.token_hex(4).upper()}"
    exp.certificate_issued_at = utc_now()
    _notify(
        db,
        exp.student_user_id,
        f"Completion Certificate Issued: {exp.assignment_title}",
        f"{org.company_name} issued your micro-internship completion certificate ({exp.certificate_code}).",
    )
    db.commit()
    db.refresh(exp)
    return exp


@router.get("/work-experience/org")
def list_org_issued_work_experience(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_organization),
):
    org = _get_org_for_user(db, current_user)
    return (
        db.query(WorkExperienceRecord)
        .filter(WorkExperienceRecord.organization_id == org.id)
        .order_by(WorkExperienceRecord.completion_date.desc())
        .all()
    )


@router.get("/work-experience/verify/{certificate_code}")
def public_verify_experience_certificate(
    certificate_code: str,
    db: Session = Depends(get_db),
):
    exp = db.query(WorkExperienceRecord).filter(
        WorkExperienceRecord.certificate_code == certificate_code.strip().upper()
    ).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Experience certificate code not found")
    return {
        "valid": True,
        "certificate_code": exp.certificate_code,
        "student_name": exp.student_name,
        "organization_name": exp.organization_name,
        "assignment_title": exp.assignment_title,
        "skills_demonstrated": exp.skills_demonstrated,
        "completion_date": exp.completion_date,
        "working_hours": exp.working_hours,
        "compensation_type": exp.compensation_type,
        "verification_status": exp.verification_status,
    }


# ---------- Student Marketplace, AI Matching & Workspaces ----------

def _compute_student_match(assign: MicroAssignment, my_skills: list[StudentSkill], edu_level: str) -> dict:
    skill_map = {s.skill_name.lower(): s for s in my_skills}
    req = assign.required_skills or []
    matching = [r for r in req if r.lower() in skill_map]
    missing = [r for r in req if r.lower() not in skill_map]
    pct = round((len(matching) / max(1, len(req))) * 100.0, 1) if req else 75.0
    prep = (
        f"Review {', '.join(missing)} before applying." if missing else "Your existing skill profile covers all listed requirements."
    )
    elig = "Eligible" if (not req or len(matching) >= 1 or assign.difficulty == "Beginner") else "Build Missing Skills First"
    return {
        "match_percentage": pct,
        "matching_skills": matching,
        "missing_skills": missing,
        "recommended_preparation": prep,
        "eligibility_status": elig,
        "advisory_note": "Match percentage is advisory only and does not guarantee selection.",
    }


@router.get("/assignments/discover")
def discover_micro_assignments(
    search: Optional[str] = None,
    skill: Optional[str] = None,
    location: Optional[str] = None,
    remote_only: Optional[bool] = None,
    compensation_type: Optional[str] = None,
    max_duration_weeks: Optional[int] = None,
    education: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = (
        db.query(MicroAssignment)
        .join(Organization, MicroAssignment.organization_id == Organization.id)
        .filter(MicroAssignment.status == "open", Organization.is_verified == True)
    )
    if compensation_type and compensation_type != "all":
        q = q.filter(MicroAssignment.compensation_type == compensation_type)
    if remote_only is True:
        q = q.filter(MicroAssignment.is_remote == True)
    if max_duration_weeks:
        q = q.filter(MicroAssignment.duration_weeks <= max_duration_weeks)
    if education and education != "Any":
        q = q.filter(MicroAssignment.required_education.ilike(f"%{education}%"))

    items = q.order_by(MicroAssignment.created_at.desc()).all()
    if search:
        s = search.strip().lower()
        items = [a for a in items if s in a.title.lower() or s in a.description.lower() or s in a.category.lower()]
    if skill:
        sk = skill.strip().lower()
        items = [a for a in items if any(sk in r.lower() for r in (a.required_skills or []))]
    if location:
        loc = location.strip().lower()
        items = [a for a in items if loc in (a.location or "").lower()]

    my_skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    saved_ids = {r[0] for r in db.query(SavedAssignment.assignment_id).filter(SavedAssignment.student_user_id == current_user.id).all()}
    applied_map = {
        a.assignment_id: a.status
        for a in db.query(AssignmentApplication).filter(AssignmentApplication.student_user_id == current_user.id).all()
    }
    orgs = {o.id: o for o in db.query(Organization).filter(Organization.id.in_([a.organization_id for a in items])).all()} if items else {}

    edu_level = current_user.education.current_level if getattr(current_user, "education", None) else "Any"
    results = []
    for a in items:
        org = orgs.get(a.organization_id)
        match = _compute_student_match(a, my_skills, edu_level)
        results.append({
            "id": a.id,
            "organization_id": a.organization_id,
            "company_name": org.company_name if org else "Verified Organization",
            "company_verified": org.is_verified if org else False,
            "company_industry": org.industry if org else "",
            "company_website": org.website if org else "",
            "title": a.title,
            "description": a.description,
            "category": a.category,
            "required_skills": a.required_skills,
            "required_education": a.required_education,
            "difficulty": a.difficulty,
            "positions_available": a.positions_available,
            "estimated_workload": a.estimated_workload,
            "expected_hours_per_week": a.expected_hours_per_week,
            "duration_weeks": a.duration_weeks,
            "location": a.location,
            "is_remote": a.is_remote,
            "compensation_type": a.compensation_type,
            "compensation_amount": a.compensation_amount,
            "educational_value": a.educational_value,
            "deliverables": a.deliverables,
            "evaluation_criteria": a.evaluation_criteria,
            "is_saved": a.id in saved_ids,
            "my_application_status": applied_map.get(a.id),
            "match": match,
        })
    results.sort(key=lambda x: x["match"]["match_percentage"], reverse=True)
    return results


@router.post("/assignments/{assignment_id}/save")
def toggle_save_assignment(
    assignment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(SavedAssignment).filter(
        SavedAssignment.assignment_id == assignment_id,
        SavedAssignment.student_user_id == current_user.id,
    ).first()
    if existing:
        db.delete(existing)
        db.commit()
        return {"saved": False}
    db.add(SavedAssignment(assignment_id=assignment_id, student_user_id=current_user.id))
    db.commit()
    return {"saved": True}


@router.post("/assignments/{assignment_id}/apply", status_code=status.HTTP_201_CREATED)
def apply_for_assignment(
    assignment_id: str,
    payload: ApplicationCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assign = db.query(MicroAssignment).filter(MicroAssignment.id == assignment_id, MicroAssignment.status == "open").first()
    if not assign:
        raise HTTPException(status_code=404, detail="Open micro-internship assignment not found")
    org = db.query(Organization).filter(Organization.id == assign.organization_id, Organization.is_verified == True).first()
    if not org:
        raise HTTPException(status_code=403, detail="Organization is not verified")

    dup = db.query(AssignmentApplication).filter(
        AssignmentApplication.assignment_id == assign.id,
        AssignmentApplication.student_user_id == current_user.id,
    ).first()
    if dup:
        raise HTTPException(status_code=409, detail="You have already applied to this assignment")

    my_skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    my_projs = db.query(StudentProject).filter(
        StudentProject.student_user_id == current_user.id, StudentProject.status == "approved"
    ).all()
    my_certs = db.query(InstituteCertificate).filter(
        InstituteCertificate.student_user_id == current_user.id, InstituteCertificate.status == "active"
    ).all()
    edu_level = current_user.education.current_level if getattr(current_user, "education", None) else "Learner"
    match = _compute_student_match(assign, my_skills, edu_level)

    app_obj = AssignmentApplication(
        assignment_id=assign.id,
        student_user_id=current_user.id,
        statement=payload.statement,
        relevant_skills=[s.skill_name for s in my_skills],
        relevant_projects=[p.title for p in my_projs],
        education_summary=edu_level,
        portfolio_url=payload.portfolio_url,
        certificates_summary=[c.certificate_title for c in my_certs],
        match_score=match["match_percentage"],
        status="applied",
    )
    db.add(app_obj)
    _notify(
        db,
        org.user_id,
        f"New Application: {assign.title}",
        f"{_user_name(current_user)} applied for {assign.title}.",
        link_view="org-assignments",
    )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@router.get("/my-applications")
def list_my_applications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    apps = (
        db.query(AssignmentApplication)
        .filter(AssignmentApplication.student_user_id == current_user.id)
        .order_by(AssignmentApplication.applied_at.desc())
        .all()
    )
    a_ids = [a.assignment_id for a in apps]
    assigns = {x.id: x for x in db.query(MicroAssignment).filter(MicroAssignment.id.in_(a_ids)).all()} if a_ids else {}
    return [
        {
            "id": a.id,
            "assignment_id": a.assignment_id,
            "assignment_title": assigns[a.assignment_id].title if a.assignment_id in assigns else "",
            "status": a.status,
            "match_score": a.match_score,
            "reviewer_notes": a.reviewer_notes,
            "applied_at": a.applied_at,
        }
        for a in apps
    ]


@router.get("/my-workspaces")
def list_my_student_workspaces(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wss = db.query(AssignmentWorkspace).filter(AssignmentWorkspace.student_user_id == current_user.id).all()
    a_ids = [w.assignment_id for w in wss]
    assigns = {x.id: x for x in db.query(MicroAssignment).filter(MicroAssignment.id.in_(a_ids)).all()} if a_ids else {}
    o_ids = [w.organization_id for w in wss]
    orgs = {o.id: o for o in db.query(Organization).filter(Organization.id.in_(o_ids)).all()} if o_ids else {}

    return [
        {
            "id": w.id,
            "assignment_id": w.assignment_id,
            "assignment_title": assigns[w.assignment_id].title if w.assignment_id in assigns else "",
            "organization_name": orgs[w.organization_id].company_name if w.organization_id in orgs else "",
            "supervisor_name": w.supervisor_name,
            "supervisor_email": w.supervisor_email,
            "instructions": w.instructions,
            "task_checklist": w.task_checklist,
            "status": w.status,
            "started_at": w.started_at,
            "completed_at": w.completed_at,
            "submissions": [
                {
                    "id": s.id,
                    "version_number": s.version_number,
                    "submission_notes": s.submission_notes,
                    "github_url": s.github_url,
                    "status": s.status,
                    "performance_score": s.performance_score,
                    "review_feedback": s.review_feedback,
                    "submitted_at": s.submitted_at,
                }
                for s in sorted(w.submissions, key=lambda x: x.version_number, reverse=True)
            ],
        }
        for w in wss
    ]


@router.post("/workspaces/{workspace_id}/submit", status_code=status.HTTP_201_CREATED)
def submit_workspace_work(
    workspace_id: str,
    payload: AssignmentSubmitIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ws = db.query(AssignmentWorkspace).filter(
        AssignmentWorkspace.id == workspace_id,
        AssignmentWorkspace.student_user_id == current_user.id,
    ).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Assignment workspace not found")
    if ws.status in ("approved", "completed"):
        raise HTTPException(status_code=400, detail="Assignment is already completed and approved")

    version = len(ws.submissions) + 1
    sub = AssignmentSubmission(
        workspace_id=ws.id,
        assignment_id=ws.assignment_id,
        student_user_id=current_user.id,
        version_number=version,
        submission_notes=payload.submission_notes,
        github_url=payload.github_url,
        attachment_urls=payload.attachment_urls,
        status="submitted",
    )
    db.add(sub)
    ws.status = "submitted"

    org = db.query(Organization).filter(Organization.id == ws.organization_id).first()
    if org:
        _notify(
            db,
            org.user_id,
            f"Submission v{version} Received",
            f"{_user_name(current_user)} submitted work (v{version}) for review.",
            link_view="org-reviews",
        )
    db.commit()
    db.refresh(sub)
    return sub


@router.get("/my-work-experience")
def list_my_work_experience(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(WorkExperienceRecord)
        .filter(WorkExperienceRecord.student_user_id == current_user.id)
        .order_by(WorkExperienceRecord.completion_date.desc())
        .all()
    )


# ---------- Assignment-Specific Supervisor Communication ----------

@router.get("/assignments/{assignment_id}/messages")
def list_assignment_messages(
    assignment_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assign = db.query(MicroAssignment).filter(MicroAssignment.id == assignment_id).first()
    if not assign:
        raise HTTPException(status_code=404, detail="Assignment not found")

    # Authorization: owning org OR selected student in workspace OR applicant
    is_org_owner = db.query(Organization).filter(
        Organization.id == assign.organization_id, Organization.user_id == current_user.id
    ).first() is not None
    is_participant = db.query(AssignmentWorkspace).filter(
        AssignmentWorkspace.assignment_id == assign.id, AssignmentWorkspace.student_user_id == current_user.id
    ).first() is not None

    if not is_org_owner and not is_participant:
        raise HTTPException(status_code=403, detail="Only assignment participants and the owning organization can access messages")

    msgs = (
        db.query(AssignmentMessage)
        .filter(AssignmentMessage.assignment_id == assign.id)
        .order_by(AssignmentMessage.created_at.asc())
        .all()
    )
    return msgs


@router.post("/assignments/{assignment_id}/messages", status_code=status.HTTP_201_CREATED)
def post_assignment_message(
    assignment_id: str,
    payload: AssignmentMessageIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assign = db.query(MicroAssignment).filter(MicroAssignment.id == assignment_id).first()
    if not assign:
        raise HTTPException(status_code=404, detail="Assignment not found")

    org = db.query(Organization).filter(Organization.id == assign.organization_id).first()
    is_org_owner = org and org.user_id == current_user.id
    ws = db.query(AssignmentWorkspace).filter(
        AssignmentWorkspace.assignment_id == assign.id, AssignmentWorkspace.student_user_id == current_user.id
    ).first()

    if not is_org_owner and not ws:
        raise HTTPException(status_code=403, detail="Only assignment participants and the owning organization can post messages")

    msg = AssignmentMessage(
        assignment_id=assign.id,
        workspace_id=payload.workspace_id or (ws.id if ws else None),
        sender_user_id=current_user.id,
        sender_role="organization" if is_org_owner else "student",
        message_type=payload.message_type,
        content=payload.content,
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return msg


# ---------- Reporting Exploitative / Misleading Organizations or Assignments ----------

@router.post("/reports", status_code=status.HTTP_201_CREATED)
def report_organization_or_assignment(
    payload: OrganizationReportIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.id == payload.organization_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    rep = OrganizationReport(
        reporter_user_id=current_user.id,
        organization_id=org.id,
        assignment_id=payload.assignment_id,
        reason_category=payload.reason_category,
        details=payload.details,
        status="open",
    )
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return rep
