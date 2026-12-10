import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import MedicalHistory from '../models/MedicalHistory.js';
import MedicalCondition from '../models/MedicalCondition.js';
import Allergy from '../models/Allergy.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import LabReport from '../models/LabReport.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import MedicalDocument from '../models/MedicalDocument.js';
import Appointment from '../models/Appointment.js';
import DoctorAccessRequest from '../models/DoctorAccessRequest.js';
import AccessPermission from '../models/AccessPermission.js';
import Notification from '../models/Notification.js';
import AuditLog from '../models/AuditLog.js';
import { connectDB, closeDB } from '../config/db.js';

export const seedDatabase = async () => {
  try {
    console.log('[Seeder] Clearing existing data...');
    await Promise.all([
      User.deleteMany({}),
      PatientProfile.deleteMany({}),
      DoctorProfile.deleteMany({}),
      MedicalHistory.deleteMany({}),
      MedicalCondition.deleteMany({}),
      Allergy.deleteMany({}),
      Consultation.deleteMany({}),
      Prescription.deleteMany({}),
      LabReport.deleteMany({}),
      HealthMeasurement.deleteMany({}),
      MedicalDocument.deleteMany({}),
      Appointment.deleteMany({}),
      DoctorAccessRequest.deleteMany({}),
      AccessPermission.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
    ]);

    console.log('[Seeder] Seeding Admin...');
    const adminUser = await User.create({
      name: 'System Administrator',
      email: 'admin@medivault.io',
      phone: '+1 (555) 019-2831',
      password: 'Password123!',
      role: 'admin',
      accountStatus: 'active',
      isEmailVerified: true,
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
    });

    console.log('[Seeder] Seeding Doctors...');
    const doctorUsersData = [
      {
        name: 'Dr. Sarah Jenkins',
        email: 'sarah.jenkins@medivault.io',
        phone: '+1 (555) 234-5671',
        password: 'Password123!',
        role: 'doctor',
        avatar: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&q=80&w=200',
        docData: {
          doctorId: 'MV-DOC-2026-0001',
          specialization: 'Cardiology',
          qualifications: 'MD, FACC - Harvard Medical School',
          registrationNumber: 'MED-REG-CA-89234',
          experience: 14,
          clinicName: 'Metropolitan Heart & Vascular Institute',
          consultationAddress: '450 Lexington Ave, Suite 900, New York, NY',
          verificationStatus: 'verified',
          consultationFee: 180,
          bio: 'Board-certified cardiologist specializing in preventive cardiology, hypertension management, and cardiovascular risk reduction.',
        },
      },
      {
        name: 'Dr. Marcus Vance',
        email: 'marcus.vance@medivault.io',
        phone: '+1 (555) 345-6782',
        password: 'Password123!',
        role: 'doctor',
        avatar: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&q=80&w=200',
        docData: {
          doctorId: 'MV-DOC-2026-0002',
          specialization: 'Endocrinology & Diabetology',
          qualifications: 'MBBS, MD - Johns Hopkins University',
          registrationNumber: 'MED-REG-NY-44129',
          experience: 11,
          clinicName: 'Vance Endocrine & Diabetes Center',
          consultationAddress: '720 5th Avenue, Suite 300, New York, NY',
          verificationStatus: 'verified',
          consultationFee: 150,
          bio: 'Specialist in metabolic wellness, Type 2 diabetes prevention, continuous glucose monitoring, and thyroid conditions.',
        },
      },
      {
        name: 'Dr. Elena Rostova',
        email: 'elena.rostova@medivault.io',
        phone: '+1 (555) 456-7893',
        password: 'Password123!',
        role: 'doctor',
        avatar: 'https://images.unsplash.com/photo-1594824813576-9d33b49e491c?auto=format&fit=crop&q=80&w=200',
        docData: {
          doctorId: 'MV-DOC-2026-0003',
          specialization: 'Pulmonology & Respiratory Care',
          qualifications: 'MD, FCCP - Stanford University',
          registrationNumber: 'MED-REG-SF-77810',
          experience: 8,
          clinicName: 'Bay Area Respiratory Health Clinic',
          consultationAddress: '100 Medical Center Drive, San Francisco, CA',
          verificationStatus: 'pending', // Unverified demo doctor to test verification workflow!
          consultationFee: 140,
          bio: 'Pulmonologist focused on adult asthma management, COPD, sleep disorders, and long-term pulmonary rehabilitation.',
        },
      },
    ];

    const doctors = [];
    for (const d of doctorUsersData) {
      const u = await User.create({
        name: d.name,
        email: d.email,
        phone: d.phone,
        password: d.password,
        role: d.role,
        accountStatus: 'active',
        isEmailVerified: true,
        avatar: d.avatar,
      });

      const docProfile = await DoctorProfile.create({
        user: u._id,
        ...d.docData,
      });
      doctors.push({ user: u, profile: docProfile });
    }

    console.log('[Seeder] Seeding 5 Patients...');
    const patientUsersData = [
      {
        name: 'Eleanor Sterling',
        email: 'patient@medivault.io', // Primary Demo Patient
        phone: '+1 (555) 789-1001',
        password: 'Password123!',
        avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=200',
        patData: {
          patientId: 'MV-PAT-2026-0001',
          dateOfBirth: new Date('1988-04-12'),
          gender: 'Female',
          bloodGroup: 'A+',
          address: { street: '742 Evergreen Terrace', city: 'Springfield', state: 'IL', postalCode: '62704', country: 'USA' },
          emergencyContact: { name: 'David Sterling', relationship: 'Spouse', phone: '+1 (555) 789-1002' },
          profileCompletion: 95,
        },
      },
      {
        name: 'James Thornton',
        email: 'james.thornton@example.com',
        phone: '+1 (555) 890-2002',
        password: 'Password123!',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=200',
        patData: {
          patientId: 'MV-PAT-2026-0002',
          dateOfBirth: new Date('1975-09-24'),
          gender: 'Male',
          bloodGroup: 'O+',
          address: { street: '128 Beacon Street', city: 'Boston', state: 'MA', postalCode: '02116', country: 'USA' },
          emergencyContact: { name: 'Claire Thornton', relationship: 'Sister', phone: '+1 (555) 890-2003' },
          profileCompletion: 85,
        },
      },
      {
        name: 'Amina Al-Mansoor',
        email: 'amina.mansoor@example.com',
        phone: '+1 (555) 901-3003',
        password: 'Password123!',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=200',
        patData: {
          patientId: 'MV-PAT-2026-0003',
          dateOfBirth: new Date('1994-01-18'),
          gender: 'Female',
          bloodGroup: 'B+',
          address: { street: '512 Michigan Ave', city: 'Chicago', state: 'IL', postalCode: '60611', country: 'USA' },
          emergencyContact: { name: 'Tariq Al-Mansoor', relationship: 'Father', phone: '+1 (555) 901-3004' },
          profileCompletion: 90,
        },
      },
      {
        name: 'Robert Chen',
        email: 'robert.chen@example.com',
        phone: '+1 (555) 012-4004',
        password: 'Password123!',
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=200',
        patData: {
          patientId: 'MV-PAT-2026-0004',
          dateOfBirth: new Date('1964-11-05'),
          gender: 'Male',
          bloodGroup: 'AB+',
          address: { street: '99 Mission Bay Blvd', city: 'San Francisco', state: 'CA', postalCode: '94158', country: 'USA' },
          emergencyContact: { name: 'Mei Chen', relationship: 'Spouse', phone: '+1 (555) 012-4005' },
          profileCompletion: 88,
        },
      },
      {
        name: 'Sofia Martinez',
        email: 'sofia.martinez@example.com',
        phone: '+1 (555) 123-5005',
        password: 'Password123!',
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=200',
        patData: {
          patientId: 'MV-PAT-2026-0005',
          dateOfBirth: new Date('2001-07-30'),
          gender: 'Female',
          bloodGroup: 'O-',
          address: { street: '304 Ocean Drive', city: 'Miami', state: 'FL', postalCode: '33139', country: 'USA' },
          emergencyContact: { name: 'Carlos Martinez', relationship: 'Brother', phone: '+1 (555) 123-5006' },
          profileCompletion: 80,
        },
      },
    ];

    const patients = [];
    for (const p of patientUsersData) {
      const u = await User.create({
        name: p.name,
        email: p.email,
        phone: p.phone,
        password: p.password,
        role: 'patient',
        accountStatus: 'active',
        isEmailVerified: true,
        avatar: p.avatar,
      });

      const patProfile = await PatientProfile.create({
        user: u._id,
        ...p.patData,
      });
      patients.push({ user: u, profile: patProfile });
    }

    const primaryPatient = patients[0]; // Eleanor Sterling

    console.log('[Seeder] Seeding Eleanor Sterling Medical History & Conditions...');
    await MedicalHistory.create({
      patient: primaryPatient.profile._id,
      pastDiseases: [
        {
          diseaseName: 'Acute Bronchitis',
          diagnosis: 'Acute bacterial bronchitis following viral upper respiratory infection',
          diagnosisDate: new Date('2023-02-10'),
          startDate: new Date('2023-02-08'),
          endDate: new Date('2023-02-24'),
          severity: 'Moderate',
          treatment: 'Azithromycin course, bronchodilator inhaler, hydration',
          doctor: 'Dr. Michael Hayes',
          hospitalOrClinic: 'Lakeside Urgent Care',
          outcome: 'Resolved',
          recoveryStatus: 'Fully Recovered',
          notes: 'Clear chest x-ray at follow-up. No persistent wheezing.',
        },
        {
          diseaseName: 'Gastroenteritis',
          diagnosis: 'Infectious foodborne gastroenteritis',
          diagnosisDate: new Date('2021-08-14'),
          startDate: new Date('2021-08-14'),
          endDate: new Date('2021-08-19'),
          severity: 'Mild',
          treatment: 'Oral rehydration salts, antiemetics, bland diet',
          doctor: 'Dr. Sarah Jenkins',
          hospitalOrClinic: 'Metropolitan Heart & Vascular Institute',
          outcome: 'Resolved',
          recoveryStatus: 'Fully Recovered',
          notes: 'Resolved without complication within 5 days.',
        },
      ],
      surgeries: [
        {
          surgeryName: 'Laparoscopic Appendectomy',
          date: new Date('2019-06-14'),
          hospital: 'Northwestern Memorial Hospital',
          surgeon: 'Dr. Alan Vance, MD, FACS',
          reason: 'Acute uncomplicated appendicitis',
          outcome: 'Successful',
          complications: 'None',
          notes: 'Standard 3-port laparoscopic procedure. Discharge post-op day 1 without adverse events.',
        },
      ],
      hospitalizations: [
        {
          hospital: 'Northwestern Memorial Hospital',
          admissionDate: new Date('2019-06-13'),
          dischargeDate: new Date('2019-06-15'),
          reason: 'Acute lower right quadrant abdominal pain',
          diagnosis: 'Acute Appendicitis',
          treatment: 'IV fluids, laparoscopic appendectomy, post-operative analgesia',
          dischargeSummary: 'Patient tolerated surgery well. Surgical site clean. Discharged in stable condition.',
          attendingDoctor: 'Dr. Alan Vance',
          notes: 'Pathology confirmed acute focal appendicitis without perforation.',
        },
      ],
      vaccinations: [
        {
          vaccineName: 'COVID-19 mRNA (Bivalent Booster)',
          dose: 'Booster Dose',
          date: new Date('2024-10-15'),
          provider: 'CVS Pharmacy #4821',
          batchNumber: 'FL-99214',
          notes: 'Administered in left deltoid. No acute reaction.',
        },
        {
          vaccineName: 'Influenza Quadrivalent',
          dose: 'Annual Dose',
          date: new Date('2025-10-02'),
          provider: 'Walgreens Health Suite',
          batchNumber: 'INF-2025-09',
          notes: 'Seasonal immunization.',
        },
        {
          vaccineName: 'Tdap (Tetanus, Diphtheria, Pertussis)',
          dose: 'Decennial Booster',
          date: new Date('2020-03-12'),
          provider: 'Springfield Family Practice',
          batchNumber: 'TD-40192',
          nextDueDate: new Date('2030-03-12'),
          notes: 'Routine decennial booster.',
        },
      ],
      familyHistory: [
        { relationship: 'Mother', disease: 'Essential Hypertension', ageAtDiagnosis: 52, notes: 'Controlled with ACE inhibitors.' },
        { relationship: 'Maternal Grandmother', disease: 'Type 2 Diabetes', ageAtDiagnosis: 61, notes: 'Diet and oral hypoglycemics.' },
        { relationship: 'Father', disease: 'Hypercholesterolemia', ageAtDiagnosis: 48, notes: 'Maintained on Atorvastatin.' },
      ],
      notes: 'Active health records maintained on MediVault since 2024.',
    });

    console.log('[Seeder] Seeding Active Medical Conditions & Allergies...');
    await MedicalCondition.create([
      {
        patient: primaryPatient.profile._id,
        conditionName: 'Stage 1 Essential Hypertension',
        description: 'Persistent mild blood pressure elevation managed with lifestyle modifications and low-dose Lisinopril.',
        diagnosisDate: new Date('2024-05-18'),
        status: 'Active',
        severity: 'Mild',
        treatingDoctor: doctors[0].profile._id,
        treatingDoctorName: 'Dr. Sarah Jenkins',
        treatmentPlan: 'Lisinopril 10mg daily, low-sodium DASH dietary regimen, 30 min daily aerobic exercise.',
        followUpDate: new Date('2026-12-15'),
        notes: 'Systolic pressures averaging 128-132 mmHg over home monitoring.',
      },
      {
        patient: primaryPatient.profile._id,
        conditionName: 'Mild Exercise-Induced Asthma',
        description: 'Intermittent bronchospasm triggered by cold air and intense cardiovascular exertion.',
        diagnosisDate: new Date('2023-11-04'),
        status: 'Controlled',
        severity: 'Mild',
        treatingDoctor: doctors[2].profile._id,
        treatingDoctorName: 'Dr. Elena Rostova',
        treatmentPlan: 'Albuterol inhaler 2 puffs 15 minutes before strenuous exertion as needed.',
        notes: 'Well controlled. Infrequent reliance on rescue inhaler.',
      },
    ]);

    await Allergy.create([
      {
        patient: primaryPatient.profile._id,
        allergyName: 'Penicillin (Amoxicillin)',
        allergyType: 'Medication',
        reaction: 'Diffuse maculopapular rash, pruritus, facial flushing',
        severity: 'Severe',
        dateIdentified: new Date('2015-04-20'),
        identifiedBy: 'Emergency Physician Dr. K. Miller',
        notes: 'Avoid all penicillin-class beta-lactam antibiotics. Recommend cephalosporin alternatives with caution.',
      },
      {
        patient: primaryPatient.profile._id,
        allergyName: 'Tree Nuts (Walnuts, Pecans)',
        allergyType: 'Food',
        reaction: 'Oral tingling, mild lip edema, gastrointestinal distress',
        severity: 'Moderate',
        dateIdentified: new Date('2017-09-11'),
        identifiedBy: 'Allergist Dr. Lisa Ray',
        notes: 'Patient carries prescribed Epinephrine auto-injector during travel.',
      },
    ]);

    console.log('[Seeder] Seeding Consultations & Prescriptions...');
    const con1 = await Consultation.create({
      consultationId: 'MV-CON-2026-0001',
      patient: primaryPatient.profile._id,
      doctor: doctors[0].profile._id,
      date: new Date('2026-09-14T10:30:00Z'),
      visitType: 'In-person',
      chiefComplaint: 'Quarterly cardiovascular review and blood pressure medication titration',
      symptoms: 'Occasional mild evening fatigue, no chest pain, no palpitations, no orthopnea',
      symptomDuration: '2 weeks',
      medicalHistoryReviewed: true,
      allergiesReviewed: true,
      currentMedicinesReviewed: true,
      observations: {
        generalObservations: 'Well-appearing female in no acute distress. Alert, oriented x 4.',
        examinationFindings: 'Regular rate and rhythm. S1/S2 normal without murmurs or gallops. Lungs clear to auscultation bilaterally. No peripheral pedal edema.',
        vitals: {
          temperature: 98.4,
          systolicBP: 126,
          diastolicBP: 82,
          heartRate: 72,
          respiratoryRate: 16,
          oxygenSaturation: 99,
          height: 168,
          weight: 64,
          bmi: 22.7,
        },
      },
      diagnoses: [
        {
          name: 'Essential Hypertension',
          code: 'I10',
          description: 'Blood pressure is well controlled under current regimen.',
          severity: 'Mild',
          type: 'Primary',
          status: 'Confirmed',
        },
      ],
      notes: {
        clinicalNotes: 'Blood pressure is responsive to Lisinopril 10mg. Renal function panels and electrolytes remain within normal range.',
        assessment: 'Well-controlled Stage 1 Hypertension with excellent lifestyle adherence.',
        treatmentPlan: 'Maintain Lisinopril 10mg daily. Continue daily 30-min walking routine.',
        advice: 'Continue recording weekly blood pressure logs on MediVault mobile portal.',
        precautions: 'Seek prompt evaluation if persistent dizziness upon standing occurs.',
        lifestyleRecommendations: 'Maintain sodium consumption below 2,000 mg/day.',
        dietaryRecommendations: 'DASH diet with high potassium rich foods (leafy greens, bananas).',
        warningSigns: 'Sudden severe headache, visual changes, or chest discomfort.',
        followUpInstructions: 'Revisit clinic in 6 months or sooner if readings exceed 140/90 mmHg.',
      },
      reportsRecommended: ['Basic Metabolic Panel', 'Lipid Panel'],
      followUpDate: new Date('2027-03-14'),
      status: 'completed',
    });

    const rx1 = await Prescription.create({
      prescriptionId: 'MV-RX-2026-0001',
      patient: primaryPatient.profile._id,
      doctor: doctors[0].profile._id,
      consultation: con1._id,
      prescriptionDate: new Date('2026-09-14'),
      diagnosisName: 'Essential Hypertension',
      medicines: [
        {
          name: 'Lisinopril',
          brandName: 'Prinivil',
          genericName: 'Lisinopril',
          strength: '10 mg',
          dosage: '10 mg',
          dosageForm: 'Tablet',
          frequency: 'Once daily',
          route: 'Oral',
          duration: '90 days',
          quantity: 90,
          timing: 'After meals',
          instructions: 'Take 1 tablet every morning with water.',
          foodInstructions: 'May be taken with or without food.',
          startDate: new Date('2026-09-14'),
          endDate: new Date('2026-12-14'),
          refills: 3,
          status: 'Active',
        },
        {
          name: 'Coenzyme Q10',
          brandName: 'CoQ10 Cardiovascular Support',
          genericName: 'Ubiquinone',
          strength: '100 mg',
          dosage: '100 mg',
          dosageForm: 'Capsule',
          frequency: 'Once daily',
          route: 'Oral',
          duration: '90 days',
          quantity: 90,
          timing: 'With meals',
          instructions: 'Take with morning breakfast.',
          foodInstructions: 'Fat-containing meal enhances absorption.',
          startDate: new Date('2026-09-14'),
          endDate: new Date('2026-12-14'),
          refills: 2,
          status: 'Active',
        },
      ],
      generalInstructions: 'Monitor home blood pressure 3 times weekly. Refills available through authorized pharmacy.',
      status: 'Active',
    });

    con1.prescriptions.push(rx1._id);
    await con1.save();

    console.log('[Seeder] Seeding Lab Reports...');
    await LabReport.create([
      {
        reportId: 'MV-REP-2026-0001',
        patient: primaryPatient.profile._id,
        orderingDoctor: doctors[0].profile._id,
        doctorName: 'Dr. Sarah Jenkins',
        reportName: 'Comprehensive Metabolic Panel (CMP)',
        testType: 'Blood test',
        testDate: new Date('2026-09-18'),
        laboratory: 'Quest Diagnostics Regional Clinical Lab',
        reportFileUrl: '/uploads/sample_cmp_report.pdf',
        fileName: 'Quest_CMP_Report_20260918.pdf',
        fileType: 'application/pdf',
        fileSize: 428000,
        resultSummary: 'Kidney and liver function tests within expected healthy baseline parameters. Serum potassium optimal at 4.2 mmol/L.',
        notes: 'Routine monitoring for Lisinopril therapy.',
        structuredResults: [
          { testName: 'Serum Glucose (Fasting)', value: '88', unit: 'mg/dL', referenceRange: '70 - 99', flag: 'Normal' },
          { testName: 'Blood Urea Nitrogen (BUN)', value: '14', unit: 'mg/dL', referenceRange: '7 - 20', flag: 'Normal' },
          { testName: 'Serum Creatinine', value: '0.82', unit: 'mg/dL', referenceRange: '0.50 - 1.10', flag: 'Normal' },
          { testName: 'Estimated GFR', value: '104', unit: 'mL/min/1.73m²', referenceRange: '> 60', flag: 'Normal' },
          { testName: 'Serum Sodium', value: '140', unit: 'mmol/L', referenceRange: '136 - 145', flag: 'Normal' },
          { testName: 'Serum Potassium', value: '4.2', unit: 'mmol/L', referenceRange: '3.5 - 5.1', flag: 'Normal' },
        ],
        consultationRef: con1._id,
      },
      {
        reportId: 'MV-REP-2026-0002',
        patient: primaryPatient.profile._id,
        orderingDoctor: doctors[0].profile._id,
        doctorName: 'Dr. Sarah Jenkins',
        reportName: 'Complete Lipid & Cholesterol Profile',
        testType: 'Lipid profile',
        testDate: new Date('2026-09-18'),
        laboratory: 'Quest Diagnostics Regional Clinical Lab',
        reportFileUrl: '/uploads/sample_lipid_panel.pdf',
        fileName: 'Quest_LipidPanel_20260918.pdf',
        fileType: 'application/pdf',
        fileSize: 384000,
        resultSummary: 'Total cholesterol 182 mg/dL. HDL protective levels elevated. Triglycerides well within normal target.',
        notes: 'Excellent lipid status.',
        structuredResults: [
          { testName: 'Total Cholesterol', value: '182', unit: 'mg/dL', referenceRange: '< 200', flag: 'Normal' },
          { testName: 'Triglycerides', value: '110', unit: 'mg/dL', referenceRange: '< 150', flag: 'Normal' },
          { testName: 'HDL Cholesterol', value: '64', unit: 'mg/dL', referenceRange: '> 50', flag: 'Normal' },
          { testName: 'LDL Cholesterol (Calculated)', value: '96', unit: 'mg/dL', referenceRange: '< 100', flag: 'Normal' },
        ],
        consultationRef: con1._id,
      },
    ]);

    console.log('[Seeder] Seeding Health Vitals History (for Recharts graphs)...');
    const vitalsData = [
      { date: new Date('2026-06-01'), systolicBP: 138, diastolicBP: 88, heartRate: 78, temperature: 98.6, weight: 66, bmi: 23.4, oxygenSaturation: 98, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-06-15'), systolicBP: 134, diastolicBP: 86, heartRate: 76, temperature: 98.4, weight: 65.5, bmi: 23.2, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-07-01'), systolicBP: 132, diastolicBP: 84, heartRate: 74, temperature: 98.5, weight: 65, bmi: 23.0, oxygenSaturation: 98, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-07-20'), systolicBP: 130, diastolicBP: 84, heartRate: 73, temperature: 98.6, weight: 64.8, bmi: 23.0, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-08-10'), systolicBP: 128, diastolicBP: 82, heartRate: 72, temperature: 98.4, weight: 64.5, bmi: 22.9, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-09-14'), systolicBP: 126, diastolicBP: 82, heartRate: 72, temperature: 98.4, weight: 64, bmi: 22.7, oxygenSaturation: 99, source: 'Clinical Exam', recordedBy: 'doctor', doctorName: 'Dr. Sarah Jenkins' },
      { date: new Date('2026-10-05'), systolicBP: 124, diastolicBP: 80, heartRate: 70, temperature: 98.3, weight: 63.8, bmi: 22.6, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-11-01'), systolicBP: 122, diastolicBP: 80, heartRate: 68, temperature: 98.5, weight: 63.5, bmi: 22.5, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
      { date: new Date('2026-11-18'), systolicBP: 124, diastolicBP: 78, heartRate: 70, temperature: 98.4, weight: 63.5, bmi: 22.5, oxygenSaturation: 99, source: 'Home Device', recordedBy: 'patient' },
    ];

    for (const v of vitalsData) {
      await HealthMeasurement.create({
        patient: primaryPatient.profile._id,
        ...v,
      });
    }

    console.log('[Seeder] Seeding Medical Documents Vault...');
    await MedicalDocument.create([
      {
        documentId: 'MV-DOC-2026-0001',
        patient: primaryPatient.profile._id,
        title: 'Discharge Summary — Laparoscopic Appendectomy',
        category: 'Hospital discharge summaries',
        fileUrl: '/uploads/sample_discharge_summary.pdf',
        fileName: 'Northwestern_Discharge_Summary_2019.pdf',
        fileType: 'application/pdf',
        fileSize: 512000,
        uploadedBy: primaryPatient.user._id,
        date: new Date('2019-06-15'),
        notes: 'Official surgical discharge summary and pathology note.',
      },
      {
        documentId: 'MV-DOC-2026-0002',
        patient: primaryPatient.profile._id,
        title: 'COVID-19 Vaccination Certificate (CDC Card)',
        category: 'Vaccination certificates',
        fileUrl: '/uploads/sample_vaccination_card.pdf',
        fileName: 'CDC_Vaccine_Card_Sterling.pdf',
        fileType: 'application/pdf',
        fileSize: 284000,
        uploadedBy: primaryPatient.user._id,
        date: new Date('2024-10-15'),
        notes: 'Verified immunization credential.',
      },
      {
        documentId: 'MV-DOC-2026-0003',
        patient: primaryPatient.profile._id,
        title: 'Prescription Copy — Lisinopril 10mg (Dr. Jenkins)',
        category: 'Prescriptions',
        fileUrl: '/uploads/sample_rx_lisinopril.pdf',
        fileName: 'Prescription_MV-RX-2026-0001.pdf',
        fileType: 'application/pdf',
        fileSize: 198000,
        uploadedBy: doctors[0].user._id,
        doctorRef: doctors[0].profile._id,
        doctorName: 'Dr. Sarah Jenkins',
        date: new Date('2026-09-14'),
        notes: 'Certified electronic prescription file.',
      },
    ]);

    console.log('[Seeder] Seeding Doctor Access Permissions & Requests...');
    // Dr. Sarah Jenkins (Cardiologist) has active permission for Eleanor Sterling
    const activePerm = await AccessPermission.create({
      patient: primaryPatient.profile._id,
      doctor: doctors[0].profile._id,
      scopes: ['medical_history', 'consultations', 'prescriptions', 'reports', 'allergies', 'vitals', 'documents'],
      status: 'active',
      grantedAt: new Date('2026-08-15'),
    });

    // Dr. Marcus Vance has a PENDING access request for Eleanor Sterling (great for testing consent workflows!)
    await DoctorAccessRequest.create({
      patient: primaryPatient.profile._id,
      doctor: doctors[1].profile._id,
      reason: 'Requested endocrine evaluation regarding family history of Type 2 diabetes and preventative metabolic assessment.',
      requestedScopes: ['medical_history', 'consultations', 'reports', 'allergies', 'vitals'],
      status: 'pending',
      requestedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago
    });

    console.log('[Seeder] Seeding Appointments...');
    await Appointment.create([
      {
        appointmentId: 'MV-APT-2026-0001',
        patient: primaryPatient.profile._id,
        doctor: doctors[0].profile._id,
        date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days in future
        timeSlot: '10:00 AM',
        clinic: 'Metropolitan Heart & Vascular Institute',
        appointmentType: 'Follow-up',
        reason: 'Follow-up on blood pressure regulation and 6-month lab check',
        status: 'Confirmed',
        notes: 'Please bring recent home blood pressure monitor logs.',
      },
      {
        appointmentId: 'MV-APT-2026-0002',
        patient: primaryPatient.profile._id,
        doctor: doctors[1].profile._id,
        date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days in future
        timeSlot: '02:30 PM',
        clinic: 'Vance Endocrine & Diabetes Center',
        appointmentType: 'In-person',
        reason: 'Initial consultation for metabolic screening and dietary guidance',
        status: 'Requested',
        notes: 'Fasting appointment in afternoon requires light breakfast.',
      },
    ]);

    console.log('[Seeder] Seeding Notifications...');
    await Notification.create([
      {
        recipient: primaryPatient.user._id,
        title: 'Doctor Access Request Pending',
        message: 'Dr. Marcus Vance (Endocrinology) has requested permission to review your medical history.',
        type: 'access_request',
        link: '/patient/access-permissions',
        isRead: false,
      },
      {
        recipient: primaryPatient.user._id,
        title: 'Upcoming Appointment Confirmed',
        message: 'Your follow-up with Dr. Sarah Jenkins is scheduled for next week at 10:00 AM.',
        type: 'appointment',
        link: '/patient/appointments',
        isRead: false,
      },
      {
        recipient: primaryPatient.user._id,
        title: 'New Diagnostic Report Ready',
        message: 'Quest Diagnostics uploaded your Complete Lipid Profile report.',
        type: 'report',
        link: '/patient/lab-reports',
        isRead: true,
      },
      {
        recipient: doctors[0].user._id,
        title: 'Patient Consent Granted',
        message: 'Eleanor Sterling granted active access permissions to her full medical record.',
        type: 'access_response',
        link: `/doctor/patients/MV-PAT-2026-0001`,
        isRead: true,
      },
      {
        recipient: doctors[1].user._id,
        title: 'New Appointment Booking Request',
        message: 'Eleanor Sterling requested an initial consultation on metabolic screening.',
        type: 'appointment',
        link: '/doctor/appointments',
        isRead: false,
      },
    ]);

    console.log('[Seeder] Seeding Initial Audit Logs...');
    await AuditLog.create([
      {
        actor: primaryPatient.user._id,
        actorName: 'Eleanor Sterling',
        actorRole: 'patient',
        action: 'CONSENT_GRANTED',
        targetType: 'AccessPermission',
        targetId: activePerm._id.toString(),
        patient: primaryPatient.profile._id,
        purpose: 'Granted clinical access to Dr. Sarah Jenkins for cardiovascular care',
        metadata: { scopes: activePerm.scopes },
      },
      {
        actor: doctors[0].user._id,
        actorName: 'Dr. Sarah Jenkins',
        actorRole: 'doctor',
        action: 'CONSULTATION_CREATED',
        targetType: 'Consultation',
        targetId: con1._id.toString(),
        patient: primaryPatient.profile._id,
        purpose: 'Clinical encounter documentation and medication renewal',
        metadata: { consultationId: con1.consultationId },
      },
      {
        actor: adminUser._id,
        actorName: 'System Administrator',
        actorRole: 'admin',
        action: 'DOCTOR_VERIFIED',
        targetType: 'DoctorProfile',
        targetId: doctors[0].profile._id.toString(),
        purpose: 'Medical license and credentials verified through state medical registry',
        metadata: { doctorId: doctors[0].profile.doctorId },
      },
    ]);

    console.log('----------------------------------------------------');
    console.log('[Seeder] Database seeding completed successfully!');
    console.log('----------------------------------------------------');
    console.log('DEMO ACCOUNTS:');
    console.log('1. PATIENT:  patient@medivault.io       | Password123! (Eleanor Sterling - ID: MV-PAT-2026-0001)');
    console.log('2. DOCTOR:   sarah.jenkins@medivault.io | Password123! (Cardiologist - ID: MV-DOC-2026-0001 - Verified)');
    console.log('3. DOCTOR:   elena.rostova@medivault.io | Password123! (Pulmonologist - ID: MV-DOC-2026-0003 - Pending Verification)');
    console.log('4. ADMIN:    admin@medivault.io         | Password123! (System Administrator)');
    console.log('----------------------------------------------------');
  } catch (err) {
    console.error('[Seeder Error]:', err);
    throw err;
  }
};

// If run directly from CLI
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  (async () => {
    try {
      await connectDB();
      await seedDatabase();
      await closeDB();
      process.exit(0);
    } catch (e) {
      console.error(e);
      process.exit(1);
    }
  })();
}
