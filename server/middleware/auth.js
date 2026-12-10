import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';

export const protect = async (req, res, next) => {
  let token;

  // Prefer explicit Authorization Bearer header (cross-origin SPA support), fallback to HttpOnly cookie
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token && req.cookies.token !== 'none') {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. Please authenticate to continue.',
    });
  }

  try {
    const secret = process.env.JWT_SECRET || 'medivault_super_secret_jwt_key_development_2026';
    const decoded = jwt.verify(token, secret);

    const user = await User.findById(decoded.id).select('-password');
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this token no longer exists.',
      });
    }

    if (user.accountStatus === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended by an administrator. Please contact support.',
      });
    }

    req.user = user;

    // Attach role-specific profile
    if (user.role === 'patient') {
      req.patientProfile = await PatientProfile.findOne({ user: user._id });
    } else if (user.role === 'doctor') {
      req.doctorProfile = await DoctorProfile.findOne({ user: user._id });
    }

    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session token. Please log in again.',
    });
  }
};
