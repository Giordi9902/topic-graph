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

describe('selecting and opening', () => {
  const key = (el, name) => $(el, 'canvas').dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }));

  it('walks through the nodes with the keyboard and opens them', () => {
    const el = create();
    const selected = [];
    el.addEventListener('node-select', (e) => selected.push(e.detail.node?.id ?? null));
    key(el, 'PageDown');
    key(el, 'PageDown');
    key(el, 'PageUp');
    key(el, 'PageUp');
    expect(selected).toEqual([1, 2, 1, 3]);
    const opened = vi.fn((e) => e.preventDefault());
    el.addEventListener('node-open', opened);
    key(el, 'Enter');
    expect(opened.mock.calls[0][0].detail.node).toBe(DATA.nodes[2]);
  });

  it('selects by id, ignoring unknown ones', () => {
    const el = create();
    const selected = vi.fn();
    el.addEventListener('node-select', selected);
    el.select('nope');
    expect(selected).not.toHaveBeenCalled();
    el.select(2);
    el.select(null);
    expect(selected.mock.calls.map(([e]) => e.detail.node?.title)).toEqual(['Plants', undefined]);
  });
});

describe('panels', () => {
  const texts = (el, selector) => [...el.shadowRoot.querySelectorAll(selector)].map((n) => n.textContent);

  it('shows the selected node with its links', () => {
    const el = create();
    expect($(el, '.card').hidden).toBe(true);
    el.select(2);
    expect($(el, '.card h2').textContent).toBe('Plants');
    expect($(el, '.card .primary').getAttribute('href')).toBe('/plants');
    expect(texts(el, '.card li')).toEqual(['Cells']);
    $(el, '.card li button').click();
    expect($(el, '.card h2').textContent).toBe('Cells');
    el.select(3);
    expect($(el, '.card .primary')).toBeNull();
    expect($(el, '.card').textContent).toContain('No visible links');
  });

  it('hides topics from the legend, and with them the selection', () => {
    const el = create();
    el.select(1);
    const [area, bio, geo] = el.shadowRoot.querySelectorAll('.legend .item');
    bio.click();
    expect([area, bio, geo].map((b) => b.getAttribute('aria-pressed'))).toEqual(['mixed', 'false', 'true']);
    expect($(el, '.card').hidden).toBe(true);
    area.click();
    expect(area.getAttribute('aria-pressed')).toBe('false');
    area.click();
    expect(area.getAttribute('aria-pressed')).toBe('true');
  });

  it('searches and goes to the first result with Enter', () => {
    const el = create();
    const input = $(el, 'input[type=search]');
    input.value = 'geo';
    input.dispatchEvent(new Event('input'));
    expect(texts(el, '.results li')).toEqual(['Rocks']);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect($(el, '.card h2').textContent).toBe('Rocks');
    expect($(el, '.results').hidden).toBe(true);
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    expect(texts(el, '.results li')).toEqual(['Nothing found']);
  });

  it('never turns the data into HTML', () => {
    const el = create({}, { nodes: [{ id: 1, title: '<img src=x>', topic: '<b>t</b>', url: 'javascript:alert(1)' }] });
    el.select(1);
    expect($(el, 'img, b')).toBeNull();
    expect($(el, '.card h2').textContent).toBe('<img src=x>');
    expect($(el, '.card .primary')).toBeNull();
  });
});
