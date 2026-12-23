/** What the user can change from the settings panel, with its initial values. */
export function defaultSettings(reduceMotion = false) {
  return {
    implicit: false, // edges other than explicit links
    orphans: true, // nodes without links
    animate: !reduceMotion,
    rotate: !reduceMotion,
    nodeSize: 1,
    labels: 1.6, // zoom needed before the titles appear
    gravity: 0.12,
    repel: 320,
    linkStrength: 0.6,
    linkDistance: 60,
    cluster: 0.12,
  };
}

/** The known settings of "changes" with a value of the right type. */
export function validSettings(changes) {
  const known = defaultSettings();
  return Object.fromEntries(Object.entries(changes ?? {}).filter(([key, value]) => (
    key in known && typeof value === typeof known[key] && !Number.isNaN(value)
  )));
}

/** Settings saved by a previous visit; storage may be missing or blocked. */
export function loadSettings(key) {
  try {
    return validSettings(JSON.parse(localStorage.getItem(key)));
  } catch {
    return {};
  }
}

export function saveSettings(key, settings) {
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch { /* they last until the page is closed */ }
}
