from typing import List, Optional
from pydantic import BaseModel, Field

class AcademicSubjectOut(BaseModel):
    id: str
    name: str
    code: str
    description: Optional[str] = None
    category: str

    class Config:
        from_attributes = True

class EducationStreamOut(BaseModel):
    id: str
    name: str
    code: str
    description: Optional[str] = None
    subjects: List[AcademicSubjectOut] = []

    class Config:
        from_attributes = True

class SubjectRatingInput(BaseModel):
    subject_id: str
    interest_rating: int = Field(..., ge=1, le=5)

class SubjectRatingsSubmission(BaseModel):
    stream_id: str
    ratings: List[SubjectRatingInput]

class CareerSubjectMatchResult(BaseModel):
    career_id: str
    title: str
    description: str
    category: str
    match_percentage: float
    matched_subjects: List[str]
    why_matched: str
    demand_level: str
    average_salary: str
    required_skills: List[str]
