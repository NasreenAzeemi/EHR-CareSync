// patients.js – Complete Patient Data Management & CRUD Engine
// -----------------------------------------------------------------
// Scoped to the authenticated doctor's session.
// Uses localStorage under key "careSyncPatients" for demo persistence.

const STORAGE_KEY = "careSyncPatients";
const SESSION_KEY = "careSyncSession";
const LOGIN_PAGE = "auth.html#login";
const DEFAULT_DOCTOR_ID = "DOC-001"; // owner of the seed data / legacy records

// ---------------------------------------------------------------
// Authentication Guard
// ---------------------------------------------------------------
// Returns the logged-in doctor (from the session written by auth.js) or null.
window.getCurrentDoctor = function() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw).user;
    return user && user.id ? user : null;
  } catch (e) {
    return null;
  }
};

window.signOutDoctor = function() {
  localStorage.removeItem(SESSION_KEY);
  try { sessionStorage.removeItem('careSyncNavTrail'); sessionStorage.removeItem('careSyncRestoreView'); } catch (e) { /* ignore */ }
};

// Runs as soon as this script loads: logged-out visitors are sent to the login page
// and the page is hidden so no patient data is ever shown.
(function authGuard() {
  if (!window.getCurrentDoctor()) {
    document.documentElement.style.display = "none";
    window.location.replace(LOGIN_PAGE);
  }
})();

