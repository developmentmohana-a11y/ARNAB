import { useMemo, useState } from 'react';
import { Plus, Eye, Search, Camera, X, Loader2, ReceiptIndianRupee } from 'lucide-react';
import {
  AddressRecord,
  EmployeeRecord,
  ProjectRecord,
  ProjectStatus,
  SchemeRecord,
  SyncMode,
  UserProfile,
} from '../lib/types';
import { formatRupees, getStatusColorClasses, PROJECT_STATUSES } from '../lib/validation';

interface ProjectsTableViewProps {
  user: UserProfile;
  syncMode: SyncMode;
  projects: ProjectRecord[];
  employees: EmployeeRecord[];
  schemes: SchemeRecord[];
  addresses: AddressRecord[];
  showNewModal: boolean;
  onToggleNewModal: (open: boolean) => void;
  onOpenProject: (p: ProjectRecord) => void;
  onOpenCapture: (p: ProjectRecord) => void;
  onOpenRAModal: (p: ProjectRecord) => void;
  onCreateProject: (data: {
    slNo: string;
    district: string;
    block: string;
    gp: string;
    caseRecord: string;
    name: string;
    noDamaged: string;
    sanctionedRaw: string;
    type: string;
    roadLen: string;
    noBreaches: string;
    breachLen: string;
    totalLen: string;
    aeJeName: string;
    assignedEmail: string;
    status: ProjectStatus;
    scheme: string;
    headOfAccount: string;
    remark: string;
  }) => Promise<void>;
}

