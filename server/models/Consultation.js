import mongoose from 'mongoose';

const diagnosisItemSchema = new mongoose.Schema({
  name: { type: String, required: true },
  code: { type: String, default: '' },
  description: { type: String, default: '' },
  severity: {
    type: String,
    enum: ['Mild', 'Moderate', 'Severe', 'Critical', 'Not Specified'],
    default: 'Moderate',
  },
  type: {
    type: String,
    enum: ['Primary', 'Secondary', 'Differential'],
    default: 'Primary',
  },
  status: {
    type: String,
    enum: ['Confirmed', 'Provisional', 'Resolved', 'Refined'],
    default: 'Confirmed',
  },
});

const vitalsSchema = new mongoose.Schema({
  temperature: { type: Number, default: null }, // in °F or °C
  systolicBP: { type: Number, default: null },
  diastolicBP: { type: Number, default: null },
  heartRate: { type: Number, default: null },
  respiratoryRate: { type: Number, default: null },
  oxygenSaturation: { type: Number, default: null },
  height: { type: Number, default: null }, // cm
  weight: { type: Number, default: null }, // kg
  bmi: { type: Number, default: null },
});

const clinicalNotesSchema = new mongoose.Schema({
  clinicalNotes: { type: String, default: '' },
  assessment: { type: String, default: '' },
  treatmentPlan: { type: String, default: '' },
  advice: { type: String, default: '' },
  precautions: { type: String, default: '' },
  lifestyleRecommendations: { type: String, default: '' },
  dietaryRecommendations: { type: String, default: '' },
  warningSigns: { type: String, default: '' },
  followUpInstructions: { type: String, default: '' },
});

const consultationSchema = new mongoose.Schema(
  {
    consultationId: {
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
    date: {
      type: Date,
      default: Date.now,
      index: true,
    },
    visitType: {
      type: String,
      enum: ['In-person', 'Follow-up', 'Teleconsultation', 'Emergency visit', 'Other'],
      default: 'In-person',
    },
    chiefComplaint: {
      type: String,
      required: [true, 'Chief complaint is required'],
      trim: true,
    },
    symptoms: {
      type: String,
      default: '',
    },
    symptomDuration: {
      type: String,
      default: '',
    },
    medicalHistoryReviewed: {
      type: Boolean,
      default: true,
    },
    allergiesReviewed: {
      type: Boolean,
      default: true,
    },
    currentMedicinesReviewed: {
      type: Boolean,
      default: true,
    },
    observations: {
      generalObservations: { type: String, default: '' },
      examinationFindings: { type: String, default: '' },
      vitals: vitalsSchema,
    },
    diagnoses: [diagnosisItemSchema],
    notes: clinicalNotesSchema,
    prescriptions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Prescription',
      },
    ],
    reportsRecommended: [{ type: String }],
    followUpDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'completed', 'amended'],
      default: 'completed',
    },
    amendmentHistory: [
      {
        amendedAt: { type: Date, default: Date.now },
        amendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reason: String,
        notes: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

export default mongoose.model('Consultation', consultationSchema);