// Seed data if storage is empty
const INITIAL_DEMO_PATIENTS = [
  {
    id: "P001",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "John",
    lastName: "Doe",
    gender: "Male",
    dob: "1985-04-12",
    heightCm: 180,
    weightKg: 82,
    bloodGroup: "A+",
    allergies: ["Penicillin"],
    medications: ["Lisinopril 10mg daily"],
    medicalHistory: "Essential hypertension diagnosed in 2018. Well-controlled with ACE inhibitors.",
    immunizations: ["2023-10-15"],
    labResults: "CBC: Normal. Fasting glucose: 95 mg/dL. Lipid panel: LDL 110, HDL 52.",
    radiologyImages: [],
    vitals: "BP: 128/82 mmHg, HR: 72 bpm, SpO2: 98%, Temp: 36.8 C",
    billing: { amount: 150, status: "Paid" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P002",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Emily",
    lastName: "Smith",
    gender: "Female",
    dob: "1992-11-23",
    heightCm: 165,
    weightKg: 58,
    bloodGroup: "O-",
    allergies: ["Peanuts", "Latex"],
    medications: ["Albuterol inhaler PRN"],
    medicalHistory: "Mild persistent asthma. Seasonal allergic rhinitis.",
    immunizations: ["2023-09-01"],
    labResults: "Spirometry: FEV1/FVC 82%. Eosinophils mildly elevated.",
    radiologyImages: [],
    vitals: "BP: 116/74 mmHg, HR: 68 bpm, SpO2: 99%, Temp: 36.6 C",
    billing: { amount: 85, status: "Pending" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P003",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Robert",
    lastName: "Chen",
    gender: "Male",
    dob: "1978-08-05",
    heightCm: 175,
    weightKg: 76,
    bloodGroup: "B+",
    allergies: [],
    medications: ["Metformin 500mg BID"],
    medicalHistory: "Type 2 Diabetes Mellitus managed with lifestyle and oral hypoglycemics.",
    immunizations: ["2023-11-10"],
    labResults: "HbA1c: 6.8%. Serum creatinine: 0.9 mg/dL. eGFR > 90.",
    radiologyImages: [],
    vitals: "BP: 130/84 mmHg, HR: 75 bpm, SpO2: 97%, Temp: 37.0 C",
    billing: { amount: 210, status: "Paid" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P004",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Sarah",
    lastName: "Jenkins",
    gender: "Female",
    dob: "2000-03-18",
    heightCm: 170,
    weightKg: 64,
    bloodGroup: "AB+",
    allergies: ["Penicillin"],
    medications: [],
    medicalHistory: "Annual routine health maintenance. No chronic medical conditions.",
    immunizations: ["2024-01-20"],
    labResults: "Comprehensive metabolic panel: All values within normal limits.",
    radiologyImages: [],
    vitals: "BP: 112/70 mmHg, HR: 64 bpm, SpO2: 100%, Temp: 36.7 C",
    billing: { amount: 60, status: "Paid" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P005",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Margaret",
    lastName: "Okonkwo",
    gender: "Female",
    dob: "1949-02-27",
    heightCm: 158,
    weightKg: 69,
    bloodGroup: "A-",
    allergies: ["Sulfa Drugs"],
    medications: ["Bisoprolol 2.5mg daily", "Apixaban 5mg BID", "Atorvastatin 20mg nightly"],
    medicalHistory: "Paroxysmal atrial fibrillation since 2019 on anticoagulation. Mild osteoarthritis of both knees. Cataract surgery (right eye) in 2022.",
    immunizations: ["2024-10-02"],
    labResults: "INR not required (on apixaban). Creatinine 1.1 mg/dL, eGFR 58. TSH 2.1 mIU/L.",
    radiologyImages: [],
    vitals: "BP: 138/86 mmHg, HR: 82 bpm (irregular), SpO2: 96%, Temp: 36.5 C",
    billing: { amount: 240, status: "Pending" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P006",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Lukas",
    lastName: "Hoffmann",
    gender: "Male",
    dob: "1996-07-09",
    heightCm: 188,
    weightKg: 84,
    bloodGroup: "O+",
    allergies: [],
    medications: ["Ibuprofen 400mg PRN"],
    medicalHistory: "Right ankle sprain (grade II) during football, 6 weeks ago. Physiotherapy ongoing. Otherwise healthy.",
    immunizations: ["2024-03-14"],
    labResults: "No recent labs required.",
    radiologyImages: [],
    vitals: "BP: 122/76 mmHg, HR: 58 bpm, SpO2: 99%, Temp: 36.6 C",
    billing: { amount: 95, status: "Paid" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P007",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Priya",
    lastName: "Raman",
    gender: "Female",
    dob: "1988-12-03",
    heightCm: 162,
    weightKg: 61,
    bloodGroup: "B-",
    allergies: ["Latex"],
    medications: ["Levothyroxine 75mcg daily", "Folic acid 400mcg daily"],
    medicalHistory: "Hashimoto thyroiditis diagnosed 2016, stable on replacement. Currently 24 weeks pregnant, followed jointly with obstetrics.",
    immunizations: ["2024-09-20"],
    labResults: "TSH 1.8 mIU/L, free T4 normal. Hb 11.6 g/dL. Glucose tolerance test scheduled.",
    radiologyImages: [],
    vitals: "BP: 110/68 mmHg, HR: 84 bpm, SpO2: 99%, Temp: 36.9 C",
    billing: { amount: 120, status: "Pending" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P008",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Daniel",
    lastName: "Moreno",
    gender: "Male",
    dob: "1963-05-30",
    heightCm: 172,
    weightKg: 98,
    bloodGroup: "A+",
    allergies: ["Peanuts"],
    medications: ["Tiotropium inhaler daily", "Salbutamol inhaler PRN", "Amlodipine 5mg daily"],
    medicalHistory: "COPD (GOLD 2), ex-smoker of 30 pack-years, quit 2020. Hypertension. Two exacerbations in the last year.",
    immunizations: ["2024-10-11"],
    labResults: "Spirometry: FEV1 62% predicted. CRP 4 mg/L. Chest X-ray: hyperinflation, no consolidation.",
    radiologyImages: [],
    vitals: "BP: 142/88 mmHg, HR: 88 bpm, SpO2: 93%, Temp: 36.8 C",
    billing: { amount: 310, status: "Overdue" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P009",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Aiko",
    lastName: "Tanaka",
    gender: "Female",
    dob: "2011-09-15",
    heightCm: 152,
    weightKg: 43,
    bloodGroup: "AB-",
    allergies: ["Penicillin", "Peanuts"],
    medications: ["Cetirizine 10mg daily (spring)", "Adrenaline auto-injector 0.3mg (emergency)"],
    medicalHistory: "Paediatric patient. Severe peanut allergy with one anaphylaxis episode (2019). Seasonal hay fever. Growth on 50th centile.",
    immunizations: ["2024-08-28"],
    labResults: "Specific IgE peanut: class 5. Full blood count normal.",
    radiologyImages: [],
    vitals: "BP: 104/64 mmHg, HR: 80 bpm, SpO2: 99%, Temp: 36.7 C",
    billing: { amount: 70, status: "Paid" },
    avatar: "images/default-avatar.svg"
  },
  {
    id: "P010",
    doctorId: DEFAULT_DOCTOR_ID,
    firstName: "Samuel",
    lastName: "Adeyemi",
    gender: "Other",
    dob: "1975-01-21",
    heightCm: 179,
    weightKg: 73,
    bloodGroup: "O-",
    allergies: [],
    medications: ["Sertraline 50mg daily", "Omeprazole 20mg daily"],
    medicalHistory: "Generalised anxiety disorder, improving on SSRI and talking therapy. Gastro-oesophageal reflux. Migraine without aura, 1-2 episodes a month.",
    immunizations: ["2023-12-05"],
    labResults: "Liver function tests normal. Vitamin D 18 ng/mL (low), supplement started.",
    radiologyImages: [],
    vitals: "BP: 124/80 mmHg, HR: 70 bpm, SpO2: 98%, Temp: 36.6 C",
    billing: { amount: 135, status: "Paid" },
    avatar: "images/default-avatar.svg"
  }
];

// Brings one stored record into the shape every page expects (text fields are text,
// allergies is a list, billing is { status, amount }). Returns true if anything changed.
function _normalizePatient(p) {
  const before = JSON.stringify(p);
  const str = (v) => (v == null ? "" : typeof v === "object" ? "" : String(v));
  if (!p.firstName && !p.lastName && p.name) {
    const parts = String(p.name).trim().split(/\s+/);
    p.firstName = parts.shift() || "";
    p.lastName = parts.join(" ");
  }
  p.firstName = str(p.firstName) || "Unnamed";
  p.lastName = str(p.lastName);
  p.id = str(p.id);
  p.gender = str(p.gender) || "Other";
  p.dob = str(p.dob || p.dateOfBirth);
  if (!p.bloodGroup && p.bloodType) p.bloodGroup = p.bloodType;
  p.bloodGroup = str(p.bloodGroup);
  if (typeof p.allergies === "string") {
    p.allergies = p.allergies.split(/[,;]/).map(s => s.trim()).filter(s => s && !/^(none|nkda|no known)/i.test(s));
  } else if (!Array.isArray(p.allergies)) {
    p.allergies = [];
  }
  p.allergies = p.allergies.map(a => str(a)).filter(Boolean);
  if (p.otherAllergies != null) p.otherAllergies = str(p.otherAllergies);
  if (p.vitals && typeof p.vitals === "object") {
    const v = p.vitals;
    const bits = [];
    if (v.bp || v.bloodPressure) bits.push("BP: " + (v.bp || v.bloodPressure) + " mmHg");
    if (v.hr || v.heartRate) bits.push("HR: " + (v.hr || v.heartRate) + " bpm");
    if (v.spo2 || v.oxygen) bits.push("SpO2: " + (v.spo2 || v.oxygen) + "%");
    if (v.temp || v.temperature) bits.push("Temp: " + (v.temp || v.temperature) + " C");
    p.vitals = bits.join(", ");
  } else {
    p.vitals = str(p.vitals);
  }
  if (typeof p.billing === "string") p.billing = { status: p.billing };
  if (!p.billing || typeof p.billing !== "object") p.billing = { status: "Pending", amount: 0 };
  const status = str(p.billing.status).toLowerCase();
  p.billing.status = status === "paid" ? "Paid" : status === "overdue" ? "Overdue" : "Pending";
  p.billing.amount = Number(p.billing.amount) || 0;
  if (!p.avatar) p.avatar = "images/default-avatar.svg";
  return JSON.stringify(p) !== before;
}

// Loads EVERY stored record (all doctors). Internal use only – never expose directly.
function _loadAllPatients() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Records saved before doctor-scoping existed belong to the default doctor;
        // records saved by older versions (or other apps) are repaired to the current shape
        let migrated = false;
        const cleaned = parsed.filter(p => p && typeof p === "object");
        if (cleaned.length !== parsed.length) migrated = true;
        cleaned.forEach(p => {
          if (!p.doctorId) { p.doctorId = DEFAULT_DOCTOR_ID; migrated = true; }
          if (_normalizePatient(p)) migrated = true;
        });
        if (migrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
        return cleaned;
      }
    } catch (e) {
      console.warn("Storage corrupted, re-initializing demo data:", e);
    }
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_PATIENTS));
  return JSON.parse(JSON.stringify(INITIAL_DEMO_PATIENTS));
}

// One-time top-up: browsers that saved data before the demo grew to 10 patients get the
// new demo patients too. Existing records are never changed; a demo patient the doctor
// deleted earlier is not brought back after this has run once.
(function topUpDemoPatients() {
  const DONE_KEY = "careSyncDemoPatientsV2";
  try {
    if (localStorage.getItem(DONE_KEY)) return;
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored = raw ? JSON.parse(raw) : null;
    if (Array.isArray(stored) && stored.length > 0) {
      const has = (s) => stored.some(p => p.firstName === s.firstName && p.lastName === s.lastName && p.dob === s.dob);
      let maxNum = 0;
      stored.forEach(p => { const n = parseInt(String(p.id).replace(/\D/g, ""), 10); if (!isNaN(n) && n > maxNum) maxNum = n; });
      INITIAL_DEMO_PATIENTS.slice(4).forEach(seed => {
        if (has(seed)) return;
        const idTaken = stored.some(p => p.id === seed.id);
        const id = idTaken ? "P" + String(++maxNum).padStart(3, "0") : seed.id;
        if (!idTaken) maxNum = Math.max(maxNum, parseInt(seed.id.slice(1), 10));
        stored.push(Object.assign(JSON.parse(JSON.stringify(seed)), { id }));
      });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    }
    localStorage.setItem(DONE_KEY, "1");
  } catch (e) { /* storage unavailable or corrupt: the normal loader handles it */ }
})();
// Every doctor's workspace starts with realistic sample records: the first time a doctor
// (including a newly registered one) opens the app with no patients, they get their own
// copy of the demo patients. Runs once per doctor, so deleting them later sticks.
(function seedDoctorWorkspace() {
  const DONE_KEY = "careSyncPatientsSeededFor";
  try {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return;
    let done = JSON.parse(localStorage.getItem(DONE_KEY) || "[]");
    if (!Array.isArray(done)) done = [];
    if (done.includes(doctor.id)) return;
    const all = _loadAllPatients();
    if (!all.some(p => p.doctorId === doctor.id)) {
      let maxNum = 0;
      all.forEach(p => { const n = parseInt(String(p.id).replace(/\D/g, ""), 10); if (!isNaN(n) && n > maxNum) maxNum = n; });
      const now = new Date().toISOString();
      INITIAL_DEMO_PATIENTS.forEach(seed => {
        all.push(Object.assign(JSON.parse(JSON.stringify(seed)), {
          id: "P" + String(++maxNum).padStart(3, "0"), doctorId: doctor.id, createdAt: now
        }));
      });
      _savePatients(all);
    }
    done.push(doctor.id);
    localStorage.setItem(DONE_KEY, JSON.stringify(done));
  } catch (e) { /* storage unavailable: pages still work, just without samples */ }
})();
function _savePatients(patients) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(patients));
}

// Only the records that belong to the logged-in doctor
function _loadPatients() {
  const doctor = window.getCurrentDoctor();
  if (!doctor) return [];
  return _loadAllPatients().filter(p => p.doctorId === doctor.id);
}

// Global CRUD API (every function is limited to the logged-in doctor's patients)
window.getAllPatients = function() {
  return _loadPatients();
};

window.getPatientById = function(id) {
  return _loadPatients().find(p => p.id === id) || null;
};

window.createPatient = function(patientData) {
  const doctor = window.getCurrentDoctor();
  if (!doctor) return null;
  const patients = _loadAllPatients();
  let maxNum = 0;
  patients.forEach(p => {
    const num = parseInt(p.id.replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > maxNum) maxNum = num;
  });
  const newId = "P" + String(maxNum + 1).padStart(3, "0");
  const newPatient = {
    ...patientData,
    id: newId,
    doctorId: doctor.id,
    createdAt: new Date().toISOString()
  };
  patients.push(newPatient);
  _savePatients(patients);
  return newPatient;
};

window.updatePatient = function(id, updatedData) {
  const doctor = window.getCurrentDoctor();
  if (!doctor) return false;
  const patients = _loadAllPatients();
  const index = patients.findIndex(p => p.id === id && p.doctorId === doctor.id);
  if (index === -1) return false;
  patients[index] = {
    ...patients[index],
    ...updatedData,
    id: id,
    doctorId: patients[index].doctorId,
    updatedAt: new Date().toISOString()
  };
  _savePatients(patients);
  return true;
};

window.deletePatient = function(id) {
  const doctor = window.getCurrentDoctor();
  if (!doctor) return false;
  const patients = _loadAllPatients();
  const remaining = patients.filter(p => !(p.id === id && p.doctorId === doctor.id));
  if (remaining.length === patients.length) return false;
  _savePatients(remaining);
  // Appointments of a deleted patient go with the record (no orphaned or re-used IDs)
  try {
    const rawAppts = localStorage.getItem("careSyncAppointments");
    if (rawAppts) {
      const appts = JSON.parse(rawAppts);
      if (Array.isArray(appts)) {
        localStorage.setItem("careSyncAppointments", JSON.stringify(
          appts.filter(a => !(a.patientId === id && a.doctorId === doctor.id))
        ));
      }
    }
  } catch (e) {
    console.warn("Could not clean up appointments for", id, e);
  }
  return true;
};

// ---------------------------------------------------------------
// Patient search
// ---------------------------------------------------------------
// Case-, accent- and spacing-insensitive text used for matching.
// "  JÖSÉ   o'Neil " -> "jose o'neil"
function _normSearch(v) {
  return String(v == null ? '' : v)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Fields searched
//   * core fields (any length of text matches): first / last / full name, patient ID,
//     phone and email when a record has them
//   * keyword fields (need 3+ characters, so a single letter like "e" is matched by
//     names and IDs only and not by every "male"/"female"): gender, blood group
//     (an exact blood group such as "o-" always works) and allergy names
// Free-text clinical notes (history, labs, vitals, allergy descriptions) are
// deliberately NOT searched, so a query can never surface them.
function _searchIndex(p) {
  const first = _normSearch(p.firstName);
  const last = _normSearch(p.lastName);
  const id = _normSearch(p.id);
  const core = [
    first,
    last,
    first + ' ' + last,
    last + ' ' + first,
    id,
    id.replace(/^([a-z]+)0+(?=\d)/, '$1'),          // "p003" also matches "p3"
    _normSearch(p.email)
  ];
  const phone = String(p.phone || p.phoneNumber || '');
  if (phone) core.push(_normSearch(phone), phone.replace(/\D/g, ''));
  return {
    core: core.join(' | '),
    keywords: [_normSearch(p.gender), _normSearch(p.bloodGroup)]
      .concat((Array.isArray(p.allergies) ? p.allergies : []).map(_normSearch)),
    blood: _normSearch(p.bloodGroup)
  };
}

// Every word in the query must match somewhere in the record (any order),
// so "chen rob", "Robert Chen" and "chen, robert" all find the same patient.
window.patientMatchesQuery = function(patient, query) {
  const tokens = _normSearch(query).split(' ').filter(Boolean);
  if (!tokens.length) return true;
  const idx = _searchIndex(patient);
  return tokens.every(t =>
    idx.core.includes(t) ||
    t === idx.blood ||
    (t.length >= 3 && idx.keywords.some(k => k.includes(t)))
  );
};

window.searchPatients = function(query) {
  const patients = _loadPatients();
  if (!_normSearch(query)) return patients;
  return patients.filter(p => window.patientMatchesQuery(p, query));
};

window.formatDate = function(iso) {
  // Shared display format for every date in the app: DD MMM YYYY (e.g. 05 Aug 1978)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return iso ? String(iso) : '';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return m[3] + ' ' + (MON[parseInt(m[2], 10) - 1] || m[2]) + ' ' + m[1];
};

window.calculateAge = function(dob) {
  if (!dob) return "";
  const birth = new Date(dob);
  const now = new Date();
  if (isNaN(birth.getTime())) return "";
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
    age--;
  }
  return age >= 0 ? age : 0;
};

window.calculateBMI = function(weightKg, heightCm) {
  const w = parseFloat(weightKg);
  const h = parseFloat(heightCm) / 100;
  if (!w || !h || h <= 0) return "";
  return (w / (h * h)).toFixed(1);
};

// ---------------------------------------------------------------
// Shared page behaviour: doctor details in the header + Sign Out
// ---------------------------------------------------------------
// Fills the doctor's name / specialty / avatar wherever a page has the data-doctor-* hooks.
// Called on load and again after the clinician saves their profile.
window.applyDoctorHeader = function() {
  const doctor = window.getCurrentDoctor();
  if (doctor) {
    const shortName = (doctor.fullName || doctor.username || '').replace(/,.*$/, '');
    document.querySelectorAll('[data-doctor-name]').forEach(el => { el.textContent = shortName; });
    document.querySelectorAll('[data-doctor-greeting]').forEach(el => { el.textContent = doctor.fullName || shortName; });
    document.querySelectorAll('[data-doctor-meta]').forEach(el => {
      el.textContent = [doctor.specialty, 'ID: ' + doctor.id].filter(Boolean).join(' \u2022 ');
    });
    if (window.applyDoctorAvatar) window.applyDoctorAvatar();
  }
};

document.addEventListener('DOMContentLoaded', () => {
  window.applyDoctorHeader();
  document.querySelectorAll('[data-signout]').forEach(el => {
    el.addEventListener('click', () => window.signOutDoctor());
  });

  // Ctrl + K (Cmd + K on Mac) jumps to the page's main search field
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      const target = document.querySelector('[data-shortcut-search]');
      if (target) {
        e.preventDefault();
        target.focus();
        target.select();
      }
    }
  });
});

