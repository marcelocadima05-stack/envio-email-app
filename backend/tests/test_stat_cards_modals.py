# Stat cards (5 cards incl. Pagos) data consistency: /admin/stats vs /admin/orders lists
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def has_stage(o, stages):
    return o.get("payment_stage") in stages or any(
        (h or {}).get("stage") in stages for h in (o.get("stage_history") or [])
    )


@pytest.fixture(scope="module")
def h():
    r = requests.post(f"{API}/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    return {"Authorization": f"Bearer {r.json()['token']}"}


@pytest.fixture(scope="module")
def paid_order(h):
    payload = {
        "event_slug": "test-event", "event_title": "TEST_StatCards Event", "venue": "TEST venue",
        "poster": "https://example.com/p.jpg", "session_label": "TEST session", "sector_name": "TEST sector",
        "qty": 1, "subtotal": 100.0, "service_fee": 10.0, "total": 110.0, "customer_name": "TEST_Pagos",
    }
    r = requests.post(f"{API}/orders", json=payload, headers={"X-Guest-Id": "TEST_guest_statcards"})
    assert r.status_code == 200, r.text
    oid = r.json()["id"]
    m = requests.post(f"{API}/admin/orders/{oid}/mark-paid", headers=h)
    assert m.status_code == 200
    yield r.json()
    requests.delete(f"{API}/admin/orders/{oid}", headers=h)


def test_unauth_stats_rejected():
    assert requests.get(f"{API}/admin/stats").status_code in (401, 403)


def test_stats_have_paid_fields(h, paid_order):
    s = requests.get(f"{API}/admin/stats", headers=h).json()
    for k in ["total_orders", "total_orders_value", "pix_generated_count", "pix_copied_count", "orders_paid", "revenue_paid"]:
        assert k in s
    assert s["orders_paid"] >= 1
    assert s["revenue_paid"] >= 110.0


def test_counts_match_lists(h, paid_order):
    s = requests.get(f"{API}/admin/stats", headers=h).json()
    orders = requests.get(f"{API}/admin/orders", headers=h).json()
    assert len(orders) == s["total_orders"]
    assert sum(has_stage(o, ["pix_generated", "pix_copied"]) for o in orders) == s["pix_generated_count"]
    assert sum(has_stage(o, ["pix_copied"]) for o in orders) == s["pix_copied_count"]
    paid = [o for o in orders if o["status"] == "paid"]
    assert len(paid) == s["orders_paid"]
    assert round(sum(o["total"] for o in paid), 2) == s["revenue_paid"]
    assert any(o["id"] == paid_order["id"] for o in paid)


def test_visits_home_only(h):
    v = requests.get(f"{API}/admin/visits", headers=h).json()
    assert all((x.get("path") or "/") == "/" for x in v)
