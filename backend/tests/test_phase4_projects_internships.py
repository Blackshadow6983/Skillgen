import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.core.cache import fast_cache
from app.models.user import User, UserProfile
from app.models.organization import Organization
from app.models.institute_mgmt import StudentSkill
from app.models.phase4 import WorkExperienceRecord

TEST_DB_URL = "sqlite:///./test_phase4_suite.db"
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
    db.add(UserProfile(user_id=u.id, full_name=full_name))
    db.commit()
    db.refresh(u)
    token = create_access_token(subject=u.id)
    return u, {"Authorization": f"Bearer {token}"}


def test_phase4_projects_and_micro_internships_full_flow(client: TestClient, db_session):
    stu, stu_hdr = _make_user(db_session, "p4_stu@skillgen.test", "Aarav Learner", "student")
    org_a_user, org_a_hdr = _make_user(db_session, "p4_orga@skillgen.test", "Acme HR", "organization")
    org_b_user, org_b_hdr = _make_user(db_session, "p4_orgb@skillgen.test", "Beta HR", "organization")
    admin_user, admin_hdr = _make_user(db_session, "p4_admin@skillgen.test", "Platform Admin", "admin")

    org_a = Organization(user_id=org_a_user.id, company_name="Acme Corp", industry="Software", is_verified=False, verification_status="pending")
    org_b = Organization(user_id=org_b_user.id, company_name="Beta Corp", industry="Finance", is_verified=True, verification_status="verified")
    db_session.add_all([org_a, org_b])
    db_session.commit()

    # ==========================================================
    # PART 1: PROJECT DEVELOPMENT STUDIO
    # ==========================================================
    tpls = client.get("/api/v1/projects/templates").json()
    assert len(tpls) == 12  # All 12 categories seeded

    # Beginner recommendations should NOT include Advanced templates without prerequisites
    recs = client.get("/api/v1/projects/recommendations", headers=stu_hdr).json()
    assert len(recs) >= 1
    assert all(r["template"]["difficulty"] != "Advanced" for r in recs)

    beginner_tpl = next(t for t in tpls if t["difficulty"] == "Beginner")
    ws_res = client.post("/api/v1/projects/start", json={"template_id": beginner_tpl["id"]}, headers=stu_hdr)
    assert ws_res.status_code == 201
    proj_id = ws_res.json()["id"]
    ms_id = ws_res.json()["milestones"][0]["id"]

    # Toggle milestone & save progress
    ms_res = client.post(f"/api/v1/projects/my-projects/{proj_id}/milestones/{ms_id}/toggle", headers=stu_hdr)
    assert ms_res.status_code == 200
    assert ms_res.json()["progress_percentage"] > 0

    # AI Project Assistant (guided mentorship)
    ai_res = client.post(
        f"/api/v1/projects/my-projects/{proj_id}/ai-assist",
        json={"mode": "tasks", "question": "How should I structure the REST API?"},
        headers=stu_hdr,
    )
    assert ai_res.status_code == 200
    assert "guidance" in ai_res.json()

    # Public portfolio toggle blocked BEFORE approval
    pub_fail = client.put(f"/api/v1/projects/my-projects/{proj_id}", json={"is_public_portfolio": True}, headers=stu_hdr)
    assert pub_fail.status_code == 400

    # Automated advisory check + Submit deliverables + Expert Evaluation
    chk = client.post(f"/api/v1/projects/my-projects/{proj_id}/automated-check", headers=stu_hdr)
    assert chk.status_code == 200
    assert chk.json()["verification_status"] == "ai_checked"

    sub = client.post(
        f"/api/v1/projects/my-projects/{proj_id}/submit",
        json={"deliverable_notes": "Built and tested all endpoints", "github_url": "https://github.com/test/proj"},
        headers=stu_hdr,
    )
    assert sub.status_code == 201

    eval_res = client.post(
        f"/api/v1/projects/{proj_id}/evaluate",
        json={
            "functionality_score": 88,
            "code_quality_score": 85,
            "design_score": 84,
            "documentation_score": 90,
            "feedback": "Clean modular implementation",
            "decision": "approved",
        },
        headers=admin_hdr,
    )
    assert eval_res.status_code == 200
    assert eval_res.json()["status"] == "approved"

    # Now student can publish to portfolio
    pub_ok = client.put(f"/api/v1/projects/my-projects/{proj_id}", json={"is_public_portfolio": True}, headers=stu_hdr)
    assert pub_ok.status_code == 200
    assert pub_ok.json()["is_public_portfolio"] is True

    # ==========================================================
    # PART 2: ORGANIZATION MICRO-INTERNSHIPS & VERIFIED EXP
    # ==========================================================
    # Unverified Org A cannot publish assignments
    unver_res = client.post(
        "/api/v1/organizations/assignments",
        json={"title": "Data Cleaning Task", "description": "Clean CSV dataset and document anomalies", "required_skills": ["Python", "SQL"]},
        headers=org_a_hdr,
    )
    assert unver_res.status_code == 403

    # Admin verifies Org A
    ver_org = client.put(f"/api/v1/admin/organizations/{org_a.id}/verify", json={"is_verified": True}, headers=admin_hdr)
    assert ver_org.status_code == 200

    # Unpaid assignment without educational_value rejected
    unpaid_fail = client.post(
        "/api/v1/organizations/assignments",
        json={"title": "Unpaid Task", "description": "Research market trends for Q1", "compensation_type": "unpaid"},
        headers=org_a_hdr,
    )
    assert unpaid_fail.status_code == 400

    # Verified Org A publishes stipend assignment
    assign = client.post(
        "/api/v1/organizations/assignments",
        json={
            "title": "API Documentation & Bug Audit",
            "description": "Audit API endpoints and write clear developer docs",
            "required_skills": ["HTML", "REST APIs"],
            "compensation_type": "stipend",
            "compensation_amount": "INR 5000",
            "expected_hours_per_week": 8,
            "duration_weeks": 2,
        },
        headers=org_a_hdr,
    )
    assert assign.status_code == 201
    assign_id = assign.json()["id"]

    # Student discovers & applies
    disc = client.get("/api/v1/organizations/assignments/discover", headers=stu_hdr).json()
    assert len(disc) >= 1
    assert "advisory_note" in disc[0]["match"]

    app_res = client.post(
        f"/api/v1/organizations/assignments/{assign_id}/apply",
        json={"statement": "I completed an expense tracker project with REST APIs."},
        headers=stu_hdr,
    )
    assert app_res.status_code == 201
    app_id = app_res.json()["id"]

    # Cross-organization isolation: Org B cannot access Org A's applications
    assert client.get(f"/api/v1/organizations/assignments/{assign_id}/applications", headers=org_b_hdr).status_code == 404
    assert client.post(
        f"/api/v1/organizations/applications/{app_id}/decision",
        json={"status": "selected"},
        headers=org_b_hdr,
    ).status_code == 403

    # Org A selects student -> creates workspace, NOT verified work experience yet!
    sel = client.post(
        f"/api/v1/organizations/applications/{app_id}/decision",
        json={"status": "selected", "supervisor_name": "Priya Lead"},
        headers=org_a_hdr,
    )
    assert sel.status_code == 200
    assert db_session.query(WorkExperienceRecord).filter(WorkExperienceRecord.student_user_id == stu.id).count() == 0

    # Student workspace, messaging, submission v1 -> revision requested -> submission v2 -> approved!
    wss = client.get("/api/v1/organizations/my-workspaces", headers=stu_hdr).json()
    assert len(wss) == 1
    ws_id = wss[0]["id"]

    msg_res = client.post(
        f"/api/v1/organizations/assignments/{assign_id}/messages",
        json={"content": "Should I include OpenAPI examples?", "workspace_id": ws_id},
        headers=stu_hdr,
    )
    assert msg_res.status_code == 201

    sub1 = client.post(
        f"/api/v1/organizations/workspaces/{ws_id}/submit",
        json={"submission_notes": "Initial API audit draft", "github_url": "https://github.com/test/audit"},
        headers=stu_hdr,
    ).json()

    rev1 = client.post(
        f"/api/v1/organizations/submissions/{sub1['id']}/review",
        json={"decision": "revision_requested", "review_feedback": "Add error response examples"},
        headers=org_a_hdr,
    )
    assert rev1.status_code == 200
    assert rev1.json()["work_experience_created"] is False

    sub2 = client.post(
        f"/api/v1/organizations/workspaces/{ws_id}/submit",
        json={"submission_notes": "Added error response examples v2", "github_url": "https://github.com/test/audit"},
        headers=stu_hdr,
    ).json()

    rev2 = client.post(
        f"/api/v1/organizations/submissions/{sub2['id']}/review",
        json={"decision": "approved", "performance_score": 91.0, "review_feedback": "Thorough and accurate", "working_hours": 16},
        headers=org_a_hdr,
    )
    assert rev2.status_code == 200
    assert rev2.json()["work_experience_created"] is True

    # Verified work experience & certificate issuance + public verify
    exps = client.get("/api/v1/organizations/my-work-experience", headers=stu_hdr).json()
    assert len(exps) == 1
    cert = client.post(f"/api/v1/organizations/work-experience/{exps[0]['id']}/certificate", headers=org_a_hdr)
    assert cert.status_code == 200
    cert_code = cert.json()["certificate_code"]

    pub_cert = client.get(f"/api/v1/organizations/work-experience/verify/{cert_code}")
    assert pub_cert.status_code == 200
    assert pub_cert.json()["valid"] is True

    # Skill Repository updated from project + micro-internship
    skills = db_session.query(StudentSkill).filter(StudentSkill.student_user_id == stu.id).all()
    assert len(skills) >= 2

    # Reporting & Admin moderation
    rep = client.post(
        "/api/v1/organizations/reports",
        json={"organization_id": org_a.id, "assignment_id": assign_id, "reason_category": "misleading", "details": "Test moderation workflow"},
        headers=stu_hdr,
    )
    assert rep.status_code == 201
    mod = client.put(
        f"/api/v1/admin/org-reports/{rep.json()['id']}/moderate?action=suspend_assignment&admin_notes=Suspended",
        headers=admin_hdr,
    )
    assert mod.status_code == 200
    assert mod.json()["status"] == "resolved"
