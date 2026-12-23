import { defineConfig } from 'vite';

// `vite build` builds the demo site (dist/), `vite build --mode lib` the
// embeddable library (dist-lib/) as an ES module and a classic script.
export default defineConfig(({ mode }) => {
  if (mode === 'lib') {
    return {
      publicDir: false,
      build: {
        outDir: 'dist-lib',
        lib: {
          entry: 'src/index.js',
          name: 'TopicGraph',
          formats: ['es', 'iife'],
          fileName: (format) => (format === 'es' ? 'topic-graph.js' : 'topic-graph.iife.js'),
        },
      },
    };
  }
  return {
    base: './',
    test: {
      environment: 'jsdom',
      setupFiles: ['tests/setup.js'],
    },
  };
});
