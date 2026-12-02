import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from app.core.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class StudentCV(Base):
    __tablename__ = "student_cvs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), default="My SkillGen CV", nullable=False)
    template_name = Column(String(50), default="Classic", nullable=False)  # Classic, Modern, Minimal, Technical, Fresher, Corporate
    font_family = Column(String(50), default="Helvetica", nullable=False)
    layout_style = Column(String(50), default="single-column", nullable=False)
    target_role = Column(String(150), nullable=True)
    summary_style = Column(String(50), default="Fresher", nullable=False)
    professional_summary = Column(Text, nullable=True)
    career_objective = Column(Text, nullable=True)
    manual_data = Column(JSON, default=dict, nullable=False)
    sections_config = Column(JSON, default=list, nullable=False)
    is_default = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class StudentPortfolio(Base):
    __tablename__ = "student_portfolios"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    username = Column(String(80), unique=True, nullable=False, index=True)
    headline = Column(String(200), nullable=True)
    about = Column(Text, nullable=True)
    template_name = Column(String(50), default="Classic", nullable=False)
    layout_style = Column(String(50), default="grid", nullable=False)
    is_public = Column(Boolean, default=False, nullable=False)
    show_contact = Column(Boolean, default=False, nullable=False)
    show_education = Column(Boolean, default=True, nullable=False)
    show_projects = Column(Boolean, default=True, nullable=False)
    show_certificates = Column(Boolean, default=True, nullable=False)
    show_experience = Column(Boolean, default=True, nullable=False)
    allow_cv_download = Column(Boolean, default=False, nullable=False)
    github_url = Column(String(500), nullable=True)
    linkedin_url = Column(String(500), nullable=True)
    website_url = Column(String(500), nullable=True)
    section_order = Column(JSON, default=list, nullable=False)
    featured_project_ids = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class PortfolioAnalyticsEvent(Base):
    __tablename__ = "portfolio_analytics"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    portfolio_id = Column(String(36), ForeignKey("student_portfolios.id", ondelete="CASCADE"), nullable=False, index=True)
    event_type = Column(String(40), nullable=False)  # portfolio_visit, project_view, profile_view
    project_id = Column(String(36), nullable=True)
    referrer_source = Column(String(120), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class EmploymentOpportunity(Base):
    __tablename__ = "employment_opportunities"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False, index=True)
    organization_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=False)
    opportunity_type = Column(String(60), default="internship", nullable=False, index=True)
    required_skills = Column(JSON, default=list, nullable=False)
    preferred_skills = Column(JSON, default=list, nullable=False)
    education_requirement = Column(String(100), default="Any", nullable=False)
    experience_requirement = Column(String(100), default="Fresher", nullable=False)
    location = Column(String(150), default="Remote", nullable=False)
    is_remote = Column(Boolean, default=True, nullable=False)
    compensation_text = Column(String(150), nullable=True)
    application_deadline = Column(DateTime(timezone=True), nullable=True)
    external_apply_url = Column(String(500), nullable=True)
    source_name = Column(String(120), default="SkillGen Verified Organization", nullable=False)
    is_demonstration = Column(Boolean, default=False, nullable=False)
    last_verified_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class SavedOpportunity(Base):
    __tablename__ = "saved_opportunities"
    __table_args__ = (UniqueConstraint("opportunity_id", "student_user_id", name="uq_saved_opp_student"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    opportunity_id = Column(String(36), ForeignKey("employment_opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class OpportunityApplication(Base):
    __tablename__ = "opportunity_applications"
    __table_args__ = (UniqueConstraint("opportunity_id", "student_user_id", name="uq_opp_student_application"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    opportunity_id = Column(String(36), ForeignKey("employment_opportunities.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    cv_id = Column(String(36), ForeignKey("student_cvs.id", ondelete="SET NULL"), nullable=True)
    cover_note = Column(Text, nullable=True)
    status = Column(String(32), default="applied", nullable=False, index=True)
    applied_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)


class CareerRoadmap(Base):
    __tablename__ = "career_roadmaps"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    target_role = Column(String(200), nullable=False)
    opportunity_id = Column(String(36), ForeignKey("employment_opportunities.id", ondelete="SET NULL"), nullable=True)
    readiness_score = Column(Float, default=0.0, nullable=False)
    steps = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
