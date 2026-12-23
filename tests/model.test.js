import { describe, expect, it } from 'vitest';
import { GraphModel, normalize, safeUrl } from '../src/model.js';
import { NEUTRAL, PALETTE } from '../src/palette.js';

const SETTINGS = { nodeSize: 1, implicit: false, orphans: true };

function sample() {
  return new GraphModel({
    areas: [
      { name: 'Science', topics: [{ key: 'bio', name: 'Biology' }, { key: 'geo', name: 'Geology', color: '#123456' }] },
      { name: 'Unused', topics: [{ key: 'none', name: 'Nothing here' }] },
    ],
    nodes: [
      { id: 1, title: 'Cells', topic: 'bio', date: '2024-02-01' },
      { id: 2, title: 'Perché le piante', topic: 'bio', date: '2024-01-01' },
      { id: 3, title: 'Rocks', topic: 'geo' },
      { id: 4, title: 'Lonely', topic: 'geo' },
    ],
    edges: [
      { source: 1, target: 2, type: 'series' },
      { source: 2, target: 1 },
      { source: 1, target: 3, type: 'series' },
      { source: 1, target: 99 },
      { source: 3, target: 3 },
    ],
  });
}

describe('reading the data', () => {
  it('keeps only the areas and topics in use', () => {
    const model = sample();
    expect(model.areas.map((a) => a.name)).toEqual(['Science']);
    expect(model.topics.map((t) => [t.key, t.index])).toEqual([['bio', 0], ['geo', 1]]);
  });

  it('gives free palette colours to the topics without one', () => {
    const model = sample();
    expect(model.topics[0].color).toBe(PALETTE[0]);
    expect(model.topics[1].color).toBe('#123456');
    const clash = new GraphModel({
      topics: [{ key: 'a' }, { key: 'b', color: PALETTE[0].toUpperCase() }],
      nodes: [{ id: 1, topic: 'a' }, { id: 2, topic: 'b' }],
    });
    expect(clash.topics[0].color).toBe(PALETTE[1]);
  });

  it('creates undeclared topics and a neutral one for nodes without a topic', () => {
    const model = new GraphModel({ nodes: [{ id: 'a', topic: 'New' }, { id: 'b' }] });
    expect(model.topics.map((t) => t.name)).toEqual(['New', null]);
    expect(model.topics[1].color).toBe(NEUTRAL);
    expect(model.nodes[1].title).toBe('b');
  });

  it('merges the edges between the same nodes, skipping loops and unknown targets', () => {
    const model = sample();
    expect(model.edges.map((e) => [e.s.id, e.t.id, e.type])).toEqual([['1', '2', 'link'], ['1', '3', 'series']]);
    expect(model.nodes.map((n) => n.degree)).toEqual([1, 1, 0, 0]);
  });

  it('explains what is wrong', () => {
    expect(() => new GraphModel({})).toThrow('"nodes" array');
    expect(() => new GraphModel({ nodes: [{ title: 'x' }] })).toThrow('node 0 has no "id"');
    expect(() => new GraphModel({ nodes: [{ id: 1 }, { id: '1' }] })).toThrow('share the id "1"');
    expect(() => new GraphModel({ nodes: [], edges: {} })).toThrow('"edges" must be an array');
  });

  it('refuses URLs that would run a script', () => {
    expect(safeUrl('/notes/a.html')).toBe('/notes/a.html');
    expect(safeUrl('obsidian://open?file=a')).toBe('obsidian://open?file=a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl(' java\nscript:alert(1)')).toBeNull();
    expect(safeUrl(undefined)).toBeNull();
  });
});

describe('what is visible', () => {
  it('uses the implicit edges only on request', () => {
    const model = sample();
    model.refresh(SETTINGS);
    expect(model.activeEdges).toHaveLength(1);
    model.refresh({ ...SETTINGS, implicit: true });
    expect(model.neighbours(model.nodes[0]).map((n) => n.title)).toEqual(['Perché le piante', 'Rocks']);
  });

  it('can leave out the nodes without links', () => {
    const model = sample();
    model.refresh({ ...SETTINGS, orphans: false });
    expect(model.active.map((n) => n.id)).toEqual(['1', '2']);
  });

  it('leaves out hidden topics and the edges that reach them', () => {
    const model = sample();
    model.topicByKey.get('bio').hidden = true;
    model.refresh({ ...SETTINGS, implicit: true });
    expect(model.active.map((n) => n.id)).toEqual(['3', '4']);
    expect(model.activeEdges).toHaveLength(0);
  });

  it('searches titles, topics and areas without accents', () => {
    const model = sample();
    model.refresh(SETTINGS);
    expect(model.search('perche').map((n) => n.id)).toEqual(['2']);
    expect(model.search('GEOLOGY')).toHaveLength(2);
    expect(model.search('  ')).toEqual([]);
    expect(normalize('Àé')).toBe('ae');
  });

  it('reads each topic by date', () => {
    const model = sample();
    model.refresh(SETTINGS);
    expect(model.readingOrder().map((n) => n.id)).toEqual(['2', '1', '3', '4']);
  });
});
