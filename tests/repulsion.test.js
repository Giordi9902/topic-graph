import { describe, expect, it } from 'vitest';
import { Octree, repelPairs } from '../src/repulsion.js';

/** Nodes in random places of a cube; the same seed gives the same nodes. */
function cloud(n, side, seed = 1) {
  let s = seed;
  const random = () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
  return Array.from({ length: n }, () => ({
    x: (random() - 0.5) * side,
    y: (random() - 0.5) * side,
    z: (random() - 0.5) * side,
    r: 6 + random() * 20,
    vx: 0, vy: 0, vz: 0,
  }));
}

function speeds(nodes, repel) {
  const copy = nodes.map((n) => ({ ...n }));
  repel(copy);
  return copy.map(({ vx, vy, vz }) => [vx, vy, vz]);
}

const exact = (nodes, charge = 320) => speeds(nodes, (list) => repelPairs(list, charge));
const tree = (nodes, charge = 320) => speeds(nodes, (list) => new Octree().repel(list, charge));

/** Size of the error, relative to the exact result. */
function error(nodes, charge) {
  const [e, t] = [exact(nodes, charge).flat(), tree(nodes, charge).flat()];
  return Math.hypot(...e.map((v, i) => v - t[i])) / Math.hypot(...e);
}

describe('Barnes–Hut', () => {
  it('stays close to the exact repulsion', () => {
    expect(error(cloud(1000, 1500))).toBeLessThan(0.1);
    expect(error(cloud(1000, 1500, 7))).toBeLessThan(0.1);
  });

  it('finds every overlap', () => {
    // Without repulsion only the overlaps are left, and those are never approximated
    const nodes = cloud(600, 300);
    expect(exact(nodes, 0).flat().some((v) => v !== 0)).toBe(true);
    expect(error(nodes, 0)).toBeLessThan(1e-9);
  });

  it('gives the exact result with two nodes', () => {
    const nodes = cloud(2, 400);
    expect(error(nodes)).toBeLessThan(1e-12);
  });

  it('separates nodes in the same spot', () => {
    const nodes = Array.from({ length: 6 }, () => ({ x: 5, y: 5, z: 5, r: 6, vx: 0, vy: 0, vz: 0 }));
    expect(error(nodes)).toBeLessThan(1e-9);
    expect(new Set(tree(nodes).map(String)).size).toBeGreaterThan(1);
  });

  it('works when many nodes are almost in the same spot, far from another one', () => {
    const nodes = cloud(50, 1e-9);
    nodes.push({ x: 1e6, y: 0, z: 0, r: 6, vx: 0, vy: 0, vz: 0 });
    expect(tree(nodes).flat().every(Number.isFinite)).toBe(true);
    expect(error(nodes)).toBeLessThan(0.1);
  });

  it('can be used again with more or fewer nodes', () => {
    const octree = new Octree();
    const again = (nodes) => speeds(nodes, (list) => octree.repel(list, 320));
    [cloud(300, 800), cloud(20, 200), cloud(900, 1500), []].forEach((nodes) => {
      expect(again(nodes)).toEqual(tree(nodes));
    });
  });
});
