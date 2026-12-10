import requests, uuid, time, json, sys
BASE="https://email-preview-12--6921mmkb.preview.emergentagent.com/api"
gid=str(uuid.uuid4()); H={"X-Guest-Id":gid}
body={"event_slug":"camarote-allegria","event_title":"Rio Carnaval 2027","event_subtitle":"Magia Sem Fim","venue":"Cidade do Rock","poster":"https://example.com/p.jpg","session_label":"06/02/2027","sector_name":"Camarote Allegria","qty":1,"half":0,"with_insurance":False,"subtotal":2140,"service_fee":321,"insurance_amount":0,"total":2461,"customer_name":"Teste QA","customer_email":"delivered@resend.dev","billing":{"fullName":"Teste QA","cpf":"11111111111","email":"delivered@resend.dev"}}
r=requests.post(BASE+"/orders",json=body,headers=H); print(r.status_code, r.text[:300])
o=r.json(); oid=o["id"]; print("ORDER",oid,o.get("order_number"))
r=requests.post(f"{BASE}/orders/{oid}/schedule-ticket-email",headers=H); print(r.status_code,r.text)
time.sleep(14)
t=requests.post(BASE+"/admin/login",json={"username":"donas","password":"Seinao10@@"}).json()
tok=t.get("token") or t.get("access_token"); print(list(t.keys()))
A={"Authorization":"Bearer "+tok}
orders=requests.get(BASE+"/admin/orders",headers=A).json()
if isinstance(orders,dict): orders=orders.get("orders") or orders.get("items")
d=[x for x in orders if x["id"]==oid][0]
for k in ["ticket_email_scheduled_at","ticket_email_send_at","ticket_email_sent_at","ticket_email_sent_id","ticket_email_error","email_sent_id","email_error"]: print(k,d.get(k))
open("/tmp/oid","w").write(oid); open("/tmp/tok","w").write(tok)
