/**
 * <topic-graph>: the custom element. The data comes from the "src" attribute (JSON file), from a
 * <script type="application/json"> inside the element or from the "data" property.
 */
import { createCard } from './card.js';
import { h } from './dom.js';
import { addInteraction } from './interaction.js';
import { createLegend } from './legend.js';
import { GraphDataError, GraphModel } from './model.js';
import { createSearch } from './search.js';
import { createSettingsPanel } from './settings-panel.js';
import { defaultSettings, loadSettings, saveSettings, validSettings } from './settings.js';
import { stringsFor } from './strings.js';
import css from './styles.css?inline';
import { createToolbar } from './toolbar.js';
import { GraphView } from './view.js';

const WIDE = 640; // same as in styles.css: from here on the panels stay beside the map
const LEGEND_OPEN = 900; // wide enough to start with the legend open
const DARK = '(prefers-color-scheme: dark)';
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function matches(query) {
  return Boolean(window.matchMedia?.(query).matches);
}

export class TopicGraph extends HTMLElement {
  static observedAttributes = ['src', 'theme', 'lang', 'fullscreen'];

  #data = null;
  #view = null;
  #settings = defaultSettings(matches(REDUCED_MOTION));
  #request = null; // AbortController of the download in progress
  #life = null; // AbortController of the listeners outside the element
  #mounted = null; // AbortController of the listeners of the current map
  #root = h('div', { class: 'root' });
  #syncControls = () => {}; // replaced while there is a map
  #pageOverflow = null; // of the page, while the map covers it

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
    if (this.hasAttribute('storage-key')) {
      Object.assign(this.#settings, loadSettings(this.getAttribute('storage-key')));
    }
    this.#lockPage(this.hasAttribute('fullscreen'));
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
    this.#lockPage(false);
    this.#unmount();
  }

  attributeChangedCallback(name, before, after) {
    if (!this.isConnected || before === after) {
      return;
    }
    if (name === 'theme') {
      this.refreshTheme();
    } else if (name === 'fullscreen') {
      this.#lockPage(after !== null);
      this.#syncControls();
    } else if (name === 'lang' && this.#view) {
      this.#mount();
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
    if (this.hasAttribute('storage-key')) {
      saveSettings(this.getAttribute('storage-key'), this.#settings);
    }
    this.#syncControls();
  }

  /** The map covers the whole window. */
  get fullscreen() {
    return this.hasAttribute('fullscreen');
  }

  set fullscreen(on) {
    this.toggleAttribute('fullscreen', Boolean(on));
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

  /** In full screen the page behind the map must not scroll. */
  #lockPage(on) {
    const { style } = document.documentElement;
    if (on && this.#pageOverflow === null) {
      this.#pageOverflow = style.overflow;
      style.overflow = 'hidden';
    } else if (!on && this.#pageOverflow !== null) {
      style.overflow = this.#pageOverflow;
      this.#pageOverflow = null;
    }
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

  /** Texts in the language of the element or of the page around it. */
  get #strings() {
    return stringsFor(this.closest('[lang]')?.getAttribute('lang'));
  }

  #mount() {
    this.#unmount();
    const strings = this.#strings;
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
      this.#root.append(h('p', { class: 'message' }, strings.empty));
      return;
    }
    model.topics.forEach((t) => { t.label = t.name ?? strings.noTopic; });
    this.#build(model, strings);
    this.#emit('graph-load', { nodes: model.nodes.length, edges: model.edges.length });
  }

