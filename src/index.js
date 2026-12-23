/** Library entry point: importing it registers the <topic-graph> element. */
import { define } from './element.js';

export { TopicGraph, define } from './element.js';
export { GraphDataError, GraphModel } from './model.js';
export { PALETTE } from './palette.js';
export { registerLanguage } from './strings.js';

define();
