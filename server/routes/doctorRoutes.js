import express from 'express';
import {
  getMyProfile,
  updateMyProfile,
  getDoctorStats,
  getAuthorizedPatients,
  searchPatients,
  getDoctorById,
} from '../controllers/doctorController.js';
import { protect } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.use(protect);

router.get('/me', authorizeRoles('doctor'), getMyProfile);
router.patch('/me', authorizeRoles('doctor'), updateMyProfile);
router.get('/dashboard-stats', authorizeRoles('doctor'), getDoctorStats);
router.get('/patients', authorizeRoles('doctor'), getAuthorizedPatients);
router.get('/search-patients', authorizeRoles('doctor'), searchPatients);
router.get('/:doctorId', getDoctorById);

export default router;
