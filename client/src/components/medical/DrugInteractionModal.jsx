import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import Badge from '../common/Badge';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { Sparkles, ShieldAlert, CheckCircle2, AlertTriangle, Cloud } from 'lucide-react';

export const DrugInteractionModal = ({ isOpen, onClose, patientId = 'me', allowProposedDrug = false }) => {
  const [proposedMedication, setProposedMedication] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const runCheck = async (customDrug = '') => {
    setLoading(true);
    try {
      const payload = customDrug.trim() ? { proposedMedication: customDrug.trim() } : {};
      const res = await api.post(`/ai/check-interactions/${patientId}`, payload);
      if (res.data.success) {
        setResult(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to run drug interaction check.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setProposedMedication('');
      runCheck('');
    }
  }, [isOpen, patientId]);

  const handleProposedSubmit = (e) => {
    e.preventDefault();
    runCheck(proposedMedication);
  };

  const getStatusStyle = (status) => {
    if (status === 'High Risk') return 'bg-rose-50 border-rose-200 text-rose-800';
    if (status === 'Caution' || status === 'Monitor') return 'bg-amber-50 border-amber-200 text-amber-800';
    return 'bg-emerald-50 border-emerald-200 text-emerald-800';
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Drug & Allergy Interaction Safety Check"
      subtitle="Analyzes active prescriptions, allergies, and conditions via Google Gemini AI"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {allowProposedDrug && (
          <form onSubmit={handleProposedSubmit} className="flex items-center gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <input
              type="text"
              value={proposedMedication}
              onChange={(e) => setProposedMedication(e.target.value)}
              placeholder="Optional: Test a proposed medicine (e.g., Amoxicillin 500mg, Ibuprofen)..."
              className="flex-1 text-xs rounded-lg border-slate-300 focus:border-medivault-500 focus:ring-medivault-500"
            />
            <Button type="submit" variant="primary" size="sm" loading={loading} icon={Sparkles}>
              Check Drug
            </Button>
          </form>
        )}

        {loading && !result ? (
          <div className="py-10 text-center text-slate-500 space-y-2">
            <Sparkles className="w-6 h-6 text-cyan-500 animate-pulse mx-auto" />
            <p>Analyzing active prescriptions and patient allergies...</p>
          </div>
        ) : result ? (
          <>
            {/* Provider Badge */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 font-semibold text-[11px]">
                <Cloud className="w-3.5 h-3.5" />
                {result.aiProvider} ({result.aiModel})
              </span>
              <span className="text-slate-500">
                Checked {result.checkedMedicationsCount} medication(s) &bull; {result.allergiesCount} allergy record(s)
              </span>
            </div>

            {/* Overall Safety Summary */}
            <div className={`p-4 rounded-xl border flex items-start gap-3 ${getStatusStyle(result.overallSafetyStatus)}`}>
              {result.overallSafetyStatus === 'Safe' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <div>
                <strong className="block text-sm font-bold">Safety Status: {result.overallSafetyStatus}</strong>
                <p className="mt-1 leading-relaxed">{result.summary}</p>
              </div>
            </div>

            {/* Alerts List */}
            {result.alerts?.length > 0 && (
              <div className="space-y-2.5">
                <h5 className="font-bold text-slate-900 text-sm">Flagged Clinical Notices ({result.alerts.length})</h5>
                {result.alerts.map((alert, idx) => (
                  <div key={idx} className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-1.5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-slate-900 text-xs">{alert.pair}</strong>
                      <Badge variant={alert.severity === 'High' ? 'danger' : 'warning'} size="sm">
                        {alert.severity} Risk
                      </Badge>
                    </div>
                    <p className="text-slate-600 leading-relaxed">{alert.description}</p>
                    <p className="text-[11px] text-medivault-700 font-medium bg-slate-50 p-2 rounded-lg">
                      <strong>Recommendation:</strong> {alert.clinicalRecommendation}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Disclaimer */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-2 text-slate-500 text-[11px]">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <p>{result.disclaimer}</p>
            </div>
          </>
        ) : null}
      </div>
    </Modal>
  );
};

export default DrugInteractionModal;
