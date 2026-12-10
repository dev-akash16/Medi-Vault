# MediVault — Unified Digital Health Records

> **Core Philosophy:**  
> **ONE PATIENT &bull; ONE CONTINUOUS MEDICAL HISTORY &bull; MULTIPLE AUTHORIZED DOCTORS &bull; SECURE & CONNECTED HEALTHCARE**

MediVault is a full-stack, enterprise-grade centralized digital healthcare platform that securely maintains a patient's complete medical history throughout their lifetime. It eliminates fragmented medical care by providing patients with sovereign control over their records while allowing authorized healthcare practitioners to review longitudinal history, conduct consultations, issue e-prescriptions, track health vitals, and review laboratory diagnostics.

---

## 🌟 Key Capabilities & Architectural Highlights

### 1. Unified Lifetime Patient Health Record
- **Automatic Healthcare Identifiers**: Formatted identifier generation:
  - Patients: `MV-PAT-YYYY-XXXX` (e.g. `MV-PAT-2026-0001`)
  - Doctors: `MV-DOC-YYYY-XXXX` (e.g. `MV-DOC-2026-0001`)
  - Consultations: `MV-CON-YYYY-XXXX`
  - Prescriptions: `MV-RX-YYYY-XXXX`
  - Lab Reports: `MV-REP-YYYY-XXXX`
  - Appointments: `MV-APT-YYYY-XXXX`
- **Immutable Clinical History**: Doctor-authored diagnoses, clinical encounters, and prescriptions are saved permanently as historical records and cannot be silently overwritten or modified by patients.
- **Unified Health Dossier**: Complete chronological timeline spanning past conditions, surgeries, hospitalizations, family medical history, immunizations, and active medications.

### 2. Dual-Role Patient-Doctor Consent & Access Engine
- **Zero Unauthorized Access**: Doctors cannot access any patient's records without explicit permission or approved access requests.
- **Scoped Consent Model**: Patients grant or revoke granular permissions (All Records, Prescriptions Only, Lab Reports Only, Emergency Access) with optional validity expiration.
- **Access Revocation**: Patients can revoke a doctor's access anytime in 1 click, immediately terminating the doctor's ability to view their medical chart.

### 3. Comprehensive Clinical Tools for Practitioners
- **Clinical Encounter Builder**: Subjective symptoms, objective vitals, primary and secondary ICD-aligned diagnoses, treatment plans, precautions, and recommended lab tests.
- **E-Prescription Engine**: Structured medications list with generic/brand name, dosage form, frequency, duration in days, meal timing instructions, and refill counts.
- **Patient Search & Access Request**: Search patients by unique Patient ID (`MV-PAT-xxxx`), review authorization status, and send instant access requests.
- **Interactive Vitals Analytics**: Longitudinal Recharts tracking blood pressure (Systolic/Diastolic), heart rate (BPM), weight (kg), BMI, oxygen saturation (SpO2), and blood glucose.

### 4. Enterprise Admin & Compliance Governance
- **Doctor Verification Workflow**: Review medical practitioner license numbers, medical council registrations, and qualifications. Mark credentials as Verified or Rejected with administrative audit notes.
- **Immutable Audit Journal**: HIPAA-aligned audit logging recording every login, patient record view, clinical encounter creation, permission grant, and revocation with actor ID, IP address, and timestamp.
- **User Management**: Search, filter, and suspend or reactivate accounts across all roles.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite 6, Tailwind CSS 3, React Router v6, Lucide React, Recharts, Axios, React Hot Toast |
| **Backend** | Node.js (ESM), Express.js REST API, Mongoose 8, JWT Authentication, bcryptjs, Helmet, CORS, Express Rate Limit, Multer |
| **Database** | MongoDB (Production URI supported with automated zero-configuration fallback to `mongodb-memory-server`) |
| **Security** | Role-Based Access Control (RBAC), Server-Side Permission Verification Middleware, Rate Limiting, Audit Logging |

---

## 🚀 Quick Start Guide

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm**: v9.0.0 or higher
- *(Optional)* Local or Atlas MongoDB (if not running, MediVault automatically starts an embedded in-memory MongoDB instance for seamless instant setup)

---

### Step 1: Clone & Navigate to Project

```bash
cd medivault
```

---

### Step 2: Install Dependencies

```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

---

### Step 3: Configure Environment Variables

The repository includes a ready `.env.example` in both `server/` and the project root.

To use default configuration:
```bash
cp server/.env.example server/.env
```

**`server/.env` parameters:**
```ini
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/medivault
JWT_SECRET=medivault_production_ultra_secure_jwt_secret_key_2026
JWT_EXPIRE=7d
CLIENT_URL=http://localhost:5173
```

*(Note: If no MongoDB is running on port 27017, MediVault automatically initializes an embedded memory database and seeds it on launch).*

---

### Step 4: Seed the Database

Populate the database with realistic healthcare demo records (1 Admin, 3 Doctors across Cardiology, Neurology, Pulmonology, 5 Patients with full medical charts, diagnoses, vitals, prescriptions, lab reports, and audit logs):

```bash
cd server
npm run seed
```

---

### Step 5: Start MediVault

Open two terminal tabs:

**Terminal 1 — Backend API Server:**
```bash
cd server
npm run dev
# Server runs at http://localhost:5001
# Health check available at http://localhost:5001/api/health
```

**Terminal 2 — Frontend Application:**
```bash
cd client
npm run dev
# Frontend runs at http://localhost:5173
```

Visit **`http://localhost:5173`** in your browser.

---

## 🔑 Demo Accounts (Pre-Seeded)

The login page includes convenient **1-Click Demo Buttons** to instantly log into any role:

