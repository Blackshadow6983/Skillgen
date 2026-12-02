import os
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.career import CareerRecommendation
from app.models.institute_mgmt import BatchEnrollment, InstituteTrainer, StudentSkill
from app.models.learning import CourseEnrollment, LearningCourse, Notification
from app.models.organization import Institute
from app.models.phase4 import (
    ProjectAiUsage,
    ProjectMilestone,
    ProjectReview,
    ProjectSubmission,
    ProjectTemplate,
    StudentProject,
    WorkExperienceRecord,
)
from app.models.user import User
from app.services.ai_service import assist_project_step_ai
from app.services.phase4_seed import seed_phase4_templates
from app.services.skill_service import record_skill_evidence

router = APIRouter()


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _notify(db: Session, user_id: str, title: str, message: str, link_view: str = "project-studio") -> None:
    db.add(Notification(user_id=user_id, title=title[:200], message=message, link_view=link_view, is_read=False))


# ---------- Schemas ----------

class StartProjectIn(BaseModel):
    template_id: Optional[str] = None
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    description: Optional[str] = None
    category: str = "Web Development"
    difficulty: str = Field("Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    technologies: List[str] = []
    skills_targeted: List[str] = []


class UpdateProjectIn(BaseModel):
    notes: Optional[str] = None
    github_url: Optional[str] = Field(None, max_length=500)
    live_url: Optional[str] = Field(None, max_length=500)
    screenshots: Optional[List[str]] = None
    attached_files: Optional[List[str]] = None
    is_public_portfolio: Optional[bool] = None


class SubmitProjectIn(BaseModel):
    deliverable_notes: str = Field(..., min_length=5)
    github_url: Optional[str] = Field(None, max_length=500)
    live_url: Optional[str] = Field(None, max_length=500)
    screenshots: List[str] = []
    attached_files: List[str] = []


class ProjectAiAssistIn(BaseModel):
    mode: str = Field("explain", pattern="^(explain|tasks|debug|review|architecture)$")
    question: str = Field(..., min_length=3, max_length=1500)
    code_snippet: str = ""


class ProjectEvaluateIn(BaseModel):
    functionality_score: float = Field(..., ge=0.0, le=100.0)
    code_quality_score: float = Field(..., ge=0.0, le=100.0)
    design_score: float = Field(..., ge=0.0, le=100.0)
    documentation_score: float = Field(..., ge=0.0, le=100.0)
    feedback: str = Field(..., min_length=3)
    suggestions: Optional[str] = None
    decision: str = Field(..., pattern="^(approved|needs_revision)$")


# ---------- Discovery & Recommendations ----------

@router.get("/templates")
def list_project_templates(
    category: Optional[str] = None,
    difficulty: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
):
    seed_phase4_templates(db)
    q = db.query(ProjectTemplate).filter(ProjectTemplate.is_published == True)
    if category and category != "All":
        q = q.filter(ProjectTemplate.category == category)
    if difficulty and difficulty != "All":
        q = q.filter(ProjectTemplate.difficulty == difficulty)
    items = q.order_by(ProjectTemplate.difficulty, ProjectTemplate.title).all()
    if search:
        s = search.strip().lower()
        items = [
            p for p in items
            if s in p.title.lower() or s in p.description.lower() or any(s in sk.lower() for sk in (p.required_skills or []))
        ]
    return items


@router.get("/recommendations")
def get_personalized_project_recommendations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    seed_phase4_templates(db)
    templates = db.query(ProjectTemplate).filter(ProjectTemplate.is_published == True).all()
    my_skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    skill_map = {s.skill_name.lower(): s for s in my_skills}

    completed_projects = db.query(StudentProject).filter(
        StudentProject.student_user_id == current_user.id,
        StudentProject.status == "approved",
    ).count()

    has_intermediate_skill = any(
        s.proficiency_level in ("Intermediate", "Advanced", "Expert") for s in my_skills
    )

    career_recs = db.query(CareerRecommendation).filter(CareerRecommendation.user_id == current_user.id).all()
    career_text = " ".join((c.reasoning or "") for c in career_recs).lower()

    enrolled_courses = db.query(CourseEnrollment).filter(CourseEnrollment.user_id == current_user.id).all()
    course_skills = set()
    if enrolled_courses:
        c_ids = [e.course_id for e in enrolled_courses]
        for c in db.query(LearningCourse).filter(LearningCourse.id.in_(c_ids)).all():
            for sk in (c.skills or []):
                course_skills.add(sk.lower())

    recs = []
    for tpl in templates:
        req = [r.lower() for r in (tpl.required_skills or [])]
        matching = [r for r in (tpl.required_skills or []) if r.lower() in skill_map or r.lower() in course_skills]
        missing = [r for r in (tpl.required_skills or []) if r.lower() not in skill_map and r.lower() not in course_skills]

        # Prerequisite guardrail: do not recommend Advanced projects without Intermediate+ skill or prior approved project
        if tpl.difficulty == "Advanced" and not has_intermediate_skill and completed_projects == 0 and len(matching) < 2:
            continue

        score = len(matching) * 25 + (15 if tpl.category.lower() in career_text else 0) + (10 if tpl.difficulty == "Beginner" else 5)
        reason_parts = []
        if matching:
            reason_parts.append(f"Builds on your existing skills: {', '.join(matching)}")
        if missing:
            reason_parts.append(f"Helps develop: {', '.join(missing)}")
        if not reason_parts:
            reason_parts.append(f"Strong {tpl.difficulty} starting point in {tpl.category}")

        recs.append({
            "template": tpl,
            "relevance_score": min(100, score),
            "why_recommended": " • ".join(reason_parts),
            "matching_skills": matching,
            "skills_to_develop": missing or (tpl.required_skills or []),
        })

    recs.sort(key=lambda x: x["relevance_score"], reverse=True)
    return recs[:6]


# ---------- Workspace & Milestones ----------

@router.post("/start", status_code=status.HTTP_201_CREATED)
def start_project_workspace(
    payload: StartProjectIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tpl = None
    if payload.template_id:
        tpl = db.query(ProjectTemplate).filter(ProjectTemplate.id == payload.template_id).first()
        if not tpl:
            raise HTTPException(status_code=404, detail="Project template not found")

    proj = StudentProject(
        student_user_id=current_user.id,
        template_id=tpl.id if tpl else None,
        title=payload.title or (tpl.title if tpl else "Custom SkillGen Project"),
        description=payload.description or (tpl.description if tpl else ""),
        category=tpl.category if tpl else payload.category,
        difficulty=tpl.difficulty if tpl else payload.difficulty,
        technologies=payload.technologies or (tpl.recommended_technologies if tpl else []),
        skills_targeted=payload.skills_targeted or (tpl.required_skills if tpl else []),
        status="in_progress",
        progress_percentage=0.0,
    )
    db.add(proj)
    db.flush()

    milestones_src = (tpl.milestones_template if tpl else []) or [
        {"title": "Requirements & Architecture", "description": "Define scope and technical design"},
        {"title": "Core Implementation", "description": "Build primary features and tests"},
        {"title": "Documentation & Submission", "description": "Finalize README, demo links, and submit"},
    ]
    for idx, m in enumerate(milestones_src):
        db.add(
            ProjectMilestone(
                student_project_id=proj.id,
                title=m.get("title", f"Milestone {idx + 1}"),
                description=m.get("description", ""),
                order_index=idx,
            )
        )

    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


def _serialize_project(proj: StudentProject) -> dict:
    return {
        "id": proj.id,
        "student_user_id": proj.student_user_id,
        "template_id": proj.template_id,
        "title": proj.title,
        "description": proj.description,
        "category": proj.category,
        "difficulty": proj.difficulty,
        "technologies": proj.technologies,
        "skills_targeted": proj.skills_targeted,
        "status": proj.status,
        "progress_percentage": proj.progress_percentage,
        "notes": proj.notes,
        "github_url": proj.github_url,
        "live_url": proj.live_url,
        "screenshots": proj.screenshots,
        "attached_files": proj.attached_files,
        "is_public_portfolio": proj.is_public_portfolio,
        "evaluation_score": proj.evaluation_score,
        "verification_status": proj.verification_status,
        "reviewer_feedback": proj.reviewer_feedback,
        "completed_at": proj.completed_at,
        "created_at": proj.created_at,
        "milestones": [
            {
                "id": m.id,
                "title": m.title,
                "description": m.description,
                "order_index": m.order_index,
                "is_completed": m.is_completed,
                "completed_at": m.completed_at,
            }
            for m in sorted(proj.milestones, key=lambda x: x.order_index)
        ],
        "submissions": [
            {
                "id": s.id,
                "version_number": s.version_number,
                "deliverable_notes": s.deliverable_notes,
                "github_url": s.github_url,
                "live_url": s.live_url,
                "submitted_at": s.submitted_at,
            }
            for s in sorted(proj.submissions, key=lambda x: x.version_number, reverse=True)
        ],
        "reviews": [
            {
                "id": r.id,
                "reviewer_type": r.reviewer_type,
                "overall_score": r.overall_score,
                "functionality_score": r.functionality_score,
                "code_quality_score": r.code_quality_score,
                "design_score": r.design_score,
                "documentation_score": r.documentation_score,
                "feedback": r.feedback,
                "suggestions": r.suggestions,
                "decision": r.decision,
                "created_at": r.created_at,
            }
            for r in sorted(proj.reviews, key=lambda x: x.created_at, reverse=True)
        ],
    }


@router.get("/my-projects")
def list_my_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    projs = (
        db.query(StudentProject)
        .filter(StudentProject.student_user_id == current_user.id)
        .order_by(StudentProject.updated_at.desc())
        .all()
    )
    return [_serialize_project(p) for p in projs]


@router.put("/my-projects/{project_id}")
def update_my_project(
    project_id: str,
    payload: UpdateProjectIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(StudentProject).filter(
        StudentProject.id == project_id, StudentProject.student_user_id == current_user.id
    ).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project workspace not found")

    data = payload.model_dump(exclude_unset=True)
    if data.get("is_public_portfolio") is True and proj.status != "approved":
        raise HTTPException(status_code=400, detail="Only approved projects can be published to your public portfolio")
    for k, v in data.items():
        setattr(proj, k, v)
    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


@router.post("/my-projects/{project_id}/milestones/{milestone_id}/toggle")
def toggle_project_milestone(
    project_id: str,
    milestone_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(StudentProject).filter(
        StudentProject.id == project_id, StudentProject.student_user_id == current_user.id
    ).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project workspace not found")
    ms = db.query(ProjectMilestone).filter(
        ProjectMilestone.id == milestone_id, ProjectMilestone.student_project_id == proj.id
    ).first()
    if not ms:
        raise HTTPException(status_code=404, detail="Milestone not found")

    ms.is_completed = not ms.is_completed
    ms.completed_at = utc_now() if ms.is_completed else None
    db.flush()

    all_ms = db.query(ProjectMilestone).filter(ProjectMilestone.student_project_id == proj.id).all()
    done = sum(1 for m in all_ms if m.is_completed)
    proj.progress_percentage = round((done / max(1, len(all_ms))) * 100.0, 1)
    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


@router.post("/my-projects/{project_id}/submit", status_code=status.HTTP_201_CREATED)
def submit_project_deliverables(
    project_id: str,
    payload: SubmitProjectIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(StudentProject).filter(
        StudentProject.id == project_id, StudentProject.student_user_id == current_user.id
    ).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project workspace not found")

    version = len(proj.submissions) + 1
    sub = ProjectSubmission(
        student_project_id=proj.id,
        student_user_id=current_user.id,
        version_number=version,
        deliverable_notes=payload.deliverable_notes,
        github_url=payload.github_url or proj.github_url,
        live_url=payload.live_url or proj.live_url,
        screenshots=payload.screenshots or proj.screenshots or [],
        attached_files=payload.attached_files or proj.attached_files or [],
    )
    db.add(sub)
    if payload.github_url:
        proj.github_url = payload.github_url
    if payload.live_url:
        proj.live_url = payload.live_url
    proj.status = "submitted"
    _notify(db, current_user.id, f"Project Submitted: {proj.title}", f"Submission v{version} recorded for review.")
    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


# ---------- AI Project Assistant (with configurable daily limit) ----------

@router.post("/my-projects/{project_id}/ai-assist")
async def project_ai_assistant(
    project_id: str,
    payload: ProjectAiAssistIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    proj = db.query(StudentProject).filter(
        StudentProject.id == project_id, StudentProject.student_user_id == current_user.id
    ).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project workspace not found")

    daily_limit = int(os.getenv("PROJECT_AI_DAILY_LIMIT", "20"))
    today_str = utc_now().strftime("%Y-%m-%d")
    used_today = db.query(ProjectAiUsage).filter(
        ProjectAiUsage.student_user_id == current_user.id,
        ProjectAiUsage.usage_date == today_str,
    ).count()
    if used_today >= daily_limit:
        raise HTTPException(
            status_code=429,
            detail=f"Daily AI Project Assistant limit ({daily_limit}) reached. Try again tomorrow.",
        )

    res = await assist_project_step_ai(
        project_title=proj.title,
        technologies=proj.technologies or [],
        mode=payload.mode,
        question=payload.question,
        code_snippet=payload.code_snippet,
    )

    db.add(
        ProjectAiUsage(
            student_user_id=current_user.id,
            student_project_id=proj.id,
            assistant_mode=payload.mode,
            prompt_summary=payload.question[:250],
            usage_date=today_str,
        )
    )
    db.commit()
    return {
        **res,
        "remaining_today": max(0, daily_limit - used_today - 1),
        "note": "AI Assistant provides guided mentorship; implement and verify your own work.",
    }


# ---------- Automated Check & Expert Human Evaluation ----------

@router.post("/my-projects/{project_id}/automated-check")
def run_automated_project_precheck(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Advisory automated pre-check; explicitly NOT equivalent to human expert verification."""
    proj = db.query(StudentProject).filter(
        StudentProject.id == project_id, StudentProject.student_user_id == current_user.id
    ).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Project workspace not found")

    has_repo = bool(proj.github_url and "github.com" in proj.github_url.lower())
    has_live = bool(proj.live_url)
    has_notes = bool(proj.notes and len(proj.notes.strip()) >= 20)
    ms_score = proj.progress_percentage or 0.0

    func_score = round(min(100.0, ms_score * 0.8 + (20.0 if has_live else 0.0)), 1)
    code_score = 75.0 if has_repo else 30.0
    design_score = 75.0 if (proj.screenshots or has_live) else 45.0
    doc_score = 80.0 if has_notes else 40.0
    overall = round((func_score + code_score + design_score + doc_score) / 4.0, 1)

    suggestions = []
    if not has_repo:
        suggestions.append("Attach a valid GitHub repository URL.")
    if ms_score < 100.0:
        suggestions.append("Complete all project milestones before final submission.")
    if not has_notes:
        suggestions.append("Add architectural/implementation notes for reviewers.")

    review = ProjectReview(
        student_project_id=proj.id,
        reviewer_user_id=None,
        reviewer_type="automated",
        functionality_score=func_score,
        code_quality_score=code_score,
        design_score=design_score,
        documentation_score=doc_score,
        overall_score=overall,
        feedback="Advisory automated readiness check only — does not substitute for human trainer/institute verification.",
        suggestions=" ".join(suggestions) or "Ready for human trainer/institute review.",
        decision="advisory",
    )
    db.add(review)
    if proj.verification_status == "unverified":
        proj.verification_status = "ai_checked"
    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


@router.post("/{project_id}/evaluate")
def evaluate_student_project(
    project_id: str,
    payload: ProjectEvaluateIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Expert evaluation by Trainer, Institute, or Admin."""
    reviewer_type = None
    if current_user.role in ("admin", "institute"):
        reviewer_type = "institute" if current_user.role == "institute" else "trainer"
    elif current_user.role == "organization":
        reviewer_type = "organization"
    else:
        tr = db.query(InstituteTrainer).filter(
            InstituteTrainer.user_id == current_user.id, InstituteTrainer.status == "active"
        ).first()
        if tr:
            reviewer_type = "trainer"

    if not reviewer_type:
        raise HTTPException(status_code=403, detail="Only authorized trainers, institutes, or admins can evaluate projects")

    proj = db.query(StudentProject).filter(StudentProject.id == project_id).first()
    if not proj:
        raise HTTPException(status_code=404, detail="Student project not found")

    # If institute or trainer, ensure student is enrolled in their institute
    if reviewer_type == "institute":
        inst = db.query(Institute).filter(Institute.user_id == current_user.id).first()
        if inst:
            enr = db.query(BatchEnrollment).filter(
                BatchEnrollment.institute_id == inst.id,
                BatchEnrollment.student_user_id == proj.student_user_id,
                BatchEnrollment.status == "active",
            ).first()
            if not enr:
                raise HTTPException(status_code=403, detail="Student is not enrolled in your institute")

    overall = round(
        (payload.functionality_score + payload.code_quality_score + payload.design_score + payload.documentation_score) / 4.0,
        1,
    )
    review = ProjectReview(
        student_project_id=proj.id,
        reviewer_user_id=current_user.id,
        reviewer_type=reviewer_type,
        functionality_score=payload.functionality_score,
        code_quality_score=payload.code_quality_score,
        design_score=payload.design_score,
        documentation_score=payload.documentation_score,
        overall_score=overall,
        feedback=payload.feedback,
        suggestions=payload.suggestions,
        decision=payload.decision,
    )
    db.add(review)

    proj.evaluation_score = overall
    proj.reviewer_feedback = payload.feedback
    proj.status = payload.decision
    if payload.decision == "approved":
        proj.verification_status = f"{reviewer_type}_verified"
        proj.completed_at = utc_now()
        if proj.skills_targeted:
            record_skill_evidence(
                db=db,
                student_user_id=proj.student_user_id,
                skill_names=proj.skills_targeted,
                source_type="project",
                source_id=proj.id,
                source_title=f"Project: {proj.title}",
                score_awarded=min(85.0, overall),
                weight=1.4,
                is_verified=True,
                verified_by_user_id=current_user.id,
                category=proj.category,
                notes=f"Approved ({overall}%): {payload.feedback[:120]}",
            )

    _notify(
        db,
        proj.student_user_id,
        f"Project Reviewed: {proj.title}",
        f"Your project received {overall}% ({payload.decision.replace('_', ' ')}).",
    )
    db.commit()
    db.refresh(proj)
    return _serialize_project(proj)


@router.get("/portfolio/me")
def get_my_portfolio(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    projects = (
        db.query(StudentProject)
        .filter(
            StudentProject.student_user_id == current_user.id,
            StudentProject.status == "approved",
        )
        .order_by(StudentProject.completed_at.desc())
        .all()
    )
    experiences = (
        db.query(WorkExperienceRecord)
        .filter(WorkExperienceRecord.student_user_id == current_user.id)
        .order_by(WorkExperienceRecord.completion_date.desc())
        .all()
    )
    return {
        "approved_projects": [_serialize_project(p) for p in projects],
        "verified_experience": experiences,
    }
