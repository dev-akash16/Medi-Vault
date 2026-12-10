import HealthMeasurement from '../models/HealthMeasurement.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { logAudit } from '../services/auditService.js';
import { syncVitalDoc } from '../services/cloudSqlService.js';

// @desc    Add new vitals measurement
// @route   POST /api/vitals
export const addMeasurement = async (req, res, next) => {
  try {
    const {
      patientId,
      date,
      systolicBP,
      diastolicBP,
      heartRate,
      temperature,
      weight,
      height,
      oxygenSaturation,
      bloodGlucose,
      respiratoryRate,
      notes,
    } = req.body;

    let targetPatientId = patientId;
    if (!targetPatientId && req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      targetPatientId = patient._id;
    } else if (targetPatientId && targetPatientId.startsWith('MV-PAT-')) {
      const patient = await PatientProfile.findOne({ patientId: targetPatientId.toUpperCase() });
      targetPatientId = patient?._id;
    }

    if (!targetPatientId) {
      return res.status(400).json({ success: false, message: 'Valid patient identifier is required.' });
    }

    let bmi = null;
    if (height && weight) {
      const heightInMeters = Number(height) / 100;
      if (heightInMeters > 0) {
        bmi = Number((Number(weight) / (heightInMeters * heightInMeters)).toFixed(1));
      }
    }

    let recordedBy = 'patient';
    let doctorRef = null;
    let doctorName = '';
    let source = 'Home Device';

    if (req.user.role === 'doctor') {
      recordedBy = 'doctor';
      const doc = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
      doctorRef = doc?._id;
      doctorName = `Dr. ${req.user.name}`;
      source = 'Clinical Exam';
    }

    const measurement = await HealthMeasurement.create({
      patient: targetPatientId,
      date: date || new Date(),
      recordedBy,
      doctorRef,
      doctorName,
      source,
      systolicBP: systolicBP ? Number(systolicBP) : null,
      diastolicBP: diastolicBP ? Number(diastolicBP) : null,
      heartRate: heartRate ? Number(heartRate) : null,
      temperature: temperature ? Number(temperature) : null,
      weight: weight ? Number(weight) : null,
      height: height ? Number(height) : null,
      bmi,
      oxygenSaturation: oxygenSaturation ? Number(oxygenSaturation) : null,
      bloodGlucose: bloodGlucose ? Number(bloodGlucose) : null,
      respiratoryRate: respiratoryRate ? Number(respiratoryRate) : null,
      notes: notes || '',
    });

    syncVitalDoc(measurement).catch(() => {});

    res.status(201).json({
      success: true,
      data: measurement,
      message: 'Health vitals recorded successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get vitals with date filters & analytics aggregation
// @route   GET /api/vitals
export const getMeasurements = async (req, res, next) => {
  try {
    const { patientId, days = 30 } = req.query;
    let targetPatient = null;

    if (req.user.role === 'patient') {
      targetPatient = await PatientProfile.findOne({ user: req.user._id });
    } else if (patientId) {
      targetPatient = patientId.startsWith('MV-PAT-')
        ? await PatientProfile.findOne({ patientId: patientId.toUpperCase() })
        : await PatientProfile.findById(patientId);
    }

    if (!targetPatient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - Number(days));

    const measurements = await HealthMeasurement.find({
      patient: targetPatient._id,
      date: { $gte: startDate },
    }).sort({ date: 1 });

    // Format for charts
    const chartData = measurements.map((m) => ({
      date: new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      timestamp: m.date,
      systolicBP: m.systolicBP,
      diastolicBP: m.diastolicBP,
      heartRate: m.heartRate,
      temperature: m.temperature,
      weight: m.weight,
      bloodGlucose: m.bloodGlucose,
      oxygenSaturation: m.oxygenSaturation,
      source: m.source,
      recordedBy: m.recordedBy,
    }));

    res.status(200).json({
      success: true,
      count: measurements.length,
      data: measurements,
      chartData,
    });
  } catch (err) {
    next(err);
  }
};
