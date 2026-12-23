import { describe, expect, it } from 'vitest';
import { GraphModel } from '../src/model.js';
import { defaultSettings, validSettings } from '../src/settings.js';
import { Simulation, onSphere } from '../src/simulation.js';

function graph(topics, perTopic) {
  const nodes = [];
  const edges = [];
  for (let t = 0; t < topics; t++) {
    for (let i = 0; i < perTopic; i++) {
      nodes.push({ id: `${t}-${i}`, topic: `t${t}` });
      if (i) {
        edges.push({ source: `${t}-0`, target: `${t}-${i}` });
      }
    }
  }
  return new GraphModel({ nodes, edges });
}

function start(model, changes) {
  const settings = { ...defaultSettings(), ...changes };
  model.refresh(settings);
  return new Simulation(model, settings);
}

function settle(sim) {
  let ticks = 0;
  while (sim.running && ticks < 1000) {
    sim.tick();
    ticks++;
  }
  return ticks;
}

const finite = (model) => model.nodes.every((n) => [n.x, n.y, n.z].every(Number.isFinite));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

describe('simulation', () => {
  it('cools down and stops', () => {
    const model = graph(4, 8);
    const ticks = settle(start(model));
    expect(ticks).toBeGreaterThan(200);
    expect(ticks).toBeLessThan(400);
    expect(finite(model)).toBe(true);
  });

  it('gives the same map every time', () => {
    const [a, b] = [graph(3, 6), graph(3, 6)];
    settle(start(a));
    settle(start(b));
    expect(a.nodes.map((n) => n.x)).toEqual(b.nodes.map((n) => n.x));
  });

  it('keeps the nodes of a topic closer than the others', () => {
    const model = graph(4, 8);
    settle(start(model));
    const mean = (pairs) => pairs.reduce((sum, [a, b]) => sum + distance(a, b), 0) / pairs.length;
    const pairs = model.nodes.flatMap((a, i) => model.nodes.slice(i + 1).map((b) => [a, b]));
    const inside = mean(pairs.filter(([a, b]) => a.topic === b.topic));
    const outside = mean(pairs.filter(([a, b]) => a.topic !== b.topic));
    expect(inside).toBeLessThan(outside * 0.7);
  });

  it('settles a big graph too, always in the same way', () => {
    const [a, b] = [graph(12, 60), graph(12, 60)];
    expect(settle(start(a))).toBeLessThan(400);
    settle(start(b));
    expect(finite(a)).toBe(true);
    expect(a.nodes.map((n) => n.x)).toEqual(b.nodes.map((n) => n.x));
  });

  it('separates nodes that start in the same spot', () => {
    const model = graph(1, 5);
    const sim = start(model);
    model.nodes.forEach((n) => { n.x = n.y = n.z = 0; });
    settle(sim);
    expect(finite(model)).toBe(true);
    expect(distance(model.nodes[1], model.nodes[2])).toBeGreaterThan(5);
  });

  it('does not move a pinned node', () => {
    const model = graph(2, 4);
    const sim = start(model);
    const node = model.nodes[0];
    Object.assign(node, { pinned: true, x: 10, y: 20, z: 30 });
    settle(sim);
    expect([node.x, node.y, node.z]).toEqual([10, 20, 30]);
  });

  it('shuffles to valid positions, whatever the random numbers', () => {
    [0, 0.5, 0.999999].forEach((value) => {
      const model = graph(5, 3);
      start(model).arrange(() => value);
      expect(finite(model)).toBe(true);
    });
  });

  it('spreads points over a unit sphere', () => {
    for (let i = 0; i < 10; i++) {
      const p = onSphere(i, 10);
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1);
    }
  });
});

describe('settings', () => {
  it('respects reduced motion', () => {
    expect(defaultSettings(true)).toMatchObject({ animate: false, rotate: false });
  });

  it('ignores unknown names and wrong types', () => {
    expect(validSettings({ repel: 100, gravity: '0.2', animate: false, other: 1, cluster: NaN }))
      .toEqual({ repel: 100, animate: false });
    expect(validSettings(null)).toEqual({});
  });
});
