// A tolerant GPX reader.
//
// Instead of a strict XML parser, this scans the text for the few tags we
// need. That way files with small XML mistakes still import. Example: OutRun
// writes the run's name without escaping it, so a name like "Run & coffee"
// makes the whole file invalid XML, and strict apps reject it.
//
// What it accepts:
// - <trk>/<trkseg>/<trkpt> (recorded tracks) and <rte>/<rtept> (routes)
// - GPX 1.0 and 1.1, any or no namespace, any tag prefix (gpx:trkpt, ...)
// - times with or without timezone and with fractional seconds
// - heart rate in extensions (<gpxtpx:hr>, <hr>, <heartrate>)
// Invalid points are skipped instead of rejecting the whole file.

import type { ParsedTrack, TrackPoint } from '../model/run';

export class GpxError extends Error {}

/**
 * Matches one tag: <name attrs>, </name> or <name attrs/>.
 * Attribute text may not contain "<", so a stray "<" in a run's name
 * (like "<3") is treated as text instead of swallowing the next tags.
 */
const TAG = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^<>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;

/** Tags whose text we read. */
const TEXT_TAGS = new Set(['ele', 'time', 'hr', 'heartrate', 'name', 'type']);

interface RawPoint {
  lat: string | undefined;
  lon: string | undefined;
  ele?: string;
  time?: string;
  hr?: string;
}

export function parseGpx(text: string): ParsedTrack {
  const xml = cleanUp(text);
  if (!/<([\w.-]+:)?gpx[\s>/]/i.test(xml)) {
    throw new GpxError('This does not look like a GPX or FIT file.');
  }

  const warnings: string[] = [];
  const segments: RawPoint[][] = [];
  let current: RawPoint[] | null = null; // the segment being filled
  let point: RawPoint | null = null; // the point being read
  let trackName: string | undefined;
  let fallbackName: string | undefined; // from <metadata> or <rte>
  let trackType: string | undefined;

  const stack: string[] = []; // open tags, innermost last
  let textStart = 0; // where the text of the innermost open tag starts

  for (const m of xml.matchAll(TAG)) {
    const [whole, slash, rawName, attrs, selfClosing] = m;
    const name = localName(rawName);
    const index = m.index ?? 0;

    if (slash) {
      // Closing tag: read the text if it is one we care about.
      if (TEXT_TAGS.has(name) && stack[stack.length - 1] === name) {
        const value = decodeText(xml.slice(textStart, index));
        const parent = stack[stack.length - 2];
        if (point) {
          if (name === 'ele') point.ele = value;
          else if (name === 'time') point.time = value;
          else if (name === 'hr' || name === 'heartrate') point.hr = value;
        } else if (name === 'name' && parent === 'trk' && !trackName) {
          trackName = value;
        } else if (name === 'name' && (parent === 'metadata' || parent === 'rte') && !fallbackName) {
          fallbackName = value;
        } else if (name === 'type' && parent === 'trk' && !trackType) {
          trackType = value;
        }
      }
      // A point ends at its own closing tag, or (if it was never closed)
      // when its segment, route or track closes.
      if (point && ['trkpt', 'rtept', 'trkseg', 'rte', 'trk', 'gpx'].includes(name)) {
        addPoint(point);
        point = null;
      }
      // Pop up to the matching open tag; ignore stray closing tags.
      const at = stack.lastIndexOf(name);
      if (at !== -1) stack.length = at;
      continue;
    }

    // Opening (or self-closing) tag.
    if (name === 'trkseg' || name === 'rte') {
      current = [];
      segments.push(current);
    } else if (name === 'trk') {
      current = null; // a new track starts a new segment
    }

    if (name === 'trkpt' || name === 'rtept') {
      if (point) addPoint(point); // previous point was never closed
      point = { lat: attr(attrs, 'lat'), lon: attr(attrs, 'lon') };
      if (selfClosing) {
        addPoint(point);
        point = null;
        continue;
      }
    }

    if (!selfClosing) {
      stack.push(name);
      textStart = index + whole.length;
    }
  }
  if (point) addPoint(point); // file ended inside a point

  function addPoint(p: RawPoint) {
    if (!current) {
      current = [];
      segments.push(current);
    }
    current.push(p);
  }

  const result = cleanPoints(segments, warnings);
  return {
    name: trackName ?? fallbackName,
    type: trackType,
    ...result,
    warnings,
  };
}

