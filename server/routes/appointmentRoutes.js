import express from 'express';
import {
  bookAppointment,
  getAppointments,
  updateAppointment,
} from '../controllers/appointmentController.js';
import { protect } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.post('/', bookAppointment);
router.get('/', getAppointments);
router.patch('/:appointmentId', updateAppointment);

export default router;
