from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field

class CareerCategoryOut(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    icon: str = "Briefcase"
    career_count: int = 0

    class Config:
        from_attributes = True

class CategoryCreateIn(BaseModel):
    name: str
    description: Optional[str] = None
    icon: str = "Briefcase"

class CategoryUpdateIn(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    icon: Optional[str] = None

class CareerSkillOut(BaseModel):
    id: Optional[str] = None
    skill_name: str
    skill_type: str = "Core"

    class Config:
        from_attributes = True

class CareerSubjectOut(BaseModel):
    id: Optional[str] = None
    subject_name: str
    importance: str = "High"
    weight: float = 1.0

    class Config:
        from_attributes = True

class CareerQualificationOut(BaseModel):
    id: Optional[str] = None
    qualification_title: str
    education_level: str = "Undergraduate"
    is_mandatory: bool = True

    class Config:
        from_attributes = True

class CareerExamOut(BaseModel):
    id: Optional[str] = None
    exam_name: str
    conducting_body: Optional[str] = None
    exam_level: str = "National"
    official_url: Optional[str] = None

    class Config:
        from_attributes = True

class CareerCourseOut(BaseModel):
    id: Optional[str] = None
    course_title: str
    provider: str
    url: Optional[str] = None

    class Config:
        from_attributes = True

class CareerRoadmapStage(BaseModel):
    stage: str
    title: str
    description: str
    duration: str
    key_skills: List[str] = []

class CareerOut(BaseModel):
    id: str
    title: str
    slug: Optional[str] = None
    description: str
    category_id: Optional[str] = None
    category_name: Optional[str] = None

    # Classification & Attributes
    sector: str = "Private"  # Government, Private, Both
    work_type: str = "Technical"  # Technical, Non-Technical, Hybrid
    minimum_education: str = "Bachelor's Degree"
    demand_level: str = "High"
    is_government: bool = False
    official_website: Optional[str] = None

    # Compensation in India
    starting_salary: str = "₹4 - ₹8 LPA"
    experienced_salary: str = "₹15 - ₹35 LPA"
    average_salary: str = "₹8 - ₹18 LPA"

    # Detail profiles
    responsibilities: List[str] = []
    required_skills: List[str] = []
    educational_qualifications: List[str] = []
    eligibility_criteria: Dict[str, Any] = {}
    advantages: List[str] = []
    challenges: List[str] = []
    roadmap: List[Dict[str, Any]] = []
    future_opportunities: List[str] = []
    related_professions: List[str] = []

    # Relational details
    exams: List[CareerExamOut] = []
    qualifications: List[CareerQualificationOut] = []
    skills: List[CareerSkillOut] = []
    subjects: List[CareerSubjectOut] = []
    courses: List[CareerCourseOut] = []

    class Config:
        from_attributes = True

class CareerCreateIn(BaseModel):
    title: str
    category_id: str
    description: str
    sector: str = "Private"
    work_type: str = "Technical"
    minimum_education: str = "Bachelor's Degree"
    demand_level: str = "High"
    is_government: bool = False
    official_website: Optional[str] = None

    starting_salary: str = "₹4 - ₹8 LPA"
    experienced_salary: str = "₹15 - ₹35 LPA"
    average_salary: str = "₹8 - ₹18 LPA"

    responsibilities: List[str] = []
    required_skills: List[str] = []
    educational_qualifications: List[str] = []
    eligibility_criteria: Dict[str, Any] = {}
    advantages: List[str] = []
    challenges: List[str] = []
    roadmap: List[Dict[str, Any]] = []
    future_opportunities: List[str] = []
    related_professions: List[str] = []

    exams: List[Dict[str, Any]] = []
    courses: List[Dict[str, Any]] = []

class CareerUpdateIn(BaseModel):
    title: Optional[str] = None
    category_id: Optional[str] = None
    description: Optional[str] = None
    sector: Optional[str] = None
    work_type: Optional[str] = None
    minimum_education: Optional[str] = None
    demand_level: Optional[str] = None
    is_government: Optional[bool] = None
    official_website: Optional[str] = None

    starting_salary: Optional[str] = None
    experienced_salary: Optional[str] = None
    average_salary: Optional[str] = None

    responsibilities: Optional[List[str]] = None
    required_skills: Optional[List[str]] = None
    educational_qualifications: Optional[List[str]] = None
    eligibility_criteria: Optional[Dict[str, Any]] = None
    advantages: Optional[List[str]] = None
    challenges: Optional[List[str]] = None
    roadmap: Optional[List[Dict[str, Any]]] = None
    future_opportunities: Optional[List[str]] = None
    related_professions: Optional[List[str]] = None

    exams: Optional[List[Dict[str, Any]]] = None
    courses: Optional[List[Dict[str, Any]]] = None

class AssessmentQuestionOption(BaseModel):
    text: str
    traits: Dict[str, float] = {}

class AssessmentQuestionOut(BaseModel):
    id: str
    category: str
    question_text: str
    question_type: str
    options: List[Dict[str, Any]]
    order_index: int

    class Config:
        from_attributes = True

class AssessmentSubmission(BaseModel):
    responses: Dict[str, Any]

class CareerRecommendationOut(BaseModel):
    id: str
    career: CareerOut
    match_percentage: float
    why_matched: str
    saved: bool = False
    matching_traits: List[str] = []
    skills_acquired: List[str] = []
    skills_to_develop: List[str] = []
    matched_subjects: List[str] = []
    education_required: Optional[str] = None

class CareerCompareRequest(BaseModel):
    career_ids: List[str]
