# CareSync EHR – Final Project Report Outline
**Course:** Application of Health Informatics  
**System:** CareSync – Electronic Health Record System

---

## 1. Executive Summary & Problem Definition
- Inefficiency of legacy and non-interoperable paper records in modern clinical workflows.
- Requirements for physician-centric design: reducing cognitive load, rapid chart retrieval, and clear visual hierarchy.
- CareSync objective: A lightweight, responsive, compliant web-based EHR engineered from a doctor's perspective.

## 2. Regulatory & Clinical Informatics Standards
- **HIPAA Compliance Considerations:** Role-based access control (RBAC), doctor-specific patient segregation, auditability, data privacy.
- **Data Completeness Requirements:** Capturing full longitudinal records across 10 vital health dimensions:
  1. Demographics & Identification
  2. Clinical Anthropometrics & Measurements (BMI auto-calc)
  3. Allergy Documentation & Adverse Reactions
  4. Longitudinal Medical & Surgical History
  5. Active Pharmacotherapy & Prescriptions
  6. Immunization Schedules
  7. Laboratory Diagnostic Reports
  8. Radiology & Imaging Studies
  9. Continuous Vital Signs Monitoring
  10. Medical Billing & Insurance Claims

## 3. Architecture & Technical Implementation
- **Frontend Stack:** HTML5, CSS3, Bootstrap 5.3+, Vanilla ES6+ JavaScript modules.
- **Primitive-First Strategy:** Justification for omitting heavy SPA frameworks in healthcare settings (reliability, auditability, performance, zero-build simplicity).
- **Date Picking System:** Dual implementation pairing native HTML5 temporal pickers with Flatpickr for precision clinical appointments and vaccinations.
- **Client-Side State Management:** Robust `localStorage` caching engine coupled with an asynchronous mock REST API layer (`js/api.js`).

## 4. Usability & User Experience (UX) Engineering
- **Healthcare Design Audit:** Insights adapted from modern clinical platforms (calming clinical blue palette, WCAG 2.1 AA contrast compliance, responsive mobile/tablet layouts).
- **Interactive Capabilities:** Instant age and BMI calculation, live client-side photo/radiology previews via `FileReader`.
- **Doctor Portal Workflows:** Form validation with real-time feedback, password strength evaluation, and account recovery.

## 5. System Usability Scale (SUS) Evaluation
- Methodology and experimental setup (Brooke, 1996 standard 10-item instrument).
- Analysis of participant scores, item contributions, and statistical interpretation.
- Benchmark comparison demonstrating high clinical usability (target > 80.0, Grade A).

## 6. Future Work & Production Backend Integration
- Migration path from `localStorage` to a secure FHIR / HL7 compliant REST backend.
- Database schema design (PostgreSQL / MongoDB) with relational constraints for physician-patient linkage.
- Deployment strategies: Docker containerization, TLS/HTTPS encryption, OAuth2/OIDC provider integration.
