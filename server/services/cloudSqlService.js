import mongoose from 'mongoose';
import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import Allergy from '../models/Allergy.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import LabReport from '../models/LabReport.js';
import AuditLog from '../models/AuditLog.js';

/**
 * Google Cloud SQL (MySQL 8.4) Synchronization & Persistence Service
 * Mirrors and persists all MediVault patients, doctors, clinical records, and audit logs
 * into Google Cloud SQL relational tables (mv_users, mv_patients, mv_doctors, mv_consultations, etc.).
 */

let pool = null;
let cloudSqlState = {
  enabled: false,
  connected: false,
  driverInstalled: false,
  status: 'Standby (Configure CLOUD_SQL_HOST & credentials in server/.env)',
  host: null,
  database: null,
  instance: null,
  lastSyncAt: null,
  error: null,
};

const getConfig = () => {
  const host = (process.env.CLOUD_SQL_HOST || '').trim();
  const user = (process.env.CLOUD_SQL_USER || '').trim();
  const password = process.env.CLOUD_SQL_PASSWORD || '';
  const database = (process.env.CLOUD_SQL_DATABASE || 'medivault').trim();
  const port = Number(process.env.CLOUD_SQL_PORT || 3306);
  const instanceConnectionName = (process.env.CLOUD_SQL_INSTANCE || '').trim();
  const isCloudRunSocket = Boolean(process.env.K_SERVICE && instanceConnectionName);

  return {
    enabled: process.env.CLOUD_SQL_ENABLED !== 'false' && Boolean((host || isCloudRunSocket) && user),
    host,
    port,
    user,
    password,
    database,
    instanceConnectionName,
    isCloudRunSocket,
  };
};

