import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import AccessPermission from '../models/AccessPermission.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import LabReport from '../models/LabReport.js';
import MedicalCondition from '../models/MedicalCondition.js';
import Allergy from '../models/Allergy.js';
import MedicalDocument from '../models/MedicalDocument.js';
import Appointment from '../models/Appointment.js';

// @desc    Role-aware global search
// @route   GET /api/search
export const globalSearch = async (req, res, next) => {
  try {
    const { q } = req.query;
    if (!q || q.trim() === '') {
      return res.status(200).json({ success: true, results: [] });
    }

    const query = q.trim();
    const regex = new RegExp(query, 'i');
    const results = [];

    if (req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      if (!patient) return res.status(200).json({ success: true, results: [] });

      const [conditions, allergies, prescriptions, reports, consultations, documents] = await Promise.all([
        MedicalCondition.find({ patient: patient._id, conditionName: regex }),
        Allergy.find({ patient: patient._id, allergyName: regex }),
        Prescription.find({
          patient: patient._id,
          $or: [
            { prescriptionId: regex },
            { diagnosisName: regex },
            { 'medicines.name': regex },
            { 'medicines.genericName': regex },
          ],
        }),
        LabReport.find({
          patient: patient._id,
          $or: [{ reportName: regex }, { laboratory: regex }, { testType: regex }],
        }),
        Consultation.find({
          patient: patient._id,
          $or: [{ chiefComplaint: regex }, { consultationId: regex }, { 'diagnoses.name': regex }],
        }),
        MedicalDocument.find({
          patient: patient._id,
          $or: [{ title: regex }, { category: regex }],
        }),
      ]);

      conditions.forEach((c) =>
        results.push({
          type: 'Condition',
          title: c.conditionName,
          subtitle: `Status: ${c.status}`,
          link: '/patient/conditions',
        })
      );

      allergies.forEach((a) =>
        results.push({
          type: 'Allergy',
          title: a.allergyName,
          subtitle: `Severity: ${a.severity}`,
          link: '/patient/allergies',
        })
      );

      prescriptions.forEach((p) =>
        results.push({
          type: 'Prescription',
          title: `Prescription ${p.prescriptionId}`,
          subtitle: p.diagnosisName,
          link: '/patient/prescriptions',
        })
      );

      reports.forEach((r) =>
        results.push({
          type: 'Lab Report',
          title: r.reportName,
          subtitle: `${r.testType} - ${r.laboratory}`,
          link: '/patient/lab-reports',
        })
      );

      consultations.forEach((c) =>
        results.push({
          type: 'Consultation',
          title: `Consultation ${c.consultationId}`,
          subtitle: c.chiefComplaint,
          link: '/patient/consultations',
        })
      );

      documents.forEach((d) =>
        results.push({
          type: 'Document',
          title: d.title,
          subtitle: d.category,
          link: '/patient/documents',
        })
      );
    } else if (req.user.role === 'doctor') {
      const doctor = await DoctorProfile.findOne({ user: req.user._id });
      if (!doctor) return res.status(200).json({ success: true, results: [] });

      // Get authorized patient IDs
      const permissions = await AccessPermission.find({ doctor: doctor._id, status: 'active' });
      const authorizedPatientIds = permissions.map((p) => p.patient);

      const [consultations, appointments, authorizedPatients] = await Promise.all([
        Consultation.find({
          doctor: doctor._id,
          $or: [{ consultationId: regex }, { chiefComplaint: regex }],
        }).populate({ path: 'patient', populate: { path: 'user', select: 'name' } }),
        Appointment.find({
          doctor: doctor._id,
          $or: [{ reason: regex }, { appointmentId: regex }],
        }).populate({ path: 'patient', populate: { path: 'user', select: 'name' } }),
        PatientProfile.find({
          _id: { $in: authorizedPatientIds },
          patientId: regex,
        }).populate('user', 'name email'),
      ]);

      authorizedPatients.forEach((p) =>
        results.push({
          type: 'Authorized Patient',
          title: p.user?.name || 'Patient',
          subtitle: `ID: ${p.patientId}`,
          link: `/doctor/patients/${p.patientId}`,
        })
      );

      consultations.forEach((c) =>
        results.push({
          type: 'Consultation',
          title: `Consultation ${c.consultationId}`,
          subtitle: `${c.patient?.user?.name || 'Patient'} - ${c.chiefComplaint}`,
          link: '/doctor/consultations',
        })
      );

      appointments.forEach((a) =>
        results.push({
          type: 'Appointment',
          title: `Appointment ${a.appointmentId}`,
          subtitle: `${a.patient?.user?.name || 'Patient'} - ${a.reason}`,
          link: '/doctor/appointments',
        })
      );
    }

    res.status(200).json({
      success: true,
      count: results.length,
      results,
    });
  } catch (err) {
    next(err);
  }
};
