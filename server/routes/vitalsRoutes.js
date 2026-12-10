import express from 'express';
import { addMeasurement, getMeasurements } from '../controllers/vitalsController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.post('/', addMeasurement);
router.get('/', getMeasurements);

export default router;
