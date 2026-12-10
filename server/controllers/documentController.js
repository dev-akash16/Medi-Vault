import MedicalDocument from '../models/MedicalDocument.js';
import PatientProfile from '../models/PatientProfile.js';
import DoctorProfile from '../models/DoctorProfile.js';
import { generateDocumentId } from '../services/idGenerator.js';
import { logAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { uploadFileToGCS } from '../services/gcpService.js';

// @desc    Upload document to vault
// @route   POST /api/documents
export const uploadDocument = async (req, res, next) => {
  try {
    const { patientId, title, category, notes, date } = req.body;

    if (!title || !category) {
      return res.status(400).json({ success: false, message: 'Document title and category are required.' });
    }

    let patient = null;
    if (req.user.role === 'patient') {
      patient = await PatientProfile.findOne({ user: req.user._id });
    } else if (patientId) {
      patient = patientId.startsWith('MV-PAT-')
        ? await PatientProfile.findOne({ patientId: patientId.toUpperCase() })
        : await PatientProfile.findById(patientId);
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
      const gcsRes = await uploadFileToGCS(req.file.path, req.file.originalname, req.file.mimetype, 'documents');
      if (gcsRes.uploadedToGCS) {
        storageProvider = gcsRes.storageProvider;
        gcsUri = gcsRes.gcsUri;
      }
    } else if (req.body.fileUrl) {
      fileUrl = req.body.fileUrl;
      fileName = req.body.fileName || 'document.pdf';
    } else {
      return res.status(400).json({ success: false, message: 'Please attach a document file.' });
    }

    const documentId = await generateDocumentId();

    let doctorRef = null;
    let doctorName = '';
    if (req.user.role === 'doctor') {
      const doc = req.doctorProfile || (await DoctorProfile.findOne({ user: req.user._id }));
      doctorRef = doc?._id;
      doctorName = `Dr. ${req.user.name}`;
    }

    const document = await MedicalDocument.create({
      documentId,
      patient: patient._id,
      title,
      category,
      fileUrl,
      fileName,
      fileType,
      fileSize,
      uploadedBy: req.user._id,
      doctorRef,
      doctorName,
      date: date || new Date(),
      notes: notes || '',
    });

    await logAudit({
      actor: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      action: 'DOCUMENT_UPLOADED',
      targetType: 'MedicalDocument',
      targetId: document._id,
      patient: patient._id,
      purpose: 'Health record documentation upload',
      req,
    });

    res.status(201).json({
      success: true,
      data: document,
      storageProvider,
      gcsUri,
      message: `Document "${title}" saved to vault.`,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get documents
// @route   GET /api/documents
export const getDocuments = async (req, res, next) => {
  try {
    const { category, search, patientId } = req.query;
    let filter = {};

    if (category && category !== 'All') {
      filter.category = category;
    }

    if (req.user.role === 'patient') {
      const patient = await PatientProfile.findOne({ user: req.user._id });
      filter.patient = patient._id;
    } else if (patientId) {
      const pat = patientId.startsWith('MV-PAT-')
        ? await PatientProfile.findOne({ patientId: patientId.toUpperCase() })
        : await PatientProfile.findById(patientId);
      if (pat) filter.patient = pat._id;
    }

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { notes: { $regex: search, $options: 'i' } },
        { fileName: { $regex: search, $options: 'i' } },
      ];
    }

    const documents = await MedicalDocument.find(filter)
      .populate({ path: 'uploadedBy', select: 'name email role' })
      .sort({ date: -1 });

    res.status(200).json({
      success: true,
      count: documents.length,
      data: documents,
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete document
// @route   DELETE /api/documents/:documentId
export const deleteDocument = async (req, res, next) => {
  try {
    const { documentId } = req.params;
    await MedicalDocument.findByIdAndDelete(documentId);
    res.status(200).json({ success: true, message: 'Document removed from vault.' });
  } catch (err) {
    next(err);
  }
};
