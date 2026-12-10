import mongoose from 'mongoose';

const pastDiseaseSchema = new mongoose.Schema({
  diseaseName: { type: String, required: true },
  diagnosis: { type: String, default: '' },
  diagnosisDate: { type: Date, default: null },
  startDate: { type: Date, default: null },
  endDate: { type: Date, default: null },
  severity: { type: String, default: 'Moderate' },
  treatment: { type: String, default: '' },
  doctor: { type: String, default: '' },
  hospitalOrClinic: { type: String, default: '' },
  outcome: { type: String, default: 'Resolved' },
  recoveryStatus: { type: String, default: 'Fully Recovered' },
  notes: { type: String, default: '' },
});

const surgerySchema = new mongoose.Schema({
  surgeryName: { type: String, required: true },
  date: { type: Date, required: true },
  hospital: { type: String, default: '' },
  surgeon: { type: String, default: '' },
  reason: { type: String, default: '' },
  outcome: { type: String, default: 'Successful' },
  complications: { type: String, default: 'None' },
  documents: [{ name: String, url: String }],
  notes: { type: String, default: '' },
});

const hospitalizationSchema = new mongoose.Schema({
  hospital: { type: String, required: true },
  admissionDate: { type: Date, required: true },
  dischargeDate: { type: Date, default: null },
  reason: { type: String, default: '' },
  diagnosis: { type: String, default: '' },
  treatment: { type: String, default: '' },
  dischargeSummary: { type: String, default: '' },
  attendingDoctor: { type: String, default: '' },
  notes: { type: String, default: '' },
});

const vaccinationSchema = new mongoose.Schema({
  vaccineName: { type: String, required: true },
  dose: { type: String, default: '1st Dose' },
  date: { type: Date, required: true },
  provider: { type: String, default: '' },
  nextDueDate: { type: Date, default: null },
  certificateUrl: { type: String, default: '' },
  batchNumber: { type: String, default: '' },
  notes: { type: String, default: '' },
});

const familyHistorySchema = new mongoose.Schema({
  relationship: { type: String, required: true },
  disease: { type: String, required: true },
  ageAtDiagnosis: { type: Number, default: null },
  notes: { type: String, default: '' },
});

const medicalHistorySchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      unique: true,
      index: true,
    },
    pastDiseases: [pastDiseaseSchema],
    surgeries: [surgerySchema],
    hospitalizations: [hospitalizationSchema],
    vaccinations: [vaccinationSchema],
    familyHistory: [familyHistorySchema],
    notes: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('MedicalHistory', medicalHistorySchema);
