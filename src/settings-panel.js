/** Settings: what to show, how it looks and the forces of the simulation. */
import { h } from './dom.js';

const RANGES = {
  look: { nodeSize: [0.5, 2, 0.1], labels: [0, 3, 0.1] },
  forces: { gravity: [0, 0.3, 0.01], repel: [20, 800, 10], linkStrength: [0, 2, 0.05], linkDistance: [20, 250, 5], cluster: [0, 1, 0.01] },
};

/** @param {{onChange: Function, onClose: Function, onReset: Function}} actions */
export function createSettingsPanel(view, strings, { onChange, onClose, onReset }) {
  const inputs = new Map();

  const checkbox = (name) => {
    const input = h('input', { type: 'checkbox', onchange: () => onChange({ [name]: input.checked }) });
    inputs.set(name, input);
    return h('label', { class: 'check' }, input, strings.setting[name]);
  };
  const range = (name, [min, max, step]) => {
    const input = h('input', { type: 'range', min, max, step, oninput: () => onChange({ [name]: Number(input.value) }) });
    inputs.set(name, input);
    return h('label', { class: 'range' }, strings.setting[name], input);
  };
  const ranges = (group) => Object.entries(RANGES[group]).map(([name, limits]) => range(name, limits));

  const el = h('section', { class: 'panel settings', 'aria-label': strings.settings, hidden: true },
    h('div', { class: 'card-head' },
      h('h2', {}, strings.settings),
      h('button', { type: 'button', class: 'icon plain', 'aria-label': strings.close, onclick: onClose }, '✕')),
    h('h3', {}, strings.show),
    // Without other types of edges the option would do nothing
    view.model.hasImplicitEdges ? checkbox('implicit') : null,
    checkbox('orphans'),
    checkbox('animate'),
    h('h3', {}, strings.look),
    ...ranges('look'),
    h('h3', {}, strings.forces),
    ...ranges('forces'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'primary grow', onclick: () => view.shuffle() }, strings.shuffle),
      h('button', { type: 'button', class: 'control grow', onclick: onReset }, strings.reset)));

  function sync() {
    inputs.forEach((input, name) => {
      const value = view.settings[name];
      if (typeof value === 'boolean') {
        input.checked = value;
      } else {
        input.value = value;
      }
    });
  }

  return { el, sync };
}
