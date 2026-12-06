# Run:  python test_backend.py      (uses DATABASE_URL; adds test doctors - use a test database!)
import base64, contextlib, io, os, re, uuid
os.environ.setdefault("FRONTEND_URL", "http://localhost:5500,http://127.0.0.1:5500")
from app import app

RUN = uuid.uuid4().hex[:6]
LOG = io.StringIO()
n = 0

def call(c, method, url, js=None, **kw):
    with contextlib.redirect_stdout(LOG):
        return getattr(c, method)(url, json=js, **kw) if js is not None or not kw else getattr(c, method)(url, **kw)

def check(cond, label):
    global n; n += 1
    assert cond, "FAILED: " + label
    print(f"  ok  {label}")

def data_url(kind, size=100):
    head = {"jpeg": b"\xff\xd8\xff", "png": b"\x89PNG\r\n\x1a\n", "webp": b"RIFF\0\0\0\0WEBP"}[kind]
    return f"data:image/{kind};base64," + base64.b64encode(head + b"0" * size).decode()

def last_link(pattern):
    return re.findall(pattern, LOG.getvalue())[-1]

def doctor(name, specialty="Cardiology"):
    c = app.test_client(); u = f"{name}{RUN}"
    r = call(c, "post", "/api/register", dict(full_name=f"Dr {name}", username=u, email=f"{u}@x.de",
                                              password="Strong123", confirm_password="Strong123", specialty=specialty))
    assert r.status_code == 201, r.json
    call(c, "get", "/api/verify-email/" + last_link(r"/api/verify-email/(\S+)"))
    r = call(c, "post", "/api/login", dict(username=u, password="Strong123")); assert r.status_code == 200, r.json
    return c, u, r

print("\n[1] Specialty + profile fields")
a, ua, r = doctor("alice")
check(r.json["user"]["specialty"] == "Cardiology", "login returns specialty")
check(set(r.json["user"]) == {"id","username","full_name","email","specialty","phone","title","department","bio","avatar"}, "login returns all 10 fields")
check(call(a, "get", "/api/me").json["user"]["specialty"] == "Cardiology", "/api/me returns specialty")

print("[2] Resend confirmation link")
c2 = app.test_client(); u2 = f"pending{RUN}"
call(c2, "post", "/api/register", dict(full_name="Dr P", username=u2, email=f"{u2}@x.de", password="Strong123"))
before = LOG.getvalue().count("EMAIL to")
r1 = call(c2, "post", "/api/resend-verification", {"email": f"{u2}@x.de"})
check(LOG.getvalue().count("EMAIL to") == before + 1, "resend prints a new link for unconfirmed account")
r2 = call(c2, "post", "/api/resend-verification", {"email": "nobody@nowhere.de"})
r3 = call(a, "post", "/api/resend-verification", {"email": f"{ua}@x.de"})
check(r1.json == r2.json == r3.json and LOG.getvalue().count("EMAIL to") == before + 1, "same answer for unknown / confirmed email, no link sent")

print("[3] Reset password link")
call(a, "post", "/api/forgot-password", {"email": f"{ua}@x.de"})
link = last_link(r"(http://localhost:5500/reset-password\.html\?token=\S+)")
check(link.startswith("http://localhost:5500/reset-password.html?token="), "reset link built from FRONTEND_URL")
tok = link.split("token=")[1]
check(call(a, "post", f"/api/reset-password/{tok}", dict(password="NewPass456", confirm_password="NewPass456")).status_code == 200, "new password accepted")
check(call(app.test_client(), "post", "/api/login", dict(username=ua, password="Strong123")).status_code == 401, "old password no longer works")
check(call(a, "post", f"/api/reset-password/{tok}", dict(password="Other789x")).status_code == 400, "reset link works only once")
call(a, "post", "/api/login", dict(username=ua, password="NewPass456"))

print("[4] Edit profile (PUT /api/me)")
r = call(a, "put", "/api/me", {"phone": "+49 851 123", "specialty": "Neurology"})
check(r.status_code == 200 and r.json["user"]["phone"] == "+49 851 123", "phone + specialty saved")
check(call(a, "get", "/api/me").json["user"]["specialty"] == "Neurology", "still there on reload")
check(call(a, "put", "/api/me", {"avatar": data_url("png")}).json["user"]["avatar"].startswith("data:image/png"), "avatar image saved")
check(call(a, "put", "/api/me", {"avatar": ""}).json["user"]["avatar"] == "", "avatar removed with empty text")
for bad in ("data:image/svg+xml;base64,PHN2Zz4=", "data:image/png;base64," + base64.b64encode(b"<script>").decode(), "javascript:alert(1)"):
    check(call(a, "put", "/api/me", {"avatar": bad}).status_code == 400, f"fake avatar refused ({bad[:25]}...)")
