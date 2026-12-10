import express from 'express';
import {
  requestAccess,
  getAccessRequests,
  approveAccessRequest,
  rejectAccessRequest,
  getActivePermissions,
  revokeAccess,
} from '../controllers/accessController.js';
import { protect } from '../middleware/auth.js';
import { authorizeRoles } from '../middleware/roleCheck.js';

const router = express.Router();

router.use(protect);

router.post('/request', authorizeRoles('doctor'), requestAccess);
router.get('/requests', getAccessRequests);
router.post('/requests/:requestId/approve', authorizeRoles('patient'), approveAccessRequest);
router.post('/requests/:requestId/reject', authorizeRoles('patient'), rejectAccessRequest);
router.get('/permissions', getActivePermissions);
router.delete('/permissions/:permissionId', authorizeRoles('patient'), revokeAccess);

export default router;
