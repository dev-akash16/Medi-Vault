import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { uploadBufferToGCS, downloadJsonFromGCS } from './gcpService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');
const VAULT_FILE = path.join(DATA_DIR, 'medivault_vault.json');

const GCS_VAULT_OBJECT = 'medivault/database/medivault_vault.json';
const GCS_PATIENTS_DIR = 'medivault/registry/patients_directory.json';
const GCS_DOCTORS_DIR = 'medivault/registry/doctors_directory.json';
const GCS_SUMMARY_OBJ = 'medivault/registry/records_summary.json';

let syncTimer = null;
let isRestoring = false;
let isSyncing = false;

const OBJECT_ID_FIELDS = new Set([
  '_id',
  'user',
  'patient',
  'doctor',
  'orderingDoctor',
  'verifiedBy',
  'reviewedBy',
  'doctorRef',
  'consultationRef',
  'consultation',
  'uploadedBy',
  'recipient',
  'actor',
]);

const DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'date',
  'dateOfBirth',
  'prescriptionDate',
  'testDate',
  'requestedAt',
  'respondedAt',
  'grantedAt',
  'expiresAt',
  'revokedAt',
  'verifiedAt',
  'reviewedAt',
  'diagnosisDate',
  'startDate',
  'endDate',
  'followUpDate',
  'recordedAt',
  'lastLogin',
]);

const reviveMongoTypes = (val, key = '') => {
  if (Array.isArray(val)) {
    return val.map((item) => {
      if (key === 'prescriptions' && typeof item === 'string' && /^[a-f\d]{24}$/i.test(item)) {
        return new mongoose.Types.ObjectId(item);
      }
      return reviveMongoTypes(item, key);
    });
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = reviveMongoTypes(v, k);
    }
    return out;
  }
  if (typeof val === 'string') {
    if (OBJECT_ID_FIELDS.has(key) && /^[a-f\d]{24}$/i.test(val)) {
      return new mongoose.Types.ObjectId(val);
    }
    if (DATE_FIELDS.has(key) && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
      const d = new Date(val);
      if (!Number.isNaN(d.getTime())) return d;
    }
  }
  return val;
};

/**
 * Sync all 17 Mongoose collections to local persistent vault + Google Cloud Storage.
 */
export const syncVaultNow = async () => {
  if (isRestoring || isSyncing || mongoose.connection.readyState !== 1) return;
  isSyncing = true;

  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const modelNames = mongoose.modelNames();
    const collections = {};

    for (const name of modelNames) {
      const Model = mongoose.model(name);
      collections[name] = await Model.collection.find({}).toArray();
    }

    const snapshot = {
      platform: 'Medi Vault — Unified Digital Health Records',
      projectId: process.env.GCP_PROJECT_ID || 'medi-vault-2026',
      syncedAt: new Date().toISOString(),
      collections,
    };

    const jsonStr = JSON.stringify(snapshot, null, 2);
    fs.writeFileSync(VAULT_FILE, jsonStr, 'utf8');

    // Build clean human-readable directories (no password hashes) for Google Cloud Console viewing
    const usersById = new Map((collections.User || []).map((u) => [String(u._id), u]));

    const patientsDirectory = (collections.PatientProfile || []).map((p) => {
      const u = usersById.get(String(p.user)) || {};
      return {
        patientId: p.patientId,
        fullName: u.name || '',
        email: u.email || '',
        phone: u.phone || '',
        gender: p.gender || '',
        bloodGroup: p.bloodGroup || '',
        dateOfBirth: p.dateOfBirth || null,
        registeredAt: p.createdAt || u.createdAt || null,
      };
    });

    const doctorsDirectory = (collections.DoctorProfile || []).map((d) => {
      const u = usersById.get(String(d.user)) || {};
      return {
        doctorId: d.doctorId,
        fullName: u.name || '',
        email: u.email || '',
        phone: u.phone || '',
        specialization: d.specialization || '',
        qualifications: d.qualifications || '',
        registrationNumber: d.registrationNumber || '',
        clinicName: d.clinicName || '',
        verificationStatus: d.verificationStatus || 'pending',
        registeredAt: d.createdAt || u.createdAt || null,
      };
    });

    const summary = {
      platform: 'Medi Vault',
      updatedAt: snapshot.syncedAt,
      counts: {
        users: (collections.User || []).length,
        patients: patientsDirectory.length,
        doctors: doctorsDirectory.length,
        consultations: (collections.Consultation || []).length,
        prescriptions: (collections.Prescription || []).length,
        labReports: (collections.LabReport || []).length,
        vitals: (collections.HealthMeasurement || []).length,
        appointments: (collections.Appointment || []).length,
      },
    };

    // Upload silently to Google Cloud Storage (gs://medi-vault-2026-records)
    await Promise.all([
      uploadBufferToGCS(Buffer.from(jsonStr, 'utf8'), GCS_VAULT_OBJECT, 'application/json'),
      uploadBufferToGCS(Buffer.from(JSON.stringify(patientsDirectory, null, 2), 'utf8'), GCS_PATIENTS_DIR, 'application/json'),
      uploadBufferToGCS(Buffer.from(JSON.stringify(doctorsDirectory, null, 2), 'utf8'), GCS_DOCTORS_DIR, 'application/json'),
      uploadBufferToGCS(Buffer.from(JSON.stringify(summary, null, 2), 'utf8'), GCS_SUMMARY_OBJ, 'application/json'),
    ]);
  } catch (err) {
    console.warn('[AutoSync] Could not write persistent vault:', err.message);
  } finally {
    isSyncing = false;
  }
};

