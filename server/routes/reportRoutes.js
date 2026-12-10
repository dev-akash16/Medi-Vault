import express from 'express';
import { createReport, getReports, getReportById, deleteReport } from '../controllers/reportController.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

router.use(protect);

router.post('/', upload.single('file'), createReport);
router.get('/', getReports);
router.get('/:reportId', getReportById);
router.delete('/:reportId', deleteReport);

export default router;
