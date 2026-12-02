import os
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.core.cache import fast_cache
from app.models.user import User, UserProfile
from app.models.organization import Institute
from app.models.institute_mgmt import (
    AttendanceAuditLog,
    AttendanceSession,
    InstituteCertificate,
    StudentSkill,
)
from app.services.skill_service import record_skill_evidence

TEST_DB_URL = "sqlite:///./test_phase3_suite.db"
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
    if os.path.exists("./test_phase3_suite.db"):
        os.remove("./test_phase3_suite.db")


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


def test_phase3_full_institute_attendance_skills_and_rbac(client: TestClient, db_session):
    # 1. Create Institute A, Institute B, Student 1, Student 2, Trainer 1
    inst_a_user, inst_a_hdr = _make_user(db_session, "inst_a@skillgen.test", "Alpha Institute Admin", "institute")
    inst_b_user, inst_b_hdr = _make_user(db_session, "inst_b@skillgen.test", "Beta Institute Admin", "institute")
    stu1, stu1_hdr = _make_user(db_session, "stu1@skillgen.test", "Student One", "student")
    stu2, stu2_hdr = _make_user(db_session, "stu2@skillgen.test", "Student Two", "student")
    trainer1, trainer1_hdr = _make_user(db_session, "trainer1@skillgen.test", "Trainer One", "student")

    # 2. Institute A profile & programme & batches
    res = client.put(
        "/api/v1/institutes/me",
        json={"institute_name": "Alpha Tech Academy", "city_state": "Bengaluru", "contact_email": "hello@alpha.edu"},
        headers=inst_a_hdr,
    )
    assert res.status_code == 200
    assert res.json()["institute_name"] == "Alpha Tech Academy"

    prog = client.post(
        "/api/v1/institutes/programmes",
        json={"title": "Applied AI Engineering", "code": "AI-101", "duration_weeks": 16, "skills_covered": ["Python", "FastAPI"]},
        headers=inst_a_hdr,
    )
    assert prog.status_code == 201
    prog_id = prog.json()["id"]

    b1 = client.post(
        "/api/v1/institutes/batches",
        json={"programme_id": prog_id, "batch_name": "Cohort Alpha-1", "max_capacity": 30},
        headers=inst_a_hdr,
    ).json()
    b2 = client.post(
        "/api/v1/institutes/batches",
        json={"programme_id": prog_id, "batch_name": "Cohort Alpha-2", "max_capacity": 30},
        headers=inst_a_hdr,
    ).json()

    # 3. Cross-institute isolation: Institute B cannot access Institute A's batch or students
    iso_res = client.post(
        f"/api/v1/institutes/batches/{b1['id']}/enroll",
        json={"student_email": stu1.email},
        headers=inst_b_hdr,
    )
    assert iso_res.status_code == 404

    # 4. Direct enrolment + duplicate active enrolment prevention
    enr1 = client.post(
        f"/api/v1/institutes/batches/{b1['id']}/enroll",
        json={"student_email": stu1.email, "roll_number": "A001"},
        headers=inst_a_hdr,
    )
    assert enr1.status_code == 201

    dup_enr = client.post(
        f"/api/v1/institutes/batches/{b1['id']}/enroll",
        json={"student_email": stu1.email},
        headers=inst_a_hdr,
    )
    assert dup_enr.status_code == 409

    # 5. Student invitation with explicit consent
    inv = client.post(
        "/api/v1/institutes/invitations",
        json={"invitee_email": stu2.email, "invitee_role": "student", "programme_id": prog_id, "batch_id": b2["id"], "roll_number": "A002"},
        headers=inst_a_hdr,
    )
    assert inv.status_code == 201
    inv_id = inv.json()["id"]

    my_invs = client.get("/api/v1/institutes/my-invitations", headers=stu2_hdr)
    assert my_invs.status_code == 200
    assert len(my_invs.json()) == 1

    # Accepting without consent fails
    no_consent = client.post(
        f"/api/v1/institutes/invitations/{inv_id}/respond",
        json={"action": "accept", "consent_accepted": False},
        headers=stu2_hdr,
    )
    assert no_consent.status_code == 400

    # Accepting with consent succeeds
    yes_consent = client.post(
        f"/api/v1/institutes/invitations/{inv_id}/respond",
        json={"action": "accept", "consent_accepted": True},
        headers=stu2_hdr,
    )
    assert yes_consent.status_code == 200

    # 6. Trainer management & strict batch RBAC
    tr_res = client.post(
        "/api/v1/institutes/trainers",
        json={"email": trainer1.email, "full_name": "Trainer One", "specialization": "Backend"},
        headers=inst_a_hdr,
    )
    assert tr_res.status_code == 201
    trainer_id = tr_res.json()["id"]

    assign_res = client.post(
        f"/api/v1/institutes/trainers/{trainer_id}/assign",
        json={"programme_id": prog_id, "batch_id": b1["id"], "role_label": "Lead Trainer"},
        headers=inst_a_hdr,
    )
    assert assign_res.status_code == 200

    # Trainer cannot create programmes (manager-only)
    assert client.post(
        "/api/v1/institutes/programmes",
        json={"title": "Unauthorized Prog"},
        headers=trainer1_hdr,
    ).status_code == 403

    # Trainer cannot start attendance session on unassigned Batch 2
    assert client.post(
        "/api/v1/institutes/attendance/sessions",
        json={"batch_id": b2["id"], "session_title": "Forbidden Session"},
        headers=trainer1_hdr,
    ).status_code == 403

    # Trainer CAN start attendance session on assigned Batch 1
    sess_res = client.post(
        "/api/v1/institutes/attendance/sessions",
        json={"batch_id": b1["id"], "session_title": "Morning AI Lab", "valid_minutes": 15},
        headers=trainer1_hdr,
    )
    assert sess_res.status_code == 201
    sess_id = sess_res.json()["id"]
    qr_token = sess_res.json()["qr_token"]

    # 7. Dynamic QR Attendance: valid scan, duplicate scan, unenrolled student, expired token
    scan_ok = client.post("/api/v1/institutes/attendance/scan", json={"qr_token": qr_token}, headers=stu1_hdr)
    assert scan_ok.status_code == 200
    assert scan_ok.json()["status"] == "present"

    scan_dup = client.post("/api/v1/institutes/attendance/scan", json={"qr_token": qr_token}, headers=stu1_hdr)
    assert scan_dup.status_code == 409

    # Stu2 is in Batch 2, NOT Batch 1
    scan_wrong_batch = client.post("/api/v1/institutes/attendance/scan", json={"qr_token": qr_token}, headers=stu2_hdr)
    assert scan_wrong_batch.status_code == 403

    # Expired token test
    sess_obj = db_session.query(AttendanceSession).filter(AttendanceSession.id == sess_id).first()
    sess_obj.token_expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
    db_session.commit()
    scan_expired = client.post("/api/v1/institutes/attendance/scan", json={"qr_token": qr_token}, headers=stu1_hdr)
    assert scan_expired.status_code == 400

    # Manual attendance correction requires reason & writes AttendanceAuditLog
    assert client.post(
        "/api/v1/institutes/attendance/manual",
        json={"session_id": sess_id, "student_user_id": stu1.id, "status": "late", "reason": ""},
        headers=trainer1_hdr,
    ).status_code == 422

    manual_ok = client.post(
        "/api/v1/institutes/attendance/manual",
        json={"session_id": sess_id, "student_user_id": stu1.id, "status": "late", "reason": "Arrived 10 mins late due to transit"},
        headers=trainer1_hdr,
    )
    assert manual_ok.status_code == 200
    audit_count = db_session.query(AttendanceAuditLog).filter(AttendanceAuditLog.attendance_record_id == manual_ok.json()["record_id"]).count()
    assert audit_count == 1

    # CSV export
    csv_res = client.get("/api/v1/institutes/attendance/reports?period=monthly&export_format=csv", headers=inst_a_hdr)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "Morning AI Lab" in csv_res.text

    # 8. Central Skill Repository rules
    # Course completion alone must NOT award Advanced (capped at Basic)
    record_skill_evidence(
        db=db_session,
        student_user_id=stu1.id,
        skill_names=["Python"],
        source_type="course_completion",
        source_id="course-1",
        source_title="Python Foundations",
        score_awarded=95.0,
    )
    db_session.commit()
    py_skill = db_session.query(StudentSkill).filter(StudentSkill.student_user_id == stu1.id, StudentSkill.skill_name == "Python").first()
    assert py_skill.proficiency_level == "Basic"
    assert py_skill.score <= 49.0

    # Institute assessment grading upgrades skill with verified evidence
    assess = client.post(
        "/api/v1/institutes/assessments",
        json={"programme_id": prog_id, "batch_id": b1["id"], "title": "Python Capstone", "skills_evaluated": ["Python"], "max_score": 100},
        headers=trainer1_hdr,
    ).json()
    sub = client.post(
        f"/api/v1/institutes/assessments/{assess['id']}/submit",
        json={"submission_notes": "Submitted repo"},
        headers=stu1_hdr,
    ).json()
    graded = client.post(
        f"/api/v1/institutes/assessments/{assess['id']}/submissions/{sub['id']}/grade",
        json={"score": 92.0, "feedback": "Strong architecture"},
        headers=trainer1_hdr,
    )
    assert graded.status_code == 200

    # Student skill correction request workflow (student cannot self-verify)
    my_skills = client.get("/api/v1/skills/me", headers=stu1_hdr).json()
    assert my_skills["summary"]["total_skills"] >= 1
    skill_id = my_skills["skills"][0]["id"]
    corr = client.post(
        "/api/v1/skills/me/correction-request",
        json={"student_skill_id": skill_id, "requested_level": "Advanced", "reason": "Scored 92% in capstone"},
        headers=stu1_hdr,
    )
    assert corr.status_code == 201
    corr_id = corr.json()["id"]

    # Student cannot approve their own correction request
    assert client.post(
        f"/api/v1/skills/correction-requests/{corr_id}/review",
        json={"action": "approve"},
        headers=stu1_hdr,
    ).status_code == 403

    # Assigned trainer approves correction request -> skill becomes Advanced & trainer_verified
    rev = client.post(
        f"/api/v1/skills/correction-requests/{corr_id}/review",
        json={"action": "approve", "review_notes": "Verified capstone", "awarded_score": 90.0},
        headers=trainer1_hdr,
    )
    assert rev.status_code == 200
    detail = client.get(f"/api/v1/skills/me/{skill_id}", headers=stu1_hdr).json()
    assert detail["verification_status"] == "trainer_verified"
    assert len(detail["history_items"]) >= 2

    # 9. Certificate issuance, duplicate prevention, public verification (unauthenticated), and revocation
    cert = client.post(
        "/api/v1/institutes/certificates",
        json={"programme_id": prog_id, "student_user_id": stu1.id, "certificate_title": "Applied AI Graduate", "grade_or_score": "A+"},
        headers=inst_a_hdr,
    )
    assert cert.status_code == 201
    ver_code = cert.json()["verification_code"]
    cert_id = cert.json()["id"]

    # Duplicate active certificate blocked
    assert client.post(
        "/api/v1/institutes/certificates",
        json={"programme_id": prog_id, "student_user_id": stu1.id, "certificate_title": "Applied AI Graduate"},
        headers=inst_a_hdr,
    ).status_code == 409

    # Public verification (no auth headers!)
    pub = client.get(f"/api/v1/institutes/certificates/verify/{ver_code}")
    assert pub.status_code == 200
    pub_json = pub.json()
    assert pub_json["valid"] is True
    assert pub_json["student_name"] == "Student One"
    assert "email" not in pub_json  # Must not leak private email

    # Revoke certificate
    rev_cert = client.post(
        f"/api/v1/institutes/certificates/{cert_id}/revoke",
        json={"reason": "Test revocation"},
        headers=inst_a_hdr,
    )
    assert rev_cert.status_code == 200
    pub_after = client.get(f"/api/v1/institutes/certificates/verify/{ver_code}").json()
    assert pub_after["valid"] is False
    assert pub_after["status"] == "revoked"

    # 10. Dashboard real metrics
    dash = client.get("/api/v1/institutes/dashboard", headers=inst_a_hdr)
    assert dash.status_code == 200
    assert dash.json()["metrics"]["total_students"] == 2
    assert dash.json()["metrics"]["active_programmes"] == 1
    assert dash.json()["metrics"]["total_trainers"] == 1
