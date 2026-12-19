import { useState } from 'react';
import { X, Copy, Check, Link2, Loader2, Zap, Image as ImageIcon } from 'lucide-react';
import {
  GAS_DOPOST_SNIPPET,
  gasPing,
  isValidGasUrl,
  setSavedGasUrl,
} from '../lib/gasClient';
import { CompressionPreset } from '../lib/types';
import { setSavedCompressionPreset } from '../lib/imageUtils';

interface SyncSettingsModalProps {
  open: boolean;
  gasUrl: string;
  compressionPreset: CompressionPreset;
  onClose: () => void;
  onSaveUrl: (url: string) => void;
  onChangePreset: (preset: CompressionPreset) => void;
}

export function SyncSettingsModal({
  open,
  gasUrl,
  compressionPreset,
  onClose,
  onSaveUrl,
  onChangePreset,
}: SyncSettingsModalProps) {
  const [urlInput, setUrlInput] = useState(gasUrl);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleTest = async () => {
    const trimmed = urlInput.trim();
    if (!isValidGasUrl(trimmed)) {
      setStatusMsg({
        ok: false,
        text: 'Enter a valid URL starting with https://script.google.com/macros/s/ and ending with /exec',
      });
      return;
    }
    setTesting(true);
    setStatusMsg(null);
    try {
      const res = await gasPing(trimmed);
      setStatusMsg({ ok: res.success, text: res.message });
      if (res.success) {
        setSavedGasUrl(trimmed);
        onSaveUrl(trimmed);
      }
    } catch (err) {
      setStatusMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to reach Apps Script Web App.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveOnly = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setSavedGasUrl('');
      onSaveUrl('');
      onClose();
      return;
    }
    if (!isValidGasUrl(trimmed)) {
      setStatusMsg({
        ok: false,
        text: 'URL must match https://script.google.com/macros/s/.../exec',
      });
      return;
    }
    setSavedGasUrl(trimmed);
    onSaveUrl(trimmed);
    onClose();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(GAS_DOPOST_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[85] bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-xl border border-slate-200 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 bg-navy-900 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-sm font-semibold truncate">Google Apps Script Sync Settings</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-sm">
          {/* Step 1: URL Input */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-800">
              Deployed Apps Script Web App URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="flex-1 text-xs font-mono border border-slate-300 rounded-lg px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-navy-900/20"
              />
              <button
                type="button"
                disabled={testing}
                onClick={handleTest}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap min-h-[42px]"
              >
                {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Test &amp; Connect
              </button>
            </div>
            {statusMsg && (
              <div
                className={`p-2.5 rounded-lg text-xs border ${
                  statusMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {statusMsg.text}
              </div>
            )}
          </div>

          {/* Photo Upload Speed Mode */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-800">Photo Upload Speed Preset</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSavedCompressionPreset('fast');
                  onChangePreset('fast');
                }}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  compressionPreset === 'fast'
                    ? 'border-navy-900 bg-navy-900/5'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Zap className="w-4 h-4 text-amber-600" /> Fast Mobile (Recommended)
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  Sharp 1120px JPEG (~120–260 KB). Uploads 5x–10x faster on mobile 4G networks.
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedCompressionPreset('high');
                  onChangePreset('high');
                }}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  compressionPreset === 'high'
                    ? 'border-navy-900 bg-navy-900/5'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ImageIcon className="w-4 h-4 text-navy-900" /> High Detail
                </div>
                <div className="text-[11px] text-slate-600 mt-1">
                  Crisp 1440px JPEG (~350–600 KB) for printed inspection dossiers.
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: Copyable doPost(e) bridge */}
          <div className="space-y-2.5 pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800">
                One-Time Setup: Add API Bridge to Your Existing Code.gs
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-navy-900 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>
            <ol className="text-xs text-slate-600 space-y-1 list-decimal list-inside">
              <li>Open your Apps Script project and paste the code below at the bottom of <strong>Code.gs</strong>.</li>
              <li>Click <strong>Deploy → Manage deployments → Edit → New version → Deploy</strong> (Execute as: Me, Who has access: Anyone).</li>
              <li>Paste the <strong>/exec</strong> URL above and tap <strong>Test &amp; Connect</strong>.</li>
            </ol>
            <pre className="bg-slate-950 text-slate-100 p-3 rounded-lg text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed">
              {GAS_DOPOST_SNIPPET}
            </pre>
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg min-h-[40px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSaveOnly}
            className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 min-h-[40px]"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