check(call(a, "put", "/api/me", {"bio": "x" * 501}).status_code == 400, "bio limit 500")
check(call(a, "put", "/api/me", {"phone": "1" * 26}).status_code == 400, "phone limit 25")
check(call(a, "put", "/api/me", {"full_name": "x" * 101}).status_code == 400, "name limit 100")
b, ub, _ = doctor("bob", "Dermatology")
check(call(b, "put", "/api/me", {"email": f"{ua}@x.de"}).status_code == 409, "email of another doctor -> 409")
check(call(app.test_client(), "put", "/api/me", {"phone": "1"}).status_code == 401, "PUT /api/me needs login")

print("[5] Patients CRUD + limits")
p = {"firstName": "Anna", "lastName": "Weber", "gender": "Female", "dob": "1990-05-01", "heightCm": 170, "weightKg": 65,
     "avatar": data_url("jpeg"), "radiologyImages": [data_url("png"), data_url("webp")], "medicalHistory": "none"}
r = call(a, "post", "/api/patients", p); check(r.status_code == 201, "create patient (photo + 2 scans)"); pa = r.json["id"]
check(call(a, "get", f"/api/patients/{pa}").json["lastName"] == "Weber", "read one")
check(call(a, "put", f"/api/patients/{pa}", {"weightKg": 66}).json["weightKg"] == 66, "update")
check(call(a, "post", "/api/patients", {**p, "radiologyImages": [data_url("png")] * 6}).status_code == 400, "6 scans refused (max 5)")
check(call(a, "post", "/api/patients", {**p, "avatar": "data:text/html;base64,PGI+"}).status_code == 400, "html as avatar refused")
check(call(a, "post", "/api/patients", {**p, "radiologyImages": ["data:image/svg+xml;base64,PHN2Zz4="]}).status_code == 400, "svg scan refused")
for field, limit in (("firstName", 100), ("medicalHistory", 3000), ("labResults", 2000), ("otherAllergies", 500)):
    check(call(a, "post", "/api/patients", {**p, field: "x" * (limit + 1)}).status_code == 400, f"{field} limit {limit}")
check(call(a, "post", "/api/patients", {**p, "medicalHistory": "x" * 3000}).status_code == 201, "exactly 3000 chars is fine")
tmp = call(a, "post", "/api/patients", {"firstName": "Del", "lastName": "Ete"}).json["id"]
check(call(a, "delete", f"/api/patients/{tmp}").status_code == 200 and call(a, "get", f"/api/patients/{tmp}").status_code == 404, "delete")
check(call(app.test_client(), "get", "/api/patients").status_code == 401, "no login -> 401 (no fallback to doctor 1)")

print("[6] Appointments")
slot = {"patientId": pa, "date": "2026-12-10", "time": "09:30", "reason": "Checkup", "status": "Confirmed"}
r = call(a, "post", "/api/appointments", slot); ap = r.json["id"]
check(r.status_code == 201 and r.json["patientName"] == "Anna Weber" and ap.startswith("A") and r.json["flagged"] is False, "book appointment")
check([x["id"] for x in call(a, "get", "/api/appointments").json] == [ap], "listed after reload")
check(call(a, "post", "/api/appointments", slot).status_code == 409, "same slot twice -> 409")
check(call(a, "post", "/api/appointments", {**slot, "time": "9:30"}).status_code == 400, "bad time format -> 400")
check(call(a, "post", "/api/appointments", {**slot, "date": "10.12.2026"}).status_code == 400, "bad date format -> 400")
check(call(a, "post", "/api/appointments", {**slot, "status": "Maybe"}).status_code == 400, "bad status -> 400")
check(call(a, "put", f"/api/appointments/{ap}", {"flagged": True, "note": "bring labs"}).json["flagged"] is True, "flag + note")
check(call(a, "put", f"/api/appointments/{ap}", {"time": "10:00"}).json["time"] == "10:00", "reschedule")
check(call(a, "put", f"/api/appointments/{ap}", {"status": "Completed"}).json["status"] == "Completed", "complete")
check(call(a, "put", f"/api/appointments/{ap}", {"reason": "Follow-up", "note": "ok"}).status_code == 200, "completed: reason/note allowed")
check(call(a, "put", f"/api/appointments/{ap}", {"time": "11:00"}).json["time"] == "11:00", "completed: time can be corrected (input mistake)")
check(call(a, "put", f"/api/appointments/{ap}", {"date": "2026-12-11", "status": "Confirmed"}).json["status"] == "Confirmed", "completed: date and status can be corrected")
check(call(a, "put", f"/api/appointments/{ap}", {"time": "10:00", "note": "same values are ignored"}).status_code == 200, "unchanged values tolerated")
r = call(a, "post", "/api/appointments", {**slot, "time": "14:00"}); a2 = r.json["id"]
check(call(a, "put", f"/api/appointments/{a2}", {"status": "Cancelled"}).json["status"] == "Cancelled", "cancel")
check(call(a, "post", "/api/appointments", {**slot, "time": "14:00"}).status_code == 201, "cancelled slot can be booked again")
check(call(a, "put", f"/api/appointments/{a2}", {"status": "Pending"}).status_code == 409, "reopening a cancelled visit onto a taken slot -> 409")
a3 = call(a, "post", "/api/appointments", {**slot, "time": "15:00"}).json["id"]; call(a, "put", f"/api/appointments/{a3}", {"status": "Cancelled"})
check(call(a, "put", f"/api/appointments/{a3}", {"status": "Pending", "time": "15:30", "patientId": pa}).json["status"] == "Pending", "cancelled visit can be corrected and reopened")

