import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.models.career import Career, CareerCategory, CareerExam, CareerSkill

client = TestClient(app)

def get_auth_token():
    res = client.post("/api/v1/auth/sign-in", json={
        "email": "admin@skillgen.io",
        "password": "AdminPass123!"
    })
    return res.json().get("access_token")

def test_all_60_careers_exist():
    """Verify that exactly 60 careers exist in database."""
    with SessionLocal() as db:
        count = db.query(Career).count()
        assert count == 60, f"Expected 60 careers, found {count}"

def test_11_categories_exist():
    """Verify all 11 categories are present and populated."""
    expected_categories = [
        "Engineering & Technology",
        "Medical & Healthcare",
        "Law",
        "Management & Business",
        "Government Administrative Services",
        "Police & Law Enforcement",
        "Defence Services",
        "Banking & Finance",
        "Government & Public Sector",
        "Education & Research",
        "Creative & Media"
    ]
    with SessionLocal() as db:
        categories = db.query(CareerCategory).all()
        cat_names = {c.name for c in categories}
        for exp in expected_categories:
            assert exp in cat_names, f"Category '{exp}' missing from database"
            cat = next(c for c in categories if c.name == exp)
            career_count = db.query(Career).filter(Career.category_id == cat.id).count()
            assert career_count > 0, f"Category '{exp}' has 0 careers"

def test_career_search_and_filters():
    """Test filtering by category, sector, work_type, and search query."""
    # 1. Search by title
    res = client.get("/api/v1/careers/list?search=Software")
    assert res.status_code == 200
    data = res.json()
    assert any(c["title"] == "Software Engineer" for c in data)

    # 2. Filter by Government sector
    res_govt = client.get("/api/v1/careers/list?sector=Government")
    assert res_govt.status_code == 200
    govt_careers = res_govt.json()
    assert len(govt_careers) >= 15
    for c in govt_careers:
        assert c["sector"] == "Government"

    # 3. Filter by Technical work type
    res_tech = client.get("/api/v1/careers/list?work_type=Technical")
    assert res_tech.status_code == 200
    tech_careers = res_tech.json()
    assert len(tech_careers) >= 10
    for c in tech_careers:
        assert c["work_type"] == "Technical"

def test_detailed_career_profile():
    """Test fetching single career with full relational children."""
    res = client.get("/api/v1/careers/list?search=IAS Officer")
    assert res.status_code == 200
    ias_list = res.json()
    assert len(ias_list) > 0
    ias_id = ias_list[0]["id"]

    res_single = client.get(f"/api/v1/careers/{ias_id}")
    assert res_single.status_code == 200
    career = res_single.json()
    assert career["title"] == "IAS Officer"
    assert career["sector"] == "Government"
    assert career["is_government"] is True
    assert career["official_website"] == "https://upsc.gov.in"
    assert "starting_salary" in career and "₹" in career["starting_salary"]
    assert "experienced_salary" in career and "₹" in career["experienced_salary"]
    assert len(career["responsibilities"]) > 0
    assert len(career["required_skills"]) > 0
    assert len(career["exams"]) > 0
    assert any("UPSC" in ex["exam_name"] or "Civil Services" in ex["exam_name"] for ex in career["exams"])
    assert career["eligibility_criteria"]["min_qualification"] is not None

def test_subject_to_career_matching():
    """Test subject-to-career recommendation engine across extended streams."""
    token = get_auth_token()
    headers = {"Authorization": f"Bearer {token}"}

    # Fetch streams
    s_res = client.get("/api/v1/subjects/streams")
    assert s_res.status_code == 200
    streams = s_res.json()
    assert len(streams) >= 3

    # Pick Science PCM stream
    hsc_stream = next((s for s in streams if s["code"] == "HSC_SCIENCE"), streams[0])
    ratings = [
        {"subject_id": s["id"], "interest_rating": 5}
        for s in hsc_stream["subjects"]
    ]

    match_res = client.post(
        "/api/v1/subjects/match-careers",
        json={
            "stream_id": hsc_stream["id"],
            "ratings": ratings
        },
        headers=headers
    )
    assert match_res.status_code == 200
    matches = match_res.json()
    assert len(matches) > 0
    top_match = matches[0]
    assert "match_percentage" in top_match
    assert top_match["match_percentage"] > 50
    assert "why_matched" in top_match

def test_career_comparison():
    """Test side-by-side comparison endpoint."""
    res = client.get("/api/v1/careers/list")
    assert res.status_code == 200
    careers = res.json()
    assert len(careers) >= 2

    ids = [careers[0]["id"], careers[1]["id"]]
    comp_res = client.post("/api/v1/careers/compare", json={"career_ids": ids})
    assert comp_res.status_code == 200
    data = comp_res.json()
    assert len(data) == 2
    returned_ids = {c["id"] for c in data}
    assert returned_ids == set(ids)
