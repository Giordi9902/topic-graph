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

const it = {
  map: (n) => `Mappa 3D di ${n} elementi e dei collegamenti tra loro`,
  help: 'Le frecce ruotano la mappa, con Maiusc la spostano. Più e meno cambiano lo zoom. Pag giù e Pag su passano da un elemento all’altro, Invio lo apre.',
  empty: 'Per ora non c’è nulla da mostrare.',
  failed: (reason) => `Impossibile caricare la mappa: ${reason}`,
  noTopic: 'Senza argomento',
  search: 'Cerca…',
  searchLabel: 'Cerca nella mappa',
  noResults: 'Nessun risultato',
  topics: (n) => (n === 1 ? '1 argomento' : `${n} argomenti`),
  showAll: 'Mostra tutti',
  hideAll: 'Nascondi tutti',
  open: 'Apri',
  close: 'Chiudi',
  links: (n) => (n === 0 ? 'Nessun collegamento visibile' : n === 1 ? '1 collegamento' : `${n} collegamenti`),
  fullscreen: 'Schermo intero',
  exitFullscreen: 'Esci dallo schermo intero',
  startRotation: 'Avvia la rotazione',
  stopRotation: 'Ferma la rotazione',
  zoomIn: 'Ingrandisci',
  zoomOut: 'Riduci',
  fit: 'Inquadra tutta la mappa',
  settings: 'Impostazioni',
  show: 'Mostra',
  look: 'Aspetto',
  forces: 'Forze',
  shuffle: 'Riorganizza',
  reset: 'Valori iniziali',
  setting: {
    implicit: 'Collegamenti impliciti',
    orphans: 'Elementi senza collegamenti',
    animate: 'Animazione',
    nodeSize: 'Dimensione delle sfere',
    labels: 'Zoom necessario per vedere i titoli',
    gravity: 'Attrazione verso il centro',
    repel: 'Repulsione tra gli elementi',
    linkStrength: 'Forza dei collegamenti',
    linkDistance: 'Lunghezza dei collegamenti',
    cluster: 'Raggruppa per argomento',
  },
};

const LANGUAGES = new Map([['en', en], ['it', it]]);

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
