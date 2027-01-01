import { clamp, type Aim } from './view.ts';

/*
 * A straight blend between a deep point on a tall page and a short neighbour crosses sideways below
 * the short page, showing only background. These additions keep something in sight: climb first and
 * cross near the top (the reverse on the way down), and pull back in mid-flight. All of them are
 * zero, with zero speed, at both ends, so the joins with the shots stay as smooth as before.
 */

/** How late the sideways move is held back. Higher crosses later but jerks harder. */
const CROSS_POWER = 3;
/** Extra height in mid-flight, as a share of the climb. */
const LIFT = 0.3 / 16;
/** Extra camera distance in mid-flight, in page widths. */
const PULL_BACK = 2.5;
/** The widest sideways move between neighbours. Longer ones cannot be delayed without a jolt. */
const NEIGHBOUR_X = 1.8;
/** How far below the other page, in page widths, before the detour is at full strength. */
const FULL_DEPTH = 1;

const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * How much each end of a flight hangs below `crossingBottom`, the height under which some page on
 * the way does not exist. From 0, not at all, to 1.
 */
export function depthBelow(aim: Aim, crossingBottom: number): number {
  return clamp((crossingBottom - aim.y) / FULL_DEPTH, 0, 1);
}

/** What to add to the straight blend of `key` at `t`, from 0 to 1, between `from` and `to`. */
export function detourAt(key: keyof Aim, t: number, from: Aim, to: Aim, depths: [number, number]) {
  const [leaving, arriving] = depths;
  const middle = 4 * t * (1 - t);
  if (key === 'x') {
    const across = to.x - from.x;
    const strength = Math.min(1, (NEIGHBOUR_X / Math.abs(across)) ** 2);
    const late = smooth(t ** CROSS_POWER) - smooth(t);
    const early = smooth(1 - (1 - t) ** CROSS_POWER) - smooth(t);
    const shift = Math.max(0, leaving - arriving) * late + Math.max(0, arriving - leaving) * early;
    return shift === 0 ? 0 : across * strength * shift;
  }
  if (key === 'y') {
    return Math.abs(leaving - arriving) * LIFT * Math.abs(to.y - from.y) * middle ** 2;
  }
  // The third power also starts and ends without acceleration, where the climb already uses it all.
  if (key === 'distance') return Math.max(leaving, arriving) * PULL_BACK * middle ** 3;
  return 0;
}
