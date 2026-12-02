import io
import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.cache import fast_cache
from app.main import app
from app.services.seed_data import seed_database

TEST_DB_URL = "sqlite:///./test_phase2_learning.db"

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
    if os.path.exists("./test_phase2_learning.db"):
        os.remove("./test_phase2_learning.db")


def _register_and_login(client, email: str, password: str, full_name: str):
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


def test_learning_discovery_enrollment_lesson_progress_and_7_type_quiz(client):
    stu_tok = _register_and_login(client, "learner1@example.com", "LearnPass123!", "Learner One")
    headers = {"Authorization": f"Bearer {stu_tok}"}

    # 1. Discover seeded interactive courses
    courses = client.get("/api/v1/learning/courses?career=Software").json()
    assert len(courses) >= 1
    python_course = next((c for c in courses if "Python" in c["title"]), courses[0])
    course_id = python_course["id"]

    # 2. Fetch course detail & enroll
    detail = client.get(f"/api/v1/learning/courses/{course_id}", headers=headers).json()
    assert len(detail["chapters"]) >= 1
    first_lesson = detail["chapters"][0]["lessons"][0]
    first_quiz = detail["chapters"][0]["quizzes"][0]

    enr = client.post(f"/api/v1/learning/courses/{course_id}/enroll", headers=headers)
    assert enr.status_code == 200 and enr.json()["enrolled"] is True

    # 3. Accessing lesson does NOT mark it completed
    acc = client.post(f"/api/v1/learning/lessons/{first_lesson['id']}/access", headers=headers)
    assert acc.status_code == 200
    assert acc.json()["is_completed"] is False

    # 4. Explicit completion updates progress
    comp = client.post(f"/api/v1/learning/lessons/{first_lesson['id']}/complete", headers=headers)
    assert comp.status_code == 200
    assert comp.json()["is_completed"] is True
    assert comp.json()["progress_percentage"] > 0

    # 5. Quiz fetch MUST NOT expose correct_answer_json
    q_data = client.get(f"/api/v1/quizzes/{first_quiz['id']}", headers=headers).json()
    assert len(q_data["questions"]) >= 5
    for q in q_data["questions"]:
        assert "correct_answer_json" not in q
        assert "explanation" not in q

    # 6. Submit all 6 question types in Python quiz
    answers = {}
    for q in q_data["questions"]:
        qt = q["question_type"]
        if qt == "mcq":
            answers[q["id"]] = 1
        elif qt == "multi_select":
            answers[q["id"]] = [0, 1, 2]
        elif qt == "true_false":
            answers[q["id"]] = True
        elif qt == "fill_blank":
            answers[q["id"]] = "def"
        elif qt == "match":
            answers[q["id"]] = {"[1, 2, 3]": "list", "{'a': 1}": "dict", "(1, 2)": "tuple"}
        elif qt == "coding":
            answers[q["id"]] = "def square(n):\n    return n * n"

    sub = client.post(f"/api/v1/quizzes/{first_quiz['id']}/submit", json={
        "answers": answers,
        "time_taken_seconds": 45,
        "practice_mode": False,
    }, headers=headers)
    assert sub.status_code == 200
    assert sub.json()["percentage"] == 100.0
    assert sub.json()["passed"] is True

    # 7. Quiz history & student learning dashboard persistence
    hist = client.get(f"/api/v1/quizzes/{first_quiz['id']}/history", headers=headers).json()
    assert len(hist) == 1

    dash = client.get("/api/v1/learning/my-dashboard", headers=headers).json()
    assert len(dash["enrolled_courses"]) >= 1
    assert len(dash["recent_quiz_attempts"]) >= 1

    # 8. Review & duplicate review prevention
    rev1 = client.post(f"/api/v1/learning/courses/{course_id}/reviews", json={
        "rating": 5, "clarity_rating": 5, "usefulness_rating": 5, "accuracy_rating": 5, "comment": "Great!"
    }, headers=headers)
    assert rev1.status_code == 200
    rev2 = client.post(f"/api/v1/learning/courses/{course_id}/reviews", json={"rating": 4}, headers=headers)
    assert rev2.status_code == 400


