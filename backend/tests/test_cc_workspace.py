import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.cache import fast_cache
from app.main import app
from app.services.seed_data import seed_database

TEST_DB_URL = "sqlite:///./test_cc_workspace.db"

engine_test = create_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine_test, expire_on_commit=False)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine_test)
    Base.metadata.create_all(bind=engine_test)
    with TestingSessionLocal() as db:
        seed_database(db)

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        fast_cache.clear()
        yield c
    app.dependency_overrides.clear()
    fast_cache.clear()
    engine_test.dispose()
    if os.path.exists("./test_cc_workspace.db"):
        os.remove("./test_cc_workspace.db")


def _register_and_login(client: TestClient, email: str, password: str, full_name: str) -> str:
    r = client.post("/api/v1/auth/sign-up", json={
        "role": "student",
        "full_name": full_name,
        "email": email,
        "password": password,
        "current_education": "Undergraduate",
    })
    assert r.status_code == 201
    v = client.post("/api/v1/auth/verify-otp", json={
        "email": email,
        "otp": r.json()["dev_otp"],
    })
    assert v.status_code == 200
    return v.json()["access_token"]


def _login_admin(client: TestClient) -> str:
    r = client.post("/api/v1/auth/sign-in", json={
        "email": "admin@skillgen.io",
        "password": "AdminPass123!",
    })
    assert r.status_code == 200
    return r.json()["access_token"]


