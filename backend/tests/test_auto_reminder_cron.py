# Auto payment-reminder cron (/api/cron/auto-reminder) + activity feed 'email_reminder_auto'
import os
import time
import uuid
import random
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient
from dotenv import dotenv_values

FE_ENV = dotenv_values("/app/frontend/.env")
BE_ENV = dotenv_values("/app/backend/.env")
BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or FE_ENV["REACT_APP_BACKEND_URL"]).rstrip("/")
SECRET = BE_ENV["WEBHOOK_CRON_SECRET"]
db = MongoClient(BE_ENV["MONGO_URL"])[BE_ENV["DB_NAME"]]
REAL_ORDERS = ["25833978", "28923990"]


@pytest.fixture(scope="module")
def temp_order():
    src = db.orders.find_one({}, {"_id": 0})
    assert src, "need an order to copy"
    doc = dict(src)
    for k in list(doc.keys()):
        if k.startswith("last_reminder") or k in ("auto_reminder_sent_at", "auto_reminder_at",
                                                  "reminders_sent", "reminder_history"):
            doc.pop(k)
    doc["id"] = str(uuid.uuid4())
    doc["order_number"] = "TEST" + str(random.randint(10**6, 10**7))
    doc["customer_name"] = "TESTE TEMP"
    doc["customer_email"] = "delivered@resend.dev"
    if isinstance(doc.get("billing"), dict):
        doc["billing"] = {**doc["billing"], "email": "delivered@resend.dev", "fullName": "TESTE TEMP"}
    doc["created_at"] = (datetime.now(timezone.utc) - timedelta(minutes=25)).isoformat()
    doc["status"] = "pending"
    doc["payment_stage"] = "pending"
    db.orders.insert_one(dict(doc))
    yield doc
    db.orders.delete_one({"id": doc["id"]})
    assert db.orders.find_one({"id": doc["id"]}) is None


def _cron(auth=True):
    h = {"Authorization": f"Bearer {SECRET}"} if auth else {}
    return requests.post(f"{BASE_URL}/api/cron/auto-reminder", headers=h, timeout=20)


def test_cron_unauthorized():
    assert _cron(auth=False).status_code == 401
    r = requests.post(f"{BASE_URL}/api/cron/auto-reminder",
                      headers={"Authorization": "Bearer wrong"}, timeout=20)
    assert r.status_code == 401


def test_cron_sends_once_and_activity(temp_order):
    before_real = {o["order_number"]: o.get("reminders_sent", 0)
                   for o in db.orders.find({"order_number": {"$in": REAL_ORDERS}})}
    r = _cron()
    assert r.status_code == 200 and r.json() == {"accepted": True}
    time.sleep(6)
    o = db.orders.find_one({"id": temp_order["id"]}, {"_id": 0})
    assert o.get("auto_reminder_sent_at"), o
    assert o.get("last_reminder_ok_at"), o
    assert o.get("auto_reminder_at")
    assert o.get("reminders_sent") == 1
    # second cron must NOT re-send
    r2 = _cron()
    assert r2.status_code == 200
    time.sleep(6)
    o2 = db.orders.find_one({"id": temp_order["id"]}, {"_id": 0})
    assert o2.get("reminders_sent") == 1
    assert o2["auto_reminder_sent_at"] == o["auto_reminder_sent_at"]
    # activity feed
    tok = requests.post(f"{BASE_URL}/api/admin/login",
                        json={"username": "donas", "password": "Seinao10@@"}, timeout=20).json()
    token = tok.get("token") or tok.get("access_token")
    a = requests.get(f"{BASE_URL}/api/admin/activity",
                     headers={"Authorization": f"Bearer {token}"}, timeout=20)
    assert a.status_code == 200
    data = a.json()
    events = data if isinstance(data, list) else (data.get("events") or data.get("items") or [])
    hits = [e for e in events if e.get("kind") == "email_reminder_auto"
            and e.get("order_number") == temp_order["order_number"]]
    assert len(hits) == 1, [e for e in events if e.get("order_number") == temp_order["order_number"]]
    # real orders not touched by our cron calls
    after_real = {o["order_number"]: o.get("reminders_sent", 0)
                  for o in db.orders.find({"order_number": {"$in": REAL_ORDERS}})}
    assert before_real == after_real
