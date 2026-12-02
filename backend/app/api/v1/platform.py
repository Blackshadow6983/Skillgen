from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_active_admin, get_current_institute, get_current_organization, get_current_user
from app.core.database import get_db
from app.models.community import Community
from app.models.institute_mgmt import (
    AttendanceRecord,
    BatchEnrollment,
    InstituteBatch,
    InstituteCertificate,
    InstituteProgramme,
    StudentSkill,
)
from app.models.learning import CourseEnrollment, CreatorProfile, LearningCourse, Notification, QuizAttempt
from app.models.organization import Institute, Organization
from app.models.phase4 import (
    AssignmentApplication,
    AssignmentSubmission,
    MicroAssignment,
    OrganizationReport,
    ProjectTemplate,
    StudentProject,
    WorkExperienceRecord,
)
from app.models.phase5 import EmploymentOpportunity, PortfolioAnalyticsEvent, StudentPortfolio
from app.models.phase6 import AdminAuditLog, NotificationPreference
from app.models.user import User

router = APIRouter()


class NotificationPrefIn(BaseModel):
    in_app_enabled: Optional[bool] = None
    email_enabled: Optional[bool] = None
    categories_muted: Optional[List[str]] = None


# ============================================================
# 1. UNIFIED NOTIFICATIONS & PREFERENCES
# ============================================================

@router.get("/notifications")
def list_my_notifications(
    unread_only: bool = False,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notification).filter(Notification.user_id == current_user.id)
    if unread_only:
        q = q.filter(Notification.is_read == False)
    total = q.count()
    unread_count = db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).count()
    items = q.order_by(Notification.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "unread_count": unread_count,
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "link_view": n.link_view,
                "is_read": n.is_read,
                "created_at": n.created_at,
            }
            for n in items
        ],
    }


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.commit()
    return {"id": n.id, "is_read": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).update({"is_read": True})
    db.commit()
    return {"marked_all_read": True}


@router.delete("/notifications/{notif_id}")
def delete_my_notification(
    notif_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    db.delete(n)
    db.commit()
    return {"deleted": True}


@router.get("/notifications/preferences")
def get_notification_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == current_user.id).first()
    if not pref:
        pref = NotificationPreference(user_id=current_user.id)
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


@router.put("/notifications/preferences")
def update_notification_preferences(
    payload: NotificationPrefIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == current_user.id).first()
    if not pref:
        pref = NotificationPreference(user_id=current_user.id)
        db.add(pref)
        db.flush()
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(pref, k, v)
    db.commit()
    db.refresh(pref)
    return pref


# ============================================================
# 2. GLOBAL SEARCH & DISCOVERY (RBAC & PRIVACY ENFORCED)
# ============================================================

@router.get("/search")
def global_platform_search(
    q: str = Query(..., min_length=1, max_length=120),
    category: str = Query("all"),
    limit: int = Query(5, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    term = q.strip().lower()
    results: dict[str, list] = {}

    if category in ("all", "courses"):
        courses = db.query(LearningCourse).filter(LearningCourse.is_published == True).all()
        results["courses"] = [
            {"id": c.id, "title": c.title, "category": c.category, "difficulty": c.difficulty, "view": "learning"}
            for c in courses
            if term in c.title.lower() or term in (c.description or "").lower()
        ][:limit]

    if category in ("all", "creators"):
        creators = db.query(CreatorProfile).filter(CreatorProfile.is_verified == True).all()
        results["creators"] = [
            {"id": c.id, "title": c.display_name, "category": c.headline, "view": "creator-hub"}
            for c in creators
            if term in c.display_name.lower() or term in (c.headline or "").lower()
        ][:limit]

    if category in ("all", "skills"):
        # Strictly scoped to current_user's own skills (never exposes other students' skills!)
        my_skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
        results["skills"] = [
            {"id": s.id, "title": s.skill_name, "category": s.proficiency_level, "view": "skills"}
            for s in my_skills
            if term in s.skill_name.lower()
        ][:limit]

    if category in ("all", "projects"):
        tpls = db.query(ProjectTemplate).filter(ProjectTemplate.is_published == True).all()
        results["projects"] = [
            {"id": p.id, "title": p.title, "category": p.category, "difficulty": p.difficulty, "view": "project-studio"}
            for p in tpls
            if term in p.title.lower() or term in (p.description or "").lower()
        ][:limit]

    if category in ("all", "institutes"):
        insts = db.query(Institute).filter(Institute.is_verified == True).all()
        results["institutes"] = [
            {"id": i.id, "title": i.institute_name, "category": i.city_state or i.institute_type, "view": "my-institutes"}
            for i in insts
            if term in i.institute_name.lower()
        ][:limit]

    if category in ("all", "organizations"):
        orgs = db.query(Organization).filter(Organization.is_verified == True).all()
        results["organizations"] = [
            {"id": o.id, "title": o.company_name, "category": o.industry or "Organization", "view": "micro-internships"}
            for o in orgs
            if term in o.company_name.lower()
        ][:limit]

    if category in ("all", "micro_internships"):
        assigns = (
            db.query(MicroAssignment)
            .join(Organization, MicroAssignment.organization_id == Organization.id)
            .filter(MicroAssignment.status == "open", Organization.is_verified == True)
            .all()
        )
        results["micro_internships"] = [
            {"id": a.id, "title": a.title, "category": a.category, "view": "micro-internships"}
            for a in assigns
            if term in a.title.lower() or term in (a.description or "").lower()
        ][:limit]

    if category in ("all", "opportunities"):
        opps = db.query(EmploymentOpportunity).filter(EmploymentOpportunity.is_active == True).all()
        results["opportunities"] = [
            {"id": o.id, "title": o.title, "category": o.organization_name, "view": "employment"}
            for o in opps
            if term in o.title.lower() or term in o.organization_name.lower()
        ][:limit]

    if category in ("all", "communities"):
        comms = db.query(Community).all()
        results["communities"] = [
            {"id": c.id, "title": c.name, "category": c.category, "view": "communities"}
            for c in comms
            if term in c.name.lower() or term in (c.description or "").lower()
        ][:limit]

    total_hits = sum(len(v) for v in results.values())
    return {"query": q, "total_hits": total_hits, "results": results}


# ============================================================
# 3. REAL-DATA PLATFORM ANALYTICS (NO PII IN AGGREGATES)
# ============================================================

@router.get("/analytics/student")
def get_student_analytics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    enrs = db.query(CourseEnrollment).filter(CourseEnrollment.user_id == current_user.id).all()
    quizzes = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).order_by(QuizAttempt.submitted_at.asc()).all()
    skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    projects = db.query(StudentProject).filter(StudentProject.student_user_id == current_user.id).all()
    work_exp = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == current_user.id).count()
    pf = db.query(StudentPortfolio).filter(StudentPortfolio.student_user_id == current_user.id).first()
    pf_visits = db.query(PortfolioAnalyticsEvent).filter(PortfolioAnalyticsEvent.portfolio_id == pf.id).count() if pf else 0

    return {
        "courses_enrolled": len(enrs),
        "courses_completed": sum(1 for e in enrs if e.progress_percentage >= 100.0),
        "quiz_attempts_count": len(quizzes),
        "average_quiz_score": round(sum(q.percentage for q in quizzes) / len(quizzes), 1) if quizzes else 0.0,
        "quiz_trend": [{"percentage": q.percentage, "passed": q.passed} for q in quizzes[-10:]],
        "skills_acquired": len(skills),
        "projects_completed": sum(1 for p in projects if p.status == "approved"),
        "assignments_completed": work_exp,
        "portfolio_visits": pf_visits,
    }


