# Lembretes pessoais (Telegram): admin CRUD API, cron auth, and in-process due-processing logic
import os
import sys
import asyncio
from datetime import datetime, timezone, timedelta

import pytest
import requests
from dotenv import dotenv_values

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/") or \
    dotenv_values("/app/frontend/.env")["REACT_APP_BACKEND_URL"].rstrip("/")
BENV = dotenv_values("/app/backend/.env")
CRON_SECRET = BENV["WEBHOOK_CRON_SECRET"]


@pytest.fixture(scope="module")
def admin_client():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    tok = r.json().get("token") or r.json().get("access_token")
    s.headers.update({"Authorization": f"Bearer {tok}"})
    return s


@pytest.fixture(scope="module")
def created_ids(admin_client):
    ids = []
    yield ids
    for i in ids:
        admin_client.delete(f"{BASE_URL}/api/admin/reminders/{i}")


# ---- Auth ----
class TestReminderAuth:
    def test_list_requires_auth(self):
        assert requests.get(f"{BASE_URL}/api/admin/reminders").status_code in (401, 403)

    def test_create_requires_auth(self):
        r = requests.post(f"{BASE_URL}/api/admin/reminders", json={"text": "TEST_x", "remind_at": "2030-01-01T10:00:00-03:00"})
        assert r.status_code in (401, 403)

    def test_delete_requires_auth(self):
        assert requests.delete(f"{BASE_URL}/api/admin/reminders/abc").status_code in (401, 403)


# ---- CRUD + validation ----
class TestReminderCRUD:
    def test_validations(self, admin_client):
        u = f"{BASE_URL}/api/admin/reminders"
        assert admin_client.post(u, json={"text": "   ", "remind_at": "2030-01-01T10:00:00-03:00"}).status_code == 400
        assert admin_client.post(u, json={"text": "TEST_a", "remind_at": "2030-01-01T10:00:00-03:00", "repeat": "monthly"}).status_code == 400
        assert admin_client.post(u, json={"text": "TEST_a", "remind_at": "not-a-date"}).status_code == 400

    def test_create_list_order_delete(self, admin_client, created_ids):
        u = f"{BASE_URL}/api/admin/reminders"
        r1 = admin_client.post(u, json={"text": "TEST_later", "remind_at": "2031-05-01T10:00:00-03:00", "repeat": "weekly"})
        assert r1.status_code == 200, r1.text
        d1 = r1.json(); created_ids.append(d1["id"])
        assert d1["status"] == "pending" and d1["repeat"] == "weekly" and d1["sent_at"] is None
        assert d1["remind_at"].startswith("2031-05-01T13:00:00")  # converted to UTC
        r2 = admin_client.post(u, json={"text": "TEST_sooner", "remind_at": "2030-01-15T14:30:00-03:00"})
        assert r2.status_code == 200
        d2 = r2.json(); created_ids.append(d2["id"])
        assert d2["repeat"] == "none"
        lst = admin_client.get(u).json()
        assert all("_id" not in x for x in lst)
        mine = [x["id"] for x in lst if x["id"] in (d1["id"], d2["id"])]
        assert mine == [d2["id"], d1["id"]]
        ats = [x["remind_at"] for x in lst]
        assert ats == sorted(ats)
        assert admin_client.delete(f"{u}/{d2['id']}").status_code == 200
        assert d2["id"] not in [x["id"] for x in admin_client.get(u).json()]
        assert admin_client.delete(f"{u}/{d2['id']}").status_code == 404
        assert admin_client.delete(f"{u}/unknown-id-xyz").status_code == 404


# ---- Cron endpoint ----
class TestCronReminders:
    def test_no_auth(self):
        assert requests.post(f"{BASE_URL}/api/cron/reminders").status_code == 401

    def test_wrong_secret(self):
        assert requests.post(f"{BASE_URL}/api/cron/reminders", headers={"Authorization": "Bearer wrong"}).status_code == 401

    def test_correct_secret(self):
        r = requests.post(f"{BASE_URL}/api/cron/reminders", headers={"Authorization": f"Bearer {CRON_SECRET}"})
        assert r.status_code == 200 and r.json() == {"accepted": True}


