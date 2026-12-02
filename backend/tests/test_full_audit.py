import os
import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.cache import fast_cache
from app.main import app
from app.models.user import User, UserProfile, EmailVerification
from app.core.security import hash_password, hash_otp
from app.services.seed_data import seed_database

TEST_DB_URL = "sqlite:///./test_audit_isolated.db"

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
    if os.path.exists("./test_audit_isolated.db"):
        os.remove("./test_audit_isolated.db")


def _create_verified_user(email: str, password: str, role: str = "student", full_name: str = "Test User"):
    with TestingSessionLocal() as db:
        u = User(
            email=email,
            hashed_password=hash_password(password),
            is_verified=True,
            is_new_user=False,
            is_onboarded=True,
            role=role,
        )
        db.add(u)
        db.flush()
        from app.core.security import encrypt_field
        p = UserProfile(
            user_id=u.id,
            full_name=full_name,
            phone_number=encrypt_field("9876543210"),
            date_of_birth=encrypt_field("2004-05-10"),
            address=encrypt_field("123 Main Street, Pune"),
            reputation_points=10,
            reputation_level="Newcomer",
        )
        db.add(p)
        db.commit()
        return u.id


def test_security_headers_present(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("X-XSS-Protection") == "1; mode=block"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_protected_routes_require_auth(client):
    protected = [
        ("GET", "/api/v1/auth/me"),
        ("GET", "/api/v1/dashboard/overview"),
        ("GET", "/api/v1/careers/saved/list"),
        ("GET", "/api/v1/courses/saved"),
        ("GET", "/api/v1/deployments/list"),
        ("GET", "/api/v1/admin/analytics"),
    ]
    for method, url in protected:
        res = client.request(method, url)
        assert res.status_code == 401, f"Expected 401 on {method} {url}, got {res.status_code}"


def test_full_auth_lifecycle_and_otp(client):
    email = "audit_student@example.com"
    password = "StrongPassword123!"

    # 1. Invalid email validation
    bad_res = client.post("/api/v1/auth/sign-up", json={
        "email": "not-an-email",
        "password": password,
        "full_name": "Audit Student",
    })
    assert bad_res.status_code == 422

    # 2. Sign up
    signup_res = client.post("/api/v1/auth/sign-up", json={
        "email": email,
        "password": password,
        "full_name": "Audit Student",
        "phone_number": "9123456789",
        "date_of_birth": "2003-01-15",
        "address": "42 Park Avenue",
        "current_education": "Undergraduate",
    })
    assert signup_res.status_code == 201
    signup_data = signup_res.json()
    dev_otp = signup_data.get("dev_otp")
    assert dev_otp and len(dev_otp) == 6

    # 3. Verify PII is encrypted at rest in DB
    with TestingSessionLocal() as db:
        u = db.query(User).filter(User.email == email).first()
        assert u is not None
        assert u.profile.phone_number.startswith("$enc$v1$")
        assert "9123456789" not in u.profile.phone_number

    # 4. Wrong OTP rejected
    wrong_otp = "000000" if dev_otp != "000000" else "111111"
    fail_otp_res = client.post("/api/v1/auth/verify-otp", json={"email": email, "otp": wrong_otp})
    assert fail_otp_res.status_code == 400

    # 5. Correct OTP succeeds and returns JWT
    ok_otp_res = client.post("/api/v1/auth/verify-otp", json={"email": email, "otp": dev_otp})
    assert ok_otp_res.status_code == 200
    token = ok_otp_res.json()["access_token"]
    assert token

    # 6. Duplicate sign-up blocked for verified user
    dup_res = client.post("/api/v1/auth/sign-up", json={
        "email": email,
        "password": password,
        "full_name": "Audit Student",
        "current_education": "Undergraduate",
    })
    assert dup_res.status_code == 400

    # 7. Sign-in with wrong password rejected
    bad_login = client.post("/api/v1/auth/sign-in", json={"email": email, "password": "WrongPassword!"})
    assert bad_login.status_code == 401

    # 8. Sign-in with valid password succeeds
    ok_login = client.post("/api/v1/auth/sign-in", json={"email": email, "password": password})
    assert ok_login.status_code == 200

    # 9. Expired OTP check
    with TestingSessionLocal() as db:
        exp_otp = "654321"
        db.add(EmailVerification(
            email="expired@example.com",
            otp_hash=hash_otp(exp_otp),
            attempts=0,
            max_attempts=5,
            is_used=False,
            expires_at=datetime.now(timezone.utc) - timedelta(minutes=10),
        ))
        db.commit()
    exp_res = client.post("/api/v1/auth/verify-otp", json={"email": "expired@example.com", "otp": exp_otp})
    assert exp_res.status_code == 400

    # 10. Forgot password & reset
    fp_res = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert fp_res.status_code == 200
    reset_otp = fp_res.json().get("dev_otp")
    assert reset_otp
    new_pw = "NewStrongPass456!"
    rp_res = client.post("/api/v1/auth/reset-password", json={
        "email": email,
        "otp": reset_otp,
        "new_password": new_pw,
    })
    assert rp_res.status_code == 200
    relogin = client.post("/api/v1/auth/sign-in", json={"email": email, "password": new_pw})
    assert relogin.status_code == 200


def test_user_data_isolation_and_rbac(client):
    _create_verified_user("user_a@example.com", "PassA123!", role="student", full_name="User A")
    _create_verified_user("user_b@example.com", "PassB123!", role="student", full_name="User B")

    tok_a = client.post("/api/v1/auth/sign-in", json={"email": "user_a@example.com", "password": "PassA123!"}).json()["access_token"]
    tok_b = client.post("/api/v1/auth/sign-in", json={"email": "user_b@example.com", "password": "PassB123!"}).json()["access_token"]

    # User A saves a career
    careers = client.get("/api/v1/careers/list").json()
    assert len(careers) == 60
    c_id = careers[0]["id"]
    save_res = client.post(f"/api/v1/careers/save/{c_id}", headers={"Authorization": f"Bearer {tok_a}"})
    assert save_res.status_code == 200 and save_res.json()["saved"] is True

    # User B should NOT see User A's saved career
    b_saved = client.get("/api/v1/careers/saved/list", headers={"Authorization": f"Bearer {tok_b}"}).json()
    assert all(c["id"] != c_id for c in b_saved)

    # Student cannot access admin endpoints (403)
    adm_res = client.get("/api/v1/admin/analytics", headers={"Authorization": f"Bearer {tok_a}"})
    assert adm_res.status_code == 403


def test_sql_injection_resilience(client):
    res = client.get("/api/v1/careers/list?search=' OR '1'='1'; DROP TABLE careers;--")
    assert res.status_code == 200
    assert isinstance(res.json(), list)
    # Careers table still intact
    all_c = client.get("/api/v1/careers/list").json()
    assert len(all_c) == 60


def test_career_assessment_and_subject_discovery_guest_and_auth(client):
    # Guest assessment submit (no 401!)
    q_res = client.get("/api/v1/careers/questions/assessment")
    assert q_res.status_code == 200
    questions = q_res.json()
    assert len(questions) == 10
    responses = {q["id"]: 2 for q in questions}
    sub_res = client.post("/api/v1/careers/assessment/submit", json={"responses": responses})
    assert sub_res.status_code == 200
    recs = sub_res.json()
    assert len(recs) == 60
    assert recs[0]["match_percentage"] >= recs[-1]["match_percentage"]

    # Guest subject discovery (no 401!)
    streams = client.get("/api/v1/subjects/streams").json()
    assert len(streams) >= 3
    stream = streams[0]
    ratings = [{"subject_id": s["id"], "interest_rating": 5} for s in stream["subjects"]]
    match_res = client.post("/api/v1/subjects/match-careers", json={
        "stream_id": stream["id"],
        "ratings": ratings,
    })
    assert match_res.status_code == 200
    matches = match_res.json()
    assert len(matches) > 0
    assert matches[0]["match_percentage"] >= matches[-1]["match_percentage"]


def test_admin_career_crud_and_pii_masking(client):
    tok_admin = client.post("/api/v1/auth/sign-in", json={
        "email": "admin@skillgen.io",
        "password": "AdminPass123!"
    }).json()["access_token"]
    headers = {"Authorization": f"Bearer {tok_admin}"}

    # PII masking on /admin/users
    users_res = client.get("/api/v1/admin/users", headers=headers)
    assert users_res.status_code == 200
    for u in users_res.json():
        if u.get("profile") and u["profile"].get("phone_number"):
            assert "*" in u["profile"]["phone_number"]

    # Invalid role update rejected
    uid = users_res.json()[0]["id"]
    bad_role = client.put(f"/api/v1/admin/users/{uid}/role", json={"role": "supergod"}, headers=headers)
    assert bad_role.status_code == 400

    # Create -> Read -> Update -> Delete career
    cats = client.get("/api/v1/careers/categories").json()
    create_res = client.post("/api/v1/admin/careers", json={
        "title": "Audit Test Quantum Architect",
        "category_id": cats[0]["id"],
        "description": "Designs fault-tolerant quantum algorithms.",
        "sector": "Private",
        "work_type": "Technical",
        "minimum_education": "Master's Degree",
        "demand_level": "Growing",
        "starting_salary": "₹12-18 LPA",
        "experienced_salary": "₹40-70 LPA",
    }, headers=headers)
    assert create_res.status_code == 201
    new_id = create_res.json()["id"]

    get_res = client.get(f"/api/v1/careers/{new_id}")
    assert get_res.status_code == 200
    assert get_res.json()["title"] == "Audit Test Quantum Architect"

    upd_res = client.put(f"/api/v1/admin/careers/{new_id}", json={
        "demand_level": "Very High"
    }, headers=headers)
    assert upd_res.status_code == 200
    assert upd_res.json()["demand_level"] == "Very High"

    del_res = client.delete(f"/api/v1/admin/careers/{new_id}", headers=headers)
    assert del_res.status_code == 200

    gone_res = client.get(f"/api/v1/careers/{new_id}")
    assert gone_res.status_code == 404
