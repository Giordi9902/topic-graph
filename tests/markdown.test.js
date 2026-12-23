import { describe, expect, it } from 'vitest';
import { buildGraph } from '../examples/markdown/build-graph.mjs';

describe('graph from a folder of Markdown notes', () => {
  const graph = buildGraph('examples/markdown/notes', '/notes/');

  it('takes title, topic and date from the file', () => {
    expect(graph.nodes).toContainEqual({
      id: 'garden/compost', title: 'Compost: where to start', url: '/notes/garden/compost', topic: 'garden', date: '2026-03-01',
    });
    expect(graph.nodes).toContainEqual({ id: 'index', title: 'Notes', url: '/notes/index' });
  });

  it('follows both kinds of links, skipping code and missing files', () => {
    expect(graph.edges.map((e) => `${e.source} > ${e.target}`).sort()).toEqual([
      'garden/compost > garden/tomatoes',
      'garden/compost > kitchen/coffee',
      'garden/tomatoes > kitchen/sauce',
      'index > garden/tomatoes',
      'index > kitchen/sauce',
      'kitchen/coffee > garden/compost',
      'kitchen/sauce > garden/tomatoes',
    ]);
  });
});