# ---- In-process due-processing logic (Telegram stubbed) ----
def test_run_due_reminders_logic():
    for k, v in BENV.items():
        os.environ.setdefault(k, v)
    sys.path.insert(0, "/app/backend")
    import server  # noqa

    loop = asyncio.new_event_loop()
    from motor.motor_asyncio import AsyncIOMotorClient
    client = AsyncIOMotorClient(BENV["MONGO_URL"], io_loop=loop)
    db = client[BENV["DB_NAME"]]
    server.db = db  # bind to our loop
    calls = []
    result = {"ret": (True, 1)}

    async def stub(token, chat_id, text):
        calls.append((token, chat_id, text))
        return result["ret"]

    orig_send = server._tg_send
    server._tg_send = stub
    now = datetime.now(timezone.utc)
    ids = {k: f"TEST_rem_{k}_{now.timestamp()}" for k in ("none", "daily", "weekly", "future")}
    past_d = now - timedelta(days=2, hours=3)
    past_w = now - timedelta(days=15)

    def mk(k, when, rep, text):
        return {"id": ids[k], "text": text, "remind_at": when.isoformat(), "repeat": rep,
                "status": "pending", "sent_at": None, "created_at": now.isoformat()}

    async def run():
        prev = await db.settings.find_one({"_id": "telegram"})
        try:
            await db.reminders.insert_many([
                mk("none", now - timedelta(minutes=5), "none", "TEST_<b>&none"),
                mk("daily", past_d, "daily", "TEST_daily"),
                mk("weekly", past_w, "weekly", "TEST_weekly"),
                mk("future", now + timedelta(days=3), "none", "TEST_future"),
            ])
            # A) empty token -> nothing sent
            await db.settings.replace_one({"_id": "telegram"}, {"_id": "telegram", "bot_token": "", "chat_id": "123"}, upsert=True)
            await server._run_due_reminders()
            assert calls == []
            for k in ids:
                assert (await db.reminders.find_one({"id": ids[k]}))["status"] == "pending"
            # B) send failure -> back to pending
            await db.settings.replace_one({"_id": "telegram"}, {"_id": "telegram", "bot_token": "FAKE", "chat_id": "123"}, upsert=True)
            result["ret"] = (False, "err")
            await server._run_due_reminders()
            assert len(calls) == 3
            for k in ids:
                d = await db.reminders.find_one({"id": ids[k]})
                assert d["status"] == "pending" and d["sent_at"] is None
                if k == "daily":
                    assert d["remind_at"] == past_d.isoformat()
            calls.clear()
            # C) success
            result["ret"] = (True, 1)
            await server._run_due_reminders()
            assert len(calls) == 3, calls
            texts = [c[2] for c in calls]
            assert any("TEST_&lt;b&gt;&amp;none" in t for t in texts), texts
            assert any("TEST_daily" in t for t in texts) and any("TEST_weekly" in t for t in texts)
            assert not any("TEST_future" in t for t in texts)
            assert all(c[0] == "FAKE" and c[1] == "123" for c in calls)
            n = await db.reminders.find_one({"id": ids["none"]})
            assert n["status"] == "sent" and n["sent_at"]
            for k, base, step in (("daily", past_d, 1), ("weekly", past_w, 7)):
                d = await db.reminders.find_one({"id": ids[k]})
                assert d["status"] == "pending" and d["sent_at"]
                nxt = datetime.fromisoformat(d["remind_at"])
                assert nxt > now and nxt - timedelta(days=step) <= now
                diff = nxt - base
                assert diff.total_seconds() % (step * 86400) == 0
            f = await db.reminders.find_one({"id": ids["future"]})
            assert f["status"] == "pending" and f["sent_at"] is None
            # D) second run sends nothing
            calls.clear()
            await server._run_due_reminders()
            assert calls == []
        finally:
            await db.reminders.delete_many({"id": {"$in": list(ids.values())}})
            if prev is None:
                await db.settings.delete_one({"_id": "telegram"})
            else:
                await db.settings.replace_one({"_id": "telegram"}, prev, upsert=True)

    try:
        loop.run_until_complete(run())
    finally:
        server._tg_send = orig_send
        loop.close()
