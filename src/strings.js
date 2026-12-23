/** Everything the element writes on screen, by language. */
const en = {
  map: (n) => `3D map of ${n} items and of the links between them`,
  help: 'Arrow keys turn the map, with Shift they move it. Plus and minus zoom. Page Down and Page Up go from one item to the next, Enter opens it.',
  empty: 'Nothing to show yet.',
  failed: (reason) => `The map could not be loaded: ${reason}`,
  noTopic: 'No topic',
  search: 'Search…',
  searchLabel: 'Search the map',
  noResults: 'Nothing found',
  topics: (n) => (n === 1 ? '1 topic' : `${n} topics`),
  showAll: 'Show all',
  hideAll: 'Hide all',
  open: 'Open',
  close: 'Close',
  links: (n) => (n === 0 ? 'No visible links' : n === 1 ? '1 link' : `${n} links`),
  fullscreen: 'Full screen',
  exitFullscreen: 'Exit full screen',
  startRotation: 'Start the rotation',
  stopRotation: 'Stop the rotation',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Show the whole map',
  settings: 'Settings',
  show: 'Show',
  look: 'Look',
  forces: 'Forces',
  shuffle: 'Shuffle',
  reset: 'Reset',
  setting: {
    implicit: 'Implicit links',
    orphans: 'Items without links',
    animate: 'Animation',
    nodeSize: 'Size of the spheres',
    labels: 'Zoom needed to show the titles',
    gravity: 'Pull towards the centre',
    repel: 'Repulsion between items',
    linkStrength: 'Strength of the links',
    linkDistance: 'Length of the links',
    cluster: 'Group by topic',
  },
};

const LANGUAGES = new Map([['en', en]]);

/** Adds a language, or changes some texts of an existing one. Missing texts stay in English. */
export function registerLanguage(code, strings) {
  const key = code.toLowerCase();
  const base = LANGUAGES.get(key) ?? en;
  LANGUAGES.set(key, { ...base, ...strings, setting: { ...base.setting, ...strings.setting } });
}

/** Texts for a language tag such as "it" or "it-IT"; English when it is not available. */
export function stringsFor(tag) {
  const code = (tag || 'en').toLowerCase();
  return LANGUAGES.get(code) ?? LANGUAGES.get(code.split('-')[0]) ?? en;
}
