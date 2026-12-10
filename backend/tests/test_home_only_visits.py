"""Tests: POST /api/visits logs only home-page accesses; funnel pages are skipped.
Admin visits/activity feeds only contain path '/' entries."""
import os
import uuid
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN_USER = "donas"
ADMIN_PASS = "Seinao10@@"

FUNNEL_PATHS = ["/pix", "/pagamento", "/checkout", "/camarote/aura", "/ingresso/frisas", "/meus-pedidos"]
HOME_PATHS = ["/", "/riocarnaval", "/rio-carnaval.html"]


def _client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _admin_token(s):
    r = s.post(f"{BASE_URL}/api/admin/login", json={"username": ADMIN_USER, "password": ADMIN_PASS})
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


class TestFunnelSkipped:
    def test_funnel_paths_skipped(self):
        s = _client()
        for p in FUNNEL_PATHS:
            vid = f"TEST_{uuid.uuid4()}"
            r = s.post(f"{BASE_URL}/api/visits", json={
                "path": p, "visitor_id": vid, "session_id": vid,
            })
            assert r.status_code == 200, f"{p}: {r.status_code} {r.text}"
            data = r.json()
            assert data.get("skipped") is True, f"{p} not skipped: {data}"
            assert data.get("ok") is True


class TestHomeLogged:
    def test_home_aliases_create_one_entry_with_root_path(self):
        s = _client()
        admin = _admin_token(s)
        auth = {"Authorization": f"Bearer {admin}"}
        for p in HOME_PATHS:
            # NEW visitor/session each time -> should create exactly one entry
            vid = f"TEST_{uuid.uuid4()}"
            sid = f"TEST_{uuid.uuid4()}"
            r1 = s.post(f"{BASE_URL}/api/visits", json={"path": p, "visitor_id": vid, "session_id": sid})
            assert r1.status_code == 200, f"{p}: {r1.text}"
            d1 = r1.json()
            assert d1.get("ok") is True and not d1.get("skipped"), f"{p} first call: {d1}"
            # second call with same session dedupes
            r2 = s.post(f"{BASE_URL}/api/visits", json={"path": p, "visitor_id": vid, "session_id": sid})
            assert r2.status_code == 200
            d2 = r2.json()
            assert d2.get("deduped") is True, f"{p} second call not deduped: {d2}"

            # verify it's stored with path '/'
            vr = s.get(f"{BASE_URL}/api/admin/visits", headers=auth)
            assert vr.status_code == 200
            match = [v for v in vr.json() if v.get("session_id") == sid]
            assert len(match) == 1, f"{p}: expected 1 stored entry, got {len(match)}"
            assert match[0]["path"] == "/", f"{p} stored with path {match[0]['path']}"

    def test_admin_visits_only_home(self):
        s = _client()
        admin = _admin_token(s)
        auth = {"Authorization": f"Bearer {admin}"}
        vr = s.get(f"{BASE_URL}/api/admin/visits", headers=auth)
        assert vr.status_code == 200
        paths = {v.get("path") for v in vr.json()}
        assert paths <= {"/"}, f"admin/visits has non-home paths: {paths}"

    def test_admin_activity_visit_entries_only_home(self):
        s = _client()
        admin = _admin_token(s)
        auth = {"Authorization": f"Bearer {admin}"}
        ar = s.get(f"{BASE_URL}/api/admin/activity?limit=100", headers=auth)
        assert ar.status_code == 200
        body = ar.json()
        feed = body if isinstance(body, list) else body.get("events") or body.get("activity") or []
        bad_names = {"Pagamento PIX", "Checkout", "Pagamento", "Meus Pedidos"}
        for e in feed:
            if e.get("kind") == "visit":
                assert e.get("path") == "/", f"visit entry non-home path: {e}"
                assert e.get("page_name") not in bad_names, f"visit entry bad name: {e}"


class TestAdminAuth:
    def test_admin_visits_requires_auth(self):
        s = _client()
        r = s.get(f"{BASE_URL}/api/admin/visits")
        assert r.status_code == 401
