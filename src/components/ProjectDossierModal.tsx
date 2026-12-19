import { useEffect, useState } from 'react';
import {
  X,
  Printer,
  Camera,
  Upload,
  Trash2,
  RotateCcw,
  Plus,
  FilePenLine,
  Save,
  Loader2,
  ImageIcon,
  Eye,
} from 'lucide-react';
import {
  CompressedPhotoResult,
  CompressionPreset,
  ExpenditureLogRecord,
  MediaAssetRecord,
  ProjectHistoryItem,
  ProjectRecord,
  ProjectStatus,
  SchemeRecord,
  SyncMode,
  UserProfile,
} from '../lib/types';
import { formatRupees, getStatusColorClasses, PROJECT_STATUSES } from '../lib/validation';
import { fetchMediaById, fetchProjectHistory } from '../lib/db';
import { compressImageToDataUrl, requestCurrentGeoLabel } from '../lib/imageUtils';
import { CameraCaptureModal } from './CameraCaptureModal';

interface ProjectDossierModalProps {
  project: ProjectRecord | null;
  user: UserProfile;
  syncMode: SyncMode;
  compressionPreset: CompressionPreset;
  schemes: SchemeRecord[];
  expenditureLogs: ExpenditureLogRecord[];
  onClose: () => void;
  onSaveEdit: (project: ProjectRecord, patch: Partial<ProjectRecord>) => Promise<void>;
  onUploadPhoto: (
    project: ProjectRecord,
    slot: 'before' | 'during' | 'after',
    photo: CompressedPhotoResult
  ) => void;
  onOpenRAModal: (project: ProjectRecord) => void;
  onOpenProposeUpdate: (project: ProjectRecord) => void;
  onSoftDelete: (project: ProjectRecord, reason: string) => Promise<void>;
  onRestore: (project: ProjectRecord) => Promise<void>;
  onViewMedia: (media: MediaAssetRecord) => void;
}

