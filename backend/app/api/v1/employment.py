from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_organization, get_current_user
from app.core.database import get_db
from app.models.career import CareerRecommendation
from app.models.institute_mgmt import InstituteCertificate, StudentSkill
from app.models.learning import LearningCourse, Notification
from app.models.organization import Organization
from app.models.phase4 import ProjectTemplate, StudentProject, WorkExperienceRecord
from app.models.phase5 import (
    CareerRoadmap,
    EmploymentOpportunity,
    OpportunityApplication,
    SavedOpportunity,
    StudentCV,
    StudentPortfolio,
)
from app.models.user import User
from app.services.employment_service import (
    DEFAULT_MATCH_WEIGHTS,
    compute_opportunity_match,
    seed_demo_opportunities,
)
from app.services.phase4_seed import seed_phase4_templates

router = APIRouter()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _ensure_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


class OpportunityCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10)
    opportunity_type: str = Field(
        "internship",
        pattern="^(internship|micro_internship|entry_level|apprenticeship|graduate_trainee|freelance|skill_programme|government)$",
    )
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    education_requirement: str = Field("Any", max_length=100)
    experience_requirement: str = Field("Fresher", max_length=100)
    location: str = Field("Remote", max_length=150)
    is_remote: bool = True
    compensation_text: Optional[str] = Field(None, max_length=150)
    external_apply_url: Optional[str] = Field(None, max_length=500)


class OpportunityApplyIn(BaseModel):
    cv_id: Optional[str] = None
    cover_note: str = Field(..., min_length=5, max_length=2000)


class RoadmapGenerateIn(BaseModel):
    target_role: str = Field(..., min_length=2, max_length=200)
    opportunity_id: Optional[str] = None


# ---------- Opportunity Discovery & Matching ----------

