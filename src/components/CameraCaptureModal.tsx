import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  X,
  SwitchCamera,
  Upload,
  MapPin,
  Check,
  RotateCcw,
  Loader2,
} from 'lucide-react';
import { CompressedPhotoResult } from '../lib/types';
import { compressImageToDataUrl, requestCurrentGeoLabel } from '../lib/imageUtils';

interface CameraCaptureModalProps {
  open: boolean;
  title: string;
  slotLabel: string;
  projectLine: string;
  actorName: string;
  onClose: () => void;
  onConfirm: (result: CompressedPhotoResult) => void;
}

export function CameraCaptureModal({
  open,
  title,
  slotLabel,
  projectLine,
  actorName,
  onClose,
  onConfirm,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [streamReady, setStreamReady] = useState(false);
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [enableGps, setEnableGps] = useState(true);
  const [geoLabel, setGeoLabel] = useState('');
  const [geoBusy, setGeoBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [preview, setPreview] = useState<CompressedPhotoResult | null>(null);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setStreamReady(false);
  };

  useEffect(() => {
    if (!open) {
      stopStream();
      setPreview(null);
      setCameraError('');
      return;
    }

    if (enableGps) {
      setGeoBusy(true);
      requestCurrentGeoLabel(4500).then((label) => {
        setGeoLabel(label);
        setGeoBusy(false);
      });
    } else {
      setGeoLabel('');
    }
  }, [open, enableGps]);

  useEffect(() => {
    if (!open || preview) return;
    let cancelled = false;
    setCameraError('');
    setStreamReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is unavailable in this browser. Use Upload Photo below.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setStreamReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera access was blocked or not found. You can still upload a photo from your device.');
        }
      });

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [open, facingMode, preview]);

  if (!open) return null;

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    setProcessing(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to read camera frame.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const rawDataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const origBytes = Math.round(((rawDataUrl.length - 23) * 3) / 4);
      const res = await compressImageToDataUrl(
        rawDataUrl,
        `${slotLabel.replace(/\s+/g, '_')}_${Date.now()}.jpg`,
        origBytes,
        {
          enabled: enableWatermark,
          label: slotLabel,
          projectLine,
          actorName,
          geoLabel: enableGps ? geoLabel : '',
        }
      );
      stopStream();
      setPreview(res);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Failed to capture frame.');
    } finally {
      setProcessing(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    setCameraError('');
    try {
      const activeGeo = enableGps ? geoLabel || (await requestCurrentGeoLabel(3000)) : '';
      if (activeGeo && !geoLabel) setGeoLabel(activeGeo);
      const res = await compressImageToDataUrl(file, file.name, file.size, {
        enabled: enableWatermark,
        label: slotLabel,
        projectLine,
        actorName,
        geoLabel: activeGeo,
      });
      stopStream();
      setPreview(res);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Could not process image file.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white w-full max-w-2xl rounded-xl overflow-hidden border border-slate-200 shadow-2xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 bg-navy-900 text-white">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">{title}</h3>
            <p className="text-xs text-slate-300 truncate">{projectLine}</p>
          </div>
          <button
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close camera modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inspection Stamp Options */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableWatermark}
                onChange={(e) => setEnableWatermark(e.target.checked)}
                className="rounded border-slate-300 text-navy-900 focus:ring-navy-900"
              />
              <span>Stamp date & project info</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enableGps}
                onChange={(e) => setEnableGps(e.target.checked)}
                className="rounded border-slate-300 text-navy-900 focus:ring-navy-900"
              />
              <span>Include GPS location</span>
            </label>
          </div>
          <div className="inline-flex items-center gap-1 text-slate-500 font-mono text-[11px]">
            <MapPin className="w-3.5 h-3.5" />
            {geoBusy ? 'Locating...' : geoLabel || 'GPS optional'}
          </div>
        </div>

        {/* Viewfinder or Preview */}
        <div className="relative bg-slate-950 flex-1 min-h-[280px] flex items-center justify-center overflow-hidden">
          {preview ? (
            <img
              src={preview.dataUrl}
              alt="Captured preview"
              className="w-full h-full max-h-[55vh] object-contain bg-slate-950"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={`w-full h-full max-h-[55vh] object-contain ${streamReady ? 'block' : 'hidden'}`}
              />
              {!streamReady && !cameraError && (
                <div className="flex flex-col items-center gap-2 text-slate-300 text-sm p-6">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span>Starting camera viewfinder...</span>
                </div>
              )}
              {cameraError && (
                <div className="text-center p-6 max-w-sm">
                  <Camera className="w-10 h-10 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm text-slate-200 mb-4">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-saffron-600 text-white rounded-lg hover:bg-amber-700 transition-colors"
                  >
                    <Upload className="w-4 h-4" /> Choose Photo from Device
                  </button>
                </div>
              )}
            </>
          )}

          {processing && (
            <div className="absolute inset-0 bg-slate-950/70 flex flex-col items-center justify-center gap-2 text-white text-sm">
              <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
              <span>Compressing & preparing image...</span>
            </div>
          )}
        </div>

        {/* Bottom Controls */}
        <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFilePick}
          />

          {preview ? (
            <>
              <div className="text-xs text-slate-600 font-mono tabular-nums">
                {preview.origSizeKB} KB → <strong className="text-emerald-700">{preview.compSizeKB} KB</strong>
                {preview.watermarked ? ' · Stamped' : ''}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <RotateCcw className="w-4 h-4" /> Retake
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onConfirm(preview);
                    setPreview(null);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <Check className="w-4 h-4" /> Use This Photo
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={processing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Upload className="w-4 h-4" /> Upload File
                </button>
                {streamReady && (
                  <button
                    type="button"
                    onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                    title="Switch camera"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span className="hidden sm:inline">Flip</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                disabled={!streamReady || processing}
                onClick={handleCaptureFrame}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-navy-900 rounded-lg hover:bg-navy-800 disabled:opacity-50"
              >
                <Camera className="w-4 h-4" /> Capture Photo
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
