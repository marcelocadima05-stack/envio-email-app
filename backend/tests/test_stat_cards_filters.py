# Stat cards respecting filters on /donaspainel/pedidos (iteration 44)
# Read-only: never modifies orders/visits.
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")


@pytest.fixture(scope="module")
def H():
    r = requests.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    return {"Authorization": f"Bearer {r.json()['token']}"}


def has_stage(o, st):
    return o.get("payment_stage") in st or any(h.get("stage") in st for h in (o.get("stage_history") or []))


def cards(orders):
    s = lambda a: round(sum(float(o.get("total") or 0) for o in a), 2)
    gen = [o for o in orders if has_stage(o, ["pix_generated", "pix_copied"])]
    cop = [o for o in orders if has_stage(o, ["pix_copied"])]
    paid = [o for o in orders if o.get("status") == "paid"]
    return dict(total_orders=len(orders), total_orders_value=s(orders), pix_generated_count=len(gen),
                pix_generated_total=s(gen), pix_copied_count=len(cop), pix_copied_total=s(cop),
                orders_paid=len(paid), revenue_paid=s(paid))


def today_br():
    return datetime.now(ZoneInfo("America/Sao_Paulo")).date()


# --- No filter: client-computed cards == global /admin/stats
def test_unfiltered_cards_equal_global(H):
    st = requests.get(f"{BASE_URL}/api/admin/stats", headers=H).json()
    o = requests.get(f"{BASE_URL}/api/admin/orders", headers=H).json()
    c = cards(o)
    for k, v in c.items():
        assert round(float(st[k]), 2) == v, f"{k}: stats={st[k]} cards={v}"


# --- Status filters
def test_status_pendente(H):
    o = requests.get(f"{BASE_URL}/api/admin/orders?ui_status=pendente", headers=H).json()
    c = cards(o)
    assert c["total_orders"] == 10
    assert c["pix_generated_total"] == 0 and c["pix_copied_count"] == 0 and c["revenue_paid"] == 0


@pytest.mark.parametrize("st", ["gerado", "copiado", "pago"])
def test_status_other(H, st):
    o = requests.get(f"{BASE_URL}/api/admin/orders?ui_status={st}", headers=H).json()
    assert len(o) >= 1
    for x in o:
        if st == "pago":
            assert x["status"] == "paid"
        elif st == "gerado":
            assert x["payment_stage"] == "pix_generated"
        else:
            assert x["payment_stage"] == "pix_copied"


# --- PIX key filter
def test_pix_key_filter(H):
    f = requests.get(f"{BASE_URL}/api/admin/order-filters", headers=H).json()
    if not f["pix_keys"]:
        pytest.skip("no pix keys")
    k = f["pix_keys"][0]["value"]
    o = requests.get(f"{BASE_URL}/api/admin/orders", params={"pix_key": k}, headers=H).json()
    c = cards(o)
    assert c["total_orders"] == 1 and c["orders_paid"] == 1
    assert c["revenue_paid"] == c["total_orders_value"]


# --- Stats period: visits filtered, order stats unchanged
def test_stats_period_filters_visits(H):
    g = requests.get(f"{BASE_URL}/api/admin/stats", headers=H).json()
    t = today_br().isoformat()
    y = (today_br() - timedelta(days=1)).isoformat()
    st = requests.get(f"{BASE_URL}/api/admin/stats", params={"date_from": t, "date_to": t}, headers=H).json()
    sy = requests.get(f"{BASE_URL}/api/admin/stats", params={"date_from": y, "date_to": y}, headers=H).json()
    assert st["total_visits"] <= g["total_visits"] and sy["total_visits"] <= g["total_visits"]
    assert st["total_orders"] == g["total_orders"]  # order stats stay global (cards computed client-side)
    vt = requests.get(f"{BASE_URL}/api/admin/visits", params={"date_from": t, "date_to": t}, headers=H).json()
    ids = {v.get("visitor_id") for v in vt if v.get("visitor_id")}
    assert len(ids) == st["total_visits"] or (not ids and len(vt) == st["total_visits"])
    assert sum(int(v.get("views") or 1) for v in vt) == st["total_pageviews"]
    tz = ZoneInfo("America/Sao_Paulo")
    for v in vt:
        assert datetime.fromisoformat(v["created_at"]).astimezone(tz).date().isoformat() == t


def test_empty_range_zero(H):
    p = {"date_from": "2020-01-01", "date_to": "2020-01-02"}
    st = requests.get(f"{BASE_URL}/api/admin/stats", params=p, headers=H).json()
    assert st["total_visits"] == 0 and st["total_pageviews"] == 0
    assert requests.get(f"{BASE_URL}/api/admin/visits", params=p, headers=H).json() == []
    assert requests.get(f"{BASE_URL}/api/admin/orders", params=p, headers=H).json() == []


@pytest.mark.parametrize("ep", ["stats", "visits"])
def test_bad_date_400(H, ep):
    r = requests.get(f"{BASE_URL}/api/admin/{ep}", params={"date_from": "2026-13-45"}, headers=H)
    assert r.status_code == 400
    r = requests.get(f"{BASE_URL}/api/admin/{ep}", params={"date_to": "abc"}, headers=H)
    assert r.status_code == 400


@pytest.mark.parametrize("ep", ["stats", "visits"])
def test_no_auth_401(ep):
    assert requests.get(f"{BASE_URL}/api/admin/{ep}").status_code == 401


def test_visits_no_params(H):
    r = requests.get(f"{BASE_URL}/api/admin/visits", headers=H)
    assert r.status_code == 200 and isinstance(r.json(), list)
    assert all("_id" not in v for v in r.json())
