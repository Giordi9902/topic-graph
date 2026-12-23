#!/usr/bin/env node
/**
 * Builds the data of a map from a folder of Markdown files linked to each other:
 *
 *   node examples/markdown/build-graph.mjs <folder> <output.json> [url prefix]
 *
 * - title: "title" in the front matter, otherwise the first "# heading", otherwise the file name
 * - topic: "topic" in the front matter, otherwise the first folder
 * - links: [text](other-note.md) and [[other-note]]
 * - url: prefix + path without ".md"
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** "key: value" lines between two "---" at the top of the file. */
function frontMatter(text) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  const fields = {};
  (block?.[1] ?? '').split(/\r?\n/).forEach((line) => {
    const pair = /^(\w+):\s*(.+?)\s*$/.exec(line);
    if (pair) {
      fields[pair[1]] = pair[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  });
  return { fields, body: block ? text.slice(block[0].length) : text };
}

/** Links written inside code are examples, not links. */
function withoutCode(text) {
  return text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '');
}

function decode(target) {
  try {
    return decodeURIComponent(target);
  } catch {
    return target;
  }
}

export function buildGraph(folder, prefix = '') {
  const files = readdirSync(folder, { recursive: true })
    .map((file) => file.split(sep).join('/'))
    .filter((file) => file.endsWith('.md'))
    .sort();
  const known = new Set(files);
  const byName = new Map(files.map((file) => [basename(file, '.md').toLowerCase(), file]));
  const nodes = [];
  const edges = [];

  files.forEach((file) => {
    const { fields, body } = frontMatter(readFileSync(join(folder, file), 'utf8'));
    const text = withoutCode(body);
    const id = file.slice(0, -3);
    const node = {
      id,
      title: fields.title ?? /^#\s+(.+?)\s*#*\s*$/m.exec(text)?.[1] ?? basename(id),
      url: prefix + id.split('/').map(encodeURIComponent).join('/'),
    };
    const topic = fields.topic ?? (file.includes('/') ? file.split('/')[0] : undefined);
    if (topic) {
      node.topic = topic;
    }
    if (fields.date) {
      node.date = fields.date;
    }
    nodes.push(node);

    const targets = new Set();
    for (const [, target] of text.matchAll(/(?<!!)\[[^\]]*\]\(<?([^)\s>#]+\.md)(?:#[^)\s>]*)?>?(?:\s+"[^"]*")?\)/g)) {
      targets.add(normalize(join(dirname(file), decode(target))).split(sep).join('/'));
    }
    for (const [, target] of text.matchAll(/(?<!!)\[\[([^\]|#]+)[^\]]*\]\]/g)) {
      targets.add(byName.get(basename(target.trim(), '.md').toLowerCase()));
    }
    targets.delete(file);
    targets.forEach((target) => {
      if (known.has(target)) {
        edges.push({ source: id, target: target.slice(0, -3) });
      }
    });
  });
  return { nodes, edges };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [folder, output, prefix] = process.argv.slice(2);
  if (!folder || !output) {
    console.error('Usage: build-graph.mjs <folder> <output.json> [url prefix]');
    process.exit(1);
  }
  const graph = buildGraph(folder, prefix);
  writeFileSync(output, `${JSON.stringify(graph, null, 2)}\n`);
  console.log(`${graph.nodes.length} notes and ${graph.edges.length} links written to ${output}`);
}
