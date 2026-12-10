"""Tests for payment reminder admin endpoints. Phase arg: A (single tests) or B (remind-all + cleanup)."""
import sys, json, time, uuid, requests

B = "https://email-preview-12--6921mmkb.preview.emergentagent.com/api"
STATE = "/tmp/remind_state.json"
res = []


def chk(name, ok, info=""):
    res.append(ok)
    print(("PASS" if ok else "FAIL"), name, info)


def login():
    r = requests.post(B + "/admin/login", json={"username": "donas", "password": "Seinao10@@"})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


def mk(email=None, tag="1"):
    body = {
        "event_slug": "rio-carnaval-2027", "event_title": "TEST_Rio Carnaval 2027", "event_subtitle": "TEST",
        "venue": "Sapucai", "poster": "/x.png", "session_label": "06/02/2027", "sector_name": "Allegria Feminino",
        "qty": 2, "half": 0, "with_insurance": False, "subtotal": 4280.0, "service_fee": 100.0,
        "insurance_amount": 0.0, "total": 4380.0, "customer_name": "TEST_Mariana Souza " + tag,
    }
    if email:
        body["customer_email"] = email
    r = requests.post(B + "/orders", json=body, headers={"X-Guest-Id": "TEST_" + uuid.uuid4().hex[:10]})
    assert r.status_code == 200, r.text
    return r.json()


def get(H, oid):
    r = requests.get(B + f"/admin/orders/{oid}", headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def phaseA():
    H = login()
    o1 = mk("delivered@resend.dev", "A")
    o2 = mk("delivered@resend.dev", "B")
    o3 = mk(None, "C")
    json.dump({"ids": [o1["id"], o2["id"], o3["id"]]}, open(STATE, "w"))
    print("created", o1["id"], o2["id"], o3["id"])
    chk("no-email order has no email", not o3.get("customer_email"))
    # auth
    r = requests.post(B + f"/admin/orders/{o1['id']}/remind")
    chk("remind without token 401", r.status_code == 401, r.status_code)
    r = requests.post(B + "/admin/orders/remind-all")
    chk("remind-all without token 401", r.status_code == 401, r.status_code)
    time.sleep(5)  # let creation email settle
    # 3 single remind
    r = requests.post(B + f"/admin/orders/{o1['id']}/remind", headers=H)
    d = r.json() if r.status_code == 200 else {}
    chk("single remind 200", r.status_code == 200, r.text[:300])
    chk("single resp shape", d.get("ok") is True and d.get("id") == o1["id"] and d.get("email") == "delivered@resend.dev" and bool(d.get("message_id")), d)
    time.sleep(1)
    db = get(H, o1["id"])
    chk("DB last_reminder_at set", bool(db.get("last_reminder_at")), db.get("last_reminder_at"))
    chk("DB last_reminder_id == message_id", db.get("last_reminder_id") == d.get("message_id"), db.get("last_reminder_id"))
    chk("DB last_reminder_error None", db.get("last_reminder_error") is None)
    chk("DB reminders_sent == 1", db.get("reminders_sent") == 1, db.get("reminders_sent"))
    # 4 no-email
    r = requests.post(B + f"/admin/orders/{o3['id']}/remind", headers=H)
    chk("no-email -> 400", r.status_code == 400, f"{r.status_code} {r.text}")
    # 5 bogus
    r = requests.post(B + "/admin/orders/does-not-exist-" + uuid.uuid4().hex + "/remind", headers=H)
    chk("bogus -> 404", r.status_code == 404, f"{r.status_code} {r.text}")
    # paid -> 400
    r = requests.post(B + f"/admin/orders/{o2['id']}/mark-paid", headers=H)
    print("mark-paid", r.status_code)
    if r.status_code == 200:
        r = requests.post(B + f"/admin/orders/{o2['id']}/remind", headers=H)
        chk("paid -> 400", r.status_code == 400, f"{r.status_code} {r.text}")
        # revert not possible; create a fresh pending replacement
        o2b = mk("delivered@resend.dev", "B2")
        st = json.load(open(STATE)); st["ids"].append(o2b["id"]); json.dump(st, open(STATE, "w"))
    # 2nd single remind within same minute (idempotency)
    r = requests.post(B + f"/admin/orders/{o1['id']}/remind", headers=H)
    chk("2nd single remind same minute still 200", r.status_code == 200, r.text[:200])
    db = get(H, o1["id"])
    chk("reminders_sent == 2", db.get("reminders_sent") == 2, db.get("reminders_sent"))


def phaseB():
    H = login()
    st = json.load(open(STATE))
    ids = st["ids"]
    r = requests.get(B + "/admin/orders", headers=H)
    allo = r.json() if isinstance(r.json(), list) else r.json().get("orders")
    now = time.time()
    from datetime import datetime, timezone
    pend = [o for o in allo if o["status"] == "pending" and (o.get("customer_email") or "").strip()
            and datetime.fromisoformat(o["expires_at"]).replace(tzinfo=timezone.utc if datetime.fromisoformat(o["expires_at"]).tzinfo is None else datetime.fromisoformat(o["expires_at"]).tzinfo).timestamp() > now]
    print("expected eligible", len(pend), [o["id"] for o in pend])
    before = {o["id"]: o.get("reminders_sent") or 0 for o in allo}
    r = requests.post(B + "/admin/orders/remind-all", headers=H)
    d = r.json()
    chk("remind-all 200", r.status_code == 200, r.text[:400])
    chk("remind-all shape", d.get("ok") is True and all(k in d for k in ("eligible", "sent", "failed", "errors")), d)
    chk("eligible >= pending-with-email", d["eligible"] >= len(pend), f"{d['eligible']} vs {len(pend)}")
    chk("sent >= 1", d["sent"] >= 1, d)
    chk("failed == 0", d["failed"] == 0, d)
    time.sleep(1)
    for o in pend:
        if o["id"] in ids:
            db = get(H, o["id"])
            chk(f"eligible order {o['id'][:8]} updated", (db.get("reminders_sent") or 0) == before[o["id"]] + 1 and bool(db.get("last_reminder_id")) and db.get("last_reminder_error") is None,
                (db.get("reminders_sent"), db.get("last_reminder_id")))
    # no-email order untouched
    o3 = get(H, ids[2])
    chk("no-email order not reminded", not o3.get("reminders_sent") and not o3.get("last_reminder_at"))
    o2 = get(H, ids[1])
    chk("paid order not reminded in bulk", (o2.get("reminders_sent") or 0) == 0 if o2["status"] == "paid" else True, o2["status"])
    # second call
    r = requests.post(B + "/admin/orders/remind-all", headers=H)
    d2 = r.json()
    chk("2nd remind-all 200 ok", r.status_code == 200 and d2.get("ok") is True and d2["failed"] == 0, r.text[:300])
    # cleanup
    for i in ids:
        r = requests.delete(B + f"/admin/orders/{i}", headers=H)
        print("delete", i, r.status_code)


if __name__ == "__main__":
    {"A": phaseA, "B": phaseB}[sys.argv[1]]()
    print(f"{sum(res)}/{len(res)} passed")
