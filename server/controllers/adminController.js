import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import DoctorVerification from '../models/DoctorVerification.js';
import Consultation from '../models/Consultation.js';
import Appointment from '../models/Appointment.js';
import AuditLog from '../models/AuditLog.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { syncDoctorDoc, syncUserDoc } from '../services/cloudSqlService.js';

// @desc    Get admin dashboard metrics
// @route   GET /api/admin/dashboard
export const getDashboardStats = async (req, res, next) => {
  try {
    const [
      totalPatients,
      totalDoctors,
      verifiedDoctors,
      pendingDoctors,
      totalConsultations,
      totalAppointments,
      activeUsers,
      suspendedUsers,
      recentAuditLogs,
    ] = await Promise.all([
      PatientProfile.countDocuments(),
      DoctorProfile.countDocuments(),
      DoctorProfile.countDocuments({ verificationStatus: 'verified' }),
      DoctorProfile.countDocuments({ verificationStatus: 'pending' }),
      Consultation.countDocuments({ status: 'completed' }),
      Appointment.countDocuments(),
      User.countDocuments({ accountStatus: 'active' }),
      User.countDocuments({ accountStatus: 'suspended' }),
      AuditLog.find().sort({ createdAt: -1 }).limit(10),
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalPatients,
        totalDoctors,
        verifiedDoctors,
        pendingDoctors,
        totalConsultations,
        totalAppointments,
        activeUsers,
        suspendedUsers,
        recentAuditLogs,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get platform users with pagination and search
// @route   GET /api/admin/users
export const getUsers = async (req, res, next) => {
  try {
    const { role, status, search, page = 1, limit = 20 } = req.query;
    let filter = {};

    if (role && role !== 'all') filter.role = role;
    if (status && status !== 'all') filter.accountStatus = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [users, total] = await Promise.all([
      User.find(filter).select('-password').sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      User.countDocuments(filter),
    ]);

    // Attach identifiers
    const usersWithProfiles = await Promise.all(
      users.map(async (u) => {
        let identifier = '';
        if (u.role === 'patient') {
          const pat = await PatientProfile.findOne({ user: u._id }).select('patientId');
          identifier = pat?.patientId || '';
        } else if (u.role === 'doctor') {
          const doc = await DoctorProfile.findOne({ user: u._id }).select('doctorId verificationStatus specialization');
          identifier = doc?.doctorId || '';
          return { ...u.toObject(), identifier, specialization: doc?.specialization, verificationStatus: doc?.verificationStatus };
        }
        return { ...u.toObject(), identifier };
      })
    );

    res.status(200).json({
      success: true,
      count: usersWithProfiles.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      data: usersWithProfiles,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update user status (suspend / reactivate)
// @route   PATCH /api/admin/users/:userId/status
export const updateUserStatus = async (req, res, next) => {
  try {
    const { userId } = req.params;
    const { status } = req.body;

    if (!['active', 'suspended'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }

    const user = await User.findByIdAndUpdate(userId, { accountStatus: status }, { new: true }).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    syncUserDoc(user).catch(() => {});

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'admin',
      action: status === 'suspended' ? 'USER_SUSPENDED' : 'USER_REACTIVATED',
      targetType: 'User',
      targetId: user._id,
      purpose: `Administrative account status change to ${status}`,
      req,
    });

    res.status(200).json({
      success: true,
      data: user,
      message: `User status changed to ${status}.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get doctors pending verification
// @route   GET /api/admin/doctors/pending
export const getPendingDoctors = async (req, res, next) => {
  try {
    const pendingDoctors = await DoctorProfile.find({ verificationStatus: 'pending' })
      .populate('user', 'name email phone avatar createdAt')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: pendingDoctors.length,
      data: pendingDoctors,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Approve or reject doctor verification
// @route   POST /api/admin/doctors/:doctorId/verify
export const verifyDoctor = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    const { action, remarks } = req.body; // action: 'approve' | 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ success: false, message: "Action must be 'approve' or 'reject'." });
    }

    let query = doctorId.startsWith('MV-DOC-')
      ? { doctorId: doctorId.toUpperCase() }
      : { _id: doctorId };

    const doctor = await DoctorProfile.findOne(query).populate('user');
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
    }

    const newStatus = action === 'approve' ? 'verified' : 'rejected';
    doctor.verificationStatus = newStatus;
    doctor.verificationRemarks = remarks || (action === 'approve' ? 'Medical credentials verified.' : 'Verification declined.');
    doctor.verifiedAt = new Date();
    doctor.verifiedBy = req.user._id;
    await doctor.save();
    syncDoctorDoc(doctor, doctor.user).catch(() => {});

    await DoctorVerification.findOneAndUpdate(
      { doctor: doctor._id },
      {
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        reviewerNotes: remarks || '',
      },
      { upsert: true }
    );

    // Notify Doctor
    await createNotification({
      recipient: doctor.user._id,
      title: action === 'approve' ? 'Medical Verification Approved' : 'Verification Status Update',
      message:
        action === 'approve'
          ? 'Your medical credentials have been verified by administration. Your verified badge is now active.'
          : `Your verification request was reviewed: "${remarks || 'Declined'}"`,
      type: 'verification',
      link: '/doctor/dashboard',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'admin',
      action: action === 'approve' ? 'DOCTOR_VERIFIED' : 'DOCTOR_VERIFICATION_REJECTED',
      targetType: 'DoctorProfile',
      targetId: doctor._id,
      purpose: remarks || `Doctor credential verification: ${newStatus}`,
      req,
    });

    res.status(200).json({
      success: true,
      data: doctor,
      message: `Doctor verification status set to ${newStatus}.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get system audit logs
// @route   GET /api/admin/audit-logs
export const getAuditLogs = async (req, res, next) => {
  try {
    const { action, role, page = 1, limit = 50 } = req.query;
    let filter = {};

    if (action && action !== 'all') filter.action = action;
    if (role && role !== 'all') filter.actorRole = role;

    const skip = (Number(page) - 1) * Number(limit);

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actor', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit)),
      AuditLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      count: logs.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / Number(limit)),
      data: logs,
    });
  } catch (err) {
    next(err);
  }
};