// ===============================================================
// Go Back: safe in-app navigation (sessionStorage trail, never leaves the EHR)
// ===============================================================
// Every EHR page records itself in a small per-tab trail. "Go Back" links to the page
// before the current one in that trail, or to the patient directory when there is none
// (direct visit, bookmark, new tab). Only known EHR pages are ever used as a target.
// Pages with a search / filters (patients, appointments) save their view when they are left
// and restore it when the user comes back through Go Back.
(function () {
  'use strict';
  const TRAIL_KEY = 'careSyncNavTrail';
  const RESTORE_KEY = 'careSyncRestoreView';
  const FALLBACK = 'patients.html';
  const PAGES = {
    'dashboard.html': 'Dashboard',
    'patients.html': 'Patient Directory',
    'appointments.html': 'Appointments',
    'patient-view.html': 'Patient Record',
    'patient-form.html': 'Patient Form'
  };
  const pageOf = (u) => String(u).split('?')[0];
  const here = () => (window.location.pathname.split('/').pop() || '') + window.location.search;

  function readTrail() {
    try {
      const t = JSON.parse(sessionStorage.getItem(TRAIL_KEY) || '[]');
      return Array.isArray(t) ? t.filter(x => typeof x === 'string' && PAGES[pageOf(x)]) : [];
    } catch (e) { return []; }
  }
  function writeTrail(t) {
    try { sessionStorage.setItem(TRAIL_KEY, JSON.stringify(t.slice(-30))); } catch (e) { /* ignore */ }
  }

  // Record this page. Returning to a page that is already in the trail cuts the trail back to it.
  const current = here();
  if (PAGES[pageOf(current)] && window.getCurrentDoctor()) {
    let trail = readTrail();
    const at = trail.lastIndexOf(current);
    if (at !== -1) trail = trail.slice(0, at + 1); else trail.push(current);
    writeTrail(trail);
  }

  window.getGoBackTarget = function () {
    const trail = readTrail();
    const at = trail.lastIndexOf(here());
    return (at > 0 && trail[at - 1]) ? trail[at - 1] : FALLBACK;
  };

  window.CSNav = {
    saveView: function (page, state) {
      try { sessionStorage.setItem('careSyncView:' + page, JSON.stringify(state)); } catch (e) { /* ignore */ }
    },
    // Returns the saved view only when the user arrived through Go Back
    takeView: function (page) {
      try {
        if (sessionStorage.getItem(RESTORE_KEY) !== page) return null;
        sessionStorage.removeItem(RESTORE_KEY);
        return JSON.parse(sessionStorage.getItem('careSyncView:' + page) || 'null');
      } catch (e) { return null; }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('[data-go-back]').forEach(a => {
      const target = window.getGoBackTarget();
      const label = PAGES[pageOf(target)] || PAGES[FALLBACK];
      a.setAttribute('href', target);
      a.setAttribute('aria-label', 'Go Back to ' + label);
      a.setAttribute('title', 'Go Back to ' + label);
      a.addEventListener('click', () => {
        try { sessionStorage.setItem(RESTORE_KEY, pageOf(target)); } catch (e) { /* ignore */ }
      });
    });
    // a restore request that nobody picked up must not leak into a later visit
    setTimeout(() => { try { sessionStorage.removeItem(RESTORE_KEY); } catch (e) { /* ignore */ } }, 0);
  });
})();

