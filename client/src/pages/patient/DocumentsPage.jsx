import React, { useState, useEffect } from 'react';
import DocumentCard from '../../components/medical/DocumentCard';
import Button from '../../components/common/Button';
import Modal from '../../components/common/Modal';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';
import EmptyState from '../../components/common/EmptyState';
import CameraScannerPanel from '../../components/forms/CameraScannerPanel';
import api from '../../services/api';
import { showActionToast } from '../../utils/notifyToast';
import { FolderOpen, UploadCloud, Search, Camera } from 'lucide-react';

export const DocumentsPage = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');

  // Upload & Scanner Modal
  const [showModal, setShowModal] = useState(false);
  const [openCameraFirst, setOpenCameraFirst] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [title, setTitle] = useState('');
  const [docCategory, setDocCategory] = useState('Hospital discharge summaries');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchDocuments = async () => {
    try {
      const res = await api.get('/documents');
      if (res.data.success) {
        setDocuments(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  const handleDelete = async (id) => {
    try {
      await api.delete(`/documents/${id}`);
      showActionToast({ title: 'Document Removed', message: 'Document removed from your vault.', variant: 'info' });
      fetchDocuments();
    } catch (err) {
      showActionToast({ title: 'Delete Failed', message: 'Failed to remove document.', variant: 'error' });
    }
  };

  const handleScanComplete = ({ file, scanResult }) => {
    if (file) setSelectedFile(file);
    if (!scanResult) return;

    if (scanResult.title) setTitle(scanResult.title);

    if (scanResult.documentType === 'Handwritten Prescription' || scanResult.handwritingDetected) {
      setDocCategory('Prescriptions');
    } else if (scanResult.documentType === 'Lab Report') {
      setDocCategory('Lab reports');
    } else if (scanResult.documentType === 'Discharge Summary') {
      setDocCategory('Hospital discharge summaries');
    }

    const medLines = (scanResult.extractedMedicines || [])
      .map((m) => `- ${m.name}${m.dosage ? ` (${m.dosage})` : ''}${m.frequency ? `, ${m.frequency}` : ''}`)
      .join('\n');

    const fullNotes = [
      scanResult.summary,
      medLines ? `Detected Prescription Medicines:\n${medLines}` : '',
      scanResult.transcribedText ? `Transcribed Handwriting / Text:\n${scanResult.transcribedText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    if (fullNotes) setNotes(fullNotes);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!title || !selectedFile) {
      showActionToast({ title: 'Missing Details', message: 'Document title and scanned/attached file are required.', variant: 'error' });
      return;
    }

    setModalLoading(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('category', docCategory);
      formData.append('notes', notes);
      formData.append('file', selectedFile);

      const res = await api.post('/documents', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        showActionToast({ title: 'Document Archived', message: 'Medical document saved securely in Document Vault.', variant: 'success' });
        fetchDocuments();
        setShowModal(false);
        setTitle('');
        setNotes('');
        setSelectedFile(null);
      }
    } catch (err) {
      showActionToast({
        title: 'Upload Failed',
        message: err.response?.data?.message || 'Failed to upload document.',
        variant: 'error',
      });
    } finally {
      setModalLoading(false);
    }
  };

  const categories = [
    'All',
    'Prescriptions',
    'Lab reports',
    'Hospital discharge summaries',
    'Insurance documents',
    'Medical certificates',
    'Imaging reports',
    'Surgery documents',
    'Vaccination certificates',
    'Other healthcare documents',
  ];

  const filtered = documents.filter((d) => {
    if (category !== 'All' && d.category !== category) return false;
    if (search && !d.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-6 [overflow-anchor:none]">
      {/* Header always mounted immediately to keep CLS near 0.00 */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-card flex flex-wrap items-center justify-between gap-4 min-h-[132px]">
        <div>
          <span className="text-xs uppercase font-bold tracking-wider text-medivault-700">Encrypted Repository</span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">Medical Document Vault</h1>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            Scan handwritten prescriptions or upload discharge summaries, surgery records, and certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={Camera}
            onClick={() => {
              setOpenCameraFirst(true);
              setShowModal(true);
            }}
          >
            Scan Rx / Document (Camera)
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={UploadCloud}
            onClick={() => {
              setOpenCameraFirst(false);
              setShowModal(true);
            }}
          >
            Upload Medical Document
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-100">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-2xl">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                category === c
                  ? 'bg-medivault-800 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search documents..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 focus:bg-white"
          />
        </div>
      </div>

      <div className="min-h-[260px]">
        {loading ? (
          <LoadingSkeleton count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FolderOpen}
            title="No documents in this category"
            description="Scan handwritten prescriptions or upload medical certificates, discharge forms, and imaging PDFs."
            actionText="Scan or Upload Document"
            onAction={() => {
              setOpenCameraFirst(false);
              setShowModal(true);
            }}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((doc) => (
              <DocumentCard key={doc._id} document={doc} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </div>

      {/* Upload & Camera Scanner Modal */}
      {showModal && (
        <Modal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title="Scan or Upload Medical Document"
          subtitle="Use your camera to auto-detect handwritten prescriptions or upload a PDF/image"
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
            <CameraScannerPanel onScanComplete={handleScanComplete} defaultExpanded={openCameraFirst} />

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Document Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. Discharge Summary or Scanned Prescription"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              >
                {categories.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Attach File (Auto-attached after Camera Scan) *</label>
              <input
                type="file"
                required={!selectedFile}
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={(e) => setSelectedFile(e.target.files[0])}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs"
              />
              {selectedFile && (
                <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                  Attached: {selectedFile.name}
                </p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Notes / Summary</label>
              <textarea
                rows={2}
                placeholder="Brief summary or details about this document"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
              <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" loading={modalLoading} icon={UploadCloud}>
                Upload Document
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default DocumentsPage;
