from typing import List, Dict, Any
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.models.career import CareerRecommendation
from app.models.subject import UserSubjectInterest
from app.models.course import UserSavedCourse, Course
from app.models.community import CommunityMember
from app.models.hackathon import Hackathon
from app.models.deployment import Deployment
from app.api.deps import get_current_user
from app.api.v1.auth import build_user_out

router = APIRouter()

@router.get("/overview")
def get_dashboard_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns full personalized student dashboard metrics, recommendations,
    joined communities, active deployments, and upcoming events.
    """
    # 1. Profile Completion calculation
    completion_points = 20  # Base account + email verified
    if current_user.profile and current_user.profile.full_name:
        completion_points += 20
    if current_user.profile and current_user.profile.bio:
        completion_points += 15
    if current_user.education and current_user.education.current_education:
        completion_points += 25
    if current_user.purposes:
        completion_points += 20
    profile_completion = min(100, completion_points)

    # 2. Recommended Careers
    recs = db.query(CareerRecommendation).filter(
        CareerRecommendation.user_id == current_user.id
    ).order_by(CareerRecommendation.match_percentage.desc()).limit(3).all()

    careers_out = [
        {
            "id": r.career.id,
            "title": r.career.title,
            "category": r.career.category.name if r.career.category else "Technology",
            "match_percentage": r.match_percentage,
            "demand_level": r.career.demand_level,
            "average_salary": r.career.average_salary,
            "why_matched": r.why_matched,
            "saved": r.saved
        }
        for r in recs
    ]

    # 3. Favourite / Rated Subjects
    subjects = db.query(UserSubjectInterest).filter(
        UserSubjectInterest.user_id == current_user.id
    ).order_by(UserSubjectInterest.interest_rating.desc()).limit(5).all()

    subjects_out = [
        {
            "id": s.subject.id,
            "name": s.subject.name,
            "code": s.subject.code,
            "category": s.subject.category,
            "rating": s.interest_rating
        }
        for s in subjects
    ]

    # 4. Recommended Courses (matching top career)
    all_courses = db.query(Course).limit(4).all()
    courses_out = [
        {
            "id": c.id,
            "title": c.title,
            "provider_name": c.provider.name,
            "provider_logo": c.provider.logo_url,
            "difficulty": c.difficulty,
            "duration": c.duration,
            "is_free": c.is_free,
            "certificate_available": c.certificate_available,
            "official_url": c.official_url
        }
        for c in all_courses
    ]

    # 5. Joined Communities
    memberships = db.query(CommunityMember).filter(
        CommunityMember.user_id == current_user.id
    ).all()
    communities_out = [
        {
            "id": m.community.id,
            "name": m.community.name,
            "category": m.community.category,
            "logo_url": m.community.logo_url,
            "role": m.role,
            "member_count": m.community.member_count
        }
        for m in memberships
    ]

    # 6. Upcoming Hackathons
    hackathons = db.query(Hackathon).filter(
        Hackathon.status == "upcoming"
    ).order_by(Hackathon.start_date.asc()).limit(3).all()
    hackathons_out = [
        {
            "id": h.id,
            "title": h.title,
            "organizer": h.organizer,
            "mode": h.mode,
            "prize_pool": h.prize_pool,
            "registration_deadline": h.registration_deadline,
            "official_url": h.official_url
        }
        for h in hackathons
    ]

    # 7. Active Deployments
    deployments = db.query(Deployment).filter(
        Deployment.user_id == current_user.id
    ).order_by(Deployment.created_at.desc()).limit(3).all()
    deployments_out = [
        {
            "id": d.id,
            "project_name": d.project_name,
            "framework": d.framework,
            "provider": d.provider,
            "status": d.status,
            "live_url": d.live_url
        }
        for d in deployments
    ]

    # 8. Saved Items Count
    saved_courses_count = db.query(UserSavedCourse).filter(
        UserSavedCourse.user_id == current_user.id
    ).count()

    # 9. Unified Phases 2-5 Aggregation & Personalized Next Actions
    from app.models.learning import CourseEnrollment, QuizAttempt, Notification
    from app.models.institute_mgmt import StudentSkill, InstituteCertificate
    from app.models.phase4 import StudentProject, AssignmentApplication, AssignmentWorkspace, WorkExperienceRecord
    from app.models.phase5 import StudentCV, StudentPortfolio, CareerRoadmap

    enrolled_courses = db.query(CourseEnrollment).filter(CourseEnrollment.user_id == current_user.id).all()
    completed_courses = sum(1 for e in enrolled_courses if e.progress_percentage >= 100.0)
    quiz_attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).order_by(QuizAttempt.submitted_at.desc()).limit(5).all()
    skills = db.query(StudentSkill).filter(StudentSkill.student_user_id == current_user.id).all()
    projects = db.query(StudentProject).filter(StudentProject.student_user_id == current_user.id).all()
    active_projects = [p for p in projects if p.status in ("in_progress", "needs_revision")]
    approved_projects = [p for p in projects if p.status == "approved"]
    apps_count = db.query(AssignmentApplication).filter(AssignmentApplication.student_user_id == current_user.id).count()
    ongoing_ws = db.query(AssignmentWorkspace).filter(
        AssignmentWorkspace.student_user_id == current_user.id,
        AssignmentWorkspace.status.in_(["active", "submitted", "revision_requested"]),
    ).count()
    work_exp_count = db.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == current_user.id).count()
    cert_count = db.query(InstituteCertificate).filter(
        InstituteCertificate.student_user_id == current_user.id, InstituteCertificate.status == "active"
    ).count()
    cv_count = db.query(StudentCV).filter(StudentCV.student_user_id == current_user.id).count()
    pf = db.query(StudentPortfolio).filter(StudentPortfolio.student_user_id == current_user.id).first()
    roadmap_count = db.query(CareerRoadmap).filter(CareerRoadmap.student_user_id == current_user.id).count()
    recent_notifs = db.query(Notification).filter(Notification.user_id == current_user.id).order_by(Notification.created_at.desc()).limit(5).all()
    unread_notif_count = db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).count()

    next_actions = []
    if len(enrolled_courses) == 0:
        next_actions.append({"title": "Enrol in your first Interactive Learning course", "view": "learning", "priority": "high"})
    if len(quiz_attempts) == 0:
        next_actions.append({"title": "Take a chapter quiz to verify your first skill", "view": "learning", "priority": "high"})
    if active_projects:
        next_actions.append({"title": f"Continue and submit your project: {active_projects[0].title}", "view": "project-studio", "priority": "medium"})
    elif len(approved_projects) == 0:
        next_actions.append({"title": "Start a practical project in Project Development Studio", "view": "project-studio", "priority": "medium"})
    if work_exp_count == 0 and ongoing_ws == 0:
        next_actions.append({"title": "Apply for a verified Organization Micro-Internship", "view": "micro-internships", "priority": "medium"})
    if cv_count == 0:
        next_actions.append({"title": "Generate your tailored CV in AI CV Builder", "view": "cv-portfolio", "priority": "medium"})
    if not pf or not pf.is_public:
        next_actions.append({"title": "Publish your Student Portfolio URL", "view": "cv-portfolio", "priority": "low"})

    return {
        "user": build_user_out(current_user),
        "profile_completion": profile_completion,
        "recommended_careers": careers_out,
        "favourite_subjects": subjects_out,
        "recommended_courses": courses_out,
        "joined_communities": communities_out,
        "upcoming_hackathons": hackathons_out,
        "active_deployments": deployments_out,
        "metrics": {
            "reputation_points": current_user.profile.reputation_points if current_user.profile else 10,
            "reputation_level": current_user.profile.reputation_level if current_user.profile else "Newcomer",
            "saved_courses_count": saved_courses_count,
            "communities_count": len(communities_out),
            "deployments_count": len(deployments_out),
        },
        "unified": {
            "enrolled_courses_count": len(enrolled_courses),
            "completed_courses_count": completed_courses,
            "recent_quizzes": [{"quiz_id": q.quiz_id, "percentage": q.percentage, "passed": q.passed} for q in quiz_attempts],
            "skills_count": len(skills),
            "verified_skills_count": sum(1 for s in skills if s.verification_status in ("trainer_verified", "institute_verified") or s.score >= 55.0),
            "active_projects_count": len(active_projects),
            "approved_projects_count": len(approved_projects),
            "micro_internship_applications": apps_count,
            "ongoing_assignments_count": ongoing_ws,
            "verified_work_experience_count": work_exp_count,
            "certificates_count": cert_count,
            "cv_completed": cv_count > 0,
            "portfolio_public": bool(pf and pf.is_public),
            "roadmaps_count": roadmap_count,
            "unread_notifications": unread_notif_count,
            "recent_notifications": [
                {"id": n.id, "title": n.title, "message": n.message, "link_view": n.link_view, "is_read": n.is_read, "created_at": n.created_at}
                for n in recent_notifs
            ],
            "next_actions": next_actions[:5],
        },
    }