export function ProjectDossierModal({
  project,
  user,
  syncMode,
  compressionPreset,
  schemes,
  expenditureLogs,
  onClose,
  onSaveEdit,
  onUploadPhoto,
  onOpenRAModal,
  onOpenProposeUpdate,
  onSoftDelete,
  onRestore,
  onViewMedia,
}: ProjectDossierModalProps) {
  const [edit, setEdit] = useState<Partial<ProjectRecord>>({});
  const [history, setHistory] = useState<ProjectHistoryItem[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, MediaAssetRecord | null>>({});
  const [optimistic, setOptimistic] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [cameraSlot, setCameraSlot] = useState<{ slot: 'before' | 'during' | 'after'; label: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');

  useEffect(() => {
    if (!project) return;
    setEdit({
      district: project.district,
      block: project.block,
      gp: project.gp,
      caseRecord: project.caseRecord,
      name: project.name,
      sanctionedRaw: project.sanctionedRaw,
      status: project.status,
      roadLen: project.roadLen,
      noBreaches: project.noBreaches,
      breachLen: project.breachLen,
      totalLen: project.totalLen,
      aeJeName: project.aeJeName,
      assignedEmail: project.assignedEmail,
      scheme: project.scheme,
      headOfAccount: project.headOfAccount,
      remark: project.remark,
    });
    setDeleteConfirm(false);
    setDeleteReason('');

    if (syncMode === 'gas') {
      const lines = (project.gasHistoryText || '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .reverse();
      setHistory(
        lines.map((line, i) => {
          const [ts, ...rest] = line.split(' — ');
          return {
            id: `gh_${i}`,
            action: rest.join(' — ') || line,
            actorName: '',
            actorUid: '',
            displayTime: rest.length ? ts : '',
          };
        })
      );
      return;
    }

    fetchProjectHistory(project.id)
      .then(setHistory)
      .catch(() => setHistory([]));

    const ids = [project.beforePhotoId, project.duringPhotoId, project.afterPhotoId].filter(Boolean);
    ids.forEach((id) => {
      fetchMediaById(id)
        .then((m) => setThumbs((prev) => ({ ...prev, [id]: m })))
        .catch(() => {});
    });
  }, [project, syncMode]);

  if (!project) return null;

  const isAdmin = user.role === 'admin';
  const canEdit = isAdmin && !project.isTrash;
  const projectBills = expenditureLogs.filter(
    (l) => l.projectId === project.id || (syncMode === 'gas' && l.slNo === project.slNo)
  );
  const schemeObj = schemes.find((s) => s.name === project.scheme);
  const balance = project.sanctionedRs - project.totalExpRs;
  const pct =
    project.sanctionedRs > 0
      ? Math.min(100, Math.round((project.totalExpRs / project.sanctionedRs) * 100))
      : 0;

  const handleSlotFile = async (slot: 'before' | 'during' | 'after', label: string, file?: File) => {
    if (!file) return;
    setUploadingSlot(slot);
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
      setOptimistic((prev) => ({ ...prev, [`${project.id}_${slot}`]: res.dataUrl }));
      onUploadPhoto(project, slot, res);
    } finally {
      setUploadingSlot(null);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5">
        <div className="bg-white w-full max-w-5xl rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden print-reset">
          <div className="px-4 sm:px-5 py-3.5 bg-navy-900 text-white flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-300 font-mono">
                Sl {project.slNo} · {project.caseRecord || 'No Case Record'}
              </div>
              <h2 className="text-sm sm:text-base font-bold truncate">{project.name}</h2>
            </div>
            <button onClick={onClose} className="p-1.5 text-slate-300 hover:text-white rounded-lg no-print">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 no-print">
              <div className="flex items-center gap-2 text-xs">
                <span className={`px-2 py-0.5 rounded font-semibold ${project.isTrash ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                  {project.isTrash ? 'Trash Record' : 'Active'}
                </span>
                <span className={`px-2 py-0.5 rounded font-semibold ${getStatusColorClasses(project.status)}`}>
                  {project.status}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!project.isTrash && (
                  <button
                    onClick={() => onOpenRAModal(project)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 min-h-[38px]"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add RA Bill
                  </button>
                )}
                {!project.isTrash && !isAdmin && (
                  <button
                    onClick={() => onOpenProposeUpdate(project)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200 min-h-[38px]"
                  >
                    <FilePenLine className="w-3.5 h-3.5" /> Propose Update
                  </button>
                )}
                {!project.isTrash && isAdmin && (
                  <button
                    onClick={() => setDeleteConfirm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 min-h-[38px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
                {project.isTrash && isAdmin && (
                  <button
                    onClick={async () => {
                      await onRestore(project);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 min-h-[38px]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </button>
                )}
              </div>
            </div>

            {deleteConfirm && (
              <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 flex flex-wrap items-center gap-2 no-print">
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Enter reason for moving this project to Trash..."
                  className="flex-1 min-w-[200px] text-xs border border-red-300 rounded-lg px-3 py-2 bg-white"
                />
                <button
                  onClick={async () => {
                    await onSoftDelete(project, deleteReason || 'Admin soft delete');
                    onClose();
                  }}
                  className="px-3 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
                >
                  Confirm Delete
                </button>
              </div>
            )}

            {/* Section C: Progress Photos (Placed high for fast mobile photo workflows!) */}
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Progress Photos (3 Mandatory Slots)</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(['before', 'during', 'after'] as const).map((slot, idx) => {
                  const label = idx === 0 ? 'Before Photo' : idx === 1 ? 'During Photo' : 'After Photo';
                  const photoId =
                    slot === 'before' ? project.beforePhotoId : slot === 'during' ? project.duringPhotoId : project.afterPhotoId;
                  const externalUrl =
                    slot === 'before' ? project.beforePhotoUrl : slot === 'during' ? project.duringPhotoUrl : project.afterPhotoUrl;
                  const meta =
                    slot === 'before' ? project.beforePhotoMeta : slot === 'during' ? project.duringPhotoMeta : project.afterPhotoMeta;
                  const fbMedia = photoId && syncMode === 'firebase' ? thumbs[photoId] : null;
                  const localPreview = optimistic[`${project.id}_${slot}`];
                  const displaySrc = localPreview || fbMedia?.dataUrl || externalUrl || '';
                  const busy = uploadingSlot === slot;

                  return (
                    <div key={slot} className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50">
                      <div className="aspect-[4/3] bg-slate-100 flex items-center justify-center relative overflow-hidden">
                        {displaySrc ? (
                          <>
                            <img
                              src={displaySrc}
                              alt={label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover cursor-pointer"
                              onClick={() =>
                                onViewMedia(
                                  fbMedia || {
                                    id: photoId || slot,
                                    projectId: project.id,
                                    kind: slot,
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
                              onClick={() =>
                                onViewMedia(
                                  fbMedia || {
                                    id: photoId || slot,
                                    projectId: project.id,
                                    kind: slot,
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
                              className="absolute bottom-2 right-2 bg-slate-900/80 text-white text-[11px] px-2 py-0.5 rounded inline-flex items-center gap-1 no-print"
                            >
                              <Eye className="w-3 h-3" /> Open
                            </button>
                          </>
                        ) : (
                          <div className="text-center text-slate-400 text-xs">
                            <ImageIcon className="w-7 h-7 mx-auto mb-1 opacity-60" />
                            No photo uploaded
                          </div>
                        )}
                        {busy && (
                          <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                            <Loader2 className="w-5 h-5 animate-spin text-navy-900" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 bg-white">
                        <div className="text-xs font-semibold text-slate-900">{idx + 1}. {label}</div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{meta || 'Pending capture'}</div>
                        {!project.isTrash && (
                          <div className="grid grid-cols-2 gap-1.5 mt-2 no-print">
                            <button
                              type="button"
                              onClick={() => setCameraSlot({ slot, label })}
                              className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 min-h-[40px]"
                            >
                              <Camera className="w-3.5 h-3.5" /> Camera
                            </button>
                            <label className="inline-flex items-center justify-center gap-1 px-2 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer min-h-[40px]">
                              <Upload className="w-3.5 h-3.5" /> Upload
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  handleSlotFile(slot, label, f);
                                }}
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section A */}
            <section className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Section A: Location, Identification &amp; Damage Metrics
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-slate-500 mb-1">District</label>
                  <input disabled={!canEdit} value={edit.district || ''} onChange={(e) => setEdit({ ...edit, district: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Block</label>
                  <input disabled={!canEdit} value={edit.block || ''} onChange={(e) => setEdit({ ...edit, block: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Gram Panchayat</label>
                  <input disabled={!canEdit} value={edit.gp || ''} onChange={(e) => setEdit({ ...edit, gp: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Case Record Number</label>
                  <input disabled={!canEdit} value={edit.caseRecord || ''} onChange={(e) => setEdit({ ...edit, caseRecord: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-500 mb-1">Project / Infrastructure Name</label>
                  <input disabled={!canEdit} value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Funds Sanctioned</label>
                  <input disabled={!canEdit} value={edit.sanctionedRaw || ''} onChange={(e) => setEdit({ ...edit, sanctionedRaw: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Project Status</label>
                  <select disabled={!canEdit} value={edit.status || 'Not Started'} onChange={(e) => setEdit({ ...edit, status: e.target.value as ProjectStatus })} className="w-full border border-slate-300 rounded-lg px-2 py-2 bg-white disabled:bg-slate-50">
                    {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Road Length (km)</label>
                  <input disabled={!canEdit} value={edit.roadLen || ''} onChange={(e) => setEdit({ ...edit, roadLen: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">No. of Breaches</label>
                  <input disabled={!canEdit} value={edit.noBreaches || ''} onChange={(e) => setEdit({ ...edit, noBreaches: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Breach Length (km)</label>
                  <input disabled={!canEdit} value={edit.breachLen || ''} onChange={(e) => setEdit({ ...edit, breachLen: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">Total Length (km)</label>
                  <input disabled={!canEdit} value={edit.totalLen || ''} onChange={(e) => setEdit({ ...edit, totalLen: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 font-mono disabled:bg-slate-50" />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-500 mb-1">Assigned AE / JE Name</label>
                  <input disabled={!canEdit} value={edit.aeJeName || ''} onChange={(e) => setEdit({ ...edit, aeJeName: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-500 mb-1">Project Remark &amp; Reason</label>
                  <input disabled={!canEdit} value={edit.remark || ''} onChange={(e) => setEdit({ ...edit, remark: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 disabled:bg-slate-50" />
                </div>
              </div>
              {canEdit && (
                <div className="flex justify-end no-print">
                  <button
                    disabled={saving}
                    onClick={async () => {
                      setSaving(true);
                      try {
                        await onSaveEdit(project, edit);
                      } finally {
                        setSaving(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Changes
                  </button>
                </div>
              )}
            </section>

            {/* Section B */}
            <section className="pt-4 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Section B: Scheme &amp; Head of Accounts</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div><span className="text-slate-500">Scheme:</span> <strong>{project.scheme || '-'}</strong></div>
                <div><span className="text-slate-500">Head of Account:</span> <strong>{project.headOfAccount || '-'}</strong></div>
                <div>
                  <span className="text-slate-500">Bank / A/C / IFSC:</span>{' '}
                  <strong className="font-mono">
                    {schemeObj ? `${schemeObj.bank} · ${schemeObj.accountNo} · ${schemeObj.ifsc}` : '-'}
                  </strong>
                </div>
              </div>
            </section>

            {/* Section D: RA Bills */}
            <section className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Section D: Running Account (RA) Expenditure &amp; Bills</h3>
              <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div><div className="text-slate-500">Sanctioned</div><div className="font-mono font-semibold text-slate-900 tabular-nums">{formatRupees(project.sanctionedRs)}</div></div>
                <div><div className="text-slate-500">Total Spent</div><div className="font-mono font-semibold text-emerald-700 tabular-nums">{formatRupees(project.totalExpRs)}</div></div>
                <div><div className="text-slate-500">Balance</div><div className={`font-mono font-semibold tabular-nums ${balance < 0 ? 'text-red-700' : 'text-navy-900'}`}>{formatRupees(balance)}</div></div>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div className={`h-full ${project.totalExpRs > project.sanctionedRs ? 'bg-red-600' : 'bg-emerald-600'}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs border-collapse min-w-[480px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-left">
                      <th className="py-2 px-2.5 font-semibold">Phase</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Amount</th>
                      <th className="py-2 px-2.5 font-semibold text-right">Balance After</th>
                      <th className="py-2 px-2.5 font-semibold">Uploaded By</th>
                      <th className="py-2 px-2.5 font-semibold">Date &amp; Time</th>
                      <th className="py-2 px-2.5 font-semibold text-right no-print">Bill</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projectBills.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 px-2.5 font-medium">{l.phaseNo}</td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-emerald-700">{formatRupees(l.currentExpRs)}</td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums">{formatRupees(l.balanceRs)}</td>
                        <td className="py-2 px-2.5 text-slate-600">{l.uploadedBy}</td>
                        <td className="py-2 px-2.5 font-mono text-slate-500 whitespace-nowrap">{l.displayTime}</td>
                        <td className="py-2 px-2.5 text-right no-print">
                          <button
                            onClick={async () => {
                              if (l.billUrl) {
                                onViewMedia({
                                  id: l.id,
                                  projectId: l.projectId,
                                  kind: 'ra_bill',
                                  fileName: l.billFileName,
                                  mimeType: 'image/jpeg',
                                  dataUrl: l.billUrl,
                                  origSizeKB: 0,
                                  compSizeKB: 0,
                                  geoLabel: '',
                                  watermarked: false,
                                  uploadedBy: l.uploadedBy,
                                  uploadedByUid: l.uploadedByUid,
                                  assignedEmail: l.assignedEmail,
                                  displayTime: l.displayTime,
                                });
                              } else {
                                const m = await fetchMediaById(l.billMediaId);
                                if (m) onViewMedia(m);
                              }
                            }}
                            className="text-navy-900 font-medium hover:underline"
                          >
                            View Bill
                          </button>
                        </td>
                      </tr>
                    ))}
                    {projectBills.length === 0 && (
                      <tr><td colSpan={6} className="py-4 text-center text-slate-500">No RA bills uploaded yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section E: Audit Timeline */}
            <section className="pt-4 border-t border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Section E: File Movement &amp; Audit Timeline</h3>
              {history.length === 0 ? (
                <div className="text-xs text-slate-500">No audit entries recorded yet.</div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((h) => (
                    <div key={h.id} className="text-xs border-b border-slate-100 pb-2">
                      <div className="font-medium text-slate-800">{h.action}</div>
                      {(h.displayTime || h.actorName) && (
                        <div className="text-slate-500 font-mono mt-0.5">
                          {[h.displayTime, h.actorName].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 no-print">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg bg-white hover:bg-slate-50"
            >
              <Printer className="w-3.5 h-3.5" /> Print Dossier
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      <CameraCaptureModal
        open={Boolean(cameraSlot)}
        title={`Capture ${cameraSlot?.label || 'Photo'}`}
        slotLabel={cameraSlot?.label || 'Progress Photo'}
        projectLine={`Sl ${project.slNo} · ${project.gp} · ${project.caseRecord}`}
        actorName={user.name}
        onClose={() => setCameraSlot(null)}
        onConfirm={(res) => {
          if (!cameraSlot) return;
          setOptimistic((prev) => ({ ...prev, [`${project.id}_${cameraSlot.slot}`]: res.dataUrl }));
          onUploadPhoto(project, cameraSlot.slot, res);
        }}
      />
    </>
  );
}
