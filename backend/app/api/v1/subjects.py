from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, selectinload
from app.core.database import get_db
from app.core.cache import fast_cache
from app.models.user import User
from app.models.subject import EducationStream, AcademicSubject, UserSubjectInterest
from app.schemas.subject import (
    EducationStreamOut, AcademicSubjectOut, SubjectRatingsSubmission,
    CareerSubjectMatchResult
)
from app.api.deps import get_current_user, get_current_user_optional
from app.services.recommendation_engine import calculate_subject_recommendations

router = APIRouter()

@router.get("/streams", response_model=List[EducationStreamOut])
def get_education_streams(db: Session = Depends(get_db)):
    """List all educational streams with their academic subjects (cached for high concurrency)."""
    cached = fast_cache.get("subjects:streams:all")
    if cached is not None:
        return cached
    streams = db.query(EducationStream).options(selectinload(EducationStream.subjects)).all()
    fast_cache.set("subjects:streams:all", streams, ttl_seconds=300)
    return streams

@router.get("/streams/{stream_id}/subjects", response_model=List[AcademicSubjectOut])
def get_stream_subjects(stream_id: str, db: Session = Depends(get_db)):
    """Get all subjects for a given stream."""
    stream = db.query(EducationStream).filter(EducationStream.id == stream_id).first()
    if not stream:
        raise HTTPException(status_code=404, detail="Education stream not found.")
    return stream.subjects

@router.post("/match-careers", response_model=List[CareerSubjectMatchResult])
def match_careers_by_subjects(
    data: SubjectRatingsSubmission,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """
    Executes the 5-factor weighted algorithm based on student subject interests (1-5 scale)
    and mapped database relationships. Supports both guest visitors and authenticated users.
    """
    # Save user subject interests to database if logged in
    if current_user:
        for r in data.ratings:
            existing = db.query(UserSubjectInterest).filter(
                UserSubjectInterest.user_id == current_user.id,
                UserSubjectInterest.subject_id == r.subject_id
            ).first()
            if existing:
                existing.interest_rating = r.interest_rating
            else:
                new_interest = UserSubjectInterest(
                    user_id=current_user.id,
                    subject_id=r.subject_id,
                    interest_rating=r.interest_rating
                )
                db.add(new_interest)
        db.commit()

    ratings_tuples = [(r.subject_id, r.interest_rating) for r in data.ratings]
    results = calculate_subject_recommendations(
        user_id=current_user.id if current_user else "guest",
        stream_id=data.stream_id,
        ratings=ratings_tuples,
        db=db
    )
    return results

@router.get("/my-interests")
def get_my_subject_interests(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Retrieve current user's recorded subject ratings."""
    interests = db.query(UserSubjectInterest).filter(
        UserSubjectInterest.user_id == current_user.id
    ).all()
    return [
        {
            "subject_id": i.subject_id,
            "subject_name": i.subject.name,
            "subject_code": i.subject.code,
            "interest_rating": i.interest_rating
        }
        for i in interests
    ]
