from threading import BoundedSemaphore

from backend import app as website


def test_android_and_web_origins(monkeypatch):
    client = website.app.test_client()
    monkeypatch.setattr(website, "request_assistant_answer", lambda *args: "ok")
    for origin in ("http://localhost", website.ANDROID_ORIGIN):
        result = client.post("/api/assistant", json={"message": "Hello"}, headers={"Origin": origin})
        assert result.status_code == 200
        if origin == website.ANDROID_ORIGIN:
            assert result.headers["Access-Control-Allow-Origin"] == origin
    for path in ("/api/assistant", "/api/assistant/voice", "/api/auth/logout"):
        response = client.post(path, headers={"Origin": "https://unrelated.example"})
        assert response.status_code == 403
        assert "Access-Control-Allow-Origin" not in response.headers


def test_invalid_input_does_not_call_provider(monkeypatch):
    monkeypatch.setattr(website, "request_assistant_answer", lambda *args: 1 / 0)
    client = website.app.test_client()
    for payload in ([1], {"message": 123}, {"message": "x" * 2001},
                    {"message": "hello", "context": ["unknown"]}):
        assert client.post("/api/assistant", json=payload).status_code == 400


def test_worker_capacity_and_recovery(monkeypatch):
    slots = BoundedSemaphore(1)
    monkeypatch.setattr(website, "assistant_slots", slots)
    client = website.app.test_client()
    with slots:
        for path in ("/api/assistant", "/api/assistant/voice"):
            assert client.post(path).status_code == 429
    assert client.post("/api/assistant", json={}).status_code == 400
    assert slots.acquire(blocking=False)


def test_public_responses_and_browser_headers(monkeypatch):
    monkeypatch.setattr(website, "load_model", lambda: {"ok": False, "error": "internal detail"})
    result = website.app.test_client().get("/api/health")
    assert b"internal detail" not in result.data
    assert result.headers["X-Frame-Options"] == "DENY"
    assert result.headers["X-Content-Type-Options"] == "nosniff"