const CREATE_TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS mv_users (
    mongo_id VARCHAR(48) PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    phone VARCHAR(60) DEFAULT '',
    role VARCHAR(32) NOT NULL,
    account_status VARCHAR(32) DEFAULT 'active',
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_patients (
    patient_id VARCHAR(40) PRIMARY KEY,
    mongo_id VARCHAR(48) NOT NULL UNIQUE,
    user_mongo_id VARCHAR(48) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(190) NOT NULL,
    phone VARCHAR(60) DEFAULT '',
    gender VARCHAR(40) DEFAULT '',
    blood_group VARCHAR(16) DEFAULT '',
    date_of_birth VARCHAR(40) DEFAULT '',
    profile_completion INT DEFAULT 0,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_doctors (
    doctor_id VARCHAR(40) PRIMARY KEY,
    mongo_id VARCHAR(48) NOT NULL UNIQUE,
    user_mongo_id VARCHAR(48) NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    email VARCHAR(190) NOT NULL,
    specialization VARCHAR(120) DEFAULT '',
    registration_number VARCHAR(120) DEFAULT '',
    clinic_name VARCHAR(160) DEFAULT '',
    verification_status VARCHAR(32) DEFAULT 'pending',
    experience_years INT DEFAULT 0,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_consultations (
    consultation_id VARCHAR(40) PRIMARY KEY,
    mongo_id VARCHAR(48) NOT NULL UNIQUE,
    patient_mongo_id VARCHAR(48) NOT NULL,
    doctor_mongo_id VARCHAR(48) NOT NULL,
    visit_type VARCHAR(60) DEFAULT '',
    chief_complaint TEXT,
    assessment TEXT,
    treatment_plan TEXT,
    status VARCHAR(32) DEFAULT 'completed',
    visit_date DATETIME,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_prescriptions (
    prescription_id VARCHAR(40) PRIMARY KEY,
    mongo_id VARCHAR(48) NOT NULL UNIQUE,
    patient_mongo_id VARCHAR(48) NOT NULL,
    doctor_mongo_id VARCHAR(48) NOT NULL,
    diagnosis_name VARCHAR(255) DEFAULT '',
    status VARCHAR(32) DEFAULT 'Active',
    medicines_summary TEXT,
    prescription_date DATETIME,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_allergies (
    mongo_id VARCHAR(48) PRIMARY KEY,
    patient_mongo_id VARCHAR(48) NOT NULL,
    allergy_name VARCHAR(160) NOT NULL,
    allergy_type VARCHAR(60) DEFAULT '',
    reaction VARCHAR(255) DEFAULT '',
    severity VARCHAR(32) DEFAULT 'Moderate',
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_vitals (
    mongo_id VARCHAR(48) PRIMARY KEY,
    patient_mongo_id VARCHAR(48) NOT NULL,
    bp_systolic INT NULL,
    bp_diastolic INT NULL,
    heart_rate INT NULL,
    weight_kg DECIMAL(6,2) NULL,
    bmi DECIMAL(5,2) NULL,
    oxygen_saturation DECIMAL(5,2) NULL,
    blood_glucose DECIMAL(6,2) NULL,
    recorded_at DATETIME,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_lab_reports (
    report_id VARCHAR(40) PRIMARY KEY,
    mongo_id VARCHAR(48) NOT NULL UNIQUE,
    patient_mongo_id VARCHAR(48) NOT NULL,
    report_name VARCHAR(200) NOT NULL,
    test_type VARCHAR(80) DEFAULT '',
    laboratory VARCHAR(160) DEFAULT '',
    result_summary TEXT,
    test_date DATETIME,
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,

  `CREATE TABLE IF NOT EXISTS mv_audit_logs (
    mongo_id VARCHAR(48) PRIMARY KEY,
    actor_name VARCHAR(160) DEFAULT '',
    actor_role VARCHAR(32) DEFAULT '',
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(80) DEFAULT '',
    target_id VARCHAR(80) DEFAULT '',
    purpose TEXT,
    ip_address VARCHAR(64) DEFAULT '',
    raw_json LONGTEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;`,
];

export const initCloudSQL = async () => {
  const cfg = getConfig();
  cloudSqlState.host = cfg.host || null;
  cloudSqlState.database = cfg.database;
  cloudSqlState.instance = cfg.instanceConnectionName || 'medi-vault-2026:us-east1:free-trial-first-project';

  let mysql;
  try {
    mysql = await import('mysql2/promise');
    cloudSqlState.driverInstalled = true;
  } catch (err) {
    cloudSqlState.driverInstalled = false;
    cloudSqlState.enabled = false;
    cloudSqlState.connected = false;
    cloudSqlState.status = 'Driver pending (Run npm install mysql2 in server/)';
    return false;
  }

  if (!cfg.enabled) {
    cloudSqlState.enabled = false;
    cloudSqlState.connected = false;
    cloudSqlState.status = 'Standby (Set CLOUD_SQL_HOST, CLOUD_SQL_USER & CLOUD_SQL_PASSWORD in server/.env)';
    return false;
  }

  try {
    const connBase = cfg.isCloudRunSocket
      ? {
          socketPath: `/cloudsql/${cfg.instanceConnectionName}`,
          user: cfg.user,
          password: cfg.password,
        }
      : {
          host: cfg.host,
          port: cfg.port,
          user: cfg.user,
          password: cfg.password,
          connectTimeout: 8000,
          ...(process.env.CLOUD_SQL_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
        };

    // Ensure target database exists before opening main pool
    const bootstrapConn = await mysql.createConnection(connBase);
    await bootstrapConn.query(`CREATE DATABASE IF NOT EXISTS \`${cfg.database.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
    await bootstrapConn.end();

    pool = mysql.createPool({
      ...connBase,
      database: cfg.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    for (const ddl of CREATE_TABLES_SQL) {
      await pool.query(ddl);
    }

    cloudSqlState.enabled = true;
    cloudSqlState.connected = true;
    cloudSqlState.error = null;
    cloudSqlState.status = `Connected to Cloud SQL (${cfg.database} @ ${cfg.isCloudRunSocket ? cfg.instanceConnectionName : cfg.host})`;
    console.log(`[Cloud SQL] Connected to Google Cloud SQL MySQL (${cfg.database}) and verified 9 relational tables.`);
    return true;
  } catch (err) {
    pool = null;
    cloudSqlState.enabled = true;
    cloudSqlState.connected = false;
    cloudSqlState.error = err.message;
    cloudSqlState.status = `Connection Error (${err.message})`;
    console.warn(`[Cloud SQL] Connection failed (continuing with local DB): ${err.message}`);
    return false;
  }
};

const safeQuery = async (sql, params) => {
  if (!pool) return null;
  try {
    const [result] = await pool.query(sql, params);
    cloudSqlState.lastSyncAt = new Date().toISOString();
    return result;
  } catch (err) {
    console.warn('[Cloud SQL Sync Error]:', err.message);
    return null;
  }
};

export const syncUserDoc = async (userDoc) => {
  if (!pool || !userDoc) return;
  const plain = typeof userDoc.toObject === 'function' ? userDoc.toObject() : userDoc;
  await safeQuery(
    `INSERT INTO mv_users (mongo_id, name, email, phone, role, account_status, raw_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       phone = VALUES(phone),
       role = VALUES(role),
       account_status = VALUES(account_status),
       raw_json = VALUES(raw_json)`,
    [
      String(plain._id),
      plain.name || '',
      plain.email || '',
      plain.phone || '',
      plain.role || 'patient',
      plain.accountStatus || 'active',
      JSON.stringify(plain),
      plain.createdAt ? new Date(plain.createdAt) : new Date(),
    ]
  );
};

export const syncPatientDoc = async (patientDoc, userDoc = null) => {
  if (!pool || !patientDoc) return;
  const plain = typeof patientDoc.toObject === 'function' ? patientDoc.toObject() : patientDoc;
  let u = userDoc;
  if (!u && plain.user) {
    u = typeof plain.user === 'object' && plain.user.email ? plain.user : await User.findById(plain.user).lean();
  }
  if (u) await syncUserDoc(u);

  const dobStr = plain.dateOfBirth ? new Date(plain.dateOfBirth).toISOString().split('T')[0] : '';
  await safeQuery(
    `INSERT INTO mv_patients (patient_id, mongo_id, user_mongo_id, full_name, email, phone, gender, blood_group, date_of_birth, profile_completion, raw_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       full_name = VALUES(full_name),
       email = VALUES(email),
       phone = VALUES(phone),
       gender = VALUES(gender),
       blood_group = VALUES(blood_group),
       date_of_birth = VALUES(date_of_birth),
       profile_completion = VALUES(profile_completion),
       raw_json = VALUES(raw_json)`,
    [
      plain.patientId,
      String(plain._id),
      String(u?._id || plain.user?._id || plain.user),
      u?.name || '',
      u?.email || '',
      u?.phone || '',
      plain.gender || '',
      plain.bloodGroup || '',
      dobStr,
      Number(plain.profileCompletion || 0),
      JSON.stringify(plain),
      plain.createdAt ? new Date(plain.createdAt) : new Date(),
    ]
  );
};

export const syncDoctorDoc = async (doctorDoc, userDoc = null) => {
  if (!pool || !doctorDoc) return;
  const plain = typeof doctorDoc.toObject === 'function' ? doctorDoc.toObject() : doctorDoc;
  let u = userDoc;
  if (!u && plain.user) {
    u = typeof plain.user === 'object' && plain.user.email ? plain.user : await User.findById(plain.user).lean();
  }
  if (u) await syncUserDoc(u);

  await safeQuery(
    `INSERT INTO mv_doctors (doctor_id, mongo_id, user_mongo_id, full_name, email, specialization, registration_number, clinic_name, verification_status, experience_years, raw_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       full_name = VALUES(full_name),
       specialization = VALUES(specialization),
       registration_number = VALUES(registration_number),
       clinic_name = VALUES(clinic_name),
       verification_status = VALUES(verification_status),
       experience_years = VALUES(experience_years),
       raw_json = VALUES(raw_json)`,
    [
      plain.doctorId,
      String(plain._id),
      String(u?._id || plain.user?._id || plain.user),
      u?.name || '',
      u?.email || '',
      plain.specialization || '',
      plain.registrationNumber || '',
      plain.clinicName || '',
      plain.verificationStatus || 'pending',
      Number(plain.experience || plain.experienceYears || 0),
      JSON.stringify(plain),
      plain.createdAt ? new Date(plain.createdAt) : new Date(),
    ]
  );
};

export const syncConsultationDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  await safeQuery(
    `INSERT INTO mv_consultations (consultation_id, mongo_id, patient_mongo_id, doctor_mongo_id, visit_type, chief_complaint, assessment, treatment_plan, status, visit_date, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       visit_type = VALUES(visit_type),
       chief_complaint = VALUES(chief_complaint),
       assessment = VALUES(assessment),
       treatment_plan = VALUES(treatment_plan),
       status = VALUES(status),
       raw_json = VALUES(raw_json)`,
    [
      plain.consultationId,
      String(plain._id),
      String(plain.patient?._id || plain.patient),
      String(plain.doctor?._id || plain.doctor),
      plain.visitType || '',
      plain.chiefComplaint || '',
      plain.notes?.assessment || '',
      plain.notes?.treatmentPlan || '',
      plain.status || 'completed',
      plain.date ? new Date(plain.date) : new Date(),
      JSON.stringify(plain),
    ]
  );
};

export const syncPrescriptionDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  const medsSummary = (plain.medicines || []).map((m) => `${m.name} ${m.dosage || ''} (${m.frequency || ''})`).join('; ');
  await safeQuery(
    `INSERT INTO mv_prescriptions (prescription_id, mongo_id, patient_mongo_id, doctor_mongo_id, diagnosis_name, status, medicines_summary, prescription_date, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       diagnosis_name = VALUES(diagnosis_name),
       status = VALUES(status),
       medicines_summary = VALUES(medicines_summary),
       raw_json = VALUES(raw_json)`,
    [
      plain.prescriptionId,
      String(plain._id),
      String(plain.patient?._id || plain.patient),
      String(plain.doctor?._id || plain.doctor),
      plain.diagnosisName || '',
      plain.status || 'Active',
      medsSummary,
      plain.prescriptionDate ? new Date(plain.prescriptionDate) : new Date(),
      JSON.stringify(plain),
    ]
  );
};

export const syncAllergyDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  await safeQuery(
    `INSERT INTO mv_allergies (mongo_id, patient_mongo_id, allergy_name, allergy_type, reaction, severity, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       allergy_name = VALUES(allergy_name),
       reaction = VALUES(reaction),
       severity = VALUES(severity),
       raw_json = VALUES(raw_json)`,
    [
      String(plain._id),
      String(plain.patient?._id || plain.patient),
      plain.allergyName || '',
      plain.allergyType || '',
      plain.reaction || '',
      plain.severity || 'Moderate',
      JSON.stringify(plain),
    ]
  );
};

export const syncVitalDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  await safeQuery(
    `INSERT INTO mv_vitals (mongo_id, patient_mongo_id, bp_systolic, bp_diastolic, heart_rate, weight_kg, bmi, oxygen_saturation, blood_glucose, recorded_at, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       bp_systolic = VALUES(bp_systolic),
       bp_diastolic = VALUES(bp_diastolic),
       heart_rate = VALUES(heart_rate),
       weight_kg = VALUES(weight_kg),
       raw_json = VALUES(raw_json)`,
    [
      String(plain._id),
      String(plain.patient?._id || plain.patient),
      plain.systolicBP ?? plain.bloodPressure?.systolic ?? null,
      plain.diastolicBP ?? plain.bloodPressure?.diastolic ?? null,
      plain.heartRate ?? null,
      plain.weight ?? null,
      plain.bmi ?? null,
      plain.oxygenSaturation ?? null,
      plain.bloodGlucose ?? null,
      plain.date || plain.recordedAt ? new Date(plain.date || plain.recordedAt) : new Date(),
      JSON.stringify(plain),
    ]
  );
};

export const syncLabReportDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  await safeQuery(
    `INSERT INTO mv_lab_reports (report_id, mongo_id, patient_mongo_id, report_name, test_type, laboratory, result_summary, test_date, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       report_name = VALUES(report_name),
       result_summary = VALUES(result_summary),
       raw_json = VALUES(raw_json)`,
    [
      plain.reportId,
      String(plain._id),
      String(plain.patient?._id || plain.patient),
      plain.reportName || '',
      plain.testType || '',
      plain.laboratory || '',
      plain.resultSummary || '',
      plain.testDate ? new Date(plain.testDate) : new Date(),
      JSON.stringify(plain),
    ]
  );
};

export const syncAuditLogDoc = async (doc) => {
  if (!pool || !doc) return;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  await safeQuery(
    `INSERT INTO mv_audit_logs (mongo_id, actor_name, actor_role, action, target_type, target_id, purpose, ip_address, raw_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE purpose = VALUES(purpose)`,
    [
      String(plain._id),
      plain.actorName || '',
      plain.actorRole || '',
      plain.action || '',
      plain.targetType || '',
      String(plain.targetId || ''),
      plain.purpose || '',
      plain.ipAddress || '',
      JSON.stringify(plain),
      plain.createdAt ? new Date(plain.createdAt) : new Date(),
    ]
  );
};

/**
 * Push all current MongoDB collections to Google Cloud SQL (ideal after seeding or initial connect).
 */
export const syncAllToCloudSQL = async () => {
  if (!pool) return { synced: false };

  const [users, patients, doctors, consultations, prescriptions, allergies, vitals, reports, audits] = await Promise.all([
    User.find().lean(),
    PatientProfile.find().lean(),
    DoctorProfile.find().lean(),
    Consultation.find().lean(),
    Prescription.find().lean(),
    Allergy.find().lean(),
    HealthMeasurement.find().lean(),
    LabReport.find().lean(),
    AuditLog.find().sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  for (const u of users) await syncUserDoc(u);
  for (const p of patients) await syncPatientDoc(p);
  for (const d of doctors) await syncDoctorDoc(d);
  for (const c of consultations) await syncConsultationDoc(c);
  for (const rx of prescriptions) await syncPrescriptionDoc(rx);
  for (const al of allergies) await syncAllergyDoc(al);
  for (const v of vitals) await syncVitalDoc(v);
  for (const r of reports) await syncLabReportDoc(r);
  for (const a of audits) await syncAuditLogDoc(a);

  return {
    synced: true,
    counts: {
      users: users.length,
      patients: patients.length,
      doctors: doctors.length,
      consultations: consultations.length,
      prescriptions: prescriptions.length,
    },
  };
};

/**
 * Hydrate persisted records from Google Cloud SQL back into MongoDB (preserves newly registered
 * patients & doctors across In-Memory MongoDB restarts!).
 */
export const hydrateFromCloudSQL = async () => {
  if (!pool) return 0;

  try {
    const [userRows] = await pool.query('SELECT raw_json FROM mv_users WHERE raw_json IS NOT NULL');
    if (!userRows || userRows.length === 0) return 0;

    const reviveDoc = (rawStr) => {
      const obj = JSON.parse(rawStr);
      const idKeys = ['_id', 'user', 'patient', 'doctor', 'orderingDoctor', 'verifiedBy', 'consultationRef', 'consultation', 'actor'];
      for (const k of idKeys) {
        if (obj[k] && typeof obj[k] === 'string' && mongoose.Types.ObjectId.isValid(obj[k])) {
          obj[k] = new mongoose.Types.ObjectId(obj[k]);
        }
      }
      return obj;
    };

    const restoreTable = async (tableName, Model) => {
      const [rows] = await pool.query(`SELECT raw_json FROM ${tableName} WHERE raw_json IS NOT NULL`);
      for (const r of rows) {
        try {
          const doc = reviveDoc(r.raw_json);
          await Model.collection.replaceOne({ _id: doc._id }, doc, { upsert: true });
        } catch (e) {
          // skip duplicate edge cases cleanly
        }
      }
    };

    await restoreTable('mv_users', User);
    await restoreTable('mv_patients', PatientProfile);
    await restoreTable('mv_doctors', DoctorProfile);
    await restoreTable('mv_consultations', Consultation);
    await restoreTable('mv_prescriptions', Prescription);
    await restoreTable('mv_allergies', Allergy);
    await restoreTable('mv_vitals', HealthMeasurement);
    await restoreTable('mv_lab_reports', LabReport);
    await restoreTable('mv_audit_logs', AuditLog);

    console.log(`[Cloud SQL] Hydrated ${userRows.length} users and clinical records from Google Cloud SQL into runtime.`);
    return userRows.length;
  } catch (err) {
    console.warn('[Cloud SQL] Hydration error:', err.message);
    return 0;
  }
};

export const getCloudSqlStatus = async () => {
  let rowCounts = null;
  if (pool && cloudSqlState.connected) {
    try {
      const [[patCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM mv_patients');
      const [[docCount]] = await pool.query('SELECT COUNT(*) AS cnt FROM mv_doctors');
      rowCounts = {
        patients: patCount?.cnt || 0,
        doctors: docCount?.cnt || 0,
      };
    } catch (e) {
      // ignore count error
    }
  }
  return {
    ...cloudSqlState,
    rowCounts,
  };
};
