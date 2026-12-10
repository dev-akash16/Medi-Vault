import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import MedicalCondition from '../models/MedicalCondition.js';
import { generateConsultationId, generatePrescriptionId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { syncConsultationDoc, syncPrescriptionDoc, syncVitalDoc } from '../services/cloudSqlService.js';

// @desc    Create and complete a clinical consultation
// @route   POST /api/consultations
export const createConsultation = async (req, res, next) => {
  try {
    const {
      patientId,
      visitType,
      chiefComplaint,
      symptoms,
      symptomDuration,
      medicalHistoryReviewed,
      allergiesReviewed,
      currentMedicinesReviewed,
      observations,
      diagnoses,
      notes,
      prescriptions: prescriptionData,
      reportsRecommended,
      followUpDate,
      updateCondition,
    } = req.body;

    if (!patientId || !chiefComplaint) {
      return res.status(400).json({
        success: false,
        message: 'Patient ID and chief complaint are required.',
      });
    }

    // Resolve patient
    let patient = null;
    if (patientId.startsWith('MV-PAT-')) {
      patient = await PatientProfile.findOne({ patientId: patientId.toUpperCase() });
    } else {
      patient = await PatientProfile.findById(patientId);
    }

    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient record not found.' });
    }

    // Doctor profile from logged-in user
    const doctor = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
    if (!doctor) {
      return res.status(403).json({ success: false, message: 'Doctor profile required to create consultations.' });
    }

    const consultationId = await generateConsultationId();

    // 1. Calculate BMI if height & weight provided
    let calcVitals = observations?.vitals || {};
    if (calcVitals.height && calcVitals.weight) {
      const heightInMeters = Number(calcVitals.height) / 100;
      if (heightInMeters > 0) {
        calcVitals.bmi = Number((Number(calcVitals.weight) / (heightInMeters * heightInMeters)).toFixed(1));
      }
    }

    // 2. Create Consultation
    const consultation = await Consultation.create({
      consultationId,
      patient: patient._id,
      doctor: doctor._id,
      visitType: visitType || 'In-person',
      chiefComplaint,
      symptoms: symptoms || '',
      symptomDuration: symptomDuration || '',
      medicalHistoryReviewed: Boolean(medicalHistoryReviewed),
      allergiesReviewed: Boolean(allergiesReviewed),
      currentMedicinesReviewed: Boolean(currentMedicinesReviewed),
      observations: {
        generalObservations: observations?.generalObservations || '',
        examinationFindings: observations?.examinationFindings || '',
        vitals: calcVitals,
      },
      diagnoses: diagnoses || [],
      notes: notes || {},
      reportsRecommended: reportsRecommended || [],
      followUpDate: followUpDate || null,
      status: 'completed',
    });

    // 3. Create prescription if medicines provided
    let createdPrescription = null;
    if (prescriptionData && prescriptionData.medicines && prescriptionData.medicines.length > 0) {
      const rxId = await generatePrescriptionId();
      createdPrescription = await Prescription.create({
        prescriptionId: rxId,
        patient: patient._id,
        doctor: doctor._id,
        consultation: consultation._id,
        prescriptionDate: new Date(),
        diagnosisName: diagnoses && diagnoses.length > 0 ? diagnoses[0].name : chiefComplaint,
        medicines: prescriptionData.medicines,
        generalInstructions: prescriptionData.generalInstructions || notes?.treatmentPlan || '',
        status: 'Active',
      });

      consultation.prescriptions.push(createdPrescription._id);
      await consultation.save();
      syncPrescriptionDoc(createdPrescription).catch(() => {});
    }

    syncConsultationDoc(consultation).catch(() => {});

    // 4. Save vitals measurement into health history if vitals were recorded
    if (calcVitals.systolicBP || calcVitals.heartRate || calcVitals.temperature || calcVitals.weight) {
      const m = await HealthMeasurement.create({
        patient: patient._id,
        date: new Date(),
        recordedBy: 'doctor',
        doctorRef: doctor._id,
        doctorName: `Dr. ${req.user.name}`,
        source: 'Clinical Exam',
        systolicBP: calcVitals.systolicBP || null,
        diastolicBP: calcVitals.diastolicBP || null,
        heartRate: calcVitals.heartRate || null,
        temperature: calcVitals.temperature || null,
        weight: calcVitals.weight || null,
        height: calcVitals.height || null,
        bmi: calcVitals.bmi || null,
        oxygenSaturation: calcVitals.oxygenSaturation || null,
        respiratoryRate: calcVitals.respiratoryRate || null,
        notes: `Clinical observation recorded during consultation ${consultationId}`,
      });
      syncVitalDoc(m).catch(() => {});
    }

    // 5. Update or record condition if explicitly indicated
    if (updateCondition && diagnoses && diagnoses.length > 0) {
      const primaryDiag = diagnoses[0];
      await MedicalCondition.create({
        patient: patient._id,
        conditionName: primaryDiag.name,
        description: primaryDiag.description || notes?.assessment || '',
        diagnosisDate: new Date(),
        status: 'Active',
        severity: primaryDiag.severity || 'Moderate',
        treatingDoctor: doctor._id,
        treatingDoctorName: `Dr. ${req.user.name}`,
        treatmentPlan: notes?.treatmentPlan || '',
        followUpDate: followUpDate || null,
        notes: `Diagnosed during consultation ${consultationId}`,
      });
    }

    // 6. Notify Patient
    await createNotification({
      recipient: patient.user,
      title: 'New Medical Consultation Recorded',
      message: `Dr. ${req.user.name} completed consultation (${consultationId}) for "${chiefComplaint}".`,
      type: 'consultation',
      link: `/patient/consultations`,
    });

    if (createdPrescription) {
      await createNotification({
        recipient: patient.user,
        title: 'New Prescription Available',
        message: `Prescription (${createdPrescription.prescriptionId}) issued with ${createdPrescription.medicines.length} medications.`,
        type: 'prescription',
        link: `/patient/prescriptions`,
      });
    }

    // 7. Audit Log
    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'doctor',
      action: 'CONSULTATION_CREATED',
      targetType: 'Consultation',
      targetId: consultation._id,
      patient: patient._id,
      purpose: 'Clinical encounter documentation',
      req,
    });

    res.status(201).json({
      success: true,
      data: {
        consultation,
        prescription: createdPrescription,
      },
      message: `Consultation ${consultationId} completed and saved successfully.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single consultation by ID
// @route   GET /api/consultations/:consultationId
export const getConsultationById = async (req, res, next) => {
  try {
    const { consultationId } = req.params;
    let query = consultationId.startsWith('MV-CON-')
      ? { consultationId: consultationId.toUpperCase() }
      : { _id: consultationId };

    const consultation = await Consultation.findOne(query)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate('prescriptions');

    if (!consultation) {
      return res.status(404).json({ success: false, message: 'Consultation not found.' });
    }

    res.status(200).json({
      success: true,
      data: consultation,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get consultations list (for doctor or patient)
// @route   GET /api/consultations
export const getConsultations = async (req, res, next) => {
  try {
    const user = req.user;
    let filter = {};

    if (user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: user._id });
      filter.patient = patient._id;
    } else if (user.role === 'doctor') {
      const doctor = await DoctorProfile.findOne({ user: user._id });
      filter.doctor = doctor._id;
    }

    const consultations = await Consultation.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate('prescriptions')
      .sort({ date: -1 });

    res.status(200).json({
      success: true,
      count: consultations.length,
      data: consultations,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Formally amend a completed consultation with audited reason
// @route   POST /api/consultations/:consultationId/amend
export const amendConsultation = async (req, res, next) => {
  try {
    const { consultationId } = req.params;
    const { reason, clinicalNotes, treatmentPlan, precautions } = req.body;

    if (!reason) {
      return res.status(400).json({ success: false, message: 'Formal reason for clinical amendment is required.' });
    }

    let query = consultationId.startsWith('MV-CON-')
      ? { consultationId: consultationId.toUpperCase() }
      : { _id: consultationId };

    const consultation = await Consultation.findOne(query);
    if (!consultation) {
      return res.status(404).json({ success: false, message: 'Consultation not found.' });
    }

    // Append to amendment history
    consultation.amendmentHistory.push({
      amendedAt: new Date(),
      amendedBy: req.user._id,
      reason,
      notes: `Previous assessment updated. Reason: ${reason}`,
    });

    if (clinicalNotes) consultation.notes.clinicalNotes = clinicalNotes;
    if (treatmentPlan) consultation.notes.treatmentPlan = treatmentPlan;
    if (precautions) consultation.notes.precautions = precautions;

    consultation.status = 'amended';
    await consultation.save();

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'doctor',
      action: 'CONSULTATION_AMENDED',
      targetType: 'Consultation',
      targetId: consultation._id,
      patient: consultation.patient,
      purpose: reason,
      req,
    });

    res.status(200).json({
      success: true,
      data: consultation,
      message: 'Consultation record amended with audit trail.',
    });
  } catch (err) {
    next(err);
  }
};
