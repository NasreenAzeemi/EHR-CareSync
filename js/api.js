// api.js — Fetch-based API layer
(function () {
  'use strict';

    // same hostname as the page (localhost or 127.0.0.1) so the login cookie is always sent
  const API_BASE = window.CARESYNC_API_BASE || ('http://' + (window.location.hostname || 'localhost') + ':5000/api');

  async function request(path, options = {}) {
    const url = API_BASE + path;
    const init = {
      credentials: 'include',
      method: options.method || 'GET',
      headers: { ...(options.headers || {}) },
    };
    
    if (options.keepalive) init.keepalive = true;   // lets the sign-out request finish while the page changes
    if (options.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    }

    let res;
    try {
      res = await fetch(url, init);
    } catch (networkErr) {
      const err = new Error('Cannot reach the server. Is Flask running on ' + API_BASE + '?');
      err.status = 0;
      throw err;
    }

    let body = null;
    const text = await res.text();
    if (text) {
      try { body = JSON.parse(text); } catch (_) { body = text; }
    }

    if (!res.ok) {
      const msg = (body && typeof body === 'object' && body.error) || 'Request failed (' + res.status + ')';
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  // Patient CRUD
  window.apiFetchPatients = () => request('/patients');
  window.apiFetchPatientById = (code) => request('/patients/' + encodeURIComponent(code));
  window.apiSavePatient = (data) => request('/patients', { method: 'POST', body: data });
  window.apiUpdatePatientRecord = (code, data) => request('/patients/' + encodeURIComponent(code), { method: 'PUT', body: data });
  window.apiRemovePatient = (code) => request('/patients/' + encodeURIComponent(code), { method: 'DELETE' });

  // Auth + SUS 
  window.apiLogin          = (creds)       => request('/login',           { method: 'POST', body: creds });
  window.apiLogout         = ()            => request('/logout',          { method: 'POST', keepalive: true });
  window.apiMe             = ()            => request('/me');
  window.apiRegister       = (data)        => request('/register',        { method: 'POST', body: data });
  window.apiForgotPassword = (email)       => request('/forgot-password', { method: 'POST', body: { email } });
  window.apiResetPassword  = (token, data) => request('/reset-password/' + encodeURIComponent(token), { method: 'POST', body: data });
  window.apiUpdateMe           = (data)  => request('/me', { method: 'PUT', body: data });
  window.apiResendVerification = (email) => request('/resend-verification', { method: 'POST', body: { email } });

  // Appointments (backend)
  window.apiFetchAppointments  = ()          => request('/appointments');
  window.apiCreateAppointment  = (data)      => request('/appointments', { method: 'POST', body: data });
  window.apiUpdateAppointmentById = (id, d)  => request('/appointments/' + encodeURIComponent(id), { method: 'PUT', body: d });
  window.apiDeleteAppointment  = (id)        => request('/appointments/' + encodeURIComponent(id), { method: 'DELETE' });

  window.apiSusSubmit      = (data)        => request('/sus',             { method: 'POST', body: data });
  window.apiSusResults     = ()            => request('/sus/results');

  console.log('[api.js] Fetch layer ready.');
})();