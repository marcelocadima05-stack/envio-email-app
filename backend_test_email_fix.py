import requests, uuid, re, time, subprocess
B="https://email-preview-12--6921mmkb.preview.emergentagent.com"
API=B+"/api"
EXP=B+"/api/qr/"
g="TEST_"+uuid.uuid4().hex[:12]
H={"X-Guest-Id":g}
r=requests.get(API+"/"); print("1",r.status_code,r.text)
p={"event_slug":"the-rose-rosetopia","event_title":"TEST_ROSETOPIA","venue":"Espaço Unimed","poster":"/x.jpg","session_label":"21 DE JUNHO","sector_name":"Pista","qty":2,"half":0,"subtotal":640,"service_fee":64,"total":704,"customer_name":"TEST_Maria Souza","customer_email":"delivered@resend.dev"}
r=requests.post(API+"/orders",json=p,headers=H); print("2",r.status_code)
o=r.json(); oid=o["id"]; tok=o["reservation_token"]; print(oid,tok)
r=requests.post(API+f"/orders/{oid}/schedule-ticket-email",headers=H); print("3",r.status_code,r.text)
r=requests.get(API+f"/reservations/{tok}/tickets-view"); print("4",r.status_code,r.headers.get("content-type"))
srcs=re.findall(r'<img[^>]+src="([^"]+)"',r.text); print(srcs)
print("all qr start ok:", all(s.startswith(EXP) for s in srcs if "/qr/" in s), len([s for s in srcs if s.startswith(EXP)]))
for dom in ["b9cb8e9a","ingressos-mail","3an5w0c0"]: print(dom, dom in r.text)
q=[s for s in srcs if s.startswith(EXP)]
if q:
    rr=requests.get(q[0]); print("qr fetch",rr.status_code,rr.headers.get("content-type"))
time.sleep(4)
print(subprocess.run("tail -n 40 /var/log/supervisor/backend.*.log | grep -i -E 'resend|email|error|202|POST' ",shell=True,capture_output=True,text=True).stdout)
r=requests.post(API+"/admin/login",json={"username":"donas","password":"Seinao10@@"}); print("6a",r.status_code)
t=r.json()["token"]
r=requests.get(API+"/admin/stats",headers={"Authorization":"Bearer "+t}); print("6",r.status_code,r.text[:300])
