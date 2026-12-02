import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Text, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class CourseProvider(Base):
    __tablename__ = "course_providers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(100), unique=True, nullable=False)
    slug = Column(String(100), unique=True, nullable=False)
    logo_url = Column(String(500), nullable=True)
    website_url = Column(String(500), nullable=False)
    description = Column(Text, nullable=True)

    courses = relationship("Course", back_populates="provider", cascade="all, delete-orphan")


class Course(Base):
    __tablename__ = "courses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    provider_id = Column(String(36), ForeignKey("course_providers.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    official_url = Column(String(500), nullable=False)
    difficulty = Column(String(50), default="Beginner")  # Beginner, Intermediate, Advanced
    duration = Column(String(50), default="4-6 Weeks")
    is_free = Column(Boolean, default=True, nullable=False)
    price_info = Column(String(100), default="Free Audit / Free with Certificate Option")
    certificate_available = Column(Boolean, default=True, nullable=False)
    course_type = Column(String(50), default="Self-Paced")  # Self-Paced, University, Industry Certification
    skills = Column(JSON, default=list, nullable=False)  # List of skill keywords
    related_careers = Column(JSON, default=list, nullable=False)  # Career titles related to this course
    rating = Column(String(20), default="4.8")
    enrollment_count = Column(String(50), default="10,000+ Students")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    provider = relationship("CourseProvider", back_populates="courses")
    saved_by = relationship("UserSavedCourse", back_populates="course", cascade="all, delete-orphan")


class UserSavedCourse(Base):
    __tablename__ = "user_saved_courses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    course_id = Column(String(36), ForeignKey("courses.id", ondelete="CASCADE"), nullable=False)
    saved_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="saved_courses")
    course = relationship("Course", back_populates="saved_by")

    __table_args__ = (
        UniqueConstraint('user_id', 'course_id', name='uix_user_course_save'),
    )
