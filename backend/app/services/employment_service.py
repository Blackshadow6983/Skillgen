from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy.orm import Session

from app.models.phase5 import EmploymentOpportunity


DEFAULT_MATCH_WEIGHTS = {
    "required_skills": 0.35,
    "education": 0.20,
    "experience": 0.20,
    "preferred_skills": 0.10,
    "career_interest": 0.10,
    "location": 0.05,
}

EDUCATION_RANKS = {
    "any": 0,
    "10th pass": 1,
    "11th / 12th": 2,
    "diploma": 3,
    "undergraduate": 4,
    "graduate": 5,
    "postgraduate": 6,
}


def _edu_rank(level: Optional[str]) -> int:
    val = (level or "any").strip().lower()
    for k, r in EDUCATION_RANKS.items():
        if k in val:
            return r
    return 4  # default undergrad-equivalent if unspecified


def compute_opportunity_match(
    opp: EmploymentOpportunity,
    student_skills: list[str],
    student_education: str,
    project_count: int,
    work_exp_count: int,
    career_interests_text: str = "",
    preferred_location: str = "",
    weights: Optional[dict[str, float]] = None,
) -> dict:
    w = weights or DEFAULT_MATCH_WEIGHTS
    stu_set = {s.strip().lower() for s in student_skills if s}

    req = opp.required_skills or []
    pref = opp.preferred_skills or []
    matching_req = [s for s in req if s.lower() in stu_set]
    missing_req = [s for s in req if s.lower() not in stu_set]
    matching_pref = [s for s in pref if s.lower() in stu_set]

    # Eligibility check separate from score
    req_edu = opp.education_requirement or "Any"
    is_eligible = True
    eligibility_reason = "Meets stated education criteria"
    if req_edu.lower() != "any" and _edu_rank(student_education) < _edu_rank(req_edu):
        is_eligible = False
        eligibility_reason = f"Requires {req_edu} (current: {student_education or 'Not specified'})"

    req_score = (len(matching_req) / max(1, len(req))) * 100.0 if req else 80.0
    pref_score = (len(matching_pref) / max(1, len(pref))) * 100.0 if pref else 60.0
    edu_score = 100.0 if is_eligible else 20.0
    exp_score = min(100.0, (work_exp_count * 45.0) + (project_count * 25.0))
    interest_score = 100.0 if (opp.opportunity_type in career_interests_text.lower() or any(t.lower() in career_interests_text.lower() for t in req)) else 50.0
    loc_score = 100.0 if (opp.is_remote or not preferred_location or preferred_location.lower() in (opp.location or "").lower()) else 40.0

    total = round(
        req_score * w["required_skills"]
        + edu_score * w["education"]
        + exp_score * w["experience"]
        + pref_score * w["preferred_skills"]
        + interest_score * w["career_interest"]
        + loc_score * w["location"],
        1,
    )

    why = []
    if matching_req:
        why.append(f"Matches {len(matching_req)}/{len(req)} required skills ({', '.join(matching_req)})")
    if work_exp_count > 0 or project_count > 0:
        why.append(f"Backed by {project_count} approved project(s) and {work_exp_count} verified experience(s)")
    if opp.is_remote:
        why.append("Remote-accessible")

    return {
        "match_percentage": min(100.0, total),
        "is_eligible": is_eligible,
        "eligibility_status": "Eligible" if is_eligible else f"Ineligible: {eligibility_reason}",
        "matching_skills": matching_req + matching_pref,
        "missing_skills": missing_req,
        "recommended_preparation": (
            f"Build skills in {', '.join(missing_req)} via SkillGen courses & projects."
            if missing_req
            else "You satisfy all listed skill requirements; review your CV before applying."
        ),
        "why_recommended": " • ".join(why) or "Aligned with entry-level readiness criteria",
        "scoring_breakdown": {
            "required_skills_weight": w["required_skills"],
            "education_weight": w["education"],
            "experience_weight": w["experience"],
            "preferred_skills_weight": w["preferred_skills"],
            "career_interest_weight": w["career_interest"],
            "location_weight": w["location"],
        },
        "advisory_note": "Match percentage reflects profile alignment only and is not a guarantee of selection.",
    }


def seed_demo_opportunities(db: Session) -> None:
    if db.query(EmploymentOpportunity).count() > 0:
        return
    now = datetime.now(timezone.utc)
    demos = [
        {
            "title": "Junior Web Developer Internship (Demo)",
            "organization_name": "SkillGen Partner Demo Lab",
            "description": "Assist with responsive React components, REST API integration, and UI accessibility checks.",
            "opportunity_type": "internship",
            "required_skills": ["HTML", "CSS", "JavaScript", "React"],
            "preferred_skills": ["TypeScript", "REST APIs"],
            "education_requirement": "Undergraduate",
            "experience_requirement": "0-1 years / 1+ project",
            "location": "Remote",
            "is_remote": True,
            "compensation_text": "INR 12,000/month stipend (Demo)",
            "application_deadline": now + timedelta(days=30),
            "external_apply_url": "https://example.org/careers/web-intern-demo",
            "source_name": "SkillGen Demonstration Portal",
            "is_demonstration": True,
            "last_verified_at": now,
        },
        {
            "title": "Associate Python & API Engineer (Demo)",
            "organization_name": "CloudScale Demo Systems",
            "description": "Build and test FastAPI microservices, write unit tests, and maintain SQL schemas.",
            "opportunity_type": "entry_level",
            "required_skills": ["Python", "SQL", "REST APIs"],
            "preferred_skills": ["FastAPI", "Docker"],
            "education_requirement": "Undergraduate",
            "experience_requirement": "Fresher",
            "location": "Bengaluru / Hybrid",
            "is_remote": False,
            "compensation_text": "INR 5.5 LPA (Demo)",
            "application_deadline": now + timedelta(days=25),
            "external_apply_url": "https://example.org/careers/python-entry-demo",
            "source_name": "SkillGen Demonstration Portal",
            "is_demonstration": True,
            "last_verified_at": now,
        },
        {
            "title": "National Digital Skills Apprenticeship (Demo)",
            "organization_name": "Public Digital Mission Portal",
            "description": "Structured 6-month apprenticeship supporting public data cleaning, documentation, and citizen web portals.",
            "opportunity_type": "government",
            "required_skills": ["Python", "SQL", "Documentation"],
            "preferred_skills": ["Excel"],
            "education_requirement": "Diploma",
            "experience_requirement": "Fresher",
            "location": "New Delhi / Remote",
            "is_remote": True,
            "compensation_text": "Government Apprenticeship Stipend (Demo)",
            "application_deadline": now + timedelta(days=45),
            "external_apply_url": "https://example.gov/apprenticeship-demo",
            "source_name": "Public Government Portal (Demo)",
            "is_demonstration": True,
            "last_verified_at": now,
        },
    ]
    for d in demos:
        db.add(EmploymentOpportunity(**d))
    db.commit()
