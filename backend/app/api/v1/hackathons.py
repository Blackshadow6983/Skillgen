from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.user import User
from app.models.hackathon import Hackathon, HackathonTeam
from app.schemas.hackathon import HackathonOut, HackathonTeamOut, CreateTeamRequest
from app.api.deps import get_current_user

router = APIRouter()

def build_hackathon_out(h: Hackathon) -> HackathonOut:
    teams_out = [
        HackathonTeamOut(
            id=t.id,
            team_name=t.team_name,
            description=t.description,
            roles_needed=t.roles_needed or [],
            contact_info=t.contact_info,
            leader_name=t.leader.profile.full_name if (t.leader and t.leader.profile) else "Team Lead",
            created_at=t.created_at
        )
        for t in h.teams
    ]
    return HackathonOut(
        id=h.id,
        title=h.title,
        organizer=h.organizer,
        description=h.description,
        logo_url=h.logo_url,
        banner_url=h.banner_url,
        official_url=h.official_url,
        status=h.status,
        mode=h.mode,
        location=h.location,
        start_date=h.start_date,
        end_date=h.end_date,
        registration_deadline=h.registration_deadline,
        eligibility=h.eligibility,
        prize_pool=h.prize_pool,
        category=h.category,
        tags=h.tags or [],
        teams=teams_out
    )

@router.get("/list", response_model=List[HackathonOut])
def list_hackathons(
    status: Optional[str] = Query(None),
    mode: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    """List hackathons with multi-attribute filtering."""
    query = db.query(Hackathon)
    if status:
        query = query.filter(Hackathon.status == status)
    if mode:
        query = query.filter(Hackathon.mode == mode)
    if category:
        query = query.filter(Hackathon.category == category)
    if search:
        s_fmt = f"%{search.lower()}%"
        query = query.filter(
            (Hackathon.title.ilike(s_fmt)) |
            (Hackathon.organizer.ilike(s_fmt)) |
            (Hackathon.description.ilike(s_fmt))
        )

    hackathons = query.order_by(Hackathon.start_date.asc()).all()
    return [build_hackathon_out(h) for h in hackathons]

@router.get("/{hackathon_id}", response_model=HackathonOut)
def get_hackathon_detail(hackathon_id: str, db: Session = Depends(get_db)):
    """Get hackathon details and open teams seeking members."""
    h = db.query(Hackathon).filter(Hackathon.id == hackathon_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Hackathon not found.")
    return build_hackathon_out(h)

@router.post("/teams", response_model=HackathonTeamOut)
def create_hackathon_team(
    data: CreateTeamRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Register an open team looking for members for a hackathon."""
    hackathon = db.query(Hackathon).filter(Hackathon.id == data.hackathon_id).first()
    if not hackathon:
        raise HTTPException(status_code=404, detail="Hackathon not found.")

    team = HackathonTeam(
        hackathon_id=data.hackathon_id,
        leader_id=current_user.id,
        team_name=data.team_name,
        description=data.description,
        roles_needed=data.roles_needed,
        contact_info=data.contact_info
    )
    db.add(team)
    if current_user.profile:
        current_user.profile.reputation_points += 10
    db.commit()
    db.refresh(team)

    lead_name = current_user.profile.full_name if current_user.profile else "Team Lead"
    return HackathonTeamOut(
        id=team.id,
        team_name=team.team_name,
        description=team.description,
        roles_needed=team.roles_needed,
        contact_info=team.contact_info,
        leader_name=lead_name,
        created_at=team.created_at
    )
