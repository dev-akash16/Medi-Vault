import express from 'express';
import {
  createPrescription,
  getPrescriptions,
  getPrescriptionById,
  updatePrescriptionStatus,
} from '../controllers/prescriptionController.js';
import { protect } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles('doctor'), createPrescription);
router.get('/', getPrescriptions);
router.get('/:prescriptionId', getPrescriptionById);
router.patch('/:prescriptionId/status', authorizeRoles('doctor'), updatePrescriptionStatus);

export default router;
