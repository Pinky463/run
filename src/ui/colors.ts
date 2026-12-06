// Colours per run type. The CSS variables are defined in style.css.

import type { RunType } from '../model/run';

/** Fill colour (dots, labels, chips). Runs without a type get a neutral mauve. */
export const typeColor = (t?: RunType) => (t ? `var(--${t.toLowerCase()})` : 'var(--untyped)');

/** Darker colour for lines and text on a light background. */
export const typeInk = (t?: RunType) => (t ? `var(--${t.toLowerCase()}-ink)` : 'var(--untyped-ink)');

/** The same "ink" colours as plain hex values, for places that can't use CSS variables (the map). */
const INK_HEX: Record<RunType | 'none', string> = {
  Easy: '#5f6d0e',
  Long: '#52154e',
  Tempo: '#983628',
  Intervals: '#b3505b',
  Event: '#8a5c00',
  none: '#7a4d74',
};
export const typeInkHex = (t?: RunType) => INK_HEX[t ?? 'none'];

/** Text colour that reads well on top of the fill colour. */
export const typeOnColor = (t?: RunType) => (t === 'Long' || t === 'Tempo' ? '#ffffff' : '#1f1420');

export const RUN_TYPES: RunType[] = ['Easy', 'Long', 'Tempo', 'Intervals', 'Event'];

/** CSS variables for a ticket; without a type the stub stays white with plum text. */
export const ticketStyle = (t?: RunType) =>
  t ? `--c: ${typeColor(t)}; --on: ${typeOnColor(t)}; --ink: ${typeInk(t)}` : '--c: var(--card); --on: var(--heading); --ink: var(--muted)';
