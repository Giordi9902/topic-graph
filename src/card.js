/** Card of the selected node: topic, title, link to the page and list of its neighbours. */
import { dot, h } from './dom.js';

export function createCard(view, strings) {
  const el = h('section', { class: 'panel card', 'aria-live': 'polite', hidden: true });

  function show(node) {
    el.hidden = !node;
    if (!node) {
      return;
    }
    const near = view.model.neighbours(node);
    el.replaceChildren(
      h('div', { class: 'card-head' },
        h('div', {},
          h('p', { class: 'muted row' }, dot(node.topic.color), [node.topic.area.name, node.topic.label].filter(Boolean).join(' · ')),
          h('h2', {}, node.title)),
        h('button', { type: 'button', class: 'icon plain', 'aria-label': strings.close, onclick: () => view.select(null) }, '✕')),
    );
    if (node.url) {
      el.append(h('a', {
        class: 'primary',
        href: node.url,
        onclick: (evt) => {
          // With Ctrl, Cmd or Shift the browser opens a new tab or window by itself
          if (!evt.ctrlKey && !evt.metaKey && !evt.shiftKey) {
            evt.preventDefault();
            view.open(node);
          }
        },
      }, strings.open));
    }
    el.append(
      h('p', { class: 'muted' }, strings.links(near.length)),
      h('ul', {}, ...near.map((n) => h('li', {},
        h('button', { type: 'button', class: 'item', onclick: () => view.select(n, { center: true }) },
          dot(n.topic.color), h('span', {}, n.title))))),
    );
    el.scrollTop = 0;
  }

  return { el, show };
}
