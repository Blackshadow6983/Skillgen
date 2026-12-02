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


class InstituteProgramme(Base):
    __tablename__ = "institute_programmes"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False, index=True)
    code = Column(String(50), nullable=True)
    description = Column(Text, nullable=True)
    duration_weeks = Column(Integer, default=12, nullable=False)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    eligibility = Column(Text, nullable=True)
    objectives = Column(JSON, default=list, nullable=False)
    skills_covered = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="active", nullable=False, index=True)  # draft, active, archived
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    institute = relationship("Institute", backref="programmes")
    batches = relationship("InstituteBatch", back_populates="programme", cascade="all, delete-orphan")
    courses = relationship("ProgrammeCourse", back_populates="programme", cascade="all, delete-orphan")


class ProgrammeCourse(Base):
    __tablename__ = "programme_courses"
    __table_args__ = (UniqueConstraint("programme_id", "course_id", name="uq_programme_course"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    course_id = Column(String(36), ForeignKey("learning_courses.id", ondelete="CASCADE"), nullable=False, index=True)
    order_index = Column(Integer, default=0, nullable=False)
    is_mandatory = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    programme = relationship("InstituteProgramme", back_populates="courses")


class InstituteBatch(Base):
    __tablename__ = "institute_batches"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_name = Column(String(150), nullable=False)
    batch_code = Column(String(50), nullable=True)
    schedule_info = Column(String(255), nullable=True)
    max_capacity = Column(Integer, default=60, nullable=False)
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    status = Column(String(32), default="active", nullable=False, index=True)  # active, completed, archived
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    programme = relationship("InstituteProgramme", back_populates="batches")
    enrollments = relationship("BatchEnrollment", back_populates="batch", cascade="all, delete-orphan")


class BatchEnrollment(Base):
    __tablename__ = "batch_enrollments"
    __table_args__ = (UniqueConstraint("batch_id", "student_user_id", name="uq_batch_student_enrollment"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    roll_number = Column(String(64), nullable=True)
    status = Column(String(32), default="active", nullable=False, index=True)  # active, transferred, completed, dropped
    consent_granted = Column(Boolean, default=True, nullable=False)
    consent_granted_at = Column(DateTime(timezone=True), default=utc_now, nullable=True)
    enrolled_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    batch = relationship("InstituteBatch", back_populates="enrollments")


class InstituteTrainer(Base):
    __tablename__ = "institute_trainers"
    __table_args__ = (UniqueConstraint("institute_id", "email", name="uq_institute_trainer_email"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    email = Column(String(255), nullable=False, index=True)
    full_name = Column(String(150), nullable=False)
    specialization = Column(String(200), nullable=True)
    bio = Column(Text, nullable=True)
    status = Column(String(32), default="active", nullable=False)  # invited, active, inactive
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    assignments = relationship("TrainerAssignment", back_populates="trainer", cascade="all, delete-orphan")


class TrainerAssignment(Base):
    __tablename__ = "trainer_assignments"
    __table_args__ = (UniqueConstraint("trainer_id", "batch_id", name="uq_trainer_batch_assignment"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    trainer_id = Column(String(36), ForeignKey("institute_trainers.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    role_label = Column(String(80), default="Lead Trainer", nullable=False)
    assigned_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    trainer = relationship("InstituteTrainer", back_populates="assignments")


class InstituteInvitation(Base):
    __tablename__ = "institute_invitations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="SET NULL"), nullable=True, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="SET NULL"), nullable=True, index=True)
    invitee_email = Column(String(255), nullable=False, index=True)
    invitee_role = Column(String(32), default="student", nullable=False)  # student, trainer
    invite_token = Column(String(96), unique=True, nullable=False, index=True)
    roll_number = Column(String(64), nullable=True)
    message = Column(Text, nullable=True)
    status = Column(String(32), default="pending", nullable=False, index=True)  # pending, accepted, declined, expired, revoked
    consent_text = Column(Text, nullable=True)
    invited_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    accepted_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    responded_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class AttendanceSession(Base):
    __tablename__ = "attendance_sessions"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    created_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    session_title = Column(String(200), nullable=False)
    session_date = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    qr_token = Column(String(128), unique=True, nullable=False, index=True)
    token_expires_at = Column(DateTime(timezone=True), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    records = relationship("AttendanceRecord", back_populates="session", cascade="all, delete-orphan")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (UniqueConstraint("session_id", "student_user_id", name="uq_attendance_session_student"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    session_id = Column(String(36), ForeignKey("attendance_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(32), default="present", nullable=False)  # present, late, absent, excused
    marked_via = Column(String(32), default="qr", nullable=False)  # qr, manual
    marked_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    marked_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    notes = Column(Text, nullable=True)

    session = relationship("AttendanceSession", back_populates="records")
    audit_logs = relationship("AttendanceAuditLog", back_populates="record", cascade="all, delete-orphan")


class AttendanceAuditLog(Base):
    __tablename__ = "attendance_audit_logs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    attendance_record_id = Column(String(36), ForeignKey("attendance_records.id", ondelete="CASCADE"), nullable=False, index=True)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    actor_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    previous_status = Column(String(32), nullable=True)
    new_status = Column(String(32), nullable=False)
    reason = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    record = relationship("AttendanceRecord", back_populates="audit_logs")


class StudentSkill(Base):
    __tablename__ = "student_skills"
    __table_args__ = (UniqueConstraint("student_user_id", "skill_name", name="uq_student_skill_name"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    skill_name = Column(String(120), nullable=False, index=True)
    category = Column(String(80), default="Technical", nullable=False)
    proficiency_level = Column(String(32), default="Beginner", nullable=False)  # Beginner, Basic, Intermediate, Advanced, Expert
    score = Column(Float, default=0.0, nullable=False)
    verification_status = Column(String(32), default="evidence_backed", nullable=False)  # unverified, evidence_backed, trainer_verified, institute_verified
    verified_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    evidence_count = Column(Integer, default=0, nullable=False)
    last_assessed_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    evidence_items = relationship("SkillEvidence", back_populates="student_skill", cascade="all, delete-orphan")
    history_items = relationship("SkillAssessmentHistory", back_populates="student_skill", cascade="all, delete-orphan")
    correction_requests = relationship("SkillCorrectionRequest", back_populates="student_skill", cascade="all, delete-orphan")


class SkillEvidence(Base):
    __tablename__ = "skill_evidence"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_skill_id = Column(String(36), ForeignKey("student_skills.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    source_type = Column(String(50), nullable=False)  # course_completion, quiz_attempt, institute_assessment, certificate, trainer_evaluation, project
    source_id = Column(String(64), nullable=False)
    source_title = Column(String(255), nullable=False)
    score_awarded = Column(Float, nullable=True)
    weight = Column(Float, default=1.0, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    verified_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    student_skill = relationship("StudentSkill", back_populates="evidence_items")


class SkillAssessmentHistory(Base):
    __tablename__ = "skill_assessment_history"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_skill_id = Column(String(36), ForeignKey("student_skills.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    previous_level = Column(String(32), nullable=True)
    new_level = Column(String(32), nullable=False)
    previous_score = Column(Float, nullable=True)
    new_score = Column(Float, nullable=False)
    trigger_source = Column(String(120), nullable=False)
    notes = Column(Text, nullable=True)
    assessed_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    student_skill = relationship("StudentSkill", back_populates="history_items")


class SkillCorrectionRequest(Base):
    __tablename__ = "skill_correction_requests"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    student_skill_id = Column(String(36), ForeignKey("student_skills.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    requested_level = Column(String(32), nullable=False)
    reason = Column(Text, nullable=False)
    supporting_url = Column(String(500), nullable=True)
    status = Column(String(32), default="pending", nullable=False, index=True)  # pending, approved, rejected
    reviewed_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    review_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)

    student_skill = relationship("StudentSkill", back_populates="correction_requests")


class InstituteAssessment(Base):
    __tablename__ = "institute_assessments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="SET NULL"), nullable=True, index=True)
    quiz_id = Column(String(36), ForeignKey("quizzes.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(200), nullable=False)
    assessment_type = Column(String(32), default="practical", nullable=False)  # quiz, practical, project, exam
    description = Column(Text, nullable=True)
    skills_evaluated = Column(JSON, default=list, nullable=False)
    max_score = Column(Float, default=100.0, nullable=False)
    passing_score = Column(Float, default=60.0, nullable=False)
    due_date = Column(DateTime(timezone=True), nullable=True)
    is_published = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    submissions = relationship("AssessmentSubmission", back_populates="assessment", cascade="all, delete-orphan")


class AssessmentSubmission(Base):
    __tablename__ = "assessment_submissions"
    __table_args__ = (UniqueConstraint("assessment_id", "student_user_id", name="uq_assessment_student_submission"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    assessment_id = Column(String(36), ForeignKey("institute_assessments.id", ondelete="CASCADE"), nullable=False, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    quiz_attempt_id = Column(String(36), ForeignKey("quiz_attempts.id", ondelete="SET NULL"), nullable=True)
    submission_url = Column(String(500), nullable=True)
    submission_notes = Column(Text, nullable=True)
    score = Column(Float, nullable=True)
    feedback = Column(Text, nullable=True)
    status = Column(String(32), default="submitted", nullable=False)  # submitted, graded, returned
    graded_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    submitted_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    graded_at = Column(DateTime(timezone=True), nullable=True)

    assessment = relationship("InstituteAssessment", back_populates="submissions")


class InstituteCertificate(Base):
    __tablename__ = "institute_certificates"
    __table_args__ = (UniqueConstraint("institute_id", "programme_id", "student_user_id", name="uq_institute_programme_student_cert"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    institute_id = Column(String(36), ForeignKey("institutes.id", ondelete="CASCADE"), nullable=False, index=True)
    programme_id = Column(String(36), ForeignKey("institute_programmes.id", ondelete="CASCADE"), nullable=False, index=True)
    batch_id = Column(String(36), ForeignKey("institute_batches.id", ondelete="SET NULL"), nullable=True, index=True)
    student_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    issued_by_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    certificate_title = Column(String(255), nullable=False)
    verification_code = Column(String(64), unique=True, nullable=False, index=True)
    skills_certified = Column(JSON, default=list, nullable=False)
    grade_or_score = Column(String(64), nullable=True)
    status = Column(String(32), default="active", nullable=False)  # active, revoked
    issued_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    revoke_reason = Column(Text, nullable=True)
