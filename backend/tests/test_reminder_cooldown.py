# Reminder cooldown (2h): GET /api/admin/reminders/counts + POST /api/admin/orders/remind-all
# Safe: remind-all is only called for 'pendente' when to_send == 0 (nothing gets sent).
import ast
import os
import uuid
from datetime import datetime, timedelta, timezone

import pymongo
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
SERVER = "/app/backend/server.py"


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    s.headers.update({"Authorization": f"Bearer {r.json()['token']}"})
    return s


# Auth guards
def test_counts_no_auth_401():
    assert requests.get(f"{BASE_URL}/api/admin/reminders/counts").status_code == 401


def test_remind_all_no_auth_401():
    r = requests.post(f"{BASE_URL}/api/admin/orders/remind-all", json={"statuses": ["pendente"]})
    assert r.status_code == 401


# Validation
@pytest.mark.parametrize("body", [{"statuses": []}, {"statuses": ["invalid"]}, {"statuses": ["foo", "bar"]}])
def test_remind_all_invalid_400(admin, body):
    r = admin.post(f"{BASE_URL}/api/admin/orders/remind-all", json=body)
    assert r.status_code == 400, r.text


# Counts shape + cooldown values
def test_counts_shape(admin):
    d = admin.get(f"{BASE_URL}/api/admin/reminders/counts").json()
    assert d["cooldown_hours"] == 2
    for k in ("pendente", "gerado", "copiado", "pago"):
        for f in ("total", "with_email", "to_send", "recent"):
            assert isinstance(d[k][f], int)
        assert d[k]["recent"] == d[k]["with_email"] - d[k]["to_send"]
        assert 0 <= d[k]["to_send"] <= d[k]["with_email"] <= d[k]["total"]


def test_counts_pendente_all_recent(admin):
    d = admin.get(f"{BASE_URL}/api/admin/reminders/counts").json()["pendente"]
    assert d["to_send"] == 0, d
    assert d["recent"] == 10, d


# remind-all with nothing eligible -> no send
def test_remind_all_pendente_skips_recent(admin):
    c = admin.get(f"{BASE_URL}/api/admin/reminders/counts").json()["pendente"]
    if c["to_send"] != 0:
        pytest.skip(f"pendente to_send={c['to_send']} - would send real e-mails")
    r = admin.post(f"{BASE_URL}/api/admin/orders/remind-all",
                   json={"statuses": ["pendente"], "to": "x@evil.com", "html": "<b>x</b>", "subject": "x"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["eligible"] == 0 and d["sent"] == 0 and d["failed"] == 0
    assert d["skipped_recent"] == c["recent"] == 10
    assert d["cooldown_hours"] == 2
    assert d["statuses"] == ["pendente"]


# Unit: evaluate the real _not_recently_reminded() filter against a scratch Mongo DB
def _load_filter():
    src = open(SERVER).read()
    tree = ast.parse(src)
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "_not_recently_reminded")
    ns = {"datetime": datetime, "timezone": timezone, "timedelta": timedelta, "REMIND_COOLDOWN_HOURS": 2}
    exec(compile(ast.Module(body=[fn], type_ignores=[]), SERVER, "exec"), ns)
    return ns["_not_recently_reminded"]


def test_filter_semantics_scratch_db():
    f = _load_filter()
    cli = pymongo.MongoClient("mongodb://localhost:27017", serverSelectionTimeoutMS=3000)
    dbname = f"TEST_cooldown_{uuid.uuid4().hex[:6]}"
    col = cli[dbname]["orders"]
    now = datetime.now(timezone.utc)
    recent = (now - timedelta(minutes=10)).isoformat()
    old = (now - timedelta(hours=3)).isoformat()
    docs = [
        {"id": "never"},                                                                   # eligible
        {"id": "ok_recent", "last_reminder_ok_at": recent, "last_reminder_at": recent},    # recent
        {"id": "ok_old", "last_reminder_ok_at": old, "last_reminder_at": old},             # eligible
        {"id": "legacy_recent", "last_reminder_at": recent},                               # recent
        {"id": "legacy_recent_null_err", "last_reminder_at": recent, "last_reminder_error": None},  # recent
        {"id": "legacy_old", "last_reminder_at": old},                                     # eligible
        {"id": "failed_only", "last_reminder_at": recent, "last_reminder_error": "HTTP 429"},  # eligible
        {"id": "failed_no_at", "last_reminder_error": "HTTP 500"},                         # eligible
        {"id": "ok_recent_then_failed", "last_reminder_ok_at": recent, "last_reminder_at": recent,
         "last_reminder_error": "HTTP 429"},                                               # recent
        {"id": "ok_old_then_failed", "last_reminder_ok_at": old, "last_reminder_at": old,
         "last_reminder_error": "boom"},                                                   # eligible
    ]
    try:
        col.insert_many(docs)
        eligible = sorted(d["id"] for d in col.find(f(), {"_id": 0, "id": 1}))
        assert eligible == sorted(["never", "ok_old", "legacy_old", "failed_only", "failed_no_at",
                                   "ok_old_then_failed"]), eligible
    finally:
        cli.drop_database(dbname)
