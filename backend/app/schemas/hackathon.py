from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel

class HackathonTeamOut(BaseModel):
    id: str
    team_name: str
    description: str
    roles_needed: List[str]
    contact_info: str
    leader_name: str
    created_at: datetime

class HackathonOut(BaseModel):
    id: str
    title: str
    organizer: str
    description: str
    logo_url: Optional[str] = None
    banner_url: Optional[str] = None
    official_url: str
    status: str
    mode: str
    location: str
    start_date: datetime
    end_date: datetime
    registration_deadline: datetime
    eligibility: str
    prize_pool: str
    category: str
    tags: List[str]
    teams: List[HackathonTeamOut] = []

    class Config:
        from_attributes = True

class CreateTeamRequest(BaseModel):
    hackathon_id: str
    team_name: str
    description: str
    roles_needed: List[str]
    contact_info: str
