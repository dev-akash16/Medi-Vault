import LabReport from '../models/LabReport.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { generateReportId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { uploadFileToGCS } from '../services/gcpService.js';
import { syncLabReportDoc } from '../services/cloudSqlService.js';

// @desc    Upload / create lab report
// @route   POST /api/reports
export const createReport = async (req, res, next) => {
  try {
    const {
      patientId,
      reportName,
      testType,
      testDate,
      laboratory,
      resultSummary,
      notes,
      structuredResults,
      consultationRef,
    } = req.body;

    if (!patientId || !reportName || !laboratory) {
      return res.status(400).json({ success: false, message: 'Patient, report name, and laboratory name are required.' });
    }

    let patient = null;
    if (patientId.startsWith('MV-PAT-')) {
      patient = await PatientProfile.findOne({ patientId: patientId.toUpperCase() });
    } else {
      patient = await PatientProfile.findById(patientId);
    }

    if (!patient) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    let fileUrl = '';
    let fileName = '';
    let fileType = 'application/pdf';
    let fileSize = 0;
    let storageProvider = 'Local Encrypted Disk';
    let gcsUri = null;

    if (req.file) {
      fileUrl = `/uploads/${req.file.filename}`;
      fileName = req.file.originalname;
      fileType = req.file.mimetype;
      fileSize = req.file.size;

      // Mirror to private Google Cloud Storage bucket if configured
      const gcsRes = await uploadFileToGCS(req.file.path, req.file.originalname, req.file.mimetype, 'lab-reports');
      if (gcsRes.uploadedToGCS) {
        storageProvider = gcsRes.storageProvider;
        gcsUri = gcsRes.gcsUri;
      }
    } else if (req.body.reportFileUrl) {
      fileUrl = req.body.reportFileUrl;
      fileName = req.body.fileName || 'report_document.pdf';
    }

    let orderingDoctor = null;
    let doctorName = '';
    if (req.user.role === 'doctor') {
      const doc = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
      orderingDoctor = doc?._id;
      doctorName = `Dr. ${req.user.name}`;
    }

    const reportId = await generateReportId();

    let parsedResults = [];
    if (structuredResults) {
      try {
        parsedResults = typeof structuredResults === 'string' ? JSON.parse(structuredResults) : structuredResults;
      } catch (e) {
        parsedResults = [];
      }
    }

    const report = await LabReport.create({
      reportId,
      patient: patient._id,
      orderingDoctor,
      doctorName,
      reportName,
      testType: testType || 'Blood test',
      testDate: testDate || new Date(),
      laboratory,
      reportFileUrl: fileUrl,
      fileName,
      fileType,
      fileSize,
      resultSummary: resultSummary || '',
      notes: notes || '',
      structuredResults: parsedResults,
      consultationRef: consultationRef || null,
    });

    syncLabReportDoc(report).catch(() => {});

    await createNotification({
      recipient: patient.user,
      title: 'New Diagnostic Report Uploaded',
      message: `${reportName} (${testType}) from ${laboratory} is now available in your health vault.`,
      type: 'report',
      link: '/patient/lab-reports',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'LAB_REPORT_UPLOADED',
      targetType: 'LabReport',
      targetId: report._id,
      patient: patient._id,
      purpose: 'Diagnostic report integration',
      req,
    });

    res.status(201).json({
      success: true,
      data: report,
      storageProvider,
      gcsUri,
      message: `Diagnostic report ${reportId} uploaded successfully.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get reports with filters
// @route   GET /api/reports
export const getReports = async (req, res, next) => {
  try {
    const { testType, patientId, search } = req.query;
    let filter = {};

    if (testType && testType !== 'All') {
      filter.testType = testType;
    }

    if (req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      filter.patient = patient._id;
    } else if (req.user.role === 'doctor') {
      if (patientId) {
        let pat = patientId.startsWith('MV-PAT-')
          ? await PatientProfile.findOne({ patientId: patientId.toUpperCase() })
          : await PatientProfile.findById(patientId);
        if (pat) filter.patient = pat._id;
      }
    }

    if (search) {
      filter.$or = [
        { reportName: { $regex: search, $options: 'i' } },
        { laboratory: { $regex: search, $options: 'i' } },
        { resultSummary: { $regex: search, $options: 'i' } },
      ];
    }

    const reports = await LabReport.find(filter)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email avatar' } })
      .populate({ path: 'orderingDoctor', populate: { path: 'user', select: 'name email' } })
      .sort({ testDate: -1 });

    res.status(200).json({
      success: true,
      count: reports.length,
      data: reports,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get report by ID
// @route   GET /api/reports/:reportId
export const getReportById = async (req, res, next) => {
  try {
    const { reportId } = req.params;
    let query = reportId.startsWith('MV-REP-')
      ? { reportId: reportId.toUpperCase() }
      : { _id: reportId };

    const report = await LabReport.findOne(query)
      .populate({ path: 'patient', populate: { path: 'user', select: 'name email phone avatar' } })
      .populate({ path: 'orderingDoctor', populate: { path: 'user', select: 'name email' } });

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    res.status(200).json({
      success: true,
      data: report,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete report
// @route   DELETE /api/reports/:reportId
export const deleteReport = async (req, res, next) => {
  try {
    const { reportId } = req.params;
    await LabReport.findByIdAndDelete(reportId);
    res.status(200).json({ success: true, message: 'Report removed from record.' });
  } catch (err) {
    next(err);
  }
};
