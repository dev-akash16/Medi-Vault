# Medi Vault — Hackathon Presentation & Live Demo Script
**Team Name:** Team Nova | **Project:** Medi Vault  
**Team Captain:** Akash Kumar | **Members:** Manish Kumar Mahto, Dayanand Sagar, Supriya Kumari, Snehpriya Kumari  
**College:** Dr C.V. Raman University, Vaishali, Bihar  
**Event:** Google Elite Hackathon 2026 – Digital Campus on Google Cloud Hack Sprint  
**Venue:** Scope Global Skills University (SGSU), Bhopal | **Date:** 11 December 2026  
**Deck:** `MediVault_Full_Presentation_With_Screenshots.pptx` (14 Slides)

---

## PART 1: FINAL ROUND PITCH SCRIPT (5–6 Minutes • Slides 1–14)
*(Tip: Speak at a steady, confident pace. One person can deliver or two teammates can split: Speaker A = Problem, UI/UX, Portals; Speaker B = Tech Architecture, Google Cloud, Security, Demo.)*

### Slide 1 — Title & Hook *(0:00 – 0:25)*
> **[ACTION: Stay on Slide 1]**  
> "Good afternoon respected judges and guests. We are **Team Nova** from **Dr C.V. Raman University, Vaishali, Bihar**, and I am **Akash Kumar** along with my teammates **Manish Kumar Mahto, Dayanand Sagar, Supriya Kumari, and Snehpriya Kumari**.  
> Imagine a patient arrives at an emergency clinic unconscious, or visits a new specialist after years of treatment elsewhere. Their prescriptions are lost in old folders, nobody remembers their exact drug allergy, and the doctor has to guess or repeat expensive tests.  
> That is the problem we solved with our project **Medi Vault — Unified Digital Health Records**, built on one simple philosophy: **One Patient, One Continuous Medical History, Multiple Authorized Doctors, Secure & Connected Healthcare.**"

### Slide 2 — Problem Statement & Solution *(0:25 – 1:05)*
> **[CLICK -> Slide 2]**  
> "Today, healthcare data is deeply fragmented across isolated clinics and paper files. Patients repeat their medical history at every visit, prescriptions are lost, and prescribing without knowing a patient's allergies causes preventable adverse drug events.  
> **MediVault fixes this end-to-end:** every patient gets a permanent lifelong ID (`MV-PAT-YYYY-XXXX`), doctor consultations and prescriptions are archived immutably without ever overwriting past records, patients control doctor access with **1-click grant or revoke**, and **Google Gemini AI** screens prescriptions and translates complex lab reports."

### Slide 3 — Public Website & Role-Based Authentication *(1:05 – 1:35)*
> **[CLICK -> Slide 3 | POINT at Landing & Login screenshots]**  
> "Here is our live application. On the left is our clean healthcare SaaS landing page with real patient record previews. On the right is our authentication portal supporting three strict roles: **Patient**, **Doctor**—notice unverified doctors are clearly flagged pending Admin review—and **System Administrator**, secured with JWT + HttpOnly cookies, bcrypt password hashing, and rate limiting."

### Slide 4 — Full-Stack Architecture & Tech Stack *(1:35 – 2:05)*
> **[CLICK -> Slide 4]**  
> "Under the hood, MediVault is a complete full-stack production system:
> - **Frontend:** React 18, Vite 6, Tailwind CSS, Recharts for longitudinal health analytics, and print-ready clinical dossier exports.
> - **Backend:** Node.js ESM and Express.js with 15 modular controllers and a 3-tier security middleware pipeline.
> - **Database & Cloud:** MongoDB with 17 Mongoose schemas—plus an automatic embedded database fallback so our prototype never fails offline—connected directly to **Google Cloud Platform** (`medi-vault-2026`)."

### Slide 5 & Slide 6 — Patient Portal & Medication Safety *(2:05 – 2:45)*
> **[CLICK -> Slide 5]**  
> "Inside the **Patient Portal**, patients have 15 dedicated modules: a health dashboard, surgical & vaccination history, visual timeline, vitals analytics charts, document vault, and a 1-click printable **Clinical Dossier** for emergencies.  
> **[CLICK -> Slide 6]**  
> Under **Medication Management**, active prescriptions are separated from historical ones. Patients cannot alter doctor-authored diagnoses or prescriptions—preserving clinical integrity—while every entity uses deterministic healthcare IDs like `MV-PAT`, `MV-DOC`, `MV-CON`, and `MV-RX`."

