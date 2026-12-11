import DoctorAccessRequest from '../models/DoctorAccessRequest.js';
import AccessPermission from '../models/AccessPermission.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';

// @desc    Doctor requests access to patient records
// @route   POST /api/access/request
export const requestAccess = async (req, res, next) => {
  try {
    const { patientId, reason, requestedScopes } = req.body;

    if (!patientId || !reason) {
      return res.status(400).json({ success: false, message: 'Patient identifier and clinical reason are required.' });
    }

    let patient = null;
    if (patientId.startsWith('MV-PAT-')) {
      patient = await PatientProfile.findOne({ patientId: patientId.toUpperCase() });
    } else {
      patient = await PatientProfile.findById(patientId);
    }

    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const doctor = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
    if (!doctor) {
      return res.status(403).json({ success: false, message: 'Doctor profile required.' });
    }

    // Check if an active permission already exists
    const existingPerm = await AccessPermission.findOne({
      patient: patient._id,
      doctor: doctor._id,
      status: 'active',
    });
    if (existingPerm) {
      return res.status(400).json({ success: false, message: 'You already have active authorization for this patient.' });
    }

    // Check if pending request exists
    const existingReq = await DoctorAccessRequest.findOne({
      patient: patient._id,
      doctor: doctor._id,
      status: 'pending',
    });
    if (existingReq) {
      return res.status(400).json({ success: false, message: 'An access request is already pending patient approval.' });
    }

    const accessRequest = await DoctorAccessRequest.create({
      patient: patient._id,
      doctor: doctor._id,
      reason,
      requestedScopes: requestedScopes || [
        'medical_history',
        'consultations',
        'prescriptions',
        'reports',
        'allergies',
        'vitals',
        'documents',
      ],
      status: 'pending',
      requestedAt: new Date(),
    });

    // Notify Patient
    await createNotification({
      recipient: patient.user,
      title: 'Doctor Access Request',
      message: `Dr. ${req.user.name} (${doctor.specialization}) requested permission to view your medical records for: "${reason}".`,
      type: 'access_request',
      link: '/patient/access-permissions',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'doctor',
      action: 'ACCESS_REQUEST_SUBMITTED',
      targetType: 'DoctorAccessRequest',
      targetId: accessRequest._id,
      patient: patient._id,
      purpose: reason,
      req,
    });

    res.status(201).json({
      success: true,
      data: accessRequest,
      message: 'Access request submitted to patient.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get access requests (for patient or doctor)
// @route   GET /api/access/requests
export const getAccessRequests = async (req, res, next) => {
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

    const requests = await DoctorAccessRequest.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .sort({ requestedAt: -1 });

    res.status(200).json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Patient approves access request
// @route   POST /api/access/requests/:requestId/approve
export const approveAccessRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { grantedScopes, durationDays } = req.body;

    const accessRequest = await DoctorAccessRequest.findById(requestId)
      .populate('patient')
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email' } });

    if (!accessRequest) {
      return res.status(404).json({ success: false, message: 'Access request not found.' });
    }

    // Verify current user is the requested patient
    if (accessRequest.patient.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the patient can approve this request.' });
    }

    accessRequest.status = 'approved';
    accessRequest.respondedAt = new Date();
    await accessRequest.save();

    let expiresAt = null;
    if (durationDays) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + Number(durationDays));
    }

    // Upsert active permission
    const permission = await AccessPermission.findOneAndUpdate(
      { patient: accessRequest.patient._id, doctor: accessRequest.doctor._id },
      {
        scopes: grantedScopes || accessRequest.requestedScopes,
        status: 'active',
        grantedAt: new Date(),
        expiresAt,
        accessRequest: accessRequest._id,
      },
      { upsert: true, new: true }
    );

    // Notify Doctor & record AuditLog in parallel for sub-100ms API response
    await Promise.all([
      createNotification({
        recipient: accessRequest.doctor.user._id,
        title: 'Patient Consent Granted',
        message: `${req.user.name} approved your access request. You can now access their medical records.`,
        type: 'access_response',
        link: `/doctor/patients/${accessRequest.patient.patientId}`,
      }),
      logAudit({
        actor: req.user._id,
        actorName: req.user.name,
        actorRole: 'patient',
        action: 'CONSENT_GRANTED',
        targetType: 'AccessPermission',
        targetId: permission._id,
        patient: accessRequest.patient._id,
        purpose: 'Patient consent authorized for medical record sharing',
        req,
      }),
    ]);

    res.status(200).json({
      success: true,
      data: permission,
      message: 'Access granted to doctor.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Patient rejects access request
// @route   POST /api/access/requests/:requestId/reject
export const rejectAccessRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { responseNotes } = req.body;

    const accessRequest = await DoctorAccessRequest.findById(requestId)
      .populate('patient')
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } });

    if (!accessRequest) {
      return res.status(404).json({ success: false, message: 'Access request not found.' });
    }

    accessRequest.status = 'rejected';
    accessRequest.respondedAt = new Date();
    accessRequest.responseNotes = responseNotes || 'Declined by patient';
    await accessRequest.save();

    // Notify Doctor
    await createNotification({
      recipient: accessRequest.doctor.user,
      title: 'Access Request Declined',
      message: `Your access request for patient ${accessRequest.patient.patientId} was declined by the patient.`,
      type: 'access_response',
      link: '/doctor/patients',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'patient',
      action: 'CONSENT_DENIED',
      targetType: 'DoctorAccessRequest',
      targetId: accessRequest._id,
      patient: accessRequest.patient._id,
      purpose: 'Patient declined access request',
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Access request declined.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get active permissions
// @route   GET /api/access/permissions
export const getActivePermissions = async (req, res, next) => {
  try {
    const user = req.user;
    let filter = { status: 'active' };

    if (user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: user._id });
      filter.patient = patient._id;
    } else if (user.role === 'doctor') {
      const doctor = await DoctorProfile.findOne({ user: user._id });
      filter.doctor = doctor._id;
    }

    const permissions = await AccessPermission.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .sort({ grantedAt: -1 });

    res.status(200).json({
      success: true,
      count: permissions.length,
      data: permissions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Patient immediately revokes doctor access
// @route   DELETE /api/access/permissions/:permissionId
export const revokeAccess = async (req, res, next) => {
  try {
    const { permissionId } = req.params;

    const permission = await AccessPermission.findById(permissionId)
      .populate('patient')
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } });

    if (!permission) {
      return res.status(404).json({ success: false, message: 'Permission record not found.' });
    }

    // Verify patient ownership
    if (permission.patient.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({ success: false, message: 'Only the patient can revoke access.' });
    }

    permission.status = 'revoked';
    permission.revokedAt = new Date();
    await permission.save();

    // Also update any linked request to revoked
    if (permission.accessRequest) {
      await DoctorAccessRequest.findByIdAndUpdate(permission.accessRequest, { status: 'revoked' });
    }

    // Notify Doctor
    await createNotification({
      recipient: permission.doctor.user,
      title: 'Access Revoked by Patient',
      message: `Patient ${permission.patient.patientId} has revoked access permissions to their medical records.`,
      type: 'access_response',
      link: '/doctor/patients',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'patient',
      action: 'CONSENT_REVOKED',
      targetType: 'AccessPermission',
      targetId: permission._id,
      patient: permission.patient._id,
      purpose: 'Patient revoked doctor authorization',
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Access authorization successfully revoked.',
    });
  } catch (err) {
    next(err);
  }
};
