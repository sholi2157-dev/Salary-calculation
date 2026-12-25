// Springs for anything a finger can move. Interruptible, and they take over the finger's speed.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function spring(value, draw, { response = .34, ratio = .82, rest = .1 } = {}) {
  const k = (2 * Math.PI / response) ** 2;
  let c = 4 * Math.PI * ratio / response, v = 0, target = value, frame = 0, last = 0;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  function step(now) {
    let left = Math.min(.064, Math.max(.001, (now - last) / 1000)); last = now;
    for (; left > 1e-6; left -= 1 / 240) {
      const dt = Math.min(left, 1 / 240);
      v += (k * (target - value) - c * v) * dt; value += v * dt;
    }
    if (Math.abs(target - value) < rest && Math.abs(v) < rest * 20) { value = target; v = 0; frame = 0; draw(value, 0); return; }
    frame = requestAnimationFrame(step);
    draw(value, v);
  }
  const set = (to) => { stop(); value = target = to; v = 0; draw(to, 0); };
  return {
    /** Go to `to`. speed: px per second handed over by the finger. damping: 1 = no overshoot. */
    to(to, speed, damping = ratio) {
      if (still()) return set(to);
      c = 4 * Math.PI * damping / response;
      target = to; if (speed != null) v = speed;
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    },
    set, stop,
    get value() { return value; },
    get target() { return target; },
    get moving() { return !!frame; },
  };
}

/** The finger's speed (px per second) from the last moments of a drag. */
export function speedometer() {
  let pts = [];
  return {
    add(p, t = performance.now()) { pts.push([p, t]); pts = pts.filter((x) => t - x[1] < 90); },
    read(t = performance.now()) {
      const a = pts[0], b = pts.at(-1);
      return !a || b[1] - a[1] < 8 || t - b[1] > 70 ? 0 : (b[0] - a[0]) / (b[1] - a[1]) * 1000;
    },
  };
}
/** Where a flick would have come to rest. */
export const coast = (p, speed, slide = .99) => p + speed / 1000 * slide / (1 - slide);
/** Past the edge the thing still follows the finger, less and less. */
export const rubber = (over, size) => over * size * .55 / (size + .55 * Math.abs(over));
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