export const scheduleVaultSync = () => {
  if (isRestoring) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncVaultNow().catch(() => {});
  }, 800);
};

/**
 * Restore saved Users (including login email & bcrypt passwords), Patients, Doctors,
 * and clinical records from local vault or Google Cloud Storage on server startup.
 */
export const hydrateVaultFromPersistence = async () => {
  if (mongoose.connection.readyState !== 1) return 0;
  isRestoring = true;

  try {
    let snapshot = null;

    if (fs.existsSync(VAULT_FILE)) {
      snapshot = JSON.parse(fs.readFileSync(VAULT_FILE, 'utf8'));
      console.log(`[Vault] Found local persistent database snapshot (${snapshot.syncedAt || 'saved'}).`);
    } else {
      snapshot = await downloadJsonFromGCS(GCS_VAULT_OBJECT);
      if (snapshot?.collections) {
        console.log(`[Vault] Downloaded persistent database snapshot from Google Cloud Storage.`);
      }
    }

    if (!snapshot?.collections?.User || snapshot.collections.User.length === 0) {
      return 0;
    }

    let restoredCount = 0;
    for (const [modelName, docs] of Object.entries(snapshot.collections)) {
      if (!Array.isArray(docs) || docs.length === 0) continue;
      if (!mongoose.modelNames().includes(modelName)) continue;

      const Model = mongoose.model(modelName);
      for (const rawDoc of docs) {
        const cleanDoc = reviveMongoTypes(rawDoc);
        if (cleanDoc._id) {
          await Model.collection.replaceOne({ _id: cleanDoc._id }, cleanDoc, { upsert: true });
          restoredCount++;
        }
      }
    }

    console.log(
      `[Vault] Restored ${snapshot.collections.User.length} user accounts & ${restoredCount} total records (logins & passwords preserved).`
    );
    return snapshot.collections.User.length;
  } catch (err) {
    console.warn('[Vault] Restore skipped:', err.message);
    return 0;
  } finally {
    isRestoring = false;
  }
};

// Register global Mongoose auto-sync plugin so EVERY create/update/delete persists automatically
const autoSyncPlugin = (schema) => {
  schema.post('save', () => scheduleVaultSync());
  schema.post('findOneAndUpdate', () => scheduleVaultSync());
  schema.post('updateOne', () => scheduleVaultSync());
  schema.post('findOneAndDelete', () => scheduleVaultSync());
  schema.post('deleteOne', () => scheduleVaultSync());
};

mongoose.plugin(autoSyncPlugin);
