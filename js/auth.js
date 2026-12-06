// auth.js – Doctor Authentication connected to Flask + PostgreSQL
const SESSION_KEY = 'careSyncSession';

document.addEventListener('DOMContentLoaded', () => {
  // Password visibility toggle helpers
  const setupToggle = (btnId, inputId) => {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const isPwd = input.type === 'password';
      input.type = isPwd ? 'text' : 'password';
      btn.innerHTML = isPwd ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    });
  };
  setupToggle('loginTogglePwd', 'loginPassword');
  setupToggle('regTogglePwd', 'regPassword');

  // Password strength meter
  const regPassword = document.getElementById('regPassword');
  const strengthBar = document.getElementById('pwdStrengthBar');
  if (regPassword && strengthBar) {
    regPassword.addEventListener('input', () => {
      const val = regPassword.value;
      let score = 0;
      if (val.length >= 8) score += 1;
      if (/[A-Z]/.test(val)) score += 1;
      if (/[a-z]/.test(val)) score += 1;
      if (/[0-9]/.test(val)) score += 1;
      if (/[^A-Za-z0-9]/.test(val)) score += 1;

      const pct = (score / 5) * 100;
      strengthBar.style.width = pct + '%';
      if (pct <= 40) strengthBar.className = 'progress-bar bg-danger';
      else if (pct <= 80) strengthBar.className = 'progress-bar bg-warning';
      else strengthBar.className = 'progress-bar bg-success';
    });
  }

  // Cross-tab switching helpers
  const showTab = (tabId) => {
    const tabEl = document.querySelector(tabId);
    if (tabEl) new bootstrap.Tab(tabEl).show();
  };

  document.getElementById('forgotLink')?.addEventListener('click', (e) => { e.preventDefault(); showTab('#forgot-tab'); });
  document.getElementById('registerLink')?.addEventListener('click', (e) => { e.preventDefault(); showTab('#register-tab'); });
  document.getElementById('backToLoginFromReg')?.addEventListener('click', (e) => { e.preventDefault(); showTab('#login-tab'); });
  document.getElementById('backToLoginFromForgot')?.addEventListener('click', (e) => { e.preventDefault(); showTab('#login-tab'); });
  document.getElementById('backToLoginFromConfirm')?.addEventListener('click', (e) => { e.preventDefault(); showTab('#login-tab'); });

  if (window.location.hash === '#register') showTab('#register-tab');
  else if (window.location.hash === '#forgot') showTab('#forgot-tab');
  else if (window.location.hash === '#login') showTab('#login-tab');

  const validateForm = (form) => {
    if (!form.checkValidity()) {
      form.classList.add('was-validated');
      return false;
    }
    form.classList.remove('was-validated');
    return true;
  };

  // ---------------------------------------------------------
  // LOGIN (Connected to PostgreSQL)
  // ---------------------------------------------------------
  const loginForm = document.getElementById('loginForm');
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateForm(loginForm)) return;

    const username = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const errorBox = document.getElementById('loginError');
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Signing In...';

    try {
      // Send to Flask!
      const data = await window.apiLogin({ username: username, password: password });
      if (errorBox) errorBox.classList.add('d-none');

      // Save the real DB user to localStorage so patients.js can read it
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        user: {
          id: data.user.id,
          username: data.user.username,
          fullName: data.user.full_name,
          email: data.user.email,
          role: 'Doctor',
          specialty: data.user.specialty || '',
          phone: data.user.phone || '',
          title: data.user.title || '',
          department: data.user.department || '',
          bio: data.user.bio || '',
          avatar: data.user.avatar || ''
        },
        token: 'flask-session'
      }));

      window.location.href = 'dashboard.html';
    } catch (err) {
      if (errorBox) {
        errorBox.textContent = err.message;
        errorBox.classList.remove('d-none');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="bi bi-box-arrow-in-right me-1"></i> Sign In to Dashboard';
    }
  });

  // ---------------------------------------------------------
  // REGISTER (Connected to PostgreSQL)
  // ---------------------------------------------------------
  const regForm = document.getElementById('registerForm');
  regForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateForm(regForm)) return;

    const p1 = document.getElementById('regPassword').value;
    const p2 = document.getElementById('regConfirmPassword').value;
    const p2Input = document.getElementById('regConfirmPassword');

    if (p1 !== p2) {
      p2Input.setCustomValidity('Passwords do not match');
      regForm.classList.add('was-validated');
      return;
    } else {
      p2Input.setCustomValidity('');
    }

    const submitBtn = regForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      const data = await window.apiRegister({
        username: document.getElementById('regUsername').value.trim(),
        email: document.getElementById('regEmail').value.trim(),
        full_name: document.getElementById('regName').value.trim(),
        specialty: ((document.getElementById('regSpecialty') || document.querySelector('[name="specialty"]') || {}).value || '').trim(),
        password: p1,
        confirm_password: p2
      });

      try { sessionStorage.setItem('careSyncPendingEmail', document.getElementById('regEmail').value.trim()); } catch (e) { /* ignore */ }
      alert(data.message || 'Registration submitted! Check the terminal for the email link.');
      showTab('#confirm-tab');
    } catch (err) {
      alert("Registration failed: " + err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });

  // ---------------------------------------------------------
  // RESEND VERIFICATION LINK (any button / link whose text contains "Resend")
  // ---------------------------------------------------------
  Array.from(document.querySelectorAll('button, a')).filter((el) => /resend/i.test(el.textContent)).forEach((el) => {
    el.addEventListener('click', async (e) => {
      e.preventDefault();
      let email = '';
      try { email = sessionStorage.getItem('careSyncPendingEmail') || ''; } catch (err) { /* ignore */ }
      if (!email) email = (document.getElementById('regEmail') || {}).value || '';
      if (!email) email = window.prompt('Enter the email address you registered with:') || '';
      if (!email.trim()) return;
      try {
        const data = await window.apiResendVerification(email.trim());
        alert(data.message || 'A new confirmation link has been sent. Check the terminal.');
      } catch (err) {
        alert('Error: ' + err.message);
      }
    });
  });

  // ---------------------------------------------------------
  // FORGOT PASSWORD (Connected to PostgreSQL)
  // ---------------------------------------------------------
  const forgotForm = document.getElementById('forgotForm');
  forgotForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!validateForm(forgotForm)) return;

    const email = document.getElementById('forgotEmail').value.trim();
    const submitBtn = forgotForm.querySelector('button[type="submit"]');
    submitBtn.disabled = true;

    try {
      const data = await window.apiForgotPassword(email);
      alert(data.message || `Password reset instructions sent.`);
      showTab('#login-tab');
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      submitBtn.disabled = false;
    }
  });
});