// ===============================================================
// Clinician profile: data layer (own profile only)
// ===============================================================
// Profiles live in the existing doctor-account store (localStorage "careSyncUsers", the same
// records auth.js signs in against). The signed-in doctor is taken from the session, NEVER from
// an ID passed by the page, so a clinician can only ever change their own record.
(function () {
  'use strict';
  const USERS = 'careSyncUsers';
  const EDITABLE = ['fullName', 'email', 'phone', 'title', 'specialty', 'department', 'bio', 'avatar'];
  const LIMITS = { fullName: 100, email: 120, phone: 25, title: 60, specialty: 80, department: 80, bio: 500 };
  const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const AVATAR_MAX_CHARS = 400000;   // ~300 KB: the page downsizes to 256 px, so real photos are far smaller

  function readUsers() {
    try {
      const u = JSON.parse(localStorage.getItem(USERS) || '[]');
      return Array.isArray(u) ? u : [];
    } catch (e) { return []; }
  }

  // Remove control characters and anything tag-like; keep line breaks only where allowed
  function clean(v, multiline) {
    let t = String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/[<>]/g, '');
    t = multiline ? t.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '')
                  : t.replace(/[\u0000-\u001F\u007F]/g, ' ');
    t = multiline ? t.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ');
    return t.trim();
  }

  window.isValidDoctorAvatar = function (v) {
    return typeof v === 'string' && v.length <= AVATAR_MAX_CHARS && AVATAR_RE.test(v);
  };

  // Safe copy of the signed-in doctor's profile (never includes the password)
  window.getDoctorProfile = function () {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return null;
    const rec = readUsers().find(u => u.id === doctor.id) || {};
    return {
      id: doctor.id,
      username: rec.username || doctor.username || '',
      role: doctor.role || 'Doctor',
      fullName: rec.fullName || doctor.fullName || '',
      email: rec.email || doctor.email || '',
      phone: rec.phone || '',
      title: rec.title || '',
      specialty: rec.specialty || doctor.specialty || '',
      department: rec.department || '',
      bio: rec.bio || '',
      avatar: window.isValidDoctorAvatar(rec.avatar) ? rec.avatar : '',
      updatedAt: rec.updatedAt || ''
    };
  };

  // Update the signed-in doctor's own profile. `changes` may contain ONLY the editable keys;
  // anything else (id, username, role, password, createdAt ...) is ignored, and keys that are not
  // supplied are left exactly as they are. `avatar: null` removes the photo.
  // Returns { ok: true, profile } or { ok: false, error, errors: { field: message } }.
  window.updateOwnDoctorProfile = function (changes) {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return { ok: false, error: 'You are signed out. Please sign in again.' };
    changes = changes && typeof changes === 'object' ? changes : {};

    const users = readUsers();
    const idx = users.findIndex(u => u.id === doctor.id);
    if (idx === -1) return { ok: false, error: 'Your account could not be found. Please sign in again.' };

    const errors = {};
    const patch = {};
    EDITABLE.forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(changes, key)) return;
      if (key === 'avatar') {
        if (changes.avatar === null || changes.avatar === '') patch.avatar = null;
        else if (window.isValidDoctorAvatar(changes.avatar)) patch.avatar = changes.avatar;
        else errors.avatar = 'The photo is not a valid JPG, PNG or WebP image, or is too large.';
        return;
      }
      patch[key] = clean(changes[key], key === 'bio');
    });

    if ('fullName' in patch) {
      if (patch.fullName.length < 2) errors.fullName = 'Enter your name (at least 2 characters).';
      else if (!/[A-Za-z\u00C0-\u024F]/.test(patch.fullName)) errors.fullName = 'The name must contain letters.';
    }
    if ('email' in patch) {
      if (!patch.email) errors.email = 'Enter your email address.';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(patch.email)) errors.email = 'Enter a valid email address, e.g. name@hospital.org.';
      else {
        const lower = patch.email.toLowerCase();
        const taken = users.some((u, i) => i !== idx &&
          ((u.email || '').toLowerCase() === lower || String(u.username || '').toLowerCase() === lower));
        if (taken) errors.email = 'This email address is already used by another account.';
      }
    }
    if ('phone' in patch && patch.phone) {
      const digits = patch.phone.replace(/\D/g, '');
      if (!/^[0-9+()\-.\s]+$/.test(patch.phone) || digits.length < 6 || digits.length > 15) {
        errors.phone = 'Enter a valid phone number (6\u201315 digits; + ( ) - . and spaces allowed).';
      }
    }
    Object.keys(LIMITS).forEach(key => {
      if (key in patch && !errors[key] && String(patch[key]).length > LIMITS[key]) {
        errors[key] = 'Use at most ' + LIMITS[key] + ' characters.';
      }
    });

    if (Object.keys(errors).length) return { ok: false, error: 'Please correct the highlighted fields.', errors: errors };

    const next = Object.assign({}, users[idx]);
    Object.keys(patch).forEach(key => {
      if (key === 'avatar' && patch.avatar === null) delete next.avatar;
      else next[key] = patch[key];
    });
    next.updatedAt = new Date().toISOString();
    users[idx] = next;

    // Keep the session snapshot (name / email / specialty shown across the app) in step
    let sessionRaw = null;
    try { sessionRaw = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { sessionRaw = null; }
    try {
      localStorage.setItem(USERS, JSON.stringify(users));
      if (sessionRaw && sessionRaw.user && sessionRaw.user.id === doctor.id) {
        sessionRaw.user.fullName = next.fullName;
        sessionRaw.user.email = next.email;
        sessionRaw.user.specialty = next.specialty;
        localStorage.setItem(SESSION_KEY, JSON.stringify(sessionRaw));
      }
    } catch (e) {
      return { ok: false, error: 'The browser storage is full, so nothing was saved. Try a smaller photo.' };
    }
    return { ok: true, profile: window.getDoctorProfile() };
  };
})();

