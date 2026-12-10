import mongoose from 'mongoose';

const structuredResultSchema = new mongoose.Schema({
  testName: { type: String, required: true },
  value: { type: String, required: true },
  unit: { type: String, default: '' },
  referenceRange: { type: String, default: '' },
  flag: {
    type: String,
    enum: ['Normal', 'Low', 'High', 'Critical', 'Abnormal', 'Pending'],
    default: 'Normal',
  },
});

const labReportSchema = new mongoose.Schema(
  {
    reportId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      index: true,
    },
    orderingDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      default: null,
    },
    doctorName: {
      type: String,
      default: '',
    },
    reportName: {
      type: String,
      required: true,
      trim: true,
    },
    testType: {
      type: String,
      enum: [
        'Blood test',
        'CBC',
        'Lipid profile',
        'Blood glucose',
        'Thyroid',
        'Urine test',
        'X-ray',
        'MRI',
        'CT scan',
        'Ultrasound',
        'ECG',
        'Biopsy',
        'Other',
      ],
      default: 'Blood test',
    },
    testDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    laboratory: {
      type: String,
      required: true,
      trim: true,
    },
    reportFileUrl: {
      type: String,
      default: '',
    },
    fileName: {
      type: String,
      default: '',
    },
    fileType: {
      type: String,
      default: 'application/pdf',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    resultSummary: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
    structuredResults: [structuredResultSchema],
    consultationRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Consultation',
      default: null,
    },
    diagnosisRef: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('LabReport', labReportSchema);
