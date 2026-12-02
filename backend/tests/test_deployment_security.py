import os
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db
from app.core.cache import fast_cache
from app.main import app
from app.models.deployment import Deployment
from app.services.seed_data import seed_database

TEST_DB_URL = "sqlite:///./test_deployment_security.db"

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
    if os.path.exists("./test_deployment_security.db"):
        os.remove("./test_deployment_security.db")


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


def test_real_deployment_validation_security_and_ownership(client: TestClient):
    tok1 = _register_and_login(client, "deploy_owner@example.com", "DeployPass123!", "Deploy Owner")
    tok2 = _register_and_login(client, "deploy_other@example.com", "DeployPass123!", "Deploy Other")
    h1 = {"Authorization": f"Bearer {tok1}"}
    h2 = {"Authorization": f"Bearer {tok2}"}

    # 1. Connecting GitHub without a token fails (no fake username fallback)
    bad_gh = client.post("/api/v1/deployments/github/connect", headers=h1, json={})
    assert bad_gh.status_code == 400

    # 2. Deploying without GitHub or Vercel token fails cleanly (no fake Successful deployment)
    bad_dep = client.post("/api/v1/deployments/deploy", headers=h1, json={
        "project_name": "my-app",
        "repository_name": "owner/my-app",
        "branch": "main",
        "framework": "React / Vite",
        "provider": "Vercel",
    })
    assert bad_dep.status_code == 400

    # 3. File upload rejects path traversal and executable files
    traversal = client.post("/api/v1/deployments/deploy-files", headers=h1, json={
        "project_name": "bad-files",
        "provider": "Vercel",
        "files": [{"file": "../secret.txt", "data": "abc", "encoding": "utf-8"}],
    })
    assert traversal.status_code == 400

    exe_upload = client.post("/api/v1/deployments/deploy-files", headers=h1, json={
        "project_name": "bad-exe",
        "provider": "Vercel",
        "files": [{"file": "payload.exe", "data": "TVqQ", "encoding": "base64"}],
    })
    assert exe_upload.status_code == 400

    # 4. Webhook rejects missing/invalid signature
    wh = client.post("/api/v1/deployments/webhooks/vercel", json={"type": "deployment.succeeded"})
    assert wh.status_code == 401

    # 5. Deployment ownership isolation (Student 2 cannot sync/redeploy/delete Student 1's deployment)
    with TestingSessionLocal() as db:
        owner_id = client.get("/api/v1/auth/me", headers=h1).json()["id"]
        dep = Deployment(
            user_id=owner_id,
            project_name="owned-project",
            repository_name="owner/repo",
            branch="main",
            framework="React / Vite",
            provider="Vercel",
            status="Queued",
        )
        db.add(dep)
        db.commit()
        db.refresh(dep)
        dep_id = dep.id

    assert client.get(f"/api/v1/deployments/{dep_id}/sync", headers=h2).status_code == 404
    assert client.post(f"/api/v1/deployments/{dep_id}/redeploy", headers=h2).status_code == 404
    assert client.delete(f"/api/v1/deployments/{dep_id}", headers=h2).status_code == 404
    assert client.delete(f"/api/v1/deployments/{dep_id}", headers=h1).status_code == 200
