// Writes a FIT workout file exactly like Zoned does, to test our importer with realistic bytes.
// Ported from Zoned's src/lib/export/fitEncoder.ts (github.com/alarboulletmarin/zoned),
// MIT License, Copyright (c) the Zoned authors.

export interface FitWorkoutStep {
  name: string;
  durationMs: number;
  zone: number;
  intensity: number; // 0 active, 1 rest, 2 warmup, 3 cooldown
}

function fitCrc(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xa001 : 0);
  }
  return crc;
}

function fitString(value: string, limit: number): Uint8Array {
  const result = new Uint8Array(limit + 1);
  new TextEncoder().encodeInto(value, result.subarray(0, limit));
  return result;
}

type Field = readonly [number, number, number];

export function encodeZonedFit(name: string, steps: FitWorkoutStep[], now = Date.UTC(2026, 11, 11)): Uint8Array {
  const data: number[] = [];
  const uint = (value: number, size: number) => {
    for (let i = 0; i < size; i++) data.push((value >>> (i * 8)) & 0xff);
  };
  const definition = (local: number, global: number, fields: readonly Field[]) => {
    data.push(0x40 | local, 0, 0);
    uint(global, 2);
    data.push(fields.length);
    for (const field of fields) data.push(...field);
  };
  definition(0, 0, [[0, 1, 0], [1, 2, 0x84], [2, 2, 0x84], [3, 4, 0x8c], [4, 4, 0x86]]);
  data.push(0, 5);
  uint(255, 2);
  uint(0, 2);
  uint(now % 0xffffffff || 1, 4);
  uint(Math.floor(now / 1000) - 631065600, 4);
  definition(1, 26, [[4, 1, 0], [6, 2, 0x84], [8, 65, 7]]);
  data.push(1, 1);
  uint(steps.length, 2);
  data.push(...fitString(name, 64));
  definition(2, 27, [[254, 2, 0x84], [0, 33, 7], [1, 1, 0], [2, 4, 0x86], [3, 1, 0], [4, 4, 0x86], [7, 1, 0]]);
  steps.forEach((step, index) => {
    data.push(2);
    uint(index, 2);
    data.push(...fitString(step.name, 32), 0);
    uint(step.durationMs, 4);
    data.push(1);
    uint(step.zone, 4);
    data.push(step.intensity);
  });
  const file = new Uint8Array(14 + data.length + 2);
  const view = new DataView(file.buffer);
  file.set([14, 0x10]);
  view.setUint16(2, 2100, true);
  view.setUint32(4, data.length, true);
  file.set([0x2e, 0x46, 0x49, 0x54], 8);
  view.setUint16(12, fitCrc(file.subarray(0, 12)), true);
  file.set(data, 14);
  view.setUint16(file.length - 2, fitCrc(file.subarray(0, file.length - 2)), true);
  return file;
}

/** Zoned's "Classic 30/30" (VMA-001) as its Garmin export writes it: 2 sets of 12 × 30 s / 30 s, 3 min between sets. */
export function classic3030(): Uint8Array {
  const s = (name: string, sec: number, zone: number, intensity: number): FitWorkoutStep => ({ name, durationMs: sec * 1000, zone, intensity });
  const set: FitWorkoutStep[] = [];
  for (let i = 0; i < 12; i++) {
    set.push(s('30s VO2max', 30, 5, 0));
    if (i < 11) set.push(s('30s jog Z1', 30, 1, 1));
  }
  return encodeZonedFit('Classic 30/30', [
    s('Progressive jog', 900, 2, 2),
    s('Drills and 4x progressive accele', 300, 2, 2), // cut at 32 bytes, as in the real file
    ...set,
    s('3min jog Z1', 180, 1, 1),
    ...set,
    s('Recovery jog', 600, 1, 3),
  ]);
}
