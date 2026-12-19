import { useMemo, useState } from 'react';
import { Download, Printer, RotateCcw, Search, LogOut, Save, Loader2 } from 'lucide-react';
import { ExpenditureLogRecord, ProjectRecord, UserProfile } from '../lib/types';
import { formatRupees, safeCsvCell } from '../lib/validation';

export function ReportsCenterView({
  projects,
  expenditureLogs,
}: {
  projects: ProjectRecord[];
  expenditureLogs: ExpenditureLogRecord[];
}) {
  const [reportType, setReportType] = useState<'gp' | 'work' | 'ae' | 'photo' | 'exp'>('gp');
  const active = useMemo(() => projects.filter((p) => !p.isTrash), [projects]);

  const summaryRows = useMemo(() => {
    const key = reportType === 'gp' ? 'gp' : reportType === 'work' ? 'type' : 'aeJeName';
    const grp: Record<string, { label: string; cnt: number; comp: number; sanc: number; exp: number; bal: number }> = {};
    active.forEach((p) => {
      const k = p[key] || 'Unassigned';
      if (!grp[k]) grp[k] = { label: k, cnt: 0, comp: 0, sanc: 0, exp: 0, bal: 0 };
      grp[k].cnt++;
      if (p.status === 'Completed') grp[k].comp++;
      grp[k].sanc += p.sanctionedRs;
      grp[k].exp += p.totalExpRs;
      grp[k].bal += Math.max(0, p.sanctionedRs - p.totalExpRs);
    });
    return Object.values(grp).sort((a, b) => a.label.localeCompare(b.label));
  }, [active, reportType]);

  const handleExportCSV = () => {
    let lines: string[] = [];
    if (reportType === 'photo') {
      lines.push(['Sl No', 'GP', 'Project Name', 'Status', 'Before', 'During', 'After'].map(safeCsvCell).join(','));
      active.forEach((p) => {
        const hasBefore = Boolean(p.beforePhotoId || p.beforePhotoUrl);
        const hasDuring = Boolean(p.duringPhotoId || p.duringPhotoUrl);
        const hasAfter = Boolean(p.afterPhotoId || p.afterPhotoUrl);
        lines.push([p.slNo, p.gp, p.name, p.status, hasBefore ? 'YES' : 'NO', hasDuring ? 'YES' : 'NO', hasAfter ? 'YES' : 'NO'].map(safeCsvCell).join(','));
      });
    } else if (reportType === 'exp') {
      lines.push(['Log ID', 'Sl No', 'Project', 'Phase', 'Amount', 'Cumulative', 'Balance', 'Date'].map(safeCsvCell).join(','));
      expenditureLogs.forEach((l) => {
        lines.push([l.logId, l.slNo, l.projectName, l.phaseNo, l.currentExpRs, l.cumExpRs, l.balanceRs, l.displayTime].map(safeCsvCell).join(','));
      });
    } else {
      lines.push([reportType.toUpperCase(), 'Projects', 'Completed', 'Sanctioned', 'Expenditure', 'Balance', 'Util %'].map(safeCsvCell).join(','));
      summaryRows.forEach((r) => {
        const u = r.sanc > 0 ? ((r.exp / r.sanc) * 100).toFixed(1) : '0.0';
        lines.push([r.label, r.cnt, r.comp, r.sanc, r.exp, r.bal, `${u}%`].map(safeCsvCell).join(','));
      });
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ARNAB_Report_${reportType}.csv`;
    a.click();
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Reports Center</h2>
          <p className="text-xs text-slate-500 mt-0.5">Export summary tables to CSV or print official PDF statements.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)} className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white">
            <option value="gp">GP-Wise Report</option>
            <option value="work">Work-Wise (Type) Report</option>
            <option value="ae">JE / AE-Wise Report</option>
            <option value="photo">Photo Uploaded Data Report</option>
            <option value="exp">Expenditure-Wise Ledger Report</option>
          </select>
          <button onClick={handleExportCSV} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50">
            <Printer className="w-3.5 h-3.5" /> Print PDF
          </button>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        {reportType === 'photo' ? (
          <table className="w-full text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-navy-900 text-white text-left">
                <th className="py-2.5 px-3 font-semibold">Sl</th>
                <th className="py-2.5 px-3 font-semibold">GP</th>
                <th className="py-2.5 px-3 font-semibold">Project Name</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
                <th className="py-2.5 px-3 font-semibold text-center">Before</th>
                <th className="py-2.5 px-3 font-semibold text-center">During</th>
                <th className="py-2.5 px-3 font-semibold text-center">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {active.map((p) => {
                const hasBefore = Boolean(p.beforePhotoId || p.beforePhotoUrl);
                const hasDuring = Boolean(p.duringPhotoId || p.duringPhotoUrl);
                const hasAfter = Boolean(p.afterPhotoId || p.afterPhotoUrl);
                return (
                  <tr key={p.id}>
                    <td className="py-2 px-3 font-mono">{p.slNo}</td>
                    <td className="py-2 px-3">{p.gp}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                    <td className="py-2 px-3">{p.status}</td>
                    <td className={`py-2 px-3 text-center font-semibold ${hasBefore ? 'text-emerald-700' : 'text-red-600'}`}>{hasBefore ? 'YES' : 'NO'}</td>
                    <td className={`py-2 px-3 text-center font-semibold ${hasDuring ? 'text-emerald-700' : 'text-red-600'}`}>{hasDuring ? 'YES' : 'NO'}</td>
                    <td className={`py-2 px-3 text-center font-semibold ${hasAfter ? 'text-emerald-700' : 'text-red-600'}`}>{hasAfter ? 'YES' : 'NO'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : reportType === 'exp' ? (
          <table className="w-full text-xs border-collapse min-w-[720px]">
            <thead>
              <tr className="bg-navy-900 text-white text-left">
                <th className="py-2.5 px-3 font-semibold">Log ID</th>
                <th className="py-2.5 px-3 font-semibold">Sl</th>
                <th className="py-2.5 px-3 font-semibold">Project</th>
                <th className="py-2.5 px-3 font-semibold">Phase</th>
                <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                <th className="py-2.5 px-3 font-semibold text-right">Cumulative</th>
                <th className="py-2.5 px-3 font-semibold text-right">Balance</th>
                <th className="py-2.5 px-3 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {expenditureLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-3 font-mono">{l.logId}</td>
                  <td className="py-2 px-3 font-mono">{l.slNo}</td>
                  <td className="py-2 px-3 font-medium">{l.projectName}</td>
                  <td className="py-2 px-3">{l.phaseNo}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">{formatRupees(l.currentExpRs)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRupees(l.cumExpRs)}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRupees(l.balanceRs)}</td>
                  <td className="py-2 px-3 font-mono text-slate-500">{l.displayTime}</td>
                </tr>
              ))}
              {expenditureLogs.length === 0 && (
                <tr><td colSpan={8} className="py-8 text-center text-slate-500">No expenditure ledger records yet.</td></tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-xs border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-navy-900 text-white text-left">
                <th className="py-2.5 px-3 font-semibold">{reportType === 'gp' ? 'Gram Panchayat' : reportType === 'work' ? 'Work Type' : 'AE / JE'}</th>
                <th className="py-2.5 px-3 font-semibold text-right">Projects</th>
                <th className="py-2.5 px-3 font-semibold text-right">Completed</th>
                <th className="py-2.5 px-3 font-semibold text-right">Sanctioned</th>
                <th className="py-2.5 px-3 font-semibold text-right">Expenditure</th>
                <th className="py-2.5 px-3 font-semibold text-right">Balance</th>
                <th className="py-2.5 px-3 font-semibold text-right">Util %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {summaryRows.map((r) => {
                const u = r.sanc > 0 ? ((r.exp / r.sanc) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={r.label}>
                    <td className="py-2 px-3 font-semibold text-slate-900">{r.label}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.cnt}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{r.comp}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRupees(r.sanc)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700">{formatRupees(r.exp)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRupees(r.bal)}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">{u}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function TrashView({
  projects,
  onView,
  onRestore,
}: {
  projects: ProjectRecord[];
  onView: (p: ProjectRecord) => void;
  onRestore: (p: ProjectRecord) => Promise<void>;
}) {
  const trashed = projects.filter((p) => p.isTrash);
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-red-700">Trash Project Database</h2>
        <p className="text-xs text-slate-500 mt-0.5">Soft-deleted projects retain their audit timeline, photos, and RA bills until restored.</p>
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse min-w-[680px]">
          <thead>
            <tr className="bg-navy-900 text-white text-left">
              <th className="py-2.5 px-3 font-semibold">Sl</th>
              <th className="py-2.5 px-3 font-semibold">GP</th>
              <th className="py-2.5 px-3 font-semibold">Case Record</th>
              <th className="py-2.5 px-3 font-semibold">Project Name</th>
              <th className="py-2.5 px-3 font-semibold text-right">Sanctioned</th>
              <th className="py-2.5 px-3 font-semibold">Reason</th>
              <th className="py-2.5 px-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {trashed.map((p) => (
              <tr key={p.id}>
                <td className="py-2.5 px-3 font-mono">{p.slNo}</td>
                <td className="py-2.5 px-3">{p.gp}</td>
                <td className="py-2.5 px-3 font-mono">{p.caseRecord}</td>
                <td className="py-2.5 px-3 font-medium text-slate-900">{p.name}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatRupees(p.sanctionedRs)}</td>
                <td className="py-2.5 px-3 text-slate-600">{p.trashReason || p.remark}</td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <button onClick={() => onView(p)} className="px-2.5 py-1 border border-slate-300 rounded mr-1.5 hover:bg-slate-50">View</button>
                  <button onClick={() => onRestore(p)} className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800 font-medium">
                    <RotateCcw className="w-3 h-3" /> Restore
                  </button>
                </td>
              </tr>
            ))}
            {trashed.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center text-slate-500">Trash is empty.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdvanceSearchView({
  projects,
  onView,
  onRestore,
}: {
  projects: ProjectRecord[];
  onView: (p: ProjectRecord) => void;
  onRestore: (p: ProjectRecord) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter((p) =>
      `${p.slNo} ${p.name} ${p.caseRecord} ${p.gp} ${p.aeJeName} ${p.remark}`.toLowerCase().includes(q)
    );
  }, [projects, query]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Advance Search (Active + Trash)</h2>
        <p className="text-xs text-slate-500 mt-0.5">Search across both active and soft-deleted records simultaneously.</p>
      </div>
      <div className="relative max-w-xl">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type partial Project Name, Case Record No, or GP..."
          className="w-full text-sm pl-9 pr-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-900/20"
        />
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="w-full text-xs border-collapse min-w-[700px]">
          <thead>
            <tr className="bg-navy-900 text-white text-left">
              <th className="py-2.5 px-3 font-semibold">Source</th>
              <th className="py-2.5 px-3 font-semibold">Sl</th>
              <th className="py-2.5 px-3 font-semibold">GP</th>
              <th className="py-2.5 px-3 font-semibold">Case Record</th>
              <th className="py-2.5 px-3 font-semibold">Project Name</th>
              <th className="py-2.5 px-3 font-semibold text-right">Sanctioned</th>
              <th className="py-2.5 px-3 font-semibold">Status</th>
              <th className="py-2.5 px-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {hits.map((p) => (
              <tr key={p.id}>
                <td className="py-2 px-3">
                  <span className={`px-2 py-0.5 rounded font-semibold ${p.isTrash ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {p.isTrash ? 'TRASH' : 'ACTIVE'}
                  </span>
                </td>
                <td className="py-2 px-3 font-mono">{p.slNo}</td>
                <td className="py-2 px-3">{p.gp}</td>
                <td className="py-2 px-3 font-mono">{p.caseRecord}</td>
                <td className="py-2 px-3 font-medium text-slate-900">{p.name}</td>
                <td className="py-2 px-3 text-right font-mono tabular-nums">{formatRupees(p.sanctionedRs)}</td>
                <td className="py-2 px-3">{p.status}</td>
                <td className="py-2 px-3 text-right whitespace-nowrap">
                  <button onClick={() => onView(p)} className="px-2.5 py-1 border border-slate-300 rounded mr-1.5 hover:bg-slate-50">View/Edit</button>
                  {p.isTrash && (
                    <button onClick={() => onRestore(p)} className="px-2.5 py-1 bg-emerald-700 text-white rounded hover:bg-emerald-800">Restore</button>
                  )}
                </td>
              </tr>
            ))}
            {hits.length === 0 && (
              <tr><td colSpan={8} className="py-8 text-center text-slate-500">No matching records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function MyProfileView({
  user,
  onSaveProfile,
  onSignOut,
}: {
  user: UserProfile;
  onSaveProfile: (u: { name: string; mobile: string; designation: string }) => Promise<void>;
  onSignOut: () => void;
}) {
  const [name, setName] = useState(user.name);
  const [mobile, setMobile] = useState(user.mobile);
  const [designation, setDesignation] = useState(user.designation);
  const [saving, setSaving] = useState(false);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 max-w-2xl space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{user.name}</h2>
          <p className="text-xs text-slate-500 font-mono mt-0.5">{user.email} · {user.role.toUpperCase()}</p>
        </div>
        <button
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
        >
          <LogOut className="w-3.5 h-3.5" /> Sign Out
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
        <div><span className="text-slate-500">Jurisdiction:</span> <strong>{user.district} · {user.block} Block</strong></div>
        <div><span className="text-slate-500">Allotted GPs:</span> <strong>{user.allottedGPs || 'Managed by Admin'}</strong></div>
        {user.userId && (
          <div><span className="text-slate-500">Sheet User ID:</span> <strong className="font-mono">{user.userId}</strong></div>
        )}
        {user.source && (
          <div><span className="text-slate-500">Workspace:</span> <strong>{user.source === 'gas' ? 'Google Sheet Sync' : 'Cloud Workspace'}</strong></div>
        )}
      </div>

      {user.loginHistory && (
        <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="font-semibold text-slate-700 mb-1">Recent Login Activity</div>
          <div className="text-slate-600 font-mono text-[11px] whitespace-pre-wrap max-h-28 overflow-y-auto">
            {user.loginHistory}
          </div>
        </div>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          try {
            await onSaveProfile({ name, mobile, designation });
          } finally {
            setSaving(false);
          }
        }}
        className="space-y-3 text-xs pt-2 border-t border-slate-100"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Display Name</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Designation</label>
            <input value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Mobile Number</label>
            <input value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 font-mono" />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Profile
        </button>
      </form>
    </div>
  );
}
