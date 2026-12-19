import { CheckCircle2, AlertCircle, Loader2, X } from 'lucide-react';
import { UploadTask } from '../lib/types';

export function UploadQueueBar({
  tasks,
  onClearFinished,
}: {
  tasks: UploadTask[];
  onClearFinished: () => void;
}) {
  if (tasks.length === 0) return null;

  const activeCount = tasks.filter((t) => t.status === 'uploading').length;
  const errorCount = tasks.filter((t) => t.status === 'error').length;

  return (
    <div className="fixed bottom-16 lg:bottom-4 right-3 left-3 sm:left-auto sm:w-80 z-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden no-print">
      <div className="px-3.5 py-2 bg-navy-900 text-white flex items-center justify-between text-xs">
        <span className="font-semibold flex items-center gap-2">
          {activeCount > 0 ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
          ) : errorCount > 0 ? (
            <AlertCircle className="w-3.5 h-3.5 text-red-400" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          )}
          {activeCount > 0
            ? `Syncing ${activeCount} upload${activeCount === 1 ? '' : 's'}...`
            : errorCount > 0
            ? `${errorCount} upload issue${errorCount === 1 ? '' : 's'}`
            : 'All uploads synced'}
        </span>
        {activeCount === 0 && (
          <button
            onClick={onClearFinished}
            className="p-0.5 text-slate-300 hover:text-white"
            aria-label="Dismiss upload list"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 text-xs">
        {tasks.slice(0, 5).map((t) => (
          <div key={t.id} className="px-3.5 py-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-medium text-slate-900 truncate">{t.label}</div>
              <div className="text-[11px] text-slate-500 truncate">{t.projectName}</div>
              {t.error && <div className="text-[11px] text-red-600 mt-0.5">{t.error}</div>}
            </div>
            <div className="shrink-0 font-mono text-[11px] tabular-nums">
              {t.status === 'uploading' && <span className="text-amber-700">{t.sizeKB} KB</span>}
              {t.status === 'done' && <span className="text-emerald-700">Synced</span>}
              {t.status === 'error' && <span className="text-red-700">Failed</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
