# Data format

The map reads one JSON object. Only `nodes` is required.

```json
{
  "areas": [
    {
      "name": "Nature",
      "topics": [
        { "key": "birds", "name": "Birds" },
        { "key": "trees", "name": "Trees", "color": "#007e00" }
      ]
    }
  ],
  "nodes": [
    { "id": 1, "title": "Why swifts never land", "topic": "birds", "url": "/swifts", "date": "2026-01-10" },
    { "id": 2, "title": "Counting the rings", "topic": "trees", "url": "/rings" }
  ],
  "edges": [
    { "source": 1, "target": 2 },
    { "source": 1, "target": 2, "type": "series" }
  ]
}
```

## `nodes`

| Field | |
| --- | --- |
| `id` | Required and unique. Numbers and strings are compared as text, so `1` and `"1"` are the same id. |
| `title` | Text of the label. Without it the map shows the `id`. |
| `topic` | `key` of a topic. A topic that is not declared is created, with its key as the name. Without it the node goes under "No topic", in grey. |
| `url` | Page to open. `javascript:`, `data:` and `vbscript:` addresses are ignored. |
| `date` | Sorts the nodes of a topic for the Page Up and Page Down keys. Any text that sorts correctly works, such as `2026-01-10`. |

You can add other fields: the events give back the node exactly as it was in the data.

## `areas` and `topics`

Areas group the topics in the legend. If you do not need them, put a `topics` array next to `nodes`,
or leave both out and let the map collect the topics from the nodes.

| Field of a topic | |
| --- | --- |
| `key` | What the nodes write in `topic`. Without it the `name` is used. |
| `name` | Text shown on the map and in the legend. |
| `color` | Any CSS colour. Topics without one take the first free colours of a palette of 40, in order. |

Areas and topics without nodes are left out of the legend.

## `edges`

| Field | |
| --- | --- |
| `source`, `target` | Ids of two nodes. |
| `type` | `"link"` (the default) is an explicit link. Any other value is an *implicit* one, for example two articles in the same series. |

Implicit edges are dashed and hidden until the user turns them on in the settings. The size of a
sphere depends on its explicit links only.

Between two nodes there is a single edge, whatever its direction, and an explicit link wins over
the implicit ones. Edges to missing nodes are skipped, so a link to a page not published yet is not an error.
