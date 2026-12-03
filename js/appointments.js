// appointments.js – Appointment data management for CareSync
// -----------------------------------------------------------------
// Same conventions as patients.js: doctor-scoped, localStorage-backed
// (key "careSyncAppointments"), and shaped so it can be swapped for REST calls
// later (GET/POST /appointments, PATCH /appointments/:id).
// Must be loaded AFTER js/patients.js (needs the auth guard + patient API).
// Wrapped in an IIFE so it never collides with patients.js top-level names.
(function () {
  'use strict';

  const KEY = 'careSyncAppointments';
  const SEEDED_KEY = 'careSyncAppointmentsSeededV3'; // doctor IDs that already got the demo schedule
  const DEFAULT_DOCTOR_ID = 'DOC-001';
  const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;          // strict 24-hour "HH:MM", any minute 00-59
  // Appointments have no stored duration, so "overlapping" means two visits that start less than
  // this many minutes apart. Visits at exactly the same minute stay blocked (existing behaviour).
  const OVERLAP_WINDOW_MIN = 15;

  function loadAll() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveAll(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  function isoDate(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function daysFromToday(n) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return isoDate(d);
  }

  function nextId(all) {
    let max = 0;
    all.forEach((a) => {
      const n = parseInt(String(a.id).replace(/\D/g, ''), 10);
      if (!isNaN(n) && n > max) max = n;
    });
    return 'A' + String(max + 1).padStart(3, '0');
  }

  // Demo schedule: past visits (history) and upcoming ones, matched to the sample patients by
  // name so it works for every doctor's own copy of them. Dates are relative to "today" so the
  // schedule never looks stale. Runs once per doctor; a patient who already has appointments
  // is left alone, and a slot that is already taken is skipped.
  const DEMO_PLAN = [
    { name: 'John Doe',         offset: -60, time: '09:00', reason: 'Annual check-up and blood pressure review', status: 'Completed' },
    { name: 'John Doe',         offset: -1,  time: '09:00', reason: 'Hypertension follow-up \u2013 blood pressure review', status: 'Completed' },
    { name: 'John Doe',         offset: 30,  time: '09:00', reason: 'Quarterly blood pressure check', status: 'Pending' },
    { name: 'Emily Smith',      offset: -21, time: '10:30', reason: 'Asthma flare-up follow-up', status: 'Completed' },
    { name: 'Emily Smith',      offset: 0,   time: '11:30', reason: 'Asthma control check and inhaler technique', status: 'Confirmed' },
    { name: 'Robert Chen',      offset: -90, time: '14:00', reason: 'Diabetes review \u2013 HbA1c 7.2%, diet advice', status: 'Completed' },
    { name: 'Robert Chen',      offset: 2,   time: '14:00', reason: 'HbA1c review and medication adjustment', status: 'Pending' },
    { name: 'Sarah Jenkins',    offset: 4,   time: '10:15', reason: 'Annual health maintenance visit', status: 'Cancelled' },
    { name: 'Sarah Jenkins',    offset: 11,  time: '10:15', reason: 'Annual health check (rescheduled)', status: 'Confirmed' },
    { name: 'Margaret Okonkwo', offset: -14, time: '08:45', reason: 'Fall risk assessment and knee pain', status: 'Completed' },
    { name: 'Margaret Okonkwo', offset: 1,   time: '08:45', reason: 'Atrial fibrillation review and anticoagulation check', status: 'Confirmed' },
    { name: 'Lukas Hoffmann',   offset: -42, time: '17:00', reason: 'Acute ankle injury assessment', status: 'Completed' },
    { name: 'Lukas Hoffmann',   offset: -3,  time: '16:30', reason: 'Ankle sprain follow-up after physiotherapy', status: 'Completed' },
    { name: 'Priya Raman',      offset: -28, time: '09:30', reason: 'Antenatal thyroid check (TSH)', status: 'Completed' },
    { name: 'Priya Raman',      offset: 3,   time: '09:30', reason: 'Thyroid function check in pregnancy', status: 'Pending' },
    { name: 'Daniel Moreno',    offset: -10, time: '15:00', reason: 'COPD flare-up \u2013 antibiotics and steroids started', status: 'Completed' },
    { name: 'Daniel Moreno',    offset: 0,   time: '15:00', reason: 'COPD review and inhaler technique', status: 'Confirmed' },
    { name: 'Daniel Moreno',    offset: 14,  time: '15:00', reason: 'Spirometry and pulmonary rehab referral', status: 'Pending' },
    { name: 'Aiko Tanaka',      offset: 6,   time: '13:45', reason: 'Allergy action plan review with parent', status: 'Pending' },
    { name: 'Samuel Adeyemi',   offset: -35, time: '11:00', reason: 'Anxiety assessment, sertraline started', status: 'Completed' },
    { name: 'Samuel Adeyemi',   offset: 5,   time: '11:00', reason: 'Anxiety and medication follow-up', status: 'Confirmed' }
  ];

  // [past visit, upcoming visit] pairs for patients that are not in DEMO_PLAN
  const GENERIC_VISITS = [
    ['General consultation and routine bloods', 'Blood test results review'],
    ['Blood pressure check', 'Blood pressure follow-up'],
    ['Seasonal allergy symptoms', 'Allergy medication review'],
    ['Back pain assessment', 'Physiotherapy progress review'],
    ['Annual health check', 'Vaccination (influenza)'],
    ['Persistent cough assessment', 'Chest follow-up after antibiotics'],
    ['Headache and sleep review', 'Medication follow-up']
  ];
  const GENERIC_TIMES = ['08:30', '09:15', '10:00', '11:15', '13:30', '14:15', '15:30', '16:15'];

  function seedFor(doctor) {
    let seeded = [];
    try { seeded = JSON.parse(localStorage.getItem(SEEDED_KEY) || '[]'); } catch (e) { seeded = []; }
    if (!Array.isArray(seeded)) seeded = [];
    if (seeded.includes(doctor.id)) return;

    const patients = window.getAllPatients();
    const all = loadAll();
    const mine = all.filter((a) => a.doctorId === doctor.id);
    const busy = new Set(mine.map((a) => a.patientId));   // patients who already have a schedule
    const planned = new Set(DEMO_PLAN.map((s) => s.name));
    // Patients outside the sample list (older or self-entered records) get a short, typical
    // schedule too: one past visit and one upcoming, spread over different days and times.
    const plan = DEMO_PLAN.slice();
    patients
      .filter((p) => !planned.has(p.firstName + ' ' + p.lastName) && !busy.has(p.id))
      .forEach((p, i) => {
        const name = p.firstName + ' ' + p.lastName;
        const time = GENERIC_TIMES[i % GENERIC_TIMES.length];
        const pair = GENERIC_VISITS[i % GENERIC_VISITS.length];
        plan.push({ name: name, offset: -(7 + i * 5), time: time, reason: pair[0], status: 'Completed' });
        plan.push({ name: name, offset: 1 + i * 2, time: time, reason: pair[1], status: i % 3 === 1 ? 'Pending' : 'Confirmed' });
      });
    plan.forEach((s) => {
      const p = patients.find((x) => (x.firstName + ' ' + x.lastName) === s.name);
      if (!p || busy.has(p.id)) return;
      const date = daysFromToday(s.offset);
      if (all.some((a) => a.doctorId === doctor.id && a.date === date && a.time === s.time && a.status !== 'Cancelled' && s.status !== 'Cancelled')) return;
      all.push({
        id: nextId(all),
        doctorId: doctor.id,
        patientId: p.id,
        patientName: p.firstName + ' ' + p.lastName,
        date: date,
        time: s.time,
        reason: s.reason,
        status: s.status,
        flagged: false,
        note: '',
        createdAt: new Date().toISOString()
      });
    });
    saveAll(all);
    seeded.push(doctor.id);
    localStorage.setItem(SEEDED_KEY, JSON.stringify(seeded));
  }
  function toMinutes(t) {
    const m = /^(\d{2}):(\d{2})$/.exec(t || '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
  }

  // Other open visits of this doctor on the same day that start within OVERLAP_WINDOW_MIN of `time`
  function nearAppointments(all, doctorId, date, time, excludeId) {
    const t = toMinutes(window.formatApptTime(time));
    if (isNaN(t)) return [];
    return all.filter((a) => {
      if (a.doctorId !== doctorId || a.status === 'Cancelled' || a.id === excludeId || a.date !== date) return false;
      const other = toMinutes(window.formatApptTime(a.time));
      return !isNaN(other) && Math.abs(other - t) < OVERLAP_WINDOW_MIN;
    }).map((a) => {
      const p = window.getPatientById(a.patientId);
      return { id: a.id, time: window.formatApptTime(a.time), patient: p ? p.firstName + ' ' + p.lastName : (a.patientName || 'another patient') };
    });
  }

  function overlapMessage(near) {
    return 'This overlaps with ' + near.map((n) => n.patient + ' at ' + n.time).join(', ') +
      ' (visits start less than ' + OVERLAP_WINDOW_MIN + ' minutes apart).';
  }

  // ---- Public API ------------------------------------------------------
  window.APPT_OVERLAP_WINDOW_MIN = OVERLAP_WINDOW_MIN;

  // True for "HH:MM" in 24-hour time with minutes 00-59
  window.isValidApptTime = function (t) { return TIME_RE.test(t || ''); };

  // Live patient search for the appointment form. Matches only identifying fields (first / last /
  // full name, patient ID, date of birth, phone) - never clinical data. Returns the best matches first.
  function normText(v) {
    return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\u00df/g, 'ss').toLowerCase().replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function dobForms(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return [];
    const mon = MONTHS[parseInt(m[2], 10) - 1] || '';
    return [iso, m[3] + ' ' + mon + ' ' + m[1], m[3] + '/' + m[2] + '/' + m[1], m[3] + '.' + m[2] + '.' + m[1], m[3] + '-' + m[2] + '-' + m[1]]
      .map(normText);
  }
  window.searchPatientsForAppointment = function (query, limit) {
    const tokens = normText(query).split(' ').filter(Boolean);
    if (!tokens.length) return { matches: [], total: 0, tokens: [] };
    const found = [];
    const dateLike = tokens.some((t) => /\d/.test(t));   // "12 mar 1984": month words may match the date of birth
    window.getAllPatients().forEach((p) => {
      const first = normText(p.firstName), last = normText(p.lastName), id = normText(p.id);
      const idShort = id.replace(/^([a-z]+)0+(?=\d)/, '$1');
      const phone = normText(p.phone || p.phoneNumber);
      const phoneDigits = phone.replace(/\D/g, '');
      const dobs = dobForms(p.dob);
      let score = 0;
      const ok = tokens.every((t) => {
        if (first.startsWith(t) || last.startsWith(t) || id.startsWith(t) || idShort.startsWith(t)) { score += 3; return true; }
        if (first.includes(t) || last.includes(t) || id.includes(t)) { score += 2; return true; }
        const digits = t.replace(/\D/g, '');
        if (/\d/.test(t) && t.length >= 2 &&
            (dobs.some((d) => d.includes(t)) || (phone && phone.includes(t)) || (digits.length >= 3 && phoneDigits.includes(digits)))) { score += 1; return true; }
        if (dateLike && !/\d/.test(t) && t.length >= 3 && dobs.some((d) => d.includes(t))) { score += 1; return true; }
        return false;
      });
      if (ok) found.push({ patient: p, score: score, key: last + ' ' + first });
    });
    found.sort((a, b) => (b.score - a.score) || a.key.localeCompare(b.key));
    const max = limit || 50;
    return { matches: found.slice(0, max).map((f) => f.patient), total: found.length, tokens: tokens };
  };

  // Open visits that would clash with a proposed slot. `exact` = same minute (blocked),
  // `near` = starts within the overlap window (warned). `excludeId` skips the visit being edited.
  window.findAppointmentConflicts = function (date, time, excludeId) {
    const doctor = window.getCurrentDoctor();
    if (!doctor || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !TIME_RE.test(time || '')) return { exact: [], near: [] };
    const all = loadAll();
    const exact = all.filter((a) => a.doctorId === doctor.id && a.status !== 'Cancelled' && a.id !== excludeId &&
      a.date === date && window.formatApptTime(a.time) === time);
    const near = nearAppointments(all, doctor.id, date, time, excludeId).filter((n) => !exact.some((e) => e.id === n.id));
    return { exact: exact, near: near };
  };
  window.APPOINTMENT_STATUSES = STATUSES;

  // "2026-11-30" -> "30 Nov 2026"
  window.formatApptDate = function (iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    return m[3] + ' ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  };

  // One display format for every appointment time in the system: 24-hour "HH:MM".
  // Stored values are already "HH:MM"; this also tolerates older or hand-edited
  // values such as "9:05", "2:30 PM" or "02:30pm" so they never display differently.
  window.formatApptTime = function (value) {
    const raw = String(value == null ? '' : value).trim();
    const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*([ap])?\.?m?\.?$/i.exec(raw);
    if (!m) return raw;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (m[3]) {
      const pm = m[3].toLowerCase() === 'p';
      if (h < 1 || h > 12) return raw;
      h = (h % 12) + (pm ? 12 : 0);
    }
    if (h > 23 || min > 59) return raw;
    return String(h).padStart(2, '0') + ':' + String(min).padStart(2, '0');
  };

  // Appointments of the logged-in doctor, earliest first
  window.getAppointments = function () {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return [];
    seedFor(doctor);
    return loadAll()
      .filter((a) => a.doctorId === doctor.id)
      .sort((a, b) => (a.date + ' ' + a.time).localeCompare(b.date + ' ' + b.time));
  };

  // Returns { ok: true, appointment } or { ok: false, error }
  window.createAppointment = function (data) {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return { ok: false, error: 'You are signed out.' };
    const patient = window.getPatientById(data.patientId);
    if (!patient) return { ok: false, error: 'Select a patient from your directory.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date || '')) return { ok: false, error: 'Enter a valid date.' };
    if (!TIME_RE.test(data.time || '')) return { ok: false, error: 'Enter a valid time between 00:00 and 23:59.' };
    const reason = String(data.reason || '').trim();
    if (!reason) return { ok: false, error: 'Enter a reason for the visit.' };
    const status = STATUSES.includes(data.status) ? data.status : 'Pending';

    window.getAppointments();   // make sure demo data is in place before we append
    const all = loadAll();
    const clash = all.find((a) => a.doctorId === doctor.id && a.status !== 'Cancelled' &&
      a.date === data.date && a.time === data.time);
    if (clash) return { ok: false, error: 'You already have an appointment on ' + window.formatApptDate(data.date) + ' at ' + window.formatApptTime(data.time) + '.' };
    if (!data.allowOverlap) {
      const near = nearAppointments(all, doctor.id, data.date, data.time, null);
      if (near.length) return { ok: false, conflict: true, conflicts: near, error: overlapMessage(near) };
    }

    const appointment = {
      id: nextId(all),
      doctorId: doctor.id,
      patientId: patient.id,
      patientName: patient.firstName + ' ' + patient.lastName,
      date: data.date,
      time: data.time,
      reason: reason,
      status: status,
      flagged: false,
      note: '',
      createdAt: new Date().toISOString()
    };
    all.push(appointment);
    saveAll(all);
    return { ok: true, appointment: appointment };
  };

  function patchAppointment(id, patch) {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return false;
    const all = loadAll();
    const i = all.findIndex((a) => a.id === id && a.doctorId === doctor.id);
    if (i === -1) return false;
    all[i] = Object.assign({}, all[i], patch, { id: id, doctorId: all[i].doctorId, updatedAt: new Date().toISOString() });
    saveAll(all);
    return true;
  }

  // Completed and Cancelled are final: only open (Pending / Confirmed) visits can change
  window.setAppointmentStatus = function (id, status) {
    if (!STATUSES.includes(status)) return false;
    const current = window.getAppointments().find((a) => a.id === id);
    if (!current || current.status === 'Completed' || current.status === 'Cancelled') return false;
    return patchAppointment(id, { status: status });
  };

  // Edit an existing appointment in place (never creates a duplicate).
  // Returns { ok: true, appointment } | { ok: false, error } | { ok: false, conflict: true, conflicts, error }.
  // Completed / Cancelled visits are final: only the reason and note can change. Cancelling goes
  // through the separate, confirmed Cancel action - not through Edit.
  window.updateAppointment = function (id, data) {
    const doctor = window.getCurrentDoctor();
    if (!doctor) return { ok: false, error: 'You are signed out.' };
    data = data || {};
    const all = loadAll();
    const cur = all.find((a) => a.id === id && a.doctorId === doctor.id);
    if (!cur) return { ok: false, error: 'This appointment no longer exists.' };

    const closed = cur.status === 'Completed' || cur.status === 'Cancelled';
    const reason = String(data.reason == null ? cur.reason : data.reason).trim();
    if (!reason) return { ok: false, error: 'Enter a reason for the visit.' };
    const patch = { reason: reason };

    if (data.note !== undefined) {
      const note = String(data.note || '').trim().slice(0, 300);
      patch.note = note;
      if (note && !cur.flagged) patch.flagged = true;      // notes are shown through the flag
    }

    if (closed) {
      const changed = (k) => data[k] !== undefined && String(data[k]) !== String(cur[k]);
      if (changed('patientId') || changed('date') || changed('time') || changed('status')) {
        return { ok: false, error: cur.status + ' visits are final: only the reason and note can be changed.' };
      }
    } else {
      const patientId = data.patientId === undefined ? cur.patientId : data.patientId;
      const patient = window.getPatientById(patientId);
      if (!patient) return { ok: false, error: 'Select a patient from your directory.' };
      const date = data.date === undefined ? cur.date : data.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { ok: false, error: 'Enter a valid date.' };
      if (date !== cur.date && date < isoDate(new Date())) return { ok: false, error: 'Choose today or a future date.' };
      const time = data.time === undefined ? window.formatApptTime(cur.time) : data.time;
      if (!TIME_RE.test(time || '')) return { ok: false, error: 'Enter a valid time between 00:00 and 23:59.' };
      const status = data.status === undefined ? cur.status : data.status;
      if (status === 'Cancelled') return { ok: false, error: 'Use the Cancel action to cancel an appointment.' };
      if (!STATUSES.includes(status)) return { ok: false, error: 'Choose a valid status.' };

      // Clash checks only when the slot actually moved, so editing a reason never trips over an old overlap
      if (date !== cur.date || time !== window.formatApptTime(cur.time)) {
        const clash = all.find((a) => a.doctorId === doctor.id && a.id !== id && a.status !== 'Cancelled' &&
          a.date === date && window.formatApptTime(a.time) === time);
        if (clash) return { ok: false, error: 'You already have an appointment on ' + window.formatApptDate(date) + ' at ' + time + '.' };
        if (!data.allowOverlap) {
          const near = nearAppointments(all, doctor.id, date, time, id);
          if (near.length) return { ok: false, conflict: true, conflicts: near, error: overlapMessage(near) };
        }
      }
      patch.patientId = patient.id;
      patch.patientName = patient.firstName + ' ' + patient.lastName;
      patch.date = date;
      patch.time = time;
      patch.status = status;
    }

    try {
      if (!patchAppointment(id, patch)) return { ok: false, error: 'This appointment could not be saved.' };
    } catch (e) {
      return { ok: false, error: 'The browser storage is full, so nothing was saved.' };
    }
    return { ok: true, appointment: loadAll().find((a) => a.id === id) };
  };

  window.flagAppointment = function (id, flagged, note) {
    return patchAppointment(id, { flagged: !!flagged, note: flagged ? String(note || '').trim() : '' });
  };
})();
