import mongoose from 'mongoose';

const medicalConditionSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      index: true,
    },
    conditionName: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    diagnosisDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['Active', 'Under Treatment', 'Controlled', 'Resolved', 'Chronic', 'Historical'],
      default: 'Active',
      index: true,
    },
    severity: {
      type: String,
      enum: ['Mild', 'Moderate', 'Severe', 'Not Specified'],
      default: 'Not Specified',
    },
    treatingDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      default: null,
    },
    treatingDoctorName: {
      type: String,
      default: '',
    },
    treatmentPlan: {
      type: String,
      default: '',
    },
    followUpDate: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('MedicalCondition', medicalConditionSchema);
