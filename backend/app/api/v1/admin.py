from typing import List, Optional
import re
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.cache import fast_cache
from app.models.user import User
from app.models.organization import Organization, Institute
from app.models.learning import (
    CreatorProfile, LearningCourse, CreatorVideo, ContentReport, CourseReview, Notification
)
from app.models.career import (
    Career, CareerCategory, CareerSkill, CareerQualification, CareerExam, CareerCourse, CareerSubject
)
from app.models.subject import AcademicSubject, EducationStream
from app.models.course import Course, CourseProvider
from app.models.community import Community, MentorshipProfile
from app.models.hackathon import Hackathon
from app.models.deployment import Deployment
from app.schemas.career import (
    CareerOut, CareerCreateIn, CareerUpdateIn, CategoryCreateIn, CategoryUpdateIn, CareerCategoryOut
)
from app.api.deps import get_current_active_admin
from app.api.v1.auth import build_user_out
from app.api.v1.careers import build_career_out

router = APIRouter()

def slugify(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r'[^\w\s-]', '', text)
    return re.sub(r'[-\s]+', '-', text)

class UserRoleUpdate(BaseModel):
    role: str  # student, mentor, admin

class MentorVerifyUpdate(BaseModel):
    is_verified: bool

@router.get("/analytics")
def get_platform_analytics(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Platform-wide system metrics for administrators."""
    total_users = db.query(User).count()
    total_careers = db.query(Career).count()
    total_subjects = db.query(AcademicSubject).count()
    total_courses = db.query(Course).count()
    total_communities = db.query(Community).count()
    total_hackathons = db.query(Hackathon).count()
    total_deployments = db.query(Deployment).count()
    total_mentors = db.query(MentorshipProfile).count()

    return {
        "total_users": total_users,
        "total_careers": total_careers,
        "total_subjects": total_subjects,
        "total_courses": total_courses,
        "total_communities": total_communities,
        "total_hackathons": total_hackathons,
        "total_deployments": total_deployments,
        "total_mentors": total_mentors,
    }

@router.get("/users")
def list_admin_users(
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """List registered users with role and status for admin moderation."""
    query = db.query(User)
    if role:
        query = query.filter(User.role == role)
    if search:
        s_fmt = f"%{search.lower()}%"
        query = query.filter(User.email.ilike(s_fmt))

    users = query.limit(50).all()
    # Mask PII (phone number, address) to protect student privacy in administrative views
    return [build_user_out(u, mask_sensitive=True) for u in users]

@router.put("/users/{user_id}/role")
def update_user_role(
    user_id: str,
    data: UserRoleUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Change user role (student, organization, institute, creator, mentor, admin)."""
    if data.role not in {"student", "organization", "institute", "creator", "mentor", "admin"}:
        raise HTTPException(status_code=400, detail="Invalid role.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.role = data.role
    db.commit()
    return {"status": "success", "user_id": user_id, "new_role": user.role}

@router.put("/mentors/{mentor_id}/verify")
def verify_mentor(
    mentor_id: str,
    data: MentorVerifyUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Approve or revoke mentor verification status."""
    mentor = db.query(MentorshipProfile).filter(MentorshipProfile.id == mentor_id).first()
    if not mentor:
        raise HTTPException(status_code=404, detail="Mentor not found.")
    mentor.is_verified = data.is_verified
    db.commit()
    return {"status": "success", "mentor_id": mentor_id, "is_verified": mentor.is_verified}


@router.get("/organizations")
def list_admin_organizations(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    orgs = db.query(Organization).order_by(Organization.created_at.desc()).all()
    return [
        {
            "id": o.id,
            "user_id": o.user_id,
            "company_name": o.company_name,
            "industry": o.industry,
            "website": o.website,
            "company_size": o.company_size,
            "location": o.location,
            "is_verified": o.is_verified,
            "verification_status": o.verification_status,
            "created_at": o.created_at,
        }
        for o in orgs
    ]


@router.put("/organizations/{org_id}/verify")
def verify_organization(
    org_id: str,
    data: MentorVerifyUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")
    org.is_verified = data.is_verified
    org.verification_status = "verified" if data.is_verified else "rejected"
    from app.models.phase6 import AdminAuditLog
    db.add(AdminAuditLog(admin_user_id=admin.id, action="verify_organization", target_type="organization", target_id=org_id, details=f"status={org.verification_status}"))
    db.commit()
    return {"status": "success", "organization_id": org_id, "is_verified": org.is_verified, "verification_status": org.verification_status}


@router.get("/institutes")
def list_admin_institutes(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    insts = db.query(Institute).order_by(Institute.created_at.desc()).all()
    return [
        {
            "id": i.id,
            "user_id": i.user_id,
            "institute_name": i.institute_name,
            "institute_type": i.institute_type,
            "accreditation": i.accreditation,
            "city_state": i.city_state,
            "website": i.website,
            "is_verified": i.is_verified,
            "verification_status": i.verification_status,
            "created_at": i.created_at,
        }
        for i in insts
    ]


@router.put("/institutes/{inst_id}/verify")
def verify_institute(
    inst_id: str,
    data: MentorVerifyUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    inst = db.query(Institute).filter(Institute.id == inst_id).first()
    if not inst:
        raise HTTPException(status_code=404, detail="Institute not found.")
    inst.is_verified = data.is_verified
    inst.verification_status = "verified" if data.is_verified else "rejected"
    db.commit()
    return {"status": "success", "institute_id": inst_id, "is_verified": inst.is_verified, "verification_status": inst.verification_status}


# ===================================================================
# CONTENT CREATOR & LEARNING MODERATION (ADMIN)
# ===================================================================

class CourseModerationIn(BaseModel):
    moderation_status: str  # approved, rejected


class ReportResolveIn(BaseModel):
    status: str  # resolved, dismissed
    admin_notes: Optional[str] = None


@router.get("/creators")
def list_admin_creators(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    creators = db.query(CreatorProfile).order_by(CreatorProfile.created_at.desc()).all()
    return [
        {
            "id": c.id,
            "user_id": c.user_id,
            "display_name": c.display_name,
            "expertise": c.expertise or [],
            "is_verified": c.is_verified,
            "verification_status": c.verification_status,
            "quality_score": c.quality_score,
            "followers_count": c.followers_count,
            "created_at": c.created_at,
        }
        for c in creators
    ]


class AdminCreatorAccountIn(BaseModel):
    email: str
    full_name: str = "Content Creator"
    password: Optional[str] = None
    display_name: str
    bio: Optional[str] = None
    expertise: List[str] = []
    qualifications: Optional[str] = None


@router.post("/creators/accounts", status_code=status.HTTP_201_CREATED)
def create_or_assign_creator_account(
    data: AdminCreatorAccountIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    """
    Admin endpoint to create a standalone Content Creator (CC) account
    or assign the independent content_creator role to an existing user.
    """
    from app.core.security import hash_password
    from app.models.user import UserProfile, UserRole
    from app.models.phase6 import AdminAuditLog

    email_norm = data.email.strip().lower()
    user = db.query(User).filter(User.email == email_norm).first()

    if not user:
        if not data.password or len(data.password) < 8:
            raise HTTPException(
                status_code=400,
                detail="Password (min 8 chars) is required when creating a new Content Creator account.",
            )
        user = User(
            email=email_norm,
            hashed_password=hash_password(data.password),
            is_verified=True,
            is_new_user=False,
            is_onboarded=True,
            role="content_creator",
        )
        db.add(user)
        db.flush()
        db.add(
            UserProfile(
                user_id=user.id,
                full_name=data.full_name,
                avatar_url=f"https://api.dicebear.com/7.x/bottts/svg?seed={email_norm}",
                reputation_points=10,
                reputation_level="Newcomer",
            )
        )

    existing_role = db.query(UserRole).filter(
        UserRole.user_id == user.id, UserRole.role == "content_creator"
    ).first()
    if not existing_role:
        db.add(UserRole(user_id=user.id, role="content_creator"))

    cp = db.query(CreatorProfile).filter(CreatorProfile.user_id == user.id).first()
    if not cp:
        cp = CreatorProfile(
            user_id=user.id,
            display_name=data.display_name,
            bio=data.bio,
            expertise=data.expertise,
            qualifications=data.qualifications,
            is_verified=True,
            verification_status="verified",
        )
        db.add(cp)
        db.flush()
    else:
        cp.display_name = data.display_name or cp.display_name
        if data.bio is not None:
            cp.bio = data.bio
        if data.expertise:
            cp.expertise = data.expertise
        if data.qualifications is not None:
            cp.qualifications = data.qualifications
        cp.is_verified = True
        cp.verification_status = "verified"

    db.add(
        AdminAuditLog(
            admin_user_id=admin.id,
            action="create_or_assign_creator",
            target_type="creator",
            target_id=cp.id,
            details=f"email={email_norm}",
        )
    )
    db.commit()
    return {
        "creator_id": cp.id,
        "user_id": user.id,
        "email": user.email,
        "primary_role": user.role,
        "display_name": cp.display_name,
        "is_verified": cp.is_verified,
    }


@router.put("/creators/{creator_id}/verify")
def verify_creator_admin(
    creator_id: str,
    data: MentorVerifyUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    c = db.query(CreatorProfile).filter(CreatorProfile.id == creator_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Creator not found.")
    c.is_verified = data.is_verified
    c.verification_status = "verified" if data.is_verified else "rejected"

    from app.models.user import UserRole
    from app.models.phase6 import AdminAuditLog
    existing_role = db.query(UserRole).filter(
        UserRole.user_id == c.user_id, UserRole.role == "content_creator"
    ).first()
    if data.is_verified and not existing_role:
        db.add(UserRole(user_id=c.user_id, role="content_creator"))
    elif not data.is_verified and existing_role:
        db.delete(existing_role)

    db.add(
        AdminAuditLog(
            admin_user_id=admin.id,
            action="verify_creator",
            target_type="creator",
            target_id=c.id,
            details=f"status={c.verification_status}",
        )
    )
    db.add(
        Notification(
            user_id=c.user_id,
            title="Creator Verification Update",
            message=f"Your Content Creator application was {c.verification_status}.",
            link_view="cc-overview" if data.is_verified else "creators-discover",
        )
    )
    db.commit()
    return {"id": c.id, "is_verified": c.is_verified, "verification_status": c.verification_status}


@router.get("/learning-courses")
def list_admin_learning_courses(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    courses = db.query(LearningCourse).order_by(LearningCourse.created_at.desc()).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "category": c.category,
            "difficulty": c.difficulty,
            "moderation_status": c.moderation_status,
            "is_published": c.is_published,
            "avg_rating": c.avg_rating,
            "enrollment_count": c.enrollment_count,
            "creator_name": c.creator.display_name if c.creator else "Unknown",
        }
        for c in courses
    ]


@router.put("/learning-courses/{course_id}/moderate")
def moderate_learning_course(
    course_id: str,
    data: CourseModerationIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    if data.moderation_status not in {"approved", "rejected"}:
        raise HTTPException(status_code=400, detail="moderation_status must be approved or rejected.")
    c = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Course not found.")
    c.moderation_status = data.moderation_status
    c.is_published = data.moderation_status == "approved"
    if c.creator:
        db.add(
            Notification(
                user_id=c.creator.user_id,
                title="Course Moderation Update",
                message=f"Your course '{c.title}' has been {data.moderation_status}.",
                link_view="creator-hub",
            )
        )
    db.commit()
    return {"id": c.id, "moderation_status": c.moderation_status, "is_published": c.is_published}


@router.get("/reports")
def list_admin_reports(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    reports = db.query(ContentReport).order_by(ContentReport.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "target_type": r.target_type,
            "target_id": r.target_id,
            "reason": r.reason,
            "status": r.status,
            "admin_notes": r.admin_notes,
            "created_at": r.created_at,
        }
        for r in reports
    ]


@router.put("/reports/{report_id}/resolve")
def resolve_admin_report(
    report_id: str,
    data: ReportResolveIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    if data.status not in {"resolved", "dismissed"}:
        raise HTTPException(status_code=400, detail="status must be resolved or dismissed.")
    r = db.query(ContentReport).filter(ContentReport.id == report_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Report not found.")
    r.status = data.status
    r.admin_notes = data.admin_notes
    if data.status == "resolved" and r.target_type == "course":
        c = db.query(LearningCourse).filter(LearningCourse.id == r.target_id).first()
        if c:
            c.is_published = False
            c.moderation_status = "rejected"
    db.commit()
    return {"id": r.id, "status": r.status}


@router.get("/org-reports")
def list_organization_reports(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    from app.models.phase4 import OrganizationReport, MicroAssignment
    reports = db.query(OrganizationReport).order_by(OrganizationReport.created_at.desc()).all()
    org_ids = list({r.organization_id for r in reports})
    orgs = {o.id: o.company_name for o in db.query(Organization).filter(Organization.id.in_(org_ids)).all()} if org_ids else {}
    return [
        {
            "id": r.id,
            "organization_id": r.organization_id,
            "company_name": orgs.get(r.organization_id, "Organization"),
            "assignment_id": r.assignment_id,
            "reason_category": r.reason_category,
            "details": r.details,
            "status": r.status,
            "admin_notes": r.admin_notes,
            "created_at": r.created_at,
        }
        for r in reports
    ]


@router.put("/org-reports/{report_id}/moderate")
def moderate_organization_report(
    report_id: str,
    action: str = Query(..., pattern="^(suspend_assignment|suspend_organization|dismiss)$"),
    admin_notes: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    from datetime import datetime, timezone
    from app.models.phase4 import OrganizationReport, MicroAssignment
    rep = db.query(OrganizationReport).filter(OrganizationReport.id == report_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Organization report not found")

    if action == "suspend_assignment" and rep.assignment_id:
        assign = db.query(MicroAssignment).filter(MicroAssignment.id == rep.assignment_id).first()
        if assign:
            assign.status = "suspended"
        rep.status = "resolved"
    elif action == "suspend_organization":
        org = db.query(Organization).filter(Organization.id == rep.organization_id).first()
        if org:
            org.is_verified = False
            org.verification_status = "suspended"
        for a in db.query(MicroAssignment).filter(MicroAssignment.organization_id == rep.organization_id).all():
            a.status = "suspended"
        rep.status = "resolved"
    else:
        rep.status = "dismissed"

    rep.admin_notes = admin_notes
    rep.resolved_at = datetime.now(timezone.utc)
    from app.models.phase6 import AdminAuditLog
    db.add(AdminAuditLog(admin_user_id=admin.id, action=f"moderate_org_report:{action}", target_type="organization_report", target_id=rep.id, details=admin_notes))
    db.commit()
    return {"id": rep.id, "status": rep.status, "action": action}

# ===================================================================
# CAREER MANAGEMENT (ADMIN)
# ===================================================================

@router.get("/careers", response_model=List[CareerOut])
def admin_list_careers(
    search: Optional[str] = Query(None),
    category_id: Optional[str] = Query(None),
    sector: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """List all careers for administrative management."""
    query = db.query(Career)
    if category_id:
        query = query.filter(Career.category_id == category_id)
    if sector:
        query = query.filter(Career.sector == sector)
    if search:
        s_fmt = f"%{search.lower()}%"
        query = query.filter(
            (Career.title.ilike(s_fmt)) |
            (Career.description.ilike(s_fmt))
        )
    careers = query.order_by(Career.title.asc()).all()
    return [build_career_out(c) for c in careers]

@router.post("/careers", response_model=CareerOut, status_code=status.HTTP_201_CREATED)
def admin_create_career(
    data: CareerCreateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Create a new career profile in the database."""
    existing = db.query(Career).filter(Career.title == data.title).first()
    if existing:
        raise HTTPException(status_code=400, detail="A career with this title already exists.")

    career = Career(
        title=data.title,
        slug=slugify(data.title),
        category_id=data.category_id,
        description=data.description,
        sector=data.sector,
        work_type=data.work_type,
        minimum_education=data.minimum_education,
        demand_level=data.demand_level,
        is_government=data.is_government,
        official_website=data.official_website,
        starting_salary=data.starting_salary,
        experienced_salary=data.experienced_salary,
        average_salary=data.average_salary,
        responsibilities=data.responsibilities or [],
        required_skills=data.required_skills or [],
        educational_qualifications=data.educational_qualifications or [],
        eligibility_criteria=data.eligibility_criteria or {},
        advantages=data.advantages or [],
        challenges=data.challenges or [],
        roadmap=data.roadmap or [],
        future_opportunities=data.future_opportunities or [],
        related_professions=data.related_professions or []
    )
    db.add(career)
    db.flush()

    # Add exams
    for ex in data.exams:
        db.add(CareerExam(
            career_id=career.id,
            exam_name=ex.get("exam_name", "Entrance Exam"),
            conducting_body=ex.get("conducting_body"),
            exam_level=ex.get("exam_level", "National"),
            official_url=ex.get("official_url")
        ))

    # Add courses
    for crs in data.courses:
        db.add(CareerCourse(
            career_id=career.id,
            course_title=crs.get("course_title", "Certified Course"),
            provider=crs.get("provider", "NPTEL"),
            url=crs.get("url")
        ))

    # Add skills
    for sk in data.required_skills:
        db.add(CareerSkill(
            career_id=career.id,
            skill_name=sk,
            skill_type="Technical" if data.work_type == "Technical" else "Core"
        ))

    db.commit()
    fast_cache.clear()
    return build_career_out(career)

@router.put("/careers/{career_id}", response_model=CareerOut)
def admin_update_career(
    career_id: str,
    data: CareerUpdateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Update an existing career profile."""
    career = db.query(Career).filter(Career.id == career_id).first()
    if not career:
        raise HTTPException(status_code=404, detail="Career not found.")

    if data.title is not None:
        career.title = data.title
        career.slug = slugify(data.title)
    if data.category_id is not None:
        career.category_id = data.category_id
    if data.description is not None:
        career.description = data.description
    if data.sector is not None:
        career.sector = data.sector
    if data.work_type is not None:
        career.work_type = data.work_type
    if data.minimum_education is not None:
        career.minimum_education = data.minimum_education
    if data.demand_level is not None:
        career.demand_level = data.demand_level
    if data.is_government is not None:
        career.is_government = data.is_government
    if data.official_website is not None:
        career.official_website = data.official_website
    if data.starting_salary is not None:
        career.starting_salary = data.starting_salary
    if data.experienced_salary is not None:
        career.experienced_salary = data.experienced_salary
    if data.average_salary is not None:
        career.average_salary = data.average_salary
    if data.responsibilities is not None:
        career.responsibilities = data.responsibilities
    if data.required_skills is not None:
        career.required_skills = data.required_skills
        # Sync career_skills
        db.query(CareerSkill).filter(CareerSkill.career_id == career.id).delete()
        for sk in data.required_skills:
            db.add(CareerSkill(career_id=career.id, skill_name=sk))
    if data.educational_qualifications is not None:
        career.educational_qualifications = data.educational_qualifications
    if data.eligibility_criteria is not None:
        career.eligibility_criteria = data.eligibility_criteria
    if data.advantages is not None:
        career.advantages = data.advantages
    if data.challenges is not None:
        career.challenges = data.challenges
    if data.roadmap is not None:
        career.roadmap = data.roadmap
    if data.future_opportunities is not None:
        career.future_opportunities = data.future_opportunities
    if data.related_professions is not None:
        career.related_professions = data.related_professions

    if data.exams is not None:
        db.query(CareerExam).filter(CareerExam.career_id == career.id).delete()
        for ex in data.exams:
            db.add(CareerExam(
                career_id=career.id,
                exam_name=ex.get("exam_name", "Entrance Exam"),
                conducting_body=ex.get("conducting_body"),
                exam_level=ex.get("exam_level", "National"),
                official_url=ex.get("official_url")
            ))

    db.commit()
    fast_cache.clear()
    return build_career_out(career)

@router.delete("/careers/{career_id}")
def admin_delete_career(
    career_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Delete a career profile from the database."""
    career = db.query(Career).filter(Career.id == career_id).first()
    if not career:
        raise HTTPException(status_code=404, detail="Career not found.")

    title = career.title
    db.delete(career)
    db.commit()
    fast_cache.clear()
    return {"status": "success", "message": f"Career '{title}' successfully deleted."}

# ===================================================================
# CATEGORY MANAGEMENT (ADMIN)
# ===================================================================

@router.post("/categories", response_model=CareerCategoryOut, status_code=status.HTTP_201_CREATED)
def admin_create_category(
    data: CategoryCreateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Create a new career category."""
    existing = db.query(CareerCategory).filter(CareerCategory.name == data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Category already exists.")

    cat = CareerCategory(
        name=data.name,
        description=data.description,
        icon=data.icon or "Briefcase"
    )
    db.add(cat)
    db.commit()
    fast_cache.clear()
    return CareerCategoryOut(
        id=cat.id,
        name=cat.name,
        description=cat.description,
        icon=cat.icon,
        career_count=0
    )

@router.put("/categories/{category_id}", response_model=CareerCategoryOut)
def admin_update_category(
    category_id: str,
    data: CategoryUpdateIn,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Update a career category."""
    cat = db.query(CareerCategory).filter(CareerCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found.")

    if data.name is not None:
        cat.name = data.name
    if data.description is not None:
        cat.description = data.description
    if data.icon is not None:
        cat.icon = data.icon

    db.commit()
    fast_cache.clear()
    return CareerCategoryOut(
        id=cat.id,
        name=cat.name,
        description=cat.description,
        icon=cat.icon,
        career_count=len(cat.careers)
    )

@router.delete("/categories/{category_id}")
def admin_delete_category(
    category_id: str,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin)
):
    """Delete a category (only if empty or reassigns)."""
    cat = db.query(CareerCategory).filter(CareerCategory.id == category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found.")

    if cat.careers and len(cat.careers) > 0:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete category '{cat.name}' because it contains {len(cat.careers)} careers. Reassign or delete the careers first."
        )

    name = cat.name
    db.delete(cat)
    db.commit()
    return {"status": "success", "message": f"Category '{name}' deleted."}
