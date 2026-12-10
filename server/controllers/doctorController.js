import DoctorProfile from '../models/DoctorProfile.js';
import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import AccessPermission from '../models/AccessPermission.js';
import DoctorAccessRequest from '../models/DoctorAccessRequest.js';
import Consultation from '../models/Consultation.js';
import Appointment from '../models/Appointment.js';
import Allergy from '../models/Allergy.js';
import MedicalCondition from '../models/MedicalCondition.js';

// @desc    Get current doctor's profile
// @route   GET /api/doctors/me
export const getMyProfile = async (req, res, next) => {
  try {
    const doctor = await DoctorProfile.findOne({ user: req.user._id });
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
    }

    const user = await User.findById(req.user._id).select('name email phone avatar');

    res.status(200).json({
      success: true,
      data: {
        ...doctor.toObject(),
        user,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update doctor's profile
// @route   PATCH /api/doctors/me
export const updateMyProfile = async (req, res, next) => {
  try {
    const {
      name,
      phone,
      specialization,
      qualifications,
      clinicName,
      consultationAddress,
      consultationFee,
      bio,
    } = req.body;

    const doctor = await DoctorProfile.findOne({ user: req.user._id });
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
    }

    if (name || phone) {
      await User.findByIdAndUpdate(req.user._id, {
        ...(name && { name }),
        ...(phone && { phone }),
      });
    }

    if (specialization) doctor.specialization = specialization;
    if (qualifications) doctor.qualifications = qualifications;
    if (clinicName !== undefined) doctor.clinicName = clinicName;
    if (consultationAddress !== undefined) doctor.consultationAddress = consultationAddress;
    if (consultationFee !== undefined) doctor.consultationFee = Number(consultationFee);
    if (bio !== undefined) doctor.bio = bio;

    await doctor.save();

    res.status(200).json({
      success: true,
      data: doctor,
      message: 'Doctor profile updated successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get dashboard metrics for doctor workspace
// @route   GET /api/doctors/dashboard-stats
export const getDoctorStats = async (req, res, next) => {
  try {
    const doctor = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
    }

    const todayStart = new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = new Date(new Date().setHours(23, 59, 59, 999));

    const [
      activePermissions,
      todayAppointments,
      upcomingAppointments,
      consultationsCount,
      recentConsultations,
      recentPatients,
    ] = await Promise.all([
      AccessPermission.find({ doctor: doctor._id, status: 'active' }),
      Appointment.find({
        doctor: doctor._id,
        date: { $gte: todayStart, $lte: todayEnd },
      }).populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } }),
      Appointment.find({
        doctor: doctor._id,
        date: { $gt: todayEnd },
      })
        .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
        .sort({ date: 1 })
        .limit(5),
      Consultation.countDocuments({ doctor: doctor._id, status: 'completed' }),
      Consultation.find({ doctor: doctor._id, status: 'completed' })
        .populate({ path: 'patient', populate: { path: 'user', select: 'name email avatar' } })
        .sort({ date: -1 })
        .limit(5),
      AccessPermission.find({ doctor: doctor._id, status: 'active' })
        .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
        .sort({ grantedAt: -1 })
        .limit(5),
    ]);

    const user = await User.findById(doctor.user).select('name email avatar');

    res.status(200).json({
      success: true,
      data: {
        doctor: {
          ...doctor.toObject(),
          user,
        },
        counts: {
          totalPatients: activePermissions.length,
          todayAppointments: todayAppointments.length,
          upcomingAppointments: upcomingAppointments.length,
          consultationsCompleted: consultationsCount,
        },
        todayAppointments,
        upcomingAppointments,
        recentConsultations,
        recentPatients: recentPatients.map((p) => p.patient),
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get all patients authorized to this doctor
// @route   GET /api/doctors/patients
export const getAuthorizedPatients = async (req, res, next) => {
  try {
    const doctor = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor profile not found.' });
    }

    const permissions = await AccessPermission.find({
      doctor: doctor._id,
      status: 'active',
    }).populate({
      path: 'patient',
      populate: { path: 'user', select: 'name email phone avatar' },
    });

    const patientSummaries = await Promise.all(
      permissions
        .filter((p) => p.patient)
        .map(async (perm) => {
          const patient = perm.patient;
          const [allergies, conditions, latestConsultation] = await Promise.all([
            Allergy.find({ patient: patient._id }),
            MedicalCondition.find({ patient: patient._id, status: 'Active' }),
            Consultation.findOne({ patient: patient._id, doctor: doctor._id, status: 'completed' }).sort({ date: -1 }),
          ]);

          return {
            patientId: patient.patientId,
            id: patient._id,
            name: patient.user?.name || 'Patient',
            email: patient.user?.email || '',
            phone: patient.user?.phone || '',
            avatar: patient.user?.avatar || '',
            dateOfBirth: patient.dateOfBirth,
            gender: patient.gender,
            bloodGroup: patient.bloodGroup,
            allergies: allergies.map((a) => a.allergyName),
            activeConditions: conditions.map((c) => c.conditionName),
            grantedAt: perm.grantedAt,
            scopes: perm.scopes,
            lastVisit: latestConsultation ? latestConsultation.date : null,
          };
        })
    );

    res.status(200).json({
      success: true,
      count: patientSummaries.length,
      data: patientSummaries,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Search patients by Patient ID or name
// @route   GET /api/doctors/search-patients
export const searchPatients = async (req, res, next) => {
  try {
    const { query } = req.query;
    if (!query || query.trim() === '') {
      return res.status(400).json({ success: false, message: 'Please enter a search query.' });
    }

    const doctor = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
    const trimmed = query.trim();

    // 1. Search by exact or partial Patient ID
    let patients = await PatientProfile.find({
      patientId: { $regex: trimmed, $options: 'i' },
    }).populate({ path: 'user', select: 'name email avatar' });

    // 2. If no matches or also searching by name, search user names
    if (patients.length === 0) {
      const users = await User.find({
        role: 'patient',
        $or: [
          { name: { $regex: trimmed, $options: 'i' } },
          { email: { $regex: trimmed, $options: 'i' } },
        ],
      }).select('_id');

      const userIds = users.map((u) => u._id);
      patients = await PatientProfile.find({ user: { $in: userIds } }).populate({
        path: 'user',
        select: 'name email avatar',
      });
    }

    // Determine access status for each patient
    const results = await Promise.all(
      patients.map(async (pat) => {
        let accessStatus = 'no_access';

        const activePerm = await AccessPermission.findOne({
          patient: pat._id,
          doctor: doctor._id,
          status: 'active',
        });

        if (activePerm) {
          accessStatus = 'authorized';
        } else {
          const pendingReq = await DoctorAccessRequest.findOne({
            patient: pat._id,
            doctor: doctor._id,
            status: 'pending',
          });
          if (pendingReq) {
            accessStatus = 'pending_request';
          }
        }

        const allergies = await Allergy.find({ patient: pat._id }).select('allergyName severity');
        const conditions = await MedicalCondition.find({ patient: pat._id, status: 'Active' }).select('conditionName');

        return {
          id: pat._id,
          patientId: pat.patientId,
          name: pat.user?.name || 'Patient',
          email: accessStatus === 'authorized' ? pat.user?.email : '***@***.com',
          avatar: pat.user?.avatar || '',
          gender: pat.gender,
          bloodGroup: pat.bloodGroup,
          dateOfBirth: pat.dateOfBirth,
          allergies: allergies.map((a) => a.allergyName),
          activeConditions: conditions.map((c) => c.conditionName),
          accessStatus,
        };
      })
    );

    res.status(200).json({
      success: true,
      count: results.length,
      data: results,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get doctor by ID (public / clinical view)
// @route   GET /api/doctors/:doctorId
export const getDoctorById = async (req, res, next) => {
  try {
    const { doctorId } = req.params;
    let doctor = null;

    if (doctorId.startsWith('MV-DOC-')) {
      doctor = await DoctorProfile.findOne({ doctorId: doctorId.toUpperCase() }).populate({
        path: 'user',
        select: 'name email phone avatar',
      });
    } else {
      doctor = await DoctorProfile.findById(doctorId).populate({
        path: 'user',
        select: 'name email phone avatar',
      });
    }

    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found.' });
    }

    res.status(200).json({
      success: true,
      data: doctor,
    });
  } catch (err) {
    next(err);
  }
};
