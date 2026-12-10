import mongoose from 'mongoose';

const allergySchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PatientProfile',
      required: true,
      index: true,
    },
    allergyName: {
      type: String,
      required: true,
      trim: true,
    },
    allergyType: {
      type: String,
      enum: ['Medication', 'Food', 'Environmental', 'Other'],
      default: 'Other',
    },
    reaction: {
      type: String,
      required: true,
      default: '',
    },
    severity: {
      type: String,
      enum: ['Mild', 'Moderate', 'Severe', 'Life-threatening'],
      default: 'Moderate',
    },
    dateIdentified: {
      type: Date,
      default: Date.now,
    },
    identifiedBy: {
      type: String,
      default: 'Physician Assessment',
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

export default mongoose.model('Allergy', allergySchema);
