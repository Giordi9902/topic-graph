/** Search box: highlights the matching nodes on the map and lists the first ones. */
import { dot, h } from './dom.js';

const MAX_RESULTS = 8;

export function createSearch(view, strings) {
  const results = h('ul', { class: 'panel results', hidden: true });
  const input = h('input', { type: 'search', class: 'control', placeholder: strings.search, 'aria-label': strings.searchLabel, autocomplete: 'off' });
  const el = h('div', { class: 'search' }, input, results);
  const buttons = () => [...results.querySelectorAll('button')];

  const close = () => { results.hidden = true; };

  function pick(node) {
    close();
    input.value = '';
    view.highlight(null);
    view.select(node, { center: true });
    view.canvas.focus({ preventScroll: true });
  }

  function update() {
    if (!input.value.trim()) {
      view.highlight(null);
      close();
      return;
    }
    const found = view.model.search(input.value);
    view.highlight(found);
    results.replaceChildren(...(found.length
      ? found.slice(0, MAX_RESULTS).map((n) => h('li', {},
        h('button', { type: 'button', class: 'item', onclick: () => pick(n) }, dot(n.topic.color), h('span', {}, n.title))))
      : [h('li', { class: 'muted none', role: 'status' }, strings.noResults)]));
    results.hidden = false;
  }

  input.oninput = update;
  el.onkeydown = (evt) => {
    const list = buttons();
    const at = list.indexOf(evt.target);
    if (evt.key === 'Enter' && evt.target === input) {
      list[0]?.click();
    } else if (evt.key === 'ArrowDown') {
      (list[at + 1] ?? list[at])?.focus();
    } else if (evt.key === 'ArrowUp' && at >= 0) {
      (list[at - 1] ?? input).focus();
    } else {
      return;
    }
    evt.preventDefault();
  };

  /** Returns true if there was something to close. */
  function dismiss() {
    const wasOpen = !results.hidden;
    close();
    return wasOpen;
  }

  return { el, dismiss };
}
