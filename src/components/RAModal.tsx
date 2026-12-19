import { useState } from 'react';
import { X, Camera, Upload, AlertTriangle, Loader2, CheckCircle2 } from 'lucide-react';
import { CompressedPhotoResult, ProjectRecord, UserProfile } from '../lib/types';
import { formatRupees } from '../lib/validation';
import { compressImageToDataUrl, requestCurrentGeoLabel } from '../lib/imageUtils';
import { CameraCaptureModal } from './CameraCaptureModal';

interface RAModalProps {
  project: ProjectRecord | null;
  user: UserProfile;
  onClose: () => void;
  onSubmit: (project: ProjectRecord, amount: number, billPhoto: CompressedPhotoResult) => Promise<void>;
}

export function RAModal({ project, user, onClose, onSubmit }: RAModalProps) {
  const [amount, setAmount] = useState('');
  const [billPhoto, setBillPhoto] = useState<CompressedPhotoResult | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  if (!project) return null;

  const balance = project.sanctionedRs - project.totalExpRs;
  const numAmt = Number(amount || 0);
  const afterBal = balance - numAmt;
  const isOver = numAmt > 0 && afterBal < 0;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setCompressing(true);
    try {
      const geo = await requestCurrentGeoLabel(3000);
      const res = await compressImageToDataUrl(file, file.name, file.size, {
        enabled: true,
        label: `RA Bill Phase ${project.billCount + 1}`,
        projectLine: `Sl ${project.slNo} · ${project.caseRecord || project.name}`,
        actorName: user.name,
        geoLabel: geo,
      });
      setBillPhoto(res);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to compress bill photo.');
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numAmt <= 0) {
      setErrMsg('Enter a valid expenditure amount greater than 0.');
      return;
    }
    if (!billPhoto) {
      setErrMsg('Please capture or upload the bill photograph.');
      return;
    }
    setErrMsg('');
    setSubmitting(true);
    try {
      await onSubmit(project, numAmt, billPhoto);
      setAmount('');
      setBillPhoto(null);
      onClose();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Failed to submit RA bill.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 bg-navy-900 text-white">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">Add Running Account (RA) Expenditure</h3>
              <p className="text-xs text-slate-300 truncate">
                Phase {project.billCount + 1} · {project.name}
              </p>
            </div>
            <button onClick={onClose} className="p-1 text-slate-300 hover:text-white rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-3">
              <div>
                <div className="text-[11px] text-slate-500">Sanctioned</div>
                <div className="text-xs font-semibold font-mono tabular-nums text-slate-900">
                  {formatRupees(project.sanctionedRs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Prev. Spent</div>
                <div className="text-xs font-semibold font-mono tabular-nums text-slate-900">
                  {formatRupees(project.totalExpRs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Balance</div>
                <div className={`text-xs font-semibold font-mono tabular-nums ${balance < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                  {formatRupees(balance)}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Current Phase Expenditure (₹) *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 125000"
                className="w-full text-sm font-mono border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
              {numAmt > 0 && (
                <div className={`mt-1.5 text-xs flex items-center gap-1.5 font-mono tabular-nums ${isOver ? 'text-red-700' : 'text-emerald-700'}`}>
                  {isOver ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  {isOver
                    ? `Warning: Exceeds balance by ${formatRupees(Math.abs(afterBal))}`
                    : `Remaining balance after this bill: ${formatRupees(afterBal)}`}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bill / Voucher Photo *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800"
                >
                  <Camera className="w-4 h-4" /> Snap with Camera
                </button>
                <label className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4" /> Upload File
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
              </div>

              {compressing && (
                <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Compressing bill image...
                </div>
              )}

              {billPhoto && (
                <div className="mt-3 border border-slate-200 rounded-lg p-2 bg-slate-50 flex items-center gap-3">
                  <img
                    src={billPhoto.dataUrl}
                    alt="RA bill preview"
                    className="w-16 h-16 object-cover rounded border border-slate-200"
                  />
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="font-medium text-slate-900 truncate">{billPhoto.fileName}</div>
                    <div className="text-emerald-700 font-mono tabular-nums mt-0.5">
                      {billPhoto.origSizeKB} KB → {billPhoto.compSizeKB} KB ready
                    </div>
                  </div>
                </div>
              )}
            </div>

            {errMsg && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || compressing}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit RA Bill
              </button>
            </div>
          </form>
        </div>
      </div>

      <CameraCaptureModal
        open={cameraOpen}
        title="Capture RA Bill Photo"
        slotLabel={`RA Bill Phase ${project.billCount + 1}`}
        projectLine={`Sl ${project.slNo} · ${project.caseRecord || project.name}`}
        actorName={user.name}
        onClose={() => setCameraOpen(false)}
        onConfirm={(res) => setBillPhoto(res)}
      />
    </>
  );
}
