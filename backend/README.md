# Auth backend (Flask + PostgreSQL) – one file: app.py
1. Create a PostgreSQL database:  CREATE DATABASE ehr;
2. pip install -r requirements.txt
3. If your Postgres login differs, set DATABASE_URL, e.g.
   postgresql://USER:PASSWORD@localhost:5432/ehr
4. python app.py   (runs on http://localhost:5000, table is created automatically)
5. Email links are printed in the VS Code terminal. Frontend address/page are set at the top of app.py.

Endpoints: POST /api/register, GET /api/verify-email/<token>, POST /api/login, POST /api/logout,
GET /api/me, POST /api/forgot-password, POST /api/reset-password/<token>
Register sends: full_name, username, email, password, confirm_password.

Add to the frontend api.js (reset page needs it):
export async function authResetPassword(token, password, confirm_password) {
  return await apiRequest(`/reset-password/${token}`, { method: 'POST', body: JSON.stringify({ password, confirm_password }) });
}