// ===============================================================
// Clinician avatar in the header (and any other [data-doctor-name] account block)
// ===============================================================
(function () {
  'use strict';

  function avatarBoxes() {
    const boxes = [];
    document.querySelectorAll('[data-doctor-name]').forEach(el => {
      const wrap = el.closest('.border-start');
      const box = wrap && wrap.querySelector('.rounded-circle');
      if (box && !boxes.includes(box)) boxes.push(box);
    });
    return boxes;
  }

  function showIcon(box) {
    if (box.dataset.csIconHtml === undefined) return;
    box.innerHTML = box.dataset.csIconHtml;
    box.classList.remove('p-0', 'overflow-hidden');
    box.classList.add('p-2');
  }

  window.applyDoctorAvatar = function () {
    const profile = window.getDoctorProfile();
    if (!profile) return;
    const shortName = (profile.fullName || profile.username || 'clinician').replace(/,.*$/, '');
    avatarBoxes().forEach(box => {
      if (box.dataset.csIconHtml === undefined) box.dataset.csIconHtml = box.innerHTML;
      if (!profile.avatar) { showIcon(box); return; }
      const img = document.createElement('img');
      img.alt = 'Profile photo of ' + shortName;
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
      img.addEventListener('error', () => showIcon(box));   // broken image -> keep the default icon
      window.makeEnlargeable(img, shortName);
      img.src = profile.avatar;
      box.classList.remove('p-2');
      box.classList.add('p-0', 'overflow-hidden');
      box.innerHTML = '';
      box.appendChild(img);
    });
  };
})();

