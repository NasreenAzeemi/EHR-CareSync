// patients.js — Patient CRUD UI engine (fetch + Flask backend)
// -----------------------------------------------------------------
// Scoped to the authenticated doctor's session.
// Reads/writes patient data through js/api.js (fetch to /api/patients/*).


const SESSION_KEY = "careSyncSession";
const LOGIN_PAGE = "auth.html#login";

// ---------------------------------------------------------------
// Authentication Guard 
// ---------------------------------------------------------------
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
  // end the login on the server too (otherwise the cookie stays valid after Sign Out)
  try { if (typeof window.apiLogout === 'function') window.apiLogout().catch(function () {}); } catch (e) { /* ignore */ }
  localStorage.removeItem(SESSION_KEY);
  try {
    sessionStorage.removeItem('careSyncNavTrail');
    sessionStorage.removeItem('careSyncRestoreView');
  } catch (e) { /* ignore */ }
};

(function authGuard() {
  if (!window.getCurrentDoctor()) {
    document.documentElement.style.display = "none";
    window.location.replace(LOGIN_PAGE);
  }
})();

// ---------------------------------------------------------------
// Patient data layer — fetch via api.js, in-memory cache for the directory
// ---------------------------------------------------------------

let _patientCache = null;    // array of normalized patients from the last fetch

// Brings one backend record into the exact shape every page expects.
function _normalizePatient(p) {
  if (!p || typeof p !== "object") return p;
  const str = (v) => (v == null ? "" : typeof v === "object" ? "" : String(v));

  p.firstName = str(p.firstName);
  p.lastName = str(p.lastName);
  p.id = str(p.id);
  p.gender = str(p.gender) || "Other";
  p.dob = str(p.dob);
  p.bloodGroup = str(p.bloodGroup);

  if (!Array.isArray(p.allergies)) p.allergies = [];
  p.allergies = p.allergies.map(a => str(a)).filter(Boolean);

  if (p.otherAllergies != null) p.otherAllergies = str(p.otherAllergies);
  p.medicalHistory = str(p.medicalHistory);
  p.labResults = str(p.labResults);
  p.vitals = str(p.vitals);

  if (!Array.isArray(p.medications)) p.medications = [];
  if (!Array.isArray(p.immunizations)) p.immunizations = [];
  if (!Array.isArray(p.radiologyImages)) p.radiologyImages = [];

  if (!p.billing || typeof p.billing !== "object") p.billing = { status: "Pending", amount: 0 };
  const status = str(p.billing.status).toLowerCase();
  p.billing.status = status === "paid" ? "Paid" : status === "overdue" ? "Overdue" : "Pending";
  p.billing.amount = Number(p.billing.amount) || 0;

  if (!p.avatar) p.avatar = "images/default-avatar.svg";

  p.heightCm = Number(p.heightCm) || 0;
  p.weightKg = Number(p.weightKg) || 0;

  return p;
}

/**
 * Prime the in-memory cache from the backend.
 * Must be awaited once per page before getAllPatients() / searchPatients()
 * return useful data. Called from patients.html only.
 */
window.initPatients = async function() {
  const list = await window.apiFetchPatients();
  _patientCache = Array.isArray(list) ? list.map(_normalizePatient) : [];
  return _patientCache;
};

/** Sync — returns the cached list (empty array if initPatients was not called yet). */
window.getAllPatients = function() {
  return _patientCache || [];
};

/** Sync — filter the cache. Keeps the search box instant (no network on every keystroke). */
window.searchPatients = function(query) {
  const list = window.getAllPatients();
  if (!_normSearch(query)) return list;
  return list.filter(p => window.patientMatchesQuery(p, query));
};

/** Async — fetch one patient by code (e.g. "P001"). Throws err.status===404 if missing. */
window.getPatientById = async function(id) {
  if (!id) throw Object.assign(new Error("Missing patient ID."), { status: 400 });
  const patient = await window.apiFetchPatientById(id);
  return _normalizePatient(patient);
};

