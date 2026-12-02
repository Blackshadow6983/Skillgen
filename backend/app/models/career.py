import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Boolean, DateTime, Integer, Float, ForeignKey, Text, JSON, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)


class CareerCategory(Base):
    __tablename__ = "career_categories"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(100), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    icon = Column(String(50), default="Briefcase")

    careers = relationship("Career", back_populates="category", cascade="all, delete-orphan")


class Career(Base):
    __tablename__ = "careers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    category_id = Column(String(36), ForeignKey("career_categories.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(150), unique=True, index=True, nullable=False)
    slug = Column(String(150), index=True, nullable=True)
    description = Column(Text, nullable=False)

    # Classification & Filters
    sector = Column(String(50), default="Private", nullable=False, index=True)  # Government, Private, Both
    work_type = Column(String(50), default="Technical", nullable=False, index=True)  # Technical, Non-Technical, Hybrid
    minimum_education = Column(String(100), default="Bachelor's Degree", nullable=False, index=True)  # 10th/12th, Diploma, Bachelor's, Master's, Doctorate
    demand_level = Column(String(50), default="High", nullable=False, index=True)  # Very High, High, Moderate, Growing
    is_government = Column(Boolean, default=False, nullable=False, index=True)
    official_website = Column(String(255), nullable=True)

    # Salaries (starting, experienced, average in India)
    starting_salary = Column(String(100), default="₹4 - ₹8 LPA", nullable=False)
    experienced_salary = Column(String(100), default="₹15 - ₹35 LPA", nullable=False)
    average_salary = Column(String(100), default="₹8 - ₹18 LPA", nullable=False)

    # JSON representations for backward compatibility and fast access
    responsibilities = Column(JSON, default=list, nullable=False)  # list of key duties
    required_skills = Column(JSON, default=list, nullable=False)  # list of strings
    educational_qualifications = Column(JSON, default=list, nullable=False)  # list of strings
    eligibility_criteria = Column(JSON, default=dict, nullable=False)  # {min_qualification, age_limit, relaxations, physical_standards, note}
    advantages = Column(JSON, default=list, nullable=False)  # list of pros
    challenges = Column(JSON, default=list, nullable=False)  # list of cons
    roadmap = Column(JSON, default=list, nullable=False)  # list of stages {stage, title, description, duration, key_skills}
    future_opportunities = Column(JSON, default=list, nullable=False)
    related_professions = Column(JSON, default=list, nullable=False)

    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    # Relationships
    category = relationship("CareerCategory", back_populates="careers")
    skills = relationship("CareerSkill", back_populates="career", cascade="all, delete-orphan")
    subjects = relationship("CareerSubject", back_populates="career", cascade="all, delete-orphan")
    qualifications = relationship("CareerQualification", back_populates="career", cascade="all, delete-orphan")
    exams = relationship("CareerExam", back_populates="career", cascade="all, delete-orphan")
    courses = relationship("CareerCourse", back_populates="career", cascade="all, delete-orphan")
    related_roles = relationship("CareerRelatedRole", back_populates="career", cascade="all, delete-orphan")
    saved_by_users = relationship("UserSavedCareer", back_populates="career", cascade="all, delete-orphan")

    subject_mappings = relationship("CareerSubjectMapping", back_populates="career", cascade="all, delete-orphan")
    recommendations = relationship("CareerRecommendation", back_populates="career", cascade="all, delete-orphan")


class CareerSkill(Base):
    __tablename__ = "career_skills"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_name = Column(String(100), nullable=False, index=True)
    skill_type = Column(String(50), default="Core", nullable=False)  # Core, Technical, Soft Skill, Domain
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="skills")


class CareerSubject(Base):
    __tablename__ = "career_subjects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    subject_name = Column(String(100), nullable=False, index=True)
    importance = Column(String(50), default="High", nullable=False)  # Critical, High, Recommended
    weight = Column(Float, default=1.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="subjects")


class CareerQualification(Base):
    __tablename__ = "career_qualifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    qualification_title = Column(String(200), nullable=False)
    education_level = Column(String(100), default="Undergraduate", nullable=False)  # Schooling, Diploma, Undergraduate, Postgraduate, Doctorate
    is_mandatory = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="qualifications")


class CareerExam(Base):
    __tablename__ = "career_exams"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    exam_name = Column(String(150), nullable=False, index=True)
    conducting_body = Column(String(150), nullable=True)  # e.g. UPSC, MPSC, NTA, IBPS, BCI, ICAI
    exam_level = Column(String(50), default="National", nullable=False)  # National, State, University
    official_url = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="exams")


class CareerCourse(Base):
    __tablename__ = "career_courses"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    course_title = Column(String(200), nullable=False)
    provider = Column(String(150), nullable=False)  # e.g. NPTEL / SWAYAM, Coursera, edX, etc.
    url = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="courses")


class CareerRelatedRole(Base):
    __tablename__ = "career_related_roles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    role_title = Column(String(150), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    career = relationship("Career", back_populates="related_roles")


class UserSavedCareer(Base):
    __tablename__ = "user_saved_careers"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="saved_careers")
    career = relationship("Career", back_populates="saved_by_users")

    __table_args__ = (
        UniqueConstraint('user_id', 'career_id', name='uix_user_saved_career'),
    )


class AssessmentQuestion(Base):
    __tablename__ = "assessment_questions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    category = Column(String(100), nullable=False)  # daily_activities, academic_interests, problem_solving, creative, technical, social, leadership, work_environment, risk_taking, ambitions
    question_text = Column(Text, nullable=False)
    question_type = Column(String(50), default="multiple_choice")  # multiple_choice, rating_scale, scenario
    weight = Column(Float, default=1.0)
    options = Column(JSON, default=list, nullable=False)  # list of {text, trait_weights: {skill/category: weight}}
    order_index = Column(Integer, default=0)


class CareerAssessment(Base):
    __tablename__ = "career_assessments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    responses = Column(JSON, default=dict, nullable=False)  # {question_id: selected_option}
    completed_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="career_assessments")
    recommendations = relationship("CareerRecommendation", back_populates="assessment", cascade="all, delete-orphan")


class CareerRecommendation(Base):
    __tablename__ = "career_recommendations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assessment_id = Column(String(36), ForeignKey("career_assessments.id", ondelete="CASCADE"), nullable=True, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    career_id = Column(String(36), ForeignKey("careers.id", ondelete="CASCADE"), nullable=False, index=True)
    match_percentage = Column(Float, nullable=False)
    why_matched = Column(Text, nullable=False)
    saved = Column(Boolean, default=False, nullable=False)
    matching_traits = Column(JSON, default=list, nullable=False)  # list of matching traits
    skills_acquired = Column(JSON, default=list, nullable=False)  # skills student likely has
    skills_to_develop = Column(JSON, default=list, nullable=False)  # skills to develop
    matched_subjects = Column(JSON, default=list, nullable=False)  # mapped academic subjects
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    assessment = relationship("CareerAssessment", back_populates="recommendations")
    user = relationship("User", back_populates="career_recommendations")
    career = relationship("Career", back_populates="recommendations")