// ===============================================================
// Clinician "Edit profile" (reuses the Bootstrap modal + the photo-field styles of the patient form)
// ===============================================================
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  if (!window.getCurrentDoctor() || typeof bootstrap === 'undefined') return;

  const DEFAULT_AVATAR = 'images/default-avatar.svg';
  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
  const $ = (id) => document.getElementById(id);

  // ---- Markup (same classes as the existing appointment / patient modals) ----
  document.body.insertAdjacentHTML('beforeend', `
    <div class="modal fade" id="docProfileModal" tabindex="-1" aria-labelledby="docProfileModalLabel" aria-hidden="true">
      <div class="modal-dialog modal-lg modal-dialog-scrollable">
        <form class="modal-content border-0 shadow" id="docProfileForm" novalidate>
          <div class="modal-header bg-white border-bottom py-3">
            <h5 class="modal-title fw-bold" id="docProfileModalLabel">Edit profile</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body p-4">
            <div class="alert alert-danger py-2 small d-none" id="docProfileError" role="alert"></div>
            <div class="alert alert-warning py-2 small d-none" id="docDiscardBar" role="alert">
              <div class="mb-2">Discard your unsaved changes?</div>
              <button type="button" class="btn btn-secondary btn-sm me-2" id="docKeepEditingBtn">Keep editing</button>
              <button type="button" class="btn btn-danger btn-sm" id="docDiscardBtn">Discard changes</button>
            </div>
            <div class="row g-3">
              <div class="col-12">
                <label class="form-label" id="docPhotoLabel" for="docPhotoChange">Profile photo</label>
                <div class="cs-avatar-field">
                  <div class="cs-avatar-frame" id="docPhotoFrame">
                    <img id="docPhotoPreview" class="cs-avatar-img" src="${DEFAULT_AVATAR}" alt="Profile photo preview" />
                  </div>
                  <div class="cs-avatar-controls">
                    <input class="d-none" type="file" id="docPhotoInput" accept="image/jpeg,image/png,image/webp" tabindex="-1" aria-labelledby="docPhotoLabel" />
                    <div class="d-flex flex-wrap gap-2">
                      <button type="button" class="btn btn-outline-primary cs-avatar-btn" id="docPhotoChange" aria-describedby="docPhotoHelp docPhotoError"><i class="bi bi-camera me-1" aria-hidden="true"></i>Change photo</button>
                      <button type="button" class="btn btn-outline-danger cs-avatar-btn" id="docPhotoRemove" disabled><i class="bi bi-trash me-1" aria-hidden="true"></i>Remove photo</button>
                    </div>
                    <div class="form-text mt-2" id="docPhotoHelp">JPG, PNG or WebP, up to 5 MB. Saved when you press Save changes.</div>
                    <div class="cs-avatar-error" id="docPhotoError" role="alert" hidden></div>
                    <div class="cs-avatar-note" id="docPhotoNote" role="status" hidden>
                      Your saved photo will be removed when you save.
                      <button type="button" class="btn btn-link p-0 align-baseline" id="docPhotoUndo">Keep saved photo</button>
                    </div>
                  </div>
                </div>
              </div>
              <div class="col-sm-6">
                <label for="docId" class="form-label">Clinician ID</label>
                <input type="text" class="form-control bg-light" id="docId" readonly aria-describedby="docIdHelp" />
                <div class="form-text" id="docIdHelp">Assigned by the system; it cannot be changed.</div>
              </div>
              <div class="col-sm-6">
                <label for="docUsername" class="form-label">Username</label>
                <input type="text" class="form-control bg-light" id="docUsername" readonly />
              </div>
              <div class="col-sm-6">
                <label for="docFullName" class="form-label">Display name <span class="text-danger">*</span></label>
                <input type="text" class="form-control" id="docFullName" maxlength="100" autocomplete="name" required />
                <div class="invalid-feedback"></div>
              </div>
              <div class="col-sm-6">
                <label for="docTitle" class="form-label">Professional title</label>
                <input type="text" class="form-control" id="docTitle" maxlength="60" placeholder="e.g. Consultant Physician" />
                <div class="invalid-feedback"></div>
              </div>
              <div class="col-sm-6">
                <label for="docSpecialty" class="form-label">Specialty</label>
                <input type="text" class="form-control" id="docSpecialty" maxlength="80" placeholder="e.g. Internal Medicine" />
                <div class="invalid-feedback"></div>
              </div>
              <div class="col-sm-6">
                <label for="docDepartment" class="form-label">Department</label>
                <input type="text" class="form-control" id="docDepartment" maxlength="80" placeholder="e.g. General Medicine" />
                <div class="invalid-feedback"></div>
              </div>
              <div class="col-sm-6">
                <label for="docEmail" class="form-label">Email address <span class="text-danger">*</span></label>
                <input type="email" class="form-control" id="docEmail" maxlength="120" autocomplete="email" required aria-describedby="docEmailHelp" />
                <div class="invalid-feedback"></div>
                <div class="form-text" id="docEmailHelp">Also works as a sign-in name.</div>
              </div>
              <div class="col-sm-6">
                <label for="docPhone" class="form-label">Phone number</label>
                <input type="tel" class="form-control" id="docPhone" maxlength="25" autocomplete="tel" placeholder="e.g. +49 8161 123456" />
                <div class="invalid-feedback"></div>
              </div>
              <div class="col-12">
                <label for="docBio" class="form-label">Professional summary</label>
                <textarea class="form-control" id="docBio" rows="3" maxlength="500" aria-describedby="docBioCount" placeholder="A short professional biography"></textarea>
                <div class="invalid-feedback"></div>
                <div class="form-text text-end" id="docBioCount" aria-live="off"></div>
              </div>
              <div class="col-12">
                <p class="small text-muted mb-0"><i class="bi bi-shield-lock me-1" aria-hidden="true"></i>Role, permissions and your password are not part of this form and cannot be changed here.</p>
              </div>
            </div>
          </div>
          <div class="modal-footer bg-light border-top py-2">
            <button type="button" class="btn btn-secondary btn-sm" id="docCancelBtn">Cancel</button>
            <button type="submit" class="btn btn-primary btn-sm" id="docSaveBtn">Save changes</button>
          </div>
        </form>
      </div>
    </div>
    <div class="toast-container position-fixed bottom-0 end-0 p-3">
      <div id="docProfileToast" class="toast align-items-center text-bg-dark border-0" role="status" aria-live="polite" aria-atomic="true">
        <div class="d-flex">
          <div class="toast-body" id="docProfileToastBody"></div>
          <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
        </div>
      </div>
    </div>`);

  const modalEl = $('docProfileModal');
  const form = $('docProfileForm');
  const TEXT_FIELDS = { fullName: 'docFullName', title: 'docTitle', specialty: 'docSpecialty', department: 'docDepartment', email: 'docEmail', phone: 'docPhone', bio: 'docBio' };
  const saveBtn = $('docSaveBtn');
  const errorBox = $('docProfileError');
  const discardBar = $('docDiscardBar');
  const frame = $('docPhotoFrame');
  const preview = $('docPhotoPreview');
  const photoInput = $('docPhotoInput');
  const photoError = $('docPhotoError');
  const photoNote = $('docPhotoNote');
  const changeBtn = $('docPhotoChange');
  const removeBtn = $('docPhotoRemove');

  let profile = null;        // what is saved right now
  let savedAvatar = '';      // saved custom photo ('' = default avatar)
  let pendingAvatar = null;  // photo chosen in this session, not saved yet
  let removeSaved = false;   // "Remove photo" pressed; the saved photo is only deleted on Save
  let busyPhoto = false;
  let saving = false;
  let snapshot = '';
  let forceClose = false;

  const readValues = () => Object.keys(TEXT_FIELDS).reduce((o, k) => { o[k] = $(TEXT_FIELDS[k]).value; return o; }, {});
  const stateKey = () => JSON.stringify([readValues(), pendingAvatar ? 'new' : '', removeSaved]);
  const isDirty = () => stateKey() !== snapshot;

  function toast(msg) {
    $('docProfileToastBody').textContent = msg;
    bootstrap.Toast.getOrCreateInstance($('docProfileToast'), { delay: 3500 }).show();
  }
  function clearFieldErrors() {
    form.querySelectorAll('.is-invalid').forEach(el => el.classList.remove('is-invalid'));
    errorBox.classList.add('d-none');
  }
  function showFieldError(id, msg) {
    const el = $(id);
    el.classList.add('is-invalid');
    const fb = el.parentNode.querySelector('.invalid-feedback');
    if (fb) fb.textContent = msg;
  }
  function updateBioCount() {
    const n = $('docBio').value.length;
    $('docBioCount').textContent = n + ' / 500 characters';
  }

  // ---- Photo ----
  function renderPhoto(tempSrc) {
    const shown = tempSrc || pendingAvatar || (removeSaved ? DEFAULT_AVATAR : (savedAvatar || DEFAULT_AVATAR));
    preview.src = shown;
    const name = (($('docFullName').value || (profile && profile.fullName) || 'clinician')).replace(/,.*$/, '').trim();
    preview.alt = shown === DEFAULT_AVATAR ? 'Default profile avatar' : 'Profile photo preview of ' + name;
    frame.classList.toggle('is-default', shown === DEFAULT_AVATAR);
    ['data-enlarge', 'data-enlarge-label', 'tabindex', 'role', 'title', 'aria-label'].forEach(a => preview.removeAttribute(a));
    if (shown !== DEFAULT_AVATAR && !tempSrc) window.makeEnlargeable(preview, name);
    frame.classList.toggle('is-loading', busyPhoto);
    removeBtn.disabled = busyPhoto || !(pendingAvatar || (savedAvatar && !removeSaved));
    changeBtn.disabled = busyPhoto;
    saveBtn.disabled = busyPhoto || saving;
    photoNote.hidden = !(removeSaved && !pendingAvatar && !!savedAvatar);
  }
  function showPhotoError(msg) { photoError.textContent = msg; photoError.hidden = false; frame.classList.add('is-invalid'); }
  function clearPhotoError() { photoError.textContent = ''; photoError.hidden = true; frame.classList.remove('is-invalid'); }

  // Centre-crop to a square (no stretching) and downscale; re-encoding also guarantees a real image
  function prepareAvatar(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const side = Math.min(img.naturalWidth, img.naturalHeight);
          if (!side) { reject(new Error('empty')); return; }
          const out = Math.min(256, side);
          const canvas = document.createElement('canvas');
          canvas.width = out; canvas.height = out;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, out, out);
          ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch (err) { reject(err); }
      };
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
  }

  preview.addEventListener('error', () => { if (!preview.src.endsWith(DEFAULT_AVATAR)) preview.src = DEFAULT_AVATAR; });
  changeBtn.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    if (!file) return;
    clearPhotoError();
    if (!PHOTO_TYPES.includes(file.type)) {
      showPhotoError('\u201c' + file.name + '\u201d is not a supported image. Use a JPG, PNG or WebP file.');
      photoInput.value = '';
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      showPhotoError('\u201c' + file.name + '\u201d is ' + (file.size / 1048576).toFixed(1) + ' MB. Choose an image up to 5 MB.');
      photoInput.value = '';
      return;
    }
    const url = URL.createObjectURL(file);
    busyPhoto = true;
    renderPhoto(url);
    prepareAvatar(url)
      .then((data) => { pendingAvatar = data; removeSaved = false; })
      .catch(() => showPhotoError('\u201c' + file.name + '\u201d could not be read as an image. Try a different file.'))
      .finally(() => {
        busyPhoto = false;
        URL.revokeObjectURL(url);
        photoInput.value = '';
        renderPhoto();
      });
  });
  removeBtn.addEventListener('click', () => {
    pendingAvatar = null;
    removeSaved = !!savedAvatar;     // flagged only: the saved photo stays until the form is saved
    clearPhotoError();
    renderPhoto();
    changeBtn.focus();
  });
  $('docPhotoUndo').addEventListener('click', () => {
    removeSaved = false;
    renderPhoto();
    removeBtn.focus();
  });

  // ---- Open / fill ----
  function fill() {
    profile = window.getDoctorProfile();
    if (!profile) return;
    $('docId').value = profile.id;
    $('docUsername').value = profile.username;
    Object.keys(TEXT_FIELDS).forEach(k => { $(TEXT_FIELDS[k]).value = profile[k] || ''; });
    savedAvatar = profile.avatar || '';
    pendingAvatar = null;
    removeSaved = false;
    busyPhoto = false;
    saving = false;
    saveBtn.textContent = 'Save changes';
    clearFieldErrors();
    clearPhotoError();
    discardBar.classList.add('d-none');
    updateBioCount();
    renderPhoto();
    snapshot = stateKey();
  }
  function openProfile() {
    fill();
    forceClose = false;
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
  window.openDoctorProfile = openProfile;
  modalEl.addEventListener('shown.bs.modal', () => $('docFullName').focus());
  $('docBio').addEventListener('input', updateBioCount);

  // ---- Leaving with unsaved changes ----
  modalEl.addEventListener('hide.bs.modal', (e) => {
    if (forceClose || !isDirty()) return;
    e.preventDefault();
    discardBar.classList.remove('d-none');
    $('docKeepEditingBtn').focus();
  });
  $('docCancelBtn').addEventListener('click', () => bootstrap.Modal.getOrCreateInstance(modalEl).hide());
  $('docKeepEditingBtn').addEventListener('click', () => { discardBar.classList.add('d-none'); $('docFullName').focus(); });
  $('docDiscardBtn').addEventListener('click', () => {
    forceClose = true;                // nothing was saved, so the stored profile is untouched
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
  });

  // ---- Save ----
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (saving || busyPhoto) return;      // prevents duplicate submissions
    clearFieldErrors();
    saving = true;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Saving\u2026';

    const changes = readValues();
    if (pendingAvatar) changes.avatar = pendingAvatar;
    else if (removeSaved) changes.avatar = null;

    const result = window.updateOwnDoctorProfile(changes);

    if (!result.ok) {
      saving = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save changes';
      errorBox.textContent = result.error || 'The profile could not be saved.';
      errorBox.classList.remove('d-none');
      const map = Object.assign({}, TEXT_FIELDS);
      let first = null;
      Object.keys(result.errors || {}).forEach(k => {
        if (k === 'avatar') { showPhotoError(result.errors[k]); return; }
        if (map[k]) { showFieldError(map[k], result.errors[k]); first = first || $(map[k]); }
      });
      if (first) first.focus();
      return;
    }
    window.applyDoctorHeader();           // header name, specialty and avatar update immediately
    // the form stays locked (saving = true) until the dialog has closed, so a double-click cannot save twice
    forceClose = true;
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
    toast('Profile updated.');
  });

  // ---- Entry points: sidebar item + the existing header account block ----
  const signOut = document.querySelector('#sidebar-wrapper [data-signout]');
  if (signOut && !document.querySelector('[data-edit-profile]')) {
    const link = document.createElement('a');
    link.href = '#';
    link.className = 'list-group-item list-group-item-action';
    link.setAttribute('data-edit-profile', '');
    link.innerHTML = '<i class="bi bi-person-gear me-2"></i> Edit Profile';
    signOut.parentNode.insertBefore(link, signOut);
  }
  document.querySelectorAll('[data-edit-profile]').forEach(el => {
    el.addEventListener('click', (e) => { e.preventDefault(); openProfile(); });
  });
  document.querySelectorAll('[data-doctor-name]').forEach(el => {
    const wrap = el.closest('.border-start');
    if (!wrap || wrap.dataset.csProfileTrigger) return;
    wrap.dataset.csProfileTrigger = '1';
    wrap.classList.add('cs-account-trigger');
    wrap.setAttribute('role', 'button');
    wrap.setAttribute('tabindex', '0');
    wrap.setAttribute('title', 'Edit profile');
    wrap.setAttribute('aria-label', 'Edit profile');
    wrap.addEventListener('click', openProfile);
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openProfile(); }
    });
  });
});

