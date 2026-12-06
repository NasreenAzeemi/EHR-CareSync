// appointments.js – Appointment data management for CareSync (PostgreSQL Backend)
(function () {
  'use strict';

  const STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;          
  const OVERLAP_WINDOW_MIN = 15;

  let appointmentsCache = [];

  window.initAppointments = async function() {
    try {
      appointmentsCache = await window.apiFetchAppointments();
    } catch (e) {
      console.error("Failed to fetch appointments", e);
      appointmentsCache = [];
    }
  };

  function toMinutes(t) {
    const m = /^(\d{2}):(\d{2})$/.exec(t || '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : NaN;
  }

  function nearAppointments(date, time, excludeId) {
    const t = toMinutes(window.formatApptTime(time));
    if (isNaN(t)) return [];
    return appointmentsCache.filter((a) => {
      if (a.status === 'Cancelled' || a.id === excludeId || a.date !== date) return false;
      const other = toMinutes(window.formatApptTime(a.time));
      return !isNaN(other) && Math.abs(other - t) < OVERLAP_WINDOW_MIN;
    }).map((a) => {
      const p = window.getAllPatients().find(x => x.id === a.patientId);
      return { id: a.id, time: window.formatApptTime(a.time), patient: p ? p.firstName + ' ' + p.lastName : (a.patientName || 'another patient') };
    });
  }

  function overlapMessage(near) {
    return 'This overlaps with ' + near.map((n) => n.patient + ' at ' + n.time).join(', ') +
      ' (visits start less than ' + OVERLAP_WINDOW_MIN + ' minutes apart).';
  }

  window.APPT_OVERLAP_WINDOW_MIN = OVERLAP_WINDOW_MIN;
  window.isValidApptTime = function (t) { return TIME_RE.test(t || ''); };

  function normText(v) {
    return String(v == null ? '' : v).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\u00df/g, 'ss').toLowerCase().replace(/[,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  
  function dobForms(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return [];
    const mon = MONTHS[parseInt(m[2], 10) - 1] || '';
    return [iso, m[3] + ' ' + mon + ' ' + m[1], m[3] + '/' + m[2] + '/' + m[1], m[3] + '.' + m[2] + '.' + m[1], m[3] + '-' + m[2] + '-' + m[1]].map(normText);
  }

  window.searchPatientsForAppointment = function (query, limit) {
    const tokens = normText(query).split(' ').filter(Boolean);
    if (!tokens.length) return { matches: [], total: 0, tokens: [] };
    const found = [];
    const dateLike = tokens.some((t) => /\d/.test(t));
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
        if (/\d/.test(t) && t.length >= 2 && (dobs.some((d) => d.includes(t)) || (phone && phone.includes(t)) || (digits.length >= 3 && phoneDigits.includes(digits)))) { score += 1; return true; }
        if (dateLike && !/\d/.test(t) && t.length >= 3 && dobs.some((d) => d.includes(t))) { score += 1; return true; }
        return false;
      });
      if (ok) found.push({ patient: p, score: score, key: last + ' ' + first });
    });
    found.sort((a, b) => (b.score - a.score) || a.key.localeCompare(b.key));
    const max = limit || 50;
    return { matches: found.slice(0, max).map((f) => f.patient), total: found.length, tokens: tokens };
  };

  window.findAppointmentConflicts = function (date, time, excludeId) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !TIME_RE.test(time || '')) return { exact: [], near: [] };
    const exact = appointmentsCache.filter((a) => a.status !== 'Cancelled' && a.id !== excludeId && a.date === date && window.formatApptTime(a.time) === time);
    const near = nearAppointments(date, time, excludeId).filter((n) => !exact.some((e) => e.id === n.id));
    return { exact: exact, near: near };
  };
  
  window.APPOINTMENT_STATUSES = STATUSES;

  window.formatApptDate = function (iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    return m[3] + ' ' + MONTHS[parseInt(m[2], 10) - 1] + ' ' + m[1];
  };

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

  window.getAppointments = function () {
    return appointmentsCache.slice().sort((a, b) => (a.date + ' ' + a.time).localeCompare(b.date + ' ' + b.time));
  };

  window.createAppointment = async function (data) {
    const patient = window.getAllPatients().find(x => x.id === data.patientId);
    if (!patient) return { ok: false, error: 'Select a patient from your directory.' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date || '')) return { ok: false, error: 'Enter a valid date.' };
    if (!TIME_RE.test(data.time || '')) return { ok: false, error: 'Enter a valid time between 00:00 and 23:59.' };
    const reason = String(data.reason || '').trim();
    if (!reason) return { ok: false, error: 'Enter a reason for the visit.' };
    const status = STATUSES.includes(data.status) ? data.status : 'Pending';

    const clash = appointmentsCache.find((a) => a.status !== 'Cancelled' && a.date === data.date && window.formatApptTime(a.time) === data.time);
    if (clash) return { ok: false, error: 'You already have an appointment on ' + window.formatApptDate(data.date) + ' at ' + window.formatApptTime(data.time) + '.' };
    if (!data.allowOverlap) {
      const near = nearAppointments(data.date, data.time, null);
      if (near.length) return { ok: false, conflict: true, conflicts: near, error: overlapMessage(near) };
    }

    try {
      const newAppt = await window.apiCreateAppointment({
        patientId: data.patientId,
        date: data.date,
        time: data.time,
        reason: reason,
        status: status
      });
      await window.initAppointments();
      return { ok: true, appointment: newAppt };
    } catch (err) {
      return { ok: false, error: err.message || 'Failed to create appointment.' };
    }
  };

  window.setAppointmentStatus = async function (id, status) {
    if (!STATUSES.includes(status)) return false;
    const current = appointmentsCache.find((a) => a.id === id);
    if (!current) return false;
    
    if (current.status === 'Cancelled' && status !== 'Cancelled' &&
        window.findAppointmentConflicts(current.date, window.formatApptTime(current.time), id).exact.length) return false;
    try {
      await window.apiUpdateAppointmentById(id, { status: status });
      await window.initAppointments();
      return true;
    } catch(e) {
      return false;
    }
  };

  window.updateAppointment = async function (id, data) {
    data = data || {};
    const cur = appointmentsCache.find((a) => a.id === id);
    if (!cur) return { ok: false, error: 'This appointment no longer exists.' };

    const reason = String(data.reason == null ? cur.reason : data.reason).trim();
    if (!reason) return { ok: false, error: 'Enter a reason for the visit.' };
    
    const patch = { reason: reason };

    if (data.note !== undefined) {
      const note = String(data.note || '').trim().slice(0, 300);
      patch.note = note;
      if (note && !cur.flagged) patch.flagged = true;      
    }

    {
      const patientId = data.patientId === undefined ? cur.patientId : data.patientId;
      const patient = window.getAllPatients().find(x => x.id === patientId);
      if (!patient) return { ok: false, error: 'Select a patient from your directory.' };
      const date = data.date === undefined ? cur.date : data.date;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { ok: false, error: 'Enter a valid date.' };
      const time = data.time === undefined ? window.formatApptTime(cur.time) : data.time;
      if (!TIME_RE.test(time || '')) return { ok: false, error: 'Enter a valid time between 00:00 and 23:59.' };
      const status = data.status === undefined ? cur.status : data.status;
      if (!STATUSES.includes(status)) return { ok: false, error: 'Choose a valid status.' };
      
      const todayIso = () => {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      };
      
      if ((status === 'Pending' || status === 'Confirmed') && date !== cur.date && date < todayIso()) {
        return { ok: false, error: 'Choose today or a future date.' };
      }
      const moved = date !== cur.date || time !== window.formatApptTime(cur.time) || cur.status === 'Cancelled';
      if (status !== 'Cancelled' && moved) {
        const clash = appointmentsCache.find((a) => a.id !== id && a.status !== 'Cancelled' && a.date === date && window.formatApptTime(a.time) === time);
        if (clash) return { ok: false, error: 'You already have an appointment on ' + window.formatApptDate(date) + ' at ' + time + '.' };
        if (!data.allowOverlap) {
          const near = nearAppointments(date, time, id);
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
      await window.apiUpdateAppointmentById(id, patch);
      await window.initAppointments();
      return { ok: true, appointment: appointmentsCache.find((a) => a.id === id) };
    } catch (e) {
      return { ok: false, error: e.message || 'This appointment could not be saved.' };
    }
  };

  window.flagAppointment = async function (id, flagged, note) {
    try {
      await window.apiUpdateAppointmentById(id, { flagged: !!flagged, note: flagged ? String(note || '').trim() : '' });
      await window.initAppointments();
      return true;
    } catch(e) {
      return false;
    }
  };
})();
