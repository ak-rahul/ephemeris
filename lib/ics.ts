import { compass } from './format';
import type { Pass } from './orbit/passes';
import type { Observer } from './orbit/propagate';

/** A UTC instant as iCalendar writes it: 20261205T183000Z. */
export function icsStamp(ms: number): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace(/[-:]/g, '').replace('.000', '');
}

/** iCalendar text escaping (RFC 5545, 3.3.11). */
function escape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Fold a content line to 75 octets, continuation lines starting with a space (RFC 5545, 3.1). */
export function foldLine(line: string): string {
  const out: string[] = [];
  let current = '';
  let octets = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    const limit = out.length ? 74 : 75; // a continuation line spends one octet on its leading space
    if (octets + size > limit) {
      out.push(current);
      current = '';
      octets = 0;
    }
    current += ch;
    octets += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

const where = (deg: number, azimuthDeg: number) => `${Math.max(0, deg).toFixed(0)}° ${compass(azimuthDeg)}`;

type IcsSatellite = { name: string; noradId: number };

/** The VEVENT lines of one pass (see passToIcs). */
function passEvent(sat: IcsSatellite, pass: Pass, observer: Observer, now: number): string[] {
  const visible = pass.visibility === 'visible' && pass.visibleFrom != null && pass.visibleUntil != null;
  const start = visible ? pass.visibleFrom! : pass.rise.time;
  const end = visible ? pass.visibleUntil! : pass.set.time;
  const summary = `${sat.name} ${visible ? 'visible pass' : 'pass'}, up to ${where(pass.peak.elevationDeg, pass.peak.azimuthDeg)}`;
  const description = [
    `Rises ${where(pass.rise.elevationDeg, pass.rise.azimuthDeg)}`,
    `Highest ${where(pass.peak.elevationDeg, pass.peak.azimuthDeg)}`,
    `Sets ${where(pass.set.elevationDeg, pass.set.azimuthDeg)}`,
    `NORAD ${sat.noradId}. Predicted by Ephemeris from the latest elements; times can drift by a minute or two.`,
  ].join('\n');
  return [
    'BEGIN:VEVENT',
    `UID:${sat.noradId}-${icsStamp(pass.rise.time)}@ephemeris`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${escape(summary)}`,
    `DESCRIPTION:${escape(description)}`,
    `GEO:${observer.latDeg.toFixed(4)};${observer.lonDeg.toFixed(4)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(summary)}`,
    'TRIGGER:-PT10M',
    'END:VALARM',
    'END:VEVENT',
  ];
}

/**
 * Passes as one calendar, an event each. When part of a pass is naked-eye
 * visible its event covers only that part, since that is when to be
 * outside; otherwise rise to set. A reminder fires ten minutes before each.
 */
export function passesToIcs(passes: { sat: IcsSatellite; pass: Pass }[], observer: Observer, now = Date.now()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ephemeris//Pass prediction//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...passes.flatMap(({ sat, pass }) => passEvent(sat, pass, observer, now)),
    'END:VCALENDAR',
  ];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

/** One pass as a calendar event (see passesToIcs). */
export function passToIcs(sat: IcsSatellite, pass: Pass, observer: Observer, now = Date.now()): string {
  return passesToIcs([{ sat, pass }], observer, now);
}

/** Save calendar text as an .ics file, which every calendar app opens. Browser only. */
function downloadIcs(text: string, fileName: string) {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  // Revoke on the next task: some browsers start the download only after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Save a pass as an .ics file. Browser only. */
export function downloadPassIcs(sat: IcsSatellite, pass: Pass, observer: Observer) {
  downloadIcs(passToIcs(sat, pass, observer), passFileName(sat.name, pass));
}

/** Save several passes as one .ics file, named for the day of the first: passes-20261205.ics. Browser only. */
export function downloadPassesIcs(passes: { sat: IcsSatellite; pass: Pass }[], observer: Observer) {
  if (passes.length === 0) return;
  downloadIcs(passesToIcs(passes, observer), `passes-${icsStamp(passes[0].pass.rise.time).slice(0, 8)}.ics`);
}

/** A file name for the event: iss-zarya-pass-20261205-1830.ics */
export function passFileName(name: string, pass: Pass): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'satellite';
  const t = icsStamp(pass.rise.time);
  return `${slug}-pass-${t.slice(0, 8)}-${t.slice(9, 13)}.ics`;
}
