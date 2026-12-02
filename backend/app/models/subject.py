import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Integer, Float, ForeignKey, Text, UniqueConstraint, DateTime
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class EducationStream(Base):
    __tablename__ = "education_streams"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(150), unique=True, nullable=False)  # e.g., Diploma Computer Engineering, 11th/12th Science, Commerce, etc.
    code = Column(String(50), unique=True, nullable=False)
    description = Column(Text, nullable=True)

    subjects = relationship("AcademicSubject", back_populates="stream", cascade="all, delete-orphan")


class AcademicSubject(Base):
    __tablename__ = "academic_subjects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    stream_id = Column(String(36), ForeignKey("education_streams.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(150), nullable=False)
    code = Column(String(50), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(100), default="Core")

    stream = relationship("EducationStream", back_populates="subjects")
    career_mappings = relationship("CareerSubjectMapping", back_populates="subject", cascade="all, delete-orphan")
    user_interests = relationship("UserSubjectInterest", back_populates="subject", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint('stream_id', 'code', name='uix_stream_subject_code'),
    )


class UserSubjectInterest(Base):
    __tablename__ = "user_subject_interests"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    subject_id = Column(String(36), ForeignKey("academic_subjects.id", ondelete="CASCADE"), nullable=False)
    interest_rating = Column(Integer, default=5, nullable=False)  # 1 to 5 scale
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="subject_interests")
    subject = relationship("AcademicSubject", back_populates="user_interests")

    __table_args__ = (
        UniqueConstraint('user_id', 'subject_id', name='uix_user_subject'),
    )


class CareerSubjectMapping(Base):
    __tablename__ = "career_subject_mappings"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False)
    subject_id = Column(String(36), ForeignKey("academic_subjects.id", ondelete="CASCADE"), nullable=False)
    weight = Column(Float, default=1.0, nullable=False)  # Weight relative importance (e.g. 1.0 - 5.0)
    importance = Column(String(50), default="High")  # Critical, High, Moderate

    career = relationship("Career", back_populates="subject_mappings")
    subject = relationship("AcademicSubject", back_populates="career_mappings")

    __table_args__ = (
        UniqueConstraint('career_id', 'subject_id', name='uix_career_subject'),
    )
