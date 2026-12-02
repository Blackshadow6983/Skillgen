import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.core.database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


# ============================================================
# MODULE 1: PROJECT DEVELOPMENT STUDIO
# ============================================================

class ProjectTemplate(Base):
    __tablename__ = "project_templates"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    title = Column(String(200), nullable=False, index=True)
    slug = Column(String(220), unique=True, nullable=False, index=True)
    thumbnail_url = Column(String(500), nullable=True)
    description = Column(Text, nullable=False)
    category = Column(String(100), nullable=False, index=True)
    difficulty = Column(String(32), default="Beginner", nullable=False, index=True)  # Beginner, Intermediate, Advanced
    required_skills = Column(JSON, default=list, nullable=False)
    recommended_technologies = Column(JSON, default=list, nullable=False)
    estimated_hours = Column(Float, default=12.0, nullable=False)
    learning_objectives = Column(JSON, default=list, nullable=False)
    milestones_template = Column(JSON, default=list, nullable=False)
    deliverables = Column(JSON, default=list, nullable=False)
    evaluation_criteria = Column(JSON, default=list, nullable=False)
    resources = Column(JSON, default=list, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class StudentProject(Base):
    __tablename__ = "student_projects"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    template_id = Column(String(36), ForeignKey("project_templates.id", ondelete="SET NULL"), nullable=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(100), default="Web Development", nullable=False)
    difficulty = Column(String(32), default="Beginner", nullable=False)
    technologies = Column(JSON, default=list, nullable=False)
    skills_targeted = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="in_progress", nullable=False, index=True)  # in_progress, submitted, under_review, approved, needs_revision
    progress_percentage = Column(Float, default=0.0, nullable=False)
    notes = Column(Text, nullable=True)
    github_url = Column(String(500), nullable=True)
    live_url = Column(String(500), nullable=True)
    screenshots = Column(JSON, default=list, nullable=False)
    attached_files = Column(JSON, default=list, nullable=False)
    is_public_portfolio = Column(Boolean, default=False, nullable=False)
    evaluation_score = Column(Float, nullable=True)
    verification_status = Column(String(32), default="unverified", nullable=False)  # unverified, ai_checked, trainer_verified, institute_verified, company_verified
    reviewer_feedback = Column(Text, nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    milestones = relationship("ProjectMilestone", back_populates="project", cascade="all, delete-orphan")
    submissions = relationship("ProjectSubmission", back_populates="project", cascade="all, delete-orphan")
    reviews = relationship("ProjectReview", back_populates="project", cascade="all, delete-orphan")


class ProjectMilestone(Base):
    __tablename__ = "project_milestones"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_project_id = Column(String(36), ForeignKey("student_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    order_index = Column(Integer, default=0, nullable=False)
    is_completed = Column(Boolean, default=False, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    project = relationship("StudentProject", back_populates="milestones")


class ProjectSubmission(Base):
    __tablename__ = "project_submissions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_project_id = Column(String(36), ForeignKey("student_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, default=1, nullable=False)
    deliverable_notes = Column(Text, nullable=True)
    github_url = Column(String(500), nullable=True)
    live_url = Column(String(500), nullable=True)
    screenshots = Column(JSON, default=list, nullable=False)
    attached_files = Column(JSON, default=list, nullable=False)
    submitted_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    project = relationship("StudentProject", back_populates="submissions")


class ProjectReview(Base):
    __tablename__ = "project_reviews"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_project_id = Column(String(36), ForeignKey("student_projects.id", ondelete="CASCADE"), nullable=False, index=True)
    reviewer_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewer_type = Column(String(32), default="trainer", nullable=False)  # automated, trainer, institute, organization
    functionality_score = Column(Float, default=0.0, nullable=False)
    code_quality_score = Column(Float, default=0.0, nullable=False)
    design_score = Column(Float, default=0.0, nullable=False)
    documentation_score = Column(Float, default=0.0, nullable=False)
    overall_score = Column(Float, default=0.0, nullable=False)
    feedback = Column(Text, nullable=True)
    suggestions = Column(Text, nullable=True)
    decision = Column(String(32), default="advisory", nullable=False)  # approved, needs_revision, advisory
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    project = relationship("StudentProject", back_populates="reviews")


class ProjectAiUsage(Base):
    __tablename__ = "project_ai_usage"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_project_id = Column(String(36), ForeignKey("student_projects.id", ondelete="SET NULL"), nullable=True)
    assistant_mode = Column(String(32), default="explain", nullable=False)
    prompt_summary = Column(String(255), nullable=True)
    usage_date = Column(String(10), nullable=False, index=True)  # YYYY-MM-DD
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


# ============================================================
# MODULE 2, 3 & 4: ORGANIZATION MICRO-INTERNSHIPS & WORK EXP
# ============================================================

class MicroAssignment(Base):
    __tablename__ = "micro_assignments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False, index=True)
    description = Column(Text, nullable=False)
    category = Column(String(100), default="Software Development", nullable=False, index=True)
    required_skills = Column(JSON, default=list, nullable=False)
    required_education = Column(String(100), default="Any", nullable=False)
    difficulty = Column(String(32), default="Beginner", nullable=False)
    positions_available = Column(Integer, default=1, nullable=False)
    estimated_workload = Column(String(120), default="5-10 hrs/week", nullable=False)
    expected_hours_per_week = Column(Integer, default=10, nullable=False)
    duration_weeks = Column(Integer, default=2, nullable=False)
    start_date = Column(DateTime(timezone=True), nullable=True)
    deadline = Column(DateTime(timezone=True), nullable=True)
    application_deadline = Column(DateTime(timezone=True), nullable=True)
    location = Column(String(150), default="Remote", nullable=False)
    is_remote = Column(Boolean, default=True, nullable=False)
    compensation_type = Column(String(32), default="stipend", nullable=False)  # paid, unpaid, stipend, fixed
    compensation_amount = Column(String(120), nullable=True)
    educational_value = Column(Text, nullable=True)
    deliverables = Column(JSON, default=list, nullable=False)
    evaluation_criteria = Column(JSON, default=list, nullable=False)
    required_documents = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="open", nullable=False, index=True)  # draft, open, in_progress, closed, suspended
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    organization = relationship("Organization", backref="micro_assignments")
    applications = relationship("AssignmentApplication", back_populates="assignment", cascade="all, delete-orphan")


class AssignmentApplication(Base):
    __tablename__ = "assignment_applications"
    __table_args__ = (UniqueConstraint("assignment_id", "student_user_id", name="uq_assignment_student_application"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    statement = Column(Text, nullable=False)
    relevant_skills = Column(JSON, default=list, nullable=False)
    relevant_projects = Column(JSON, default=list, nullable=False)
    education_summary = Column(String(255), nullable=True)
    portfolio_url = Column(String(500), nullable=True)
    certificates_summary = Column(JSON, default=list, nullable=False)
    match_score = Column(Float, default=0.0, nullable=False)
    status = Column(String(32), default="applied", nullable=False, index=True)  # applied, under_review, shortlisted, selected, rejected, withdrawn
    reviewer_notes = Column(Text, nullable=True)
    applied_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    assignment = relationship("MicroAssignment", back_populates="applications")


class SavedAssignment(Base):
    __tablename__ = "saved_assignments"
    __table_args__ = (UniqueConstraint("assignment_id", "student_user_id", name="uq_saved_assignment_student"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class AssignmentWorkspace(Base):
    __tablename__ = "assignment_workspaces"
    __table_args__ = (UniqueConstraint("assignment_id", "student_user_id", name="uq_workspace_assignment_student"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    supervisor_name = Column(String(150), nullable=True)
    supervisor_email = Column(String(255), nullable=True)
    instructions = Column(Text, nullable=True)
    task_checklist = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="active", nullable=False, index=True)  # active, submitted, revision_requested, approved, rejected, completed
    started_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    submissions = relationship("AssignmentSubmission", back_populates="workspace", cascade="all, delete-orphan")


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    workspace_id = Column(String(36), ForeignKey("assignment_workspaces.id", ondelete="CASCADE"), nullable=False, index=True)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, default=1, nullable=False)
    submission_notes = Column(Text, nullable=True)
    github_url = Column(String(500), nullable=True)
    attachment_urls = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="submitted", nullable=False)  # submitted, approved, revision_requested, rejected
    performance_score = Column(Float, nullable=True)
    review_feedback = Column(Text, nullable=True)
    reviewed_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    submitted_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    workspace = relationship("AssignmentWorkspace", back_populates="submissions")


class AssignmentMessage(Base):
    __tablename__ = "assignment_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    workspace_id = Column(String(36), ForeignKey("assignment_workspaces.id", ondelete="CASCADE"), nullable=True, index=True)
    sender_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    sender_role = Column(String(32), nullable=False)  # student, organization
    message_type = Column(String(32), default="question", nullable=False)  # question, reply, announcement, reminder, revision
    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class WorkExperienceRecord(Base):
    __tablename__ = "work_experience_records"
    __table_args__ = (UniqueConstraint("assignment_id", "student_user_id", name="uq_work_exp_assignment_student"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    student_name = Column(String(200), nullable=False)
    organization_name = Column(String(200), nullable=False)
    assignment_title = Column(String(200), nullable=False)
    assignment_description = Column(Text, nullable=True)
    skills_demonstrated = Column(JSON, default=list, nullable=False)
    start_date = Column(DateTime(timezone=True), nullable=True)
    completion_date = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    working_hours = Column(Integer, nullable=True)
    compensation_type = Column(String(50), nullable=False)
    supervisor_name = Column(String(150), nullable=True)
    performance_score = Column(Float, nullable=True)
    performance_feedback = Column(Text, nullable=True)
    verification_status = Column(String(32), default="verified", nullable=False)
    certificate_code = Column(String(64), unique=True, nullable=True, index=True)
    certificate_issued_at = Column(DateTime(timezone=True), nullable=True)
    is_public = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class OrganizationReport(Base):
    __tablename__ = "organization_reports"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    reporter_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    organization_id = Column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False, index=True)
    assignment_id = Column(String(36), ForeignKey("micro_assignments.id", ondelete="SET NULL"), nullable=True, index=True)
    reason_category = Column(String(80), nullable=False)  # fake_org, misleading, exploitative_unpaid, fraudulent_payment, inappropriate
    details = Column(Text, nullable=False)
    status = Column(String(32), default="open", nullable=False, index=True)  # open, investigating, resolved, dismissed
    admin_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
