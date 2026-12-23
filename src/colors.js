/** Colours: any CSS colour in, [r, g, b] out, and the mixes used for fog and shading. */
let probe = null;
const known = new Map();

/**
 * The browser does the conversion by painting one pixel, so names, hsl(), oklch() and the like
 * all work. An invalid colour becomes the fallback.
 */
export function toRgb(color, fallback = '#9ca3af') {
  const key = `${color}|${fallback}`;
  if (!known.has(key)) {
    probe ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
      .getContext('2d', { willReadFrequently: true });
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = fallback;
    probe.fillStyle = color;
    probe.fillRect(0, 0, 1, 1);
    known.set(key, [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)]);
  }
  return known.get(key);
}

export function mix(a, b, t) {
  return a.map((v, i) => v + (b[i] - v) * t);
}

export function css(rgb) {
  return `rgb(${rgb.map(Math.round).join(',')})`;
}
