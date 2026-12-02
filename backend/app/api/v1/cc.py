from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_approved_content_creator
from app.core.database import get_db
from app.models.learning import (
    CourseChapter,
    CourseEnrollment,
    CourseReview,
    CreatorFollower,
    CreatorProfile,
    CreatorVideo,
    LearningCourse,
    Notification,
    Quiz,
    QuizAttempt,
)
from app.models.user import User

router = APIRouter()


class CreatorProfileUpdateIn(BaseModel):
    display_name: Optional[str] = Field(None, min_length=2, max_length=150)
    bio: Optional[str] = None
    expertise: Optional[List[str]] = None
    skills: Optional[List[str]] = None
    qualifications: Optional[str] = None
    avatar_url: Optional[str] = None


@router.get("/dashboard")
def get_cc_dashboard(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    current_user, cp = actor
    courses = db.query(LearningCourse).filter(LearningCourse.creator_id == cp.id).order_by(LearningCourse.created_at.desc()).all()
    videos = db.query(CreatorVideo).filter(CreatorVideo.creator_id == cp.id).order_by(CreatorVideo.created_at.desc()).all()
    course_ids = [c.id for c in courses]

    enrollments = db.query(CourseEnrollment).filter(CourseEnrollment.course_id.in_(course_ids)).all() if course_ids else []
    reviews = db.query(CourseReview).filter(CourseReview.course_id.in_(course_ids)).all() if course_ids else []
    avg_rating = round(sum(r.rating for r in reviews) / len(reviews), 2) if reviews else 0.0

    quizzes = db.query(Quiz).filter(Quiz.course_id.in_(course_ids)).all() if course_ids else []

    return {
        "creator": {
            "id": cp.id,
            "display_name": cp.display_name,
            "avatar_url": cp.avatar_url,
            "bio": cp.bio,
            "expertise": cp.expertise or [],
            "skills": cp.skills or [],
            "qualifications": cp.qualifications,
            "is_verified": cp.is_verified,
            "verification_status": cp.verification_status,
            "followers_count": cp.followers_count,
            "quality_score": cp.quality_score,
        },
        "metrics": {
            "total_courses": len(courses),
            "published_courses": sum(1 for c in courses if c.is_published),
            "total_videos": len(videos),
            "total_enrollments": len(enrollments),
            "followers_count": cp.followers_count,
            "average_rating": avg_rating,
            "total_reviews": len(reviews),
            "total_quizzes": len(quizzes),
        },
    }


@router.get("/content")
def get_cc_content(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    _, cp = actor
    courses = db.query(LearningCourse).filter(LearningCourse.creator_id == cp.id).order_by(LearningCourse.created_at.desc()).all()
    videos = db.query(CreatorVideo).filter(CreatorVideo.creator_id == cp.id).order_by(CreatorVideo.created_at.desc()).all()

    course_list = []
    for c in courses:
        chapters = db.query(CourseChapter).filter(CourseChapter.course_id == c.id).order_by(CourseChapter.order_index).all()
        quizzes = db.query(Quiz).filter(Quiz.course_id == c.id).all()
        course_list.append({
            "id": c.id,
            "title": c.title,
            "description": c.description,
            "difficulty": c.difficulty,
            "category": c.category,
            "thumbnail_url": c.thumbnail_url,
            "is_published": c.is_published,
            "moderation_status": c.moderation_status,
            "chapters": [{"id": ch.id, "title": ch.title, "lesson_count": len(ch.lessons)} for ch in chapters],
            "quizzes": [{"id": q.id, "title": q.title, "question_count": len(q.questions)} for q in quizzes],
            "created_at": c.created_at,
        })

    return {
        "courses": course_list,
        "videos": [
            {
                "id": v.id,
                "title": v.title,
                "description": v.description,
                "youtube_url": v.youtube_url,
                "thumbnail_url": v.thumbnail_url,
                "category": v.category,
                "difficulty": v.difficulty,
                "moderation_status": v.moderation_status,
                "created_at": v.created_at,
            }
            for v in videos
        ],
    }


@router.get("/followers")
def get_cc_followers(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    _, cp = actor
    rows = db.query(CreatorFollower).filter(CreatorFollower.creator_id == cp.id).order_by(CreatorFollower.created_at.desc()).all()
    user_ids = [r.follower_user_id for r in rows]
    users = {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()} if user_ids else {}
    return {
        "total": len(rows),
        "followers": [
            {
                "id": r.id,
                "name": (
                    users[r.follower_user_id].profile.full_name
                    if r.follower_user_id in users and users[r.follower_user_id].profile
                    else "Learner"
                ),
                "followed_at": r.created_at,
            }
            for r in rows
        ],
    }


@router.get("/reviews")
def get_cc_reviews(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    _, cp = actor
    courses = db.query(LearningCourse).filter(LearningCourse.creator_id == cp.id).all()
    c_map = {c.id: c.title for c in courses}
    if not c_map:
        return {"average_rating": 0.0, "total": 0, "reviews": []}

    reviews = db.query(CourseReview).filter(CourseReview.course_id.in_(list(c_map.keys()))).order_by(CourseReview.created_at.desc()).all()
    avg = round(sum(r.rating for r in reviews) / len(reviews), 2) if reviews else 0.0
    return {
        "average_rating": avg,
        "total": len(reviews),
        "reviews": [
            {
                "id": r.id,
                "course_id": r.course_id,
                "course_title": c_map.get(r.course_id, ""),
                "rating": r.rating,
                "clarity_rating": r.clarity_rating,
                "usefulness_rating": r.usefulness_rating,
                "comment": r.comment,
                "created_at": r.created_at,
            }
            for r in reviews
        ],
    }


@router.get("/analytics")
def get_cc_analytics(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    _, cp = actor
    courses = db.query(LearningCourse).filter(LearningCourse.creator_id == cp.id).all()
    per_course = []
    total_enr = 0
    total_comp = 0
    for c in courses:
        enrs = db.query(CourseEnrollment).filter(CourseEnrollment.course_id == c.id).all()
        comp = sum(1 for e in enrs if e.progress_percentage >= 100.0)
        revs = db.query(CourseReview).filter(CourseReview.course_id == c.id).all()
        avg_r = round(sum(r.rating for r in revs) / len(revs), 1) if revs else 0.0
        q_ids = [q.id for q in db.query(Quiz).filter(Quiz.course_id == c.id).all()]
        attempts = db.query(QuizAttempt).filter(QuizAttempt.quiz_id.in_(q_ids)).count() if q_ids else 0
        total_enr += len(enrs)
        total_comp += comp
        per_course.append({
            "course_id": c.id,
            "title": c.title,
            "enrollments": len(enrs),
            "completions": comp,
            "average_rating": avg_r,
            "quiz_attempts": attempts,
        })
    return {
        "total_enrollments": total_enr,
        "total_completions": total_comp,
        "completion_rate": round((total_comp / total_enr) * 100.0, 1) if total_enr else 0.0,
        "followers_count": cp.followers_count,
        "courses": per_course,
    }


@router.put("/profile")
def update_cc_profile(
    payload: CreatorProfileUpdateIn,
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    _, cp = actor
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cp, k, v)
    db.commit()
    db.refresh(cp)
    return cp


@router.get("/notifications")
def get_cc_notifications(
    actor=Depends(get_approved_content_creator),
    db: Session = Depends(get_db),
):
    current_user, _ = actor
    return (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