  #build(model, strings) {
    const map = h('div', { class: 'map' });
    const view = new GraphView(map, model, this.#settings, {
      onSelect: (node) => {
        card.show(node);
        if (node && this.clientWidth < WIDE) {
          legend.open(false); // it would cover the card
        }
        this.#emit('node-select', { node: node?.data ?? null });
      },
      onOpen: (node) => this.#emit('node-open', { node: node.data }, true),
    });
    const card = createCard(view, strings);
    const search = createSearch(view, strings);
    const legend = createLegend(view, strings, { onToggle: () => view.autoFit && view.fit() });
    const settings = createSettingsPanel(view, strings, {
      onChange: (changes) => { this.settings = changes; },
      onClose: () => openSettings(false),
      onReset: () => { this.settings = defaultSettings(matches(REDUCED_MOTION)); },
    });
    const toolbar = createToolbar(view, strings, {
      onFullscreen: () => { this.fullscreen = !this.fullscreen; },
      onSettings: () => openSettings(settings.el.hidden),
      onRotate: () => {
        const turning = view.settings.rotate && view.settings.animate;
        // Whoever asks for the rotation wants it now, even if the animation was off
        this.settings = turning ? { rotate: false } : { rotate: true, animate: true };
        view.lastTouch = -Infinity;
      },
    });
    const openSettings = (open) => {
      settings.el.hidden = !open;
      this.#syncControls();
      if (view.autoFit) {
        view.fit();
      }
    };
    this.#syncControls = () => {
      settings.sync();
      toolbar.sync({ isFullscreen: this.fullscreen, settingsOpen: !settings.el.hidden });
    };
    this.#syncControls();
    const { canvas } = view;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', strings.map(model.nodes.length));
    canvas.setAttribute('aria-describedby', 'help');

    this.#root.append(
      map,
      h('div', { class: 'side' }, search.el, legend.toggle, legend.el),
      toolbar.el,
      settings.el,
      card.el,
      h('p', { id: 'help', class: 'visually-hidden' }, strings.help),
    );
    legend.open(this.clientWidth >= LEGEND_OPEN);
    view.insets = () => insets(this.#root, legend.el, [card.el, settings.el]);

    this.#view = view;
    this.#mounted = new AbortController();
    const { signal } = this.#mounted;
    addInteraction(view, signal);
    document.addEventListener('pointerdown', (evt) => {
      if (!evt.composedPath().includes(search.el)) {
        search.dismiss();
      }
    }, { signal });
    // Escape closes one thing at a time. In full screen it works wherever the focus is
    document.addEventListener('keydown', (evt) => {
      if (evt.key !== 'Escape' || !(this.fullscreen || evt.composedPath().includes(this))) {
        return;
      }
      if (search.dismiss()) {
        return;
      }
      if (!settings.el.hidden) {
        openSettings(false);
      } else if (view.selected) {
        view.select(null);
      } else {
        this.fullscreen = false;
      }
    }, { signal });
    view.start();
  }

  #unmount() {
    this.#mounted?.abort();
    this.#syncControls = () => {};
    this.#view?.destroy();
    this.#view = null;
    this.#root.replaceChildren();
  }

  #fail(error) {
    this.#unmount();
    this.#root.append(h('p', { class: 'message', role: 'alert' }, this.#strings.failed(error.message)));
    this.#emit('graph-error', { error });
  }

  /** Returns false if a listener called preventDefault(). */
  #emit(name, detail, cancelable = false) {
    return this.dispatchEvent(new CustomEvent(name, { detail, cancelable, bubbles: true, composed: true }));
  }
}

/** How much of the map the open panels cover on each side. */
function insets(root, legend, others) {
  const box = root.getBoundingClientRect();
  const open = others.filter((panel) => !panel.hidden).map((panel) => panel.getBoundingClientRect());
  if (box.width >= WIDE) {
    return {
      top: 0,
      bottom: 0,
      left: legend.hidden ? 0 : legend.getBoundingClientRect().right - box.left,
      right: Math.max(56, ...open.map((r) => box.right - r.left)), // at least the toolbar
    };
  }
  return {
    top: 88, // search box and legend button
    bottom: Math.max(0, ...open.map((r) => box.bottom - r.top)),
    left: 0,
    right: 0,
  };
}

export function define(name = 'topic-graph') {
  if (!customElements.get(name)) {
    customElements.define(name, TopicGraph);
  }
}
