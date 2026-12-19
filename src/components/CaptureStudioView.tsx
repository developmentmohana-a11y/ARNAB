import { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Upload,
  ReceiptIndianRupee,
  CheckCircle2,
  AlertTriangle,
  Search,
  Eye,
  Loader2,
  ImageIcon,
  Zap,
} from 'lucide-react';
import {
  CompressedPhotoResult,
  CompressionPreset,
  ExpenditureLogRecord,
  MediaAssetRecord,
  ProjectRecord,
  SyncMode,
  UserProfile,
} from '../lib/types';
import { formatRupees, getStatusColorClasses } from '../lib/validation';
import { compressImageToDataUrl, requestCurrentGeoLabel } from '../lib/imageUtils';
import { fetchMediaById } from '../lib/db';
import { CameraCaptureModal } from './CameraCaptureModal';

interface CaptureStudioViewProps {
  user: UserProfile;
  syncMode: SyncMode;
  compressionPreset: CompressionPreset;
  projects: ProjectRecord[];
  expenditureLogs: ExpenditureLogRecord[];
  selectedProjectId: string | null;
  onSelectProject: (id: string) => void;
  onUploadPhoto: (
    project: ProjectRecord,
    slot: 'before' | 'during' | 'after',
    photo: CompressedPhotoResult
  ) => void;
  onUploadBill: (
    project: ProjectRecord,
    amount: number,
    photo: CompressedPhotoResult
  ) => Promise<void>;
  onViewMedia: (media: MediaAssetRecord) => void;
  onOpenSyncSettings: () => void;
}

const SLOTS: { key: 'before' | 'during' | 'after'; label: string; hint: string }[] = [
  { key: 'before', label: 'Before Photo', hint: 'Before work started' },
  { key: 'during', label: 'During Photo', hint: 'Work in progress' },
  { key: 'after', label: 'After Photo', hint: 'Completed work' },
];

