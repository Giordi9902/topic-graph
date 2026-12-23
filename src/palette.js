/**
 * Topic colours. Each one is as far as possible (OKLab distance) from all the ones before it and
 * reads on both a light and a dark background. Append new colours at the end: changing the order
 * repaints existing maps.
 */
export const PALETTE = [
  '#3066d8', '#a80c00', '#007e00', '#c048a2', '#e46000', '#9cc000', '#fc8aea', '#065a6c',
  '#783690', '#009096', '#907efc', '#fc9c2a', '#908a12', '#78603c', '#0cb478', '#00c0fc',
  '#f06696', '#7e6c96', '#b45454', '#0096ea', '#b4a8fc', '#ea9ca2', '#425a00', '#004eae',
  '#c09654', '#ae246c', '#844ec6', '#d272de', '#b47890', '#009c30', '#84c090', '#784254',
  '#007296', '#00aec0', '#fc785a', '#54844e', '#7e8aba', '#00725a', '#7e9c78', '#78a2ea',
];

/** Nodes without a topic. */
export const NEUTRAL = '#9ca3af';
