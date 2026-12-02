from typing import List, Optional
from pydantic import BaseModel

class CourseProviderOut(BaseModel):
    id: str
    name: str
    slug: str
    logo_url: Optional[str] = None
    website_url: str
    description: Optional[str] = None

    class Config:
        from_attributes = True

class CourseOut(BaseModel):
    id: str
    title: str
    description: str
    official_url: str
    difficulty: str
    duration: str
    is_free: bool
    price_info: str
    certificate_available: bool
    course_type: str
    skills: List[str]
    related_careers: List[str]
    rating: str
    enrollment_count: str
    provider: CourseProviderOut
    is_saved: Optional[bool] = False

    class Config:
        from_attributes = True

class SaveCourseRequest(BaseModel):
    course_id: str
