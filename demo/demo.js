import '../src/index.js';

const graph = document.querySelector('topic-graph');
const toast = document.querySelector('#toast');
let timer = 0;

document.querySelector('#lang').addEventListener('change', (evt) => {
  graph.lang = evt.target.value;
});

document.querySelector('#theme').addEventListener('change', (evt) => {
  const theme = evt.target.value;
  document.documentElement.dataset.theme = theme;
  graph.setAttribute('theme', theme);
});

// The notes do not exist: instead of following the link, say which one would open
graph.addEventListener('node-open', (evt) => {
  evt.preventDefault();
  toast.textContent = `Here the page would open: “${evt.detail.node.title}”`;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.hidden = true; }, 3000);
});
