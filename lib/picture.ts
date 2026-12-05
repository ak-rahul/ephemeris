import { grabGlobe, pictureName } from './capture';
import { formatLongDay, formatLocalTime, formatUtc } from './format';

/** What became of a picture: downloaded, handed to the system's share sheet, the sheet closed, or none taken. */
export type PictureResult = 'saved' | 'shared' | 'cancelled' | 'failed';

/**
 * Save the globe as a picture, captioned as a plate is: the title, the
 * satellite shown if any, and the moment, in local time and UTC. The
 * observer's location is left off: a picture travels further than a link.
 * On a touch screen it goes to the share sheet where the browser has one
 * (to Photos, a message, ...), since a downloaded file is hard to find
 * there; otherwise, or if sharing is refused, it is downloaded.
 */
export async function savePicture(moment: number, satellite: string | null): Promise<PictureResult> {
  const globe = await grabGlobe();
  if (!globe) return 'failed';
  const band = Math.round(globe.height * 0.11);
  const out = document.createElement('canvas');
  out.width = globe.width;
  out.height = globe.height + band;
  const ctx = out.getContext('2d');
  if (!ctx) return 'failed';

  const css = getComputedStyle(document.documentElement);
  const color = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const serif = getComputedStyle(document.querySelector('h1') ?? document.body).fontFamily;
  const sans = getComputedStyle(document.body).fontFamily;

  ctx.fillStyle = color('--color-space', '#0b1220');
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(globe, 0, 0);
  ctx.strokeStyle = color('--color-rule-2', '#445');
  ctx.lineWidth = Math.max(1, out.width / 1600);
  ctx.beginPath();
  ctx.moveTo(0, globe.height + 0.5);
  ctx.lineTo(out.width, globe.height + 0.5);
  ctx.stroke();

  const pad = Math.round(band * 0.3);
  const mid = globe.height + band / 2;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color('--color-ink', '#eee');
  ctx.font = `italic ${Math.round(band * 0.42)}px ${serif}`;
  ctx.fillText(satellite ?? 'Ephemeris', pad, mid);
  ctx.textAlign = 'right';
  ctx.fillStyle = color('--color-ink-2', '#bbb');
  ctx.font = `${Math.round(band * 0.2)}px ${sans}`;
  ctx.fillText(`${formatLongDay(moment)}, ${formatLocalTime(moment)}`, out.width - pad, mid - band * 0.14);
  ctx.fillStyle = color('--color-ink-3', '#889');
  ctx.fillText(`${formatUtc(moment)}${satellite ? ' · Ephemeris' : ''}`, out.width - pad, mid + band * 0.16);

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) return 'failed';
  const name = pictureName(moment);

  const file = new File([blob], name, { type: 'image/png' });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: satellite ? `${satellite} · Ephemeris` : 'Ephemeris' });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Refused (the tap's permission ran out while the picture was made, say): download it instead.
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return 'saved';
}
