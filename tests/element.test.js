import { afterEach, describe, expect, it, vi } from 'vitest';
import '../src/index.js';

const DATA = {
  areas: [{ name: 'Science', topics: [{ key: 'bio', name: 'Biology' }, { key: 'geo', name: 'Geology' }] }],
  nodes: [
    { id: 1, title: 'Cells', topic: 'bio', url: '/cells' },
    { id: 2, title: 'Plants', topic: 'bio', url: '/plants' },
    { id: 3, title: 'Rocks', topic: 'geo' },
  ],
  edges: [{ source: 1, target: 2 }, { source: 2, target: 3, type: 'series' }],
};

function create(attributes = {}, data = DATA) {
  const el = document.createElement('topic-graph');
  Object.entries(attributes).forEach(([name, value]) => el.setAttribute(name, value));
  if (data) {
    el.data = data;
  }
  document.body.append(el);
  return el;
}

const $ = (el, selector) => el.shadowRoot.querySelector(selector);
const event = (el, name) => new Promise((resolve) => { el.addEventListener(name, resolve, { once: true }); });

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('loading', () => {
  it('draws the data it is given', () => {
    const loaded = vi.fn();
    document.body.addEventListener('graph-load', loaded, { once: true });
    const el = create();
    expect($(el, 'canvas')).not.toBeNull();
    expect(loaded.mock.calls[0][0].detail).toEqual({ nodes: 3, edges: 2 });
  });

  it('reads the JSON written inside the element', () => {
    document.body.innerHTML = `<topic-graph><script type="application/json">${JSON.stringify(DATA)}</script></topic-graph>`;
    expect($(document.querySelector('topic-graph'), 'canvas')).not.toBeNull();
  });

  it('downloads the file in "src"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => DATA })));
    const el = document.createElement('topic-graph');
    el.setAttribute('src', 'graph.json');
    const loaded = event(el, 'graph-load');
    document.body.append(el);
    await loaded;
    expect(fetch.mock.calls[0][0]).toBe('graph.json');
  });

  it('says so when the file is missing or the data is wrong', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, statusText: 'Not Found' })));
    const el = document.createElement('topic-graph');
    el.setAttribute('src', 'nope.json');
    const failed = event(el, 'graph-error');
    document.body.append(el);
    expect((await failed).detail.error.message).toBe('404 Not Found');
    expect($(el, '[role=alert]').textContent).toContain('404 Not Found');
    expect($(create({}, { nodes: 'x' }), '[role=alert]').textContent).toContain('"nodes" array');
  });

  it('can be removed and put back', () => {
    const el = create();
    el.remove();
    expect($(el, 'canvas')).toBeNull();
    document.body.append(el);
    expect(el.shadowRoot.querySelectorAll('canvas')).toHaveLength(1);
  });
});

describe('settings', () => {
  it('changes only valid ones', () => {
    const el = create();
    el.settings = { repel: 100, gravity: 'much', nope: 1 };
    expect(el.settings).toMatchObject({ repel: 100, gravity: 0.12 });
    expect(el.settings).not.toHaveProperty('nope');
  });
});
