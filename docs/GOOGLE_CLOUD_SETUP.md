# Google Cloud Platform (GCP) & Gemini AI Setup Guide — MediVault

MediVault integrates **three Google Cloud services** natively to maximize reliability, clinical intelligence, and hackathon scoring:

1. **Google Gemini AI (`gemini-2.5-flash`)** — Clinical history summarization, plain-English lab report explanations, patient AI healthcare guidance (`/api/ai/patient-assistant`), and real-time drug & allergy interaction safety checks (`/api/ai/*`).
2. **Google Cloud SQL (`MySQL 8.4`)** — Persistent relational synchronization (`server/services/cloudSqlService.js`) across 9 SQL tables (`mv_users`, `mv_patients`, `mv_doctors`, `mv_consultations`, `mv_prescriptions`, `mv_allergies`, `mv_vitals`, `mv_lab_reports`, `mv_audit_logs`).
3. **Google Cloud Storage (GCS)** — Encrypted cloud storage mirroring for uploaded diagnostic lab reports and medical vault documents (`server/services/gcpService.js`).
4. **Google Cloud Run** — Containerized serverless deployment (`Dockerfile` + `cloudbuild.yaml`) serving both the React frontend and Express API from one HTTPS URL.

*(Every GCP integration gracefully falls back to local deterministic engines if credentials are not supplied, so your offline demo will never crash.)*

---

## 1. Quick Setup: Add Your `GEMINI_API_KEY` (2 Minutes)

1. Go to **Google AI Studio**: https://aistudio.google.com/apikey
2. Sign in with your Google account and click **"Create API key"**.
3. Open `/Users/apple/Desktop/MediVault/server/.env` and paste your key:
   ```ini
   GEMINI_API_KEY=AIzaSy...your_actual_key...
   GEMINI_MODEL=gemini-2.5-flash
   ```
4. Restart the backend server (`./start.sh`) and verify on the **Admin Dashboard** that **Gemini AI** shows **`Live`**.

---

## 2. Optional: Enable Google Cloud Storage (GCS) for Medical Uploads

1. Create a Google Cloud Project in [Google Cloud Console](https://console.cloud.google.com/).
2. Create a Cloud Storage Bucket (e.g., `medivault-medical-records-2026`) in `asia-south1`.
3. Create a Service Account with **Storage Object Admin** permission, download the JSON key file as `gcp-key.json` inside `server/`, and update `server/.env`:
   ```ini
   GCP_PROJECT_ID=your-gcp-project-id
   GCS_BUCKET_NAME=medivault-medical-records-2026
   GOOGLE_APPLICATION_CREDENTIALS=./gcp-key.json
   ```

---

## 3. Deploy Live to Google Cloud Run (1 Command)

Install the [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install), then run from `~/Desktop/MediVault`:

```bash
gcloud auth login
gcloud config set project YOUR_GCP_PROJECT_ID

# Enable required APIs
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Deploy directly from source to Cloud Run (Mumbai - asia-south1)
gcloud run deploy medivault-platform \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --memory 1Gi \
  --set-env-vars "NODE_ENV=production,AI_ENABLED=true,GEMINI_API_KEY=YOUR_KEY_HERE,JWT_SECRET=medivault_prod_secret_2026,USE_MEMORY_DB_FALLBACK=true"
```

Once complete, Google Cloud Run prints your live `https://medivault-platform-....a.run.app` URL!
