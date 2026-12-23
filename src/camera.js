/**
 * Camera orbiting around the point (x, y, z) at distance "dist". (ox, oy) is the spot of the
 * screen where that point falls: the centre of the area not covered by the panels.
 */
const PITCH_MAX = 1.45;
/** Whatever is closer to the camera than this is not drawn. */
export const NEAR = 20;
const KEYS = ['yaw', 'pitch', 'dist', 'x', 'y', 'z', 'ox', 'oy'];

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export class Camera {
  constructor() {
    Object.assign(this, { yaw: 0.5, pitch: 0.28, dist: 1500, x: 0, y: 0, z: 0, ox: 0, oy: 0 });
    this.focal = 600;
    this.radius = 500; // of the cloud of visible nodes
    this.move = null; // animated move in progress
    this.update();
  }

  /** Focal length for a map of this size. */
  resize(width, height) {
    this.focal = Math.max(Math.min(width, height) * 1.1, 320);
  }

  get minDist() {
    return NEAR * 3;
  }

  get maxDist() {
    return Math.max(this.radius * 9, 600);
  }

  /** Call it before projecting: sines and cosines are the same for a whole frame. */
  update() {
    this.cy = Math.cos(this.yaw);
    this.sy = Math.sin(this.yaw);
    this.cp = Math.cos(this.pitch);
    this.sp = Math.sin(this.pitch);
  }

  /** Writes in "out" the screen position (sx, sy), the depth and the scale of the point p. */
  project(p, out) {
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const dz = p.z - this.z;
    const x = this.cy * dx + this.sy * dz;
    const z = this.cy * dz - this.sy * dx;
    out.depth = this.dist + this.sp * dy + this.cp * z;
    out.scale = out.depth > NEAR ? this.focal / out.depth : 0;
    out.sx = this.ox + x * out.scale;
    out.sy = this.oy + (this.cp * dy - this.sp * z) * out.scale;
  }

  /** The move in space that shifts by (dx, dy) pixels what is at this depth. */
  planeDelta(dx, dy, depth) {
    const a = (dx * depth) / this.focal;
    const b = (dy * depth) / this.focal;
    const z = -Math.sin(this.pitch) * b;
    return {
      x: Math.cos(this.yaw) * a - Math.sin(this.yaw) * z,
      y: Math.cos(this.pitch) * b,
      z: Math.sin(this.yaw) * a + Math.cos(this.yaw) * z,
    };
  }

  pan(dx, dy) {
    const d = this.planeDelta(dx, dy, this.dist);
    this.move = null;
    this.x -= d.x;
    this.y -= d.y;
    this.z -= d.z;
  }

  rotate(dx, dy) {
    this.move = null;
    this.yaw += dx * 0.006;
    this.pitch = clamp(this.pitch + dy * 0.006, -PITCH_MAX, PITCH_MAX);
  }

  /** Zoom that keeps still the point under the pointer. */
  zoomAt(px, py, factor) {
    const dist = clamp(this.dist / factor, this.minDist, this.maxDist);
    const d = this.planeDelta(px - this.ox, py - this.oy, this.dist - dist);
    this.move = null;
    this.x += d.x;
    this.y += d.y;
    this.z += d.z;
    this.dist = dist;
  }

  /** The view that frames the nodes inside the free rectangle {left, top, right, bottom}. */
  framing(nodes, free) {
    const centre = { x: 0, y: 0, z: 0 };
    nodes.forEach((n) => {
      centre.x += n.x / nodes.length;
      centre.y += n.y / nodes.length;
      centre.z += n.z / nodes.length;
    });
    // Radius that holds almost every node: a single one far away does not shrink the map
    const far = nodes
      .map((n) => Math.hypot(n.x - centre.x, n.y - centre.y, n.z - centre.z) + n.r)
      .sort((a, b) => a - b);
    this.radius = Math.max(far[Math.floor((far.length - 1) * 0.97)], 40);
    const half = Math.max(Math.min(free.right - free.left, free.bottom - free.top) / 2 - 12, 60);
    return {
      ...centre,
      // Outline of a sphere in perspective: half = focal * radius / sqrt(dist² - radius²)
      dist: this.radius * Math.sqrt(1 + (this.focal / half) ** 2),
      ox: (free.left + free.right) / 2,
      oy: (free.top + free.bottom) / 2,
    };
  }

  /** Goes part of the way towards a view: used at every frame while the nodes settle. */
  approach(target, share) {
    Object.keys(target).forEach((key) => {
      this[key] += (target[key] - this[key]) * share;
    });
  }

  /** Changes view, at once or (duration > 0) with a move that step() carries out. */
  go(changes, now = 0, duration = 0) {
    const from = Object.fromEntries(KEYS.map((key) => [key, this[key]]));
    const to = { ...from, ...changes };
    to.dist = clamp(to.dist, this.minDist, this.maxDist);
    if (duration > 0) {
      this.move = { from, to, start: now, duration };
    } else {
      this.move = null;
      Object.assign(this, to);
    }
  }

  step(now) {
    if (!this.move) {
      return;
    }
    const { from, to, start, duration } = this.move;
    const p = clamp((now - start) / duration, 0, 1);
    const e = 1 - (1 - p) ** 3;
    KEYS.forEach((key) => {
      this[key] = from[key] + (to[key] - from[key]) * e;
    });
    if (p >= 1) {
      this.move = null;
    }
  }
}
