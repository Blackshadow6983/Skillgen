import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, Integer, ForeignKey, Text, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class Community(Base):
    __tablename__ = "communities"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    name = Column(String(150), unique=True, nullable=False)
    slug = Column(String(150), unique=True, index=True, nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(100), nullable=False)  # Technology, Engineering, Creative, Gaming, Business
    logo_url = Column(String(500), nullable=True)
    banner_url = Column(String(500), nullable=True)
    member_count = Column(Integer, default=1, nullable=False)
    is_official = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    members = relationship("CommunityMember", back_populates="community", cascade="all, delete-orphan")
    channels = relationship("CommunityChannel", back_populates="community", cascade="all, delete-orphan")
    posts = relationship("CommunityPost", back_populates="community", cascade="all, delete-orphan")


class CommunityMember(Base):
    __tablename__ = "community_members"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    community_id = Column(String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    role = Column(String(50), default="Member", nullable=False)  # Owner, Admin, Moderator, Mentor, Member, Newcomer
    joined_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    community = relationship("Community", back_populates="members")
    user = relationship("User", back_populates="community_memberships")

    __table_args__ = (
        UniqueConstraint('community_id', 'user_id', name='uix_community_member'),
    )


class CommunityChannel(Base):
    __tablename__ = "community_channels"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    community_id = Column(String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(100), nullable=False)  # general, announcements, doubts, resources, project-discussion, tech-stack
    channel_type = Column(String(50), default="text", nullable=False)
    description = Column(String(255), nullable=True)
    is_private = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    community = relationship("Community", back_populates="channels")
    messages = relationship("CommunityMessage", back_populates="channel", cascade="all, delete-orphan")

    __table_args__ = (
        UniqueConstraint('community_id', 'name', name='uix_community_channel_name'),
    )


class CommunityMessage(Base):
    __tablename__ = "community_messages"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    channel_id = Column(String(36), ForeignKey("community_channels.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    parent_id = Column(String(36), ForeignKey("community_messages.id", ondelete="SET NULL"), nullable=True)
    message_text = Column(Text, nullable=False)
    code_snippet = Column(Text, nullable=True)
    code_language = Column(String(50), nullable=True)
    attachments = Column(JSON, default=list, nullable=False)
    reactions = Column(JSON, default=dict, nullable=False)  # {"thumbs_up": [user_id, ...], "heart": [...]}
    is_pinned = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    channel = relationship("CommunityChannel", back_populates="messages")
    user = relationship("User", back_populates="messages")
    replies = relationship("CommunityMessage", remote_side=[id])


class CommunityPost(Base):
    __tablename__ = "community_posts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    community_id = Column(String(36), ForeignKey("communities.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String(100), default="Question")  # Question, Discussion, Guide, Resource
    tags = Column(JSON, default=list, nullable=False)
    upvotes = Column(Integer, default=0, nullable=False)
    is_solved = Column(Boolean, default=False, nullable=False)
    best_answer_id = Column(String(36), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    community = relationship("Community", back_populates="posts")
    user = relationship("User", back_populates="posts")
    comments = relationship("CommunityComment", back_populates="post", cascade="all, delete-orphan")


class CommunityComment(Base):
    __tablename__ = "community_comments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    post_id = Column(String(36), ForeignKey("community_posts.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    content = Column(Text, nullable=False)
    upvotes = Column(Integer, default=0, nullable=False)
    is_best_answer = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    post = relationship("CommunityPost", back_populates="comments")
    user = relationship("User", back_populates="comments")


class MentorshipProfile(Base):
    __tablename__ = "mentorship_profiles"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    headline = Column(String(200), nullable=False)
    expertise = Column(JSON, default=list, nullable=False)  # ["Cloud Architecture", "FastAPI", "DevOps"]
    experience_years = Column(Integer, default=2)
    linkedin_url = Column(String(500), nullable=True)
    github_url = Column(String(500), nullable=True)
    available_slots = Column(Integer, default=3)
    is_verified = Column(Boolean, default=False, nullable=False)
    rating = Column(String(20), default="4.9")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="mentor_profile")
    requests = relationship("MentorshipRequest", foreign_keys="MentorshipRequest.mentor_id", cascade="all, delete-orphan")


class MentorshipRequest(Base):
    __tablename__ = "mentorship_requests"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    mentor_id = Column(String(36), ForeignKey("mentorship_profiles.id", ondelete="CASCADE"), nullable=False)
    student_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    topic = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(String(50), default="pending", nullable=False)  # pending, accepted, rejected, completed
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    mentor = relationship("MentorshipProfile", back_populates="requests")
    student = relationship("User", foreign_keys=[student_id])
