import re
from datetime import datetime, timezone
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.institute_mgmt import BatchEnrollment, InstituteCertificate, InstituteProgramme, StudentSkill
from app.models.learning import CourseEnrollment, LearningCourse
from app.models.organization import Institute
from app.models.phase4 import StudentProject, WorkExperienceRecord
from app.models.phase5 import PortfolioAnalyticsEvent, StudentCV, StudentPortfolio
from app.models.user import User
from app.services.ai_service import generate_cv_summary_ai, improve_cv_ai
from app.services.pdf_service import build_cv_pdf

router = APIRouter()


def _user_name(u: User) -> str:
    if getattr(u, "profile", None) and u.profile.full_name:
        return u.profile.full_name
    return u.email.split("@")[0]


def _default_sections() -> list[dict]:
    return [
        {"key": "summary", "label": "Professional Summary", "enabled": True},
        {"key": "objective", "label": "Career Objective", "enabled": True},
        {"key": "skills", "label": "Technical & Soft Skills", "enabled": True},
        {"key": "experience", "label": "Work Experience & Micro-Internships", "enabled": True},
        {"key": "projects", "label": "Projects", "enabled": True},
        {"key": "education", "label": "Education & Institute Programmes", "enabled": True},
        {"key": "certificates", "label": "Certificates", "enabled": True},
        {"key": "achievements", "label": "Achievements & Languages", "enabled": True},
    ]


def _collect_student_records(db: Session, user: User) -> dict[str, Any]:
    skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == user.id).all()
    projects = db.query(StudentProject).filter(StudentProject.student_user_id == user.id).all()
    work_exps = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == user.id).all()
    certs = db.query(InstituteCertificate).filter(
        InstituteCertificate.student_user_id == user.id, InstituteCertificate.status == "active"
    ).all()
    inst_ids = list({c.institute_id for c in certs})
    insts = {i.id: i.institute_name for i in db.query(Institute).filter(Institute.id.in_(inst_ids)).all()} if inst_ids else {}

    course_enrs = db.query(CourseEnrollment).filter(CourseEnrollment.user_id == user.id, CourseEnrollment.progress_percentage >= 100.0).all()
    c_ids = [e.course_id for e in course_enrs]
    completed_courses = [c.title for c in db.query(LearningCourse).filter(LearningCourse.id.in_(c_ids)).all()] if c_ids else []

    batch_enrs = db.query(BatchEnrollment).filter(BatchEnrollment.student_user_id == user.id, BatchEnrollment.status == "active").all()
    prog_ids = [b.programme_id for b in batch_enrs]
    progs = {p.id: p.title for p in db.query(InstituteProgramme).filter(InstituteProgramme.id.in_(prog_ids)).all()} if prog_ids else {}

    edu_list = []
    if getattr(user, "education", None):
        edu_list.append({
            "level": user.education.current_education,
            "institution": user.education.institution_name or "",
            "branch": user.education.current_course_branch or "",
            "verified": False,
        })
    for b in batch_enrs:
        edu_list.append({
            "level": "Institute Programme",
            "institution": progs.get(b.programme_id, "SkillGen Institute"),
            "branch": f"Roll #{b.roll_number}" if b.roll_number else "Enrolled",
            "verified": True,
        })

    return {
        "personal": {
            "full_name": _user_name(user),
            "email": user.email,
            "bio": user.profile.bio if getattr(user, "profile", None) else "",
            "avatar_url": user.profile.avatar_url if getattr(user, "profile", None) else None,
        },
        "education": edu_list,
        "verified_skills": [
            {
                "skill_name": s.skill_name,
                "proficiency_level": s.proficiency_level,
                "score": s.score,
                "verification_status": s.verification_status,
            }
            for s in skills
        ],
        "completed_courses": completed_courses,
        "projects": [
            {
                "id": p.id,
                "title": p.title,
                "description": p.description,
                "technologies": p.technologies,
                "github_url": p.github_url,
                "live_url": p.live_url,
                "evaluation_score": p.evaluation_score,
                "verification_status": p.verification_status,
                "verified": p.status == "approved",
                "completed_at": p.completed_at,
            }
            for p in projects
        ],
        "work_experience": [
            {
                "id": w.id,
                "title": w.assignment_title,
                "organization": w.organization_name,
                "summary": w.performance_feedback or w.assignment_description,
                "skills": w.skills_demonstrated,
                "working_hours": w.working_hours,
                "certificate_code": w.certificate_code,
                "verified": True,
            }
            for w in work_exps
        ],
        "certificates": [
            {
                "id": c.id,
                "title": c.certificate_title,
                "issuer": insts.get(c.institute_id, "SkillGen Institute"),
                "verification_code": c.verification_code,
                "verified": True,
            }
            for c in certs
        ] + [
            {
                "id": w.id,
                "title": f"{w.assignment_title} Completion",
                "issuer": w.organization_name,
                "verification_code": w.certificate_code,
                "verified": True,
            }
            for w in work_exps if w.certificate_code
        ],
    }


