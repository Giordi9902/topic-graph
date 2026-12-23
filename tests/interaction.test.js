import { describe, expect, it } from 'vitest';
import { nodeAt } from '../src/interaction.js';

const node = (sx, sy, sr, depth) => ({ sx, sy, sr, depth, scale: 1, fade: 1 });

describe('node under the pointer', () => {
  const far = node(100, 100, 20, 900);
  const near = node(110, 100, 10, 300);
  const view = { selected: null, model: { active: [far, near] } };

  it('prefers the nearest to the viewer', () => {
    expect(nodeAt(view, { x: 108, y: 100 }, 4)).toBe(near);
    expect(nodeAt(view, { x: 85, y: 100 }, 4)).toBe(far);
  });

  it('accepts a pointer just outside, within the margin', () => {
    expect(nodeAt(view, { x: 100, y: 130 }, 4)).toBeNull();
    expect(nodeAt(view, { x: 100, y: 130 }, 16)).toBe(far);
  });

  it('prefers the selected node, drawn over the others', () => {
    expect(nodeAt({ ...view, selected: far }, { x: 108, y: 100 }, 4)).toBe(far);
  });

  it('skips what is behind the camera or vanishing', () => {
    const active = [{ ...near, scale: 0 }, { ...far, fade: 0.2 }];
    expect(nodeAt({ selected: null, model: { active } }, { x: 108, y: 100 }, 4)).toBeNull();
  });
});
