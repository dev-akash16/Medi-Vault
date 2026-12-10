import express from 'express';
import {
  getPatientProfile,
  updateMyProfile,
  getPatientOverview,
  getPatientHistory,
  addHistoryEntry,
  getPatientTimeline,
  getPatientConditions,
  addPatientCondition,
  getPatientAllergies,
  addPatientAllergy,
  deletePatientAllergy,
  getPatientConsultations,
  getPatientPrescriptions,
  getPatientReports,
  getPatientVitals,
  getPatientDocuments,
} from '../controllers/patientController.js';
import { protect } from '../middleware/auth.js';
import { verifyPatientAccess } from '../middleware/accessCheck.js';

const router = express.Router();

router.use(protect);

router.patch('/me', updateMyProfile);

// Specific patient endpoints with access check
router.get('/:patientId', verifyPatientAccess(), getPatientProfile);
router.get('/:patientId/overview', verifyPatientAccess(), getPatientOverview);
router.get('/:patientId/history', verifyPatientAccess('medical_history'), getPatientHistory);
router.post('/:patientId/history/entry', verifyPatientAccess('medical_history'), addHistoryEntry);
router.get('/:patientId/timeline', verifyPatientAccess(), getPatientTimeline);
router.get('/:patientId/conditions', verifyPatientAccess('medical_history'), getPatientConditions);
router.post('/:patientId/conditions', verifyPatientAccess('medical_history'), addPatientCondition);
router.get('/:patientId/allergies', verifyPatientAccess('allergies'), getPatientAllergies);
router.post('/:patientId/allergies', verifyPatientAccess('allergies'), addPatientAllergy);
router.delete('/:patientId/allergies/:allergyId', verifyPatientAccess('allergies'), deletePatientAllergy);
router.get('/:patientId/consultations', verifyPatientAccess('consultations'), getPatientConsultations);
router.get('/:patientId/prescriptions', verifyPatientAccess('prescriptions'), getPatientPrescriptions);
router.get('/:patientId/reports', verifyPatientAccess('reports'), getPatientReports);
router.get('/:patientId/vitals', verifyPatientAccess('vitals'), getPatientVitals);
router.get('/:patientId/documents', verifyPatientAccess('documents'), getPatientDocuments);

export default router;