def _merge_cv_payload(cv: StudentCV, records: dict[str, Any]) -> dict[str, Any]:
    manual = cv.manual_data or {}
    tech_skills = [s["skill_name"] for s in records["verified_skills"]]
    for extra in manual.get("extra_technical_skills", []):
        if extra not in tech_skills:
            tech_skills.append(f"{extra} (Declared)")

    all_projects = list(records["projects"])
    for mp in manual.get("manual_projects", []):
        all_projects.append({**mp, "verified": False})

    all_exp = list(records["work_experience"])
    for me in manual.get("manual_experience", []):
        all_exp.append({**me, "verified": False})

    return {
        "id": cv.id,
        "title": cv.title,
        "template_name": cv.template_name,
        "font_family": cv.font_family,
        "layout_style": cv.layout_style,
        "target_role": cv.target_role,
        "summary_style": cv.summary_style,
        "professional_summary": cv.professional_summary,
        "career_objective": cv.career_objective,
        "is_default": cv.is_default,
        "sections_config": cv.sections_config or _default_sections(),
        "personal": {
            **records["personal"],
            "location": manual.get("location", ""),
            "github_url": manual.get("github_url", ""),
            "portfolio_url": manual.get("portfolio_url", ""),
        },
        "education": records["education"],
        "technical_skills": tech_skills,
        "soft_skills": manual.get("soft_skills", []),
        "projects": all_projects,
        "work_experience": all_exp,
        "certificates": records["certificates"],
        "achievements": manual.get("achievements", []) + manual.get("languages", []),
        "manual_data": manual,
    }


# ---------- Schemas ----------

class CvCreateIn(BaseModel):
    title: str = Field("My SkillGen CV", min_length=2, max_length=200)
    template_name: str = Field("Classic", pattern="^(Classic|Modern|Minimal|Technical|Fresher|Corporate)$")
    font_family: str = Field("Helvetica", pattern="^(Helvetica|Times|Courier)$")
    layout_style: str = Field("single-column", pattern="^(single-column|two-column)$")
    target_role: Optional[str] = Field(None, max_length=150)
    summary_style: str = Field("Fresher", pattern="^(Fresher|Technical|Professional|Creative|Entry-level|Experienced)$")
    professional_summary: Optional[str] = None
    career_objective: Optional[str] = None
    manual_data: dict[str, Any] = {}
    sections_config: Optional[List[dict[str, Any]]] = None