export function ProjectsTableView({
  user,
  syncMode,
  projects,
  employees,
  schemes,
  addresses,
  showNewModal,
  onToggleNewModal,
  onOpenProject,
  onOpenCapture,
  onOpenRAModal,
  onCreateProject,
}: ProjectsTableViewProps) {
  const isAdmin = user.role === 'admin';
  const activeProjects = useMemo(() => projects.filter((p) => !p.isTrash), [projects]);

  const [search, setSearch] = useState('');
  const [fDist, setFDist] = useState('');
  const [fBlock, setFBlock] = useState('');
  const [fGP, setFGP] = useState('');
  const [fType, setFType] = useState('');
  const [fStatus, setFStatus] = useState('');
  const [fAE, setFAE] = useState('');
  const [pageSize, setPageSize] = useState<number | 'ALL'>(15);
  const [page, setPage] = useState(1);

  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    slNo: '',
    district: user.district || 'Gajapati',
    block: user.block || 'Mohana',
    gp: '',
    caseRecord: '',
    name: '',
    noDamaged: '1',
    sanctionedRaw: '',
    type: 'Rural Road',
    roadLen: '',
    noBreaches: '',
    breachLen: '',
    totalLen: '',
    aeJeName: '',
    assignedEmail: '',
    status: 'Not Started' as ProjectStatus,
    scheme: '',
    headOfAccount: '',
    remark: '',
  });

  const opts = useMemo(() => {
    const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean))).sort();
    return {
      dists: uniq(addresses.map((a) => a.district).concat(activeProjects.map((p) => p.district))),
      blocks: uniq(addresses.map((a) => a.block).concat(activeProjects.map((p) => p.block))),
      gps: uniq(addresses.map((a) => a.gp).concat(activeProjects.map((p) => p.gp))),
      types: uniq(activeProjects.map((p) => p.type)),
      aes: uniq(activeProjects.map((p) => p.aeJeName)),
    };
  }, [addresses, activeProjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProjects.filter((p) => {
      if (fDist && p.district !== fDist) return false;
      if (fBlock && p.block !== fBlock) return false;
      if (fGP && p.gp !== fGP) return false;
      if (fType && p.type !== fType) return false;
      if (fStatus && p.status !== fStatus) return false;
      if (fAE && p.aeJeName !== fAE) return false;
      if (q) {
        const hay = [
          p.slNo,
          p.district,
          p.block,
          p.gp,
          p.caseRecord,
          p.name,
          p.type,
          p.aeJeName,
          p.status,
          p.remark,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeProjects, search, fDist, fBlock, fGP, fType, fStatus, fAE]);

  const effectiveSize = pageSize === 'ALL' ? Math.max(1, filtered.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filtered.length / effectiveSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * effectiveSize;
  const rows = filtered.slice(startIdx, startIdx + effectiveSize);

  const handleOpenCreate = () => {
    const nextSl = String(projects.length + 1);
    setForm((prev) => ({
      ...prev,
      slNo: nextSl,
      district: user.district || 'Gajapati',
      block: user.block || 'Mohana',
      scheme: schemes[0]?.name || '',
    }));
    onToggleNewModal(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await onCreateProject(form);
      onToggleNewModal(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isAdmin ? 'Project Database' : 'My Assigned Projects'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {filtered.length} active record(s) · Tap Capture for instant site photos or Bills to upload RA vouchers.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search project, case no, GP..."
              className="text-sm pl-9 pr-3 py-2 w-full sm:w-56 border border-slate-300 rounded-xl min-h-[42px] focus:outline-none focus:ring-2 focus:ring-navy-900/20"
            />
          </div>
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value));
              setPage(1);
            }}
            className="text-sm border border-slate-300 rounded-xl px-2.5 py-2 bg-white min-h-[42px]"
          >
            {[10, 15, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
            <option value="ALL">All</option>
          </select>
          {isAdmin && syncMode === 'firebase' && (
            <button
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-navy-900 rounded-xl hover:bg-navy-800 whitespace-nowrap min-h-[42px]"
            >
              <Plus className="w-4 h-4" /> New
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <select value={fGP} onChange={(e) => { setFGP(e.target.value); setPage(1); }} className="text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
          <option value="">GP: All</option>
          {opts.gps.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <select value={fStatus} onChange={(e) => { setFStatus(e.target.value); setPage(1); }} className="text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
          <option value="">Status: All</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={fType} onChange={(e) => { setFType(e.target.value); setPage(1); }} className="text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
          <option value="">Type: All</option>
          {opts.types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        {isAdmin && (
          <select value={fAE} onChange={(e) => { setFAE(e.target.value); setPage(1); }} className="text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
            <option value="">AE/JE: All</option>
            {opts.aes.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        )}
        <select value={fDist} onChange={(e) => { setFDist(e.target.value); setPage(1); }} className="hidden sm:block text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
          <option value="">District: All</option>
          {opts.dists.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select value={fBlock} onChange={(e) => { setFBlock(e.target.value); setPage(1); }} className="hidden sm:block text-xs border border-slate-300 rounded-lg px-2 py-2 bg-white min-h-[38px]">
          <option value="">Block: All</option>
          {opts.blocks.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
      </div>

      {/* MOBILE CARD LIST (Touch-Friendly 44px+ buttons) */}
      <div className="md:hidden space-y-3">
        {rows.map((p) => {
          const photoCount = [p.beforePhotoId || p.beforePhotoUrl, p.duringPhotoId || p.duringPhotoUrl, p.afterPhotoId || p.afterPhotoUrl].filter(Boolean).length;
          const balance = p.sanctionedRs - p.totalExpRs;
          return (
            <div key={p.id} className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[11px] font-mono text-slate-500">
                  Sl {p.slNo} · {p.gp} · {p.caseRecord || 'No Case No'}
                </div>
                <span className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${getStatusColorClasses(p.status)}`}>
                  {p.status}
                </span>
              </div>

              <div className="text-sm font-semibold text-slate-900 leading-snug">{p.name}</div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="text-[10px] text-slate-500">Sanctioned</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-900">{formatRupees(p.sanctionedRs)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Balance</div>
                  <div className={`font-mono font-semibold tabular-nums ${balance < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                    {formatRupees(balance)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-slate-500">Evidence</div>
                  <div className="font-mono font-semibold tabular-nums text-slate-800">
                    {photoCount}/3 · {p.billCount}b
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  onClick={() => onOpenCapture(p)}
                  className="inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-white bg-navy-900 rounded-xl active:scale-[0.98] min-h-[44px]"
                >
                  <Camera className="w-4 h-4" /> Photos
                </button>
                <button
                  onClick={() => onOpenRAModal(p)}
                  className="inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl active:scale-[0.98] min-h-[44px]"
                >
                  <ReceiptIndianRupee className="w-4 h-4" /> Bill
                </button>
                <button
                  onClick={() => onOpenProject(p)}
                  className="inline-flex items-center justify-center gap-1 py-2.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-300 rounded-xl active:scale-[0.98] min-h-[44px]"
                >
                  <Eye className="w-4 h-4" /> Details
                </button>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && (
          <div className="py-10 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl">
            No projects match your filters.
          </div>
        )}
      </div>

      {/* DESKTOP 13-COLUMN TABLE */}
      <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse min-w-[1100px]">
          <thead>
            <tr className="bg-navy-900 text-white text-left">
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Sl No</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">District</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Block</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Gram Panchayat</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Case Record No</th>
              <th className="py-2.5 px-2.5 font-semibold min-w-[200px]">Project / Infrastructure Name</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap text-right">Damaged</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap text-right">Sanctioned</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Type</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">AE / JE</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Status</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap">Photos</th>
              <th className="py-2.5 px-2.5 font-semibold whitespace-nowrap text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((p) => {
              const photoCount = [p.beforePhotoId || p.beforePhotoUrl, p.duringPhotoId || p.duringPhotoUrl, p.afterPhotoId || p.afterPhotoUrl].filter(Boolean).length;
              return (
                <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-slate-600">{p.slNo}</td>
                  <td className="py-2.5 px-2.5 text-slate-700">{p.district}</td>
                  <td className="py-2.5 px-2.5 text-slate-700">{p.block}</td>
                  <td className="py-2.5 px-2.5 text-slate-900 font-medium">{p.gp}</td>
                  <td className="py-2.5 px-2.5 font-mono text-slate-800 whitespace-nowrap">{p.caseRecord || '-'}</td>
                  <td className="py-2.5 px-2.5 text-slate-900 font-medium leading-snug">
                    <div>{p.name}</div>
                    {p.remark && <div className="text-[11px] text-slate-500 font-normal truncate max-w-[260px]">{p.remark}</div>}
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-700">{p.noDamaged || '-'}</td>
                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                    {formatRupees(p.sanctionedRs)}
                  </td>
                  <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">{p.type || '-'}</td>
                  <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">{p.aeJeName || '-'}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded font-medium ${getStatusColorClasses(p.status)}`}>
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {photoCount}/3 · {p.billCount}b
                  </td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => onOpenCapture(p)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded transition-colors"
                        title="Capture photos or bills"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onOpenProject(p)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-navy-900 hover:bg-slate-100 border border-slate-300 rounded font-medium transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" /> View / Edit
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={13} className="py-10 text-center text-slate-500">
                  No projects match your current filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span className="font-mono tabular-nums">
          {filtered.length === 0
            ? 'Showing 0 entries'
            : `Showing ${startIdx + 1}–${Math.min(filtered.length, startIdx + rows.length)} of ${filtered.length}`}
        </span>
        <div className="inline-flex items-center gap-1.5">
          <button
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 min-h-[36px]"
          >
            Previous
          </button>
          <span className="px-2 py-1 font-mono tabular-nums">
            {safePage} / {totalPages}
          </span>
          <button
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 min-h-[36px]"
          >
            Next
          </button>
        </div>
      </div>

      {/* Add New Project Modal (Cloud Mode) */}
      {showNewModal && (
        <div className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 bg-navy-900 text-white">
              <h3 className="text-sm font-semibold">Add New Project Record</h3>
              <button onClick={() => onToggleNewModal(false)} className="p-1 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sl No *</label>
                  <input required value={form.slNo} onChange={(e) => setForm({ ...form, slNo: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">District *</label>
                  <input required value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Block *</label>
                  <input required value={form.block} onChange={(e) => setForm({ ...form, block: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Gram Panchayat *</label>
                  <input required list="gp-datalist" value={form.gp} onChange={(e) => setForm({ ...form, gp: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                  <datalist id="gp-datalist">{opts.gps.map((g) => <option key={g} value={g} />)}</datalist>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Project Name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Case Record No</label>
                  <input value={form.caseRecord} onChange={(e) => setForm({ ...form, caseRecord: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Sanctioned (Lakh/₹) *</label>
                  <input required value={form.sanctionedRaw} onChange={(e) => setForm({ ...form, sanctionedRaw: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Type</label>
                  <input value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })} className="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
                    {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">AE / JE Email</label>
                  <select
                    value={form.assignedEmail}
                    onChange={(e) => {
                      const emp = employees.find((x) => x.email === e.target.value);
                      setForm({ ...form, assignedEmail: e.target.value, aeJeName: emp?.name || '' });
                    }}
                    className="w-full border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                  >
                    <option value="">Select</option>
                    {employees.map((e) => <option key={e.id} value={e.email}>{e.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => onToggleNewModal(false)} className="px-4 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" disabled={creating} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50">
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />} Create Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
