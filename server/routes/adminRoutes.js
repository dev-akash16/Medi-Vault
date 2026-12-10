import express from 'express';
import {
  getDashboardStats,
  getUsers,
  updateUserStatus,
  getPendingDoctors,
  verifyDoctor,
  getAuditLogs,
} from '../controllers/adminController.js';
import { protect } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.use(protect);
router.use(authorizeRoles('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/users', getUsers);
router.patch('/users/:userId/status', updateUserStatus);
router.get('/doctors/pending', getPendingDoctors);
router.post('/doctors/:doctorId/verify', verifyDoctor);
router.get('/audit-logs', getAuditLogs);

export default router;
