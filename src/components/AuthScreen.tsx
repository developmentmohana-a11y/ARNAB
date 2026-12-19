import { useState } from 'react';
import {
  Landmark,
  Camera,
  FileSpreadsheet,
  ShieldCheck,
  Loader2,
  Link2,
  KeyRound,
  X,
  HardHat,
  UserCog,
} from 'lucide-react';
import { isValidGasUrl } from '../lib/gasClient';

interface AuthScreenProps {
  gasUrl: string;
  onOpenSyncSettings: () => void;
  onGasLogin: (role: 'engineer' | 'admin', userId: string, password: string) => Promise<void>;
  onGasResetPassword: (
    role: 'engineer' | 'admin',
    userId: string,
    verification: string,
    newPwd: string
  ) => Promise<{ success: boolean; message: string }>;
  onFirebaseSignIn: () => void;
  busy: boolean;
  error: string;
}

export function AuthScreen({
  gasUrl,
  onOpenSyncSettings,
  onGasLogin,
  onGasResetPassword,
  onFirebaseSignIn,
  busy,
  error,
}: AuthScreenProps) {
  const [authMode, setAuthMode] = useState<'gas' | 'firebase'>('gas');
  const [role, setRole] = useState<'engineer' | 'admin'>('engineer');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');

  const [resetOpen, setResetOpen] = useState(false);
  const [rpRole, setRpRole] = useState<'engineer' | 'admin'>('engineer');
  const [rpUid, setRpUid] = useState('');
  const [rpVer, setRpVer] = useState('');
  const [rpNew, setRpNew] = useState('');
  const [rpBusy, setRpBusy] = useState(false);
  const [rpMsg, setRpMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const connected = isValidGasUrl(gasUrl);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Institutional Summary */}
      <div className="lg:w-7/12 bg-navy-900 text-white p-6 sm:p-10 lg:p-16 flex flex-col justify-between">
        <div className="max-w-xl">
          <div className="flex items-center gap-3 mb-7 lg:mb-10">
            <div className="w-10 h-10 rounded-lg bg-saffron-600/20 border border-saffron-500/40 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-amber-400" />
            </div>
            <span className="text-lg font-semibold tracking-tight font-display">
              ARNAB Project Monitoring Portal
            </span>
          </div>

          <h1
            className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-white mb-4"
            style={{ textWrap: 'balance' }}
          >
            Fast mobile photo uploads synced to your existing Google Sheet.
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed mb-6 lg:mb-10">
            Sign in with your existing AE/JE or Admin ID from your Google Apps Script site.
            Every user sees their assigned projects, captures compressed site photos in seconds,
            and uploads RA bills directly to your Google Drive &amp; Sheet.
          </p>

          <div className="hidden sm:grid sm:grid-cols-3 gap-6 pt-8 border-t border-white/15">
            <div>
              <Camera className="w-5 h-5 text-amber-400 mb-2" />
              <div className="text-sm font-semibold text-white mb-1">5x Faster Uploads</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Smart mobile compression + background queue keeps site shoots instant.
              </p>
            </div>
            <div>
              <FileSpreadsheet className="w-5 h-5 text-amber-400 mb-2" />
              <div className="text-sm font-semibold text-white mb-1">Live Sheet Sync</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Reads &amp; writes directly to your existing ARNAB Google Sheet database.
              </p>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-amber-400 mb-2" />
              <div className="text-sm font-semibold text-white mb-1">User-Wise Access</div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Shows only each engineer&apos;s allotted GPs or Admin&apos;s Block jurisdiction.
              </p>
            </div>
          </div>
        </div>

        <div className="hidden lg:block text-xs text-slate-400 pt-10">
          Mobile Field Companion · Syncs with ARNAB Google Apps Script MIS
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="lg:w-5/12 flex items-center justify-center p-4 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          {/* Mode Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => setAuthMode('gas')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                authMode === 'gas'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google Sheet Sync
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('firebase')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors min-h-[38px] ${
                authMode === 'firebase'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cloud Workspace
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}

          {authMode === 'gas' ? (
            <div className="space-y-4">
              {/* Sync Connection Status Row */}
              <div className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {connected ? 'Sheet Sync Configured' : 'Connect Your Apps Script Site'}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate font-mono">
                    {connected ? gasUrl : 'Paste your Web App /exec URL to sync'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenSyncSettings}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-navy-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 shrink-0 min-h-[36px]"
                >
                  <Link2 className="w-3.5 h-3.5" /> {connected ? 'Edit' : 'Connect'}
                </button>
              </div>

              {/* Role Toggle */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('engineer')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors min-h-[44px] ${
                    role === 'engineer'
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <HardHat className="w-4 h-4" /> AE / JE Login
                </button>
                <button
                  type="button"
                  onClick={() => setRole('admin')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold rounded-xl border transition-colors min-h-[44px] ${
                    role === 'admin'
                      ? 'bg-navy-900 text-white border-navy-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <UserCog className="w-4 h-4" /> Admin Login
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!connected) {
                    onOpenSyncSettings();
                    return;
                  }
                  await onGasLogin(role, userId, password);
                }}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">User ID</label>
                  <input
                    type="text"
                    required
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="Enter your Sheet User ID"
                    className="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full text-sm border border-slate-300 rounded-xl px-3.5 py-2.5 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-navy-900/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-navy-900 rounded-xl hover:bg-navy-800 disabled:opacity-60 min-h-[48px] cursor-pointer"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {connected ? 'Sign In & Sync Projects' : 'Configure Sheet URL First'}
                </button>
              </form>

              <div className="flex items-center justify-between pt-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRpMsg(null);
                    setResetOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-navy-900 font-medium hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" /> Forgot / Reset Password?
                </button>
                <button
                  type="button"
                  onClick={onOpenSyncSettings}
                  className="text-slate-600 hover:text-navy-900 font-medium"
                >
                  Setup guide
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900">Standalone Cloud Workspace</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Sign in with Google to use this portal&apos;s built-in cloud database instead of
                syncing with an external Apps Script sheet.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={onFirebaseSignIn}
                className="w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-navy-900 rounded-xl hover:bg-navy-800 disabled:opacity-60 min-h-[48px] cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#ffffff"
                      d="M21.35 11.1H12v2.95h5.35c-.25 1.4-1.7 4.1-5.35 4.1-3.2 0-5.85-2.65-5.85-5.95s2.65-5.95 5.85-5.95c1.85 0 3.05.8 3.75 1.45l2.55-2.45C16.7 3.75 14.55 2.8 12 2.8 6.95 2.8 2.85 6.9 2.85 11.95S6.95 21.1 12 21.1c6.95 0 8.65-4.9 8.65-7.45 0-.5-.05-.9-.15-1.3-.05-.4-.1-.85-.15-1.25z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Reset Password Modal (GAS Mode) */}
      {resetOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/65 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-navy-900 text-white">
              <h3 className="text-sm font-semibold">Reset Password</h3>
              <button onClick={() => setResetOpen(false)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!connected) {
                  setRpMsg({ ok: false, text: 'Connect your Apps Script URL first.' });
                  return;
                }
                setRpBusy(true);
                setRpMsg(null);
                try {
                  const res = await onGasResetPassword(rpRole, rpUid, rpVer, rpNew);
                  setRpMsg({ ok: res.success, text: res.message });
                } finally {
                  setRpBusy(false);
                }
              }}
              className="p-4 space-y-3 text-xs"
            >
              <div>
                <label className="block font-medium text-slate-700 mb-1">Role</label>
                <select value={rpRole} onChange={(e) => setRpRole(e.target.value as 'engineer' | 'admin')} className="w-full border border-slate-300 rounded-lg px-2.5 py-2 bg-white">
                  <option value="engineer">AE / JE</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">User ID</label>
                <input required value={rpUid} onChange={(e) => setRpUid(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Registered Email or Mobile</label>
                <input required value={rpVer} onChange={(e) => setRpVer(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">New Password</label>
                <input required type="password" value={rpNew} onChange={(e) => setRpNew(e.target.value)} className="w-full border border-slate-300 rounded-lg px-2.5 py-2" />
              </div>
              {rpMsg && (
                <div className={`p-2 rounded text-xs ${rpMsg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                  {rpMsg.text}
                </div>
              )}
              <button disabled={rpBusy} type="submit" className="w-full py-2.5 font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50 min-h-[42px]">
                {rpBusy ? 'Updating...' : 'Reset Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
