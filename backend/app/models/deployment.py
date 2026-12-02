import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, ForeignKey, Text, JSON, UniqueConstraint
from sqlalchemy.orm import relationship
from app.core.database import Base


def generate_uuid():
    return str(uuid.uuid4())


def utc_now():
    return datetime.now(timezone.utc)


class GithubAccount(Base):
    __tablename__ = "github_accounts"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    github_username = Column(String(100), nullable=False)
    avatar_url = Column(String(500), nullable=True)
    access_token_enc = Column(Text, nullable=False)  # AES-256-GCM encrypted token
    connected_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="github_account")


class HostingConnection(Base):
    __tablename__ = "hosting_connections"
    __table_args__ = (UniqueConstraint("user_id", "provider", name="uq_hosting_user_provider"),)

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    provider = Column(String(50), nullable=False)  # Vercel, Netlify, Render
    provider_username = Column(String(150), nullable=True)
    provider_team_id = Column(String(150), nullable=True)
    access_token_enc = Column(Text, nullable=False)  # AES-256-GCM encrypted token
    connected_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class Deployment(Base):
    __tablename__ = "deployments"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(String(36), nullable=True)  # Optional link to student_projects.id
    project_name = Column(String(150), nullable=False)
    repository_name = Column(String(200), nullable=False)
    branch = Column(String(100), default="main", nullable=False)
    framework = Column(String(100), default="React / Vite", nullable=False)
    provider = Column(String(50), default="Vercel", nullable=False)  # Vercel, Netlify, Render
    source_type = Column(String(30), default="github", nullable=False)  # github, files
    provider_deployment_id = Column(String(150), nullable=True, index=True)
    provider_project_id = Column(String(150), nullable=True)
    provider_inspector_url = Column(String(500), nullable=True)
    status = Column(String(50), default="Queued", nullable=False)  # Queued, Building, Deploying, Ready, Failed, Cancelled
    live_url = Column(String(500), nullable=True)
    error_message = Column(Text, nullable=True)
    build_settings = Column(JSON, default=dict, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="deployments")
    logs = relationship("DeploymentLog", back_populates="deployment", cascade="all, delete-orphan")


class DeploymentLog(Base):
    __tablename__ = "deployment_logs"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    deployment_id = Column(String(36), ForeignKey("deployments.id", ondelete="CASCADE"), nullable=False)
    log_text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    deployment = relationship("Deployment", back_populates="logs")