print("[7] Second doctor sees nothing of the first")
check(call(b, "get", "/api/patients").json == [], "no patients")
check(call(b, "get", "/api/appointments").json == [], "no appointments")
check(call(b, "get", f"/api/patients/{pa}").status_code == 404, "patient by ID -> 404")
check(call(b, "put", f"/api/patients/{pa}", {"firstName": "Hacked"}).status_code == 404, "edit patient -> 404")
check(call(b, "delete", f"/api/patients/{pa}").status_code == 404, "delete patient -> 404")
check(call(b, "post", "/api/appointments", slot).status_code == 404, "book someone else's patient -> 404")
check(call(b, "get", f"/api/appointments/{ap}").status_code == 404, "appointment by ID -> 404")
check(call(b, "put", f"/api/appointments/{ap}", {"note": "x"}).status_code == 404, "edit appointment -> 404")
check(call(b, "delete", f"/api/appointments/{ap}").status_code == 404, "delete appointment -> 404")
pb = call(b, "post", "/api/patients", {"firstName": "Ben", "lastName": "B"}).json["id"]
check(call(b, "post", "/api/appointments", {**slot, "patientId": pb}).status_code == 201, "doctor B can use the same time slot")
check(call(a, "put", f"/api/appointments/{ap}", {"patientId": pb}).status_code == 404, "can't move appointment to another doctor's patient")

print("[8] Patient deleted -> appointments deleted")
check(call(a, "delete", f"/api/patients/{pa}").status_code == 200 and call(a, "get", "/api/appointments").json == [], "appointments go with the patient")

print("[9] Security")
v = app.test_client(); uv = f"victim{RUN}"
call(v, "post", "/api/register", dict(full_name="Dr V", username=uv, email=f"{uv}@x.de", password="Strong123"))
call(v, "get", "/api/verify-email/" + last_link(r"/api/verify-email/(\S+)"))
codes = [call(v, "post", "/api/login", dict(username=uv, password="wrong")).status_code for _ in range(6)]
check(codes == [401, 401, 401, 401, 401, 429], f"6 wrong passwords -> {codes}")
r = call(v, "post", "/api/login", dict(username=uv, password="Strong123"))
check(r.status_code == 429 and "Too many failed attempts" in r.json["error"], "even the right password is blocked for a while")
check(call(app.test_client(), "get", "/api/sus/results").status_code == 401, "SUS results need login")
check(call(app.test_client(), "post", "/api/sus", {"answers": [3] * 10}).status_code == 201, "SUS submit stays open")
check(call(a, "get", "/api/sus/results").json["count"] >= 1, "SUS results work when logged in")
r = call(app.test_client(), "get", "/api/nope"); check(r.status_code == 404 and "error" in r.json, "404 as JSON")
r = call(a, "delete", "/api/me"); check(r.status_code == 405 and "error" in r.json, "405 as JSON")
r = call(a, "post", "/api/patients", data=b"x" * (9 * 1024 * 1024), content_type="application/json")
check(r.status_code == 413 and "error" in r.json, "9 MB body -> 413 as JSON")
fresh = app.test_client()
resp = call(fresh, "post", "/api/login", dict(username=ua, password="NewPass456"))
cookie = resp.headers.get("Set-Cookie", "")
check("HttpOnly" in cookie and "SameSite=Lax" in cookie and "Expires=" in cookie, "cookie: HttpOnly, SameSite=Lax, expires")
for origin, expected in (("http://localhost:5500", "http://localhost:5500"), ("http://127.0.0.1:5500", "http://127.0.0.1:5500"), ("http://evil.example", None)):
    check(call(a, "get", "/api/me", headers={"Origin": origin}).headers.get("Access-Control-Allow-Origin") == expected, f"CORS for {origin}: {expected or 'refused'}")
check(app.secret_key != "dev-change-me" and len(app.secret_key) >= 32, "secret key is not the placeholder")
call(fresh, "post", "/api/logout"); check(call(fresh, "get", "/api/me").status_code == 401, "after sign out /api/me -> Not logged in")
print(f"\nALL {n} CHECKS PASSED")
