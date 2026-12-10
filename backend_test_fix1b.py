import requests, uuid, time, json
BASE="https://email-preview-12--6921mmkb.preview.emergentagent.com/api"
H={"X-Guest-Id":str(uuid.uuid4())}
body={"event_slug":"camarote-allegria","event_title":"Rio Carnaval 2027","event_subtitle":"Magia Sem Fim","venue":"Cidade do Rock","poster":"https://example.com/p.jpg","session_label":"06/02/2027","sector_name":"Camarote Allegria","qty":2,"half":0,"with_insurance":False,"subtotal":4280,"service_fee":642,"insurance_amount":0,"total":4922,"customer_name":"TEST_ Teste QA","customer_email":"delivered@resend.dev","billing":{"fullName":"TEST_ Teste QA","cpf":"11111111111","email":"delivered@resend.dev"}}
r=requests.post(BASE+"/orders",json=body,headers=H); print(r.status_code)
oid=r.json()["id"]; print("ORDER",oid)
open("/tmp/oid1","w").write(oid)
r=requests.post(f"{BASE}/orders/{oid}/schedule-ticket-email",headers=H); print(r.status_code,r.text)
time.sleep(10)
tok=requests.post(BASE+"/admin/login",json={"username":"donas","password":"Seinao10@@"}).json()["token"]
A={"Authorization":"Bearer "+tok}
d=[x for x in requests.get(BASE+"/admin/orders",headers=A).json() if x["id"]==oid][0]
for k in ["ticket_email_scheduled_at","ticket_email_send_at","ticket_email_sent_at","ticket_email_sent_id","ticket_email_error"]: print(k,d.get(k))
