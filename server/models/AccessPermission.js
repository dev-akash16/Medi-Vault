import mongoose from 'mongoose';

const accessPermissionSchema = new mongoose.Schema(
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
    scopes: {
      type: [String],
      enum: ['medical_history', 'consultations', 'prescriptions', 'reports', 'allergies', 'vitals', 'documents'],
      default: ['medical_history', 'consultations', 'prescriptions', 'reports', 'allergies', 'vitals', 'documents'],
    },
    grantedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      default: null, // null means indefinite until revoked
    },
    status: {
      type: String,
      enum: ['active', 'revoked'],
      default: 'active',
      index: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    accessRequest: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorAccessRequest',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to check active permission efficiently
accessPermissionSchema.index({ patient: 1, doctor: 1, status: 1 });

export default mongoose.model('AccessPermission', accessPermissionSchema);
