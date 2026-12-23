import { afterEach, describe, expect, it } from 'vitest';
import { registerLanguage } from '../src/index.js';
import { stringsFor } from '../src/strings.js';

afterEach(() => document.body.replaceChildren());

function searchBox(html) {
  document.body.innerHTML = html;
  const el = document.querySelector('topic-graph');
  el.data = { nodes: [{ id: 1 }] };
  return el.shadowRoot.querySelector('input[type=search]').placeholder;
}

describe('languages', () => {
  it('has the same texts in every language', () => {
    const shape = (s) => [Object.keys(s).sort(), Object.keys(s.setting).sort()];
    expect(shape(stringsFor('it'))).toEqual(shape(stringsFor('en')));
  });

  it('follows the element, then the page, then falls back to English', () => {
    expect(searchBox('<topic-graph lang="it"></topic-graph>')).toBe('Cerca…');
    expect(searchBox('<div lang="it-IT"><topic-graph></topic-graph></div>')).toBe('Cerca…');
    expect(searchBox('<div lang="xx"><topic-graph></topic-graph></div>')).toBe('Search…');
  });

  it('accepts new languages, even incomplete', () => {
    registerLanguage('fr', { search: 'Chercher…', setting: { animate: 'Animation (fr)' } });
    expect(stringsFor('fr-CA').search).toBe('Chercher…');
    expect(stringsFor('fr').setting).toMatchObject({ animate: 'Animation (fr)', repel: 'Repulsion between items' });
  });
});
