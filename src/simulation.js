/**
 * Force simulation in three dimensions, on the model of d3-force: alpha cools down, velocities
 * are damped. Nodes repel each other, edges are springs, and every node is pulled towards the
 * centre and towards the middle of its own topic.
 */
import { Octree, repelPairs } from './repulsion.js';

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const ALPHA_MIN = 0.002;
const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / 300);
const VELOCITY_DECAY = 0.4;
const TREE_FROM = 500; // with fewer nodes comparing all the pairs takes less than a millisecond

/** Point i of n spread evenly over a sphere of radius 1 (Fibonacci spiral). */
export function onSphere(i, n) {
  const y = Math.max(-1, Math.min(1, 1 - (2 * (i + 0.5)) / n));
  const r = Math.sqrt(1 - y * y);
  return { x: Math.cos(i * GOLDEN) * r, y, z: Math.sin(i * GOLDEN) * r };
}

export class Simulation {
  #octree = new Octree();

  constructor(model, settings) {
    this.model = model;
    this.settings = settings;
    this.alpha = 1;
    this.alphaTarget = 0;
    this.arrange();
  }

  get running() {
    return this.alpha > ALPHA_MIN || this.alphaTarget > 0;
  }

  reheat(alpha) {
    this.alpha = Math.max(this.alpha, alpha);
  }

  /**
   * Starting positions: topics around a sphere, the nodes of each one in a small cloud. Without
   * a random function the result is always the same, and the simulation starts almost sorted.
   */
  arrange(random = null) {
    const { topics, nodes } = this.model;
    const spread = 26 * Math.cbrt(nodes.length) * 1.4;
    topics.forEach((t, ti) => {
      const c = onSphere(random ? random() * topics.length - 0.5 : ti, topics.length);
      t.nodes.forEach((n, i) => {
        const p = onSphere(i, t.nodes.length);
        const far = 14 * Math.cbrt(i + 1);
        n.x = c.x * spread + p.x * far;
        n.y = c.y * spread + p.y * far;
        n.z = c.z * spread + p.z * far;
        n.vx = n.vy = n.vz = 0;
      });
    });
  }

  /** Puts in every topic the centre of its visible nodes (x, y, z) and their number (n). */
  centroids() {
    const { topics, active } = this.model;
    topics.forEach((t) => { t.x = t.y = t.z = t.n = 0; });
    active.forEach((a) => {
      const t = a.topic;
      t.x += a.x;
      t.y += a.y;
      t.z += a.z;
      t.n++;
    });
    topics.forEach((t) => {
      if (t.n) {
        t.x /= t.n;
        t.y /= t.n;
        t.z /= t.n;
      }
    });
  }

  tick() {
    this.alpha += (this.alphaTarget - this.alpha) * ALPHA_DECAY;
    this.#repel();
    this.#pullEdges();
    this.#move();
  }

  #repel() {
    const { active } = this.model;
    const charge = this.settings.repel * this.alpha;
    if (active.length < TREE_FROM) {
      repelPairs(active, charge);
    } else {
      this.#octree.repel(active, charge);
    }
  }

  /**
   * Springs. Nodes with many links move less (bias, as in d3). Between different topics the
   * spring is longer and weaker, so the groups stay apart.
   */
  #pullEdges() {
    const { linkStrength, linkDistance } = this.settings;
    this.model.activeEdges.forEach(({ s, t, type }) => {
      const link = type === 'link';
      const same = s.topic === t.topic;
      let dx = t.x + t.vx - s.x - s.vx;
      let dy = t.y + t.vy - s.y - s.vy;
      let dz = t.z + t.vz - s.z - s.vz;
      const length = Math.hypot(dx, dy, dz) || 1e-3;
      const strength = (linkStrength / Math.min(s.links, t.links)) * (link ? 1 : 0.35) * (same ? 1 : 0.3);
      const rest = linkDistance * (link ? 1 : 1.5) * (same ? 1 : 3);
      const f = ((length - rest) / length) * this.alpha * strength;
      const bias = s.links / (s.links + t.links);
      dx *= f;
      dy *= f;
      dz *= f;
      t.vx -= dx * bias;
      t.vy -= dy * bias;
      t.vz -= dz * bias;
      s.vx += dx * (1 - bias);
      s.vy += dy * (1 - bias);
      s.vz += dz * (1 - bias);
    });
  }

  #move() {
    this.centroids();
    const g = this.settings.gravity * this.alpha;
    const c = this.settings.cluster * this.alpha;
    this.model.active.forEach((a) => {
      if (a.pinned) {
        a.vx = a.vy = a.vz = 0;
        return;
      }
      const t = a.topic;
      a.vx = (a.vx - a.x * g + (t.x - a.x) * c) * (1 - VELOCITY_DECAY);
      a.vy = (a.vy - a.y * g + (t.y - a.y) * c) * (1 - VELOCITY_DECAY);
      a.vz = (a.vz - a.z * g + (t.z - a.z) * c) * (1 - VELOCITY_DECAY);
      a.x += a.vx;
      a.y += a.vy;
      a.z += a.vz;
    });
  }
}
