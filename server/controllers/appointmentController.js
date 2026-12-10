import Appointment from '../models/Appointment.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { generateAppointmentId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';

// @desc    Book a new appointment
// @route   POST /api/appointments
export const bookAppointment = async (req, res, next) => {
  try {
    const { doctorId, date, timeSlot, clinic, appointmentType, reason, notes } = req.body;

    if (!doctorId || !date || !timeSlot || !reason) {
      return res.status(400).json({ success: false, message: 'Doctor, date, time slot, and reason are required.' });
    }

    const patient = await PatientProfile.findOne({ user: req.user._id });
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient profile not found.' });
    }

    let doctor = null;
    if (doctorId.startsWith('MV-DOC-')) {
      doctor = await DoctorProfile.findOne({ doctorId: doctorId.toUpperCase() });
    } else {
      doctor = await DoctorProfile.findById(doctorId);
    }

    if (!doctor) {
      return res.status(404).json({ success: false, message: 'Doctor not found.' });
    }

    const appointmentId = await generateAppointmentId();

    const appointment = await Appointment.create({
      appointmentId,
      patient: patient._id,
      doctor: doctor._id,
      date: new Date(date),
      timeSlot,
      clinic: clinic || doctor.clinicName || 'MediVault Center',
      appointmentType: appointmentType || 'In-person',
      reason,
      notes: notes || '',
      status: 'Requested',
    });

    // Notify Doctor
    await createNotification({
      recipient: doctor.user,
      title: 'New Appointment Booking',
      message: `${req.user.name} requested an appointment for ${new Date(date).toLocaleDateString()} at ${timeSlot}.`,
      type: 'appointment',
      link: '/doctor/appointments',
    });

    // Notify Patient
    await createNotification({
      recipient: req.user._id,
      title: 'Appointment Requested',
      message: `Your appointment request (${appointmentId}) has been submitted to Dr. ${doctor.specialization}.`,
      type: 'appointment',
      link: '/patient/appointments',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'patient',
      action: 'APPOINTMENT_REQUESTED',
      targetType: 'Appointment',
      targetId: appointment._id,
      patient: patient._id,
      purpose: 'Consultation scheduling',
      req,
    });

    res.status(201).json({
      success: true,
      data: appointment,
      message: `Appointment ${appointmentId} requested successfully.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get appointments for current user
// @route   GET /api/appointments
export const getAppointments = async (req, res, next) => {
  try {
    const { status, timeframe } = req.query;
    let filter = {};

    if (req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      filter.patient = patient._id;
    } else if (req.user.role === 'doctor') {
      const doctor = await DoctorProfile.findOne({ user: req.user._id });
      filter.doctor = doctor._id;
    }

    if (status && status !== 'All') {
      filter.status = status;
    }

    const now = new Date();
    if (timeframe === 'upcoming') {
      filter.date = { $gte: new Date(now.setHours(0, 0, 0, 0)) };
    } else if (timeframe === 'past') {
      filter.date = { $lt: new Date(now.setHours(0, 0, 0, 0)) };
    }

    const appointments = await Appointment.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .sort({ date: timeframe === 'past' ? -1 : 1 });

    res.status(200).json({
      success: true,
      count: appointments.length,
      data: appointments,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update appointment status (Confirm, Cancel, Reschedule, Complete)
// @route   PATCH /api/appointments/:appointmentId
export const updateAppointment = async (req, res, next) => {
  try {
    const { appointmentId } = req.params;
    const { status, date, timeSlot, notes, cancellationReason } = req.body;

    let query = appointmentId.startsWith('MV-APT-')
      ? { appointmentId: appointmentId.toUpperCase() }
      : { _id: appointmentId };

    const appointment = await Appointment.findOne(query)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email' } });

    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    if (status) appointment.status = status;
    if (date) appointment.date = new Date(date);
    if (timeSlot) appointment.timeSlot = timeSlot;
    if (notes) appointment.notes = notes;
    if (cancellationReason) appointment.cancellationReason = cancellationReason;

    await appointment.save();

    // Send notifications according to who updated
    const otherUser =
      req.user.role === 'doctor' ? appointment.patient?.user?._id : appointment.doctor?.user?._id;

    if (otherUser) {
      await createNotification({
        recipient: otherUser,
        title: `Appointment ${status || 'Updated'}`,
        message: `Appointment ${appointment.appointmentId} has been updated to "${status}".`,
        type: 'appointment',
        link: req.user.role === 'doctor' ? '/patient/appointments' : '/doctor/appointments',
      });
    }

    res.status(200).json({
      success: true,
      data: appointment,
      message: `Appointment updated to "${status}".`,
    });
  } catch (err) {
    next(err);
  }
};