/** Async — create. Returns the created patient (with server-assigned id). */
window.createPatient = async function(patientData) {
  const created = await window.apiSavePatient(patientData);
  return _normalizePatient(created);
};

/** Async — update. Returns the updated patient. Throws 404 if not found / wrong doctor. */
window.updatePatient = async function(id, updatedData) {
  const updated = await window.apiUpdatePatientRecord(id, updatedData);
  return _normalizePatient(updated);
};

/** Async — delete. Resolves on success, throws 404 if already gone. */
window.deletePatient = async function(id) {
  const res = await window.apiRemovePatient(id);
  // If successful, instantly remove them from the local cache so the UI updates
  if (_patientCache) {
    _patientCache = _patientCache.filter(p => p.id !== id);
  }
  return res;
};

// ---------------------------------------------------------------
// Patient search helpers (unchanged, operate on cache)
// ---------------------------------------------------------------
function _normSearch(v) {
  return String(v == null ? '' : v)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[,;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function _searchIndex(p) {
  const first = _normSearch(p.firstName);
  const last = _normSearch(p.lastName);
  const id = _normSearch(p.id);
  const core = [
    first, last,
    first + ' ' + last,
    last + ' ' + first,
    id,
    id.replace(/^([a-z]+)0+(?=\d)/, '$1'),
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

// ---------------------------------------------------------------
// Utilities (unchanged)
// ---------------------------------------------------------------
window.formatDate = function(iso) {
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
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return age >= 0 ? age : 0;
};

window.calculateBMI = function(weightKg, heightCm) {
  const w = parseFloat(weightKg);
  const h = parseFloat(heightCm) / 100;
  if (!w || !h || h <= 0) return "";
  return (w / (h * h)).toFixed(1);
};

// ---------------------------------------------------------------
// Shared page behaviour: doctor details in the header + Sign Out (unchanged)
// ---------------------------------------------------------------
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

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      const target = document.querySelector('[data-shortcut-search]');
      if (target) { e.preventDefault(); target.focus(); target.select(); }
    }
  });
});

// ===============================================================
// Go Back navigation (unchanged)
// ===============================================================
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
    setTimeout(() => { try { sessionStorage.removeItem(RESTORE_KEY); } catch (e) { /* ignore */ } }, 0);
  });
})();

