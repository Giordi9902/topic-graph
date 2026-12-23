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