@router.get("/analytics/institute")
def get_institute_analytics(
    current_user: User = Depends(get_current_institute),
    db: Session = Depends(get_db),
):
    inst = db.query(Institute).filter(Institute.user_id == current_user.id).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Institute not found")
    enrs = db.query(BatchEnrollment).filter(BatchEnrollment.institute_id == inst.id, BatchEnrollment.status == "active").all()
    att = db.query(AttendanceRecord).filter(AttendanceRecord.institute_id == inst.id).all()
    certs = db.query(InstituteCertificate).filter(InstituteCertificate.institute_id == inst.id, InstituteCertificate.status == "active").count()
    return {
        "total_enrolled_students": len({e.student_user_id for e in enrs}),
        "programmes_count": db.query(InstituteProgramme).filter(InstituteProgramme.institute_id == inst.id).count(),
        "batches_count": db.query(InstituteBatch).filter(InstituteBatch.institute_id == inst.id).count(),
        "attendance_records": len(att),
        "attendance_rate": round((sum(1 for a in att if a.status in ("present", "late")) / len(att)) * 100.0, 1) if att else 0.0,
        "certificates_issued": certs,
    }


@router.get("/analytics/organization")
def get_organization_analytics(
    current_user: User = Depends(get_current_organization),
    db: Session = Depends(get_db),
):
    org = db.query(Organization).filter(Organization.user_id == current_user.id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    assigns = db.query(MicroAssignment).filter(MicroAssignment.organization_id == org.id).all()
    a_ids = [a.id for a in assigns]
    apps = db.query(AssignmentApplication).filter(AssignmentApplication.assignment_id.in_(a_ids)).all() if a_ids else []
    subs = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id.in_(a_ids)).all() if a_ids else []
    approved_subs = [s for s in subs if s.status == "approved"]
    scored = [s.performance_score for s in approved_subs if s.performance_score is not None]
    return {
        "assignments_published": len(assigns),
        "applications_received": len(apps),
        "students_selected": sum(1 for a in apps if a.status == "selected"),
        "submissions_total": len(subs),
        "submission_approval_rate": round((len(approved_subs) / len(subs)) * 100.0, 1) if subs else 0.0,
        "average_evaluation_score": round(sum(scored) / len(scored), 1) if scored else 0.0,
    }


@router.get("/analytics/admin")
def get_admin_platform_analytics(
    admin: User = Depends(get_current_active_admin),
    db: Session = Depends(get_db),
):
    return {
        "total_users": db.query(User).count(),
        "active_students": db.query(User).filter(User.role == "student", User.is_active == True).count(),
        "verified_institutes": db.query(Institute).filter(Institute.is_verified == True).count(),
        "verified_organizations": db.query(Organization).filter(Organization.is_verified == True).count(),
        "active_creators": db.query(CreatorProfile).filter(CreatorProfile.is_verified == True).count(),
        "published_courses": db.query(LearningCourse).filter(LearningCourse.is_published == True).count(),
        "quiz_attempts": db.query(QuizAttempt).count(),
        "student_projects": db.query(StudentProject).count(),
        "micro_assignments": db.query(MicroAssignment).count(),
        "employment_opportunities": db.query(EmploymentOpportunity).count(),
        "open_org_reports": db.query(OrganizationReport).filter(OrganizationReport.status == "open").count(),
    }


@router.get("/admin/audit-logs")
def list_admin_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    admin: User = Depends(get_current_active_admin),
    db: Session = Depends(get_db),
):
    return db.query(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit).all()
