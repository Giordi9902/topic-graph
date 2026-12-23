# topic-graph

A 3D map of linked pages, grouped and coloured by topic: the articles of a blog, the pages of a
wiki, a folder of notes. It is a Web Component written in plain JavaScript, without dependencies,
and it draws on a 2D canvas (no WebGL needed).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/map-dark.png">
  <img src="docs/map-light.png" alt="The demo: about a hundred coloured spheres joined by lines, with the names of the topics and the legend on the left">
</picture>

It comes from the [map of the articles](https://www.giorgiodifusco.it/blog/mappa) of my website.

## Features

- Force simulation in three dimensions: linked pages attract each other and each topic stays together.
- Mouse, touch and keyboard: turn, zoom, pan, drag a sphere.
- Search box, legend to show and hide topics, card with the links of the selected page.
- Real links: Ctrl+click and the context menu work on the spheres.
- Light and dark theme, with colours you can change from CSS.
- English and Italian, and you can register other languages.
- With "reduce motion" on in the system, the map does not move by itself.
- Barnes–Hut approximation for the maps with many nodes.
- 18 kB gzipped.

## Try it

```bash
npm install
npm run dev     # demo on http://localhost:5173
npm test
```

## Use it in a page

`npm run build:lib` writes two files in `dist-lib/`: `topic-graph.js` (ES module) and
`topic-graph.iife.js` (classic script). Copy one of them to your site:

```html
<script src="topic-graph.iife.js"></script>

<topic-graph src="graph.json"></topic-graph>
```

The data can also be written inside the element:

```html
<topic-graph>
  <script type="application/json">
    {
      "nodes": [
        { "id": 1, "title": "Bread", "topic": "Kitchen", "url": "/bread" },
        { "id": 2, "title": "Flours", "topic": "Kitchen", "url": "/flours" }
      ],
      "edges": [{ "source": 1, "target": 2 }]
    }
  </script>
</topic-graph>
```

or assigned from JavaScript with `element.data = { nodes, edges }`. All the fields are in
[docs/format.md](docs/format.md).

### From a folder of Markdown files

An example script reads the titles, the folders and the links between the files, `[[wiki links]]` included:

```bash
node examples/markdown/build-graph.mjs path/to/notes graph.json /notes/
```

## Attributes

| Attribute | |
| --- | --- |
| `src` | Address of the JSON file. |
| `lang` | Language of the interface. Without it the map uses the `lang` of the page around it. |
| `theme` | `light` or `dark`. Without it the map follows the system. |
| `storage-key` | Remembers the settings of the user in `localStorage` under this name. |
| `fullscreen` | The map covers the whole window. |

## Properties and methods

| | |
| --- | --- |
| `data` | The graph. Assigning it draws the map again. |
| `settings` | Current settings. Assign only the ones to change: `map.settings = { repel: 200, rotate: false }`. The names and initial values are in [src/settings.js](src/settings.js). |
| `fullscreen` | Same as the attribute. |
| `select(id)` | Selects a node and brings it to the centre; `null` deselects. |
| `fit()` | Frames the whole map. |
| `refreshTheme()` | Reads the colours again, after a change of the CSS variables made by the page. |

## Events

| Event | `event.detail` |
| --- | --- |
| `graph-load` | `{ nodes, edges }`: how many there are. |
| `graph-error` | `{ error }`: the file is missing or the data is wrong. |
| `node-select` | `{ node }`: the node as written in the data, or `null`. |
| `node-open` | `{ node }`. Call `preventDefault()` to stop the page from opening. |

```js
document.querySelector('topic-graph').addEventListener('node-open', (event) => {
  event.preventDefault();
  showPreview(event.detail.node);
});
```

## Style

The element is 480px tall unless your CSS says otherwise. Its colours are variables:

```css
topic-graph {
  height: 70vh;
  border-radius: 16px;
  font-family: inherit;
  --tg-background: #fffaf0;
  --tg-accent: #b45309;
}
```

The others are `--tg-text`, `--tg-text-strong`, `--tg-muted`, `--tg-border`, `--tg-hover`, `--tg-line`,
`--tg-on-accent` and `--tg-radius`.

## Languages

```js
import { registerLanguage } from './topic-graph.js';

registerLanguage('fr', { search: 'Chercher…', topics: (n) => `${n} sujets` });
```

The texts are listed in [src/strings.js](src/strings.js). The missing ones stay in English. Register
the language before the map loads its data. With the classic script the function is `TopicGraph.registerLanguage`.

## Limits

Up to 500 nodes the simulation compares every pair. From there on it uses the
[Barnes–Hut algorithm](https://en.wikipedia.org/wiki/Barnes%E2%80%93Hut_simulation): the nodes go into an octree,
and a distant group counts as a single node placed in its centre of mass. The forces differ from the exact
ones by about 6%, while spheres that overlap are always compared one by one. The code is in
[src/repulsion.js](src/repulsion.js).

On a desktop PC one step takes about 0.7 ms with 500 nodes, 2 ms with 1,000, 5 ms with 2,000 and 15 ms with
5,000, plus the time to draw them.

## License

[MIT](LICENSE) © Giorgio Di Fusco
