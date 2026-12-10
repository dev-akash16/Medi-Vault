import PatientProfile from '../models/PatientProfile.js';
import User from '../models/User.js';
import MedicalHistory from '../models/MedicalHistory.js';
import MedicalCondition from '../models/MedicalCondition.js';
import Allergy from '../models/Allergy.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import LabReport from '../models/LabReport.js';
import HealthMeasurement from '../models/HealthMeasurement.js';
import MedicalDocument from '../models/MedicalDocument.js';
import Appointment from '../models/Appointment.js';
import { logAudit } from '../services/auditService.js';
import { syncAllergyDoc, syncPatientDoc } from '../services/cloudSqlService.js';

// Helper to resolve patient profile from req.targetPatient or patientId param
const resolvePatient = async (req) => {
  if (req.targetPatient) return req.targetPatient;
  if (req.patientProfile) return req.patientProfile;

  const param = req.params.patientId;
  if (!param || param === 'me') {
    return await PatientProfile.findOne({ user: req.user._id });
  }
  if (param.startsWith('MV-PAT-')) {
    return await PatientProfile.findOne({ patientId: param.toUpperCase() });
  }
  return await PatientProfile.findById(param);
};

// @desc    Get patient profile
// @route   GET /api/patients/:patientId
export const getPatientProfile = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient profile not found.' });
    }

    const user = await User.findById(patient.user).select('name email phone avatar');

    res.status(200).json({
      success: true,
      data: {
        ...patient.toObject(),
        user,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update patient profile
// @route   PATCH /api/patients/me
export const updateMyProfile = async (req, res, next) => {
  try {
    const { name, phone, dateOfBirth, gender, bloodGroup, address, emergencyContact } = req.body;

    const patient = await PatientProfile.findOne({ user: req.user._id });
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient profile not found.' });
    }

    if (name || phone) {
      await User.findByIdAndUpdate(req.user._id, {
        ...(name && { name }),
        ...(phone && { phone }),
      });
    }

    if (dateOfBirth) patient.dateOfBirth = dateOfBirth;
    if (gender) patient.gender = gender;
    if (bloodGroup) patient.bloodGroup = bloodGroup;
    if (address) patient.address = { ...patient.address, ...address };
    if (emergencyContact) patient.emergencyContact = { ...patient.emergencyContact, ...emergencyContact };

    await patient.save();

    res.status(200).json({
      success: true,
      data: patient,
      message: 'Profile updated successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get comprehensive patient overview (Dashboard metrics)
// @route   GET /api/patients/:patientId/overview
export const getPatientOverview = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const [
      activeConditions,
      allergies,
      prescriptions,
      recentConsultations,
      upcomingAppointments,
      recentReports,
      latestVitals,
      totalConsultationsCount,
      totalRecordsCount,
    ] = await Promise.all([
      MedicalCondition.find({ patient: patient._id, status: { $in: ['Active', 'Under Treatment', 'Chronic'] } }),
      Allergy.find({ patient: patient._id }),
      Prescription.find({ patient: patient._id, status: 'Active' }).sort({ prescriptionDate: -1 }),
      Consultation.find({ patient: patient._id, status: 'completed' })
        .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
        .sort({ date: -1 })
        .limit(3),
      Appointment.find({
        patient: patient._id,
        date: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
        status: { $in: ['Requested', 'Confirmed'] },
      })
        .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
        .sort({ date: 1 })
        .limit(3),
      LabReport.find({ patient: patient._id }).sort({ testDate: -1 }).limit(3),
      HealthMeasurement.findOne({ patient: patient._id }).sort({ date: -1 }),
      Consultation.countDocuments({ patient: patient._id, status: 'completed' }),
      Promise.all([
        Consultation.countDocuments({ patient: patient._id }),
        Prescription.countDocuments({ patient: patient._id }),
        LabReport.countDocuments({ patient: patient._id }),
        MedicalDocument.countDocuments({ patient: patient._id }),
      ]).then((counts) => counts.reduce((a, b) => a + b, 0)),
    ]);

    // Extract current active medicines from active prescriptions
    const currentMedicines = [];
    prescriptions.forEach((rx) => {
      rx.medicines.forEach((med) => {
        if (med.status === 'Active') {
          currentMedicines.push({
            ...med.toObject(),
            prescriptionId: rx.prescriptionId,
            doctorRef: rx.doctor,
          });
        }
      });
    });

    const user = await User.findById(patient.user).select('name email phone avatar');

    res.status(200).json({
      success: true,
      data: {
        patient: {
          ...patient.toObject(),
          user,
        },
        counts: {
          activeConditions: activeConditions.length,
          currentMedicines: currentMedicines.length,
          totalConsultations: totalConsultationsCount,
          upcomingAppointments: upcomingAppointments.length,
          totalRecords: totalRecordsCount,
          allergiesCount: allergies.length,
        },
        activeConditions,
        allergies,
        currentMedicines,
        recentConsultations,
        upcomingAppointments,
        recentReports,
        latestVitals,
      },
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get complete medical history (Past diseases, surgeries, hospitalizations, vaccinations, family history)
// @route   GET /api/patients/:patientId/history
export const getPatientHistory = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    let history = await MedicalHistory.findOne({ patient: patient._id });
    if (!history) {
      history = await MedicalHistory.create({
        patient: patient._id,
        pastDiseases: [],
        surgeries: [],
        hospitalizations: [],
        vaccinations: [],
        familyHistory: [],
      });
    }

    res.status(200).json({
      success: true,
      data: history,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Update medical history categories
// @route   POST /api/patients/:patientId/history/entry
export const addHistoryEntry = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const { category, entry } = req.body;

    if (!category || !entry) {
      return res.status(400).json({ success: false, message: 'Category and entry details are required.' });
    }

    let history = await MedicalHistory.findOne({ patient: patient._id });
    if (!history) {
      history = await MedicalHistory.create({ patient: patient._id });
    }

    if (category === 'pastDiseases') {
      history.pastDiseases.push(entry);
    } else if (category === 'surgeries') {
      history.surgeries.push(entry);
    } else if (category === 'hospitalizations') {
      history.hospitalizations.push(entry);
    } else if (category === 'vaccinations') {
      history.vaccinations.push(entry);
    } else if (category === 'familyHistory') {
      history.familyHistory.push(entry);
    } else {
      return res.status(400).json({ success: false, message: 'Invalid medical history category.' });
    }

    await history.save();

    res.status(201).json({
      success: true,
      data: history,
      message: 'Medical history entry added successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get chronological medical timeline
// @route   GET /api/patients/:patientId/timeline
export const getPatientTimeline = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const { sort = 'desc', type, year } = req.query;

    const [consultations, prescriptions, reports, history, conditions, allergies, vitals] = await Promise.all([
      Consultation.find({ patient: patient._id, status: 'completed' })
        .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
        .lean(),
      Prescription.find({ patient: patient._id })
        .populate({ path: 'doctor', populate: { path: 'user', select: 'name' } })
        .lean(),
      LabReport.find({ patient: patient._id }).lean(),
      MedicalHistory.findOne({ patient: patient._id }).lean(),
      MedicalCondition.find({ patient: patient._id }).lean(),
      Allergy.find({ patient: patient._id }).lean(),
      HealthMeasurement.find({ patient: patient._id }).sort({ date: -1 }).limit(15).lean(),
    ]);

    const events = [];

    // 1. Consultations
    consultations.forEach((c) => {
      events.push({
        id: c._id,
        recordId: c.consultationId,
        eventType: 'Consultation',
        title: `Clinical Consultation: ${c.visitType}`,
        subtitle: c.chiefComplaint,
        date: c.date,
        doctor: c.doctor?.user?.name || 'Authorized Physician',
        doctorSpecialization: c.doctor?.specialization || 'General Medicine',
        clinic: c.doctor?.clinicName || 'MediVault Clinic',
        diagnoses: c.diagnoses?.map((d) => d.name).join(', ') || 'Clinical Evaluation',
        treatmentPlan: c.notes?.treatmentPlan || '',
        precautions: c.notes?.precautions || '',
        details: c.notes?.clinicalNotes || c.chiefComplaint,
        raw: c,
      });
    });

    // 2. Prescriptions
    prescriptions.forEach((p) => {
      const medList = p.medicines?.map((m) => `${m.name} (${m.dosage}, ${m.frequency})`).join('; ');
      events.push({
        id: p._id,
        recordId: p.prescriptionId,
        eventType: 'Prescription',
        title: `Prescription Issued: ${p.diagnosisName || 'Medical Treatment'}`,
        subtitle: `${p.medicines?.length || 0} medications prescribed`,
        date: p.prescriptionDate,
        doctor: p.doctor?.user?.name || 'Prescribing Doctor',
        doctorSpecialization: p.doctor?.specialization || '',
        clinic: p.doctor?.clinicName || 'MediVault Clinic',
        medicines: medList,
        instructions: p.generalInstructions,
        raw: p,
      });
    });

    // 3. Lab Reports
    reports.forEach((r) => {
      events.push({
        id: r._id,
        recordId: r.reportId,
        eventType: 'Lab Report',
        title: `Diagnostic Test: ${r.reportName}`,
        subtitle: `${r.testType} - ${r.laboratory}`,
        date: r.testDate,
        doctor: r.doctorName || 'Laboratory Pathologist',
        clinic: r.laboratory,
        details: r.resultSummary || 'Laboratory report completed.',
        fileUrl: r.reportFileUrl,
        raw: r,
      });
    });

    // 4. Conditions Diagnosed
    conditions.forEach((cond) => {
      events.push({
        id: cond._id,
        recordId: `COND-${cond._id.toString().slice(-6)}`,
        eventType: 'Diagnosis',
        title: `Condition Diagnosed: ${cond.conditionName}`,
        subtitle: `Status: ${cond.status} | Severity: ${cond.severity}`,
        date: cond.diagnosisDate,
        doctor: cond.treatingDoctorName || 'Physician',
        details: cond.description || cond.treatmentPlan,
        raw: cond,
      });
    });

    // 5. History: Past diseases, surgeries, hospitalizations, vaccinations
    if (history) {
      history.surgeries?.forEach((s) => {
        events.push({
          id: s._id,
          recordId: `SURG-${s._id.toString().slice(-6)}`,
          eventType: 'Surgery',
          title: `Surgical Procedure: ${s.surgeryName}`,
          subtitle: `Hospital: ${s.hospital}`,
          date: s.date,
          doctor: s.surgeon || 'Attending Surgeon',
          clinic: s.hospital,
          details: `Outcome: ${s.outcome}. Complications: ${s.complications || 'None'}. Reason: ${s.reason}`,
          raw: s,
        });
      });

      history.hospitalizations?.forEach((h) => {
        events.push({
          id: h._id,
          recordId: `HOSP-${h._id.toString().slice(-6)}`,
          eventType: 'Hospitalization',
          title: `Hospital Admission: ${h.hospital}`,
          subtitle: `Reason: ${h.reason}`,
          date: h.admissionDate,
          doctor: h.attendingDoctor || 'Hospital Staff',
          clinic: h.hospital,
          details: `Diagnosis: ${h.diagnosis}. Discharge summary: ${h.dischargeSummary || 'Completed'}`,
          raw: h,
        });
      });

      history.vaccinations?.forEach((v) => {
        events.push({
          id: v._id,
          recordId: `VAC-${v._id.toString().slice(-6)}`,
          eventType: 'Vaccination',
          title: `Vaccine Administered: ${v.vaccineName} (${v.dose})`,
          subtitle: `Provider: ${v.provider || 'Immunization Clinic'}`,
          date: v.date,
          doctor: v.provider || 'Healthcare Provider',
          clinic: v.provider || 'Health Clinic',
          details: `Batch: ${v.batchNumber || 'N/A'}. Next due: ${v.nextDueDate ? new Date(v.nextDueDate).toLocaleDateString() : 'None'}`,
          raw: v,
        });
      });
    }

    // 6. Allergies Recorded
    allergies.forEach((a) => {
      events.push({
        id: a._id,
        recordId: `ALL-${a._id.toString().slice(-6)}`,
        eventType: 'Allergy',
        title: `Allergy Documented: ${a.allergyName}`,
        subtitle: `Type: ${a.allergyType} | Severity: ${a.severity}`,
        date: a.dateIdentified,
        doctor: a.identifiedBy || 'Documented',
        details: `Reaction: ${a.reaction}. Notes: ${a.notes || 'None'}`,
        raw: a,
      });
    });

    // 7. Significant Vitals recorded
    vitals.forEach((v) => {
      if (v.systolicBP || v.heartRate) {
        events.push({
          id: v._id,
          recordId: `VIT-${v._id.toString().slice(-6)}`,
          eventType: 'Vitals',
          title: `Health Vitals Recorded`,
          subtitle: `BP: ${v.systolicBP}/${v.diastolicBP} mmHg | HR: ${v.heartRate} bpm | Temp: ${v.temperature || '98.6'}°F`,
          date: v.date,
          doctor: v.doctorName || (v.recordedBy === 'patient' ? 'Self-Reported by Patient' : 'Clinical Staff'),
          details: `BMI: ${v.bmi || 'Normal'} | SpO2: ${v.oxygenSaturation ? v.oxygenSaturation + '%' : 'Normal'}`,
          raw: v,
        });
      }
    });

    // Filter by type if provided
    let filteredEvents = events;
    if (type && type !== 'All') {
      filteredEvents = filteredEvents.filter((e) => e.eventType.toLowerCase() === type.toLowerCase());
    }

    // Filter by year if provided
    if (year && year !== 'All') {
      filteredEvents = filteredEvents.filter((e) => new Date(e.date).getFullYear().toString() === year.toString());
    }

    // Sort chronologically
    filteredEvents.sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      return sort === 'asc' ? timeA - timeB : timeB - timeA;
    });

    res.status(200).json({
      success: true,
      count: filteredEvents.length,
      data: filteredEvents,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient conditions
// @route   GET /api/patients/:patientId/conditions
export const getPatientConditions = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const conditions = await MedicalCondition.find({ patient: patient._id }).sort({ diagnosisDate: -1 });

    res.status(200).json({
      success: true,
      data: conditions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Add patient condition
// @route   POST /api/patients/:patientId/conditions
export const addPatientCondition = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const { conditionName, description, diagnosisDate, status, severity, treatmentPlan, notes } = req.body;

    if (!conditionName) {
      return res.status(400).json({ success: false, message: 'Condition name is required.' });
    }

    const condition = await MedicalCondition.create({
      patient: patient._id,
      conditionName,
      description: description || '',
      diagnosisDate: diagnosisDate || Date.now(),
      status: status || 'Active',
      severity: severity || 'Moderate',
      treatmentPlan: treatmentPlan || '',
      treatingDoctorName: req.user?.role === 'doctor' ? req.user.name : '',
      notes: notes || '',
    });

    res.status(201).json({
      success: true,
      data: condition,
      message: 'Medical condition recorded successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient allergies
// @route   GET /api/patients/:patientId/allergies
export const getPatientAllergies = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const allergies = await Allergy.find({ patient: patient._id }).sort({ dateIdentified: -1 });

    res.status(200).json({
      success: true,
      data: allergies,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Add patient allergy
// @route   POST /api/patients/:patientId/allergies
export const addPatientAllergy = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const { allergyName, allergyType, reaction, severity, dateIdentified, identifiedBy, notes } = req.body;

    if (!allergyName || !reaction) {
      return res.status(400).json({ success: false, message: 'Allergy name and reaction are required.' });
    }

    const allergy = await Allergy.create({
      patient: patient._id,
      allergyName,
      allergyType: allergyType || 'Other',
      reaction,
      severity: severity || 'Moderate',
      dateIdentified: dateIdentified || Date.now(),
      identifiedBy: identifiedBy || (req.user?.role === 'doctor' ? `Dr. ${req.user.name}` : 'Self-Reported by Patient'),
      notes: notes || '',
    });

    syncAllergyDoc(allergy).catch(() => {});

    res.status(201).json({
      success: true,
      data: allergy,
      message: 'Allergy recorded successfully.',
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete patient allergy
// @route   DELETE /api/patients/:patientId/allergies/:allergyId
export const deletePatientAllergy = async (req, res, next) => {
  try {
    const { allergyId } = req.params;
    await Allergy.findByIdAndDelete(allergyId);
    res.status(200).json({ success: true, message: 'Allergy record removed.' });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient consultations
// @route   GET /api/patients/:patientId/consultations
export const getPatientConsultations = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const consultations = await Consultation.find({ patient: patient._id, status: 'completed' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate('prescriptions')
      .sort({ date: -1 });

    res.status(200).json({
      success: true,
      data: consultations,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient prescriptions
// @route   GET /api/patients/:patientId/prescriptions
export const getPatientPrescriptions = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const prescriptions = await Prescription.find({ patient: patient._id })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone' } })
      .populate('consultation')
      .sort({ prescriptionDate: -1 });

    res.status(200).json({
      success: true,
      data: prescriptions,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient lab reports
// @route   GET /api/patients/:patientId/reports
export const getPatientReports = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const reports = await LabReport.find({ patient: patient._id })
      .populate({ path: 'orderingDoctor', populate: { path: 'user', select: 'name' } })
      .sort({ testDate: -1 });

    res.status(200).json({
      success: true,
      data: reports,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient vitals
// @route   GET /api/patients/:patientId/vitals
export const getPatientVitals = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const vitals = await HealthMeasurement.find({ patient: patient._id }).sort({ date: 1 });

    res.status(200).json({
      success: true,
      data: vitals,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get patient documents
// @route   GET /api/patients/:patientId/documents
export const getPatientDocuments = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req);
    const documents = await MedicalDocument.find({ patient: patient._id }).sort({ date: -1 });

    res.status(200).json({
      success: true,
      data: documents,
    });
  } catch (err) {
    next(err);
  }
};
