// The drawing kit: a little runner (coloured ball head on a stick body), the flag friend and
// confetti. Plain SVG strings, nothing downloaded. Shown only when Settings → "New drawings" is on.
//
// Every figure is drawn in the same 120 × 140 box (feet near the bottom), so CSS can size it
// with just a height. Colours are passed in as CSS colours, e.g. 'var(--easy)' or '#ffffff'.

const INK = '#111111';
const CHEEK = '#ff7f98';
const GOLD = 'var(--event)';

export type Pose = 'run' | 'warm' | 'done' | 'rest' | 'wave';
type Mouth = 'smile' | 'open' | 'closed';

/** A thick ink line with round ends (arms, legs, body). */
const line = (d: string, width = 3.2) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A shoe: a small black oval. */
const shoe = (x: number, y: number, rot = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="3.6" fill="${INK}" transform="rotate(${rot} ${x} ${y})"/>`;

/** A simple face: two dot eyes (or closed, happy eyes), a smile and pink cheeks. */
function face(x: number, y: number, s: number, ink: string, mouth: Mouth): string {
  const e = 7 * s;
  const eyes =
    mouth === 'closed'
      ? [-e, e].map((dx) => `<path d="M${x + dx - 3 * s} ${y + s} Q ${x + dx} ${y - 3 * s} ${x + dx + 3 * s} ${y + s}" fill="none" stroke="${ink}" stroke-width="${2 * s}" stroke-linecap="round"/>`).join('')
      : [-e, e].map((dx) => `<circle cx="${x + dx}" cy="${y}" r="${2.6 * s}" fill="${ink}"/>`).join('');
  const smile =
    mouth === 'open'
      ? `<path d="M${x - 4.5 * s} ${y + 5 * s} Q ${x} ${y + 13 * s} ${x + 4.5 * s} ${y + 5 * s} Z" fill="${ink}"/>`
      : `<path d="M${x - 4 * s} ${y + 6 * s} Q ${x} ${y + 10 * s} ${x + 4 * s} ${y + 6 * s}" fill="none" stroke="${ink}" stroke-width="${2 * s}" stroke-linecap="round"/>`;
  const cheeks = [-e - 5 * s, e + 5 * s].map((dx) => `<ellipse cx="${x + dx}" cy="${y + 6 * s}" rx="${4 * s}" ry="${2.6 * s}" fill="${CHEEK}" opacity=".75"/>`).join('');
  return eyes + smile + cheeks;
}

/** Each pose: where the head sits, the face, and the stick body (drawn behind the head). */
const POSES: Record<Pose, { head: [number, number]; faceDx: number; mouth: Mouth; body: string; extra?: string }> = {
  // running
  run: {
    head: [64, 34], faceDx: 3, mouth: 'smile',
    body: line('M61 50 L54 94') + line('M59 64 Q 72 78 86 66') + line('M59 64 Q 46 74 36 88') +
      line('M54 94 Q 64 110 72 128') + shoe(77, 129, 10) + line('M54 94 Q 46 112 32 118') + shoe(28, 119, -30),
  },
  // a run is planned: warming up with a lunge
  warm: {
    head: [70, 36], faceDx: 2, mouth: 'smile',
    body: line('M68 52 L58 94') + line('M66 64 L80 92') + line('M66 64 L74 90') +
      line('M58 94 L80 108 L82 130') + shoe(88, 131) + line('M58 94 L30 128') + shoe(26, 129, -20),
  },
  // done: arms up
  done: {
    head: [46, 36], faceDx: 0, mouth: 'open',
    body: line('M46 52 L46 94') + line('M46 64 Q 34 52 28 34') + line('M46 64 Q 58 52 64 34') +
      line('M46 94 L36 132') + shoe(32, 133) + line('M46 94 L56 132') + shoe(61, 133),
  },
  // rest day: leaning back on the ground, eyes closed
  rest: {
    head: [40, 72], faceDx: 0, mouth: 'closed',
    body: line('M44 88 L66 118') + line('M48 96 L34 124') + line('M66 118 L82 100 L96 128') + shoe(101, 129) +
      line('M66 118 L104 124') + shoe(109, 124),
    extra: `<text x="66" y="40" font-size="15" font-weight="800" fill="currentColor" opacity=".4">z</text><text x="78" y="26" font-size="12" font-weight="800" fill="currentColor" opacity=".4">z</text>`,
  },
  // skipped: a friendly wave
  wave: {
    head: [56, 36], faceDx: 0, mouth: 'smile',
    body: line('M56 52 L56 94') + line('M56 64 Q 72 56 78 34') + line('M56 64 Q 44 76 44 92') +
      line('M56 94 L46 132') + shoe(42, 133) + line('M56 94 L66 132') + shoe(71, 133),
    extra: line('M86 24 Q 92 30 88 38', 2.2) + line('M92 18 Q 101 28 95 40', 2.2),
  },
};

/**
 * The runner. `head` is the head colour (the run type's colour; white when the runner stands
 * on a card of that same colour). `faceInk` is the colour of the eyes and mouth.
 */
export function runner(pose: Pose, head: string, faceInk = INK, className = 'art'): string {
  const p = POSES[pose];
  const [hx, hy] = p.head;
  return `<svg class="${className}" viewBox="0 0 120 140" aria-hidden="true" focusable="false">${p.body}` +
    `<circle cx="${hx}" cy="${hy}" r="22" style="fill: ${head}; filter: drop-shadow(0 1.5px 0 rgba(17,17,17,.12))"/>` +
    face(hx + p.faceDx, hy - 2, 0.85, faceInk, p.mouth) + (p.extra ?? '') + `</svg>`;
}

/** The flag friend: a marigold flag with a happy face. Stands for "arrived". */
export function flagFriend(className = 'art'): string {
  return `<svg class="${className}" viewBox="0 0 120 140" aria-hidden="true" focusable="false">` +
    line('M40 132 L40 26', 3.4) +
    `<path d="M42 26 Q 66 18 98 28 Q 88 44 98 62 Q 70 54 42 62 Z" style="fill: ${GOLD}; filter: drop-shadow(0 1.5px 0 rgba(17,17,17,.12))"/>` +
    face(68, 40, 0.9, INK, 'open') + `</svg>`;
}

/** Little "+" sparkles spread over a card. `colors` are used in turn. */
/**
 * One "twinkle": a soft four-point star around (x, y), `r` = half its width. The sides bend in
 * only a little and the tips are rounded, so it's softer than a sharp sparkle.
 */
function twinkle(x: number, y: number, r: number, color: string): string {
  const k = r * 0.22; // how far the sides bend in towards the middle (0 = very sharp)
  const d =
    `M${x} ${y - r} Q ${x + k} ${y - k} ${x + r} ${y} Q ${x + k} ${y + k} ${x} ${y + r} ` +
    `Q ${x - k} ${y + k} ${x - r} ${y} Q ${x - k} ${y - k} ${x} ${y - r} Z`;
  return `<path d="${d}" style="fill: ${color}; stroke: ${color}" stroke-width="${(r * 0.18).toFixed(2)}" stroke-linejoin="round"/>`;
}

/** Twinkles in the top-right corner of a card (a 220 × 110 box), away from the text. */
export function confetti(colors: string[], className = 'art-confetti'): string {
  const spots: [number, number, number][] = [
    [34, 24, 6], [96, 14, 4.5], [160, 32, 8], [206, 14, 5], [120, 62, 4], [202, 74, 6], [22, 78, 3.5],
  ];
  const stars = spots.map(([x, y, r], i) => twinkle(x, y, r, colors[i % colors.length])).join('');
  return `<svg class="${className}" viewBox="0 0 220 110" aria-hidden="true" focusable="false">${stars}</svg>`;
}

/** Twinkles spread over the whole "Run added!" sheet (a 390 × 250 box), around the text in the middle. */
export function sheetTwinkles(colors: string[], className = 'art-confetti sheet-confetti'): string {
  const spots: [number, number, number][] = [
    [28, 40, 5], [70, 18, 3.5], [118, 52, 4], [176, 14, 4.5], [236, 22, 3], [290, 46, 7], [352, 20, 4],
    [372, 86, 3.5], [36, 112, 3.5], [60, 168, 6], [22, 222, 4], [332, 150, 5], [364, 214, 3.5], [306, 236, 3],
    [84, 236, 3], [346, 122, 3],
  ];
  const stars = spots.map(([x, y, r], i) => twinkle(x, y, r, colors[i % colors.length])).join('');
  return `<svg class="${className}" viewBox="0 0 390 250" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">${stars}</svg>`;
}

/**
 * A tiny flag (no face; too small for one) standing on point (x, y) of a route drawing in a
 * 40 × 40 box, like the postcards. Returns SVG shapes to put inside that drawing.
 */
export function miniFlag(x: number, y: number): string {
  const top = y - 11;
  return `<g class="art-miniflag">` +
    `<path d="M${x} ${y} L${x} ${top}" style="fill: none; stroke: ${INK}; stroke-width: 1.1; stroke-linecap: round"/>` +
    `<path d="M${x + 0.3} ${top} Q ${x + 3.5} ${top - 1} ${x + 7.5} ${top + 0.4} Q ${x + 6.3} ${top + 2.4} ${x + 7.5} ${top + 4.6} Q ${x + 4} ${top + 3.8} ${x + 0.3} ${top + 4.6} Z" style="fill: ${GOLD}; stroke: none"/>` +
    `</g>`;
}

/** The last point of an SVG path made of "M x y L x y …" (as routeThumb makes them). */
export function pathEnd(d: string): [number, number] | undefined {
  const nums = d.match(/-?\d+(\.\d+)?/g);
  if (!nums || nums.length < 2) return undefined;
  return [Number(nums[nums.length - 2]), Number(nums[nums.length - 1])];
}
