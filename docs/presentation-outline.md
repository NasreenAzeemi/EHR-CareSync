# CareSync EHR – University Presentation Outline
**Format:** 10-Minute Slide Flow & Live Clinical Walkthrough  
**Course:** Application of Health Informatics

---

### Slide 1: Title & Introduction (1 Min)
- **Title:** CareSync – Electronic Health Record System
- **Subtitle:** A Doctor-Centric Web Application for Modern Health Informatics
- **Presenter Team & Course Details**
- **Vision:** Bridging physician usability with comprehensive longitudinal patient documentation.

### Slide 2: Clinical Problem & Project Objectives (1 Min)
- Physician burnout caused by overly complex, cluttered legacy EHRs.
- Need for responsive, intuitive, doctor-partitioned clinical records.
- Core professor guidelines: zero-bloat web architecture, complete 10-dimension patient records, robust CRUD operations.

### Slide 3: Technology Choices & Architecture (1.5 Min)
- Built on web fundamentals: HTML5, CSS3, Bootstrap 5.3+, ES6+ JavaScript.
- Why no heavy frameworks? Demonstrating mastery of core browser APIs, high performance, and rapid deployment.
- Modular architecture: Separation of UI, business logic (`patients.js`), datepicker systems (`datepicker.js`), and mock API service (`api.js`).

### Slide 4: Key Clinical Features (1.5 Min)
- **Authentication & Security:** Doctor registration, login, password strength meter, email recovery flow.
- **Doctor Dashboard:** Personalized greeting, clinical summary metrics, quick patient search.
- **Patient Record Management:** Filter by gender, blood group, patient ID, and real-time name matching.
- **Full Clinical EHR Form:** Demographics, measurements (auto age & BMI), allergies, medications, Flatpickr immunizations, lab results, radiology image upload & instant preview, vitals, and billing.

### Slide 5: Live Demonstration (3 Min)
1. **Public Portal:** Overview of healthcare services and feature cards (`index.html`).
2. **Doctor Sign-In:** Enter practitioner credentials into portal (`auth.html`).
3. **Dashboard:** Review practice statistics and recent patient roster (`dashboard.html`).
4. **Patient Management:** Filter directory, show search, demonstrate record deletion modal (`patients.html`).
5. **EHR Registration:** Add a new patient record with Flatpickr datepicker, image preview, and auto-calculated metrics (`patient-form.html`).
6. **SUS Evaluation:** Showcase the built-in SUS calculator and review score output (`evaluation.html`).

### Slide 6: Usability Evaluation & Results (1 Min)
- System Usability Scale (SUS) 10-question evaluation methodology.
- Survey results: Grade A rating (>80 SUS score), confirming superior physician satisfaction and ease of adoption.

### Slide 7: Conclusion & Future Roadmap (1 Min)
- Summary of deliverables achieved.
- Roadmap: Backend REST API integration (HL7/FHIR compatibility, PostgreSQL persistence).
- Q&A Session.
