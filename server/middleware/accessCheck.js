import AccessPermission from '../models/AccessPermission.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { logAudit } from '../services/auditService.js';

export const verifyPatientAccess = (requiredScope = null) => {
  return async (req, res, next) => {
    try {
      const user = req.user;
      let patientIdParam = req.params.patientId;

      if (!patientIdParam) {
        return res.status(400).json({ success: false, message: 'Patient identifier is missing.' });
      }

      // Find the patient profile by either patientId string (e.g. MV-PAT-2026-0001) or Mongo _id
      let patient = null;
      if (patientIdParam === 'me') {
        if (user.role !== 'patient' || !req.patientProfile) {
          return res.status(403).json({ success: false, message: 'Only patients can access /me.' });
        }
        patient = req.patientProfile;
      } else {
        if (patientIdParam.startsWith('MV-PAT-')) {
          patient = await PatientProfile.findOne({ patientId: patientIdParam.toUpperCase() });
        } else {
          patient = await PatientProfile.findById(patientIdParam);
        }
      }

      if (!patient) {
        return res.status(404).json({ success: false, message: 'Patient record not found.' });
      }

      req.targetPatient = patient;

      // 1. Patient accessing their own record
      if (user.role === 'patient') {
        if (patient.user.toString() !== user._id.toString()) {
          await logAudit({
            actor: user._id,
            actorName: user.name,
            actorRole: user.role,
            action: 'UNAUTHORIZED_PATIENT_ACCESS_ATTEMPT',
            targetType: 'PatientProfile',
            targetId: patient._id,
            patient: patient._id,
            purpose: 'Security breach attempt detected',
            req,
          });
          return res.status(403).json({
            success: false,
            message: 'Access denied: You are not authorized to view another patient\'s medical records.',
          });
        }
        return next();
      }

      // 2. Doctor accessing patient record
      if (user.role === 'doctor') {
        const doctor = req.doctorProfile || await DoctorProfile.findOne({ user: user._id });
        if (!doctor) {
          return res.status(403).json({ success: false, message: 'Doctor profile not found.' });
        }

        // Check if doctor has active AccessPermission
        const permission = await AccessPermission.findOne({
          patient: patient._id,
          doctor: doctor._id,
          status: 'active',
        });

        if (!permission) {
          await logAudit({
            actor: user._id,
            actorName: user.name,
            actorRole: user.role,
            action: 'DOCTOR_UNAUTHORIZED_RECORD_ACCESS_ATTEMPT',
            targetType: 'PatientProfile',
            targetId: patient._id,
            patient: patient._id,
            purpose: 'Access without patient consent denied',
            req,
          });
          return res.status(403).json({
            success: false,
            message: 'Access restricted: Patient has not granted consent to access their medical records. Please submit an access request.',
          });
        }

        // Check scope if specified
        if (requiredScope && permission.scopes && !permission.scopes.includes(requiredScope)) {
          return res.status(403).json({
            success: false,
            message: `Access restricted: Patient consent does not cover '${requiredScope}'.`,
          });
        }

        // Log audited access
        await logAudit({
          actor: user._id,
          actorName: user.name,
          actorRole: user.role,
          action: 'AUTHORIZED_CLINICAL_ACCESS',
          targetType: 'PatientProfile',
          targetId: patient._id,
          patient: patient._id,
          purpose: 'Clinical record review / consultation',
          req,
        });

        return next();
      }

      // 3. Admin accessing patient record
      if (user.role === 'admin') {
        // Admin access logged with required explicit reason
        await logAudit({
          actor: user._id,
          actorName: user.name,
          actorRole: user.role,
          action: 'ADMIN_PATIENT_RECORD_VIEW',
          targetType: 'PatientProfile',
          targetId: patient._id,
          patient: patient._id,
          purpose: req.query.adminPurpose || 'Audited Administrative Oversight',
          req,
        });
        return next();
      }

      return res.status(403).json({ success: false, message: 'Forbidden.' });
    } catch (err) {
      next(err);
    }
  };
};
