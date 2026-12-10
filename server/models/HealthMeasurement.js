import mongoose from 'mongoose';

const healthMeasurementSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    recordedBy: {
      type: String,
      enum: ['doctor', 'patient'],
      required: true,
      default: 'patient',
    },
    doctorRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      default: null,
    },
    doctorName: {
      type: String,
      default: '',
    },
    source: {
      type: String,
      enum: ['Clinical Exam', 'Home Device', 'Wearable', 'Manual Entry'],
      default: 'Manual Entry',
    },
    systolicBP: {
      type: Number,
      default: null,
    },
    diastolicBP: {
      type: Number,
      default: null,
    },
    heartRate: {
      type: Number,
      default: null,
    },
    temperature: {
      type: Number,
      default: null,
    },
    weight: {
      type: Number,
      default: null,
    },
    height: {
      type: Number,
      default: null,
    },
    bmi: {
      type: Number,
      default: null,
    },
    oxygenSaturation: {
      type: Number,
      default: null,
    },
    bloodGlucose: {
      type: Number,
      default: null,
    },
    respiratoryRate: {
      type: Number,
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

export default mongoose.model('HealthMeasurement', healthMeasurementSchema);