// ===============================================================
// Photo enlargement (patients and clinicians)
// ===============================================================
// Any image marked with data-enlarge opens in a simple full-screen viewer on click / Enter / Space.
// Close with Esc, the X button or a click outside the photo. Esc closes only the viewer, never
// a dialog that is open underneath it.
(function () {
  'use strict';
  let overlay = null, img = null, caption = null, closeBtn = null, opener = null;

  window.makeEnlargeable = function (el, label) {
    if (!el) return;
    el.setAttribute('data-enlarge', '');
    el.setAttribute('data-enlarge-label', label || '');
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('title', 'Click to enlarge');
    el.setAttribute('aria-label', 'Enlarge photo' + (label ? ': ' + label : ''));
  };
  // For previews whose picture changes (forms): on while a real photo is shown, off for the
  // default avatar or an empty preview.
  window.setEnlargeable = function (el, label, on) {
    if (!el) return;
    if (on) { window.makeEnlargeable(el, label); return; }
    ['data-enlarge', 'data-enlarge-label', 'tabindex', 'role', 'title', 'aria-label'].forEach(a => el.removeAttribute(a));
  };

  function build() {
    overlay = document.createElement('div');
    overlay.className = 'cs-lightbox';
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Enlarged photo');
    overlay.innerHTML = '<button type="button" class="btn-close btn-close-white cs-lightbox-close" aria-label="Close enlarged photo"></button>' +
      '<figure class="cs-lightbox-figure"><img alt="" /><figcaption></figcaption></figure>';
    document.body.appendChild(overlay);
    img = overlay.querySelector('img');
    caption = overlay.querySelector('figcaption');
    closeBtn = overlay.querySelector('button');
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  }

  function open(src, label, trigger) {
    if (!src) return;
    if (!overlay) build();
    opener = trigger || null;
    img.src = src;
    img.alt = label ? 'Enlarged photo: ' + label : 'Enlarged photo';
    caption.textContent = label || '';
    overlay.hidden = false;
    closeBtn.focus();
  }
  function close() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    img.removeAttribute('src');
    if (opener && document.contains(opener)) opener.focus();
    opener = null;
  }

  function trigger(e, target) {
    const src = target.currentSrc || target.getAttribute('src') || '';
    if (!src || /default-avatar\.svg(\?.*)?$/i.test(src)) return;   // nothing uploaded to show
    e.preventDefault();
    e.stopPropagation();          // e.g. the header account block must not also open "Edit profile"
    open(target.currentSrc || target.getAttribute('src'), target.getAttribute('data-enlarge-label') || target.alt, target);
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-enlarge]');
    if (t) trigger(e, t);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (overlay && !overlay.hidden) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }
      return;
    }
    const t = e.target.closest && e.target.closest('[data-enlarge]');
    if (t && (e.key === 'Enter' || e.key === ' ')) trigger(e, t);
  }, true);
})();