def test_student_and_content_creator_role_separation_and_workspace(client: TestClient):
    # 1. Normal student logs in -> only student role
    stu_tok = _register_and_login(client, "cc_candidate@example.com", "CreatorPass123!", "Creator Candidate")
    stu_headers = {"Authorization": f"Bearer {stu_tok}"}

    me = client.get("/api/v1/auth/me", headers=stu_headers)
    assert me.status_code == 200
    me_data = me.json()
    assert me_data["role"] == "student"
    assert me_data["roles"] == ["student"]

    # Create student data (course enrollment) to verify it stays intact after CC approval
    courses_res = client.get("/api/v1/learning/courses")
    assert courses_res.status_code == 200
    seeded_course_id = courses_res.json()[0]["id"]
    enr_res = client.post(f"/api/v1/learning/courses/{seeded_course_id}/enroll", headers=stu_headers)
    assert enr_res.status_code == 200 and enr_res.json()["enrolled"] is True

    # 2. Unapproved student is blocked (403) from all CC workspace endpoints
    for ep in [
        "/api/v1/cc/dashboard",
        "/api/v1/cc/content",
        "/api/v1/cc/followers",
        "/api/v1/cc/reviews",
        "/api/v1/cc/analytics",
        "/api/v1/cc/notifications",
    ]:
        blocked = client.get(ep, headers=stu_headers)
        assert blocked.status_code == 403, f"Expected 403 for {ep}, got {blocked.status_code}"

    # 3. Student applies to become a Content Creator
    apply_res = client.post("/api/v1/creators/apply", headers=stu_headers, json={
        "display_name": "Aryan Tech Studio",
        "headline": "Full-Stack & Systems Educator",
        "bio": "Practical engineering tutorials.",
        "expertise_areas": ["Python", "FastAPI", "React"],
    })
    assert apply_res.status_code == 201
    creator_id = apply_res.json()["id"]

    # 4. Pending (unapproved) applicant is STILL blocked from CC workspace and publishing
    assert client.get("/api/v1/cc/dashboard", headers=stu_headers).status_code == 403

    draft_course = client.post("/api/v1/creators/me/courses", headers=stu_headers, json={
        "title": "CC FastAPI Architecture",
        "description": "End-to-end API design.",
        "career_category": "Software Engineering",
        "difficulty": "Intermediate",
        "estimated_hours": 4.0,
        "skills_taught": ["FastAPI", "SQLAlchemy"],
    })
    assert draft_course.status_code == 201
    cc_course_id = draft_course.json()["id"]

    assert client.post(
        f"/api/v1/creators/me/courses/{cc_course_id}/submit",
        headers=stu_headers,
    ).status_code == 403

    assert client.post("/api/v1/creators/me/videos", headers=stu_headers, json={
        "title": "Unapproved Video Attempt",
        "description": "Should fail before approval",
        "youtube_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "category": "Software Engineering",
        "related_skills": ["FastAPI"],
        "difficulty": "Beginner",
    }).status_code == 403

    # 5. Admin approves the Content Creator application
    admin_tok = _login_admin(client)
    admin_headers = {"Authorization": f"Bearer {admin_tok}"}
    verify_res = client.put(
        f"/api/v1/admin/creators/{creator_id}/verify",
        json={"is_verified": True},
        headers=admin_headers,
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["is_verified"] is True

    # 6. User now holds BOTH student and content_creator roles under the same account
    me_after = client.get("/api/v1/auth/me", headers=stu_headers)
    assert me_after.status_code == 200
    me_after_data = me_after.json()
    assert me_after_data["role"] == "student"
    assert "student" in me_after_data["roles"]
    assert "content_creator" in me_after_data["roles"]

    # Verify Student enrollment data is preserved
    course_detail_after = client.get(f"/api/v1/learning/courses/{seeded_course_id}", headers=stu_headers)
    assert course_detail_after.status_code == 200
    assert course_detail_after.json()["enrollment"]["enrolled"] is True

    # 7. Approved CC can access all CC workspace endpoints
    dash = client.get("/api/v1/cc/dashboard", headers=stu_headers)
    assert dash.status_code == 200
    assert dash.json()["creator"]["display_name"] == "Aryan Tech Studio"

    assert client.get("/api/v1/cc/content", headers=stu_headers).status_code == 200
    assert client.get("/api/v1/cc/followers", headers=stu_headers).status_code == 200
    assert client.get("/api/v1/cc/reviews", headers=stu_headers).status_code == 200
    assert client.get("/api/v1/cc/analytics", headers=stu_headers).status_code == 200
    assert client.get("/api/v1/cc/notifications", headers=stu_headers).status_code == 200

    prof_upd = client.put("/api/v1/cc/profile", headers=stu_headers, json={
        "qualifications": "Senior Systems & API Educator",
    })
    assert prof_upd.status_code == 200
    assert prof_upd.json()["qualifications"] == "Senior Systems & API Educator"

    # 8. Approved CC publishes course & video
    sub_res = client.post(f"/api/v1/creators/me/courses/{cc_course_id}/submit", headers=stu_headers)
    assert sub_res.status_code == 200
    assert sub_res.json()["is_published"] is True

    vid_res = client.post("/api/v1/creators/me/videos", headers=stu_headers, json={
        "title": "FastAPI Dependency Injection Deep Dive",
        "description": "Clean RBAC and dependency patterns.",
        "youtube_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "category": "Software Engineering",
        "related_skills": ["FastAPI"],
        "difficulty": "Intermediate",
    })
    assert vid_res.status_code == 201
    assert vid_res.json()["moderation_status"] == "approved"

    # 9. Another student discovers and consumes the published creator content
    learner_tok = _register_and_login(client, "viewer_student@example.com", "ViewerPass123!", "Viewer Student")
    learner_headers = {"Authorization": f"Bearer {learner_tok}"}

    creators_list = client.get("/api/v1/creators/list", headers=learner_headers)
    assert creators_list.status_code == 200
    assert any(c["id"] == creator_id for c in creators_list.json())

    follow_res = client.post(f"/api/v1/creators/{creator_id}/follow", headers=learner_headers)
    assert follow_res.status_code == 200 and follow_res.json()["following"] is True

    pub_courses = client.get("/api/v1/learning/courses", headers=learner_headers)
    assert pub_courses.status_code == 200
    assert any(c["id"] == cc_course_id for c in pub_courses.json())

    # CC sees follower in /api/v1/cc/followers
    cc_followers = client.get("/api/v1/cc/followers", headers=stu_headers)
    assert cc_followers.status_code == 200
    assert cc_followers.json()["total"] == 1
    assert cc_followers.json()["followers"][0]["name"] == "Viewer Student"

    # 10. Student views creator detail (courses, videos, materials, reviews)
    creator_detail = client.get(f"/api/v1/creators/{creator_id}", headers=learner_headers)
    assert creator_detail.status_code == 200
    detail_json = creator_detail.json()
    assert len(detail_json["courses"]) >= 1
    assert len(detail_json["videos"]) >= 1
    assert "materials" in detail_json
    assert "reviews" in detail_json


def test_admin_creates_standalone_content_creator_account(client: TestClient):
    admin_tok = _login_admin(client)
    admin_headers = {"Authorization": f"Bearer {admin_tok}"}

    res = client.post("/api/v1/admin/creators/accounts", headers=admin_headers, json={
        "email": "standalone_cc@example.com",
        "full_name": "Standalone Creator",
        "password": "CreatorOnly123!",
        "display_name": "Standalone CC Studio",
        "expertise": ["System Design", "Kubernetes"],
        "qualifications": "Principal Architect",
    })
    assert res.status_code == 201
    assert res.json()["primary_role"] == "content_creator"
    assert res.json()["is_verified"] is True

    # Standalone CC logs in -> only content_creator role
    login = client.post("/api/v1/auth/sign-in", json={
        "email": "standalone_cc@example.com",
        "password": "CreatorOnly123!",
    })
    assert login.status_code == 200
    u = login.json()["user"]
    assert u["role"] == "content_creator"
    assert u["roles"] == ["content_creator"]

    cc_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    dash = client.get("/api/v1/cc/dashboard", headers=cc_headers)
    assert dash.status_code == 200
    assert dash.json()["creator"]["display_name"] == "Standalone CC Studio"
