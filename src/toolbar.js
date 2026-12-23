/** Buttons on the right: full screen, rotation, settings, zoom. */
import { h, icon } from './dom.js';

const ICONS = {
  expand: ['M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'],
  collapse: ['M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'],
  pause: ['M9 5v14M15 5v14'],
  play: ['M7 5l12 7-12 7z'],
  settings: ['M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12', 'M14 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
  fit: ['M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M12 2v3M12 19v3M2 12h3M19 12h3'],
};

function button(name, label, onclick) {
  const el = h('button', { type: 'button', class: 'control icon', onclick });
  setButton(el, name, label);
  return el;
}

function setButton(el, name, label) {
  el.replaceChildren(icon(ICONS[name]));
  el.setAttribute('aria-label', label);
  el.title = label;
}

export function createToolbar(view, strings, { onFullscreen, onRotate, onSettings }) {
  const fullscreen = button('expand', strings.fullscreen, onFullscreen);
  const rotate = button('pause', strings.stopRotation, onRotate);
  const settings = button('settings', strings.settings, onSettings);
  settings.setAttribute('aria-expanded', 'false');
  const el = h('div', { class: 'toolbar' }, fullscreen, rotate, settings,
    h('div', { class: 'group' },
      button('plus', strings.zoomIn, () => view.zoom(1.4)),
      button('minus', strings.zoomOut, () => view.zoom(1 / 1.4)),
      button('fit', strings.fit, () => view.fit())));

  /** Brings the buttons in line with the state of the map. */
  function sync({ isFullscreen, settingsOpen }) {
    const turning = view.settings.rotate && view.settings.animate;
    setButton(rotate, turning ? 'pause' : 'play', turning ? strings.stopRotation : strings.startRotation);
    setButton(fullscreen, isFullscreen ? 'collapse' : 'expand', isFullscreen ? strings.exitFullscreen : strings.fullscreen);
    settings.setAttribute('aria-expanded', String(settingsOpen));
  }

  return { el, sync };
}
