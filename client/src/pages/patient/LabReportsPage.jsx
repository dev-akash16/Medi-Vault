import React, { useState, useEffect } from 'react';
import LabReportCard from '../../components/medical/LabReportCard';
import Button from '../../components/common/Button';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';
import EmptyState from '../../components/common/EmptyState';
import UploadReportModal from '../../components/forms/UploadReportModal';
import api from '../../services/api';
import { FileCheck, UploadCloud, Camera } from 'lucide-react';

export const LabReportsPage = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('All');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [openCameraFirst, setOpenCameraFirst] = useState(false);

  const fetchReports = async () => {
    try {
      const res = await api.get('/patients/me/reports');
      if (res.data.success) {
        setReports(res.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const types = [
    'All',
    'Blood test',
    'CBC',
    'Lipid profile',
    'Blood glucose',
    'Thyroid',
    'Urine test',
    'X-ray',
    'MRI',
    'CT scan',
    'Ultrasound',
    'ECG',
  ];

  const filtered = reports.filter((r) => {
    if (filter === 'All') return true;
    return r.testType?.toLowerCase() === filter.toLowerCase();
  });

  return (
    <div className="space-y-6 [overflow-anchor:none]">
      {/* Header always mounted immediately to keep CLS near 0.00 */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-card flex flex-wrap items-center justify-between gap-4 min-h-[132px]">
        <div>
          <span className="text-xs uppercase font-bold tracking-wider text-medivault-700">Diagnostic Vault</span>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">Laboratory & Diagnostic Reports</h1>
          <p className="text-xs text-slate-500 mt-1 max-w-xl">
            Verified laboratory tests, imaging reports, and camera-scanned prescriptions with AI handwriting detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            icon={Camera}
            onClick={() => {
              setOpenCameraFirst(true);
              setShowUploadModal(true);
            }}
          >
            Scan Report / Rx (Camera)
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={UploadCloud}
            onClick={() => {
              setOpenCameraFirst(false);
              setShowUploadModal(true);
            }}
          >
            Upload Diagnostic Report
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 bg-white p-3 rounded-2xl border border-slate-100">
        {types.map((t) => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
              filter === t
                ? 'bg-medivault-800 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="min-h-[280px]">
        {loading ? (
          <LoadingSkeleton count={3} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileCheck}
            title="No diagnostic reports found"
            description="Uploaded blood tests, camera scans, and imaging reports will be safely archived here."
            actionText="Scan or Upload Report"
            onAction={() => {
              setOpenCameraFirst(false);
              setShowUploadModal(true);
            }}
          />
        ) : (
          <div className="space-y-6">
            {filtered.map((report) => (
              <LabReportCard key={report._id} report={report} />
            ))}
          </div>
        )}
      </div>

      {/* Upload / Camera Scanner Modal */}
      {showUploadModal && (
        <UploadReportModal
          isOpen={showUploadModal}
          initialScannerOpen={openCameraFirst}
          onClose={() => setShowUploadModal(false)}
          onSuccess={fetchReports}
        />
      )}
    </div>
  );
};

export default LabReportsPage;
