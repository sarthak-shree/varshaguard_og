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


def test_script_policy_and_forecast_inputs():
    client = website.app.test_client()
    policy = client.get("/login.html").headers["Content-Security-Policy"]
    assert "script-src-attr 'none'" in policy
    assert "'unsafe-inline'" not in policy
    assert "https://accounts.google.com/gsi/" in policy
    for lead in ("tomorrow", "73", "-1"):
        assert client.get("/api/bihar-live/fusion", query_string={"lead": lead}).status_code == 400


def test_weather_refresh_is_shared_by_simultaneous_readers(monkeypatch):
    import threading
    from concurrent.futures import ThreadPoolExecutor
    import requests
    from backend.bihar_live import public_weather, open_meteo_flood

    for module, fetch in [(public_weather, public_weather.get_rainfall_forecast),
                          (open_meteo_flood, open_meteo_flood.get_river_discharge_forecast)]:
        entered, finish = threading.Event(), threading.Event()
        calls = []
        def provider(*args, **kwargs):
            calls.append(1)
            entered.set()
            assert finish.wait(3)
            raise requests.ConnectionError()
        monkeypatch.setattr(module, "_cache", {})
        monkeypatch.setattr(module.requests, "get", provider)
        with ThreadPoolExecutor(2) as pool:
            first = pool.submit(fetch, "patna")
            assert entered.wait(3)
            second = pool.submit(fetch, "patna")
            finish.set()
            assert not first.result()["available"] and not second.result()["available"]
        assert calls == [1]
