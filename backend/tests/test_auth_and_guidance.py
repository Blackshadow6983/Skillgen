import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.security import hash_password, verify_password, generate_otp, hash_otp, verify_otp

client = TestClient(app)

def test_argon2_hashing():
    pwd = "StudentSecurePassword99!"
    hashed = hash_password(pwd)
    assert hashed != pwd
    assert verify_password(pwd, hashed) is True
    assert verify_password("WrongPassword!", hashed) is False

def test_otp_generation_and_hashing():
    otp = generate_otp()
    assert len(otp) == 6
    assert otp.isdigit()
    h = hash_otp(otp)
    assert verify_otp(otp, h) is True
    assert verify_otp("000000", h) is False

def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"

def test_career_guidance_categories_and_questions():
    cat_res = client.get("/api/v1/careers/categories")
    assert cat_res.status_code == 200
    assert len(cat_res.json()) >= 4

    q_res = client.get("/api/v1/careers/questions/assessment")
    assert q_res.status_code == 200
    assert len(q_res.json()) == 10

def test_education_streams_and_subjects():
    streams_res = client.get("/api/v1/subjects/streams")
    assert streams_res.status_code == 200
    streams = streams_res.json()
    assert len(streams) >= 3
    # Check Diploma CS has DCN, DBMS, CLC
    diploma = next((s for s in streams if s["code"] == "DIPLOMA_CS"), None)
    assert diploma is not None
    subject_codes = [sub["code"] for sub in diploma["subjects"]]
    assert "DCN" in subject_codes
    assert "CLC" in subject_codes
    assert "DBMS" in subject_codes

def test_course_providers_and_catalogue():
    p_res = client.get("/api/v1/courses/providers")
    assert p_res.status_code == 200
    providers = p_res.json()
    p_names = [p["name"] for p in providers]
    assert "AWS Skill Builder" in p_names
    assert "Coursera" in p_names
    assert "Cisco Networking Academy" in p_names

    c_res = client.get("/api/v1/courses/list")
    assert c_res.status_code == 200
    courses = c_res.json()
    assert len(courses) >= 5

def test_communities_and_channels():
    comms_res = client.get("/api/v1/communities/list")
    assert comms_res.status_code == 200
    comms = comms_res.json()
    assert len(comms) >= 8
    cloud_comm = next((c for c in comms if c["slug"] == "cloud-computing"), None)
    assert cloud_comm is not None
    ch_names = [ch["name"] for ch in cloud_comm["channels"]]
    assert "general" in ch_names
    assert "doubts" in ch_names

def test_hackathons_catalogue():
    h_res = client.get("/api/v1/hackathons/list")
    assert h_res.status_code == 200
    hacks = h_res.json()
    assert len(hacks) >= 3
    titles = [h["title"] for h in hacks]
    assert any("Smart India Hackathon" in t for t in titles)

def test_admin_sign_in():
    res = client.post("/api/v1/auth/sign-in", json={
        "email": "admin@skillgen.io",
        "password": "AdminPass123!"
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["user"]["role"] == "admin"
    assert data["user"]["is_verified"] is True
