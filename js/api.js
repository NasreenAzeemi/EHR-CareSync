// api.js – Mock API abstraction layer
// --------------------------------------------------------------
// This module provides a clean, async API interface that maps to localStorage
// in this demo implementation, and is designed for seamless drop-in replacement
// with actual REST endpoints (e.g. Express, Django, FastAPI) in a production backend.

const API_BASE_URL = ""; // e.g., 'https://api.caresync-ehr.local/v1'
const STORAGE_KEY_PATIENTS = "careSyncPatients";
const STORAGE_KEY_USERS = "careSyncUsers";
const STORAGE_KEY_SESSION = "careSyncSession";

// Simulate network latency (ms)
const SIMULATED_LATENCY = 150;
const delay = (ms = SIMULATED_LATENCY) => new Promise(res => setTimeout(res, ms));

// --- Auth Endpoints ---

export async function authLogin({ username, password }) {
  await delay();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || "[]");
  // Default doctor account if none exists
  if (users.length === 0) {
    users.push({
      id: "DOC-001",
      username: "dr.smith",
      email: "dr.smith@caresync.org",
      fullName: "Dr. Alexander Smith, MD",
      password: "Password123!",
      specialty: "Internal Medicine"
    });
    localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  }

  const user = users.find(u => (u.username === username || u.email === username) && u.password === password);
  if (!user) {
    throw new Error("Invalid username/email or password.");
  }

  const session = {
    token: "mock-jwt-token-" + Date.now(),
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      specialty: user.specialty
    }
  };
  localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
  return session;
}

export async function authRegister(userData) {
  await delay();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || "[]");
  if (users.some(u => u.username === userData.username)) {
    throw new Error("Username already taken.");
  }
  if (users.some(u => u.email === userData.email)) {
    throw new Error("Email already registered.");
  }

  const newUser = {
    id: "DOC-" + String(users.length + 1).padStart(3, "0"),
    ...userData,
    createdAt: new Date().toISOString()
  };
  users.push(newUser);
  localStorage.setItem(STORAGE_KEY_USERS, JSON.stringify(users));
  return { success: true, message: "Registration successful. Please check your email for confirmation." };
}

export async function authForgotPassword(email) {
  await delay();
  const users = JSON.parse(localStorage.getItem(STORAGE_KEY_USERS) || "[]");
  const user = users.find(u => u.email === email);
  if (!user) {
    // Return success to avoid email enumeration in production
    return { success: true, message: "If that email exists in our system, recovery instructions have been dispatched." };
  }
  return { success: true, message: `Password reset instructions sent to ${email}.` };
}

export async function authVerifyEmail(token) {
  await delay();
  if (!token || token.length < 4) {
    throw new Error("Invalid or expired verification token.");
  }
  return { success: true, message: "Email successfully verified. You may now log in." };
}

export function getCurrentUser() {
  const session = localStorage.getItem(STORAGE_KEY_SESSION);
  if (!session) return null;
  try {
    return JSON.parse(session).user;
  } catch {
    return null;
  }
}

export function authLogout() {
  localStorage.removeItem(STORAGE_KEY_SESSION);
  window.location.href = "auth.html";
}

// --- Patient CRUD Endpoints ---

export async function fetchPatients() {
  await delay();
  const raw = localStorage.getItem(STORAGE_KEY_PATIENTS);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function fetchPatientById(id) {
  await delay();
  const patients = await fetchPatients();
  const patient = patients.find(p => p.id === id);
  if (!patient) throw new Error(`Patient ${id} not found.`);
  return patient;
}

export async function savePatient(patientData) {
  await delay();
  const patients = await fetchPatients();
  const newId = "P" + String(patients.length + 1).padStart(3, "0");
  const newPatient = {
    ...patientData,
    id: newId,
    createdAt: new Date().toISOString()
  };
  patients.push(newPatient);
  localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(patients));
  return newPatient;
}

export async function updatePatientRecord(id, updatedData) {
  await delay();
  const patients = await fetchPatients();
  const index = patients.findIndex(p => p.id === id);
  if (index === -1) throw new Error(`Patient ${id} not found.`);
  patients[index] = { ...patients[index], ...updatedData, id, updatedAt: new Date().toISOString() };
  localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(patients));
  return patients[index];
}

export async function removePatient(id) {
  await delay();
  let patients = await fetchPatients();
  const countBefore = patients.length;
  patients = patients.filter(p => p.id !== id);
  if (patients.length === countBefore) throw new Error(`Patient ${id} not found.`);
  localStorage.setItem(STORAGE_KEY_PATIENTS, JSON.stringify(patients));
  return { success: true };
}
