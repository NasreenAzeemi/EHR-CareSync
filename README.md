# CareSync – Electronic Health Record System

A responsive, physician-centred Electronic Health Record (EHR) web application built from scratch for the course **Application of Health Informatics** at **Technische Hochschule Deggendorf (THD)** (Prof. Dr. Mouzhi Ge).

**Team:** Duwage Thakshila Maduwanthi, Nasreen Azeemi, Noor Fajar, Ranveer Kaur Maan, Jeremiah Edem Gafah, Marie Ellen Jaga Manga, and Mariam Abdalla.

---

## 🏥 Architecture & Tech Stack

CareSync uses a three-tier full-stack architecture with a Python Flask backend and a PostgreSQL database:

- **Frontend:** HTML5, CSS3, Bootstrap 5.3+, Bootstrap Icons, Vanilla JavaScript (ES6+), and Flatpickr.
- **Backend:** Python 3 with Flask (Modular Blueprints: `auth_routes.py`, `patient_routes.py`, `appointment_routes.py`).
- **Database:** PostgreSQL (via `psycopg` v3) with automatic table creation on startup.
- **Security:** Password hashing (`werkzeug.security`), signed HTTP-only session cookies, strict doctor-level isolation via parameterized SQL queries (`WHERE doctor_id = %s`), input validation, and login rate limiting.
- **Image Handling:** Base64 encoding for patient avatars and radiology scans, validated on the backend (JPEG, PNG, WebP) and stored in PostgreSQL.

---

## 🚀 Application Structure & Pages

1. **`index.html` (Homepage & Public Portal)**
   - EHR overview, clinical modules, system architecture summary, and About Us section.

2. **`auth.html` (Doctor Authentication)**
   - Doctor login, new practitioner registration, live password strength meter, password recovery, and email confirmation workflows.

3. **`dashboard.html` (Doctor Clinical Dashboard)**
   - Personalized greeting and live clinical summary cards (Assigned Patients, Allergy Alerts, Vitals Documented, Unpaid Billing) fetched from PostgreSQL.

4. **`appointments.html` (Appointment Schedule)**
   - Status summary cards (Scheduled, Confirmed, Pending, Cancelled), live search (`Ctrl + K`), and column filters.
   - Backed by the PostgreSQL `appointments` table with double-booking prevention and cascade deletion when a patient is removed.

5. **`patients.html` (Patient EHR Directory & CRUD)**
   - Doctor-scoped patient directory with multi-field filtering, column sorting, and modal-confirmed record deletion.

6. **`patient-form.html` (10-Section Clinical EHR Form)**
   - Create and edit patient records across 10 sections: Demographics, Measurements (auto-calculated Age & BMI), Allergies, Medical History, Medications, Immunizations, Lab Results, Radiology Imaging, Vital Signs, and Billing.

7. **`patient-view.html` (Patient Record Viewer)**
   - Read-only clinical snapshot with highlighted allergy indicators and full-size image viewing.

8. **`evaluation.html` (System Usability Scale – SUS)**
   - Standard 10-item SUS questionnaire (Brooke, 1996) with automatic score calculation and database persistence in `sus_responses`.

---

## 🧠 Backend Capabilities

- **Doctor Accounts & Authentication:** Secure password hashing, signed session cookies, 24-hour email verification tokens, and 1-hour password reset tokens (printed to the backend terminal in the local setup).
- **Doctor-Scoped Patient CRUD:** Every query enforces `doctor_id` ownership at the database level so doctors can only view, create, edit, or delete their own patients.
- **Appointment Scheduling:** Tracks Pending, Confirmed, Completed, and Cancelled visits, blocks double-booking (HTTP 409 Conflict), and allows editing completed/cancelled visits to correct accidental status changes.
- **Doctor Profile Persistence:** Profile updates (name, specialty, phone, bio, avatar) persist to the `doctors` table via `PUT /api/me`.
- **System Security & Validation:** Rate limiting (blocks after 5 failed login attempts), 8 MB request size cap, strict image format validation, and text length limits.
- **Self-Building Database:** Starting `app.py` automatically creates the `doctors`, `patients`, `appointments`, and `sus_responses` tables in PostgreSQL.

---

## 🛠️ How to Run Locally

For detailed prerequisites and virtual environment setup, see [backend/README.md](backend/README.md).

### Step 1: Create the Database

1. Open **pgAdmin**, right-click **Databases** → **Create** → **Database...**
2. Name the database exactly **`caresync_db`** and click **Save** (tables are created automatically on startup).

### Step 2: Configure Environment Variables

1. In the `backend/` folder, create a file named **`.env`**.
2. Paste the following and replace `YOUR_PASSWORD` with your PostgreSQL password:

```text
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/caresync_db
SECRET_KEY=my_super_secret_key_123456789
FRONTEND_URL=http://127.0.0.1:5500
FLASK_DEBUG=0
```

### Step 3: Start the Backend (Flask + PostgreSQL)

```bash
cd backend

# Activate virtual environment:

# Windows:
.\venv\Scripts\activate

# Mac/Linux:
source venv/bin/activate

pip install -r requirements.txt
python app.py
```

The API server will run at `http://127.0.0.1:5000`.

### Step 4: Start the Frontend

1. Open the root project folder in VS Code.
2. Right-click `index.html` and select **"Open with Live Server"** (`http://127.0.0.1:5500`).

### Step 5: First-Time Login

1. Click **Register** on the website and create a new doctor account.
2. Copy the **Email Verification Link** printed in the backend terminal and open it in your browser.
3. Return to the Login page and sign in with your new credentials.