### Slide 7 & Slide 8 — Doctor Portal & Google Gemini AI Safety Engine *(2:45 – 3:40)*
> **[CLICK -> Slide 7 | POINT at red Allergy Warning banner]**  
> "Switching to the **Doctor Portal**: when an authorized physician like Dr. Sarah Jenkins opens Eleanor Sterling's chart, an unmistakable red **Allergy Warning Banner** immediately highlights severe allergies—like Penicillin and Tree Nuts—above 9 longitudinal clinical tabs.  
> **[CLICK -> Slide 8 | POINT at the High Risk modal screenshot]**  
> And here is our flagship AI innovation: **AI Drug & Allergy Interaction Check**, powered by **Google Gemini 2.5 Flash**. If a doctor tests prescribing **`Amoxicillin 500mg`** to this patient, MediVault cross-checks her Penicillin allergy and active medications and immediately flags **High Risk** before the prescription is ever written—backed by a deterministic clinical fallback engine so safety checks work even offline."

### Slide 9 & Slide 10 — Admin Console & Google Cloud Platform Integration *(3:40 – 4:30)*
> **[CLICK -> Slide 9]**  
> "Next is our **Administrator Operations Center**. Notice we enforce a strict **anti-peeking rule**: Admins verify doctor medical licenses and view audit logs, but **cannot** browse patient medical charts.  
> **[CLICK -> Slide 10]**  
> On Google Cloud Project **`medi-vault-2026`** in **`asia-south1`**, we integrated **three real GCP services**:
> 1. **Google Gemini 2.5 Flash (`generativelanguage.googleapis.com`)** for drug-allergy checks, clinical history summaries, and plain-English lab explanations.
> 2. **Google Cloud Storage (`gs://medi-vault-2026-records`)** mirroring uploaded lab PDFs and documents securely to a private GCS bucket.
> 3. **Google Cloud Run (`Dockerfile` + `cloudbuild.yaml`)** packaging our React frontend and Express API into a single production container."

### Slide 11 & Slide 12 — Security Pipeline & Database Schema *(4:30 – 5:05)*
> **[CLICK -> Slide 11]**  
> "Security is enforced on the server, never just hidden in the UI. Every clinical API call passes three checks: JWT verification, Role Check, and **`verifyPatientAccess`**—which checks active patient consent in MongoDB at runtime. If a patient clicks **Revoke Access**, any subsequent doctor request immediately returns **403 Forbidden**, and every read or write is permanently logged in an append-only **AuditLog**.  
> **[CLICK -> Slide 12]**  
> All of this runs across **17 structured Mongoose collections** covering Identity, Clinical Encounters, Diagnostics, Scheduling, and Consent Governance."

### Slide 13 & Slide 14 — Impact, Roadmap & Close *(5:05 – 5:45)*
> **[CLICK -> Slide 13 -> Slide 14]**  
> "In future phases, MediVault is ready to plug into India's **ABDM** health IDs and **HL7 FHIR** standards, sync wearable IoT vitals, and provide QR emergency cards for paramedics.  
> MediVault is fully built, live-tested, and running right now. Thank you, judges—we would love to show you a live walkthrough or answer your questions!"

---

## PART 2: ROUND 1 LIVE DEMO SCRIPT (11:00 AM – 3:00 PM Judging Booth)
*Keep Chrome/Browser open at `http://localhost:5173/login` and terminal running `./start.sh`.*

1. **Show the Public Landing Page (`http://localhost:5173/`) — 20 sec:**
   - Scroll briefly to show the MediVault hero & Eleanor Sterling live card.
2. **Sign In as Patient (`Eleanor Sterling`) — 45 sec:**
   - Click **Patient** demo card → **Sign In**.
   - Show **Dashboard** (`MV-PAT-2026-0001`), Allergy alert, Active Conditions.
   - Open **Access Permissions** → show `Dr. Sarah Jenkins` is authorized and point out the **1-click Revoke Access** button.
   - Open **Export Records** → click **"Generate AI Clinical Summary"** (powered by Gemini AI) and show **"Print Dossier / Save PDF"**.
