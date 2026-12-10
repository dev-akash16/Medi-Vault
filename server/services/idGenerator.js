import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import Consultation from '../models/Consultation.js';
import Prescription from '../models/Prescription.js';
import LabReport from '../models/LabReport.js';
import MedicalDocument from '../models/MedicalDocument.js';
import Appointment from '../models/Appointment.js';

export const generatePatientId = async () => {
  const year = new Date().getFullYear();
  const count = await PatientProfile.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-PAT-${year}-${sequence}`;
};

export const generateDoctorId = async () => {
  const year = new Date().getFullYear();
  const count = await DoctorProfile.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-DOC-${year}-${sequence}`;
};

export const generateConsultationId = async () => {
  const year = new Date().getFullYear();
  const count = await Consultation.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-CON-${year}-${sequence}`;
};

export const generatePrescriptionId = async () => {
  const year = new Date().getFullYear();
  const count = await Prescription.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-RX-${year}-${sequence}`;
};

export const generateReportId = async () => {
  const year = new Date().getFullYear();
  const count = await LabReport.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-REP-${year}-${sequence}`;
};

export const generateDocumentId = async () => {
  const year = new Date().getFullYear();
  const count = await MedicalDocument.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-DOC-${year}-${sequence}`;
};

export const generateAppointmentId = async () => {
  const year = new Date().getFullYear();
  const count = await Appointment.countDocuments();
  const sequence = String(count + 1).padStart(4, '0');
  return `MV-APT-${year}-${sequence}`;
};
