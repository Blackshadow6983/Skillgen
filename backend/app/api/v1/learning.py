import os
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session, selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.career import CareerRecommendation
from app.models.course import UserSavedCourse
from app.models.learning import (
    CreatorProfile, CreatorFollower, CreatorVideo, LearningCourse,
    CourseChapter, CourseLesson, LearningMaterial, CourseEnrollment,
    LessonProgress, Quiz, QuizAttempt, CourseReview, ContentReport, Notification
)
from app.api.deps import get_current_user, get_current_user_optional
from app.services.storage_service import upload_learning_file, LOCAL_UPLOAD_DIR

router = APIRouter()


class ReviewCreateIn(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    clarity_rating: int = Field(5, ge=1, le=5)
    usefulness_rating: int = Field(5, ge=1, le=5)
    accuracy_rating: int = Field(5, ge=1, le=5)
    comment: Optional[str] = Field(None, max_length=1000)


class ReportCreateIn(BaseModel):
    target_type: str = Field(..., pattern="^(course|video|review|creator)$")
    target_id: str
    reason: str = Field(..., min_length=5, max_length=1000)


def _recalculate_course_and_creator_rating(db: Session, course: LearningCourse) -> None:
    reviews = db.query(CourseReview).filter(
        CourseReview.course_id == course.id,
        CourseReview.is_flagged == False,
    ).all()
    if not reviews:
        return
    course.review_count = len(reviews)
    course.avg_rating = round(sum(r.rating for r in reviews) / len(reviews), 2)

    # Creator quality score considers clarity, usefulness, accuracy, overall rating & engagement
    creator = db.query(CreatorProfile).filter(CreatorProfile.id == course.creator_id).first()
    if creator:
        creator_courses = db.query(LearningCourse).filter(LearningCourse.creator_id == creator.id).all()
        course_ids = [c.id for c in creator_courses]
        all_reviews = db.query(CourseReview).filter(
            CourseReview.course_id.in_(course_ids),
            CourseReview.is_flagged == False,
        ).all() if course_ids else []
        if all_reviews:
            quality_avg = sum(
                (r.rating + r.clarity_rating + r.usefulness_rating + r.accuracy_rating) / 4.0
                for r in all_reviews
            ) / len(all_reviews)
            creator.quality_score = round(quality_avg, 2)


@router.get("/courses")
def discover_learning_courses(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    difficulty: Optional[str] = Query(None),
    career: Optional[str] = Query(None),
    skill: Optional[str] = Query(None),
    sort: str = Query("recommended"),  # recommended, trending, recent, rating
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Discover published & approved interactive courses with career/skill/interest matching."""
    query = db.query(LearningCourse).options(
        selectinload(LearningCourse.creator),
        selectinload(LearningCourse.chapters).selectinload(CourseChapter.lessons),
    ).filter(
        LearningCourse.is_published == True,
        LearningCourse.moderation_status == "approved",
    )

    if category and category.lower() != "all":
        query = query.filter(LearningCourse.category == category)
    if difficulty and difficulty.lower() != "all":
        query = query.filter(LearningCourse.difficulty == difficulty)

    courses = query.all()

    if search:
        s = search.lower().strip()
        courses = [
            c for c in courses
            if s in c.title.lower()
            or s in c.description.lower()
            or any(s in sk.lower() for sk in (c.skills or []))
            or any(s in rc.lower() for rc in (c.related_careers or []))
        ]

    if career:
        cr = career.lower().strip()
        courses = [
            c for c in courses
            if any(cr in rc.lower() for rc in (c.related_careers or []))
        ]

    if skill:
        sk_l = skill.lower().strip()
        courses = [
            c for c in courses
            if any(sk_l in sk.lower() for sk in (c.skills or []))
        ]

    # Personalize recommended sort using student's top career recommendations if logged in
    user_target_careers = set()
    enrolled_ids = set()
    if current_user:
        recs = db.query(CareerRecommendation).filter(
            CareerRecommendation.user_id == current_user.id
        ).order_by(CareerRecommendation.match_percentage.desc()).limit(3).all()
        user_target_careers = {r.career.title.lower() for r in recs if r.career}
        enrs = db.query(CourseEnrollment.course_id).filter(CourseEnrollment.user_id == current_user.id).all()
        enrolled_ids = {e[0] for e in enrs}

    if sort == "trending":
        courses.sort(key=lambda c: (c.enrollment_count, c.avg_rating), reverse=True)
    elif sort == "recent":
        courses.sort(key=lambda c: c.created_at, reverse=True)
    elif sort == "rating":
        courses.sort(key=lambda c: (c.avg_rating, c.review_count), reverse=True)
    else:
        def _score(c: LearningCourse):
            career_hit = 1 if any(rc.lower() in user_target_careers for rc in (c.related_careers or [])) else 0
            return (career_hit, c.avg_rating, c.enrollment_count)
        courses.sort(key=_score, reverse=True)

    return [
        {
            "id": c.id,
            "title": c.title,
            "slug": c.slug,
            "thumbnail_url": c.thumbnail_url,
            "description": c.description,
            "category": c.category,
            "difficulty": c.difficulty,
            "skills": c.skills or [],
            "related_careers": c.related_careers or [],
            "estimated_hours": c.estimated_hours,
            "avg_rating": c.avg_rating,
            "review_count": c.review_count,
            "enrollment_count": c.enrollment_count,
            "total_chapters": len(c.chapters),
            "total_lessons": sum(len(ch.lessons) for ch in c.chapters),
            "is_enrolled": c.id in enrolled_ids,
            "creator": {
                "id": c.creator.id,
                "display_name": c.creator.display_name,
                "is_verified": c.creator.is_verified,
                "quality_score": c.creator.quality_score,
            } if c.creator else None,
        }
        for c in courses
    ]


@router.get("/courses/{course_id}")
def get_learning_course_detail(
    course_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """Get full interactive course details, chapters, lessons, materials, and published quizzes (no answers leaked)."""
    course = db.query(LearningCourse).options(
        selectinload(LearningCourse.creator),
        selectinload(LearningCourse.chapters).selectinload(CourseChapter.lessons).selectinload(CourseLesson.materials),
        selectinload(LearningCourse.materials),
        selectinload(LearningCourse.quizzes),
        selectinload(LearningCourse.reviews),
    ).filter(LearningCourse.id == course_id).first()

    if not course:
        raise HTTPException(status_code=404, detail="Learning course not found.")

    is_owner_or_admin = bool(
        current_user and (
            current_user.role == "admin"
            or (course.creator and course.creator.user_id == current_user.id)
        )
    )
    if not course.is_published and not is_owner_or_admin:
        raise HTTPException(status_code=404, detail="Course is not published.")

    enrollment = None
    completed_lesson_ids = set()
    if current_user:
        enrollment = db.query(CourseEnrollment).filter(
            CourseEnrollment.user_id == current_user.id,
            CourseEnrollment.course_id == course.id,
        ).first()
        prog_rows = db.query(LessonProgress).filter(
            LessonProgress.user_id == current_user.id,
            LessonProgress.course_id == course.id,
            LessonProgress.is_completed == True,
        ).all()
        completed_lesson_ids = {p.lesson_id for p in prog_rows}

    quizzes_by_chapter = {}
    course_quizzes = []
    for q in course.quizzes:
        if not q.is_published and not is_owner_or_admin:
            continue
        q_summary = {
            "id": q.id,
            "title": q.title,
            "quiz_category": q.quiz_category,
            "chapter_id": q.chapter_id,
            "is_timed": q.is_timed,
            "time_limit_minutes": q.time_limit_minutes,
            "passing_percentage": q.passing_percentage,
            "max_attempts": q.max_attempts,
        }
        if q.chapter_id:
            quizzes_by_chapter.setdefault(q.chapter_id, []).append(q_summary)
        else:
            course_quizzes.append(q_summary)

    return {
        "id": course.id,
        "title": course.title,
        "thumbnail_url": course.thumbnail_url,
        "description": course.description,
        "category": course.category,
        "difficulty": course.difficulty,
        "skills": course.skills or [],
        "related_careers": course.related_careers or [],
        "estimated_hours": course.estimated_hours,
        "learning_objectives": course.learning_objectives or [],
        "prerequisites": course.prerequisites or [],
        "require_sequential_unlock": course.require_sequential_unlock,
        "moderation_status": course.moderation_status,
        "is_published": course.is_published,
        "avg_rating": course.avg_rating,
        "review_count": course.review_count,
        "enrollment_count": course.enrollment_count,
        "creator": {
            "id": course.creator.id,
            "display_name": course.creator.display_name,
            "avatar_url": course.creator.avatar_url,
            "bio": course.creator.bio,
            "is_verified": course.creator.is_verified,
            "quality_score": course.creator.quality_score,
        } if course.creator else None,
        "enrollment": {
            "enrolled": enrollment is not None,
            "last_lesson_id": enrollment.last_lesson_id if enrollment else None,
            "progress_percentage": enrollment.progress_percentage if enrollment else 0.0,
            "completed_at": enrollment.completed_at if enrollment else None,
        },
        "chapters": [
            {
                "id": ch.id,
                "title": ch.title,
                "description": ch.description,
                "order_index": ch.order_index,
                "require_quiz_pass": ch.require_quiz_pass,
                "quizzes": quizzes_by_chapter.get(ch.id, []),
                "lessons": [
                    {
                        "id": l.id,
                        "title": l.title,
                        "order_index": l.order_index,
                        "youtube_url": l.youtube_url,
                        "external_video_url": l.external_video_url,
                        "content_markdown": l.content_markdown,
                        "code_example": l.code_example,
                        "code_language": l.code_language,
                        "practice_exercise": l.practice_exercise,
                        "estimated_minutes": l.estimated_minutes,
                        "is_completed": l.id in completed_lesson_ids,
                        "materials": [
                            {
                                "id": m.id,
                                "title": m.title,
                                "material_type": m.material_type,
                                "file_url": m.file_url,
                            }
                            for m in l.materials
                        ],
                    }
                    for l in ch.lessons
                ],
            }
            for ch in course.chapters
        ],
        "course_quizzes": course_quizzes,
        "reviews": [
            {
                "id": r.id,
                "rating": r.rating,
                "clarity_rating": r.clarity_rating,
                "usefulness_rating": r.usefulness_rating,
                "accuracy_rating": r.accuracy_rating,
                "comment": r.comment,
                "created_at": r.created_at,
            }
            for r in course.reviews if not r.is_flagged
        ],
    }


@router.post("/courses/{course_id}/enroll")
def enroll_in_course(
    course_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(LearningCourse).filter(
        LearningCourse.id == course_id,
        LearningCourse.is_published == True,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Published course not found.")

    existing = db.query(CourseEnrollment).filter(
        CourseEnrollment.user_id == current_user.id,
        CourseEnrollment.course_id == course_id,
    ).first()
    if existing:
        return {"enrolled": True, "progress_percentage": existing.progress_percentage}

    enr = CourseEnrollment(user_id=current_user.id, course_id=course_id, progress_percentage=0.0)
    db.add(enr)
    course.enrollment_count += 1
    db.commit()
    return {"enrolled": True, "progress_percentage": 0.0}


@router.post("/lessons/{lesson_id}/access")
def record_lesson_access(
    lesson_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Records resume position WITHOUT marking the lesson as completed."""
    lesson = db.query(CourseLesson).filter(CourseLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    chapter = db.query(CourseChapter).filter(CourseChapter.id == lesson.chapter_id).first()
    course_id = chapter.course_id

    enr = db.query(CourseEnrollment).filter(
        CourseEnrollment.user_id == current_user.id,
        CourseEnrollment.course_id == course_id,
    ).first()
    if enr:
        enr.last_lesson_id = lesson.id

    prog = db.query(LessonProgress).filter(
        LessonProgress.user_id == current_user.id,
        LessonProgress.lesson_id == lesson.id,
    ).first()
    if not prog:
        prog = LessonProgress(
            user_id=current_user.id,
            lesson_id=lesson.id,
            course_id=course_id,
            is_completed=False,
        )
        db.add(prog)
    else:
        prog.last_accessed_at = datetime.now(timezone.utc)
    db.commit()
    return {"lesson_id": lesson_id, "is_completed": prog.is_completed}


@router.post("/lessons/{lesson_id}/complete")
def mark_lesson_completed(
    lesson_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Explicitly marks a lesson as completed and recalculates course progress percentage."""
    lesson = db.query(CourseLesson).filter(CourseLesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Lesson not found.")
    chapter = db.query(CourseChapter).filter(CourseChapter.id == lesson.chapter_id).first()
    course_id = chapter.course_id

    enr = db.query(CourseEnrollment).filter(
        CourseEnrollment.user_id == current_user.id,
        CourseEnrollment.course_id == course_id,
    ).first()
    if not enr:
        enr = CourseEnrollment(user_id=current_user.id, course_id=course_id)
        db.add(enr)
        course = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
        if course:
            course.enrollment_count += 1
        db.flush()

    prog = db.query(LessonProgress).filter(
        LessonProgress.user_id == current_user.id,
        LessonProgress.lesson_id == lesson.id,
    ).first()
    now = datetime.now(timezone.utc)
    if not prog:
        prog = LessonProgress(
            user_id=current_user.id,
            lesson_id=lesson.id,
            course_id=course_id,
            is_completed=True,
            exercise_completed=True,
            completed_at=now,
            last_accessed_at=now,
        )
        db.add(prog)
    else:
        prog.is_completed = True
        prog.exercise_completed = True
        prog.completed_at = prog.completed_at or now
        prog.last_accessed_at = now
    db.flush()

    all_chapters = db.query(CourseChapter).options(selectinload(CourseChapter.lessons)).filter(
        CourseChapter.course_id == course_id
    ).all()
    total_lessons = sum(len(ch.lessons) for ch in all_chapters)
    completed_count = db.query(LessonProgress).filter(
        LessonProgress.user_id == current_user.id,
        LessonProgress.course_id == course_id,
        LessonProgress.is_completed == True,
    ).count()

    pct = round((completed_count / max(1, total_lessons)) * 100.0, 1)
    enr.last_lesson_id = lesson.id
    enr.progress_percentage = pct
    if pct >= 100.0 and not enr.completed_at:
        enr.completed_at = now
        course_obj = db.query(LearningCourse).filter(LearningCourse.id == course_id).first()
        if course_obj and course_obj.skills:
            from app.services.skill_service import record_skill_evidence
            record_skill_evidence(
                db=db,
                student_user_id=current_user.id,
                skill_names=course_obj.skills,
                source_type="course_completion",
                source_id=course_obj.id,
                source_title=course_obj.title,
                score_awarded=45.0,
                weight=1.0,
                category=course_obj.category or "Technical",
                notes="100% course lessons completed",
            )
    db.commit()

    return {
        "lesson_id": lesson_id,
        "is_completed": True,
        "completed_lessons": completed_count,
        "total_lessons": total_lessons,
        "progress_percentage": pct,
    }


@router.post("/courses/{course_id}/reviews")
def submit_course_review(
    course_id: str,
    data: ReviewCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    course = db.query(LearningCourse).filter(
        LearningCourse.id == course_id,
        LearningCourse.is_published == True,
    ).first()
    if not course:
        raise HTTPException(status_code=404, detail="Published course not found.")

    if course.creator and course.creator.user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Creators cannot review their own course.")

    existing = db.query(CourseReview).filter(
        CourseReview.course_id == course_id,
        CourseReview.user_id == current_user.id,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="You have already submitted a review for this course.")

    review = CourseReview(
        course_id=course_id,
        user_id=current_user.id,
        rating=data.rating,
        clarity_rating=data.clarity_rating,
        usefulness_rating=data.usefulness_rating,
        accuracy_rating=data.accuracy_rating,
        comment=data.comment,
    )
    db.add(review)
    db.flush()
    _recalculate_course_and_creator_rating(db, course)
    db.commit()
    return {"status": "success", "avg_rating": course.avg_rating, "review_count": course.review_count}


@router.post("/upload")
async def upload_material_file(
    folder: str = Query("materials", pattern="^(materials|thumbnails|pdfs)$"),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Upload PDF, image/thumbnail, or resource via Supabase Storage (or local fallback)."""
    return await upload_learning_file(file, folder=folder)


@router.get("/files/{folder}/{filename}")
def serve_local_uploaded_file(folder: str, filename: str):
    if (
        folder not in {"materials", "thumbnails", "pdfs"}
        or ".." in filename
        or "/" in filename
        or "\\" in filename
        or os.path.basename(filename) != filename
    ):
        raise HTTPException(status_code=400, detail="Invalid file path.")
    path = os.path.join(LOCAL_UPLOAD_DIR, folder, filename)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found.")
    return FileResponse(path)


@router.post("/reports")
def report_content(
    data: ReportCreateIn,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = ContentReport(
        reporter_user_id=current_user.id,
        target_type=data.target_type,
        target_id=data.target_id,
        reason=data.reason,
    )
    db.add(report)
    db.commit()
    return {"status": "submitted", "report_id": report.id}


@router.get("/my-dashboard")
def get_student_learning_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Persistent student learning dashboard synced across courses, quizzes, lessons, and creators."""
    enrollments = db.query(CourseEnrollment).options(
        selectinload(CourseEnrollment.course)
    ).filter(CourseEnrollment.user_id == current_user.id).all()

    enrolled_list = []
    completed_list = []
    for enr in enrollments:
        if not enr.course:
            continue
        item = {
            "course_id": enr.course.id,
            "title": enr.course.title,
            "difficulty": enr.course.difficulty,
            "thumbnail_url": enr.course.thumbnail_url,
            "progress_percentage": enr.progress_percentage,
            "last_lesson_id": enr.last_lesson_id,
            "completed_at": enr.completed_at,
        }
        enrolled_list.append(item)
        if enr.progress_percentage >= 100.0 or enr.completed_at:
            completed_list.append(item)

    attempts = db.query(QuizAttempt).options(
        selectinload(QuizAttempt.quiz)
    ).filter(QuizAttempt.user_id == current_user.id).order_by(QuizAttempt.submitted_at.desc()).limit(10).all()

    followed = db.query(CreatorFollower).options(
        selectinload(CreatorFollower.creator)
    ).filter(CreatorFollower.follower_user_id == current_user.id).all()

    recent_lessons = db.query(LessonProgress).filter(
        LessonProgress.user_id == current_user.id
    ).order_by(LessonProgress.last_accessed_at.desc()).limit(5).all()

    lesson_map = {}
    if recent_lessons:
        l_ids = [lp.lesson_id for lp in recent_lessons]
        for l in db.query(CourseLesson).filter(CourseLesson.id.in_(l_ids)).all():
            lesson_map[l.id] = l.title

    saved_external_count = db.query(UserSavedCourse).filter(UserSavedCourse.user_id == current_user.id).count()
    overall_progress = round(
        sum(e["progress_percentage"] for e in enrolled_list) / len(enrolled_list), 1
    ) if enrolled_list else 0.0

    # Simple persistent streak count based on distinct active days in lesson_progress
    active_days = {lp.last_accessed_at.date() for lp in recent_lessons if lp.last_accessed_at}

    return {
        "enrolled_courses": enrolled_list,
        "completed_courses": completed_list,
        "overall_progress_percentage": overall_progress,
        "learning_streak_days": len(active_days),
        "saved_external_courses_count": saved_external_count,
        "recent_quiz_attempts": [
            {
                "id": a.id,
                "quiz_id": a.quiz_id,
                "quiz_title": a.quiz.title if a.quiz else "Quiz",
                "score": a.score,
                "max_score": a.max_score,
                "percentage": a.percentage,
                "passed": a.passed,
                "submitted_at": a.submitted_at,
            }
            for a in attempts
        ],
        "recently_accessed_lessons": [
            {
                "lesson_id": lp.lesson_id,
                "lesson_title": lesson_map.get(lp.lesson_id, "Lesson"),
                "course_id": lp.course_id,
                "is_completed": lp.is_completed,
                "last_accessed_at": lp.last_accessed_at,
            }
            for lp in recent_lessons
        ],
        "followed_creators": [
            {
                "id": f.creator.id,
                "display_name": f.creator.display_name,
                "is_verified": f.creator.is_verified,
                "quality_score": f.creator.quality_score,
            }
            for f in followed if f.creator
        ],
    }
