# Per-event stats on /api/admin/site-events (Eventos page) vs orders + global stats
import os
import uuid
import time
import requests
import pytest

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
KEYS = {"visits", "orders", "orders_total", "pix_generated", "pix_generated_total", "pix_copied",
        "pix_copied_total", "paid", "paid_total", "tickets", "received"}


@pytest.fixture(scope="module")
def s():
    sess = requests.Session()
    r = sess.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    sess.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return sess


def _slug(o):
    blob = f"{o.get('event_slug', '')} {o.get('event_title', '')}".lower()
    return "the-town-card" if ("the-town" in blob or "the town" in blob) else "rio-carnaval"


def _events(s):
    r = s.get(f"{BASE_URL}/api/admin/site-events")
    assert r.status_code == 200
    return {e["slug"]: e for e in r.json()}


def test_requires_auth():
    assert requests.get(f"{BASE_URL}/api/admin/site-events").status_code == 401


def test_stats_shape(s):
    evs = _events(s)
    assert {"rio-carnaval", "the-town-card"} <= set(evs)
    for e in evs.values():
        assert set(e["stats"].keys()) == KEYS, e["stats"].keys()
        assert "_id" not in e


def test_stats_match_orders(s):
    evs = _events(s)
    r = s.get(f"{BASE_URL}/api/admin/orders")
    assert r.status_code == 200
    orders = r.json()
    orders = orders if isinstance(orders, list) else orders.get("orders", orders.get("items", []))
    exp = {k: {"orders": 0, "orders_total": 0.0, "paid": 0, "paid_total": 0.0, "tickets": 0,
               "pix_generated": 0, "pix_copied": 0} for k in evs}
    for o in orders:
        e = exp[_slug(o)]
        t = float(o.get("total") or 0)
        e["orders"] += 1
        e["orders_total"] += t
        stages = {h.get("stage") for h in (o.get("stage_history") or []) if isinstance(h, dict)}
        stages.add(o.get("payment_stage"))
        if stages & {"pix_generated", "pix_copied"}:
            e["pix_generated"] += 1
        if "pix_copied" in stages:
            e["pix_copied"] += 1
        if o.get("status") == "paid":
            e["paid"] += 1
            e["paid_total"] += t
            e["tickets"] += int(o.get("qty") or 0)
    print("orders listed:", len(orders), "expected:", exp)
    for slug, e in exp.items():
        st = evs[slug]["stats"]
        assert st["orders"] == e["orders"], slug
        assert abs(st["orders_total"] - e["orders_total"]) < 0.05, slug
        assert st["paid"] == e["paid"], slug
        assert abs(st["paid_total"] - e["paid_total"]) < 0.05, slug
        assert st["tickets"] == e["tickets"], slug
        assert st["pix_generated"] == e["pix_generated"], slug
        assert st["pix_copied"] == e["pix_copied"], slug
        assert st["received"] == st["paid_total"]


def test_sums_match_global(s):
    evs = _events(s)
    g = s.get(f"{BASE_URL}/api/admin/stats").json()
    tot = lambda k: sum(e["stats"][k] for e in evs.values())
    print("global:", {k: g[k] for k in ("total_orders", "total_orders_value", "orders_paid", "revenue_paid",
                                         "pix_generated_count", "pix_generated_total", "pix_copied_count",
                                         "pix_copied_total", "total_visits")}, "visits_by_page:", g.get("visits_by_page"))
    print("per-event visits:", {k: v["stats"]["visits"] for k, v in evs.items()})
    assert tot("orders") == g["total_orders"]
    assert abs(tot("orders_total") - g["total_orders_value"]) < 0.05
    assert tot("paid") == g["orders_paid"]
    assert abs(tot("paid_total") - g["revenue_paid"]) < 0.05
    assert tot("pix_generated") == g["pix_generated_count"]
    assert abs(tot("pix_generated_total") - g["pix_generated_total"]) < 0.05
    assert tot("pix_copied") == g["pix_copied_count"]
    assert abs(tot("pix_copied_total") - g["pix_copied_total"]) < 0.05


def test_visit_increments_only_town(s):
    before = _events(s)
    vid = f"TEST_{uuid.uuid4().hex[:12]}"
    r = requests.post(f"{BASE_URL}/api/visits", json={"path": "/event/the-town-card", "visitor_id": vid,
                                                       "session_id": vid, "page_title": "TEST"})
    assert r.status_code == 200 and r.json().get("ok")
    time.sleep(0.5)
    after = _events(s)
    assert after["the-town-card"]["stats"]["visits"] == before["the-town-card"]["stats"]["visits"] + 1
    assert after["rio-carnaval"]["stats"]["visits"] == before["rio-carnaval"]["stats"]["visits"]
