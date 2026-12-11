import express from 'express';
import {
  summarizeHistory,
  explainReport,
  checkInteractions,
  patientCareAssistant,
  scanMedicalDocument,
  getCloudTelemetry,
} from '../controllers/aiController.js';
import { protect } from '../middleware/auth.js';
import { verifyPatientAccess } from '../middleware/accessCheck.js';

const router = express.Router();

router.use(protect);
router.get('/gcp-status', getCloudTelemetry);
router.post('/patient-assistant', patientCareAssistant);
router.post('/scan-document', scanMedicalDocument);
router.post('/summarize-history/:patientId', verifyPatientAccess(), summarizeHistory);
router.post('/check-interactions/:patientId', verifyPatientAccess(), checkInteractions);
router.post('/explain-report/:reportId', explainReport);

export default router;
