import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.core.cache import fast_cache
from app.models.user import User, UserProfile
from app.models.organization import Organization, Institute
from app.models.learning import Notification
from app.models.institute_mgmt import StudentSkill
from app.models.phase6 import AdminAuditLog

TEST_DB_URL = "sqlite:///./test_phase6_suite.db"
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


def test_phase6_unified_dashboard_notifications_search_analytics_and_rbac(client: TestClient, db_session):
    stu1, stu1_hdr = _make_user(db_session, "p6_stu1@example.com", "Ananya Rao", "student")
    stu2, stu2_hdr = _make_user(db_session, "p6_stu2@example.com", "Vikram Joshi", "student")
    org_u, org_hdr = _make_user(db_session, "p6_org@example.com", "Apex Org", "organization")
    inst_u, inst_hdr = _make_user(db_session, "p6_inst@example.com", "Apex Inst", "institute")
    admin_u, admin_hdr = _make_user(db_session, "p6_admin@example.com", "Super Admin", "admin")

    org = Organization(user_id=org_u.id, company_name="Apex Systems", is_verified=False, verification_status="pending")
    inst = Institute(user_id=inst_u.id, institute_name="Apex Institute", is_verified=True, verification_status="verified")
    db_session.add_all([org, inst])
    db_session.flush()

    # Seed private skill for stu2 & notification for stu1
    db_session.add(StudentSkill(student_user_id=stu2.id, skill_name="SecretQuantumSkill", proficiency_level="Basic", score=40.0))
    n1 = Notification(user_id=stu1.id, title="Welcome to SkillGen", message="Explore your dashboard", link_view="overview", is_read=False)
    db_session.add(n1)
    db_session.commit()

    # 1. Unified Student Dashboard
    dash = client.get("/api/v1/dashboard/overview", headers=stu1_hdr)
    assert dash.status_code == 200
    d_json = dash.json()
    assert "unified" in d_json
    assert d_json["unified"]["unread_notifications"] == 1
    assert len(d_json["unified"]["next_actions"]) >= 1

    # 2. Unified Notifications + Cross-user Isolation
    notifs = client.get("/api/v1/platform/notifications", headers=stu1_hdr).json()
    assert notifs["unread_count"] == 1
    # stu2 cannot mark or delete stu1's notification
    assert client.post(f"/api/v1/platform/notifications/{n1.id}/read", headers=stu2_hdr).status_code == 404
    assert client.delete(f"/api/v1/platform/notifications/{n1.id}", headers=stu2_hdr).status_code == 404

    # stu1 marks read & updates preferences
    assert client.post(f"/api/v1/platform/notifications/{n1.id}/read", headers=stu1_hdr).status_code == 200
    pref = client.put("/api/v1/platform/notifications/preferences", json={"email_enabled": False}, headers=stu1_hdr)
    assert pref.status_code == 200
    assert pref.json()["email_enabled"] is False

    # 3. Global Search Privacy: stu1 must NOT see stu2's private skill
    search_res = client.get("/api/v1/platform/search?q=SecretQuantumSkill", headers=stu1_hdr).json()
    assert search_res["total_hits"] == 0
    search_org = client.get("/api/v1/platform/search?q=Apex", headers=stu1_hdr).json()
    assert len(search_org["results"].get("institutes", [])) >= 1

    # 4. Role-Based Analytics & RBAC Enforcement
    assert client.get("/api/v1/platform/analytics/student", headers=stu1_hdr).status_code == 200
    assert client.get("/api/v1/platform/analytics/institute", headers=inst_hdr).status_code == 200
    assert client.get("/api/v1/platform/analytics/organization", headers=org_hdr).status_code == 200
    assert client.get("/api/v1/platform/analytics/admin", headers=admin_hdr).status_code == 200

    # Student blocked from institute/org/admin analytics & audit logs
    assert client.get("/api/v1/platform/analytics/institute", headers=stu1_hdr).status_code == 403
    assert client.get("/api/v1/platform/analytics/organization", headers=stu1_hdr).status_code == 403
    assert client.get("/api/v1/platform/analytics/admin", headers=stu1_hdr).status_code == 403
    assert client.get("/api/v1/platform/admin/audit-logs", headers=stu1_hdr).status_code == 403

    # 5. Admin Audit Log recorded on sensitive action
    assert client.put(f"/api/v1/admin/organizations/{org.id}/verify", json={"is_verified": True}, headers=admin_hdr).status_code == 200
    logs = client.get("/api/v1/platform/admin/audit-logs", headers=admin_hdr).json()
    assert any(l["action"] == "verify_organization" and l["target_id"] == org.id for l in logs)
