import mongoose from 'mongoose';

const prescribedMedicineSchema = new mongoose.Schema({
  name: { type: String, required: true },
  brandName: { type: String, default: '' },
  genericName: { type: String, default: '' },
  strength: { type: String, default: '' },
  dosage: { type: String, required: true },
  dosageForm: {
    type: String,
    enum: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Inhaler', 'Drops', 'Other'],
    default: 'Tablet',
  },
  frequency: {
    type: String,
    enum: ['Once daily', 'Twice daily', 'Thrice daily', 'Four times daily', 'As needed', 'Every 8 hours', 'Every 12 hours', 'Other'],
    default: 'Once daily',
  },
  route: {
    type: String,
    enum: ['Oral', 'Topical', 'Intravenous', 'Subcutaneous', 'Inhalation', 'Ophthalmic', 'Other'],
    default: 'Oral',
  },
  duration: { type: String, required: true },
  quantity: { type: Number, default: 1 },
  timing: {
    type: String,
    enum: ['Before meals', 'After meals', 'With meals', 'At bedtime', 'Empty stomach', 'Anytime'],
    default: 'After meals',
  },
  instructions: { type: String, default: '' },
  foodInstructions: { type: String, default: '' },
  startDate: { type: Date, default: Date.now },
  endDate: { type: Date, default: null },
  refills: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ['Active', 'Completed', 'Discontinued', 'Expired'],
    default: 'Active',
  },
});

const prescriptionSchema = new mongoose.Schema(
  {
    prescriptionId: {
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
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorProfile',
      required: true,
      index: true,
    },
    consultation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Consultation',
      default: null,
    },
    prescriptionDate: {
      type: Date,
      default: Date.now,
    },
    diagnosisName: {
      type: String,
      default: '',
    },
    medicines: [prescribedMedicineSchema],
    generalInstructions: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['Draft', 'Active', 'Completed', 'Discontinued', 'Expired'],
      default: 'Active',
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Prescription', prescriptionSchema);
