import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { Camera, Plus, AlertTriangle, CheckCircle2, Database, Loader2 } from 'lucide-react';
import {
  ExpenditureLogRecord,
  PortalTab,
  ProjectRecord,
  UpdateRequestRecord,
  UserProfile,
} from '../lib/types';
import { formatRupees, PROJECT_STATUSES } from '../lib/validation';

interface DashboardViewProps {
  user: UserProfile;
  projects: ProjectRecord[];
  expenditureLogs: ExpenditureLogRecord[];
  updateRequests: UpdateRequestRecord[];
  onNavigate: (tab: PortalTab) => void;
  onOpenProject: (project: ProjectRecord) => void;
  onOpenCapture: (project: ProjectRecord) => void;
  onSeedSampleData: () => Promise<void>;
  onOpenNewProject: () => void;
}

const PIE_COLORS = ['#15803D', '#0B2545', '#D97706', '#DC2626', '#64748B', '#475569'];

const hasAllPhotos = (p: ProjectRecord) =>
  Boolean((p.beforePhotoId || p.beforePhotoUrl) && (p.duringPhotoId || p.duringPhotoUrl) && (p.afterPhotoId || p.afterPhotoUrl));

export function DashboardView({
  user,
  projects,
  expenditureLogs,
  updateRequests,
  onNavigate,
  onOpenProject,
  onOpenCapture,
  onSeedSampleData,
  onOpenNewProject,
}: DashboardViewProps) {
  const [filterGP, setFilterGP] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterAE, setFilterAE] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [seeding, setSeeding] = useState(false);

  const isAdmin = user.role === 'admin';
  const activeProjects = useMemo(() => projects.filter((p) => !p.isTrash), [projects]);

  const filterOptions = useMemo(() => {
    const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean))).sort();
    return {
      gps: uniq(activeProjects.map((p) => p.gp)),
      types: uniq(activeProjects.map((p) => p.type)),
      aes: uniq(activeProjects.map((p) => p.aeJeName)),
    };
  }, [activeProjects]);

  const filtered = useMemo(
    () =>
      activeProjects.filter(
        (p) =>
          (!filterGP || p.gp === filterGP) &&
          (!filterType || p.type === filterType) &&
          (!filterAE || p.aeJeName === filterAE) &&
          (!filterStatus || p.status === filterStatus)
      ),
    [activeProjects, filterGP, filterType, filterAE, filterStatus]
  );

  const stats = useMemo(() => {
    const total = filtered.length;
    const totalSanc = filtered.reduce((s, p) => s + p.sanctionedRs, 0);
    const totalExp = filtered.reduce((s, p) => s + p.totalExpRs, 0);
    const balance = Math.max(0, totalSanc - totalExp);
    const utilPct = totalSanc > 0 ? ((totalExp / totalSanc) * 100).toFixed(1) : '0.0';
    const fullPhotos = filtered.filter((p) => hasAllPhotos(p)).length;
    const photoComp = total > 0 ? Math.round((fullPhotos / total) * 100) : 0;
    const pendingTokens = updateRequests.filter((r) => r.status === 'Pending').length;
    return { total, totalSanc, totalExp, balance, utilPct, fullPhotos, photoComp, pendingTokens };
  }, [filtered, updateRequests]);

  const financialChart = useMemo(() => {
    const grp: Record<string, { name: string; Sanctioned: number; Expenditure: number; Balance: number }> = {};
    filtered.forEach((p) => {
      const k = (isAdmin ? p.gp : p.type) || 'Unassigned';
      if (!grp[k]) grp[k] = { name: k.slice(0, 14), Sanctioned: 0, Expenditure: 0, Balance: 0 };
      grp[k].Sanctioned += p.sanctionedRs;
      grp[k].Expenditure += p.totalExpRs;
      grp[k].Balance += Math.max(0, p.sanctionedRs - p.totalExpRs);
    });
    return Object.values(grp).slice(0, 8);
  }, [filtered, isAdmin]);

  const statusChart = useMemo(() => {
    const map: Record<string, number> = {};
    filtered.forEach((p) => {
      map[p.status] = (map[p.status] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [filtered]);

  const trendChart = useMemo(() => {
    const map: Record<string, number> = {};
    expenditureLogs.forEach((l) => {
      const datePart = l.displayTime.split(' ')[0] || '';
      const segs = datePart.split('-');
      const key = segs.length === 3 ? `${segs[1]}-${segs[2]}` : 'Other';
      map[key] = (map[key] || 0) + l.currentExpRs;
    });
    return Object.entries(map).map(([month, amount]) => ({ month, amount }));
  }, [expenditureLogs]);

  const aePerfChart = useMemo(() => {
    if (!isAdmin) return [];
    const map: Record<string, { name: string; Completed: number; Pending: number; MissingPhotos: number }> = {};
    filtered.forEach((p) => {
      const n = (p.aeJeName || 'Unassigned').split(' ').slice(0, 2).join(' ');
      if (!map[n]) map[n] = { name: n, Completed: 0, Pending: 0, MissingPhotos: 0 };
      if (p.status === 'Completed') map[n].Completed += 1;
      else map[n].Pending += 1;
      if (!hasAllPhotos(p)) map[n].MissingPhotos += 1;
    });
    return Object.values(map).slice(0, 8);
  }, [filtered, isAdmin]);

  const alerts = useMemo(() => {
    const list: { key: string; tag: string; tone: string; text: string; project: ProjectRecord }[] = [];
    filtered.forEach((p) => {
      if (p.status === 'Completed' && !hasAllPhotos(p)) {
        list.push({
          key: `ph-${p.id}`,
          tag: 'Photo Missing',
          tone: 'text-amber-700',
          text: `${p.name} (${p.gp}) is marked Completed but missing progress photo(s).`,
          project: p,
        });
      }
      if (p.sanctionedRs > 0 && p.totalExpRs >= p.sanctionedRs * 0.9) {
        const over = p.totalExpRs > p.sanctionedRs;
        list.push({
          key: `ex-${p.id}`,
          tag: over ? 'Over-Exp' : '90%+ Spent',
          tone: over ? 'text-red-700' : 'text-amber-700',
          text: `${p.name}: ${formatRupees(p.totalExpRs)} spent of ${formatRupees(p.sanctionedRs)}.`,
          project: p,
        });
      }
    });
    return list.slice(0, 10);
  }, [filtered]);

  if (activeProjects.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-6">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-navy-900 flex items-center justify-center mx-auto mb-4">
          <Database className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">No active projects yet</h2>
        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
          {isAdmin
            ? 'Start by adding your first infrastructure project, or load sample Mohana Block (Gajapati) records to test photo capture and RA bill uploads immediately.'
            : 'No projects are currently assigned to your email address. Ask your Administrator to map your Google email to your Gram Panchayats.'}
        </p>
        {isAdmin && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={onOpenNewProject}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 transition-colors"
            >
              <Plus className="w-4 h-4" /> Add First Project
            </button>
            <button
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedSampleData();
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-60"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              Load Sample Mohana Block Data
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Gram Panchayat</label>
            <select
              value={filterGP}
              onChange={(e) => setFilterGP(e.target.value)}
              className="w-full text-sm border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20"
            >
              <option value="">All Gram Panchayats</option>
              {filterOptions.gps.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Project Type</label>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full text-sm border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20"
            >
              <option value="">All Types</option>
              {filterOptions.types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          {isAdmin && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Assigned AE / JE</label>
              <select
                value={filterAE}
                onChange={(e) => setFilterAE(e.target.value)}
                className="w-full text-sm border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              >
                <option value="">All Engineers</option>
                {filterOptions.aes.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Project Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full text-sm border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-navy-900/20"
            >
              <option value="">All Statuses</option>
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* KPI Grid (no thick left borders, clean hairline border + tabular figures) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Active Projects</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.total}</div>
          <div className="text-xs text-slate-500 mt-1">Filtered view</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Sanctioned Funds</div>
          <div className="text-lg font-bold text-navy-900 font-mono tabular-nums truncate">
            {formatRupees(stats.totalSanc)}
          </div>
          <div className="text-xs text-slate-500 mt-1">SDRF / NDRF</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">RA Expenditure</div>
          <div className="text-lg font-bold text-emerald-700 font-mono tabular-nums truncate">
            {formatRupees(stats.totalExp)}
          </div>
          <div className="text-xs text-emerald-700 mt-1 font-mono tabular-nums">{stats.utilPct}% utilized</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Balance Funds</div>
          <div className="text-lg font-bold text-amber-700 font-mono tabular-nums truncate">
            {formatRupees(stats.balance)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Remaining</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Photo Compliance</div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">{stats.photoComp}%</div>
          <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {stats.fullPhotos}/{stats.total} complete (3/3)
          </div>
        </div>
        <button
          onClick={() => onNavigate('requests')}
          className="text-left bg-white border border-slate-200 hover:border-navy-900/40 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500 mb-1">Pending Tokens</div>
          <div className={`text-2xl font-bold font-mono tabular-nums ${stats.pendingTokens > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {stats.pendingTokens}
          </div>
          <div className="text-xs text-navy-800 mt-1">Open requests</div>
        </button>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Sanctioned vs. Expenditure vs. Balance (₹)
          </h3>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={financialChart} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: unknown) => formatRupees(Number(val))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="Sanctioned" fill="#0B2545" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Expenditure" fill="#15803D" radius={[3, 3, 0, 0]} />
                <Bar dataKey="Balance" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Project Status Breakdown</h3>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusChart}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={2}
                >
                  {statusChart.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={`${isAdmin ? 'lg:col-span-6' : 'lg:col-span-12'} bg-white border border-slate-200 rounded-xl p-4`}>
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Monthly RA Expenditure Trend</h3>
          <div className="h-[240px] w-full">
            {trendChart.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendChart} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(val: unknown) => formatRupees(Number(val))} />
                  <Area type="monotone" dataKey="amount" name="RA Expenditure" stroke="#0B2545" fill="#0B2545" fillOpacity={0.12} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Upload an RA bill in Capture &amp; Bills to populate the expenditure trend.
              </div>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-4">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">AE/JE Progress &amp; Photo Compliance</h3>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={aePerfChart} layout="vertical" margin={{ top: 5, right: 12, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Completed" stackId="a" fill="#15803D" />
                  <Bar dataKey="Pending" stackId="a" fill="#D97706" />
                  <Bar dataKey="MissingPhotos" name="Missing Photos" stackId="a" fill="#DC2626" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>

      {/* Actionable Alerts */}
      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Actionable Alerts &amp; Compliance Checks
          </h3>
          <span className="text-xs text-slate-500 font-mono tabular-nums">{alerts.length} item(s)</span>
        </div>

        {alerts.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 py-2">
            <CheckCircle2 className="w-4 h-4" /> All filtered projects are within budget and photo compliance.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.map((a) => (
              <div key={a.key} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="min-w-0">
                  <span className={`font-semibold mr-2 ${a.tone}`}>{a.tag}</span>
                  <span className="text-slate-700">{a.text}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => onOpenCapture(a.project)}
                    className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    Capture Photo
                  </button>
                  <button
                    onClick={() => onOpenProject(a.project)}
                    className="text-xs font-medium text-navy-900 hover:underline whitespace-nowrap"
                  >
                    View Dossier
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
