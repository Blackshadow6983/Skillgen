import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.cache import fast_cache
from app.main import app
from app.services.seed_data import seed_database

TEST_DB_URL = "sqlite:///./test_phase1_roles.db"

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
    if os.path.exists("./test_phase1_roles.db"):
        os.remove("./test_phase1_roles.db")


def test_additive_schema_tables_present(client):
    insp = inspect(engine_test)
    tables = set(insp.get_table_names())
    assert "organizations" in tables
    assert "institutes" in tables
    assert "users" in tables
    assert "careers" in tables
    assert "courses" in tables


def test_role_signup_validation(client):
    # Organization without company_name -> 422
    res_org = client.post("/api/v1/auth/sign-up", json={
        "role": "organization",
        "full_name": "Org Admin",
        "email": "missing_org@example.com",
        "password": "Password123!",
    })
    assert res_org.status_code == 422

    # Institute without institute_name -> 422
    res_inst = client.post("/api/v1/auth/sign-up", json={
        "role": "institute",
        "full_name": "Inst Dean",
        "email": "missing_inst@example.com",
        "password": "Password123!",
    })
    assert res_inst.status_code == 422


def test_organization_institute_student_rbac_and_verification(client):
    # 1. Register Organization
    org_signup = client.post("/api/v1/auth/sign-up", json={
        "role": "organization",
        "full_name": "Priya Sharma",
        "email": "hr@acmetech.example.com",
        "password": "OrgPassword123!",
        "company_name": "Acme Tech Pvt Ltd",
        "industry": "Software",
        "location": "Bengaluru",
        "website": "https://acmetech.example.com",
    })
    assert org_signup.status_code == 201
    org_otp = org_signup.json()["dev_otp"]
    org_verify = client.post("/api/v1/auth/verify-otp", json={
        "email": "hr@acmetech.example.com",
        "otp": org_otp,
    })
    assert org_verify.status_code == 200
    org_token = org_verify.json()["access_token"]
    assert org_verify.json()["user"]["role"] == "organization"
    assert org_verify.json()["user"]["organization"]["company_name"] == "Acme Tech Pvt Ltd"
    org_id = org_verify.json()["user"]["organization"]["id"]

    # 2. Register Institute
    inst_signup = client.post("/api/v1/auth/sign-up", json={
        "role": "institute",
        "full_name": "Dr. Rajesh Verma",
        "email": "dean@puneengg.example.edu",
        "password": "InstPassword123!",
        "institute_name": "Pune Engineering College",
        "institute_type": "College",
        "accreditation": "NAAC A+",
        "city_state": "Pune, Maharashtra",
    })
    assert inst_signup.status_code == 201
    inst_otp = inst_signup.json()["dev_otp"]
    inst_verify = client.post("/api/v1/auth/verify-otp", json={
        "email": "dean@puneengg.example.edu",
        "otp": inst_otp,
    })
    assert inst_verify.status_code == 200
    inst_token = inst_verify.json()["access_token"]
    assert inst_verify.json()["user"]["role"] == "institute"
    assert inst_verify.json()["user"]["institute"]["institute_name"] == "Pune Engineering College"
    inst_id = inst_verify.json()["user"]["institute"]["id"]

    # 3. Register Student
    stu_signup = client.post("/api/v1/auth/sign-up", json={
        "role": "student",
        "full_name": "Rohan Student",
        "email": "rohan@student.example.com",
        "password": "StuPassword123!",
        "current_education": "Undergraduate",
    })
    assert stu_signup.status_code == 201
    stu_verify = client.post("/api/v1/auth/verify-otp", json={
        "email": "rohan@student.example.com",
        "otp": stu_signup.json()["dev_otp"],
    })
    assert stu_verify.status_code == 200
    stu_token = stu_verify.json()["access_token"]
    assert stu_verify.json()["user"]["role"] == "student"

    # 4. RBAC Enforcement (403 across roles)
    assert client.get("/api/v1/organizations/me", headers={"Authorization": f"Bearer {stu_token}"}).status_code == 403
    assert client.get("/api/v1/institutes/me", headers={"Authorization": f"Bearer {stu_token}"}).status_code == 403
    assert client.get("/api/v1/institutes/me", headers={"Authorization": f"Bearer {org_token}"}).status_code == 403
    assert client.get("/api/v1/organizations/me", headers={"Authorization": f"Bearer {inst_token}"}).status_code == 403
    assert client.get("/api/v1/admin/organizations", headers={"Authorization": f"Bearer {org_token}"}).status_code == 403
    assert client.get("/api/v1/admin/institutes", headers={"Authorization": f"Bearer {inst_token}"}).status_code == 403

    # 5. Organization & Institute dashboard + profile update
    org_dash = client.get("/api/v1/organizations/dashboard", headers={"Authorization": f"Bearer {org_token}"})
    assert org_dash.status_code == 200
    assert org_dash.json()["stats"]["posted_assignments"] == 0

    org_upd = client.put("/api/v1/organizations/me", json={"industry": "AI & Cloud"}, headers={"Authorization": f"Bearer {org_token}"})
    assert org_upd.status_code == 200
    assert org_upd.json()["industry"] == "AI & Cloud"

    inst_dash = client.get("/api/v1/institutes/dashboard", headers={"Authorization": f"Bearer {inst_token}"})
    assert inst_dash.status_code == 200
    assert inst_dash.json()["stats"]["enrolled_students"] == 0

    inst_upd = client.put("/api/v1/institutes/me", json={"accreditation": "NBA & NAAC A+"}, headers={"Authorization": f"Bearer {inst_token}"})
    assert inst_upd.status_code == 200
    assert inst_upd.json()["accreditation"] == "NBA & NAAC A+"

    # 6. Admin verification of Organization and Institute
    admin_token = client.post("/api/v1/auth/sign-in", json={
        "email": "admin@skillgen.io",
        "password": "AdminPass123!",
    }).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    orgs_list = client.get("/api/v1/admin/organizations", headers=admin_headers)
    assert orgs_list.status_code == 200
    assert any(o["id"] == org_id for o in orgs_list.json())

    ver_org = client.put(f"/api/v1/admin/organizations/{org_id}/verify", json={"is_verified": True}, headers=admin_headers)
    assert ver_org.status_code == 200
    assert ver_org.json()["is_verified"] is True

    ver_inst = client.put(f"/api/v1/admin/institutes/{inst_id}/verify", json={"is_verified": True}, headers=admin_headers)
    assert ver_inst.status_code == 200
    assert ver_inst.json()["is_verified"] is True
