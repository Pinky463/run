// Colours per run type. The CSS variables are defined in style.css.

import type { RunType } from '../model/run';

/** Fill colour (dots, labels, chips). Runs without a type get a warm grey. */
export const typeColor = (t?: RunType) => (t ? `var(--${t.toLowerCase()})` : 'var(--untyped)');

/** Darker colour for lines and text on a light background. */
export const typeInk = (t?: RunType) => (t ? `var(--${t.toLowerCase()}-ink)` : 'var(--untyped-ink)');

/** The same "ink" colours as plain hex values, for places that can't use CSS variables (the map). */
const INK_HEX: Record<RunType | 'none', string> = {
  Easy: '#4f6000',
  Long: '#c23a58',
  Tempo: '#4d0f49',
  Intervals: '#a8331f',
  Event: '#8a5600',
  Swim: '#0e6f7c',
  none: '#6f6862',
};
export const typeInkHex = (t?: RunType) => INK_HEX[t ?? 'none'];

/** Text colour that reads well on top of the fill colour. */
export const typeOnColor = (t?: RunType) => (t === 'Tempo' || t === 'Intervals' ? '#ffffff' : '#111111');

/** The run types (for runs). */
export const RUN_TYPES: RunType[] = ['Easy', 'Long', 'Tempo', 'Intervals', 'Event'];

/** What you can plan: the run types plus a swim. */
export const PLAN_TYPES: RunType[] = [...RUN_TYPES, 'Swim'];

/** CSS variables for a ticket; without a type the stub stays white with dark text. */
export const ticketStyle = (t?: RunType) =>
  t ? `--c: ${typeColor(t)}; --on: ${typeOnColor(t)}; --ink: ${typeInk(t)}` : '--c: var(--card); --on: var(--heading); --ink: var(--muted)';

/**
 * Twinkle colours for a card in the run's own colour: "tone on tone", two shades of that colour
 * plus white (chosen on the canvas, 2026-12-09). On the dark cards (Tempo, Intervals) both shades
 * are lighter. Without a type, the mixed run colours, because shades of grey look dull.
 * The order [shade 1, shade 2, white, shade 1] repeats over the twinkles.
 */
const TONES: Record<RunType, [string, string]> = {
  Easy: ['#5c6e00', '#eef6c8'],
  Long: ['#c2475f', '#ffe1e7'],
  Tempo: ['#a46ca0', '#e7cfe5'],
  Intervals: ['#e08a78', '#f6d0c7'],
  Event: ['#b86f00', '#ffe3a3'],
  Swim: ['#0e6f7c', '#cdeff4'],
};
const MIXED = ['#ffffff', 'var(--tempo)', 'var(--intervals)', 'var(--event)', 'var(--long)'];

export function confettiColors(t?: RunType): string[] {
  if (!t) return MIXED;
  const [one, two] = TONES[t];
  return [one, two, '#ffffff', one];
}
