/**
 * Repulsion between the nodes, plus a push when two spheres overlap. Two ways to compute it:
 * every pair of nodes, or the tree of Barnes and Hut, which treats a distant group of nodes as a
 * single one placed in its centre of mass.
 */
const THETA = 0.9; // a group is far when its side is less than THETA times its distance
const MIN_SQUARED = 25; // closer than this the repulsion stops growing
const GAP = 6; // free space between two spheres
const MAX_DEPTH = 32; // nodes still together after so many halvings share a leaf

// Fields of a cell: middle of the cube, half of its side, then what #summarize() finds inside
const [X, Y, Z, HALF, COUNT, MEAN_X, MEAN_Y, MEAN_Z, RADIUS] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const FIELDS = 9;

/** What multiplies the vector between two nodes, given its squared length. */
function pairWeight(squared, reach, charge) {
  let w = charge / Math.max(squared, MIN_SQUARED);
  if (squared < reach * reach) {
    const length = Math.sqrt(squared);
    w += ((reach - length) / length) * 0.35;
  }
  return w;
}

/** Compares all the pairs: exact, and the fastest way with few nodes. */
export function repelPairs(nodes, charge) {
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const A = nodes[i];
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let j = i + 1; j < n; j++) {
      const B = nodes[j];
      let dx = B.x - A.x;
      let dy = B.y - A.y;
      let dz = B.z - A.z;
      let l = dx * dx + dy * dy + dz * dz;
      if (l === 0) {
        // Same spot: any direction will do, as long as it is always the same
        dx = 1e-3 * ((i % 3) + 1);
        dy = 1e-3 * ((j % 5) + 1);
        l = dx * dx + dy * dy;
      }
      const w = pairWeight(l, A.r + B.r + GAP, charge);
      dx *= w;
      dy *= w;
      dz *= w;
      ax += dx;
      ay += dy;
      az += dz;
      B.vx += dx;
      B.vy += dy;
      B.vz += dz;
    }
    A.vx -= ax;
    A.vy -= ay;
    A.vz -= az;
  }
}

/**
 * Octree in flat arrays, used again at every step so that the simulation allocates nothing.
 * Cell c has eight slots, from slots[8 * c]: 0 is an empty octant, a positive number another
 * cell, a negative one the node ~slot. Nodes in the same spot form a chain through "next".
 */
export class Octree {
  #slots = new Int32Array(0);
  #cells = new Float64Array(0); // FIELDS numbers for each cell
  #size = 0;
  #x = new Float64Array(0);
  #y = this.#x;
  #z = this.#x;
  #next = new Int32Array(0);
  #stack = new Int32Array(8 * MAX_DEPTH);

  repel(nodes, charge) {
    if (nodes.length > 1) {
      this.#build(nodes);
      this.#summarize(nodes);
      for (let i = 0; i < nodes.length; i++) {
        this.#push(nodes, i, charge);
      }
    }
  }