@router.get("/opportunities")
def discover_opportunities(
    opportunity_type: Optional[str] = None,
    search: Optional[str] = None,
    skill: Optional[str] = None,
    location: Optional[str] = None,
    remote_only: Optional[bool] = None,
    eligible_only: bool = False,
    include_expired: bool = False,
    sort: str = Query("match", pattern="^(match|recent|deadline)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    seed_demo_opportunities(db)
    now = utc_now()

    q = db.query(EmploymentOpportunity).filter(EmploymentOpportunity.is_active == True)
    if opportunity_type and opportunity_type != "all":
        q = q.filter(EmploymentOpportunity.opportunity_type == opportunity_type)
    if remote_only is True:
        q = q.filter(EmploymentOpportunity.is_remote == True)

    opps = q.order_by(EmploymentOpportunity.created_at.desc()).all()

    my_skills = [s.skill_name for s in db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()]
    proj_count = db.query(StudentProject).filter(
        StudentProject.student_user_id == current_user.id, StudentProject.status == "approved"
    ).count()
    exp_count = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == current_user.id).count()
    edu_level = current_user.education.current_education if getattr(current_user, "education", None) else "Any"
    career_recs = db.query(CareerRecommendation).filter(CareerRecommendation.user_id == current_user.id).all()
    interests_text = " ".join((r.reasoning or "") for r in career_recs)
    saved_ids = {r[0] for r in db.query(SavedOpportunity.opportunity_id).filter(SavedOpportunity.student_user_id == current_user.id).all()}
    applied_map = {
        a.opportunity_id: a.status
        for a in db.query(OpportunityApplication).filter(OpportunityApplication.student_user_id == current_user.id).all()
    }

    results = []
    for o in opps:
        deadline = _ensure_aware(o.application_deadline)
        is_expired = bool(deadline and deadline < now)
        if is_expired and not include_expired:
            continue
        if search:
            s = search.strip().lower()
            if s not in o.title.lower() and s not in o.description.lower() and s not in o.organization_name.lower():
                continue
        if skill and not any(skill.strip().lower() in r.lower() for r in (o.required_skills or []) + (o.preferred_skills or [])):
            continue
        if location and location.strip().lower() not in (o.location or "").lower():
            continue

        match = compute_opportunity_match(
            opp=o,
            student_skills=my_skills,
            student_education=edu_level,
            project_count=proj_count,
            work_exp_count=exp_count,
            career_interests_text=interests_text,
            weights=DEFAULT_MATCH_WEIGHTS,
        )
        if eligible_only and not match["is_eligible"]:
            continue

        results.append({
            "id": o.id,
            "organization_id": o.organization_id,
            "title": o.title,
            "organization_name": o.organization_name,
            "description": o.description,
            "opportunity_type": o.opportunity_type,
            "required_skills": o.required_skills,
            "preferred_skills": o.preferred_skills,
            "education_requirement": o.education_requirement,
            "experience_requirement": o.experience_requirement,
            "location": o.location,
            "is_remote": o.is_remote,
            "compensation_text": o.compensation_text,
            "application_deadline": o.application_deadline,
            "is_expired": is_expired,
            "external_apply_url": o.external_apply_url,
            "source_name": o.source_name,
            "is_demonstration": o.is_demonstration,
            "last_verified_at": o.last_verified_at,
            "is_saved": o.id in saved_ids,
            "my_application_status": applied_map.get(o.id),
            "match": match,
        })

    if sort == "match":
        results.sort(key=lambda x: x["match"]["match_percentage"], reverse=True)
    elif sort == "deadline":
        results.sort(key=lambda x: x["application_deadline"] or utc_now())
    return results


@router.get("/opportunities/{opp_id}/skill-gap")
def get_opportunity_skill_gap(
    opp_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    opp = db.query(EmploymentOpportunity).filter(EmploymentOpportunity.id == opp_id).first()
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")

    seed_phase4_templates(db)
    my_skills = [s.skill_name for s in db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()]
    stu_set = {s.lower() for s in my_skills}

    req = opp.required_skills or []
    pref = opp.preferred_skills or []
    possessed = [s for s in req + pref if s.lower() in stu_set]
    missing = [s for s in req + pref if s.lower() not in stu_set]

    # Recommend matching SkillGen courses & projects for missing skills
    missing_lower = {m.lower() for m in missing}
    rec_courses = []
    for c in db.query(LearningCourse).filter(LearningCourse.is_published == True).all():
        if any(sk.lower() in missing_lower for sk in (c.skills or [])):
            rec_courses.append({"id": c.id, "title": c.title, "difficulty": c.difficulty})

    rec_projects = []
    for p in db.query(ProjectTemplate).filter(ProjectTemplate.is_published == True).all():
        if any(sk.lower() in missing_lower for sk in (p.required_skills or [])):
            rec_projects.append({"id": p.id, "title": p.title, "category": p.category, "difficulty": p.difficulty})

    return {
        "opportunity_id": opp.id,
        "title": opp.title,
        "possessed_skills": possessed,
        "missing_skills": missing,
        "recommended_courses": rec_courses[:4],
        "recommended_projects": rec_projects[:4],
    }


@router.post("/opportunities/{opp_id}/save")
def toggle_save_opportunity(
    opp_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.query(SavedOpportunity).filter(
        SavedOpportunity.opportunity_id == opp_id, SavedOpportunity.student_user_id == current_user.id
    ).first()
    if existing:
        db.delete(existing)
        db.commit()
        return {"saved": False}
    db.add(SavedOpportunity(opportunity_id=opp_id, student_user_id=current_user.id))
    db.commit()
    return {"saved": True}


@router.post("/opportunities/{opp_id}/apply", status_code=status.HTTP_201_CREATED)
def apply_to_opportunity(
    opp_id: str,
    payload: OpportunityApplyIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    opp = db.query(EmploymentOpportunity).filter(EmploymentOpportunity.id == opp_id, EmploymentOpportunity.is_active == True).first()
    if not opp:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    if opp.external_apply_url and not opp.organization_id:
        raise HTTPException(
            status_code=400,
            detail="This is an external opportunity. Use the official external link to apply.",
        )
    if opp.application_deadline and _ensure_aware(opp.application_deadline) < utc_now():
        raise HTTPException(status_code=400, detail="Application deadline has passed")

    dup = db.query(OpportunityApplication).filter(
        OpportunityApplication.opportunity_id == opp.id,
        OpportunityApplication.student_user_id == current_user.id,
    ).first()
    if dup:
        raise HTTPException(status_code=409, detail="Already applied to this opportunity")

    app_obj = OpportunityApplication(
        opportunity_id=opp.id,
        student_user_id=current_user.id,
        cv_id=payload.cv_id,
        cover_note=payload.cover_note,
        status="applied",
    )
    db.add(app_obj)
    if opp.organization_id:
        org = db.query(Organization).filter(Organization.id == opp.organization_id).first()
        if org:
            db.add(
                Notification(
                    user_id=org.user_id,
                    title=f"New Applicant: {opp.title}",
                    message=f"A student applied for {opp.title}.",
                    link_view="org-assignments",
                    is_read=False,
                )
            )
    db.commit()
    db.refresh(app_obj)
    return app_obj


@router.get("/my-applications")
def list_my_opportunity_applications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    apps = db.query(OpportunityApplication).filter(OpportunityApplication.student_user_id == current_user.id).all()
    o_ids = [a.opportunity_id for a in apps]
    opps = {o.id: o for o in db.query(EmploymentOpportunity).filter(EmploymentOpportunity.id.in_(o_ids)).all()} if o_ids else {}
    return [
        {
            "id": a.id,
            "opportunity_id": a.opportunity_id,
            "title": opps[a.opportunity_id].title if a.opportunity_id in opps else "",
            "organization_name": opps[a.opportunity_id].organization_name if a.opportunity_id in opps else "",
            "status": a.status,
            "applied_at": a.applied_at,
        }
        for a in apps
    ]


# ---------- Organization Opportunity Publishing ----------

@router.post("/opportunities", status_code=status.HTTP_201_CREATED)
def publish_org_opportunity(
    payload: OpportunityCreateIn,
    current_user: User = Depends(get_current_organization),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.user_id == current_user.id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization profile not found")
    if not org.is_verified:
        raise HTTPException(status_code=403, detail="Only verified organizations can publish employment opportunities")

    opp = EmploymentOpportunity(
        organization_id=org.id,
        organization_name=org.company_name,
        source_name="SkillGen Verified Organization",
        is_demonstration=False,
        last_verified_at=utc_now(),
        **payload.model_dump(),
    )
    db.add(opp)
    db.commit()
    db.refresh(opp)
    return opp


@router.get("/organization/opportunities")
def list_org_published_opportunities(
    current_user: User = Depends(get_current_organization),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.user_id == current_user.id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization profile not found")
    opps = db.query(EmploymentOpportunity).filter(EmploymentOpportunity.organization_id == org.id).order_by(EmploymentOpportunity.created_at.desc()).all()
    return [
        {
            "id": o.id,
            "title": o.title,
            "opportunity_type": o.opportunity_type,
            "location": o.location,
            "is_remote": o.is_remote,
            "compensation_text": o.compensation_text,
            "is_active": o.is_active,
            "applicant_count": db.query(OpportunityApplication).filter(OpportunityApplication.opportunity_id == o.id).count(),
            "created_at": o.created_at,
        }
        for o in opps
    ]


# ---------- Career Readiness Dashboard & Roadmaps ----------

@router.get("/readiness")
def get_career_readiness_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    verified_skills = [s for s in skills if s.verification_status in ("trainer_verified", "institute_verified") or s.score >= 55.0]
    developing_skills = [s for s in skills if s not in verified_skills]

    approved_projects = db.query(StudentProject).filter(
        StudentProject.student_user_id == current_user.id, StudentProject.status == "approved"
    ).count()
    work_exp_count = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == current_user.id).count()
    cert_count = db.query(InstituteCertificate).filter(
        InstituteCertificate.student_user_id == current_user.id, InstituteCertificate.status == "active"
    ).count()
    cv_count = db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).count()
    pf = db.query(StudentPortfolio).filter(StudentPortfolio.student_user_id == current_user.id).first()

    # Transparent, evidence-based readiness calculation (100 points total)
    skill_pts = min(30.0, len(verified_skills) * 7.5)
    proj_pts = min(25.0, approved_projects * 12.5)
    exp_cert_pts = min(25.0, (work_exp_count * 15.0) + (cert_count * 10.0))
    profile_pts = (10.0 if cv_count > 0 else 0.0) + (10.0 if pf and pf.is_public else (5.0 if pf else 0.0))
    readiness_score = round(skill_pts + proj_pts + exp_cert_pts + profile_pts, 1)

    next_steps = []
    if len(verified_skills) < 3:
        next_steps.append("Pass quizzes or institute assessments to verify at least 3 core skills.")
    if approved_projects == 0:
        next_steps.append("Complete and get 1 practical project approved in Project Studio.")
    if work_exp_count == 0:
        next_steps.append("Complete an Organization Micro-Internship for verified work experience.")
    if cv_count == 0:
        next_steps.append("Generate your tailored CV in the AI CV Builder.")
    if not pf or not pf.is_public:
        next_steps.append("Configure and publish your Student Portfolio URL.")

    return {
        "readiness_score": readiness_score,
        "scoring_methodology": "30% Verified Skills + 25% Approved Projects + 25% Verified Work Experience & Certificates + 20% CV & Portfolio Completion. Readiness scores reflect evidence completeness, not guaranteed employment.",
        "selected_career_goal": current_user.primary_purpose or "Software & Technology",
        "counts": {
            "verified_skills": len(verified_skills),
            "developing_skills": len(developing_skills),
            "approved_projects": approved_projects,
            "work_experience": work_exp_count,
            "certificates": cert_count,
            "cv_completed": cv_count > 0,
            "portfolio_public": bool(pf and pf.is_public),
        },
        "verified_skills": [{"skill_name": s.skill_name, "level": s.proficiency_level, "score": s.score} for s in verified_skills],
        "developing_skills": [{"skill_name": s.skill_name, "level": s.proficiency_level, "score": s.score} for s in developing_skills],
        "recommended_next_steps": next_steps,
    }


@router.get("/roadmaps")
def list_my_roadmaps(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return db.query(CareerRoadmap).filter(CareerRoadmap.student_user_id == current_user.id).order_by(CareerRoadmap.updated_at.desc()).all()


@router.post("/roadmaps/generate", status_code=status.HTTP_201_CREATED)
def generate_career_roadmap(
    payload: RoadmapGenerateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    readiness = get_career_readiness_dashboard(current_user=current_user, db=db)
    steps = [
        {"id": "step-1", "category": "Skills", "title": f"Verify core skills for {payload.target_role}", "completed": readiness["counts"]["verified_skills"] >= 3},
        {"id": "step-2", "category": "Courses", "title": "Complete 1+ structured Interactive Learning course", "completed": False},
        {"id": "step-3", "category": "Projects", "title": "Build and get 1 portfolio project approved in Project Studio", "completed": readiness["counts"]["approved_projects"] >= 1},
        {"id": "step-4", "category": "Assessments", "title": "Pass chapter quizzes and institute assessments (>= 70%)", "completed": False},
        {"id": "step-5", "category": "Experience", "title": "Complete 1 Organization Micro-Internship for verified experience", "completed": readiness["counts"]["work_experience"] >= 1},
        {"id": "step-6", "category": "CV & Portfolio", "title": "Generate role-tailored CV PDF and publish Portfolio URL", "completed": readiness["counts"]["cv_completed"] and readiness["counts"]["portfolio_public"]},
        {"id": "step-7", "category": "Opportunities", "title": f"Apply to eligible {payload.target_role} opportunities", "completed": False},
    ]
    rm = CareerRoadmap(
        student_user_id=current_user.id,
        target_role=payload.target_role,
        opportunity_id=payload.opportunity_id,
        readiness_score=readiness["readiness_score"],
        steps=steps,
    )
    db.add(rm)
    db.commit()
    db.refresh(rm)
    return rm


@router.post("/roadmaps/{roadmap_id}/steps/{step_id}/toggle")
def toggle_roadmap_step(
    roadmap_id: str,
    step_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rm = db.query(CareerRoadmap).filter(CareerRoadmap.id == roadmap_id, CareerRoadmap.student_user_id == current_user.id).first()
    if not rm:
        raise HTTPException(status_code=404, detail="Roadmap not found")
    updated = []
    for s in (rm.steps or []):
        if s.get("id") == step_id:
            s = {**s, "completed": not s.get("completed", False)}
        updated.append(s)
    rm.steps = updated
    db.commit()
    db.refresh(rm)
    return rm
