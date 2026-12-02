import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, Integer, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)
    is_new_user = Column(Boolean, default=True, nullable=False)
    is_onboarded = Column(Boolean, default=False, nullable=False)
    primary_purpose = Column(String(100), nullable=True)
    role = Column(String(50), default="student", nullable=False)  # student, mentor, admin
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    # Relationships
    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    education = relationship("UserEducation", back_populates="user", uselist=False, cascade="all, delete-orphan")
    purposes = relationship("UserPurpose", back_populates="user", cascade="all, delete-orphan")
    subject_interests = relationship("UserSubjectInterest", back_populates="user", cascade="all, delete-orphan")
    career_assessments = relationship("CareerAssessment", back_populates="user", cascade="all, delete-orphan")
    career_recommendations = relationship("CareerRecommendation", back_populates="user", cascade="all, delete-orphan")
    saved_careers = relationship("UserSavedCareer", back_populates="user", cascade="all, delete-orphan")
    saved_courses = relationship("UserSavedCourse", back_populates="user", cascade="all, delete-orphan")
    community_memberships = relationship("CommunityMember", back_populates="user", cascade="all, delete-orphan")
    messages = relationship("CommunityMessage", back_populates="user")
    posts = relationship("CommunityPost", back_populates="user")
    comments = relationship("CommunityComment", back_populates="user")
    mentor_profile = relationship("MentorshipProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    github_account = relationship("GithubAccount", back_populates="user", uselist=False, cascade="all, delete-orphan")
    deployments = relationship("Deployment", back_populates="user", cascade="all, delete-orphan")
    organization = relationship("Organization", back_populates="user", uselist=False, cascade="all, delete-orphan")
    institute = relationship("Institute", back_populates="user", uselist=False, cascade="all, delete-orphan")
    assigned_roles = relationship("UserRole", back_populates="user", cascade="all, delete-orphan")


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    full_name = Column(String(150), nullable=False)
    phone_number = Column(Text, nullable=True)  # Encrypted at rest (AES-256-GCM)
    date_of_birth = Column(Text, nullable=True)  # Encrypted at rest (AES-256-GCM)
    address = Column(Text, nullable=True)  # Encrypted at rest (AES-256-GCM)
    avatar_url = Column(String(500), nullable=True)
    bio = Column(Text, nullable=True)
    reputation_points = Column(Integer, default=10, nullable=False)
    reputation_level = Column(String(50), default="Newcomer", nullable=False)  # Newcomer, Active Member, Contributor, Mentor, Community Leader
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="profile")


class UserEducation(Base):
    __tablename__ = "user_education"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    current_education = Column(String(100), nullable=False)  # Below 10th, 10th Pass, 11th / 12th, Diploma, Undergraduate, etc.
    institution_name = Column(String(200), nullable=True)
    current_course_branch = Column(String(150), nullable=True)
    current_year_semester = Column(String(50), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="education")


class UserPurpose(Base):
    __tablename__ = "user_purposes"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    purpose = Column(String(100), nullable=False)  # Upgrading my skills, Career guidance, etc.
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="purposes")


class EmailVerification(Base):
    __tablename__ = "email_verifications"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), index=True, nullable=False)
    otp_hash = Column(String(255), nullable=False)
    attempts = Column(Integer, default=0, nullable=False)
    max_attempts = Column(Integer, default=5, nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    email = Column(String(255), index=True, nullable=False)
    token_hash = Column(String(255), nullable=False)
    is_used = Column(Boolean, default=False, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class UserRole(Base):
    __tablename__ = "user_roles"
    __table_args__ = (UniqueConstraint("user_id", "role", name="uq_user_role"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(50), nullable=False, index=True)  # student, content_creator, organization, institute, trainer, mentor, admin
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="assigned_roles")


def get_effective_roles(user: User) -> list[str]:
    """Return deduplicated list of all roles held by a user (primary role + additional UserRole rows)."""
    roles: list[str] = []
    if user.role:
        roles.append(user.role)
    for ur in (getattr(user, "assigned_roles", None) or []):
        if ur.role and ur.role not in roles:
            roles.append(ur.role)
    return roles
