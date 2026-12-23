/**
 * Writes public/graph.json, the invented notebook shown in the demo:
 *   node demo/make-graph.mjs
 * Titles and links between topics are written by hand; the links inside a topic come from a
 * random generator with a fixed seed, so the file is always the same.
 */
import { writeFileSync } from 'node:fs';

const NOTES = {
  Nature: {
    Birds: ['Why swifts never land', 'Owls and silent flight', 'Reading a feather', 'How starlings turn together', 'Nests made of mud', 'Migration by starlight', 'A year at the feeder', 'Telling gulls apart', 'The dawn chorus', 'Eggs and camouflage'],
    Weather: ['How clouds get their names', 'Why the sky is blue', 'Reading a barometer', 'Fog in the valley', 'The life of a thunderstorm', 'Frost on the window', 'Winds with a name', 'Rainbows and angles', 'Keeping a weather diary'],
    'Night sky': ['Finding north without a compass', 'The phases of the Moon', 'A first pair of binoculars', 'Why stars twinkle', 'Meteor showers of the year', 'Saturn through a small telescope', 'Dark places to look up', 'What a light year is', 'The summer triangle', 'Jupiter and its moons', 'Drawing what you see'],
    Trees: ['Counting the rings', 'Leaves that change colour', 'Bark, tree by tree', 'How a seed travels', 'The oldest olive in the village', 'Pruning in winter', 'Roots and fungi', 'Trees that lean'],
  },
  Home: {
    Bread: ['A sourdough starter from zero', 'What gluten does', 'Kneading by hand', 'Reading the crumb', 'Steam in a home oven', 'Flours compared', 'Rye bread for beginners', 'Why salt matters', 'Baking with cold dough', 'Saving stale bread'],
    'Vegetable garden': ['Soil you can squeeze', 'Tomatoes on a balcony', 'Compost without smell', 'Sowing by the calendar', 'Friends and enemies of basil', 'Watering less, better', 'Saving your own seeds', 'Beans that climb', 'Slugs, a peace treaty'],
    'Repairs': ['A drawer that sticks', 'Sharpening a kitchen knife', 'The tap that drips', 'Glue, which one and when', 'Fixing a wobbly chair', 'Reading a wiring diagram', 'Oil or wax on wood', 'A bicycle puncture'],
    Preserves: ['Jam that sets', 'Pickles in three days', 'Drying herbs', 'Tomato sauce for the winter', 'Why jars must be boiled', 'Olives in brine', 'Labels worth writing'],
  },
  Making: {
    Photography: ['Light before the camera', 'What the aperture changes', 'Photographing the Moon', 'Portraits by a window', 'Freezing a bird in flight', 'One lens for a month', 'Black and white on purpose', 'Long exposures at dusk', 'Sorting a thousand pictures'],
    Drawing: ['Seeing before drawing', 'Perspective with one point', 'Hatching and shadows', 'A sketchbook that travels', 'Hands, again', 'Drawing trees in winter', 'Colour with three pencils', 'Copying the masters'],
    Woodworking: ['Choosing a board', 'A box with four joints', 'Saw, plane, chisel', 'A birdhouse in an afternoon', 'Measuring twice', 'A bench for the garden', 'Finishing with oil', 'Reading the grain'],
    Music: ['Tuning by ear', 'Why octaves sound alike', 'Three chords, many songs', 'Practising ten minutes a day', 'Recording at home', 'Rhythm with your hands', 'How a violin sounds', 'Writing down a melody', 'The songs of birds as scores'],
  },
};

const ACROSS = [
  ['Migration by starlight', 'Finding north without a compass'],
  ['The dawn chorus', 'The songs of birds as scores'],
  ['Freezing a bird in flight', 'Owls and silent flight'],
  ['Freezing a bird in flight', 'How starlings turn together'],
  ['A birdhouse in an afternoon', 'A year at the feeder'],
  ['A birdhouse in an afternoon', 'Nests made of mud'],
  ['Photographing the Moon', 'The phases of the Moon'],
  ['Long exposures at dusk', 'Meteor showers of the year'],
  ['Long exposures at dusk', 'Dark places to look up'],
  ['Why the sky is blue', 'Light before the camera'],
  ['Rainbows and angles', 'Colour with three pencils'],
  ['Drawing trees in winter', 'Bark, tree by tree'],
  ['Drawing what you see', 'Seeing before drawing'],
  ['Counting the rings', 'Reading the grain'],
  ['Counting the rings', 'Choosing a board'],
  ['Oil or wax on wood', 'Finishing with oil'],
  ['Sharpening a kitchen knife', 'Saw, plane, chisel'],
  ['Fixing a wobbly chair', 'A box with four joints'],
  ['A bench for the garden', 'Soil you can squeeze'],
  ['Tomatoes on a balcony', 'Tomato sauce for the winter'],
  ['Friends and enemies of basil', 'Drying herbs'],
  ['The oldest olive in the village', 'Olives in brine'],
  ['Why salt matters', 'Pickles in three days'],
  ['Sowing by the calendar', 'Keeping a weather diary'],
  ['Saving your own seeds', 'How a seed travels'],
  ['Roots and fungi', 'Compost without smell'],
  ['Frost on the window', 'Pruning in winter'],
  ['Why stars twinkle', 'Fog in the valley'],
  ['How a violin sounds', 'Choosing a board'],
  ['Labels worth writing', 'Sorting a thousand pictures'],
];

/** Small generator with a seed (mulberry32). */
function generator(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const random = generator(7);
const areas = [];
const nodes = [];
const edges = [];

Object.entries(NOTES).forEach(([name, topics]) => {
  areas.push({ name, topics: Object.keys(topics).map((t) => ({ key: slug(t), name: t })) });
  Object.entries(topics).forEach(([topic, titles]) => {
    titles.forEach((title, i) => {
      nodes.push({ id: slug(title), title, topic: slug(topic), url: `#/${slug(title)}` });
      if (i === 0) {
        return;
      }
      edges.push({ source: slug(titles[i - 1]), target: slug(title), type: 'series' });
      // One note in eight stays without links; the first ones of a topic collect more of them
      if (random() < 0.875) {
        edges.push({ source: slug(title), target: slug(titles[Math.floor(random() ** 2 * i)]) });
      }
    });
  });
});

const known = new Set(nodes.map((n) => n.id));
ACROSS.forEach((pair) => {
  const [source, target] = pair.map(slug);
  if (!known.has(source) || !known.has(target)) {
    throw new Error(`Unknown title in: ${pair.join(' / ')}`);
  }
  edges.push({ source, target });
});

const rows = (items) => items.map((item) => `    ${JSON.stringify(item)}`).join(',\n');
writeFileSync(
  new URL('../public/graph.json', import.meta.url),
  `{\n  "areas": [\n${rows(areas)}\n  ],\n  "nodes": [\n${rows(nodes)}\n  ],\n  "edges": [\n${rows(edges)}\n  ]\n}\n`,
);
console.log(`${nodes.length} notes, ${edges.length} edges`);
