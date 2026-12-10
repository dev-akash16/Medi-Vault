import mongoose from 'mongoose';

const doctorAccessRequestSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      index: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: [true, 'Please provide clinical reason for accessing patient records'],
      trim: true,
    },
    requestedScopes: {
      type: [String],
      enum: ['medical_history', 'consultations', 'prescriptions', 'reports', 'allergies', 'vitals', 'documents'],
      default: ['medical_history', 'consultations', 'prescriptions', 'reports', 'allergies', 'vitals', 'documents'],
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'revoked'],
      default: 'pending',
      index: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    responseNotes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('DoctorAccessRequest', doctorAccessRequestSchema);