| Role | Email | Password | Details |
|---|---|---|---|
| **Patient** | `patient@medivault.io` | `Password123!` | **Eleanor Sterling** (`MV-PAT-2026-0001`)<br>Complete history: Hypertension, Asthma, allergies, 3 prescriptions, lab reports |
| **Doctor (Verified)** | `sarah.jenkins@medivault.io` | `Password123!` | **Dr. Sarah Jenkins** (`MV-DOC-2026-0001`)<br>Cardiology Specialist &bull; Authorized on Eleanor Sterling's records |
| **Doctor (Verified)** | `marcus.vance@medivault.io` | `Password123!` | **Dr. Marcus Vance** (`MV-DOC-2026-0002`)<br>Neurology Specialist &bull; Pending access requests |
| **Doctor (Unverified)** | `elena.rostova@medivault.io` | `Password123!` | **Dr. Elena Rostova** (`MV-DOC-2026-0003`)<br>Pulmonology &bull; Pending Administrative Credential Review |
| **System Admin** | `admin@medivault.io` | `Password123!` | **System Administrator** (`admin@medivault.io`)<br>Access to User Management, Doctor Licensure Verification, and Audit Logs |

---

## 🏛️ Application Architecture & Directory Structure

```
medivault/
├── package.json               # Root scripts (install:all, seed, server, client, build)
├── .env.example               # Root environment template
├── docs/                      # Architectural and Security documentation
│   ├── API.md                 # REST API Endpoints Specification
│   ├── DATABASE.md            # Mongoose Schemas & ER Design
│   └── SECURITY.md            # HIPAA Compliance, Audit & Consent Architecture
│
├── server/                    # Node.js / Express REST API
│   ├── config/
│   │   ├── db.js              # MongoDB connection with automatic in-memory fallback
│   │   └── env.js             # Environment validation
│   ├── controllers/           # Business logic controllers (auth, patient, doctor, consultations, admin, etc.)
│   ├── middleware/
│   │   ├── auth.js            # JWT verification & user session hydration
│   │   ├── roleCheck.js       # Role-based route guard
│   │   ├── accessCheck.js     # Patient consent verification middleware (verifyPatientAccess)
│   │   ├── upload.js          # Multer document upload handler
│   │   └── errorHandler.js    # Centralized JSON error responder
│   ├── models/                # 17 Mongoose models (User, Profiles, Consultations, Vitals, AuditLog, etc.)
│   ├── routes/                # Express API routes
│   ├── seeders/
│   │   └── seed.js            # Comprehensive clinical demo dataset generator
│   ├── services/
│   │   ├── idGenerator.js     # Sequential healthcare ID engine
│   │   ├── auditService.js    # Immutable audit logging service
│   │   └── notificationService.js # Healthcare notification dispatch service
│   └── server.js              # Server entry point
│
└── client/                    # React 18 + Vite 6 Single Page Application
    ├── public/
    ├── src/
    │   ├── components/
    │   │   ├── common/        # Badges, Buttons, Modals, Tabs, Empty States, Skeletons, Navbar, Footer
    │   │   ├── forms/         # Clinical Modals (NewConsultation, NewPrescription, AddVitals, UploadReport, etc.)
    │   │   ├── layout/        # Role-based Sidebar, Topbar with Global Search & Notifications, Layout wrappers
    │   │   └── medical/       # TimelineView, VitalsChart, PrescriptionCard, AllergyCard, MedicalDossierPrint
    │   ├── context/
    │   │   └── AuthContext.jsx # Global user authentication, token storage, and profile state
    │   ├── pages/
    │   │   ├── public/        # LandingPage, FeaturesPage, HowItWorksPage, AboutPage, ContactPage
    │   │   ├── auth/          # LoginPage, PatientRegisterPage, DoctorRegisterPage, ForgotPasswordPage
    │   │   ├── patient/       # 15 Patient Portal Pages (Dashboard, History, Vitals, Consultations, Rx, etc.)
    │   │   ├── doctor/        # 8 Doctor Portal Pages (Dashboard, Patients, Search, Consultations, Rx, etc.)
    │   │   ├── admin/         # 4 Admin Pages (Dashboard, Users, DoctorVerification, AuditLogs)
    │   │   └── error/         # 404 NotFoundPage, 403 UnauthorizedPage
    │   ├── routes/
    │   │   └── AppRoutes.jsx  # React Router v6 route configuration
    │   ├── services/
    │   │   └── api.js         # Axios HTTP client with Bearer auth interceptors
    │   ├── App.jsx            # Top-level React Provider wrapper
    │   └── main.jsx           # Vite React mounting point
    ├── tailwind.config.js     # Custom MediVault color palette & styling
    └── vite.config.js         # Vite configuration with API proxy to localhost:5000
```

---

## 🔒 Security & Healthcare Compliance

1. **Patient Sovereign Consent**: No doctor can query a patient's clinical file without an active, approved consent record in `accesspermissions`.
2. **Double-Layer Authorization**:
   - `auth.js` verifies the identity and signature of the JWT token.
   - `roleCheck.js` ensures doctors cannot call patient-specific endpoints and vice-versa.
   - `accessCheck.js` executes runtime queries on `AccessPermission` to ensure the calling doctor is actively authorized by the patient whose `patientId` is requested.
3. **No Password Stored Plaintext**: Passwords salted and hashed with `bcryptjs` (cost factor 10).
4. **Audit Trail**: Any viewing or editing of patient clinical data produces an immutable record in `auditlogs` containing timestamp, actor ID, target ID, and client IP.
5. **No Medical Records in Local Storage**: Sensitive medical charts are fetched dynamically over encrypted HTTPS/API sessions and are never persisted in the browser's insecure `localStorage`.

---

## 📄 License
MediVault is released under the MIT License.
