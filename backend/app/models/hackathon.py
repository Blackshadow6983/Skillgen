import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, DateTime, Integer, ForeignKey, Text, JSON
from sqlalchemy.orm import relationship
from app.core.database import Base

def generate_uuid():
    return str(uuid.uuid4())

def utc_now():
    return datetime.now(timezone.utc)

class Hackathon(Base):
    __tablename__ = "hackathons"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    title = Column(String(200), nullable=False)
    organizer = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    logo_url = Column(String(500), nullable=True)
    banner_url = Column(String(500), nullable=True)
    official_url = Column(String(500), nullable=False)
    status = Column(String(50), default="upcoming", nullable=False)  # upcoming, ongoing, completed
    mode = Column(String(50), default="online", nullable=False)  # online, offline, hybrid
    location = Column(String(150), default="Global / Virtual")
    start_date = Column(DateTime(timezone=True), nullable=False)
    end_date = Column(DateTime(timezone=True), nullable=False)
    registration_deadline = Column(DateTime(timezone=True), nullable=False)
    eligibility = Column(String(150), default="Open to all students & developers")
    prize_pool = Column(String(100), default="$10,000 in Prizes")
    category = Column(String(100), default="Open Innovation")  # AI/ML, Web Development, Cybersecurity, College-level, National-level, International
    tags = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    teams = relationship("HackathonTeam", back_populates="hackathon", cascade="all, delete-orphan")


class HackathonTeam(Base):
    __tablename__ = "hackathon_teams"

    id = Column(String(36), primary_key=True, default=generate_uuid)
    hackathon_id = Column(String(36), ForeignKey("hackathons.id", ondelete="CASCADE"), nullable=False)
    leader_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    team_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=False)
    roles_needed = Column(JSON, default=list, nullable=False)  # ["Frontend Dev", "UI Designer", "ML Engineer"]
    contact_info = Column(String(200), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    hackathon = relationship("Hackathon", back_populates="teams")
    leader = relationship("User")
