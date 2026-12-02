import re
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.learning import (
    CreatorProfile, CreatorFollower, CreatorVideo, LearningCourse,
    CourseChapter, CourseLesson, CourseReview, LearningMaterial, Notification
)
from app.api.deps import get_current_user, get_current_user_optional

router = APIRouter()


class CreatorApplyIn(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=150)
    bio: Optional[str] = None
    expertise: List[str] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    qualifications: Optional[str] = Field(None, max_length=300)
    social_links: Dict[str, str] = Field(default_factory=dict)


class CreatorCourseCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10)
    thumbnail_url: Optional[str] = None
    category: str = "Engineering & Technology"
    difficulty: str = Field("Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    skills: List[str] = Field(default_factory=list)
    related_careers: List[str] = Field(default_factory=list)
    estimated_hours: float = Field(4.0, gt=0.0)
    learning_objectives: List[str] = Field(default_factory=list)
    prerequisites: List[str] = Field(default_factory=list)
    require_sequential_unlock: bool = False


class ChapterCreateIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = None
    require_quiz_pass: bool = False


class LessonCreateIn(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    youtube_url: Optional[str] = None
    external_video_url: Optional[str] = None
    content_markdown: Optional[str] = None
    code_example: Optional[str] = None
    code_language: Optional[str] = "python"
    practice_exercise: Optional[str] = None
    estimated_minutes: int = Field(15, ge=1, le=240)


class MaterialAttachIn(BaseModel):
    lesson_id: Optional[str] = None
    title: str = Field(..., min_length=2, max_length=200)
    material_type: str = Field("pdf", pattern="^(pdf|diagram|image|resource|notes)$")
    file_url: str
    file_size_bytes: int = 0


class VideoCreateIn(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=5)
    thumbnail_url: Optional[str] = None
    youtube_url: str = Field(..., min_length=8)
    category: str = "Engineering & Technology"
    related_skills: List[str] = Field(default_factory=list)
    difficulty: str = Field("Beginner", pattern="^(Beginner|Intermediate|Advanced)$")
    materials: List[Dict[str, Any]] = Field(default_factory=list)


def _slugify(text: str) -> str:
    s = re.sub(r"[^\w\s-]", "", text.lower().strip())
    return re.sub(r"[-\s]+", "-", s)


def _notify_followers(db: Session, creator: CreatorProfile, title: str, message: str, link_view: str = "learning"):
    followers = db.query(CreatorFollower).filter(CreatorFollower.creator_id == creator.id).all()
    for f in followers:
        db.add(
            Notification(
                user_id=f.follower_user_id,
                title=title,
                message=message,
                link_view=link_view,
            )
        )


def _require_creator_profile(db: Session, user: User) -> CreatorProfile:
    cp = db.query(CreatorProfile).filter(CreatorProfile.user_id == user.id).first()
    if not cp:
        raise HTTPException(status_code=403, detail="Create a Content Creator profile first to access the Creator Studio.")
    return cp


@router.get("/list")
def list_creators(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    Discover creators ranked by transparent quality score + newcomer discovery fairness
    (not likes or followers alone).
    """
    creators = db.query(CreatorProfile).options(
        selectinload(CreatorProfile.courses),
        selectinload(CreatorProfile.videos),
    ).all()

    if search:
        s = search.lower().strip()
        creators = [
            c for c in creators
            if s in c.display_name.lower()
            or (c.bio and s in c.bio.lower())
            or any(s in ex.lower() for ex in (c.expertise or []))
        ]

    following_ids = set()
    if current_user:
        rows = db.query(CreatorFollower.creator_id).filter(
            CreatorFollower.follower_user_id == current_user.id
        ).all()
        following_ids = {r[0] for r in rows}

    # Transparent ranking: quality_score + verified status + published course count (fair baseline for new creators)
    creators.sort(
        key=lambda c: (
            round(c.quality_score, 1),
            1 if c.is_verified else 0,
            sum(1 for cr in c.courses if cr.is_published),
        ),
        reverse=True,
    )

    return [
        {
            "id": c.id,
            "display_name": c.display_name,
            "avatar_url": c.avatar_url,
            "bio": c.bio,
            "expertise": c.expertise or [],
            "skills": c.skills or [],
            "qualifications": c.qualifications,
            "is_verified": c.is_verified,
            "verification_status": c.verification_status,
            "quality_score": c.quality_score,
            "followers_count": c.followers_count,
            "published_courses_count": sum(1 for cr in c.courses if cr.is_published),
            "videos_count": len(c.videos),
            "is_following": c.id in following_ids,
        }
        for c in creators
    ]


@router.get("/{creator_id}")
def get_creator_detail(
    creator_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    c = db.query(CreatorProfile).options(
        selectinload(CreatorProfile.courses),
        selectinload(CreatorProfile.videos),
    ).filter(CreatorProfile.id == creator_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Creator not found.")

    is_following = False
    if current_user:
        is_following = db.query(CreatorFollower).filter(
            CreatorFollower.creator_id == creator_id,
            CreatorFollower.follower_user_id == current_user.id,
        ).first() is not None

    published_course_ids = [cr.id for cr in c.courses if cr.is_published]
    materials = (
        db.query(LearningMaterial)
        .filter(LearningMaterial.course_id.in_(published_course_ids))
        .order_by(LearningMaterial.created_at.desc())
        .all()
        if published_course_ids
        else []
    )
    reviews = (
        db.query(CourseReview)
        .filter(CourseReview.course_id.in_(published_course_ids))
        .order_by(CourseReview.created_at.desc())
        .limit(20)
        .all()
        if published_course_ids
        else []
    )

    return {
        "id": c.id,
        "display_name": c.display_name,
        "avatar_url": c.avatar_url,
        "bio": c.bio,
        "expertise": c.expertise or [],
        "skills": c.skills or [],
        "qualifications": c.qualifications,
        "social_links": c.social_links or {},
        "is_verified": c.is_verified,
        "verification_status": c.verification_status,
        "quality_score": c.quality_score,
        "followers_count": c.followers_count,
        "is_following": is_following,
        "courses": [
            {
                "id": cr.id,
                "title": cr.title,
                "description": cr.description,
                "category": cr.category,
                "difficulty": cr.difficulty,
                "avg_rating": cr.avg_rating,
                "enrollment_count": cr.enrollment_count,
            }
            for cr in c.courses if cr.is_published
        ],
        "videos": [
            {
                "id": v.id,
                "title": v.title,
                "description": v.description,
                "youtube_url": v.youtube_url,
                "thumbnail_url": v.thumbnail_url,
                "difficulty": v.difficulty,
                "category": v.category,
                "materials": v.materials or [],
            }
            for v in c.videos if v.moderation_status == "approved"
        ],
        "materials": [
            {
                "id": m.id,
                "course_id": m.course_id,
                "title": m.title,
                "material_type": m.material_type,
                "file_url": m.file_url,
            }
            for m in materials
        ],
        "reviews": [
            {
                "id": r.id,
                "course_id": r.course_id,
                "rating": r.rating,
                "comment": r.comment,
                "created_at": r.created_at,
            }
            for r in reviews
        ],
    }


@router.post("/apply", status_code=201)
def apply_as_creator(
    data: CreatorApplyIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = db.query(CreatorProfile).filter(CreatorProfile.user_id == current_user.id).first()
    if existing:
        existing.display_name = data.display_name
        existing.bio = data.bio
        existing.expertise = data.expertise
        existing.skills = data.skills
        existing.qualifications = data.qualifications
        existing.social_links = data.social_links
        db.commit()
        db.refresh(existing)
        return {"id": existing.id, "verification_status": existing.verification_status, "display_name": existing.display_name}

    cp = CreatorProfile(
        user_id=current_user.id,
        display_name=data.display_name,
        avatar_url=current_user.profile.avatar_url if current_user.profile else None,
        bio=data.bio,
        expertise=data.expertise,
        skills=data.skills,
        qualifications=data.qualifications,
        social_links=data.social_links,
        is_verified=False,
        verification_status="pending",
    )
    db.add(cp)
    db.commit()
    db.refresh(cp)
    return {"id": cp.id, "verification_status": cp.verification_status, "display_name": cp.display_name}


@router.get("/me/studio")
def get_my_creator_studio(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    courses = db.query(LearningCourse).options(
        selectinload(LearningCourse.chapters).selectinload(CourseChapter.lessons),
        selectinload(LearningCourse.quizzes),
    ).filter(LearningCourse.creator_id == cp.id).order_by(LearningCourse.created_at.desc()).all()
    videos = db.query(CreatorVideo).filter(CreatorVideo.creator_id == cp.id).order_by(CreatorVideo.created_at.desc()).all()

    return {
        "creator": {
            "id": cp.id,
            "display_name": cp.display_name,
            "is_verified": cp.is_verified,
            "verification_status": cp.verification_status,
            "quality_score": cp.quality_score,
            "followers_count": cp.followers_count,
        },
        "courses": [
            {
                "id": c.id,
                "title": c.title,
                "difficulty": c.difficulty,
                "category": c.category,
                "moderation_status": c.moderation_status,
                "is_published": c.is_published,
                "avg_rating": c.avg_rating,
                "enrollment_count": c.enrollment_count,
                "chapters": [
                    {
                        "id": ch.id,
                        "title": ch.title,
                        "lessons_count": len(ch.lessons),
                    }
                    for ch in c.chapters
                ],
                "quizzes": [
                    {"id": q.id, "title": q.title, "quiz_category": q.quiz_category}
                    for q in c.quizzes
                ],
            }
            for c in courses
        ],
        "videos": [
            {
                "id": v.id,
                "title": v.title,
                "youtube_url": v.youtube_url,
                "category": v.category,
                "difficulty": v.difficulty,
                "moderation_status": v.moderation_status,
            }
            for v in videos
        ],
    }


@router.post("/me/courses", status_code=201)
def creator_create_course(
    data: CreatorCourseCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    course = LearningCourse(
        creator_id=cp.id,
        title=data.title,
        slug=_slugify(data.title),
        thumbnail_url=data.thumbnail_url,
        description=data.description,
        category=data.category,
        difficulty=data.difficulty,
        skills=data.skills,
        related_careers=data.related_careers,
        estimated_hours=data.estimated_hours,
        learning_objectives=data.learning_objectives,
        prerequisites=data.prerequisites,
        require_sequential_unlock=data.require_sequential_unlock,
        moderation_status="draft",
        is_published=False,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return {"id": course.id, "title": course.title, "moderation_status": course.moderation_status}


@router.post("/me/courses/{course_id}/submit")
def creator_submit_course_for_moderation(
    course_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    course = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    if course.creator_id != cp.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="You cannot modify another creator's course.")

    if not cp.is_verified and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only approved Content Creators can publish courses.",
        )

    course.moderation_status = "approved"
    course.is_published = True
    _notify_followers(
        db, cp,
        title=f"New Course from {cp.display_name}",
        message=f"{cp.display_name} published '{course.title}'.",
        link_view="courses",
    )
    db.commit()
    return {"id": course.id, "moderation_status": course.moderation_status, "is_published": course.is_published}


@router.post("/me/courses/{course_id}/chapters", status_code=201)
def creator_add_chapter(
    course_id: str,
    data: ChapterCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    course = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    if course.creator_id != cp.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="You cannot modify another creator's course.")

    ch = CourseChapter(
        course_id=course.id,
        title=data.title,
        description=data.description,
        order_index=len(course.chapters),
        require_quiz_pass=data.require_quiz_pass,
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return {"id": ch.id, "title": ch.title}


@router.post("/me/chapters/{chapter_id}/lessons", status_code=201)
def creator_add_lesson(
    chapter_id: str,
    data: LessonCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    ch = db.query(CourseChapter).options(selectinload(CourseChapter.course)).filter(CourseChapter.id == chapter_id).first()
    if not ch:
        raise HTTPException(status_code=404, detail="Chapter not found.")
    if ch.course.creator_id != cp.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="You cannot modify another creator's chapter.")

    lesson = CourseLesson(
        chapter_id=ch.id,
        title=data.title,
        order_index=len(ch.lessons),
        youtube_url=data.youtube_url,
        external_video_url=data.external_video_url,
        content_markdown=data.content_markdown,
        code_example=data.code_example,
        code_language=data.code_language,
        practice_exercise=data.practice_exercise,
        estimated_minutes=data.estimated_minutes,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)
    return {"id": lesson.id, "title": lesson.title}


@router.post("/me/courses/{course_id}/materials", status_code=201)
def creator_attach_material(
    course_id: str,
    data: MaterialAttachIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    course = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found.")
    if course.creator_id != cp.id and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="You cannot modify another creator's course.")

    mat = LearningMaterial(
        course_id=course.id,
        lesson_id=data.lesson_id,
        title=data.title,
        material_type=data.material_type,
        file_url=data.file_url,
        file_size_bytes=data.file_size_bytes,
    )
    db.add(mat)
    db.commit()
    db.refresh(mat)
    return {"id": mat.id, "title": mat.title, "file_url": mat.file_url}


@router.post("/me/videos", status_code=201)
def creator_publish_video(
    data: VideoCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = _require_creator_profile(db, current_user)
    if not cp.is_verified and current_user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only approved Content Creators can publish videos.",
        )
    status_val = "approved"
    video = CreatorVideo(
        creator_id=cp.id,
        title=data.title,
        description=data.description,
        thumbnail_url=data.thumbnail_url,
        youtube_url=data.youtube_url,
        category=data.category,
        related_skills=data.related_skills,
        difficulty=data.difficulty,
        materials=data.materials,
        moderation_status=status_val,
    )
    db.add(video)
    if status_val == "approved":
        _notify_followers(
            db, cp,
            title=f"New Video by {cp.display_name}",
            message=f"{cp.display_name} uploaded '{video.title}'.",
            link_view="courses",
        )
    db.commit()
    db.refresh(video)
    return {"id": video.id, "title": video.title, "moderation_status": video.moderation_status}


@router.post("/{creator_id}/follow")
def toggle_follow_creator(
    creator_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    cp = db.query(CreatorProfile).filter(CreatorProfile.id == creator_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="Creator not found.")
    if cp.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot follow your own creator profile.")

    existing = db.query(CreatorFollower).filter(
        CreatorFollower.creator_id == creator_id,
        CreatorFollower.follower_user_id == current_user.id,
    ).first()
    if existing:
        db.delete(existing)
        cp.followers_count = max(0, cp.followers_count - 1)
        db.commit()
        return {"following": False, "followers_count": cp.followers_count}

    db.add(CreatorFollower(creator_id=creator_id, follower_user_id=current_user.id))
    cp.followers_count += 1
    db.commit()
    return {"following": True, "followers_count": cp.followers_count}


@router.get("/me/notifications")
def get_my_notifications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.query(Notification).filter(
        Notification.user_id == current_user.id
    ).order_by(Notification.created_at.desc()).limit(25).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "message": n.message,
            "link_view": n.link_view,
            "is_read": n.is_read,
            "created_at": n.created_at,
        }
        for n in rows
    ]


@router.put("/me/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    n = db.query(Notification).filter(
        Notification.id == notif_id,
        Notification.user_id == current_user.id,
    ).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"id": n.id, "is_read": True}
