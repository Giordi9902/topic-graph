/**
 * The map itself: owns the canvas and the animation loop, and holds what is hovered, selected,
 * searched. It knows nothing about panels and buttons, which call its methods.
 */
import { Camera } from './camera.js';
import { Renderer } from './renderer.js';
import { Simulation } from './simulation.js';

const ROTATION = (2 * Math.PI) / 90000; // one turn in a minute and a half
const IDLE = 2500; // the rotation starts again this long after the last interaction
const MOVE = 600; // duration of the animated camera moves

export class GraphView {
  /**
   * @param {HTMLElement} host positioned element the map fills
   * @param {import('./model.js').GraphModel} model
   * @param {object} settings see settings.js; the view reads it live
   * @param {{onSelect?: Function, onOpen?: Function}} callbacks onOpen returns false to stop the
   *   browser from following the link
   */
  constructor(host, model, settings, { onSelect = () => {}, onOpen = () => true } = {}) {
    this.host = host;
    this.model = model;
    this.settings = settings;
    this.onSelect = onSelect;
    this.onOpen = onOpen;
    this.hovered = null;
    this.selected = null;
    this.hoveredTopic = null; // pointed at in the legend
    this.searchHits = null; // Set of nodes
    this.autoFit = true; // until the user pans or zooms, the map stays framed
    this.busy = false; // fingers or buttons down on the map
    this.dragging = false;
    /** Space the panels cover on each side: replaced by whoever adds the panels. */
    this.insets = () => ({ left: 0, top: 0, right: 0, bottom: 0 });

    model.refresh(settings);
    this.simulation = new Simulation(model, settings);
    this.camera = new Camera();
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'canvas';
    // A real link over the hovered or selected sphere: Ctrl+click and the context menu work.
    // The keyboard uses the one in the card
    this.anchor = document.createElement('a');
    this.anchor.className = 'anchor';
    this.anchor.tabIndex = -1;
    this.anchor.setAttribute('aria-hidden', 'true');
    this.anchor.draggable = false;
    this.anchor.hidden = true;
    host.append(this.canvas, this.anchor);
    this.renderer = new Renderer(this.canvas, this);

    this.raf = 0;
    this.idleTimer = 0;
    this.lastTouch = -Infinity;
    this.lastFrame = 0;
    this.onScreen = true;
    this.observers = [];
  }

