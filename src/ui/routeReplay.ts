// "Play" on the route map: draws the run from start to finish in a few seconds,
// with a dot for the runner and a small clock (km and running time).
// With times, the dot moves at your real pace (sped up), so fast stretches go
// faster and stops are skipped; without times it moves at an even speed.
// The privacy zone still applies: the dot is only visible outside it.

import type { TrackPoint } from '../model/run';
import { visibleSlice } from '../analysis/privacy';
import { distanceAtTime, type Profile } from '../analysis/profile';
import { trackDistance } from '../analysis/distance';
import type { RouteMap } from './runMap';
import { duration, km } from './format';
import { icons } from './icons';

export interface Replay {
  /** Stops and puts the map back to normal (e.g. when the interval is dragged). */
  stop(): void;
  /** Stops without touching the map: for when the page (and map) is about to be removed. */
  cancel(): void;
}

export interface ReplayOptions {
  map: RouteMap;
  /** The whole run (not trimmed): the privacy zone is applied here. */
  segments: TrackPoint[][];
  profile?: Profile;
  zone: number;
  button: HTMLButtonElement;
  clock: HTMLElement;
  /** Called when the replay ends or is stopped, to put back what the map showed before. */
  onEnd: () => void;
  /** How long a whole run takes to play. */
  seconds?: number;
}

export function attachReplay(opt: ReplayOptions): Replay {
  const { map, segments, profile, zone, button, clock, onEnd } = opt;
  const playTime = (opt.seconds ?? 8) * 1000;
  const total = trackDistance(segments);
  const runTime = profile ? profile.t[profile.t.length - 1] : 0;

  let progress = 0; // 0–1 of the run
  let playing = false;
  let active = false; // playing or paused partway
  let frame = 0; // animation frame
  let timer = 0; // the pause after the end
  let last = 0;

  /** Shows the run up to `progress`. */
  const draw = () => {
    // The profile skips GPS glitches, so its distances are a little shorter
    // than the raw route: scale them so the end of the replay is the end of the route.
    const d = profile ? (distanceAtTime(profile, progress * runTime) / profile.total) * total : progress * total;
    map.replay(visibleSlice(segments, 0, d, zone));
    clock.textContent = profile ? `${km(d)} km · ${duration(progress * runTime)}` : `${km(d)} km`;
  };

  const setButton = () => {
    button.innerHTML = playing ? icons.pause : icons.play;
    button.setAttribute('aria-label', playing ? 'Pause replay' : 'Play the run');
  };

  const tick = (now: number) => {
    progress = Math.min(1, progress + (now - last) / playTime);
    last = now;
    draw();
    if (progress < 1) frame = requestAnimationFrame(tick);
    else finish();
  };

  /** Back to the normal map, after a short moment on the finished drawing. */
  const finish = () => {
    playing = false;
    setButton();
    timer = window.setTimeout(end, 1200);
  };

  const cancel = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    playing = false;
    active = false;
    progress = 0;
  };

  const end = () => {
    cancel();
    clock.hidden = true;
    map.replay(null);
    setButton();
    onEnd();
  };

  button.addEventListener('click', () => {
    if (playing) {
      // Pause where we are.
      cancelAnimationFrame(frame);
      playing = false;
    } else {
      if (!active || progress >= 1) {
        clearTimeout(timer);
        progress = 0;
      }
      active = true;
      playing = true;
      clock.hidden = false;
      last = performance.now();
      draw();
      frame = requestAnimationFrame(tick);
    }
    setButton();
  });
  setButton();

  return {
    stop: () => {
      if (active) end();
    },
    cancel,
  };
}
