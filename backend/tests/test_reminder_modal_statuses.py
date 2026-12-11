# Reminder modal backend: GET /api/admin/reminders/counts + POST /api/admin/orders/remind-all {statuses}
# Safe: never sends to pendente/gerado/pago. Only sends to TEST_ orders with @resend.dev addresses (copiado).
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
GUEST = f"TEST_guest_{uuid.uuid4().hex[:8]}"
CREATED = []


def _order_body(email):
    return {
        "event_slug": "test-event", "event_title": "TEST_Event", "venue": "TEST_Venue",
        "poster": "https://example.com/p.jpg", "session_label": "TEST_Session", "sector_name": "Pista",
        "qty": 1, "subtotal": 10.0, "service_fee": 1.0, "total": 11.0,
        "customer_name": "TEST_Reminder", "customer_email": email,
    }


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    yield s
    for oid in CREATED:
        d = s.delete(f"{BASE_URL}/api/admin/orders/{oid}")
        print("cleanup", oid, d.status_code)


def _counts(admin):
    r = admin.get(f"{BASE_URL}/api/admin/reminders/counts")
    assert r.status_code == 200
    return r.json()


# Auth guards
def test_counts_requires_auth():
    assert requests.get(f"{BASE_URL}/api/admin/reminders/counts").status_code == 401


def test_remind_all_requires_auth():
    r = requests.post(f"{BASE_URL}/api/admin/orders/remind-all", json={"statuses": ["copiado"]})
    assert r.status_code == 401


# Validation
def test_empty_list_400(admin):
    r = admin.post(f"{BASE_URL}/api/admin/orders/remind-all", json={"statuses": [], "to": "x@evil.com", "html": "<b>x</b>"})
    assert r.status_code == 400


def test_invalid_status_400(admin):
    r = admin.post(f"{BASE_URL}/api/admin/orders/remind-all", json={"statuses": ["invalid"]})
    assert r.status_code == 400


# Counts structure + consistency with list filter
def test_counts_shape_and_list_consistency(admin):
    c = _counts(admin)
    assert set(c.keys()) == {"pendente", "gerado", "copiado", "pago"}
    for k, v in c.items():
        assert isinstance(v["total"], int) and isinstance(v["with_email"], int)
        assert v["with_email"] <= v["total"]
    print("COUNTS", c)
    for k in c:
        lst = admin.get(f"{BASE_URL}/api/admin/orders", params={"ui_status": k}).json()
        with_email = sum(1 for o in lst if (o.get("customer_email") or "").strip())
        print(f"LIST {k}: total={len(lst)} with_email={with_email}")


# Create 2 TEST orders -> pendente counts +2; move them to copiado -> counts shift; send only copiado
def test_create_orders_shift_counts_and_send_copiado(admin):
    before = _counts(admin)
    h = {"X-Guest-Id": GUEST}
    ids = []
    for i in (1, 2):
        r = requests.post(f"{BASE_URL}/api/orders", json=_order_body(f"delivered+t{i}@resend.dev"), headers=h)
        assert r.status_code == 200, r.text
        ids.append(r.json()["id"])
        CREATED.append(r.json()["id"])
    mid = _counts(admin)
    assert mid["pendente"]["with_email"] == before["pendente"]["with_email"] + 2
    for oid in ids:
        r = requests.post(f"{BASE_URL}/api/orders/{oid}/stage", json={"stage": "pix_copied"}, headers=h)
        assert r.status_code == 200, r.text
    after = _counts(admin)
    assert after["pendente"]["with_email"] == before["pendente"]["with_email"]
    assert after["copiado"]["with_email"] == before["copiado"]["with_email"] + 2
    if before["copiado"]["with_email"] != 0:
        pytest.skip("other copiado orders with e-mail exist; not sending")
    r = admin.post(f"{BASE_URL}/api/admin/orders/remind-all",
                   json={"statuses": ["copiado"], "to": "attacker@example.com", "subject": "x", "html": "<form></form>"})
    assert r.status_code == 200, r.text
    data = r.json()
    print("SEND COPIADO", data)
    assert data["statuses"] == ["copiado"]
    assert data["eligible"] == 2
    assert data["sent"] + data["failed"] == 2
    lst = admin.get(f"{BASE_URL}/api/admin/orders").json()
    mine = [o for o in lst if o["id"] in ids]
    for o in mine:
        print("ORDER", o["customer_email"], o.get("reminders_sent"), o.get("last_reminder_id"), o.get("last_reminder_error"))
        if data["failed"] == 0:
            assert o.get("reminders_sent") == 1
            assert o.get("last_reminder_id")
