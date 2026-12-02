from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.api.v1.auth import build_user_out
from app.schemas.auth import UserOut

router = APIRouter()

class PurposeSelection(BaseModel):
    primary_purpose: str = Field(..., description="career_guidance, certified_courses, communities, hackathons")

@router.post("/select-purpose", response_model=UserOut)
def select_primary_purpose(
    data: PurposeSelection,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Sets the primary purpose chosen on the Welcome page and marks user as onboarded.
    """
    valid_purposes = [
        "career_guidance", "certified_courses", "communities", "hackathons",
        "Career Guidance", "Explore Certified Courses", "Join Communities", "Hackathons & Competitions"
    ]
    current_user.primary_purpose = data.primary_purpose
    current_user.is_new_user = False
    current_user.is_onboarded = True
    db.commit()
    db.refresh(current_user)
    return build_user_out(current_user)

@router.post("/complete", response_model=UserOut)
def complete_onboarding(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Marks onboarding as complete so user goes straight to dashboard.
    """
    current_user.is_new_user = False
    current_user.is_onboarded = True
    db.commit()
    db.refresh(current_user)
    return build_user_out(current_user)