  #build(nodes) {
    const n = nodes.length;
    if (this.#next.length < n) {
      this.#x = new Float64Array(n);
      this.#y = new Float64Array(n);
      this.#z = new Float64Array(n);
      this.#next = new Int32Array(n);
    }
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < n; i++) {
      const { x, y, z } = nodes[i];
      this.#x[i] = x;
      this.#y[i] = y;
      this.#z[i] = z;
      low = Math.min(low, x, y, z);
      high = Math.max(high, x, y, z);
    }
    this.#size = 0;
    const middle = (low + high) / 2;
    this.#addCell(middle, middle, middle, (high - low) / 2);
    for (let i = 0; i < n; i++) {
      this.#insert(i);
    }
  }

  #addCell(x, y, z, half) {
    const c = this.#size++;
    if (this.#slots.length < 8 * this.#size) {
      const slots = new Int32Array(Math.max(1024, 2 * this.#slots.length));
      slots.set(this.#slots);
      this.#slots = slots;
      const cells = new Float64Array(slots.length / 8 * FIELDS);
      cells.set(this.#cells);
      this.#cells = cells;
    }
    this.#slots.fill(0, 8 * c, 8 * c + 8);
    const at = c * FIELDS;
    this.#cells[at + X] = x;
    this.#cells[at + Y] = y;
    this.#cells[at + Z] = z;
    this.#cells[at + HALF] = half;
    return c;
  }

  /** The slot of cell c for the octant of node i. */
  #slot(c, i) {
    const at = c * FIELDS;
    return 8 * c
      + (this.#x[i] >= this.#cells[at + X] ? 1 : 0)
      + (this.#y[i] >= this.#cells[at + Y] ? 2 : 0)
      + (this.#z[i] >= this.#cells[at + Z] ? 4 : 0);
  }

  #insert(i) {
    this.#next[i] = -1;
    let c = 0;
    for (let depth = 0; ; depth++) {
      const slot = this.#slot(c, i);
      const found = this.#slots[slot];
      if (found > 0) {
        c = found;
        continue;
      }
      if (found === 0 || depth >= MAX_DEPTH || this.#together(i, ~found)) {
        if (found < 0) {
          this.#next[i] = ~found;
        }
        this.#slots[slot] = ~i;
        return;
      }
      // The octant is taken: it becomes a cell, and its node goes one level down
      const at = c * FIELDS;
      const q = this.#cells[at + HALF] / 2;
      const octant = slot & 7;
      const cell = this.#addCell(
        this.#cells[at + X] + (octant & 1 ? q : -q),
        this.#cells[at + Y] + (octant & 2 ? q : -q),
        this.#cells[at + Z] + (octant & 4 ? q : -q),
        q,
      );
      this.#slots[slot] = cell;
      this.#slots[this.#slot(cell, ~found)] = found;
      c = cell;
    }
  }

  #together(i, j) {
    return this.#x[i] === this.#x[j] && this.#y[i] === this.#y[j] && this.#z[i] === this.#z[j];
  }

  /** Number of nodes, centre of mass and largest radius of every cell. */
  #summarize(nodes) {
    const cells = this.#cells;
    // A cell always comes after the one that contains it: backwards, the children are ready
    for (let c = this.#size - 1; c >= 0; c--) {
      let count = 0;
      let x = 0;
      let y = 0;
      let z = 0;
      let radius = 0;
      for (let slot = 8 * c; slot < 8 * c + 8; slot++) {
        const found = this.#slots[slot];
        if (found > 0) {
          const at = found * FIELDS;
          const m = cells[at + COUNT];
          count += m;
          x += m * cells[at + MEAN_X];
          y += m * cells[at + MEAN_Y];
          z += m * cells[at + MEAN_Z];
          radius = Math.max(radius, cells[at + RADIUS]);
        } else if (found < 0) {
          for (let j = ~found; j >= 0; j = this.#next[j]) {
            count++;
            x += this.#x[j];
            y += this.#y[j];
            z += this.#z[j];
            radius = Math.max(radius, nodes[j].r);
          }
        }
      }
      const at = c * FIELDS;
      cells[at + COUNT] = count;
      cells[at + MEAN_X] = x / count;
      cells[at + MEAN_Y] = y / count;
      cells[at + MEAN_Z] = z / count;
      cells[at + RADIUS] = radius;
    }
  }

  /** Moves the speed of node i away from all the others. */
  #push(nodes, i, charge) {
    const cells = this.#cells;
    const slots = this.#slots;
    const stack = this.#stack;
    const node = nodes[i];
    const x = this.#x[i];
    const y = this.#y[i];
    const z = this.#z[i];
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const c = stack[--top];
      const at = c * FIELDS;
      const half = cells[at + HALF];
      const dx = cells[at + MEAN_X] - x;
      const dy = cells[at + MEAN_Y] - y;
      const dz = cells[at + MEAN_Z] - z;
      const l = dx * dx + dy * dy + dz * dz;
      if (4 * half * half < THETA * THETA * l) {
        // Far enough, unless one of its spheres could touch this one: overlaps need the real pair
        const ox = Math.max(Math.abs(cells[at + X] - x) - half, 0);
        const oy = Math.max(Math.abs(cells[at + Y] - y) - half, 0);
        const oz = Math.max(Math.abs(cells[at + Z] - z) - half, 0);
        const reach = node.r + cells[at + RADIUS] + GAP;
        if (ox * ox + oy * oy + oz * oz >= reach * reach) {
          const w = (charge * cells[at + COUNT]) / Math.max(l, MIN_SQUARED);
          fx += dx * w;
          fy += dy * w;
          fz += dz * w;
          continue;
        }
      }
      for (let slot = 8 * c; slot < 8 * c + 8; slot++) {
        const found = slots[slot];
        if (found > 0) {
          stack[top++] = found;
        } else if (found < 0) {
          for (let j = ~found; j >= 0; j = this.#next[j]) {
            if (j === i) {
              continue;
            }
            let px = this.#x[j] - x;
            let py = this.#y[j] - y;
            const pz = this.#z[j] - z;
            let squared = px * px + py * py + pz * pz;
            if (squared === 0) {
              // Opposite directions for the two nodes, as in repelPairs()
              const sign = i < j ? 1e-3 : -1e-3;
              px = sign * ((Math.min(i, j) % 3) + 1);
              py = sign * ((Math.max(i, j) % 5) + 1);
              squared = px * px + py * py;
            }
            const w = pairWeight(squared, node.r + nodes[j].r + GAP, charge);
            fx += px * w;
            fy += py * w;
            fz += pz * w;
          }
        }
      }
    }
    node.vx -= fx;
    node.vy -= fy;
    node.vz -= fz;
  }
}
