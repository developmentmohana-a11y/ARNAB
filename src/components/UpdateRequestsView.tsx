import { useState } from 'react';
import { X, Check, Ban, Loader2 } from 'lucide-react';
import { ProjectRecord, UpdateRequestRecord, UserProfile } from '../lib/types';
import { EDITABLE_REQUEST_FIELDS } from '../lib/validation';

export function UpdateRequestsView({
  user,
  requests,
  onReview,
}: {
  user: UserProfile;
  requests: UpdateRequestRecord[];
  onReview: (req: UpdateRequestRecord, decision: 'Approved' | 'Rejected', remark: string) => Promise<void>;
}) {
  const isAdmin = user.role === 'admin';
  const [rejectTarget, setRejectTarget] = useState<UpdateRequestRecord | null>(null);
  const [rejectRemark, setRejectRemark] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Update Request Tokens</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          {isAdmin
            ? 'Review field correction tokens proposed by Assistant and Junior Engineers.'
            : 'Track the status of your proposed project data corrections.'}
        </p>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse min-w-[960px]">
          <thead>
            <tr className="bg-navy-900 text-white text-left">
              <th className="py-2.5 px-2.5 font-semibold">Token ID</th>
              <th className="py-2.5 px-2.5 font-semibold">Date</th>
              <th className="py-2.5 px-2.5 font-semibold">Sl / Case No</th>
              <th className="py-2.5 px-2.5 font-semibold">Project</th>
              <th className="py-2.5 px-2.5 font-semibold">Requested By</th>
              <th className="py-2.5 px-2.5 font-semibold">Field</th>
              <th className="py-2.5 px-2.5 font-semibold">Old Value</th>
              <th className="py-2.5 px-2.5 font-semibold">Proposed New</th>
              <th className="py-2.5 px-2.5 font-semibold">Reason</th>
              <th className="py-2.5 px-2.5 font-semibold">Status</th>
              <th className="py-2.5 px-2.5 font-semibold text-right">Action / Remark</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {requests.map((r) => {
              const cls =
                r.status === 'Approved'
                  ? 'bg-emerald-50 text-emerald-700'
                  : r.status === 'Rejected'
                  ? 'bg-red-50 text-red-700'
                  : 'bg-amber-50 text-amber-800';
              return (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-2.5 font-mono font-semibold whitespace-nowrap">{r.tokenId}</td>
                  <td className="py-2.5 px-2.5 font-mono text-slate-500 whitespace-nowrap">{r.displayTime}</td>
                  <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">{r.slNo} / {r.caseRecord}</td>
                  <td className="py-2.5 px-2.5 font-medium text-slate-900">{r.projectName}</td>
                  <td className="py-2.5 px-2.5 text-slate-700">{r.requestedBy}</td>
                  <td className="py-2.5 px-2.5 text-slate-700">{r.fieldName}</td>
                  <td className="py-2.5 px-2.5 text-slate-500">{r.oldValue || '-'}</td>
                  <td className="py-2.5 px-2.5 font-semibold text-navy-900">{r.newValue}</td>
                  <td className="py-2.5 px-2.5 text-slate-600">{r.reason}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded font-medium ${cls}`}>{r.status}</span>
                  </td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    {isAdmin && r.status === 'Pending' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          disabled={busyId === r.id}
                          onClick={async () => {
                            setBusyId(r.id);
                            try {
                              await onReview(r, 'Approved', 'Approved by Admin');
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 rounded hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {busyId === r.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                          Approve
                        </button>
                        <button
                          disabled={busyId === r.id}
                          onClick={() => {
                            setRejectTarget(r);
                            setRejectRemark('');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-red-700 border border-red-200 rounded hover:bg-red-50"
                        >
                          <Ban className="w-3 h-3" /> Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-500">{r.adminRemark || '-'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {requests.length === 0 && (
              <tr><td colSpan={11} className="py-8 text-center text-slate-500">No update request tokens found.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {rejectTarget && (
        <div className="fixed inset-0 z-[75] bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-xl border border-slate-200 shadow-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Reject Token {rejectTarget.tokenId}</h3>
              <button onClick={() => setRejectTarget(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
            </div>
            <textarea
              rows={3}
              value={rejectRemark}
              onChange={(e) => setRejectRemark(e.target.value)}
              placeholder="Enter reason for rejection..."
              className="w-full text-sm border border-slate-300 rounded-lg px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setRejectTarget(null)} className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
              <button
                onClick={async () => {
                  await onReview(rejectTarget, 'Rejected', rejectRemark || 'Rejected by Admin');
                  setRejectTarget(null);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ProposeUpdateModal({
  project,
  onClose,
  onSubmit,
}: {
  project: ProjectRecord | null;
  onClose: () => void;
  onSubmit: (
    project: ProjectRecord,
    fieldKey: string,
    fieldName: string,
    oldValue: string,
    newValue: string,
    reason: string
  ) => Promise<void>;
}) {
  const [fieldKey, setFieldKey] = useState(EDITABLE_REQUEST_FIELDS[0].key);
  const [newValue, setNewValue] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!project) return null;

  const fieldObj = EDITABLE_REQUEST_FIELDS.find((f) => f.key === fieldKey) || EDITABLE_REQUEST_FIELDS[0];
  const oldVal = String((project as unknown as Record<string, unknown>)[fieldKey] ?? '');

  return (
    <div className="fixed inset-0 z-[75] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-navy-900 text-white">
          <h3 className="text-sm font-semibold">Propose Field Update (Token)</h3>
          <button onClick={onClose} className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            try {
              await onSubmit(project, fieldObj.key, fieldObj.label, oldVal, newValue, reason);
              setNewValue('');
              setReason('');
              onClose();
            } finally {
              setSubmitting(false);
            }
          }}
          className="p-5 space-y-3 text-xs"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">Field to Correct</label>
            <select value={fieldKey} onChange={(e) => setFieldKey(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white">
              {EDITABLE_REQUEST_FIELDS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Current Value</label>
            <input readOnly value={oldVal} className="w-full border border-slate-200 bg-slate-50 rounded-lg px-2.5 py-2 text-slate-600" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Proposed New Value *</label>
            <input required value={newValue} onChange={(e) => setNewValue(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Reason for Update *</label>
            <textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-saffron-600 rounded-lg hover:bg-amber-700 disabled:opacity-50">
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Submit Token
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