  start() {
    this.refreshTheme();
    // Most of the way before the first frame, so that only the last adjustments show. Limited in
    // time, not to block the page on slow phones
    const start = performance.now();
    for (let i = 0; i < 120 && performance.now() - start < 250; i++) {
      this.simulation.tick();
    }
    if ('IntersectionObserver' in window) {
      this.#observe(new IntersectionObserver((entries) => {
        this.onScreen = entries[entries.length - 1].isIntersecting;
        this.schedule();
      }));
    }
    if ('ResizeObserver' in window) {
      this.#observe(new ResizeObserver(() => this.measure()));
    }
    document.fonts?.ready.then(() => {
      this.renderer.forgetTextWidths();
      this.schedule();
    });
    this.measure();
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.idleTimer);
    this.observers.forEach((o) => o.disconnect());
    this.canvas.remove();
    this.anchor.remove();
  }

  #observe(observer) {
    observer.observe(this.host);
    this.observers.push(observer);
  }

  measure() {
    const { width, height } = this.host.getBoundingClientRect();
    this.renderer.resize(width, height, Math.min(window.devicePixelRatio || 1, 2));
    this.camera.resize(width, height);
    if (this.autoFit) {
      this.fit(false);
    }
    // Now, not at the next frame: resizing a canvas empties it
    this.#render();
    this.schedule();
  }

  /** Reads the colours again from the CSS variables. */
  refreshTheme() {
    const style = getComputedStyle(this.host);
    const read = (name) => style.getPropertyValue(`--tg-${name}`).trim();
    this.renderer.setTheme({
      background: read('background'),
      line: read('line'),
      accent: read('accent'),
      text: read('text'),
      strong: read('text-strong'),
      font: style.fontFamily || 'sans-serif',
    });
    this.schedule();
  }

  // ── Animation loop: it runs only while something is moving ──

  schedule() {
    if (!this.raf && !this.destroyed) {
      this.raf = requestAnimationFrame((now) => this.#frame(now));
    }
  }

  reheat(alpha) {
    this.simulation.reheat(alpha);
    this.schedule();
  }

  /** The user is on the map: the rotation stops, and starts again shortly after. */
  touched() {
    this.lastTouch = performance.now();
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.schedule(), IDLE + 20);
  }

  #turning(now) {
    return this.settings.rotate && this.settings.animate && this.onScreen && !this.busy
      && !this.hovered && !this.hoveredTopic && !this.selected && !this.searchHits
      && now - this.lastTouch > IDLE;
  }

  #frame(now) {
    this.raf = 0;
    const elapsed = Math.min(now - this.lastFrame, 50);
    this.lastFrame = now;
    const { simulation, camera, settings } = this;

    const { running } = simulation;
    if (running && !settings.animate && !simulation.alphaTarget) {
      // Without animation the nodes go straight to their place, in slices that leave the page free
      const until = performance.now() + 24;
      while (simulation.running && performance.now() < until) {
        simulation.tick();
      }
      if (simulation.running) {
        this.schedule();
        return;
      }
      if (this.autoFit) {
        this.fit(false);
      }
    } else if (running) {
      simulation.tick();
      if (this.autoFit && !this.dragging) {
        this.#follow();
      }
    }

    camera.step(now);
    const turning = this.#turning(now);
    if (turning) {
      camera.yaw += ROTATION * elapsed;
    }
    const fading = this.#render();
    if (running || camera.move || turning || fading) {
      this.schedule();
    }
  }

  #render() {
    const fading = this.renderer.render();
    const node = this.hovered || this.selected;
    this.anchor.hidden = !node?.url || !node.scale;
    if (!this.anchor.hidden) {
      const r = Math.max(node.sr + 3, 12);
      this.anchor.style.width = this.anchor.style.height = `${r * 2}px`;
      this.anchor.style.transform = `translate(${node.sx - r}px,${node.sy - r}px)`;
      if (this.anchor.getAttribute('href') !== node.url) {
        this.anchor.href = node.url;
      }
    }
    return fading;
  }

  // ── Camera ──

  /** The part of the map not covered by the panels. */
  freeArea() {
    const { width, height } = this.renderer;
    const inset = this.insets();
    const free = { left: inset.left, top: inset.top, right: width - inset.right, bottom: height - inset.bottom };
    // Very narrow map: better the middle of it than a strip
    if (free.right - free.left < 160) {
      free.left = 0;
      free.right = width;
    }
    return free;
  }

  #go(changes, animated) {
    this.camera.go(changes, performance.now(), animated && this.settings.animate ? MOVE : 0);
    this.schedule();
  }

  /** Frames all the visible nodes. */
  fit(animated = true) {
    this.autoFit = true;
    if (this.model.active.length && this.renderer.width) {
      this.#go(this.camera.framing(this.model.active, this.freeArea()), animated);
    }
  }

  #follow() {
    if (this.model.active.length && this.renderer.width) {
      this.camera.approach(this.camera.framing(this.model.active, this.freeArea()), 0.15);
    }
  }

  pan(dx, dy) {
    this.camera.pan(dx, dy);
    this.autoFit = false;
    this.schedule();
  }

  rotate(dx, dy) {
    this.camera.rotate(dx, dy);
    this.schedule();
  }

  /** Zooms around a point of the map, or around its centre. */
  zoom(factor, x = this.camera.ox, y = this.camera.oy) {
    this.camera.zoomAt(x, y, factor);
    this.autoFit = false;
    this.schedule();
  }

  centerOn(node) {
    const free = this.freeArea();
    this.autoFit = false;
    this.#go({
      x: node.x, y: node.y, z: node.z,
      dist: Math.min(this.camera.dist, this.camera.focal / 1.3),
      ox: (free.left + free.right) / 2,
      oy: (free.top + free.bottom) / 2,
    }, true);
  }

  /** Slides the map when the node just selected ended up under the card. */
  reveal(node) {
    const free = this.freeArea();
    const below = node.sy > free.bottom - 24;
    if (below || node.sx > free.right - 12 || node.sx < free.left + 12) {
      this.autoFit = false;
      this.#go({
        ox: this.camera.ox + (free.left + free.right) / 2 - node.sx,
        oy: this.camera.oy + (below ? (free.top + free.bottom) / 2 - node.sy : 0),
      }, true);
    }
  }

  // ── What is shown ──

  select(node, { center = false } = {}) {
    this.selected = node;
    this.onSelect(node); // first: the card changes the free area
    if (node && center) {
      this.centerOn(node);
    }
    this.schedule();
  }

  /** Selects the next (1) or previous (-1) node, in reading order. */
  step(delta) {
    const order = this.model.readingOrder();
    if (order.length) {
      const from = this.selected ? order.indexOf(this.selected) + delta : Math.min(delta, 0);
      this.select(order[(from + order.length) % order.length], { center: true });
    }
  }

  open(node) {
    if (this.onOpen(node) !== false && node.url) {
      window.location.assign(node.url);
    }
  }

  hover(node) {
    if (node !== this.hovered) {
      this.hovered = node;
      this.touched();
      this.schedule();
    }
  }

  hoverTopic(topic) {
    this.hoveredTopic = topic;
    this.touched();
    this.schedule();
  }

  /** Highlights these nodes; null goes back to normal. */
  highlight(nodes) {
    this.searchHits = nodes && new Set(nodes);
    this.schedule();
  }

  hideTopics(topics, hidden) {
    topics.forEach((t) => { t.hidden = hidden; });
    this.hoveredTopic = null;
    this.#refreshModel();
    this.autoFit = true;
    this.reheat(0.6);
  }

  /** Applies changes already checked by validSettings(). */
  applySettings(changes) {
    Object.assign(this.settings, changes);
    const names = Object.keys(changes);
    if (names.every((name) => name === 'labels' || name === 'rotate')) {
      this.schedule();
      return;
    }
    this.#refreshModel();
    if ('implicit' in changes || 'orphans' in changes) {
      this.autoFit = true;
    }
    this.reheat(names.every((name) => name === 'animate') ? 0 : 0.5);
  }

  /** New random starting positions: useful when the layout got stuck. */
  shuffle() {
    this.simulation.arrange(Math.random);
    this.autoFit = true;
    this.reheat(1);
  }

  #refreshModel() {
    this.model.refresh(this.settings);
    if (this.hovered && !this.hovered.visible) {
      this.hovered = null;
    }
    if (this.selected && !this.selected.visible) {
      this.select(null);
    }
  }
}
