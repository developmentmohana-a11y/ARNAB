import { CompressedPhotoResult, CompressionPreset } from './types';
import { formatDisplayDate } from './validation';

const PRESET_CONFIG: Record<
  CompressionPreset,
  { maxDim: number; maxLength: number; startQuality: number }
> = {
  // Fast Mobile: ~120-260 KB sharp JPEG -> uploads 5x-10x faster on 4G/field networks
  fast: { maxDim: 1120, maxLength: 340000, startQuality: 0.72 },
  // High Detail: ~350-600 KB crisp JPEG (still safely under Firestore 1 MiB doc cap)
  high: { maxDim: 1440, maxLength: 780000, startQuality: 0.8 },
};

const COMPRESSION_PREF_KEY = 'ARNAB_COMPRESSION_PRESET';

export function getSavedCompressionPreset(): CompressionPreset {
  try {
    const val = localStorage.getItem(COMPRESSION_PREF_KEY);
    return val === 'high' ? 'high' : 'fast';
  } catch {
    return 'fast';
  }
}

export function setSavedCompressionPreset(preset: CompressionPreset): void {
  try {
    localStorage.setItem(COMPRESSION_PREF_KEY, preset);
  } catch {
    // ignore storage errors
  }
}

export interface WatermarkMeta {
  enabled: boolean;
  label: string;
  projectLine: string;
  actorName: string;
  geoLabel: string;
}

export function requestCurrentGeoLabel(timeoutMs = 4000): Promise<string> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve('');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        const acc = Math.round(pos.coords.accuracy);
        resolve(`${lat}, ${lng} (±${acc}m)`);
      },
      () => resolve(''),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}

function drawWatermarkStrip(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  meta: WatermarkMeta
) {
  const barHeight = Math.max(54, Math.round(height * 0.11));
  const yStart = height - barHeight;

  ctx.fillStyle = 'rgba(11, 37, 69, 0.86)';
  ctx.fillRect(0, yStart, width, barHeight);

  ctx.fillStyle = '#D97706';
  ctx.fillRect(0, yStart, width, Math.max(2, Math.round(barHeight * 0.05)));

  const padX = Math.max(12, Math.round(width * 0.022));
  const titleSize = Math.max(11, Math.min(18, Math.round(barHeight * 0.27)));
  const subSize = Math.max(10, Math.min(14, Math.round(barHeight * 0.21)));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${titleSize}px "Public Sans", sans-serif`;
  const line1 = `${meta.label}  |  ${meta.projectLine}`;
  ctx.fillText(line1.slice(0, 86), padX, yStart + Math.round(barHeight * 0.42));

  ctx.fillStyle = '#FCD34D';
  ctx.font = `500 ${subSize}px "JetBrains Mono", monospace`;
  const stampParts = [formatDisplayDate(new Date(), true), `By: ${meta.actorName}`];
  if (meta.geoLabel) stampParts.push(`GPS: ${meta.geoLabel}`);
  ctx.fillText(stampParts.join('  •  ').slice(0, 108), padX, yStart + Math.round(barHeight * 0.78));
}

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(',');
  const b64Len = idx >= 0 ? dataUrl.length - idx - 1 : dataUrl.length;
  return Math.round((b64Len * 3) / 4);
}

export async function compressImageToDataUrl(
  source: File | Blob | string,
  fileName: string,
  origBytes: number,
  watermark: WatermarkMeta,
  preset?: CompressionPreset
): Promise<CompressedPhotoResult> {
  const activePreset = preset || getSavedCompressionPreset();
  const cfg = PRESET_CONFIG[activePreset];

  const rawDataUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Failed to read selected image file.'));
          reader.readAsDataURL(source);
        });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode image. Please select a valid photo.'));
    el.src = rawDataUrl;
  });

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;

  const scalePass = (maxDim: number, qualityStart: number): string => {
    let w = width;
    let h = height;
    if (w > maxDim || h > maxDim) {
      if (w >= h) {
        h = Math.round((h * maxDim) / w);
        w = maxDim;
      } else {
        w = Math.round((w * maxDim) / h);
        h = maxDim;
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable for image compression.');
    ctx.drawImage(img, 0, 0, w, h);

    if (watermark.enabled) {
      drawWatermarkStrip(ctx, w, h, watermark);
    }

    let q = qualityStart;
    let out = canvas.toDataURL('image/jpeg', q);
    while (out.length > cfg.maxLength && q >= 0.34) {
      q -= 0.08;
      out = canvas.toDataURL('image/jpeg', q);
    }
    return out;
  };

  let dataUrl = scalePass(cfg.maxDim, cfg.startQuality);
  if (dataUrl.length > cfg.maxLength) {
    dataUrl = scalePass(Math.round(cfg.maxDim * 0.8), 0.62);
  }
  if (dataUrl.length > 840000) {
    dataUrl = scalePass(760, 0.54);
  }
  if (dataUrl.length > 840000) {
    throw new Error('Image is still too large after compression. Please try a closer crop.');
  }

  const cleanName =
    (fileName || 'field_photo.jpg')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 120) + '.jpg';

  return {
    dataUrl,
    fileName: cleanName,
    mimeType: 'image/jpeg',
    origSizeKB: Math.max(1, Math.round(origBytes / 1024)),
    compSizeKB: Math.max(1, Math.round(estimateBase64Bytes(dataUrl) / 1024)),
    geoLabel: watermark.geoLabel.slice(0, 120),
    watermarked: watermark.enabled,
  };
}