class CvUpdateIn(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    template_name: Optional[str] = Field(None, pattern="^(Classic|Modern|Minimal|Technical|Fresher|Corporate)$")
    font_family: Optional[str] = Field(None, pattern="^(Helvetica|Times|Courier)$")
    layout_style: Optional[str] = Field(None, pattern="^(single-column|two-column)$")
    target_role: Optional[str] = Field(None, max_length=150)
    summary_style: Optional[str] = Field(None, pattern="^(Fresher|Technical|Professional|Creative|Entry-level|Experienced)$")
    professional_summary: Optional[str] = None
    career_objective: Optional[str] = None
    manual_data: Optional[dict[str, Any]] = None
    sections_config: Optional[List[dict[str, Any]]] = None


class PortfolioUpdateIn(BaseModel):
    username: Optional[str] = Field(None, min_length=3, max_length=60)
    headline: Optional[str] = Field(None, max_length=200)
    about: Optional[str] = None
    template_name: Optional[str] = Field(None, pattern="^(Classic|Editorial|Minimal|Technical)$")
    layout_style: Optional[str] = Field(None, pattern="^(grid|showcase)$")
    is_public: Optional[bool] = None
    show_contact: Optional[bool] = None
    show_education: Optional[bool] = None
    show_projects: Optional[bool] = None
    show_certificates: Optional[bool] = None
    show_experience: Optional[bool] = None
    allow_cv_download: Optional[bool] = None
    github_url: Optional[str] = Field(None, max_length=500)
    linkedin_url: Optional[str] = Field(None, max_length=500)
    website_url: Optional[str] = Field(None, max_length=500)
    section_order: Optional[List[str]] = None
    featured_project_ids: Optional[List[str]] = None


# ---------- CV Endpoints ----------

@router.get("/cvs/profile-snapshot")
def get_cv_profile_snapshot(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _collect_student_records(db, current_user)


@router.get("/cvs")
def list_my_cvs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cvs = db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).order_by(StudentCV.updated_at.desc()).all()
    records = _collect_student_records(db, current_user)
    return [_merge_cv_payload(cv, records) for cv in cvs]


@router.post("/cvs", status_code=status.HTTP_201_CREATED)
def create_cv(
    payload: CvCreateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_first = db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).count() == 0
    cv = StudentCV(
        student_user_id=current_user.id,
        title=payload.title,
        template_name=payload.template_name,
        font_family=payload.font_family,
        layout_style=payload.layout_style,
        target_role=payload.target_role,
        summary_style=payload.summary_style,
        professional_summary=payload.professional_summary,
        career_objective=payload.career_objective,
        manual_data=payload.manual_data,
        sections_config=payload.sections_config or _default_sections(),
        is_default=is_first,
    )
    db.add(cv)
    db.commit()
    db.refresh(cv)
    return _merge_cv_payload(cv, _collect_student_records(db, current_user))


@router.put("/cvs/{cv_id}")
def update_cv(
    cv_id: str,
    payload: CvUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cv, k, v)
    db.commit()
    db.refresh(cv)
    return _merge_cv_payload(cv, _collect_student_records(db, current_user))


@router.delete("/cvs/{cv_id}")
def delete_cv(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    db.delete(cv)
    db.commit()
    return {"deleted": True}


@router.post("/cvs/{cv_id}/duplicate", status_code=status.HTTP_201_CREATED)
def duplicate_cv(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    copy = StudentCV(
        student_user_id=current_user.id,
        title=f"{cv.title} (Copy)",
        template_name=cv.template_name,
        font_family=cv.font_family,
        layout_style=cv.layout_style,
        target_role=cv.target_role,
        summary_style=cv.summary_style,
        professional_summary=cv.professional_summary,
        career_objective=cv.career_objective,
        manual_data=dict(cv.manual_data or {}),
        sections_config=list(cv.sections_config or _default_sections()),
        is_default=False,
    )
    db.add(copy)
    db.commit()
    db.refresh(copy)
    return _merge_cv_payload(copy, _collect_student_records(db, current_user))


@router.post("/cvs/{cv_id}/set-default")
def set_default_cv(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).update({"is_default": False})
    cv.is_default = True
    db.commit()
    return {"default_cv_id": cv.id}


@router.post("/cvs/{cv_id}/ai-summary")
async def generate_cv_summary(
    cv_id: str,
    style: str = Query("Fresher"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    records = _collect_student_records(db, current_user)
    edu_str = ", ".join(e["level"] for e in records["education"]) or "Learner"
    res = await generate_cv_summary_ai(
        full_name=records["personal"]["full_name"],
        education=edu_str,
        target_role=cv.target_role or "Entry-Level Role",
        style=style,
        verified_skills=[s["skill_name"] for s in records["verified_skills"]],
        projects=[p["title"] for p in records["projects"]],
        experiences=[f"{w['title']} at {w['organization']}" for w in records["work_experience"]],
    )
    cv.professional_summary = res["summary"]
    cv.summary_style = style
    db.commit()
    return res


@router.post("/cvs/{cv_id}/ai-improve")
async def improve_cv_suggestions(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    records = _collect_student_records(db, current_user)
    return await improve_cv_ai(
        target_role=cv.target_role or "",
        summary=cv.professional_summary or "",
        skills=[s["skill_name"] for s in records["verified_skills"]],
        projects=[p["title"] for p in records["projects"]],
        experiences=[w["title"] for w in records["work_experience"]],
    )


@router.get("/cvs/{cv_id}/export-pdf")
def export_cv_pdf(
    cv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.query(StudentCV).filter(StudentCV.id == cv_id, StudentCV.student_user_id == current_user.id).first()
    if not cv:
        raise HTTPException(status_code=404, detail="CV not found")
    merged = _merge_cv_payload(cv, _collect_student_records(db, current_user))
    pdf_bytes = build_cv_pdf(merged, font_family=cv.font_family)
    safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", cv.title).strip("_") or "SkillGen_CV"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


# ---------- Portfolio Endpoints ----------

def _get_or_create_portfolio(db: Session, user: User) -> StudentPortfolio:
    pf = db.query(StudentPortfolio).filter(StudentPortfolio.student_user_id == user.id).first()
    if pf:
        return pf
    base_slug = re.sub(r"[^a-z0-9-]+", "-", user.email.split("@")[0].lower()).strip("-") or "learner"
    candidate = base_slug[:60]
    suffix = 1
    while db.query(StudentPortfolio).filter(StudentPortfolio.username == candidate).first():
        candidate = f"{base_slug[:50]}-{suffix}"
        suffix += 1
    pf = StudentPortfolio(
        student_user_id=user.id,
        username=candidate,
        headline=f"{_user_name(user)} — SkillGen Learner",
        section_order=["about", "skills", "projects", "experience", "certificates", "education"],
    )
    db.add(pf)
    db.commit()
    db.refresh(pf)
    return pf


@router.get("/portfolio/me")
def get_my_portfolio_config(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pf = _get_or_create_portfolio(db, current_user)
    records = _collect_student_records(db, current_user)
    return {"portfolio": pf, "records": records}


@router.put("/portfolio/me")
def update_my_portfolio_config(
    payload: PortfolioUpdateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pf = _get_or_create_portfolio(db, current_user)
    data = payload.model_dump(exclude_unset=True)
    if "username" in data and data["username"]:
        slug = re.sub(r"[^a-z0-9-]+", "-", data["username"].strip().lower()).strip("-")
        if len(slug) < 3:
            raise HTTPException(status_code=400, detail="Username must contain at least 3 alphanumeric characters")
        dup = db.query(StudentPortfolio).filter(
            func.lower(StudentPortfolio.username) == slug,
            StudentPortfolio.id != pf.id,
        ).first()
        if dup:
            raise HTTPException(status_code=409, detail="This portfolio username is already taken")
        data["username"] = slug
    for k, v in data.items():
        setattr(pf, k, v)
    db.commit()
    db.refresh(pf)
    return pf


@router.get("/portfolio/me/analytics")
def get_my_portfolio_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pf = _get_or_create_portfolio(db, current_user)
    events = db.query(PortfolioAnalyticsEvent).filter(PortfolioAnalyticsEvent.portfolio_id == pf.id).all()
    referrers: dict[str, int] = {}
    for ev in events:
        ref = ev.referrer_source or "direct"
        referrers[ref] = referrers.get(ref, 0) + 1
    return {
        "portfolio_visits": sum(1 for e in events if e.event_type == "portfolio_visit"),
        "project_views": sum(1 for e in events if e.event_type == "project_view"),
        "profile_views": sum(1 for e in events if e.event_type == "profile_view"),
        "referrers": referrers,
    }


@router.get("/portfolio/public/{username}")
def view_public_portfolio(
    username: str,
    referrer: Optional[str] = Query(None, max_length=120),
    db: Session = Depends(get_db),
):
    pf = db.query(StudentPortfolio).filter(func.lower(StudentPortfolio.username) == username.strip().lower()).first()
    if not pf:
        raise HTTPException(status_code=404, detail="Portfolio not found")
    if not pf.is_public:
        raise HTTPException(status_code=403, detail="This portfolio is private")

    user = db.query(User).filter(User.id == pf.student_user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Portfolio owner not found")

    records = _collect_student_records(db, user)
    db.add(PortfolioAnalyticsEvent(portfolio_id=pf.id, event_type="portfolio_visit", referrer_source=referrer or "direct"))
    db.commit()

    return {
        "username": pf.username,
        "full_name": records["personal"]["full_name"],
        "headline": pf.headline,
        "about": pf.about,
        "template_name": pf.template_name,
        "layout_style": pf.layout_style,
        "contact_email": records["personal"]["email"] if pf.show_contact else None,
        "github_url": pf.github_url,
        "linkedin_url": pf.linkedin_url,
        "website_url": pf.website_url,
        "skills": records["verified_skills"],
        "education": records["education"] if pf.show_education else [],
        "projects": [
            p for p in records["projects"]
            if pf.show_projects and (not pf.featured_project_ids or p["id"] in pf.featured_project_ids)
        ],
        "experience": records["work_experience"] if pf.show_experience else [],
        "certificates": records["certificates"] if pf.show_certificates else [],
    }


@router.get("/privacy/export-my-data")
def export_my_personal_data(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    records = _collect_student_records(db, current_user)
    cvs = db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).all()
    pf = db.query(StudentPortfolio).filter(StudentPortfolio.student_user_id == current_user.id).first()
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "records": records,
        "cv_count": len(cvs),
        "portfolio_username": pf.username if pf else None,
    }
