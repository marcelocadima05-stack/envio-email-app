import requests, uuid, time
BASE="https://email-preview-12--6921mmkb.preview.emergentagent.com/api"
tok=requests.post(BASE+"/admin/login",json={"username":"donas","password":"Seinao10@@"}).json()["token"]
A={"Authorization":"Bearer "+tok}
def body(i):
    return {"event_slug":"camarote-allegria","event_title":"Rio Carnaval 2027","event_subtitle":"Magia Sem Fim","venue":"Cidade do Rock","poster":"https://example.com/p.jpg","session_label":"06/02/2027","sector_name":"Camarote Allegria","qty":1,"half":0,"with_insurance":False,"subtotal":2140,"service_fee":321,"insurance_amount":0,"total":2461,"customer_name":f"TEST_ Fix2 {i}","customer_email":"delivered@resend.dev","billing":{"fullName":f"TEST_ Fix2 {i}","cpf":"11111111111","email":"delivered@resend.dev"}}
def get_order(oid):
    return [x for x in requests.get(BASE+"/admin/orders",headers=A).json() if x["id"]==oid][0]
r=requests.get(BASE+"/admin/telegram",headers=A); cfg=r.json()
print("1 GET",r.status_code,sorted(cfg.keys()),"enabled=",cfg.get("enabled"), "token_set",bool(cfg.get("bot_token")),"chat_set",bool(cfg.get("chat_id")))
orig=dict(cfg); ids=[]
try:
    r=requests.post(BASE+"/admin/telegram",headers=A,json={"bot_token":orig["bot_token"],"chat_id":orig["chat_id"],"enabled":False}); print("2 POST off",r.status_code,r.json())
    print("2 GET enabled=",requests.get(BASE+"/admin/telegram",headers=A).json()["enabled"])
    r=requests.post(BASE+"/orders",json=body(1),headers={"X-Guest-Id":str(uuid.uuid4())}); print("3 order",r.status_code); o1=r.json()["id"]; ids.append(o1)
    time.sleep(6); d=get_order(o1); print("3 telegram_message_id=",d.get("telegram_message_id"))
    r=requests.post(BASE+"/admin/telegram",headers=A,json={"bot_token":orig["bot_token"],"chat_id":orig["chat_id"],"enabled":True}); print("4 POST on",r.status_code,r.json())
    print("4 GET enabled=",requests.get(BASE+"/admin/telegram",headers=A).json()["enabled"])
    r=requests.post(BASE+"/orders",json=body(2),headers={"X-Guest-Id":str(uuid.uuid4())}); print("4 order",r.status_code); o2=r.json()["id"]; ids.append(o2)
    time.sleep(6); d=get_order(o2); print("4 telegram_message_id=",d.get("telegram_message_id"),"stage",d.get("payment_stage"))
finally:
    requests.post(BASE+"/admin/telegram",headers=A,json={"bot_token":orig["bot_token"],"chat_id":orig["chat_id"],"enabled":True})
    print("restored enabled=",requests.get(BASE+"/admin/telegram",headers=A).json()["enabled"])
    o1x=open("/tmp/oid1").read().strip()
    for i in ids+[o1x]:
        r=requests.delete(f"{BASE}/admin/orders/{i}",headers=A); print("DELETE",i,r.status_code)
