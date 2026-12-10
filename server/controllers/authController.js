import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import DoctorVerification from '../models/DoctorVerification.js';
import MedicalHistory from '../models/MedicalHistory.js';
import { generatePatientId, generateDoctorId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { syncPatientDoc, syncDoctorDoc } from '../services/cloudSqlService.js';
import { syncVaultNow } from '../services/persistentVaultService.js';

const signToken = (id) => {
  const secret = process.env.JWT_SECRET || 'medivault_super_secret_jwt_key_development_2026';
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign({ id }, secret, { expiresIn });
};

const sendTokenResponse = (user, statusCode, res, additionalData = {}) => {
  const token = signToken(user._id);

  const cookieOptions = {
    expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  };

  res.cookie('token', token, cookieOptions);

  res.status(statusCode).json({
    success: true,
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      avatar: user.avatar,
      isEmailVerified: user.isEmailVerified,
    },
    ...additionalData,
  });
};

// @desc    Register a new patient
// @route   POST /api/auth/register/patient
export const registerPatient = async (req, res, next) => {
  try {
    const { name, email, phone, password, dateOfBirth, gender, bloodGroup, address, emergencyContact } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide full name, email, and password.' });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'An account with this email address already exists.' });
    }

    const user = await User.create({
      name,
      email,
      phone: phone || '',
      password,
      role: 'patient',
      accountStatus: 'active',
      isEmailVerified: true,
    });

    const patientId = await generatePatientId();

    const patientProfile = await PatientProfile.create({
      user: user._id,
      patientId,
      dateOfBirth: dateOfBirth || null,
      gender: gender || '',
      bloodGroup: bloodGroup || '',
      address: address || {},
      emergencyContact: emergencyContact || {},
      profileCompletion: 80,
    });

    // Create empty medical history document
    await MedicalHistory.create({
      patient: patientProfile._id,
      pastDiseases: [],
      surgeries: [],
      hospitalizations: [],
      vaccinations: [],
      familyHistory: [],
    });

    await createNotification({
      recipient: user._id,
      title: 'Welcome to MediVault!',
      message: `Your unified health profile has been created with Patient ID: ${patientId}. Your medical history is now centralized and secure.`,
      type: 'system',
      link: '/patient/dashboard',
    });

    await logAudit({
      actor: user._id,
      actorName: user.name,
      actorRole: 'patient',
      action: 'PATIENT_REGISTRATION',
      targetType: 'PatientProfile',
      targetId: patientProfile._id,
      patient: patientProfile._id,
      purpose: 'New patient account onboarding',
      req,
    });

    await syncPatientDoc(patientProfile, user).catch(() => {});
    syncVaultNow().catch(() => {});

    sendTokenResponse(user, 201, res, {
      profile: patientProfile,
      message: `Welcome to MediVault! Your Patient ID is ${patientId}.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Register a new doctor
// @route   POST /api/auth/register/doctor
export const registerDoctor = async (req, res, next) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      specialization,
      qualifications,
      registrationNumber,
      experience,
      clinicName,
      consultationAddress,
      consultationFee,
      bio,
    } = req.body;

    if (!name || !email || !password || !specialization || !qualifications || !registrationNumber) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, password, specialization, qualifications, and registration number are required.',
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'An account with this email address already exists.' });
    }

    const user = await User.create({
      name,
      email,
      phone: phone || '',
      password,
      role: 'doctor',
      accountStatus: 'active',
      isEmailVerified: true,
    });

    const doctorId = await generateDoctorId();

    const doctorProfile = await DoctorProfile.create({
      user: user._id,
      doctorId,
      specialization,
      qualifications,
      registrationNumber,
      experience: experience ? Number(experience) : 1,
      clinicName: clinicName || '',
      consultationAddress: consultationAddress || '',
      consultationFee: consultationFee ? Number(consultationFee) : 100,
      bio: bio || '',
      verificationStatus: 'pending', // Clearly marked unverified/pending verification
    });

    // Create verification audit request for Admin
    await DoctorVerification.create({
      doctor: doctorProfile._id,
      user: user._id,
      registrationNumber,
      status: 'pending',
      documents: [],
    });

    await createNotification({
      recipient: user._id,
      title: 'Doctor Account Created',
      message: `Your account is created with Doctor ID: ${doctorId}. Your credentials are submitted for verification.`,
      type: 'verification',
      link: '/doctor/dashboard',
    });

    await logAudit({
      actor: user._id,
      actorName: user.name,
      actorRole: 'doctor',
      action: 'DOCTOR_REGISTRATION',
      targetType: 'DoctorProfile',
      targetId: doctorProfile._id,
      purpose: 'New doctor account registration pending verification',
      req,
    });

    await syncDoctorDoc(doctorProfile, user).catch(() => {});
    syncVaultNow().catch(() => {});

    sendTokenResponse(user, 201, res, {
      profile: doctorProfile,
      message: `Doctor account registered successfully with ID ${doctorId}. Verification status: Pending.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Login user
// @route   POST /api/auth/login
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password.' });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    if (user.accountStatus === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended. Please contact administrator.',
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    let profile = null;
    if (user.role === 'patient') {
      profile = await PatientProfile.findOne({ user: user._id });
    } else if (user.role === 'doctor') {
      profile = await DoctorProfile.findOne({ user: user._id });
    }

    await logAudit({
      actor: user._id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_LOGIN',
      targetType: 'User',
      targetId: user._id,
      purpose: 'Standard user session authentication',
      req,
    });

    sendTokenResponse(user, 200, res, { profile });
  } catch (err) {
    next(err);
  }
};

// @desc    Logout user & clear cookie
// @route   POST /api/auth/logout
export const logout = async (req, res) => {
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });

  res.status(200).json({
    success: true,
    message: 'User logged out successfully.',
  });
};

// @desc    Get current user profile
// @route   GET /api/auth/me
export const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    let profile = null;

    if (user.role === 'patient') {
      profile = await PatientProfile.findOne({ user: user._id });
    } else if (user.role === 'doctor') {
      profile = await DoctorProfile.findOne({ user: user._id });
    }

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        accountStatus: user.accountStatus,
        avatar: user.avatar,
        isEmailVerified: user.isEmailVerified,
      },
      profile,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Forgot password request simulation
// @route   POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, message: 'Please provide email address.' });
  }
  // In healthcare SaaS, we return success response to prevent email enumeration
  res.status(200).json({
    success: true,
    message: 'If an account exists with this email address, password recovery instructions have been sent.',
  });
};

// @desc    Reset password
// @route   POST /api/auth/reset-password
export const resetPassword = async (req, res, next) => {
  try {
    const { email, newPassword } = req.body;
    if (!email || !newPassword) {
      return res.status(400).json({ success: false, message: 'Email and new password are required.' });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ success: false, message: 'Account not found.' });
    }
    user.password = newPassword;
    await user.save();

    res.status(200).json({
      success: true,
      message: 'Password reset successfully. You may now login with your new password.',
    });
  } catch (err) {
    next(err);
  }
};
