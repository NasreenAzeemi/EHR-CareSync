// auth.js – Complete Doctor Authentication, Validation & Recovery
const USERS_KEY = 'careSyncUsers';
const SESSION_KEY = 'careSyncSession';

// Doctor accounts live in localStorage (demo). The default account is created on first use.
function getUsers() {
  let users = [];
  try {
    users = JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
  } catch (e) {
    users = [];
  }
  if (!Array.isArray(users) || users.length === 0) {
    users = [{
      id: 'DOC-001',
      username: 'dr.smith',
      email: 'dr.smith@caresync.org',
      fullName: 'Dr. Alexander Smith, MD',
      password: 'Password123!',
      specialty: 'Internal Medicine'
    }];
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }
  return users;
}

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
      if (pct <= 40) {
        strengthBar.className = 'progress-bar bg-danger';
      } else if (pct <= 80) {
        strengthBar.className = 'progress-bar bg-warning';
      } else {
        strengthBar.className = 'progress-bar bg-success';
      }
    });
  }

  // Cross-tab switching helpers
  const showTab = (tabId) => {
    const tabEl = document.querySelector(tabId);
    if (tabEl) {
      const tab = new bootstrap.Tab(tabEl);
      tab.show();
    }
  };

  document.getElementById('forgotLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('#forgot-tab');
  });

  document.getElementById('registerLink')?.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('#register-tab');
  });

  document.getElementById('backToLoginFromReg')?.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('#login-tab');
  });

  document.getElementById('backToLoginFromForgot')?.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('#login-tab');
  });

  document.getElementById('backToLoginFromConfirm')?.addEventListener('click', (e) => {
    e.preventDefault();
    showTab('#login-tab');
  });

  // Check URL hash on load
  if (window.location.hash === '#register') {
    showTab('#register-tab');
  } else if (window.location.hash === '#forgot') {
    showTab('#forgot-tab');
  } else if (window.location.hash === '#login') {
    showTab('#login-tab');
  }

  // Form validation helper
  const validateForm = (form) => {
    if (!form.checkValidity()) {
      form.classList.add('was-validated');
      return false;
    }
    form.classList.remove('was-validated');
    return true;
  };

  // Login handler
  const loginForm = document.getElementById('loginForm');
  loginForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateForm(loginForm)) return;

    const emailUser = document.getElementById('loginEmail').value.trim().toLowerCase();
    const password = document.getElementById('loginPassword').value;
    const errorBox = document.getElementById('loginError');

    const user = getUsers().find(u =>
      (u.username.toLowerCase() === emailUser || (u.email || '').toLowerCase() === emailUser) &&
      u.password === password
    );

    if (!user) {
      if (errorBox) {
        errorBox.textContent = 'Invalid username/email or password.';
        errorBox.classList.remove('d-none');
      }
      return;
    }
    if (errorBox) errorBox.classList.add('d-none');

    // Session carries the doctor's ID so every page only shows that doctor's patients
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: 'Doctor',
        specialty: user.specialty
      },
      token: 'demo-token-' + Date.now()
    }));

    window.location.href = 'dashboard.html';
  });

  // Registration handler
  const regForm = document.getElementById('registerForm');
  regForm?.addEventListener('submit', (e) => {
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

    const users = getUsers();
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
      alert('Username already taken.');
      return;
    }
    if (users.some(u => (u.email || '').toLowerCase() === email.toLowerCase())) {
      alert('Email already registered.');
      return;
    }
    const maxNum = users.reduce((m, u) => Math.max(m, parseInt(String(u.id).replace(/\D/g, ''), 10) || 0), 0);
    users.push({
      id: 'DOC-' + String(maxNum + 1).padStart(3, '0'),
      username: username,
      email: email,
      fullName: document.getElementById('regName').value.trim(),
      password: p1,
      specialty: document.getElementById('regSpecialization').value.trim() || 'General Practice',
      createdAt: new Date().toISOString()
    });
    localStorage.setItem(USERS_KEY, JSON.stringify(users));

    alert('Registration submitted! Please verify your institutional email address to complete activation.');
    showTab('#confirm-tab');
  });

  // Forgot password handler
  const forgotForm = document.getElementById('forgotForm');
  forgotForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateForm(forgotForm)) return;

    const email = document.getElementById('forgotEmail').value.trim();
    alert(`Password reset instructions have been dispatched to ${email}.`);
    showTab('#login-tab');
  });

  // Resend verification email
  document.getElementById('resendConfirmBtn')?.addEventListener('click', () => {
    alert('Verification link resent to your email address.');
  });
});
