import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


def generate_uuid():
    return str(uuid.uuid4())


def utc_now():
    return datetime.now(timezone.utc)


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    company_name = Column(String(200), nullable=False, index=True)
    industry = Column(String(120), nullable=True)
    website = Column(String(255), nullable=True)
    company_size = Column(String(80), nullable=True)
    description = Column(Text, nullable=True)
    contact_email = Column(String(255), nullable=True)
    location = Column(String(200), nullable=True)
    representative_name = Column(String(150), nullable=True)
    representative_role = Column(String(100), nullable=True)
    verification_doc_url = Column(String(500), nullable=True)
    is_verified = Column(Boolean, default=False, nullable=False)
    verification_status = Column(String(50), default="pending", nullable=False)  # pending, verified, rejected
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="organization")


class Institute(Base):
    __tablename__ = "institutes"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    institute_name = Column(String(200), nullable=False, index=True)
    institute_type = Column(String(100), default="College", nullable=False)  # College, University, Training Centre, School
    accreditation = Column(String(150), nullable=True)
    website = Column(String(255), nullable=True)
    city_state = Column(String(150), nullable=True)
    description = Column(Text, nullable=True)
    logo_url = Column(String(500), nullable=True)
    address = Column(Text, nullable=True)
    contact_email = Column(String(255), nullable=True)
    contact_phone = Column(String(64), nullable=True)
    infrastructure_info = Column(Text, nullable=True)
    is_verified = Column(Boolean, default=False, nullable=False)
    verification_status = Column(String(50), default="pending", nullable=False)  # pending, verified, rejected
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    user = relationship("User", back_populates="institute")
