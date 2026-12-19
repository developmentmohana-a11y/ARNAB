import { X, Download, MapPin, User, Calendar } from 'lucide-react';
import { MediaAssetRecord } from '../lib/types';

export function LightboxModal({
  media,
  onClose,
}: {
  media: MediaAssetRecord | null;
  onClose: () => void;
}) {
  if (!media) return null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = media.dataUrl;
    a.download = media.fileName || 'photo.jpg';
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4 no-print"
      onClick={onClose}
    >
      <div
        className="max-w-4xl w-full bg-slate-900 rounded-xl overflow-hidden border border-slate-700 shadow-2xl flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 text-white">
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">
              {media.kind === 'ra_bill' ? 'Running Account Bill' : `${media.kind.toUpperCase()} Progress Photo`}
            </div>
            <div className="text-xs text-slate-400 truncate font-mono">{media.fileName}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto flex items-center justify-center p-3 bg-slate-950">
          <img
            src={media.dataUrl}
            alt={media.fileName}
            referrerPolicy="no-referrer"
            className="max-h-[70vh] w-auto object-contain rounded"
          />
        </div>

        <div className="px-4 py-2.5 border-t border-slate-800 text-xs text-slate-300 flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-400" /> {media.uploadedBy}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <Calendar className="w-3.5 h-3.5 text-slate-400" /> {media.displayTime}
          </span>
          {media.geoLabel && (
            <span className="inline-flex items-center gap-1.5 font-mono text-amber-300">
              <MapPin className="w-3.5 h-3.5" /> {media.geoLabel}
            </span>
          )}
          {media.compSizeKB > 0 && (
            <span className="font-mono text-slate-400 ml-auto tabular-nums">
              {media.origSizeKB} KB → {media.compSizeKB} KB
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
