import { describe, expect, it } from 'vitest';
import { Camera } from '../src/camera.js';

function camera(changes) {
  const cam = new Camera();
  Object.assign(cam, { ox: 400, oy: 300 }, changes);
  cam.update();
  return cam;
}

function project(cam, p) {
  const out = {};
  cam.update();
  cam.project(p, out);
  return out;
}

const POINT = { x: 40, y: -25, z: 60 };

describe('camera', () => {
  it('puts the point it looks at in the middle of the free area', () => {
    const cam = camera({ x: 10, y: 20, z: 30 });
    expect(project(cam, { x: 10, y: 20, z: 30 })).toMatchObject({ sx: 400, sy: 300, depth: cam.dist });
  });

  it('draws closer things bigger and hides what is behind it', () => {
    const cam = camera({ yaw: 0, pitch: 0, dist: 500 });
    expect(project(cam, { x: 0, y: 0, z: -100 }).scale).toBeGreaterThan(project(cam, { x: 0, y: 0, z: 100 }).scale);
    expect(project(cam, { x: 0, y: 0, z: -600 }).scale).toBe(0);
  });

  it('moves a dragged point as much as the pointer', () => {
    const cam = camera({ yaw: 1.1, pitch: 0.6 });
    const before = project(cam, POINT);
    const d = cam.planeDelta(15, -8, before.depth);
    const after = project(cam, { x: POINT.x + d.x, y: POINT.y + d.y, z: POINT.z + d.z });
    expect(after.sx - before.sx).toBeCloseTo(15);
    expect(after.sy - before.sy).toBeCloseTo(-8);
    expect(after.depth).toBeCloseTo(before.depth);
  });

  it('zooms around the pointer', () => {
    const cam = camera({ yaw: 0.7, pitch: 0.3, dist: 900 });
    const d = cam.planeDelta(120, 60, cam.dist);
    const under = { x: d.x, y: d.y, z: d.z };
    cam.zoomAt(520, 360, 1.5);
    const after = project(cam, under);
    expect(cam.dist).toBeCloseTo(600);
    expect(after.sx).toBeCloseTo(520);
    expect(after.sy).toBeCloseTo(360);
  });

  it('stays within its limits', () => {
    const cam = camera();
    cam.zoomAt(400, 300, 1e6);
    expect(cam.dist).toBe(cam.minDist);
    cam.zoomAt(400, 300, 1e-6);
    expect(cam.dist).toBe(cam.maxDist);
    cam.rotate(0, 1e6);
    expect(cam.pitch).toBeLessThan(Math.PI / 2);
  });

  it('frames all the nodes', () => {
    const cam = camera();
    cam.resize(800, 600);
    const nodes = [[-200, 0, 0], [200, 0, 0], [0, 150, 0], [0, -150, 90]].map(([x, y, z]) => ({ x, y, z, r: 10 }));
    cam.go(cam.framing(nodes, { left: 100, top: 0, right: 800, bottom: 600 }));
    nodes.forEach((n) => {
      const p = project(cam, n);
      expect(p.sx).toBeGreaterThan(100);
      expect(p.sx).toBeLessThan(800);
      expect(p.sy).toBeGreaterThan(0);
      expect(p.sy).toBeLessThan(600);
    });
  });

  it('animates towards a view', () => {
    const cam = camera({ x: 0 });
    cam.go({ x: 100 }, 1000, 600);
    cam.step(1300);
    expect(cam.x).toBeGreaterThan(50);
    expect(cam.x).toBeLessThan(100);
    cam.step(1600);
    expect(cam.x).toBe(100);
    expect(cam.move).toBeNull();
  });
});
