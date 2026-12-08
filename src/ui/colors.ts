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
  none: '#6f6862',
};
export const typeInkHex = (t?: RunType) => INK_HEX[t ?? 'none'];

/** Text colour that reads well on top of the fill colour. */
export const typeOnColor = (t?: RunType) => (t === 'Tempo' || t === 'Intervals' ? '#ffffff' : '#111111');

export const RUN_TYPES: RunType[] = ['Easy', 'Long', 'Tempo', 'Intervals', 'Event'];

/** CSS variables for a ticket; without a type the stub stays white with dark text. */
export const ticketStyle = (t?: RunType) =>
  t ? `--c: ${typeColor(t)}; --on: ${typeOnColor(t)}; --ink: ${typeInk(t)}` : '--c: var(--card); --on: var(--heading); --ink: var(--muted)';
