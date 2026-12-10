import PatientProfile from '../models/PatientProfile.js';
import User from '../models/User.js';
import MedicalHistory from '../models/MedicalHistory.js';
import MedicalCondition from '../models/MedicalCondition.js';
import Allergy from '../models/Allergy.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import LabReport from '../models/LabReport.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import { logAudit } from '../services/auditService.js';

// @desc    Export unified medical record dossier
// @route   GET /api/export/:patientId
export const exportPatientRecords = async (req, res, next) => {
  try {
    const { patientId } = req.params;

    let patient = null;
    if (patientId === 'me' && req.user.role === 'patient') {
      patient = await PatientProfile.findOne({ user: req.user._id });
    } else if (patientId.startsWith('MV-PAT-')) {
      patient = await PatientProfile.findOne({ patientId: patientId.toUpperCase() });
    } else {
      patient = await PatientProfile.findById(patientId);
    }

    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient record not found.' });
    }

    const [user, conditions, allergies, prescriptions, consultations, reports, vitals, history] =
      await Promise.all([
        User.findById(patient.user).select('name email phone'),
        MedicalCondition.find({ patient: patient._id }),
        Allergy.find({ patient: patient._id }),
        Prescription.find({ patient: patient._id })
          .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
          .sort({ prescriptionDate: -1 }),
        Consultation.find({ patient: patient._id, status: 'completed' })
          .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
          .sort({ date: -1 }),
        LabReport.find({ patient: patient._id }).sort({ testDate: -1 }),
        HealthMeasurement.find({ patient: patient._id }).sort({ date: -1 }).limit(10),
        MedicalHistory.findOne({ patient: patient._id }),
      ]);

    const exportPayload = {
      platform: 'MediVault — Unified Digital Health Records',
      generatedAt: new Date(),
      confidentialityNotice:
        'CONFIDENTIAL MEDICAL RECORD: This document contains protected health information. Unauthorized copying or disclosure is prohibited by law.',
      patient: {
        patientId: patient.patientId,
        fullName: user?.name,
        email: user?.email,
        phone: user?.phone,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        emergencyContact: patient.emergencyContact,
        address: patient.address,
      },
      summary: {
        activeConditionsCount: conditions.filter((c) => c.status === 'Active').length,
        allergiesCount: allergies.length,
        activePrescriptionsCount: prescriptions.filter((p) => p.status === 'Active').length,
        totalConsultations: consultations.length,
        totalReports: reports.length,
      },
      allergies,
      activeConditions: conditions,
      prescriptions,
      consultations,
      reports,
      recentVitals: vitals,
      medicalHistory: history,
    };

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'PATIENT_RECORD_EXPORT',
      targetType: 'PatientProfile',
      targetId: patient._id,
      patient: patient._id,
      purpose: 'Patient dossier PDF / clinical export generation',
      req,
    });

    res.status(200).json({
      success: true,
      data: exportPayload,
    });
  } catch (err) {
    next(err);
  }
};
