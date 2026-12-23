/**
 * <topic-graph>: the custom element. The data comes from the "src" attribute (JSON file), from a
 * <script type="application/json"> inside the element or from the "data" property.
 */
import { h } from './dom.js';
import { addInteraction } from './interaction.js';
import { GraphDataError, GraphModel } from './model.js';
import { defaultSettings, validSettings } from './settings.js';
import css from './styles.css?inline';
import { GraphView } from './view.js';

const DARK = '(prefers-color-scheme: dark)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function matches(query) {
  return Boolean(window.matchMedia?.(query).matches);
}

export class TopicGraph extends HTMLElement {
  static observedAttributes = ['src', 'theme'];

  #data = null;
  #view = null;
  #settings = defaultSettings(matches(REDUCED_MOTION));
  #request = null; // AbortController of the download in progress
  #life = null; // AbortController of the listeners outside the element
  #mounted = null; // AbortController of the listeners of the current map
  #root = h('div', { class: 'root' });

  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    if ('adoptedStyleSheets' in shadow && 'replaceSync' in CSSStyleSheet.prototype) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      shadow.adoptedStyleSheets = [sheet];
    } else {
      shadow.append(h('style', {}, css));
    }
    shadow.append(this.#root);
  }

  connectedCallback() {
    this.#life = new AbortController();
    const { signal } = this.#life;
    window.matchMedia?.(DARK).addEventListener('change', () => this.refreshTheme(), { signal });
    if (this.#data) {
      this.#mount();
    } else if (this.hasAttribute('src')) {
      this.#download();
    } else if (document.readyState === 'loading') {
      // The parser has not reached the content of the element yet
      document.addEventListener('DOMContentLoaded', () => this.#readInline(), { signal });
    } else {
      this.#readInline();
    }
  }

  disconnectedCallback() {
    this.#life?.abort();
    this.#request?.abort();
    this.#unmount();
  }

  attributeChangedCallback(name, before, after) {
    if (!this.isConnected || before === after) {
      return;
    }
    if (name === 'theme') {
      this.refreshTheme();
    } else if (name === 'src' && after !== null) {
      this.#download();
    }
  }

  /** The graph, as described in docs/format.md. */
  get data() {
    return this.#data;
  }

  set data(data) {
    this.#request?.abort();
    this.#data = data;
    if (this.isConnected) {
      this.#mount();
    }
  }

  /** Current settings; assigning an object changes only the ones it contains. */
  get settings() {
    return { ...this.#settings };
  }

  set settings(changes) {
    const valid = validSettings(changes);
    if (this.#view) {
      this.#view.applySettings(valid);
    } else {
      Object.assign(this.#settings, valid);
    }
  }

  /** To call when the CSS variables change for reasons the element cannot see. */
  refreshTheme() {
    this.#view?.refreshTheme();
  }

  /** Selects the node with this id and brings it to the centre; null deselects. */
  select(id) {
    const node = this.#view?.model.byId.get(String(id));
    if (id === null || node?.visible) {
      this.#view?.select(node ?? null, { center: true });
    }
  }

  /** Frames the whole graph. */
  fit() {
    this.#view?.fit();
  }

  #readInline() {
    const script = this.querySelector('script[type="application/json"]');
    if (script) {
      try {
        this.data = JSON.parse(script.textContent);
      } catch (error) {
        this.#fail(error);
      }
    }
  }

  async #download() {
    this.#request?.abort();
    const request = new AbortController();
    this.#request = request;
    try {
      const response = await fetch(this.getAttribute('src'), { signal: request.signal });
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`.trim());
      }
      const data = await response.json();
      if (!request.signal.aborted) {
        this.data = data;
      }
    } catch (error) {
      if (!request.signal.aborted) {
        this.#fail(error);
      }
    }
  }

  #mount() {
    this.#unmount();
    let model;
    try {
      model = new GraphModel(this.#data);
    } catch (error) {
      if (error instanceof GraphDataError) {
        this.#fail(error);
        return;
      }
      throw error;
    }
    if (!model.nodes.length) {
      this.#root.append(h('p', { class: 'message' }, 'Nothing to show yet.'));
      return;
    }
    model.topics.forEach((t) => { t.label = t.name ?? 'No topic'; });
    const map = h('div', { class: 'map' });
    this.#root.append(map);
    this.#view = new GraphView(map, model, this.#settings, {
      onSelect: (node) => this.#emit('node-select', { node: node?.data ?? null }),
      onOpen: (node) => this.#emit('node-open', { node: node.data }, true),
    });
    this.#mounted = new AbortController();
    addInteraction(this.#view, this.#mounted.signal);
    this.#view.start();
    this.#emit('graph-load', { nodes: model.nodes.length, edges: model.edges.length });
  }

  #unmount() {
    this.#mounted?.abort();
    this.#view?.destroy();
    this.#view = null;
    this.#root.replaceChildren();
  }

  #fail(error) {
    this.#unmount();
    this.#root.append(h('p', { class: 'message', role: 'alert' }, `The map could not be loaded: ${error.message}`));
    this.#emit('graph-error', { error });
  }

  /** Returns false if a listener called preventDefault(). */
  #emit(name, detail, cancelable = false) {
    return this.dispatchEvent(new CustomEvent(name, { detail, cancelable, bubbles: true, composed: true }));
  }
}

export function define(name = 'topic-graph') {
  if (!customElements.get(name)) {
    customElements.define(name, TopicGraph);
  }
}
