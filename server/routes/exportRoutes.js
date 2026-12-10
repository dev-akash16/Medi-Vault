import express from 'express';
import { exportPatientRecords } from '../controllers/exportController.js';
import { protect } from '../middleware/auth.js';
import { verifyPatientAccess } from '../middleware/accessCheck.js';

const router = express.Router();

router.use(protect);
router.get('/:patientId', verifyPatientAccess(), exportPatientRecords);

export default router;
