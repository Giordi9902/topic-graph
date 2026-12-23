/** Legend: one button per topic, grouped by area. Each one shows or hides its nodes. */
import { dot, h } from './dom.js';

export function createLegend(view, strings, { onToggle }) {
  const { areas, topics } = view.model;
  const buttons = new Map(); // topic → button
  const areaButtons = new Map();

  const setHidden = (list, hidden) => {
    view.hideTopics(list, hidden);
    buttons.forEach((button, t) => button.setAttribute('aria-pressed', String(!t.hidden)));
    areaButtons.forEach((button, area) => {
      const shown = area.topics.filter((t) => !t.hidden).length;
      button.setAttribute('aria-pressed', shown === 0 ? 'false' : shown === area.topics.length ? 'true' : 'mixed');
    });
  };

  const topicButton = (t) => {
    const button = h('button', {
      type: 'button',
      class: 'item',
      'aria-pressed': 'true',
      onclick: () => setHidden([t], !t.hidden),
      // Pointing at a topic highlights it on the map
      onpointerenter: (evt) => evt.pointerType === 'mouse' && !t.hidden && view.hoverTopic(t),
      onpointerleave: () => view.hoverTopic(null),
    }, dot(t.color), h('span', { class: 'grow' }, t.label), h('span', { class: 'muted' }, t.nodes.length));
    buttons.set(t, button);
    return h('li', {}, button);
  };

  const areaButton = (area) => {
    const count = area.topics.reduce((sum, t) => sum + t.nodes.length, 0);
    const button = h('button', {
      type: 'button',
      class: 'item area',
      'aria-pressed': 'true',
      onclick: () => setHidden(area.topics, area.topics.some((t) => !t.hidden)),
    }, h('span', { class: 'grow' }, area.name), h('span', { class: 'muted' }, count));
    areaButtons.set(area, button);
    return button;
  };

  const el = h('div', { class: 'panel legend', role: 'group', 'aria-label': strings.topics(topics.length), hidden: true },
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'link', onclick: () => setHidden(topics, false) }, strings.showAll),
      h('button', { type: 'button', class: 'link', onclick: () => setHidden(topics, true) }, strings.hideAll)),
    ...areas.flatMap((area) => [
      area.name === null ? null : areaButton(area),
      h('ul', {}, ...area.topics.map(topicButton)),
    ]));

  const toggle = h('button', {
    type: 'button', class: 'control toggle', 'aria-expanded': 'false', onclick: () => {
      open(el.hidden);
      onToggle();
    },
  }, strings.topics(topics.length));

  function open(shown) {
    el.hidden = !shown;
    toggle.setAttribute('aria-expanded', String(shown));
  }

  return { el, toggle, open };
}
