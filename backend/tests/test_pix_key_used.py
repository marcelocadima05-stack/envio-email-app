# Per-order PIX key snapshot (pix_key_used / pix_key_history) — API-level regression
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
KEY1 = "chave-um@teste.com"
KEY2 = "chave-dois@teste.com"


def _payload():
    return {
        "event_slug": "rio-carnaval-2027", "event_title": "TEST_PixKey", "venue": "TEST venue",
        "poster": "/rir-images/slide-1.jpg", "session_label": "Sab", "sector_name": "TEST - Inteira",
        "qty": 1, "subtotal": 100.0, "service_fee": 10.0, "total": 110.0, "customer_name": "TEST_PixKey",
        "items": [{"sector": "TEST", "ticket": "Inteira", "unit": 100, "fee": 10, "qty": 1}],
    }


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    orig = s.get(f"{BASE_URL}/api/admin/payment").json()
    created = []
    s.created = created
    yield s
    for oid in created:
        s.delete(f"{BASE_URL}/api/admin/orders/{oid}")
    s.post(f"{BASE_URL}/api/admin/payment", json={
        "pix_key": orig.get("pix_key", ""), "merchant_name": orig.get("merchant_name", "TICKETMASTER BRASIL"),
        "merchant_city": orig.get("merchant_city", "SAO PAULO")})


def _set_key(admin, key):
    r = admin.post(f"{BASE_URL}/api/admin/payment", json={"pix_key": key, "merchant_name": "TICKETMASTER BRASIL", "merchant_city": "SAO PAULO"})
    assert r.status_code == 200


def _create(admin, guest):
    r = requests.post(f"{BASE_URL}/api/orders", json=_payload(), headers={"X-Guest-Id": guest})
    assert r.status_code == 200, r.text
    o = r.json()
    admin.created.append(o["id"])
    return o


def _admin_order(admin, oid):
    r = admin.get(f"{BASE_URL}/api/admin/orders/{oid}")
    assert r.status_code == 200
    return r.json()


def test_full_flow_key_snapshot_and_history(admin):
    g1, g2 = "TEST_g_" + uuid.uuid4().hex, "TEST_g_" + uuid.uuid4().hex
    _set_key(admin, KEY1)
    o1 = _create(admin, g1)
    assert _admin_order(admin, o1["id"]).get("pix_key_used") in (None, "")
    r = requests.post(f"{BASE_URL}/api/orders/{o1['id']}/pix-key-used", headers={"X-Guest-Id": g1})
    assert r.status_code == 200 and r.json()["ok"] is True
    d1 = _admin_order(admin, o1["id"])
    assert d1["pix_key_used"] == KEY1 and len(d1["pix_key_history"]) == 1 and d1.get("pix_key_used_at")
    # repeat with same key does not duplicate history
    requests.post(f"{BASE_URL}/api/orders/{o1['id']}/pix-key-used", headers={"X-Guest-Id": g1})
    assert len(_admin_order(admin, o1["id"])["pix_key_history"]) == 1

    _set_key(admin, KEY2)
    o2 = _create(admin, g2)
    requests.post(f"{BASE_URL}/api/orders/{o2['id']}/pix-key-used", headers={"X-Guest-Id": g2})
    assert _admin_order(admin, o2["id"])["pix_key_used"] == KEY2
    assert _admin_order(admin, o1["id"])["pix_key_used"] == KEY1  # old order keeps old key

    # reopen pix for order 1 -> history grows to 2
    requests.post(f"{BASE_URL}/api/orders/{o1['id']}/pix-key-used", headers={"X-Guest-Id": g1})
    d1 = _admin_order(admin, o1["id"])
    assert d1["pix_key_used"] == KEY2
    assert [h["pix_key"] for h in d1["pix_key_history"]] == [KEY1, KEY2]
    # also visible in list endpoint
    lst = {o["id"]: o for o in admin.get(f"{BASE_URL}/api/admin/orders").json()}
    assert lst[o1["id"]]["pix_key_used"] == KEY2 and lst[o2["id"]]["pix_key_used"] == KEY2


def test_stage_fallback_only_if_missing(admin):
    g = "TEST_g_" + uuid.uuid4().hex
    _set_key(admin, KEY1)
    o = _create(admin, g)
    r = requests.post(f"{BASE_URL}/api/orders/{o['id']}/stage", json={"stage": "pix_generated"}, headers={"X-Guest-Id": g})
    assert r.status_code == 200
    d = _admin_order(admin, o["id"])
    assert d["pix_key_used"] == KEY1 and d["payment_stage"] == "pix_generated"
    _set_key(admin, KEY2)
    requests.post(f"{BASE_URL}/api/orders/{o['id']}/stage", json={"stage": "pix_copied"}, headers={"X-Guest-Id": g})
    assert _admin_order(admin, o["id"])["pix_key_used"] == KEY1  # fallback must not overwrite


def test_empty_key_not_recorded(admin):
    g = "TEST_g_" + uuid.uuid4().hex
    _set_key(admin, "")
    o = _create(admin, g)
    r = requests.post(f"{BASE_URL}/api/orders/{o['id']}/pix-key-used", headers={"X-Guest-Id": g})
    assert r.status_code == 200
    assert not _admin_order(admin, o["id"]).get("pix_key_used")


def test_not_found_and_missing_identity(admin):
    r = requests.post(f"{BASE_URL}/api/orders/nonexistent-{uuid.uuid4().hex}/pix-key-used", headers={"X-Guest-Id": "TEST_x"})
    assert r.status_code == 404
    r = requests.post(f"{BASE_URL}/api/orders/whatever/pix-key-used")
    assert r.status_code == 400


def test_other_guest_forbidden(admin):
    """Guest-owned order (no user_id): another X-Guest-Id should be rejected."""
    g = "TEST_g_" + uuid.uuid4().hex
    _set_key(admin, KEY1)
    o = _create(admin, g)
    r = requests.post(f"{BASE_URL}/api/orders/{o['id']}/pix-key-used", headers={"X-Guest-Id": "TEST_intruder_" + uuid.uuid4().hex})
    assert r.status_code == 403, f"got {r.status_code}; pix_key_used={_admin_order(admin, o['id']).get('pix_key_used')}"
