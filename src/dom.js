/** Small helpers to build the interface: only nodes and text, never HTML strings. */

/** h('button', { type: 'button', class: 'x', onclick: fn }, 'text', child) */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  Object.entries(props).forEach(([name, value]) => {
    if (value === null || value === undefined || value === false) {
      return;
    }
    if (typeof value === 'function') {
      el[name] = value;
    } else {
      el.setAttribute(name, value === true ? '' : value);
    }
  });
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}

/** Coloured dot of a topic. */
export function dot(color) {
  const el = h('span', { class: 'dot', 'aria-hidden': 'true' });
  el.style.backgroundColor = color;
  return el;
}

/** Line icon on a 24 × 24 grid, from the "d" of its paths. */
export function icon(paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  paths.forEach((d) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  });
  return svg;
}
