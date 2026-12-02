from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.cache import fast_cache
from app.models.user import User
from app.models.course import Course, CourseProvider, UserSavedCourse
from app.models.career import CareerRecommendation
from app.schemas.course import CourseOut, CourseProviderOut, SaveCourseRequest
from app.api.deps import get_current_user, get_current_user_optional

router = APIRouter()

def build_course_out(course: Course, saved_ids: set) -> CourseOut:
    return CourseOut(
        id=course.id,
        title=course.title,
        description=course.description,
        official_url=course.official_url,
        difficulty=course.difficulty,
        duration=course.duration,
        is_free=course.is_free,
        price_info=course.price_info,
        certificate_available=course.certificate_available,
        course_type=course.course_type,
        skills=course.skills or [],
        related_careers=course.related_careers or [],
        rating=course.rating,
        enrollment_count=course.enrollment_count,
        provider=CourseProviderOut(
            id=course.provider.id,
            name=course.provider.name,
            slug=course.provider.slug,
            logo_url=course.provider.logo_url,
            website_url=course.provider.website_url,
            description=course.provider.description
        ),
        is_saved=(course.id in saved_ids)
    )

@router.get("/providers", response_model=List[CourseProviderOut])
def get_course_providers(db: Session = Depends(get_db)):
    """List all recognized educational course providers (cached)."""
    cached = fast_cache.get("courses:providers")
    if cached is not None:
        return cached
    providers = db.query(CourseProvider).all()
    fast_cache.set("courses:providers", providers, ttl_seconds=300)
    return providers

@router.get("/list", response_model=List[CourseOut])
def list_courses(
    search: Optional[str] = Query(None),
    provider_id: Optional[str] = Query(None),
    difficulty: Optional[str] = Query(None),
    is_free: Optional[bool] = Query(None),
    certificate_available: Optional[bool] = Query(None),
    course_type: Optional[str] = Query(None),
    career: Optional[str] = Query(None),
    skill: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Search external certified courses with multi-faceted filtering.
    """
    query = db.query(Course)
    if provider_id:
        query = query.filter(Course.provider_id == provider_id)
    if difficulty:
        query = query.filter(Course.difficulty == difficulty)
    if is_free is not None:
        query = query.filter(Course.is_free == is_free)
    if certificate_available is not None:
        query = query.filter(Course.certificate_available == certificate_available)
    if course_type:
        query = query.filter(Course.course_type == course_type)
    if search:
        search_fmt = f"%{search.lower()}%"
        query = query.filter(
            (Course.title.ilike(search_fmt)) |
            (Course.description.ilike(search_fmt))
        )

    courses = query.all()

    # Filter in-memory for JSON array fields if specified
    if career:
        courses = [c for c in courses if any(career.lower() in rc.lower() for rc in (c.related_careers or []))]
    if skill:
        courses = [c for c in courses if any(skill.lower() in s.lower() for s in (c.skills or []))]

    saved_ids = set()
    if current_user:
        saved_records = db.query(UserSavedCourse.course_id).filter(
            UserSavedCourse.user_id == current_user.id
        ).all()
        saved_ids = {r[0] for r in saved_records}

    return [build_course_out(c, saved_ids) for c in courses]

@router.post("/save")
def toggle_save_course(
    data: SaveCourseRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Toggle bookmarking a certified course."""
    existing = db.query(UserSavedCourse).filter(
        UserSavedCourse.user_id == current_user.id,
        UserSavedCourse.course_id == data.course_id
    ).first()

    if existing:
        db.delete(existing)
        db.commit()
        return {"saved": False, "message": "Course removed from saved courses"}
    else:
        new_save = UserSavedCourse(user_id=current_user.id, course_id=data.course_id)
        db.add(new_save)
        db.commit()
        return {"saved": True, "message": "Course saved successfully"}

@router.get("/saved", response_model=List[CourseOut])
def get_saved_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve all courses saved by the authenticated student."""
    saved_records = db.query(UserSavedCourse).filter(
        UserSavedCourse.user_id == current_user.id
    ).all()
    saved_ids = {r.course_id for r in saved_records}
    courses = [r.course for r in saved_records]
    return [build_course_out(c, saved_ids) for c in courses]

@router.get("/recommendations", response_model=List[CourseOut])
def get_recommended_courses(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Recommends courses based on student's top recommended careers or interests.
    """
    top_rec = db.query(CareerRecommendation).filter(
        CareerRecommendation.user_id == current_user.id
    ).order_by(CareerRecommendation.match_percentage.desc()).first()

    target_career_title = top_rec.career.title if top_rec else "Cloud Engineer"
    
    courses = db.query(Course).all()
    # Find matching courses
    matched = [c for c in courses if any(target_career_title.lower() in rc.lower() for rc in (c.related_careers or []))]
    if not matched:
        matched = courses[:6]

    saved_records = db.query(UserSavedCourse.course_id).filter(
        UserSavedCourse.user_id == current_user.id
    ).all()
    saved_ids = {r[0] for r in saved_records}

    return [build_course_out(c, saved_ids) for c in matched[:8]]