3. **Sign In as Doctor (`Dr. Sarah Jenkins`) — 60 sec (THE WOW MOMENT):**
   - Log out → click **Doctor** demo card → **Sign In**.
   - Open **My Patients** → click **Eleanor Sterling (`MV-PAT-2026-0001`)**.
   - Point out the red **Allergy Warning** (`Penicillin`) and 9 clinical tabs.
   - Click **"AI Drug Check"** → type **`Amoxicillin 500mg`** → click **"Check Drug"** → show judges how it immediately catches the Penicillin cross-reaction as **High Risk**!
   - *(Optional if time permits)* Show **Patient Search** (`MV-PAT-2026-0002`) where access is NOT granted → show doctor can only send an Access Request, proving server-side consent enforcement!
4. **Sign In as Admin (`System Administrator`) — 35 sec:**
   - Log out → click **Admin** demo card → **Sign In**.
   - Scroll to **Google Cloud Platform (GCP) Services** card (`medi-vault-2026`, `asia-south1`) showing **Gemini AI: Live**, **Cloud Storage: Live (`medi-vault-2026-records`)**, and **Cloud Run: Ready**.
   - Open **Doctor Verification** (show pending `Dr. Elena Rostova`) and **Audit Logs** (show immutable HIPAA journal with timestamps and IP).

---

## PART 3: TOP 10 JURY Q&A CHEAT SHEET

1. **Q: How are you using Google Cloud Platform?**  
   **A:** Under project `medi-vault-2026` (`asia-south1`), we integrated three GCP services: (1) **Google Gemini 2.5 Flash** (`generativelanguage.googleapis.com`) for clinical summarization, lab explanations, and drug-allergy interaction screening; (2) **Google Cloud Storage** (`gs://medi-vault-2026-records`) for mirroring uploaded medical PDFs/documents via OAuth2; and (3) **Google Cloud Run** containerization (`Dockerfile` + `cloudbuild.yaml`).
2. **Q: What happens if the internet drops during a clinic visit or demo?**  
   **A:** MediVault is built with hybrid resilience: `gcpService.js` gracefully falls back to our deterministic clinical rules engine for drug-allergy checks/summaries, and `db.js` falls back to an embedded MongoDB instance if an external database isn't reachable.
3. **Q: Can an Admin view a patient's private medical history?**  
   **A:** No. Following HIPAA minimum-necessary principles, Admins manage accounts, verify physician medical licenses, and inspect system `AuditLog` entries, but have **zero** access to patient consultations, prescriptions, or lab charts.
4. **Q: Can a patient delete or edit a doctor's diagnosis?**  
   **A:** No. Doctor-authored consultations and prescriptions are immutable historical records. Patients control *who can read* their history via consent permissions, and doctors can only append formal *amendments* to past consultations.
5. **Q: How do you prevent a doctor from bypassing the UI and calling another patient's API directly?**  
   **A:** Every clinical route runs server-side middleware `verifyPatientAccess` (`server/middleware/accessCheck.js`), which verifies the caller's JWT, role, and queries `AccessPermission` in MongoDB for an active, unrevoked consent grant before returning data.
6. **Q: Why keep uploaded files in a private GCS bucket instead of making links public?**  
   **A:** Making medical PDFs publicly accessible on the internet violates healthcare privacy. Our server uploads directly to the private bucket `medi-vault-2026-records` via OAuth2 while serving authorized downloads through authenticated app routes.
7. **Q: How do you handle sensitive medical data in the browser?**  
   **A:** Only the signed JWT auth token is managed for session authentication; patient diagnoses, lab results, and prescriptions are never persisted in browser `localStorage`.
8. **Q: How do you prevent fake doctors from writing prescriptions?**  
   **A:** Doctors register with medical registration numbers and start with `verificationStatus: 'pending'`. They are clearly flagged as unverified across the UI until an Admin reviews their credentials and approves them in `/admin/verifications`.
9. **Q: Why MongoDB instead of SQL?**  
   **A:** Healthcare records combine structured identities (`User`, `AccessPermission`) with highly variable clinical payloads (different lab test parameters, multi-drug regimens, consultation addendums). Mongoose schemas give us strict validation and references alongside flexible clinical arrays.
10. **Q: How can this scale to real hospitals?**  
    **A:** Our multi-stage `Dockerfile` and `cloudbuild.yaml` deploy statelessly to **Google Cloud Run** with horizontal auto-scaling, backed by MongoDB Atlas and Google Cloud Storage.
