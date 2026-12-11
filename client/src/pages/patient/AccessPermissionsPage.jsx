import React, { useState, useEffect } from 'react';
import Button from '../../components/common/Button';
import Badge from '../../components/common/Badge';
import LoadingSkeleton from '../../components/common/LoadingSkeleton';
import EmptyState from '../../components/common/EmptyState';
import api from '../../services/api';
import { formatDoctorName } from '../../utils/formatters';
import { showActionToast } from '../../utils/notifyToast';
import { KeyRound, Check, X, Lock } from 'lucide-react';

export const AccessPermissionsPage = () => {
  const [permissions, setPermissions] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const fetchData = async () => {
    try {
      const [permRes, reqRes] = await Promise.all([
        api.get('/access/permissions'),
        api.get('/access/requests'),
      ]);

      if (permRes.data.success) {
        setPermissions(permRes.data.data);
      }
      if (reqRes.data.success) {
        setRequests(reqRes.data.data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleApprove = async (reqItem) => {
    const requestId = reqItem._id;
    const doctorLabel = formatDoctorName(reqItem.doctor?.user?.name);
    const prevRequests = requests;
    const prevPermissions = permissions;

    // Instant UI update + bottom-right floating toast (< 10ms response, zero page jump)
    setProcessingId(requestId);
    setRequests((prev) => prev.map((r) => (r._id === requestId ? { ...r, status: 'approved' } : r)));
    setPermissions((prev) => {
      const exists = prev.some((p) => p.doctor?._id === reqItem.doctor?._id && p.status === 'active');
      if (exists) return prev;
      return [
        {
          _id: `optimistic-${requestId}`,
          doctor: reqItem.doctor,
          scopes: reqItem.requestedScopes || [],
          grantedAt: new Date().toISOString(),
          status: 'active',
        },
        ...prev,
      ];
    });

    showActionToast({
      title: 'Consent Granted',
      message: `${doctorLabel} can now view your approved medical records.`,
      variant: 'success',
    });

    try {
      const res = await api.post(`/access/requests/${requestId}/approve`, {});
      if (res.data.success) {
        fetchData();
      } else {
        setRequests(prevRequests);
        setPermissions(prevPermissions);
        showActionToast({ title: 'Approval Failed', message: 'Could not approve doctor request.', variant: 'error' });
      }
    } catch (err) {
      setRequests(prevRequests);
      setPermissions(prevPermissions);
      showActionToast({ title: 'Approval Failed', message: 'Could not approve doctor request.', variant: 'error' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (reqItem) => {
    const requestId = reqItem._id;
    const doctorLabel = formatDoctorName(reqItem.doctor?.user?.name);
    const prevRequests = requests;

    setProcessingId(requestId);
    setRequests((prev) => prev.map((r) => (r._id === requestId ? { ...r, status: 'rejected' } : r)));
    showActionToast({
      title: 'Request Declined',
      message: `Access request from ${doctorLabel} has been declined.`,
      variant: 'info',
    });

    try {
      const res = await api.post(`/access/requests/${requestId}/reject`, {
        responseNotes: 'Declined by patient',
      });
      if (res.data.success) {
        fetchData();
      } else {
        setRequests(prevRequests);
        showActionToast({ title: 'Action Failed', message: 'Failed to reject request.', variant: 'error' });
      }
    } catch (err) {
      setRequests(prevRequests);
      showActionToast({ title: 'Action Failed', message: 'Failed to reject request.', variant: 'error' });
    } finally {
      setProcessingId(null);
    }
  };

  const handleRevoke = async (permItem) => {
    const permissionId = permItem._id;
    if (
      !window.confirm(
        "Are you sure you want to revoke this doctor's access to your medical records? They will be immediately blocked from viewing your clinical history."
      )
    ) {
      return;
    }

    const doctorLabel = formatDoctorName(permItem.doctor?.user?.name);
    const prevPermissions = permissions;

    setPermissions((prev) => prev.filter((p) => p._id !== permissionId));
    showActionToast({
      title: 'Access Revoked',
      message: `${doctorLabel} has been blocked from viewing your records.`,
      variant: 'info',
    });

    try {
      const res = await api.delete(`/access/permissions/${permissionId}`);
      if (res.data.success) {
        fetchData();
      } else {
        setPermissions(prevPermissions);
        showActionToast({ title: 'Revoke Failed', message: 'Failed to revoke access.', variant: 'error' });
      }
    } catch (err) {
      setPermissions(prevPermissions);
      showActionToast({ title: 'Revoke Failed', message: 'Failed to revoke access.', variant: 'error' });
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-8 [overflow-anchor:none]">
      {/* Header always mounted immediately to keep CLS near 0.00 */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-card min-h-[132px]">
        <span className="text-xs uppercase font-bold tracking-wider text-medivault-700">Consent & Privacy Control</span>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">Doctor Access Permissions</h1>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          MediVault enforces strict patient-consent-based access. Only physicians you explicitly approve can view your medical history, and you can revoke access at any time with immediate effect.
        </p>
      </div>

      {/* PENDING REQUESTS SECTION */}
      <div className="space-y-4 min-h-[148px] [contain:layout]">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-amber-600" />
          <h3 className="text-lg font-bold text-slate-900">
            Pending Doctor Access Requests ({loading ? '...' : pendingRequests.length})
          </h3>
        </div>

        {loading ? (
          <div className="h-[74px] bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse flex items-center justify-between">
            <div className="h-3.5 bg-slate-200 rounded w-1/3" />
            <div className="h-7 bg-slate-100 rounded-lg w-28" />
          </div>
        ) : pendingRequests.length === 0 ? (
          <div className="p-6 bg-white rounded-2xl border border-slate-200/80 text-center text-xs text-slate-500 min-h-[74px] flex items-center justify-center">
            No incoming access requests pending your review.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingRequests.map((req) => (
              <div
                key={req._id}
                className="bg-amber-50/50 rounded-2xl border border-amber-200 p-6 flex flex-wrap items-start justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider bg-amber-200 text-amber-900 px-2 py-0.5 rounded">
                      Action Required
                    </span>
                    <span className="text-xs text-slate-500 font-mono">
                      Requested {new Date(req.requestedAt).toLocaleDateString()}
                    </span>
                  </div>

                  <h4 className="text-base font-bold text-slate-900">
                    {formatDoctorName(req.doctor?.user?.name)}
                  </h4>

                  <p className="text-xs text-slate-600">
                    Specialization: <strong>{req.doctor?.specialization}</strong> • Clinic: <strong>{req.doctor?.clinicName || 'MediVault Clinic'}</strong>
                  </p>

                  <div className="p-3 bg-white rounded-xl border border-amber-200/60 text-xs text-slate-800">
                    <strong>Stated Clinical Reason: </strong>
                    <span className="italic text-slate-700">"{req.reason}"</span>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-1">
                    <span className="text-[10px] text-slate-500 mr-1 self-center">Requested scopes:</span>
                    {req.requestedScopes?.map((scope, idx) => (
                      <span key={idx} className="text-[10px] bg-slate-200/80 text-slate-800 px-2 py-0.5 rounded-full font-mono">
                        {scope}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-center">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Check}
                    disabled={processingId === req._id}
                    onClick={() => handleApprove(req)}
                  >
                    Grant Consent
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={X}
                    disabled={processingId === req._id}
                    className="text-rose-600 hover:bg-rose-50"
                    onClick={() => handleReject(req)}
                  >
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ACTIVE AUTHORIZED DOCTORS SECTION */}
      <div className="space-y-4 min-h-[280px] [contain:layout]">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-emerald-600" />
          <h3 className="text-lg font-bold text-slate-900">
            Currently Authorized Doctors ({loading ? '...' : permissions.length})
          </h3>
        </div>

        {loading ? (
          <LoadingSkeleton count={2} />
        ) : permissions.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="No authorized doctors"
            description="When you grant permission to a doctor, they will be listed here with options to manage or revoke access."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {permissions.map((perm) => (
              <div
                key={perm._id}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-6 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-bold text-slate-900">
                          {formatDoctorName(perm.doctor?.user?.name)}
                        </h4>
                        <Badge variant="verified">Authorized</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {perm.doctor?.specialization} • {perm.doctor?.clinicName || 'Clinic'}
                      </p>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl text-xs text-slate-600 space-y-1">
                    <div>
                      <strong>Granted on: </strong>
                      {new Date(perm.grantedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                    </div>
                    <div>
                      <strong>Permitted Scopes: </strong>
                      <span className="text-slate-500 font-mono text-[11px]">
                        {perm.scopes?.join(', ') || 'All clinical records'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400">Doctor ID: {perm.doctor?.doctorId}</span>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleRevoke(perm)}
                  >
                    Revoke Access
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AccessPermissionsPage;
