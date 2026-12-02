import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.main import app
from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.core.cache import fast_cache
from app.models.user import User, UserProfile
from app.models.community import Community, CommunityChannel

TEST_DB_URL = "sqlite:///./test_community_messaging.db"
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


def test_community_channel_messaging_complete_workflow(client: TestClient, db_session):
    u = User(
        email="chat_student@example.com",
        hashed_password=hash_password("StrongPass123!"),
        role="student",
        is_verified=True,
        is_active=True,
        is_onboarded=True,
        is_new_user=False,
    )
    db_session.add(u)
    db_session.flush()
    db_session.add(UserProfile(user_id=u.id, full_name="Riya Chat"))

    c1 = Community(name="Python Builders", slug="python-builders", description="Python dev group", category="Technology", member_count=0)
    c2 = Community(name="AI Researchers", slug="ai-researchers", description="AI group", category="AI", member_count=0)
    db_session.add_all([c1, c2])
    db_session.flush()

    ch1 = CommunityChannel(community_id=c1.id, name="general", description="General chat")
    ch2 = CommunityChannel(community_id=c1.id, name="help-desk", description="Help")
    ch3 = CommunityChannel(community_id=c2.id, name="papers", description="Papers")
    db_session.add_all([ch1, ch2, ch3])
    db_session.commit()

    token = create_access_token(subject=u.id)
    hdr = {"Authorization": f"Bearer {token}"}

    # 1. Unauthenticated / invalid token -> 401
    assert client.post(f"/api/v1/communities/channels/{ch1.id}/messages", json={"message_text": "Hi"}).status_code == 401
    assert client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"message_text": "Hi"},
        headers={"Authorization": "Bearer invalid.jwt.token"},
    ).status_code == 401

    # 2. Sending without community membership -> 403
    no_mem = client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"message_text": "Hello before joining"},
        headers=hdr,
    )
    assert no_mem.status_code == 403
    assert "join this community" in no_mem.json()["detail"].lower()

    # 3. Join community 1
    join_res = client.post(f"/api/v1/communities/{c1.id}/join", headers=hdr)
    assert join_res.status_code == 200
    assert join_res.json()["joined"] is True

    # 4. Empty message rejected -> 400
    empty_res = client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"message_text": "   "},
        headers=hdr,
    )
    assert empty_res.status_code == 400

    # 5. Mismatched channel_id rejected -> 400
    mismatch_res = client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"channel_id": ch2.id, "message_text": "Wrong channel"},
        headers=hdr,
    )
    assert mismatch_res.status_code == 400

    # 6. Send normal text message (without channel_id in body AND with channel_id in body)
    m1 = client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"message_text": "Hello SkillGen peers!"},
        headers=hdr,
    )
    assert m1.status_code == 200
    assert m1.json()["message_text"] == "Hello SkillGen peers!"
    assert m1.json()["user_name"] == "Riya Chat"

    # 7. Send message with numbers and special characters
    special_txt = "Check v2.0 @ 100% — #1 & <test> [ok]!"
    m2 = client.post(
        f"/api/v1/communities/channels/{ch1.id}/messages",
        json={"channel_id": ch1.id, "message_text": special_txt},
        headers=hdr,
    )
    assert m2.status_code == 200
    assert m2.json()["message_text"] == special_txt

    # 8. Verify persistence on reload (GET messages) and channel isolation
    ch1_msgs = client.get(f"/api/v1/communities/channels/{ch1.id}/messages").json()
    assert len(ch1_msgs) == 2
    assert ch1_msgs[0]["message_text"] == "Hello SkillGen peers!"
    assert ch1_msgs[1]["message_text"] == special_txt
    assert ch1_msgs[0]["created_at"] is not None

    ch2_msgs = client.get(f"/api/v1/communities/channels/{ch2.id}/messages").json()
    assert len(ch2_msgs) == 0

    # 9. Switch to ch2 and send a message
    m3 = client.post(
        f"/api/v1/communities/channels/{ch2.id}/messages",
        json={"channel_id": ch2.id, "message_text": "Need help with FastAPI"},
        headers=hdr,
    )
    assert m3.status_code == 200
    assert len(client.get(f"/api/v1/communities/channels/{ch2.id}/messages").json()) == 1

    # 10. Join community 2 and send a message in ch3
    assert client.post(f"/api/v1/communities/{c2.id}/join", headers=hdr).status_code == 200
    m4 = client.post(
        f"/api/v1/communities/channels/{ch3.id}/messages",
        json={"channel_id": ch3.id, "message_text": "Attention Is All You Need"},
        headers=hdr,
    )
    assert m4.status_code == 200
