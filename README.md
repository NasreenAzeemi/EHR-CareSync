# CareSync – Electronic Health Record System

A professional, responsive, and standards-compliant Electronic Health Record (EHR) web application designed specifically from a physician's perspective. Developed for the university course **Application of Health Informatics**.

---

## 🏥 Architecture & Tech Stack

CareSync adheres strictly to core web primitives, delivering an intuitive, reliable clinical interface without heavy JavaScript frameworks or fragile build steps:

- **HTML5 & Semantic Structure** – Clean, accessible document flow tailored for clinical workflows.
- **CSS3 & Custom Design Tokens** – Medical Blue theme (`#2563EB`, `#163B65`, `#EFF6FF`) matching modern clinical SaaS design systems.
- **Bootstrap 5.3+ & Bootstrap Icons** – Responsive grid, modals, accessible form components, and comprehensive iconography.
- **Vanilla JavaScript (ES6+ Modules)** – Modular, maintainable client-side state handling and reactive UI updates.
- **Flatpickr Library** – Dedicated JavaScript datepicker for precision clinical date scheduling used for every date field (DOB, appointment date, vaccination date), all displayed as `DD MMM YYYY`.
- **Client-Side Persistence & Mock API Layer** – Robust `localStorage` engine and async mock REST API module (`js/api.js`) ready for immediate backend integration.

---

## 🚀 Application Structure & Pages

1. **`index.html` (Homepage & Public Portal)**
   - Healthcare technology brand presentation.
   - Comprehensive EHR overview, key modules, features, system security, and "About Us" section.
   - Interactive quick-start links to the Doctor Portal and SUS Evaluation.

2. **`auth.html` (Doctor Authentication)**
   - Doctor login and new practitioner registration.
   - Password strength evaluation meter with real-time feedback.
   - Password recovery (forgot password) and registration email confirmation workflows.
   - Password visibility toggles on all password fields.

3. **`dashboard.html` (Doctor Clinical Dashboard)**
   - Personalized clinical greeting and specialty display.
   - Key patient metric summary cards (Total Patients, Active Cases, Vitals Recorded, Pending Billing).
   - Real-time patient quick-search and recent patient activity overview.
   - Direct shortcuts to register new patients or jump to full management tables.

4. **`appointments.html` (Appointment Schedule)**
   - Status summary cards (Scheduled, Confirmed, Pending, Cancelled) computed from the doctor's real appointment data. *Scheduled* = open visits (Confirmed + Pending).
   - "Appointment schedule" card with a live search (patient, reason or date, `Ctrl + K`), a status dropdown and a "Showing X of Y appointments" counter.
   - Row actions: mark complete, flag / add note, cancel (with confirmation). Completed and Cancelled visits are final.
   - "New appointment" booking form with validation (patient, future date, time, reason) and double-booking protection.
   - **Time field:** one 24-hour `HH:MM` field (e.g. `14:30`) with a list of 15-minute slots. Type any valid time (`1430`, `930` and `2:30 PM` are tidied to `14:30` / `09:30`); every time in the system is shown as 24-hour `HH:MM`.
   - Data lives in `localStorage` key `careSyncAppointments` (`js/appointments.js`), scoped per doctor. Deleting a patient also removes that patient's appointments.

5. **`patients.html` (Patient EHR Records & CRUD Management)**
   - Comprehensive patient directory with doctor-scoped access.
   - Live multi-field filtering by Name, Patient ID, Gender, and Blood Group.
   - Sorting, dynamic table rendering, quick-action toolbars, and Quick View summary modal.
   - Secure patient record deletion with modal confirmation.

6. **`patient-form.html` (Full Clinical EHR Form & Editor)**
   - Complete 10-section EHR record supporting creation and real-time editing:
     - **A. Demographics:** Full name, gender radios, native DOB picker, auto-calculated age, avatar photo upload & preview.
     - **B. Clinical Measurements:** Height, weight, auto-calculated BMI (kg/m²), blood group dropdown.
     - **C. Allergies:** Interactive checkboxes for common drug and environmental allergens.
     - **D. Medical History:** Detailed clinical narrative textarea.
     - **E. Medications:** Current prescription regimen textarea.
     - **F. Immunizations:** Flatpickr JavaScript datepicker for vaccination dates.
     - **G. Laboratory Results:** Structured test findings and values.
     - **H. Radiology Images:** Diagnostic image file upload with immediate clinical preview.
     - **I. Vital Signs:** Blood pressure, heart rate, temperature, and respiration tracking.
     - **J. Billing & Invoicing:** Patient statement balances and payment status selectors.
   - Form actions: Save Patient, Update Record, Reset Form, Cancel and (edit mode only) Delete with confirmation.
   - Laboratory results: enter one result per line; the patient record shows them as a bulleted list.

7. **`evaluation.html` (System Usability Scale - SUS)**
   - Complete 10-item standard SUS psychometric questionnaire (Brooke, 1996).
   - Real-time SUS score calculator applying official alternating weighting formula ((Odd - 1) + (5 - Even)) * 2.5.
   - Instant grade (A–F), adjective rating (Poor to Excellent), and percentile benchmark comparison against industry standards (68.0).

### Shared UI behaviour

- **Column filters:** every table header (except the Actions column) has a funnel button that opens a small filter for that column (`js/table-filters.js`). Column filters combine with each page's own search and dropdowns.
- **Search shortcut:** `Ctrl + K` (`Cmd + K` on Mac) focuses the main search field of the current page.
- **Placeholders:** hints only. They show the expected format (e.g. `DD MMM YYYY`, `Amount in EUR, e.g. 150`), disappear on focus, and never replace the visible label or validation.

---

## 🛠️ How to Run the Application Locally

CareSync requires no build pipelines, compilers, or npm installations. You can run it with any standard HTTP server:

### Option 1: Python HTTP Server (Recommended)
Open a terminal in the project directory:
```bash
# Python 3
python -m http.server 8000
```
Then open your browser at:
```
http://localhost:8000
```

### Option 2: VS Code Live Server
1. Open the project folder in Visual Studio Code.
2. Install the **Live Server** extension.
3. Right-click `index.html` and choose **"Open with Live Server"**.

---

## 🔒 Security & Data Scope Clarifications

- **Demo Mode:** In this frontend prototype, data is maintained in the browser's `localStorage` under key `careSyncPatients` and doctor sessions under `careSyncSession`.
- **Backend Readiness:** Doctor-specific patient isolation and access control lists (ACLs) are architecturally handled via `js/api.js`. In a production environment, authorization headers (JWT/OAuth2) and database foreign keys enforce strict tenant boundaries on the server.
- **Simulated Credentials:** Passwords are not stored in plaintext; demo login uses client validation simulating a secure authentication handshake.

---

## 🔌 Backend Integration Blueprint

All data persistence is cleanly decoupled through `js/api.js`. To connect CareSync to a live backend (such as Node.js/Express, Python/FastAPI/Django, or PHP/Laravel):

1. Set `API_BASE_URL` in `js/api.js`:
   ```javascript
   const API_BASE_URL = "https://your-ehr-api.com/v1";
   ```
2. Replace the simulated `localStorage` handlers with standard `fetch()` calls matching the documented endpoints:
   - `POST /auth/login`
   - `POST /auth/register`
   - `POST /auth/forgot-password`
   - `POST /auth/verify-email`
   - `GET /patients`
   - `GET /patients/:id`
   - `POST /patients`
   - `PUT /patients/:id`
   - `DELETE /patients/:id`