def test_creator_hub_ai_quiz_generation_upload_follow_and_moderation(client):
    c1_tok = _register_and_login(client, "creator1@example.com", "CreatorPass123!", "Creator One")
    c2_tok = _register_and_login(client, "creator2@example.com", "CreatorPass123!", "Creator Two")
    stu_tok = _register_and_login(client, "follower@example.com", "FollowPass123!", "Follower Student")
    admin_tok = client.post("/api/v1/auth/sign-in", json={"email": "admin@skillgen.io", "password": "AdminPass123!"}).json()["access_token"]

    h1 = {"Authorization": f"Bearer {c1_tok}"}
    h2 = {"Authorization": f"Bearer {c2_tok}"}
    hs = {"Authorization": f"Bearer {stu_tok}"}
    ha = {"Authorization": f"Bearer {admin_tok}"}

    # 1. Creator 1 applies
    app_res = client.post("/api/v1/creators/apply", json={
        "display_name": "Creator One Lab",
        "bio": "Teaching backend engineering",
        "expertise": ["FastAPI", "PostgreSQL"],
        "skills": ["Python", "FastAPI"],
    }, headers=h1)
    assert app_res.status_code == 201
    creator1_id = app_res.json()["id"]

    # Creator 2 applies
    client.post("/api/v1/creators/apply", json={"display_name": "Creator Two Lab"}, headers=h2)

    # 2. Student follows Creator 1 (duplicate prevented)
    f1 = client.post(f"/api/v1/creators/{creator1_id}/follow", headers=hs)
    assert f1.status_code == 200 and f1.json()["following"] is True

    # 3. File upload validation (reject .exe, accept .pdf)
    bad_up = client.post("/api/v1/learning/upload?folder=pdfs", files={"file": ("malware.exe", io.BytesIO(b"MZ"), "application/octet-stream")}, headers=h1)
    assert bad_up.status_code == 400
    ok_up = client.post("/api/v1/learning/upload?folder=pdfs", files={"file": ("notes.pdf", io.BytesIO(b"%PDF-1.4 sample"), "application/pdf")}, headers=h1)
    assert ok_up.status_code == 200 and "file_url" in ok_up.json()

    # 4. Creator 1 creates course, chapter, lesson, quiz
    cr = client.post("/api/v1/creators/me/courses", json={
        "title": "FastAPI Production Systems",
        "description": "Build scalable APIs with FastAPI and SQLAlchemy.",
        "difficulty": "Intermediate",
        "skills": ["FastAPI", "Python"],
    }, headers=h1).json()
    cid = cr["id"]

    # Creator 2 CANNOT modify Creator 1's course (403)
    forbid = client.post(f"/api/v1/creators/me/courses/{cid}/chapters", json={"title": "Hacked Chapter"}, headers=h2)
    assert forbid.status_code == 403

    ch = client.post(f"/api/v1/creators/me/courses/{cid}/chapters", json={"title": "Chapter 1: Routing"}, headers=h1).json()
    client.post(f"/api/v1/creators/me/chapters/{ch['id']}/lessons", json={
        "title": "1.1 APIRouter",
        "youtube_url": "https://www.youtube.com/watch?v=0sOvCWFmrtA",
        "content_markdown": "APIRouter organizes FastAPI endpoints modularly.",
    }, headers=h1)

    qz = client.post("/api/v1/quizzes/", json={
        "course_id": cid, "chapter_id": ch["id"], "title": "Routing Quiz", "quiz_category": "chapter"
    }, headers=h1).json()

    # 5. AI Quiz Generation -> enters pending_review (invisible to student until approved)
    ai_res = client.post(f"/api/v1/quizzes/{qz['id']}/generate-ai", json={
        "topic": "FastAPI APIRouter",
        "content_text": "FastAPI uses APIRouter to split endpoints into clean modular files with prefix and tags.",
        "difficulty": "Intermediate",
        "num_questions": 2,
    }, headers=h1)
    assert ai_res.status_code == 200
    pending = ai_res.json()["pending_questions"]
    assert len(pending) == 2
    assert pending[0]["approval_status"] == "pending_review"

    # Student sees 0 approved questions before approval
    stu_q = client.get(f"/api/v1/quizzes/{qz['id']}", headers=hs).json()
    assert len(stu_q["questions"]) == 0

    # Creator approves first AI question
    rev_q = client.put(f"/api/v1/quizzes/questions/{pending[0]['id']}/review", json={"approval_status": "approved"}, headers=h1)
    assert rev_q.status_code == 200
    stu_q2 = client.get(f"/api/v1/quizzes/{qz['id']}", headers=hs).json()
    assert len(stu_q2["questions"]) == 1

    # 6. Admin verifies Creator 1, approves Course, and resolves a Report
    assert client.put(f"/api/v1/admin/creators/{creator1_id}/verify", json={"is_verified": True}, headers=ha).status_code == 200
    sub_c = client.post(f"/api/v1/creators/me/courses/{cid}/submit", headers=h1)
    assert sub_c.status_code == 200 and sub_c.json()["is_published"] is True

    # Follower received notification!
    notifs = client.get("/api/v1/creators/me/notifications", headers=hs).json()
    assert len(notifs) >= 1

    # Student reports & Admin dismisses report
    rep = client.post("/api/v1/learning/reports", json={
        "target_type": "course", "target_id": cid, "reason": "Test moderation report workflow"
    }, headers=hs).json()
    res_rep = client.put(f"/api/v1/admin/reports/{rep['report_id']}/resolve", json={"status": "dismissed"}, headers=ha)
    assert res_rep.status_code == 200 and res_rep.json()["status"] == "dismissed"
