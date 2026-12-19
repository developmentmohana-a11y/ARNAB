import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  LayoutDashboard,
  Camera,
  Database,
  Ticket,
  MapPinned,
  Users,
  FileBarChart2,
  Trash2,
  SearchCode,
  UserCircle,
  Landmark,
  LogOut,
  RefreshCw,
  Menu,
  X,
  Clock,
  Loader2,
  Settings2,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  addAddressRecord,
  addRAExpenditureAtomic,
  addSchemeRecord,
  createProject,
  ensureUserProfile,
  fetchPortalBundle,
  restoreTrashProject,
  reviewUpdateRequest,
  saveEmployeeProfile,
  seedSampleMohanaData,
  softDeleteProject,
  submitUpdateRequest,
  updateGPAllotmentAtomic,
  updateOwnUserProfile,
  updateProjectDirect,
  uploadProgressPhotoAtomic,
} from './lib/db';
import {
  fetchServerDefaultGasUrl,
  gasAddRAExpenditure,
  gasFetchBootstrap,
  gasLogin,
  gasResetPassword,
  gasRestoreProject,
  gasReviewUpdateRequest,
  gasSaveEmployee,
  gasSoftDelete,
  gasSubmitUpdateRequest,
  gasUpdateGPAllotment,
  gasUpdateProject,
  gasUploadPhoto,
  getSavedGasUrl,
} from './lib/gasClient';
import { getSavedCompressionPreset } from './lib/imageUtils';
import {
  AddressRecord,
  CompressedPhotoResult,
  CompressionPreset,
  EmployeeRecord,
  ExpenditureLogRecord,
  MediaAssetRecord,
  PortalTab,
  ProjectRecord,
  SchemeRecord,
  SyncMode,
  UpdateRequestRecord,
  UploadTask,
  UserProfile,
} from './lib/types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer, ToastItem, ToastType } from './components/Toast';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { CaptureStudioView } from './components/CaptureStudioView';
import { ProjectsTableView } from './components/ProjectsTableView';
import { ProjectDossierModal } from './components/ProjectDossierModal';
import { RAModal } from './components/RAModal';
import { ProposeUpdateModal, UpdateRequestsView } from './components/UpdateRequestsView';
import { EmployeesManagerView, GPAllotmentView } from './components/AdminManagersView';
import {
  AdvanceSearchView,
  MyProfileView,
  ReportsCenterView,
  TrashView,
} from './components/ReportsTrashSearchViews';
import { LightboxModal } from './components/LightboxModal';
import { SyncSettingsModal } from './components/SyncSettingsModal';
import { UploadQueueBar } from './components/UploadQueueBar';

const IDLE_LIMIT_MS = 15 * 60 * 1000;
const WARN_AT_MS = 14 * 60 * 1000;

const NAV_META: Record<PortalTab, { label: string; short: string; icon: typeof LayoutDashboard }> = {
  dashboard: { label: 'Executive Dashboard', short: 'Home', icon: LayoutDashboard },
  capture: { label: 'Capture & Bills', short: 'Capture', icon: Camera },
  projects: { label: 'Project Database', short: 'Projects', icon: Database },
  requests: { label: 'Update Requests', short: 'Tokens', icon: Ticket },
  'gp-allot': { label: 'GP Allotment', short: 'GPs', icon: MapPinned },
  employees: { label: 'AE/JE Profiles', short: 'Staff', icon: Users },
  reports: { label: 'Reports Center', short: 'Reports', icon: FileBarChart2 },
  trash: { label: 'Trash Records', short: 'Trash', icon: Trash2 },
  'adv-search': { label: 'Advance Search', short: 'Search', icon: SearchCode },
  profile: { label: 'My Profile', short: 'Profile', icon: UserCircle },
};

function PortalApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [user, setUser] = useState<UserProfile | null>(null);

  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [syncMode, setSyncMode] = useState<SyncMode>('gas');
  const syncModeRef = useRef<SyncMode>('gas');
  const [compressionPreset, setCompressionPreset] = useState<CompressionPreset>(() =>
    getSavedCompressionPreset()
  );
  const [syncSettingsOpen, setSyncSettingsOpen] = useState(false);
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [activeTab, setActiveTab] = useState<PortalTab>('dashboard');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [schemes, setSchemes] = useState<SchemeRecord[]>([]);
  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [expenditureLogs, setExpenditureLogs] = useState<ExpenditureLogRecord[]>([]);
  const [updateRequests, setUpdateRequests] = useState<UpdateRequestRecord[]>([]);

  const [captureProjectId, setCaptureProjectId] = useState<string | null>(null);
  const [dossierProject, setDossierProject] = useState<ProjectRecord | null>(null);
  const [raProject, setRaProject] = useState<ProjectRecord | null>(null);
  const [reqProject, setReqProject] = useState<ProjectRecord | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<MediaAssetRecord | null>(null);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastActivityRef = useRef<number>(Date.now());
  const [idleRemaining, setIdleRemaining] = useState('15:00');
  const [idleWarnOpen, setIdleWarnOpen] = useState(false);

  useEffect(() => {
    syncModeRef.current = syncMode;
  }, [syncMode]);

  const pushToast = useCallback((message: string, type: ToastType = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshData = useCallback(
    async (profile: UserProfile, mode: SyncMode, silent = false) => {
      if (!silent) setLoadingData(true);
      try {
        const bundle =
          mode === 'gas'
            ? await gasFetchBootstrap(gasUrl, profile)
            : await fetchPortalBundle(profile);
        setProjects(bundle.projects);
        setEmployees(bundle.employees);
        setSchemes(bundle.schemes);
        setAddresses(bundle.addresses);
        setExpenditureLogs(bundle.expenditureLogs);
        setUpdateRequests(bundle.updateRequests);
        setDossierProject((prev) =>
          prev ? bundle.projects.find((p) => p.id === prev.id || (mode === 'gas' && p.slNo === prev.slNo && p.isTrash === prev.isTrash)) || null : null
        );
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Unable to sync database.',
          'error'
        );
      } finally {
        if (!silent) setLoadingData(false);
      }
    },
    [gasUrl, pushToast]
  );

  // Load optional server-side default Apps Script URL if none stored locally
  useEffect(() => {
    if (!gasUrl) {
      fetchServerDefaultGasUrl().then((url) => {
        if (url) setGasUrl(url);
      });
    }
  }, [gasUrl]);

  // Startup connection check & Firebase auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      // Never override an active Google Sheet Sync session
      if (syncModeRef.current === 'gas' && fbUser === null) {
        setAuthReady(true);
        return;
      }
      if (!fbUser) {
        setUser(null);
        setProjects([]);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await ensureUserProfile(fbUser);
        const enriched: UserProfile = { ...profile, source: 'firebase' };
        setSyncMode('firebase');
        syncModeRef.current = 'firebase';
        setUser(enriched);
        lastActivityRef.current = Date.now();
        setAuthReady(true);
        await refreshData(enriched, 'firebase');
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Could not load your user profile.'
        );
        setAuthReady(true);
      }
    });
    return unsub;
  }, [refreshData]);

  // 15-minute idle session monitor
  useEffect(() => {
    if (!user) return;
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remain = Math.max(0, IDLE_LIMIT_MS - elapsed);
      const mins = Math.floor(remain / 60000);
      const secs = Math.floor((remain % 60000) / 1000);
      setIdleRemaining(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);

      if (elapsed >= WARN_AT_MS && elapsed < IDLE_LIMIT_MS) {
        setIdleWarnOpen(true);
      }
      if (elapsed >= IDLE_LIMIT_MS) {
        setIdleWarnOpen(false);
        if (syncModeRef.current === 'firebase') {
          signOut(auth).catch(() => {});
        } else {
          setUser(null);
          setProjects([]);
        }
        pushToast('Signed out after 15 minutes of inactivity.', 'warning');
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      window.clearInterval(timer);
    };
  }, [user, pushToast]);

  const handleGasLogin = async (
    role: 'engineer' | 'admin',
    userId: string,
    password: string
  ) => {
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await gasLogin(gasUrl, role, userId, password);
      if (!res.success || !res.user) {
        setAuthError(res.message || 'Invalid User ID or Password.');
        return;
      }
      setSyncMode('gas');
      syncModeRef.current = 'gas';
      setUser(res.user);
      setActiveTab('dashboard');
      lastActivityRef.current = Date.now();
      await refreshData(res.user, 'gas');
      pushToast(`Synced ${res.user.name}'s workspace from Google Sheet.`);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to reach your Google Apps Script URL.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGasResetPassword = async (
    role: 'engineer' | 'admin',
    userId: string,
    verification: string,
    newPwd: string
  ) => {
    return gasResetPassword(gasUrl, role, userId, verification, newPwd);
  };

  const handleFirebaseSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      setSyncMode('firebase');
      syncModeRef.current = 'firebase';
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (syncMode === 'firebase') {
      await signOut(auth);
    }
    setUser(null);
    setProjects([]);
    setEmployees([]);
    setSchemes([]);
    setAddresses([]);
    setExpenditureLogs([]);
    setUpdateRequests([]);
    setActiveTab('dashboard');
    setDossierProject(null);
    setCaptureProjectId(null);
    setUploadTasks([]);
    setAuthError('');
  };

  const handleClearFinishedUploads = useCallback(() => {
    setUploadTasks((prev) => prev.filter((t) => t.status === 'uploading'));
  }, []);

  // Background non-blocking photo upload queue
  const handleUploadPhoto = useCallback(
    (
      project: ProjectRecord,
      slot: 'before' | 'during' | 'after',
      photo: CompressedPhotoResult
    ) => {
      if (!user) return;
      const taskId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const task: UploadTask = {
        id: taskId,
        projectName: project.name,
        label: `${slot.toUpperCase()} Photo`,
        sizeKB: photo.compSizeKB,
        status: 'uploading',
      };
      setUploadTasks((prev) => [task, ...prev].slice(0, 8));

      const activeMode = syncModeRef.current;
      const runUpload = async () => {
        try {
          if (activeMode === 'gas') {
            await gasUploadPhoto(gasUrl, project, slot, photo, user);
          } else {
            await uploadProgressPhotoAtomic(project, slot, photo, user);
          }
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: 'done' } : t))
          );
          pushToast(`${slot.toUpperCase()} photo synced (${photo.compSizeKB} KB).`);
          await refreshData(user, activeMode, true);
          window.setTimeout(() => {
            setUploadTasks((prev) => prev.filter((t) => t.id !== taskId || t.status === 'error'));
          }, 6000);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: 'error', error: msg } : t))
          );
          pushToast(`${slot.toUpperCase()} upload failed: ${msg}`, 'error');
        }
      };
      void runUpload();
    },
    [gasUrl, user, pushToast, refreshData]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 text-slate-600 text-sm">
        <Loader2 className="w-7 h-7 animate-spin text-navy-900" />
        <span>Loading ARNAB Portal...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))}
        />
        <AuthScreen
          gasUrl={gasUrl}
          onOpenSyncSettings={() => setSyncSettingsOpen(true)}
          onGasLogin={handleGasLogin}
          onGasResetPassword={handleGasResetPassword}
          onFirebaseSignIn={handleFirebaseSignIn}
          busy={authBusy}
          error={authError}
        />
        <SyncSettingsModal
          open={syncSettingsOpen}
          gasUrl={gasUrl}
          compressionPreset={compressionPreset}
          onClose={() => setSyncSettingsOpen(false)}
          onSaveUrl={(url) => {
            setGasUrl(url);
            pushToast(url ? 'Google Sheet URL saved.' : 'Google Sheet URL cleared.');
          }}
          onChangePreset={(preset) => {
            setCompressionPreset(preset);
            pushToast(`Photo mode set to ${preset === 'fast' ? 'Fast Mobile' : 'High Detail'}.`);
          }}
        />
      </>
    );
  }

  const isAdmin = user.role === 'admin';
  const pendingCount = updateRequests.filter((r) => r.status === 'Pending').length;

  const navOrder: PortalTab[] = isAdmin
    ? [
        'dashboard',
        'capture',
        'projects',
        'requests',
        'gp-allot',
        'employees',
        'reports',
        'trash',
        'adv-search',
        'profile',
      ]
    : ['dashboard', 'capture', 'projects', 'requests', 'profile'];

  const mobileTabs: PortalTab[] = ['dashboard', 'capture', 'projects', 'requests', 'profile'];

  const handleUploadBill = async (
    project: ProjectRecord,
    amount: number,
    photo: CompressedPhotoResult
  ) => {
    if (syncMode === 'gas') {
      const res = await gasAddRAExpenditure(gasUrl, project, amount, photo, user);
      pushToast(`RA bill saved. Balance: ₹${Math.round(res.balance).toLocaleString('en-IN')}`);
    } else {
      const res = await addRAExpenditureAtomic(project, amount, photo, user);
      pushToast(`RA bill logged (${res.logId}). Balance: ₹${Math.round(res.balanceRs).toLocaleString('en-IN')}`);
    }
    await refreshData(user, syncMode, true);
  };

  const activeNavLabel = NAV_META[activeTab].label;

  return (
    <div className="min-h-screen bg-slate-100/70 flex">
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((x) => x.id !== id))}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-navy-900 text-white shrink-0 border-r border-navy-950 no-print">
        <div className="px-5 py-4 border-b border-white/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-saffron-600/20 border border-saffron-500/40 flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4 text-amber-400" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm tracking-tight whitespace-nowrap truncate">
              ARNAB Portal
            </div>
            <div className="text-[10px] text-slate-300 truncate">
              {syncMode === 'gas' ? 'Google Sheet Sync' : 'Cloud Workspace'}
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navOrder.map((tab) => {
            const meta = NAV_META[tab];
            const Icon = meta.icon;
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-navy-900'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{meta.label}</span>
                </span>
                {tab === 'requests' && pendingCount > 0 && (
                  <span className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${active ? 'bg-red-100 text-red-700' : 'bg-amber-400 text-navy-950'}`}>
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="flex items-center justify-between text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Idle timer
            </span>
            <span className="font-mono tabular-nums text-amber-300">{idleRemaining}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-semibold text-white truncate">{user.name}</div>
              <div className="text-[11px] text-slate-400 truncate">
                {isAdmin ? 'Admin' : user.designation} · {user.block}
              </div>
            </div>
            <button
              onClick={handleSignOut}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] bg-navy-900 text-white flex flex-col h-full">
            <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <div className="font-display font-bold text-sm">ARNAB Portal</div>
                <div className="text-[10px] text-slate-300">
                  {syncMode === 'gas' ? 'Google Sheet Sync' : 'Cloud Workspace'}
                </div>
              </div>
              <button onClick={() => setDrawerOpen(false)} className="p-1 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navOrder.map((tab) => {
                const meta = NAV_META[tab];
                const Icon = meta.icon;
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    onClick={() => {
                      setActiveTab(tab);
                      setDrawerOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active ? 'bg-white text-navy-900' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {meta.label}
                    </span>
                    {tab === 'requests' && pendingCount > 0 && (
                      <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-amber-400 text-navy-950">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10 space-y-2.5 text-xs">
              <button
                onClick={() => {
                  setDrawerOpen(false);
                  setSyncSettingsOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/10 text-slate-100 hover:bg-white/20"
              >
                <Settings2 className="w-3.5 h-3.5" /> Sync &amp; Upload Settings
              </button>
              <div className="flex items-center justify-between">
                <span className="truncate">{user.name}</span>
                <button onClick={handleSignOut} className="inline-flex items-center gap-1 text-amber-300">
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Single-Row Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-700 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate whitespace-nowrap">
              {activeNavLabel}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => setSyncSettingsOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              title="Sync & photo speed settings"
              aria-label="Sync & photo speed settings"
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => refreshData(user, syncMode)}
              disabled={loadingData}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              title="Refresh database"
              aria-label="Refresh database"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            </button>
            {activeTab !== 'capture' && (
              <button
                onClick={() => setActiveTab('capture')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline">Capture Photo / Bill</span>
                <span className="sm:hidden">Capture</span>
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 p-3 sm:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {loadingData && projects.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-sm">
              <Loader2 className="w-6 h-6 animate-spin text-navy-900" />
              <span>
                {syncMode === 'gas'
                  ? 'Syncing projects from Google Sheet...'
                  : 'Syncing project database...'}
              </span>
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  user={user}
                  projects={projects}
                  expenditureLogs={expenditureLogs}
                  updateRequests={updateRequests}
                  onNavigate={(tab) => setActiveTab(tab)}
                  onOpenProject={(p) => setDossierProject(p)}
                  onOpenCapture={(p) => {
                    setCaptureProjectId(p.id);
                    setActiveTab('capture');
                  }}
                  onOpenNewProject={() => {
                    if (syncMode === 'gas') {
                      pushToast('Add new projects directly in your Google Sheet.', 'warning');
                      return;
                    }
                    setActiveTab('projects');
                    setShowNewProjectModal(true);
                  }}
                  onSeedSampleData={async () => {
                    if (syncMode === 'gas') {
                      pushToast('Sample seeding is only available in Cloud Workspace mode.', 'warning');
                      return;
                    }
                    const seeded = await seedSampleMohanaData(user);
                    if (seeded) {
                      pushToast('Sample Mohana Block records created.');
                    } else {
                      pushToast('Sample data was already initialized.', 'warning');
                    }
                    await refreshData(user, syncMode);
                  }}
                />
              )}

              {activeTab === 'capture' && (
                <CaptureStudioView
                  user={user}
                  syncMode={syncMode}
                  compressionPreset={compressionPreset}
                  projects={projects}
                  expenditureLogs={expenditureLogs}
                  selectedProjectId={captureProjectId}
                  onSelectProject={setCaptureProjectId}
                  onUploadPhoto={handleUploadPhoto}
                  onUploadBill={handleUploadBill}
                  onViewMedia={setLightboxMedia}
                  onOpenSyncSettings={() => setSyncSettingsOpen(true)}
                />
              )}

              {activeTab === 'projects' && (
                <ProjectsTableView
                  user={user}
                  syncMode={syncMode}
                  projects={projects}
                  employees={employees}
                  schemes={schemes}
                  addresses={addresses}
                  showNewModal={showNewProjectModal}
                  onToggleNewModal={setShowNewProjectModal}
                  onOpenProject={(p) => setDossierProject(p)}
                  onOpenCapture={(p) => {
                    setCaptureProjectId(p.id);
                    setActiveTab('capture');
                  }}
                  onOpenRAModal={(p) => setRaProject(p)}
                  onCreateProject={async (data) => {
                    if (syncMode === 'gas') {
                      pushToast('Add new project rows directly in your Google Sheet.', 'warning');
                      return;
                    }
                    await createProject(data, user);
                    pushToast(`Project "${data.name}" created.`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'requests' && (
                <UpdateRequestsView
                  user={user}
                  requests={updateRequests}
                  onReview={async (req, decision, remark) => {
                    if (syncMode === 'gas') {
                      if (!req.rowIndex) throw new Error('Missing Google Sheet row index for this request.');
                      await gasReviewUpdateRequest(gasUrl, req.rowIndex, decision, remark, user);
                    } else {
                      await reviewUpdateRequest(req, decision, remark, user);
                    }
                    pushToast(`Token ${req.tokenId} marked as ${decision}.`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'gp-allot' && isAdmin && (
                <GPAllotmentView
                  user={user}
                  addresses={addresses}
                  employees={employees}
                  projects={projects}
                  onAllot={async (gp, emp, cascade) => {
                    if (syncMode === 'gas') {
                      if (!emp.rowIndex) throw new Error('Missing Google Sheet row index for engineer.');
                      await gasUpdateGPAllotment(gasUrl, gp, emp.rowIndex, cascade, user);
                      pushToast(`GP "${gp}" allotted to ${emp.name}.`);
                    } else {
                      const count = await updateGPAllotmentAtomic(
                        gp,
                        emp,
                        employees,
                        projects,
                        cascade,
                        user
                      );
                      pushToast(`GP "${gp}" allotted to ${emp.name}${cascade ? ` (${count} project(s) updated)` : ''}.`);
                    }
                    await refreshData(user, syncMode, true);
                  }}
                  onAddGP={async (district, block, gp, village) => {
                    if (syncMode === 'gas') {
                      pushToast('Add new Gram Panchayats in the ADDRESS sheet.', 'warning');
                      return;
                    }
                    await addAddressRecord(district, block, gp, village, user);
                    pushToast(`Gram Panchayat "${gp}" added.`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'employees' && isAdmin && (
                <EmployeesManagerView
                  user={user}
                  employees={employees}
                  schemes={schemes}
                  onSaveEmployee={async (emp) => {
                    if (syncMode === 'gas') {
                      await gasSaveEmployee(gasUrl, emp, user);
                    } else {
                      await saveEmployeeProfile(emp, user);
                    }
                    pushToast(`Engineer profile saved for ${emp.name}.`);
                    await refreshData(user, syncMode, true);
                  }}
                  onAddScheme={async (slNo, name, acc, bank, ifsc) => {
                    if (syncMode === 'gas') {
                      pushToast('Add new Schemes in the SCHEME sheet.', 'warning');
                      return;
                    }
                    await addSchemeRecord(slNo, name, acc, bank, ifsc, user);
                    pushToast(`Scheme "${name}" added.`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'reports' && isAdmin && (
                <ReportsCenterView projects={projects} expenditureLogs={expenditureLogs} />
              )}

              {activeTab === 'trash' && isAdmin && (
                <TrashView
                  projects={projects}
                  onView={(p) => setDossierProject(p)}
                  onRestore={async (p) => {
                    if (syncMode === 'gas') {
                      await gasRestoreProject(gasUrl, p.slNo, user);
                    } else {
                      await restoreTrashProject(p, user);
                    }
                    pushToast(`Restored "${p.name}".`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'adv-search' && isAdmin && (
                <AdvanceSearchView
                  projects={projects}
                  onView={(p) => setDossierProject(p)}
                  onRestore={async (p) => {
                    if (syncMode === 'gas') {
                      await gasRestoreProject(gasUrl, p.slNo, user);
                    } else {
                      await restoreTrashProject(p, user);
                    }
                    pushToast(`Restored "${p.name}".`);
                    await refreshData(user, syncMode, true);
                  }}
                />
              )}

              {activeTab === 'profile' && (
                <MyProfileView
                  user={user}
                  onSaveProfile={async (updates) => {
                    if (syncMode === 'gas') {
                      pushToast('Update your profile details in the EMPLOYEE PROFILE sheet.', 'warning');
                      return;
                    }
                    await updateOwnUserProfile(user.uid, updates);
                    setUser((prev) => (prev ? { ...prev, ...updates } : prev));
                    pushToast('Profile updated.');
                  }}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-white border-t border-slate-200 grid grid-cols-5 h-14 no-print">
        {mobileTabs.map((tab) => {
          const meta = NAV_META[tab];
          const Icon = meta.icon;
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-navy-900 font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{meta.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Background Non-blocking Upload Queue */}
      <UploadQueueBar tasks={uploadTasks} onClearFinished={handleClearFinishedUploads} />

      {/* Modals */}
      <SyncSettingsModal
        open={syncSettingsOpen}
        gasUrl={gasUrl}
        compressionPreset={compressionPreset}
        onClose={() => setSyncSettingsOpen(false)}
        onSaveUrl={(url) => {
          setGasUrl(url);
          pushToast(url ? 'Google Sheet URL saved.' : 'Google Sheet URL cleared.');
        }}
        onChangePreset={(preset) => {
          setCompressionPreset(preset);
          pushToast(`Photo mode set to ${preset === 'fast' ? 'Fast Mobile' : 'High Detail'}.`);
        }}
      />

      <ProjectDossierModal
        project={dossierProject}
        user={user}
        syncMode={syncMode}
        compressionPreset={compressionPreset}
        schemes={schemes}
        expenditureLogs={expenditureLogs}
        onClose={() => setDossierProject(null)}
        onSaveEdit={async (project, patch) => {
          if (syncMode === 'gas') {
            await gasUpdateProject(gasUrl, project, patch, user);
          } else {
            await updateProjectDirect(project, patch, user);
          }
          pushToast('Project changes saved.');
          await refreshData(user, syncMode, true);
        }}
        onUploadPhoto={handleUploadPhoto}
        onOpenRAModal={(p) => setRaProject(p)}
        onOpenProposeUpdate={(p) => setReqProject(p)}
        onSoftDelete={async (p, reason) => {
          if (syncMode === 'gas') {
            await gasSoftDelete(gasUrl, p.slNo, reason, user);
          } else {
            await softDeleteProject(p, reason, user);
          }
          pushToast(`"${p.name}" moved to Trash.`);
          await refreshData(user, syncMode, true);
        }}
        onRestore={async (p) => {
          if (syncMode === 'gas') {
            await gasRestoreProject(gasUrl, p.slNo, user);
          } else {
            await restoreTrashProject(p, user);
          }
          pushToast(`"${p.name}" restored to Active Database.`);
          await refreshData(user, syncMode, true);
        }}
        onViewMedia={setLightboxMedia}
      />

      <RAModal
        project={raProject}
        user={user}
        onClose={() => setRaProject(null)}
        onSubmit={handleUploadBill}
      />

      <ProposeUpdateModal
        project={reqProject}
        onClose={() => setReqProject(null)}
        onSubmit={async (project, fieldKey, fieldName, oldValue, newValue, reason) => {
          const token =
            syncMode === 'gas'
              ? await gasSubmitUpdateRequest(
                  gasUrl,
                  project,
                  fieldKey,
                  oldValue,
                  newValue,
                  reason,
                  user
                )
              : await submitUpdateRequest(
                  project,
                  fieldKey,
                  fieldName,
                  oldValue,
                  newValue,
                  reason,
                  user,
                  updateRequests.length
                );
          pushToast(`Update Request submitted with Token ${token}.`);
          await refreshData(user, syncMode, true);
        }}
      />

      <LightboxModal media={lightboxMedia} onClose={() => setLightboxMedia(null)} />

      {/* 14-min Idle Warning Modal */}
      {idleWarnOpen && (
        <div className="fixed inset-0 z-[95] bg-slate-950/65 flex items-center justify-center p-4">
          <div className="bg-white max-w-xs w-full rounded-xl border border-slate-200 p-5 text-center shadow-2xl">
            <Clock className="w-8 h-8 text-amber-600 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-900 mb-1">Session Expiring Soon</h3>
            <p className="text-xs text-slate-600 mb-4">
              You have been idle for 14 minutes. You will be signed out in under a minute.
            </p>
            <button
              onClick={() => {
                lastActivityRef.current = Date.now();
                setIdleWarnOpen(false);
              }}
              className="w-full py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800"
            >
              Stay Signed In
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalApp />
    </ErrorBoundary>
  );
}
