import Prescription from '../models/Prescription.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { generatePrescriptionId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { syncPrescriptionDoc } from '../services/cloudSqlService.js';

// @desc    Create prescription
// @route   POST /api/prescriptions
export const createPrescription = async (req, res, next) => {
  try {
    const { patientId, consultationId, diagnosisName, medicines, generalInstructions } = req.body;

    if (!patientId || !medicines || medicines.length === 0) {
      return res.status(400).json({ success: false, message: 'Patient and at least one medicine are required.' });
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

    const prescriptionId = await generatePrescriptionId();

    const prescription = await Prescription.create({
      prescriptionId,
      patient: patient._id,
      doctor: doctor._id,
      consultation: consultationId || null,
      prescriptionDate: new Date(),
      diagnosisName: diagnosisName || 'General Treatment',
      medicines,
      generalInstructions: generalInstructions || '',
      status: 'Active',
    });

    syncPrescriptionDoc(prescription).catch(() => {});

    await createNotification({
      recipient: patient.user,
      title: 'Prescription Issued',
      message: `Dr. ${req.user.name} issued prescription ${prescriptionId}.`,
      type: 'prescription',
      link: '/patient/prescriptions',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: 'doctor',
      action: 'PRESCRIPTION_CREATED',
      targetType: 'Prescription',
      targetId: prescription._id,
      patient: patient._id,
      purpose: 'Prescribing medications',
      req,
    });

    res.status(201).json({
      success: true,
      data: prescription,
      message: `Prescription ${prescriptionId} created successfully.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get prescriptions list
// @route   GET /api/prescriptions
export const getPrescriptions = async (req, res, next) => {
  try {
    const { status, patientId } = req.query;
    let filter = {};

    if (status && status !== 'All') {
      filter.status = status;
    }

    if (req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      filter.patient = patient._id;
    } else if (req.user.role === 'doctor') {
      if (patientId) {
        let pat = patientId.startsWith('MV-PAT-')
          ? await PatientProfile.findOne({ patientId: patientId.toUpperCase() })
          : await PatientProfile.findById(patientId);
        if (pat) filter.patient = pat._id;
      } else {
        const doc = await DoctorProfile.findOne({ user: req.user._id });
        filter.doctor = doc._id;
      }
    }

    const prescriptions = await Prescription.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone' } })
      .populate('consultation')
      .sort({ prescriptionDate: -1 });

    res.status(200).json({
      success: true,
      count: prescriptions.length,
      data: prescriptions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get prescription by ID
// @route   GET /api/prescriptions/:prescriptionId
export const getPrescriptionById = async (req, res, next) => {
  try {
    const { prescriptionId } = req.params;
    let query = prescriptionId.startsWith('MV-RX-')
      ? { prescriptionId: prescriptionId.toUpperCase() }
      : { _id: prescriptionId };

    const prescription = await Prescription.findOne(query)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate('consultation');

    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    res.status(200).json({
      success: true,
      data: prescription,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update prescription status
// @route   PATCH /api/prescriptions/:prescriptionId/status
export const updatePrescriptionStatus = async (req, res, next) => {
  try {
    const { prescriptionId } = req.params;
    const { status } = req.body;

    if (!['Active', 'Completed', 'Discontinued', 'Expired'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid prescription status.' });
    }

    const prescription = await Prescription.findByIdAndUpdate(prescriptionId, { status }, { new: true });
    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    res.status(200).json({
      success: true,
      data: prescription,
      message: `Prescription marked as ${status}.`,
    });
  } catch (err) {
    next(err);
  }
};
