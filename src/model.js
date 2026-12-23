/**
 * Turns the JSON the user provides into the graph the map works on: checks it, fills in what is
 * missing (colours, undeclared topics, degrees) and keeps track of what is currently visible.
 */
import { NEUTRAL, PALETTE } from './palette.js';

const SHORT_TITLE = 34;
const UNSAFE_PROTOCOLS = ['javascript:', 'data:', 'vbscript:'];

export class GraphDataError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GraphDataError';
  }
}

/** Lower case, without accents: "Perché" and "perche" match. */
export function normalize(text) {
  return (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** The URL, or null when it would run a script instead of opening a page. */
export function safeUrl(url) {
  if (typeof url !== 'string' || url === '') {
    return null;
  }
  try {
    return UNSAFE_PROTOCOLS.includes(new URL(url, 'https://example.invalid/').protocol) ? null : url;
  } catch {
    return null;
  }
}

function list(value, name) {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new GraphDataError(`"${name}" must be an array`);
  }
  return value;
}

export class GraphModel {
  /** @param {{nodes: object[], edges?: object[], areas?: object[], topics?: object[]}} raw */
  constructor(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.nodes)) {
      throw new GraphDataError('the graph needs a "nodes" array');
    }
    this.areas = [];
    this.topics = [];
    this.topicByKey = new Map();
    this.nodes = [];
    this.byId = new Map();
    this.edges = [];

    this.#readTopics(raw);
    this.#readNodes(raw.nodes);
    this.#assignColors();
    this.#readEdges(list(raw.edges, 'edges'));

    // What the current settings and hidden topics leave on screen: see refresh()
    this.active = [];
    this.activeEdges = [];
    this.adjacency = new Map();
  }

  #addTopic(area, { key, name, color }) {
    const topic = {
      key: String(key),
      name: name ?? null,
      color: color ?? null,
      area,
      index: this.topics.length,
      nodes: [],
      hidden: false,
      // centre of the topic, updated by the simulation
      x: 0, y: 0, z: 0, n: 0,
      opacity: 0,
    };
    this.topics.push(topic);
    this.topicByKey.set(topic.key, topic);
    area.topics.push(topic);
    return topic;
  }

  #readTopics(raw) {
    const areas = list(raw.areas, 'areas').map((a) => ({ name: a.name ?? null, topics: list(a.topics, 'topics') }));
    const loose = list(raw.topics, 'topics');
    if (loose.length) {
      areas.push({ name: null, topics: loose });
    }
    areas.forEach(({ name, topics }) => {
      const area = { name, topics: [] };
      this.areas.push(area);
      topics.forEach((t) => {
        const key = t.key ?? t.name;
        if (key === undefined || key === null) {
          throw new GraphDataError('every topic needs a "key" or a "name"');
        }
        if (!this.topicByKey.has(String(key))) {
          this.#addTopic(area, { key, name: t.name ?? String(key), color: t.color });
        }
      });
    });
  }

  /** The topic a node names, created on the fly if it was not declared. */
  #topicOf(raw) {
    const known = raw.topic === undefined || raw.topic === null ? '' : String(raw.topic);
    if (!this.topicByKey.has(known)) {
      let area = this.areas.find((a) => a.name === null);
      if (!area) {
        area = { name: null, topics: [] };
        this.areas.push(area);
      }
      this.#addTopic(area, { key: known, name: known || null, color: known ? null : NEUTRAL });
    }
    return this.topicByKey.get(known);
  }

  #readNodes(rows) {
    rows.forEach((raw, index) => {
      if (!raw || raw.id === undefined || raw.id === null) {
        throw new GraphDataError(`node ${index} has no "id"`);
      }
      const id = String(raw.id);
      if (this.byId.has(id)) {
        throw new GraphDataError(`two nodes share the id "${id}"`);
      }
      const topic = this.#topicOf(raw);
      const title = String(raw.title ?? raw.id);
      const node = {
        id,
        index,
        data: raw,
        title,
        short: title.length > SHORT_TITLE ? `${title.slice(0, SHORT_TITLE - 2).trim()}…` : title,
        url: safeUrl(raw.url),
        topic,
        search: normalize([title, topic.name, topic.area.name].filter(Boolean).join(' ')),
        degree: 0,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        pinned: false, // dragged by the user: the simulation leaves it alone
        visible: true,
        r: 0,
        links: 0,
        // projection on the screen, computed again at every frame
        sx: 0, sy: 0, sr: 0, scale: 0, depth: 0, level: 0, fade: 0, dim: false,
        opacity: 0, // of the title
      };
      topic.nodes.push(node);
      this.nodes.push(node);
      this.byId.set(id, node);
    });
    // An area or a topic nobody uses would only clutter the legend
    this.topics = this.topics.filter((t) => t.nodes.length);
    this.topics.forEach((t, i) => { t.index = i; });
    this.areas.forEach((a) => { a.topics = a.topics.filter((t) => t.nodes.length); });
    this.areas = this.areas.filter((a) => a.topics.length);
    // Reading order of a topic: by date when there is one, otherwise as given
    this.topics.forEach((t) => {
      t.nodes.sort((a, b) => String(a.data.date ?? '').localeCompare(String(b.data.date ?? '')) || a.index - b.index);
    });
  }

  /** Topics without a colour take the first free ones of the palette. */
  #assignColors() {
    const used = new Set(this.topics.map((t) => t.color?.toLowerCase()).filter(Boolean));
    const free = PALETTE.filter((c) => !used.has(c));
    const source = free.length ? free : PALETTE;
    let next = 0;
    this.topics.forEach((t) => {
      t.color ??= source[next++ % source.length];
    });
  }

  /**
   * One edge per pair of nodes: an explicit link (type "link") wins over the other types. Edges
   * towards unknown nodes are skipped, so a link to an unpublished page is not an error.
   */
  #readEdges(rows) {
    const pairs = new Map();
    rows.forEach((raw) => {
      const s = this.byId.get(String(raw?.source));
      const t = this.byId.get(String(raw?.target));
      if (!s || !t || s === t) {
        return;
      }
      const type = raw.type ?? 'link';
      const key = s.index < t.index ? `${s.index}-${t.index}` : `${t.index}-${s.index}`;
      const known = pairs.get(key);
      if (!known) {
        pairs.set(key, { s, t, type, active: false });
      } else if (type === 'link') {
        known.type = 'link';
      }
    });
    this.edges = [...pairs.values()];
    this.edges.forEach((e) => {
      if (e.type === 'link') {
        e.s.degree++;
        e.t.degree++;
      }
    });
  }

  get hasImplicitEdges() {
    return this.edges.some((e) => e.type !== 'link');
  }

  /** Recomputes sizes, visible nodes, active edges and neighbours. */
  refresh(settings) {
    this.nodes.forEach((n) => {
      n.visible = !n.topic.hidden;
      n.r = (6 + Math.sqrt(n.degree) * 3.6) * settings.nodeSize;
      n.links = 0;
    });
    this.edges.forEach((e) => {
      e.active = e.s.visible && e.t.visible && (e.type === 'link' || settings.implicit);
      if (e.active) {
        e.s.links++;
        e.t.links++;
      }
    });
    if (!settings.orphans) {
      this.nodes.forEach((n) => {
        n.visible = n.visible && n.links > 0;
      });
    }
    this.active = this.nodes.filter((n) => n.visible);
    this.activeEdges = this.edges.filter((e) => e.active);
    this.adjacency = new Map(this.active.map((n) => [n, []]));
    this.activeEdges.forEach((e) => {
      this.adjacency.get(e.s).push(e.t);
      this.adjacency.get(e.t).push(e.s);
    });
  }

  /** Nodes linked to this one, among the visible ones, by title. */
  neighbours(node) {
    return [...(this.adjacency.get(node) ?? [])].sort((a, b) => a.title.localeCompare(b.title));
  }

  /** Visible nodes whose title, topic or area contains the text. */
  search(text) {
    const query = normalize(text.trim());
    return query ? this.active.filter((n) => n.search.includes(query)) : [];
  }

  /** Visible nodes topic by topic: the order the keyboard follows. */
  readingOrder() {
    return this.topics.flatMap((t) => t.nodes.filter((n) => n.visible));
  }
}
