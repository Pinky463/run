// Small line icons as SVG strings (24×24, drawn with the current text colour).

const icon = (d: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

export const icons = {
  runs: icon('M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'),
  today: icon('M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3 4.9 4.9M19.1 19.1l-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'),
  plan: icon('M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'),
  import: icon('M12 4v11M7 10l5 5 5-5M5 20h14', 18),
  left: icon('M15 18l-6-6 6-6', 18),
  right: icon('M9 18l6-6-6-6', 18),
  down: icon('M6 9l6 6 6-6', 16),
  up: icon('M18 15l-6-6-6 6', 16),
  close: icon('M6 6l12 12M18 6 6 18', 18),
  check: icon('M5 12l5 5 9-10', 20),
  gear: icon('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'),
};

/** One icon per run type (leaf, winding road, lightning, bars). */
const TYPE_PATHS = {
  Easy: 'M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10zM2 21c0-3 1.9-5.4 5.2-6',
  Long: 'M3 17c3-6 6 2 9-4s6 2 9-4M3 21h18',
  Tempo: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  Intervals: 'M4 20v-6M9 20V8M14 20v-9M19 20V4',
  none: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
};
export const typeIcon = (type: keyof typeof TYPE_PATHS | undefined, size = 18) => icon(TYPE_PATHS[type ?? 'none'], size);
