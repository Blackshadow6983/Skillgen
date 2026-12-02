from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.core.cache import fast_cache
from app.models.user import User, UserEducation, UserProfile
from app.models.organization import Organization
from app.models.phase4 import StudentProject, WorkExperienceRecord
from app.models.phase5 import EmploymentOpportunity
from app.services.skill_service import record_skill_evidence

TEST_DB_URL = "sqlite:///./test_phase5_suite.db"
engine = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="module")
def db_session():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    fast_cache.clear()
    yield db
    db.close()
    app.dependency_overrides.clear()
    engine.dispose()


@pytest.fixture(scope="module")
def client(db_session):
    return TestClient(app)


def _make_user(db, email: str, full_name: str, role: str) -> tuple[User, dict]:
    u = User(
        email=email,
        hashed_password=hash_password("StrongPass123!"),
        role=role,
        is_verified=True,
        is_active=True,
        is_onboarded=True,
        is_new_user=False,
    )
    db.add(u)
    db.flush()
    db.add(UserProfile(user_id=u.id, full_name=full_name, bio="Aspiring full-stack engineer"))
    db.commit()
    db.refresh(u)
    token = create_access_token(subject=u.id)
    return u, {"Authorization": f"Bearer {token}"}


def test_phase5_cv_portfolio_and_employment_intelligence(client: TestClient, db_session):
    stu1, stu1_hdr = _make_user(db_session, "p5_stu1@skillgen.test", "Meera Nair", "student")
    stu2, stu2_hdr = _make_user(db_session, "p5_stu2@skillgen.test", "Karan Verma", "student")
    org_u, org_hdr = _make_user(db_session, "p5_org@skillgen.test", "Nova Tech HR", "organization")

    db_session.add(UserEducation(user_id=stu1.id, current_education="Undergraduate", institution_name="NIT Demo", current_course_branch="CSE"))
    org = Organization(user_id=org_u.id, company_name="Nova Tech", industry="AI", is_verified=True, verification_status="verified")
    db_session.add(org)
    db_session.flush()

    # Seed verified skill & approved project for stu1
    record_skill_evidence(
        db=db_session,
        student_user_id=stu1.id,
        skill_names=["Python", "React", "SQL"],
        source_type="quiz_attempt",
        source_id="q-p5-1",
        source_title="Web Stack Assessment",
        score_awarded=84.0,
        is_verified=True,
        verified_by_user_id=stu1.id,
    )
    db_session.add(
        StudentProject(
            student_user_id=stu1.id,
            title="SkillGen Budget Tracker",
            description="Built REST API and React UI",
            category="Web Development",
            difficulty="Beginner",
            technologies=["React", "FastAPI"],
            skills_targeted=["React", "Python"],
            status="approved",
            evaluation_score=88.0,
            verification_status="trainer_verified",
        )
    )
    db_session.commit()

    # ==========================================================
    # 1. AI CV BUILDER & SELECTABLE-TEXT PDF EXPORT
    # ==========================================================
    snap = client.get("/api/v1/career-tools/cvs/profile-snapshot", headers=stu1_hdr).json()
    assert snap["personal"]["full_name"] == "Meera Nair"
    assert len(snap["verified_skills"]) == 3
    assert len(snap["projects"]) == 1

    cv1 = client.post(
        "/api/v1/career-tools/cvs",
        json={"title": "Backend Engineer CV", "template_name": "Technical", "target_role": "Junior Python Developer"},
        headers=stu1_hdr,
    )
    assert cv1.status_code == 201
    cv1_id = cv1.json()["id"]

    # AI Summary & AI Improvement
    sum_res = client.post(f"/api/v1/career-tools/cvs/{cv1_id}/ai-summary?style=Technical", headers=stu1_hdr)
    assert sum_res.status_code == 200
    assert "Meera Nair" in sum_res.json()["summary"] or "Python" in sum_res.json()["summary"]

    imp_res = client.post(f"/api/v1/career-tools/cvs/{cv1_id}/ai-improve", headers=stu1_hdr)
    assert imp_res.status_code == 200
    assert "advisory_note" in imp_res.json()

    # Duplicate, set default, delete
    cv2 = client.post(f"/api/v1/career-tools/cvs/{cv1_id}/duplicate", headers=stu1_hdr).json()
    assert client.post(f"/api/v1/career-tools/cvs/{cv2['id']}/set-default", headers=stu1_hdr).status_code == 200
    assert client.delete(f"/api/v1/career-tools/cvs/{cv2['id']}", headers=stu1_hdr).status_code == 200

    # PDF Export with selectable text
    pdf_res = client.get(f"/api/v1/career-tools/cvs/{cv1_id}/export-pdf", headers=stu1_hdr)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-1.4")
    assert b"Meera Nair" in pdf_res.content
    assert b"SkillGen Budget Tracker" in pdf_res.content

    # ==========================================================
    # 2. PROFESSIONAL PORTFOLIO, PRIVACY & ANALYTICS
    # ==========================================================
    pf_me = client.get("/api/v1/career-tools/portfolio/me", headers=stu1_hdr).json()
    uname = pf_me["portfolio"]["username"]

    # Private by default -> 403 publicly
    assert client.get(f"/api/v1/career-tools/portfolio/public/{uname}").status_code == 403

    # Duplicate username blocked (stu2 tries to take stu1's username)
    assert client.put("/api/v1/career-tools/portfolio/me", json={"username": uname}, headers=stu2_hdr).status_code == 409

    # Publish portfolio with show_contact=False
    pub_upd = client.put(
        "/api/v1/career-tools/portfolio/me",
        json={"is_public": True, "show_contact": False, "headline": "Full-Stack Builder"},
        headers=stu1_hdr,
    )
    assert pub_upd.status_code == 200

    pub_view = client.get(f"/api/v1/career-tools/portfolio/public/{uname}?referrer=linkedin")
    assert pub_view.status_code == 200
    assert pub_view.json()["contact_email"] is None  # Privacy respected!
    assert pub_view.json()["projects"][0]["verified"] is True

    analytics = client.get("/api/v1/career-tools/portfolio/me/analytics", headers=stu1_hdr).json()
    assert analytics["portfolio_visits"] == 1
    assert analytics["referrers"]["linkedin"] == 1

    # ==========================================================
    # 3. EMPLOYMENT INTELLIGENCE, ELIGIBILITY & READINESS
    # ==========================================================
    # Expired opportunity should NOT appear by default
    db_session.add(
        EmploymentOpportunity(
            title="Expired Role",
            organization_name="Old Corp",
            description="Past deadline",
            opportunity_type="internship",
            application_deadline=datetime.now(timezone.utc) - timedelta(days=2),
            is_demonstration=True,
        )
    )
    # Ineligible Postgraduate role for Undergraduate student
    db_session.add(
        EmploymentOpportunity(
            title="Postgrad Research Fellow",
            organization_name="Research Lab",
            description="Requires postgraduate degree",
            opportunity_type="internship",
            education_requirement="Postgraduate",
            required_skills=["Python"],
            is_demonstration=True,
        )
    )
    db_session.commit()

    # Verified org publishes real internal opportunity
    org_opp = client.post(
        "/api/v1/employment/opportunities",
        json={
            "title": "Junior Backend Trainee",
            "description": "Work on Python APIs and SQL databases",
            "opportunity_type": "entry_level",
            "required_skills": ["Python", "SQL", "Docker"],
            "education_requirement": "Undergraduate",
            "compensation_text": "INR 6 LPA",
        },
        headers=org_hdr,
    )
    assert org_opp.status_code == 201
    opp_id = org_opp.json()["id"]

    opps_eligible = client.get("/api/v1/employment/opportunities?eligible_only=true", headers=stu1_hdr).json()
    titles = [o["title"] for o in opps_eligible]
    assert "Expired Role" not in titles
    assert "Postgrad Research Fellow" not in titles
    assert "Junior Backend Trainee" in titles

    # Skill Gap Analysis shows Docker is missing
    gap = client.get(f"/api/v1/employment/opportunities/{opp_id}/skill-gap", headers=stu1_hdr).json()
    assert "Docker" in gap["missing_skills"]
    assert "Python" in gap["possessed_skills"]

    # Internal application
    app_res = client.post(
        f"/api/v1/employment/opportunities/{opp_id}/apply",
        json={"cv_id": cv1_id, "cover_note": "Excited to contribute with Python and SQL."},
        headers=stu1_hdr,
    )
    assert app_res.status_code == 201

    # Career Readiness & Roadmap
    ready = client.get("/api/v1/employment/readiness", headers=stu1_hdr).json()
    assert ready["readiness_score"] > 0
    assert "scoring_methodology" in ready

    rm = client.post("/api/v1/employment/roadmaps/generate", json={"target_role": "Backend Engineer", "opportunity_id": opp_id}, headers=stu1_hdr)
    assert rm.status_code == 201
    rm_id = rm.json()["id"]
    step_id = rm.json()["steps"][1]["id"]
    toggled = client.post(f"/api/v1/employment/roadmaps/{rm_id}/steps/{step_id}/toggle", headers=stu1_hdr)
    assert toggled.status_code == 200
    assert toggled.json()["steps"][1]["completed"] is True
