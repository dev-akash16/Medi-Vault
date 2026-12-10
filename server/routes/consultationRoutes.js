import express from 'express';
import {
  createConsultation,
  getConsultationById,
  getConsultations,
  amendConsultation,
} from '../controllers/consultationController.js';
import { protect } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.use(protect);

router.post('/', authorizeRoles('doctor'), createConsultation);
router.get('/', getConsultations);
router.get('/:consultationId', getConsultationById);
router.post('/:consultationId/amend', authorizeRoles('doctor'), amendConsultation);

export default router;
