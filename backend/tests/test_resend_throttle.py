# Resend throttle + 429 retry tests (email_service._send_via_resend) - fully mocked, no network.
# Plus regression sanity for POST /api/admin/orders/remind-all (statuses [] -> 400, no real sends).
import asyncio
import os
import sys
import time

import httpx
import pytest
import requests

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import email_service  # noqa: E402


RESEND_CFG = {
    "provider": "resend",
    "resend_api_key": "re_TEST_fake_key",
    "from_email": "noreply@test.example.com",
    "from_name": "TEST Donas",
}


class FakeResend:
    """Simulates Resend: 429 if two posts arrive < min_gap apart, or as scripted."""

    def __init__(self, min_gap=0.5, script=None):
        self.min_gap = min_gap
        self.script = list(script or [])
        self.calls = []  # monotonic timestamps of real posts
        self.statuses = []

    async def post(self, client_self, url, headers=None, json=None, **kw):
        now = time.monotonic()
        prev = self.calls[-1] if self.calls else None
        self.calls.append(now)
        req = httpx.Request("POST", url)
        assert url == "https://api.resend.com/emails"
        assert headers["Authorization"] == "Bearer re_TEST_fake_key"
        if self.script:
            code = self.script.pop(0)
        elif prev is not None and now - prev < self.min_gap:
            code = 429
        else:
            code = 200
        self.statuses.append(code)
        if code == 429:
            return httpx.Response(429, headers={"retry-after": "1"}, json={"message": "rate limit"}, request=req)
        return httpx.Response(200, json={"id": "abc"}, request=req)


@pytest.fixture
def resend_env(monkeypatch):
    monkeypatch.setattr(email_service, "_cfg", dict(RESEND_CFG))
    # fresh lock/last-time per test (each test uses its own event loop via asyncio.run)
    monkeypatch.setattr(email_service, "_resend_lock", asyncio.Lock())
    monkeypatch.setattr(email_service, "_resend_last", 0.0)

    def install(fake):
        async def _post(self, url, *a, **kw):
            return await fake.post(self, url, *a, **kw)
        monkeypatch.setattr(httpx.AsyncClient, "post", _post)
        return fake
    return install


def _send(i):
    return email_service._send_via_emergent(
        to=f"test{i}@example.com", subject=f"TEST lembrete {i}",
        html_body="<p>Ola, seu pedido esta pendente.</p>", text_body="Ola",
    )


def test_use_resend_active(resend_env):
    assert email_service._use_resend() is True


def test_12_concurrent_sends_all_succeed_and_spaced(resend_env):
    fake = resend_env(FakeResend(min_gap=0.5))

    async def run():
        return await asyncio.gather(*[_send(i) for i in range(12)], return_exceptions=True)

    t0 = time.monotonic()
    results = asyncio.run(run())
    elapsed = time.monotonic() - t0
    errs = [r for r in results if isinstance(r, Exception)]
    assert not errs, f"failures: {errs}"
    assert results == ["abc"] * 12
    assert 429 not in fake.statuses, f"got 429s: {fake.statuses}"
    assert len(fake.calls) == 12
    gaps = [b - a for a, b in zip(fake.calls, fake.calls[1:])]
    assert min(gaps) >= 0.55, f"gaps too small: {gaps}"
    print(f"12 sends in {elapsed:.2f}s, min gap {min(gaps):.3f}s")


def test_single_429_then_200_is_retried(resend_env):
    fake = resend_env(FakeResend(min_gap=0.0, script=[429, 200]))
    t0 = time.monotonic()
    res = asyncio.run(_send(1))
    assert res == "abc"
    assert fake.statuses == [429, 200]
    # honored retry-after: 1 s
    assert fake.calls[1] - fake.calls[0] >= 0.95
    assert time.monotonic() - t0 < 5


def test_persistent_429_raises_after_4_attempts(resend_env):
    fake = resend_env(FakeResend(min_gap=0.0, script=[429, 429, 429, 429, 200]))
    with pytest.raises(RuntimeError) as ei:
        asyncio.run(_send(1))
    assert "HTTP 429" in str(ei.value)
    assert len(fake.calls) == 4


def test_non_429_error_not_retried(resend_env):
    class F(FakeResend):
        async def post(self, client_self, url, headers=None, json=None, **kw):
            self.calls.append(time.monotonic())
            return httpx.Response(422, json={"message": "bad from"}, request=httpx.Request("POST", url))
    fake = resend_env(F())
    with pytest.raises(RuntimeError) as ei:
        asyncio.run(_send(1))
    assert "HTTP 422" in str(ei.value)
    assert len(fake.calls) == 1


# ---- Regression: live API (no e-mails sent) ----
def _base_url():
    url = os.environ.get("REACT_APP_BACKEND_URL")
    if not url:
        with open("/app/frontend/.env") as f:
            for line in f:
                if line.startswith("REACT_APP_BACKEND_URL="):
                    url = line.split("=", 1)[1].strip()
    return url.rstrip("/")


def test_remind_all_empty_statuses_400():
    base = _base_url()
    r = requests.post(f"{base}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"}, timeout=20)
    assert r.status_code == 200, r.text
    tok = r.json().get("token") or r.json().get("access_token")
    assert tok
    r = requests.post(f"{base}/api/admin/orders/remind-all", json={"statuses": []},
                      headers={"Authorization": f"Bearer {tok}"}, timeout=30)
    assert r.status_code == 400
    assert "Selecione ao menos um status" in r.json().get("detail", "")


def test_remind_all_requires_auth():
    r = requests.post(f"{_base_url()}/api/admin/orders/remind-all", json={"statuses": []}, timeout=20)
    assert r.status_code in (401, 403)