/** Turns raw text values into numbers, drops bad points and sorts out times. */
function cleanPoints(raw: RawPoint[][], warnings: string[]) {
  let invalid = 0;
  let segments: TrackPoint[][] = raw.map((seg) => {
    const out: TrackPoint[] = [];
    for (const r of seg) {
      const lat = toNumber(r.lat);
      const lon = toNumber(r.lon);
      const valid =
        lat !== undefined && lon !== undefined &&
        Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
        !(lat === 0 && lon === 0); // 0,0 is a common "no fix" value
      if (!valid) {
        invalid++;
        continue;
      }
      const p: TrackPoint = { lat, lon };
      const ele = toNumber(r.ele);
      if (ele !== undefined && ele > -500 && ele < 9000) p.ele = ele;
      const t = r.time !== undefined ? parseTime(r.time) : undefined;
      if (t !== undefined) p.t = t;
      const hr = toNumber(r.hr);
      if (hr !== undefined && hr >= 20 && hr <= 250) p.hr = Math.round(hr);
      // Skip exact repeats of the previous point.
      const prev = out[out.length - 1];
      if (prev && prev.lat === p.lat && prev.lon === p.lon && prev.t === p.t) continue;
      out.push(p);
    }
    return out;
  });
  if (invalid > 0) warnings.push(`Skipped ${invalid} invalid point${invalid === 1 ? '' : 's'}.`);

  segments = segments.filter((s) => s.length > 0);
  const all = segments.flat();
  if (all.length === 0) throw new GpxError('No valid points found in this file.');

  // Times: either (almost) every point has one, or we ignore them all.
  const timed = all.filter((p) => p.t !== undefined).length;
  let hasTime = timed > 0;
  if (timed > 0 && timed < all.length) {
    if (timed / all.length >= 0.9) {
      segments = segments.map((s) => s.filter((p) => p.t !== undefined)).filter((s) => s.length > 0);
      warnings.push(`Skipped ${all.length - timed} point(s) without a time.`);
    } else {
      segments.forEach((s) => s.forEach((p) => delete p.t));
      hasTime = false;
      warnings.push('Too many points have no time, so pace and splits are not available.');
    }
  }

  // Drop points whose time goes backwards (a GPS glitch).
  if (hasTime) {
    let lastT = -Infinity;
    let backwards = 0;
    segments = segments
      .map((s) =>
        s.filter((p) => {
          if (p.t! < lastT) {
            backwards++;
            return false;
          }
          lastT = p.t!;
          return true;
        }),
      )
      .filter((s) => s.length > 0);
    if (backwards > 0) warnings.push(`Skipped ${backwards} point(s) with a time earlier than the point before.`);
  }

  return { segments, hasTime, startTime: hasTime ? segments[0][0].t : undefined };
}

/**
 * Reads a GPX time like "2026-11-20T08:15:00Z", "2026-11-20T09:15:00.250+01:00"
 * or "2026-11-20 08:15:00". Returns milliseconds since 1970 (UTC), or
 * undefined if it can't be read. A time without a timezone is taken as UTC,
 * which is what the GPX standard prescribes.
 */
export function parseTime(raw: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(
    raw.trim(),
  );
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s = '0', frac = '', tz] = m;
  if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31 || +h > 23 || +mi > 59 || +s > 60) return undefined;
  const ms = frac ? Math.round(Number('0.' + frac) * 1000) : 0;
  let t = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s, ms);
  if (tz && tz.toUpperCase() !== 'Z') {
    const sign = tz[0] === '-' ? -1 : 1;
    const digits = tz.slice(1).replace(':', '');
    const offsetMinutes = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4) || '0');
    t -= sign * offsetMinutes * 60_000;
  }
  return t;
}

// ---- small helpers ----

/** Removes things that only get in the way: byte-order mark, comments, <?xml?>, DOCTYPE; unwraps CDATA. */
function cleanUp(text: string): string {
  return text
    .replace(/^﻿/, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner: string) =>
      inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
    )
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '');
}

/** "gpxtpx:hr" → "hr", lowercased. */
function localName(name: string): string {
  const i = name.lastIndexOf(':');
  return (i === -1 ? name : name.slice(i + 1)).toLowerCase();
}

/** Reads an attribute value, with single, double or no quotes. */
function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>/]+))`, 'i').exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
}

/** "52,358" or " 52.358 " → 52.358; anything else → undefined. */
function toNumber(s: string | undefined): number | undefined {
  if (s === undefined) return undefined;
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) ? n : undefined;
}

/** Trims text and turns entities like &amp; back into characters. */
function decodeText(s: string): string {
  return s
    .trim()
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, e: string) => {
      const k = e.toLowerCase();
      if (k === 'amp') return '&';
      if (k === 'lt') return '<';
      if (k === 'gt') return '>';
      if (k === 'quot') return '"';
      if (k === 'apos') return "'";
      const code = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    });
}
