/**
 * Draws the graph on a 2D canvas. Depth comes from perspective, from the shading of the spheres
 * and from fog: what is far away fades into the background.
 */
import { NEAR, clamp } from './camera.js';
import { css, mix, toRgb } from './colors.js';

const LEVELS = 12; // steps of the fog: 0 = near, LEVELS - 1 = far
const FOG = 0.62; // how much the farthest things fade
const NARROW = 640; // below this width the topic names are a little smaller

function fog(level) {
  return (FOG * level) / (LEVELS - 1);
}

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} scene what to draw, read at every frame: model, camera, settings, simulation,
   *   hovered, selected, hoveredTopic, searchHits
   */
  constructor(canvas, scene) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scene = scene;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.theme = null;
    this.sprites = new Map();
    this.strokes = []; // colours of the edges: [topic or neutral][fog level]
    this.buckets = []; // edges by fog level and colour, emptied at every frame
    this.textWidths = new Map();
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
  }

  /** @param {{background, line, accent, text, strong, font}} colors CSS colours and font family */
  setTheme({ background, line, accent, text, strong, font }) {
    this.theme = {
      bg: toRgb(background, '#ffffff'),
      halo: css(toRgb(background, '#ffffff')),
      accent: css(toRgb(accent)),
      text: css(toRgb(text)),
      strong: css(toRgb(strong)),
      font,
    };
    const { bg } = this.theme;
    const { topics } = this.scene.model;
    this.sprites.clear();
    this.textWidths.clear();
    // Edges inside a topic take its colour, the ones between two topics are neutral
    this.strokes = [...topics.map((t) => t.color), line].map((color, i) => (
      Array.from({ length: LEVELS }, (_, level) => (
        css(mix(toRgb(color), bg, 1 - (1 - fog(level)) * (i < topics.length ? 0.6 : 0.26)))
      ))
    ));
  }

  /** Web fonts change the width of the text once they are loaded. */
  forgetTextWidths() {
    this.textWidths.clear();
  }

  /** Shaded sphere, already faded in the fog: drawn once, then copied. */
  #sprite(topic, level, big) {
    const key = `${topic.index}|${level}|${big}`;
    if (!this.sprites.has(key)) {
      const px = big ? 256 : 48;
      const canvas = Object.assign(document.createElement('canvas'), { width: px, height: px });
      const g = canvas.getContext('2d');
      const base = toRgb(topic.color);
      const tone = (rgb) => css(mix(rgb, this.theme.bg, fog(level)));
      const fill = g.createRadialGradient(px * 0.36, px * 0.32, 0, px * 0.46, px * 0.44, px * 0.56);
      fill.addColorStop(0, tone(mix(base, [255, 255, 255], 0.5)));
      fill.addColorStop(0.45, tone(base));
      fill.addColorStop(1, tone(mix(base, [0, 0, 0], 0.32)));
      g.fillStyle = fill;
      g.beginPath();
      g.arc(px / 2, px / 2, px / 2 - 0.5, 0, 2 * Math.PI);
      g.fill();
      this.sprites.set(key, canvas);
    }
    return this.sprites.get(key);
  }

  #fogLevel(depth) {
    const { camera } = this.scene;
    const from = Math.max(camera.dist - camera.radius, NEAR);
    const to = camera.dist + camera.radius;
    return clamp(Math.round(((depth - from) / (to - from)) * (LEVELS - 1)), 0, LEVELS - 1);
  }

  #strokeEdges(edges, style, width, dashed) {
    const { ctx } = this;
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [4, 4] : []);
    ctx.beginPath();
    edges.forEach(({ s, t }) => {
      ctx.moveTo(s.sx, s.sy);
      ctx.lineTo(t.sx, t.sy);
    });
    ctx.stroke();
  }

  /** Projects the visible nodes and returns the ones on screen, from the farthest. */
  #project(isDimmed) {
    const { model, camera } = this.scene;
    const shown = [];
    model.active.forEach((n) => {
      camera.project(n, n);
      n.sr = n.r * n.scale;
      n.level = this.#fogLevel(n.depth);
      n.dim = isDimmed(n);
      // Spheres about to hit the camera vanish instead of covering everything
      n.fade = clamp((n.depth - NEAR * 2) / (NEAR * 3), 0, 1);
      if (n.scale && n.fade && n.sx > -n.sr && n.sy > -n.sr
        && n.sx < this.width + n.sr && n.sy < this.height + n.sr) {
        shown.push(n);
      }
    });
    return shown.sort((a, b) => b.depth - a.depth);
  }

  /** Returns true while some title is still appearing or vanishing. */
  render() {
    if (!this.width || !this.theme) {
      return false;
    }
    const { ctx } = this;
    const { model, camera, searchHits, hoveredTopic } = this.scene;
    const focus = this.scene.hovered || this.scene.selected;
    const near = focus && new Set([focus, ...(model.adjacency.get(focus) ?? [])]);
    camera.update();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    const shown = this.#project((n) => {
      if (near) {
        return !near.has(n);
      }
      return searchHits ? !searchHits.has(n) : Boolean(hoveredTopic) && n.topic !== hoveredTopic;
    });
    const quiet = Boolean(focus || searchHits || hoveredTopic);
    const lit = this.#sortEdges(focus);

    // Edges and spheres of each fog level together, from the back towards the viewer
    const colors = this.strokes.length;
    let i = 0;
    for (let level = LEVELS - 1; level >= 0; level--) {
      for (let c = 0; c < colors; c++) {
        const width = (1.5 - level / (LEVELS - 1)) * (c < colors - 1 ? 1 : 0.7);
        ctx.globalAlpha = !quiet || (hoveredTopic && !focus && c === hoveredTopic.index) ? 1 : 0.13;
        const k = (level * colors + c) * 2;
        [this.buckets[k], this.buckets[k + 1]].forEach((edges, dashed) => {
          if (edges.length) {
            this.#strokeEdges(edges, this.strokes[c][level], width, dashed === 1);
          }
        });
      }
      for (; i < shown.length && shown[i].level === level; i++) {
        this.#drawNode(shown[i], focus || searchHits, false);
      }
    }

    // The node in focus: its edges and neighbours go over everything else
    if (focus) {
      ctx.globalAlpha = 0.9;
      this.#strokeEdges(lit, this.theme.accent, 1.6, false);
      shown.filter((n) => !n.dim).forEach((n) => this.#drawNode(n, true, n === focus));
    }
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    return this.#drawLabels(shown, focus, quiet);
  }

  /** Splits the edges into the buckets; returns apart the ones of the node in focus. */
  #sortEdges(focus) {
    const colors = this.strokes.length;
    for (let b = 0; b < LEVELS * colors * 2; b++) {
      if (this.buckets[b]) {
        this.buckets[b].length = 0;
      } else {
        this.buckets[b] = [];
      }
    }
    const lit = [];
    this.scene.model.activeEdges.forEach((e) => {
      const { s, t } = e;
      if (!s.scale || !t.scale) {
        return;
      }
      if (focus && (s === focus || t === focus)) {
        lit.push(e);
        return;
      }
      const level = this.#fogLevel((s.depth + t.depth) / 2);
      const color = s.topic === t.topic ? s.topic.index : colors - 1;
      this.buckets[(level * colors + color) * 2 + (e.type === 'link' ? 0 : 1)].push(e);
    });
    return lit;
  }

  #drawNode(n, highlighting, ring) {
    const { ctx } = this;
    // Highlighted nodes do not get lost in the fog
    const level = highlighting && !n.dim ? Math.min(n.level, 3) : n.level;
    const r = Math.max(n.sr, 1.5);
    ctx.globalAlpha = (n.dim ? 0.14 : 1) * n.fade;
    if (ring) {
      [[3.5, this.theme.accent], [1.5, this.theme.halo]].forEach(([extra, color]) => {
        ctx.beginPath();
        ctx.arc(n.sx, n.sy, r + extra, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      });
    }
    ctx.drawImage(this.#sprite(n.topic, level, r * this.dpr > 26), n.sx - r, n.sy - r, r * 2, r * 2);
  }

  #textWidth(text, font) {
    const key = font + text;
    if (!this.textWidths.has(key)) {
      this.textWidths.set(key, this.ctx.measureText(text).width);
    }
    return this.textWidths.get(key);
  }

  /**
   * Topic names (always) and node titles (as you get closer, the most linked first). A label
   * without room stays hidden; labels fade in and out.
   */
  #drawLabels(shown, focus, quiet) {
    const { ctx, theme } = this;
    const { settings } = this.scene;
    const taken = [];
    let fading = false;

    const free = (box) => {
      const clash = taken.some((t) => (
        box.x < t.x + t.w && t.x < box.x + box.w && box.y < t.y + t.h && t.y < box.y + box.h
      ));
      if (!clash) {
        taken.push(box);
      }
      return !clash;
    };
    const ease = (item, target) => {
      const next = settings.animate ? item.opacity + (target - item.opacity) * 0.2 : target;
      item.opacity = Math.abs(next - target) < 0.03 ? target : next;
      fading ||= item.opacity !== target;
      return item.opacity;
    };
    const write = (text, x, y, color, opacity) => {
      ctx.globalAlpha = opacity;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };
    /** Keeps a label of this width inside the map. */
    const inside = (x, w) => clamp(x, w / 2 + 6, Math.max(this.width - w / 2 - 6, w / 2 + 6));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = theme.halo;

    // Topics take their place first, but are written last: over the titles
    const topicFont = `600 ${this.width < NARROW ? 12 : 13}px ${theme.font}`;
    ctx.font = topicFont;
    const names = this.#placeTopicNames();
    names.forEach((t) => {
      const w = this.#textWidth(t.label, topicFont) + 16;
      if (t.sx > 0 && t.sx < this.width) {
        t.sx = inside(t.sx, w);
      }
      const want = t.scale && (hoveredOnly(this.scene, focus) ? t === this.scene.hoveredTopic : !quiet);
      t.w = w;
      t.show = ease(t, want && free({ x: t.sx - w / 2 - 4, y: t.sy - 11, w: w + 8, h: 22 })
        ? clamp(1.15 - fog(this.#fogLevel(t.depth)) * 0.6, 0.6, 1) : 0);
    });

    const font = `400 12px ${theme.font}`;
    ctx.font = font;
    ctx.lineWidth = 3;
    this.#titlesToWrite(shown, focus).forEach(({ n, rank }) => {
      const main = n === focus;
      const text = main ? n.title : n.short;
      const w = this.#textWidth(text, font);
      const x = main ? inside(n.sx, w) : n.sx;
      const y = n.sy + n.sr + (main ? 14 : 11);
      const ok = rank >= 0 && free({ x: x - w / 2 - 3, y: y - 8, w: w + 6, h: 16 });
      const opacity = ease(n, ok ? 1 : 0);
      if (opacity) {
        write(text, x, y, main ? theme.strong : theme.text, opacity);
      }
    });

    ctx.font = topicFont;
    names.reverse().filter((t) => t.show && t.scale).forEach((t) => {
      ctx.lineWidth = 4;
      write(t.label, t.sx + 7, t.sy, theme.strong, t.show);
      // Dot with the colour of the topic, to match the legend
      ctx.beginPath();
      ctx.arc(t.sx - t.w / 2 + 5, t.sy, 4.5, 0, 2 * Math.PI);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = t.color;
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    return fading;
  }

  /** Topics with visible nodes, from the nearest, each name just above its cloud of nodes. */
  #placeTopicNames() {
    const { model, camera, simulation } = this.scene;
    simulation.centroids();
    const names = model.topics.filter((t) => t.n > 0);
    names.forEach((t) => {
      camera.project(t, t);
      t.sy = Infinity;
    });
    model.active.forEach((n) => {
      if (n.scale) {
        n.topic.sy = Math.min(n.topic.sy, n.sy - n.sr - 12);
      }
    });
    return names.sort((a, b) => a.depth - b.depth);
  }

  #titlesToWrite(shown, focus) {
    const { settings, searchHits } = this.scene;
    const titles = [];
    shown.forEach((n) => {
      const score = n.scale * (1 + Math.min(n.degree, 8) * 0.25);
      if (n === focus) {
        titles.push({ n, rank: Infinity });
      } else if (!n.dim && n.fade === 1 && (focus || searchHits || score > settings.labels)) {
        titles.push({ n, rank: score });
      } else if (n.opacity) {
        titles.push({ n, rank: -1 }); // on its way out
      }
    });
    return titles.sort((a, b) => b.rank - a.rank);
  }
}

function hoveredOnly({ hoveredTopic }, focus) {
  return Boolean(hoveredTopic) && !focus;
}
