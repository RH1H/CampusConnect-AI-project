from fastapi.testclient import TestClient
from app.config import settings
from app.main import app


client = TestClient(app)


def test_health_open() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "ortools_ready" in body


def test_service_auth_enforced() -> None:
    res = client.get("/ml/model-info?institution_token=inst-1")
    assert res.status_code == 401

    res_ok = client.get(
        "/ml/model-info?institution_token=inst-1",
        headers={"X-Service-Key": settings.service_key},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["status"] == "insufficient_data"