export function CaptureStudioView({
  user,
  syncMode,
  compressionPreset,
  projects,
  expenditureLogs,
  selectedProjectId,
  onSelectProject,
  onUploadPhoto,
  onUploadBill,
  onViewMedia,
  onOpenSyncSettings,
}: CaptureStudioViewProps) {
  const activeProjects = useMemo(() => projects.filter((p) => !p.isTrash), [projects]);
  const [queryText, setQueryText] = useState('');
  const [thumbs, setThumbs] = useState<Record<string, MediaAssetRecord | null>>({});
  const [optimistic, setOptimistic] = useState<Record<string, string>>({});
  const [loadingSlot, setLoadingSlot] = useState<string | null>(null);
  const [cameraTarget, setCameraTarget] = useState<
    | { type: 'slot'; slot: 'before' | 'during' | 'after'; label: string }
    | { type: 'bill'; label: string }
    | null
  >(null);

  const [billAmt, setBillAmt] = useState('');
  const [billPhoto, setBillPhoto] = useState<CompressedPhotoResult | null>(null);
  const [billBusy, setBillBusy] = useState(false);

  const filteredProjects = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return activeProjects;
    return activeProjects.filter((p) =>
      [p.slNo, p.gp, p.caseRecord, p.name, p.type, p.aeJeName].join(' ').toLowerCase().includes(q)
    );
  }, [activeProjects, queryText]);

  const project = useMemo(
    () =>
      activeProjects.find((p) => p.id === selectedProjectId) ||
      filteredProjects[0] ||
      activeProjects[0] ||
      null,
    [activeProjects, filteredProjects, selectedProjectId]
  );

  const projectBills = useMemo(
    () => (project ? expenditureLogs.filter((l) => l.projectId === project.id || (syncMode === 'gas' && l.slNo === project.slNo)) : []),
    [expenditureLogs, project, syncMode]
  );

  useEffect(() => {
    if (!project || syncMode === 'gas') return;
    const ids = [project.beforePhotoId, project.duringPhotoId, project.afterPhotoId].filter(Boolean);
    ids.forEach((id) => {
      if (thumbs[id] !== undefined) return;
      fetchMediaById(id)
        .then((m) => setThumbs((prev) => ({ ...prev, [id]: m })))
        .catch(() => setThumbs((prev) => ({ ...prev, [id]: null })));
    });
  }, [project, thumbs, syncMode]);

  if (!project) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-lg mx-auto mt-6">
        <Camera className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-semibold text-slate-900 mb-1">No projects available</h2>
        <p className="text-sm text-slate-600">
          Sync your Google Sheet or add a project before capturing photos or bills.
        </p>
      </div>
    );
  }

  const queuePhoto = (slot: 'before' | 'during' | 'after', photo: CompressedPhotoResult) => {
    // Immediate optimistic preview so user can keep snapping rapidly
    setOptimistic((prev) => ({ ...prev, [`${project.id}_${slot}`]: photo.dataUrl }));
    onUploadPhoto(project, slot, photo);
  };

  const handleSlotFile = async (slot: 'before' | 'during' | 'after', label: string, file?: File) => {
    if (!file) return;
    setLoadingSlot(slot);
    try {
      const geo = await requestCurrentGeoLabel(2500);
      const res = await compressImageToDataUrl(
        file,
        file.name,
        file.size,
        {
          enabled: true,
          label,
          projectLine: `Sl ${project.slNo} · ${project.gp} · ${project.caseRecord}`,
          actorName: user.name,
          geoLabel: geo,
        },
        compressionPreset
      );
      queuePhoto(slot, res);
    } finally {
      setLoadingSlot(null);
    }
  };

  const handleBillFile = async (file?: File) => {
    if (!file) return;
    setLoadingSlot('bill');
    try {
      const geo = await requestCurrentGeoLabel(2500);
      const res = await compressImageToDataUrl(
        file,
        file.name,
        file.size,
        {
          enabled: true,
          label: `RA Bill Phase ${project.billCount + 1}`,
          projectLine: `Sl ${project.slNo} · ${project.caseRecord || project.name}`,
          actorName: user.name,
          geoLabel: geo,
        },
        compressionPreset
      );
      setBillPhoto(res);
    } finally {
      setLoadingSlot(null);
    }
  };

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(billAmt || 0);
    if (!billPhoto || num <= 0) return;
    setBillBusy(true);
    try {
      await onUploadBill(project, num, billPhoto);
      setBillAmt('');
      setBillPhoto(null);
    } finally {
      setBillBusy(false);
    }
  };

  const balance = project.sanctionedRs - project.totalExpRs;
  const numBillAmt = Number(billAmt || 0);
  const projectedBal = balance - numBillAmt;
  const pctSpent =
    project.sanctionedRs > 0
      ? Math.min(100, Math.round((project.totalExpRs / project.sanctionedRs) * 100))
      : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
      {/* MOBILE COMPACT PROJECT PICKER */}
      <div className="xl:hidden bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700">Active Project</label>
          <button
            type="button"
            onClick={onOpenSyncSettings}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded"
          >
            <Zap className="w-3 h-3" /> {compressionPreset === 'fast' ? 'Fast Mode' : 'High Detail'}
          </button>
        </div>
        <select
          value={project.id}
          onChange={(e) => onSelectProject(e.target.value)}
          className="w-full text-sm border border-slate-300 rounded-xl px-3 py-2.5 bg-white min-h-[44px]"
        >
          {activeProjects.map((p) => (
            <option key={p.id} value={p.id}>
              Sl {p.slNo} · {p.gp} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* DESKTOP SIDEBAR PROJECT LIST */}
      <div className="hidden xl:block xl:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900">Select Project</span>
            <button
              type="button"
              onClick={onOpenSyncSettings}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded hover:bg-amber-100"
            >
              <Zap className="w-3 h-3" /> {compressionPreset === 'fast' ? 'Fast' : 'HQ'}
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search name, GP, or case no..."
              className="w-full text-sm pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-900/20"
            />
          </div>
        </div>
        <div className="max-h-[calc(100vh-220px)] overflow-y-auto divide-y divide-slate-100">
          {filteredProjects.map((p) => {
            const pCount = [p.beforePhotoId || p.beforePhotoUrl, p.duringPhotoId || p.duringPhotoUrl, p.afterPhotoId || p.afterPhotoUrl].filter(Boolean).length;
            const selected = p.id === project.id;
            return (
              <button
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                  selected ? 'bg-navy-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-mono opacity-80">
                    Sl {p.slNo} · {p.gp}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums ${selected ? 'text-amber-300' : 'text-slate-500'}`}>
                    {pCount}/3 photos
                  </div>
                </div>
                <div className="text-sm font-medium mt-1 leading-snug line-clamp-2">{p.name}</div>
                <div className={`text-xs mt-1.5 font-mono tabular-nums ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                  {p.caseRecord || 'No case no'} · {p.billCount} bill(s)
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Capture Workspace */}
      <div className="xl:col-span-8 space-y-4 sm:space-y-5">
        {/* Selected Project Summary */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-500 font-mono mb-1">
                Sl {project.slNo} · {project.caseRecord || 'No Case No'} · {project.gp}, {project.block}
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">{project.name}</h2>
            </div>
            <span className={`px-2.5 py-1 rounded text-xs font-semibold whitespace-nowrap ${getStatusColorClasses(project.status)}`}>
              {project.status}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-xs sm:text-sm">
            <div>
              <div className="text-[11px] text-slate-500">Sanctioned</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900">{formatRupees(project.sanctionedRs)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Spent ({project.billCount})</div>
              <div className="font-mono font-semibold tabular-nums text-emerald-700">{formatRupees(project.totalExpRs)}</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Balance</div>
              <div className={`font-mono font-semibold tabular-nums ${balance < 0 ? 'text-red-700' : 'text-navy-900'}`}>
                {formatRupees(balance)}
              </div>
            </div>
          </div>
          <div className="mt-3 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${project.totalExpRs > project.sanctionedRs ? 'bg-red-600' : 'bg-emerald-600'}`}
              style={{ width: `${pctSpent}%` }}
            />
          </div>
        </div>

        {/* 3 Mandatory Progress Photo Slots */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">1. Progress Photos (Tap to Snap)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Photos compress automatically and upload in the background so you can keep shooting.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {SLOTS.map(({ key, label, hint }) => {
              const photoId =
                key === 'before' ? project.beforePhotoId : key === 'during' ? project.duringPhotoId : project.afterPhotoId;
              const externalUrl =
                key === 'before' ? project.beforePhotoUrl : key === 'during' ? project.duringPhotoUrl : project.afterPhotoUrl;
              const meta =
                key === 'before' ? project.beforePhotoMeta : key === 'during' ? project.duringPhotoMeta : project.afterPhotoMeta;
              const fbMedia = photoId && syncMode === 'firebase' ? thumbs[photoId] : null;
              const localPreview = optimistic[`${project.id}_${key}`];
              const displaySrc = localPreview || fbMedia?.dataUrl || externalUrl || '';
              const isBusy = loadingSlot === key;

              return (
                <div key={key} className="border border-slate-200 rounded-2xl overflow-hidden flex flex-col bg-slate-50">
                  <div className="aspect-[4/3] bg-slate-100 relative flex items-center justify-center overflow-hidden">
                    {displaySrc ? (
                      <>
                        <img
                          src={displaySrc}
                          alt={`${label} for ${project.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover cursor-pointer"
                          onClick={() =>
                            onViewMedia(
                              fbMedia || {
                                id: photoId || key,
                                projectId: project.id,
                                kind: key,
                                fileName: `${label.replace(/\s+/g, '_')}.jpg`,
                                mimeType: 'image/jpeg',
                                dataUrl: displaySrc,
                                origSizeKB: 0,
                                compSizeKB: 0,
                                geoLabel: '',
                                watermarked: true,
                                uploadedBy: user.name,
                                uploadedByUid: user.uid,
                                assignedEmail: project.assignedEmail,
                                displayTime: meta || '',
                              }
                            )
                          }
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onViewMedia(
                              fbMedia || {
                                id: photoId || key,
                                projectId: project.id,
                                kind: key,
                                fileName: `${label.replace(/\s+/g, '_')}.jpg`,
                                mimeType: 'image/jpeg',
                                dataUrl: displaySrc,
                                origSizeKB: 0,
                                compSizeKB: 0,
                                geoLabel: '',
                                watermarked: true,
                                uploadedBy: user.name,
                                uploadedByUid: user.uid,
                                assignedEmail: project.assignedEmail,
                                displayTime: meta || '',
                              }
                            )
                          }
                          className="absolute bottom-2 right-2 bg-slate-900/80 text-white text-[11px] px-2.5 py-1 rounded-lg inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                      </>
                    ) : (
                      <div className="text-center p-4 text-slate-400">
                        <ImageIcon className="w-8 h-8 mx-auto mb-1.5 opacity-60" />
                        <div className="text-xs font-medium text-slate-600">{label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{hint}</div>
                      </div>
                    )}
                    {isBusy && (
                      <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-navy-900" />
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-white flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-900">{label}</span>
                        {displaySrc && <span className="text-[11px] text-emerald-700 font-medium">Saved</span>}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate" title={meta}>
                        {localPreview ? 'Synced / Uploading preview' : meta || 'Not uploaded yet'}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setCameraTarget({ type: 'slot', slot: key, label })}
                        className="inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold text-white bg-navy-900 rounded-xl hover:bg-navy-800 active:scale-[0.98] disabled:opacity-50 min-h-[44px]"
                      >
                        <Camera className="w-4 h-4" /> Camera
                      </button>
                      <label className="inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer min-h-[44px]">
                        <Upload className="w-4 h-4" /> Gallery
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            handleSlotFile(key, label, f);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Upload RA Bill Form */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">2. Upload RA Bill</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Next entry: <strong className="text-slate-800">Phase {project.billCount + 1}</strong>
              </p>
            </div>
            <ReceiptIndianRupee className="w-5 h-5 text-emerald-700" />
          </div>

          <form onSubmit={handleSubmitBill} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bill Amount (₹) *</label>
              <input
                type="number"
                min="1"
                required
                value={billAmt}
                onChange={(e) => setBillAmt(e.target.value)}
                placeholder="Enter amount"
                className="w-full text-sm font-mono border border-slate-300 rounded-xl px-3 py-2.5 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
            </div>
            <div className="sm:col-span-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCameraTarget({ type: 'bill', label: `RA Bill Phase ${project.billCount + 1}` })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-navy-900 rounded-xl hover:bg-navy-800 min-h-[44px]"
              >
                <Camera className="w-4 h-4" /> Scan
              </button>
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer min-h-[44px]">
                <Upload className="w-4 h-4" /> File
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    handleBillFile(f);
                  }}
                />
              </label>
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={billBusy || !billPhoto || numBillAmt <= 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-xl hover:bg-emerald-800 disabled:opacity-50 min-h-[44px]"
              >
                {billBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Bill
              </button>
            </div>
          </form>

          {numBillAmt > 0 && (
            <div className={`mt-2.5 text-xs flex items-center gap-1.5 font-mono tabular-nums ${projectedBal < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
              {projectedBal < 0 ? <AlertTriangle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {projectedBal < 0
                ? `Warning: exceeds balance by ${formatRupees(Math.abs(projectedBal))}`
                : `Remaining balance: ${formatRupees(projectedBal)}`}
            </div>
          )}

          {billPhoto && (
            <div className="mt-3 p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-3">
              <img src={billPhoto.dataUrl} alt="Bill preview" className="w-14 h-14 object-cover rounded-lg border border-slate-200" />
              <div className="text-xs min-w-0 flex-1">
                <div className="font-medium text-slate-900 truncate">{billPhoto.fileName}</div>
                <div className="text-emerald-700 font-mono tabular-nums">
                  {billPhoto.origSizeKB} KB → {billPhoto.compSizeKB} KB ready
                </div>
              </div>
              <button type="button" onClick={() => setBillPhoto(null)} className="text-xs text-slate-500 hover:text-red-600 px-2 py-1">
                Remove
              </button>
            </div>
          )}

          {projectBills.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700 mb-2">Uploaded Bills</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse min-w-[460px]">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-2 pr-3 font-medium">Phase</th>
                      <th className="py-2 pr-3 font-medium text-right">Amount</th>
                      <th className="py-2 pr-3 font-medium text-right">Balance</th>
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 font-medium text-right">Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projectBills.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2 pr-3 font-medium text-slate-900">{b.phaseNo}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-emerald-700 font-medium">{formatRupees(b.currentExpRs)}</td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">{formatRupees(b.balanceRs)}</td>
                        <td className="py-2 pr-3 font-mono text-slate-500 whitespace-nowrap">{b.displayTime}</td>
                        <td className="py-2 text-right">
                          <button
                            onClick={async () => {
                              if (b.billUrl) {
                                onViewMedia({
                                  id: b.id,
                                  projectId: b.projectId,
                                  kind: 'ra_bill',
                                  fileName: b.billFileName,
                                  mimeType: 'image/jpeg',
                                  dataUrl: b.billUrl,
                                  origSizeKB: 0,
                                  compSizeKB: 0,
                                  geoLabel: '',
                                  watermarked: false,
                                  uploadedBy: b.uploadedBy,
                                  uploadedByUid: b.uploadedByUid,
                                  assignedEmail: b.assignedEmail,
                                  displayTime: b.displayTime,
                                });
                              } else {
                                const m = await fetchMediaById(b.billMediaId);
                                if (m) onViewMedia(m);
                              }
                            }}
                            className="text-navy-900 font-medium hover:underline"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <CameraCaptureModal
        open={Boolean(cameraTarget)}
        title={cameraTarget?.type === 'bill' ? 'Scan RA Bill Photo' : `Capture ${cameraTarget?.label || 'Photo'}`}
        slotLabel={cameraTarget?.label || 'Progress Photo'}
        projectLine={`Sl ${project.slNo} · ${project.gp} · ${project.caseRecord || project.name}`}
        actorName={user.name}
        onClose={() => setCameraTarget(null)}
        onConfirm={(res) => {
          if (!cameraTarget) return;
          if (cameraTarget.type === 'bill') {
            setBillPhoto(res);
          } else {
            queuePhoto(cameraTarget.slot, res);
          }
        }}
      />
    </div>
  );
}
