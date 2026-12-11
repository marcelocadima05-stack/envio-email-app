# Advanced order filters: period (Brasília), venue, pix_key, combos, order-filters options
import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
TZ = ZoneInfo("America/Sao_Paulo")


@pytest.fixture(scope="module")
def s():
    r = requests.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    sess = requests.Session()
    sess.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return sess


@pytest.fixture(scope="module")
def all_orders(s):
    r = s.get(f"{BASE_URL}/api/admin/orders")
    assert r.status_code == 200
    return r.json()


def br_day(o):
    return datetime.fromisoformat(o["created_at"].replace("Z", "+00:00")).astimezone(TZ).strftime("%Y-%m-%d")


def get(s, **params):
    r = s.get(f"{BASE_URL}/api/admin/orders", params=params)
    assert r.status_code == 200, r.text
    return r.json()


def ids(lst):
    return {o["id"] for o in lst}


# --- auth / validation
def test_no_auth_401():
    assert requests.get(f"{BASE_URL}/api/admin/orders?date_from=2026-12-10").status_code == 401
    assert requests.get(f"{BASE_URL}/api/admin/order-filters").status_code == 401


@pytest.mark.parametrize("p", [{"date_from": "2026-13-01"}, {"date_to": "abc"}, {"date_from": "10/12/2026"}])
def test_bad_date_400(s, p):
    r = s.get(f"{BASE_URL}/api/admin/orders", params=p)
    assert r.status_code == 400
    assert "Data" in r.json().get("detail", "")


# --- period
@pytest.mark.parametrize("day", ["2026-12-10", "2026-12-11"])
def test_single_day(s, all_orders, day):
    exp = {o["id"] for o in all_orders if br_day(o) == day}
    got = get(s, date_from=day, date_to=day)
    assert ids(got) == exp
    assert len(exp) > 0


def test_from_only_and_to_only(s, all_orders):
    exp_from = {o["id"] for o in all_orders if br_day(o) >= "2026-12-11"}
    assert ids(get(s, date_from="2026-12-11")) == exp_from
    exp_to = {o["id"] for o in all_orders if br_day(o) <= "2026-12-10"}
    assert ids(get(s, date_to="2026-12-10")) == exp_to


def test_empty_range(s):
    assert get(s, date_from="2025-01-01", date_to="2025-01-02") == []
    assert get(s, date_from="2026-12-12", date_to="2026-12-10") == []


def test_relative_periods(s, all_orders):
    today = datetime.now(TZ).date()
    for back in (0, 6, 29):
        f = (today - timedelta(days=back)).isoformat()
        exp = {o["id"] for o in all_orders if f <= br_day(o) <= today.isoformat()}
        assert ids(get(s, date_from=f, date_to=today.isoformat())) == exp
    y = (today - timedelta(days=1)).isoformat()
    assert ids(get(s, date_from=y, date_to=y)) == {o["id"] for o in all_orders if br_day(o) == y}


# --- options
def test_order_filters_options(s, all_orders):
    d = s.get(f"{BASE_URL}/api/admin/order-filters").json()
    assert set(d) >= {"venues", "pix_keys", "pix_without_key"}
    for v in d["venues"]:
        assert v["count"] == sum(1 for o in all_orders if o.get("venue") == v["value"])
    for k in d["pix_keys"]:
        assert k["count"] == sum(1 for o in all_orders if o.get("pix_key_used") == k["value"])
    no_key = [o for o in all_orders if o.get("payment_stage") in ("pix_generated", "pix_copied") and not o.get("pix_key_used")]
    assert d["pix_without_key"] == len(no_key)


# --- venue / pix key
def test_venue_filter(s, all_orders):
    d = s.get(f"{BASE_URL}/api/admin/order-filters").json()
    for v in d["venues"]:
        got = get(s, venue=v["value"])
        assert len(got) == v["count"]
        assert all(o["venue"] == v["value"] for o in got)


def test_pix_key_filter(s):
    d = s.get(f"{BASE_URL}/api/admin/order-filters").json()
    for k in d["pix_keys"]:
        got = get(s, pix_key=k["value"])
        assert len(got) >= k["count"]
        assert all(o.get("pix_key_used") == k["value"] or any(h.get("pix_key") == k["value"] for h in (o.get("pix_key_history") or [])) for o in got)
    none = get(s, pix_key="__none__")
    assert len(none) == d["pix_without_key"]
    assert all(o["payment_stage"] in ("pix_generated", "pix_copied") for o in none)


def test_method_pix_with_pix_key_both_apply(s, all_orders):
    d = s.get(f"{BASE_URL}/api/admin/order-filters").json()
    pix_ids = ids(get(s, method="pix"))
    for k in d["pix_keys"]:
        key_ids = ids(get(s, pix_key=k["value"]))
        assert ids(get(s, method="pix", pix_key=k["value"])) == pix_ids & key_ids
    assert ids(get(s, method="pix", pix_key="__none__")) == pix_ids & ids(get(s, pix_key="__none__"))
    assert ids(get(s, method="card", pix_key="__none__")) == ids(get(s, method="card")) & ids(get(s, pix_key="__none__"))


@pytest.mark.parametrize("ui", ["pendente", "gerado", "copiado", "pago"])
def test_ui_status_with_pix_none_intersection(s, ui):
    # every combination must be an intersection of the separate filters
    a = ids(get(s, ui_status=ui))
    b = ids(get(s, pix_key="__none__"))
    assert ids(get(s, ui_status=ui, pix_key="__none__")) == a & b


def test_combo_period_venue_status(s, all_orders):
    got = get(s, date_from="2026-12-10", date_to="2026-12-10", venue="Cidade do Rock", ui_status="gerado", pix_key="__none__")
    exp = {o["id"] for o in all_orders if br_day(o) == "2026-12-10" and o.get("venue") == "Cidade do Rock"
           and o.get("payment_stage") == "pix_generated" and not o.get("pix_key_used")}
    assert ids(got) == exp and len(exp) > 0