// ===============================================================
// Clinician profile: data layer (own profile, saved in the database through /api/me)
// ===============================================================
(function () {
  'use strict';
  const USERS = 'careSyncUsers';
  const EDITABLE = ['fullName', 'email', 'phone', 'title', 'specialty', 'department', 'bio', 'avatar'];
  const LIMITS = { fullName: 100, email: 120, phone: 25, title: 60, specialty: 80, department: 80, bio: 500 };
  const AVATAR_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const AVATAR_MAX_CHARS = 400000;

  function readUsers() {
    try {
      const u = JSON.parse(localStorage.getItem(USERS) || '[]');
      return Array.isArray(u) ? u : [];
    } catch (e) { return []; }
  }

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

  // The profile now lives in the database: the session copy below is filled at login,
  // refreshed from /api/me on every page load and updated after every save.
  function sessionUserFrom(u) {
    return {
      id: u.id, username: u.username, fullName: u.full_name, email: u.email, role: 'Doctor',
      specialty: u.specialty || '', phone: u.phone || '', title: u.title || '',
      department: u.department || '', bio: u.bio || '', avatar: u.avatar || ''
    };
  }

  window.saveSessionUser = function (u) {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { raw = null; }
    raw = raw || { token: 'flask-session' };
    raw.user = sessionUserFrom(u);
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(raw)); } catch (e) { /* storage full: ignore */ }
  };

  window.getDoctorProfile = function () {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return null;
    return {
      id: doctor.id,
      username: doctor.username || '',
      role: doctor.role || 'Doctor',
      fullName: doctor.fullName || '',
      email: doctor.email || '',
      phone: doctor.phone || '',
      title: doctor.title || '',
      specialty: doctor.specialty || '',
      department: doctor.department || '',
      bio: doctor.bio || '',
      avatar: window.isValidDoctorAvatar(doctor.avatar) ? doctor.avatar : '',
      updatedAt: ''
    };
  };

  // Saves through PUT /api/me. Returns a Promise of { ok, profile } or { ok:false, error, errors }.
  window.updateOwnDoctorProfile = async function (changes) {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return { ok: false, error: 'You are signed out. Please sign in again.' };
    changes = changes && typeof changes === 'object' ? changes : {};

    const errors = {};
    const patch = {};
    EDITABLE.forEach(key => {
      if (!Object.prototype.hasOwnProperty.call(changes, key)) return;
      if (key === 'avatar') {
        if (changes.avatar === null || changes.avatar === '') patch.avatar = '';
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

    const payload = {};
    Object.keys(patch).forEach(key => { payload[key === 'fullName' ? 'full_name' : key] = patch[key]; });
    try {
      const data = await window.apiUpdateMe(payload);
      window.saveSessionUser(data.user);
    } catch (err) {
      if (err.status === 401) {
        window.signOutDoctor();
        return { ok: false, error: 'Your session has expired. Please sign in again.' };
      }
      if (err.status === 409) return { ok: false, error: err.message, errors: { email: err.message } };
      return { ok: false, error: err.message || 'The profile could not be saved.' };
    }
    return { ok: true, profile: window.getDoctorProfile() };
  };

  // On every page load: ask the server who is logged in. No valid login -> back to the login page
  // (this removes the "remembered" account that the browser kept after the server forgot it).
  function verifySession() {
    if (typeof window.apiMe !== 'function') return;
    window.apiMe().then(function (data) {
      if (data && data.user) {
        window.saveSessionUser(data.user);
        if (typeof window.applyDoctorHeader === 'function') window.applyDoctorHeader();
      }
    }).catch(function (err) {
      if (err && err.status === 401) { window.signOutDoctor(); window.location.replace(LOGIN_PAGE); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', verifySession);
  else verifySession();
})();

// ===============================================================
// Clinician avatar in the header (unchanged)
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
      img.addEventListener('error', () => showIcon(box));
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
// Clinician "Edit profile" modal (unchanged — localStorage-based)
// ===============================================================
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  if (!window.getCurrentDoctor() || typeof bootstrap === 'undefined') return;

  const DEFAULT_AVATAR = 'images/default-avatar.svg';
  const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
  const $ = (id) => document.getElementById(id);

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

  let profile = null;
  let savedAvatar = '';
  let pendingAvatar = null;
  let removeSaved = false;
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
    removeSaved = !!savedAvatar;
    clearPhotoError();
    renderPhoto();
    changeBtn.focus();
  });
  $('docPhotoUndo').addEventListener('click', () => {
    removeSaved = false;
    renderPhoto();
    removeBtn.focus();
  });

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

  modalEl.addEventListener('hide.bs.modal', (e) => {
    if (forceClose || !isDirty()) return;
    e.preventDefault();
    discardBar.classList.remove('d-none');
    $('docKeepEditingBtn').focus();
  });
  $('docCancelBtn').addEventListener('click', () => bootstrap.Modal.getOrCreateInstance(modalEl).hide());
  $('docKeepEditingBtn').addEventListener('click', () => { discardBar.classList.add('d-none'); $('docFullName').focus(); });
  $('docDiscardBtn').addEventListener('click', () => {
    forceClose = true;
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving || busyPhoto) return;
    clearFieldErrors();
    saving = true;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Saving\u2026';

    const changes = readValues();
    if (pendingAvatar) changes.avatar = pendingAvatar;
    else if (removeSaved) changes.avatar = null;

    const result = await window.updateOwnDoctorProfile(changes);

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
    window.applyDoctorHeader();
    forceClose = true;
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
    toast('Profile updated.');
  });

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
// Photo enlargement / lightbox (unchanged)
// ===============================================================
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
    if (!src || /default-avatar\.svg(\?.*)?$/i.test(src)) return;
    e.preventDefault();
    e.stopPropagation();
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