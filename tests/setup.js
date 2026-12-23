/**
 * jsdom has no canvas: this context accepts every call. Painting one pixel returns the colour of
 * the last #rrggbb used, which is all colors.js needs.
 */
HTMLCanvasElement.prototype.getContext = function getContext() {
  const state = {
    canvas: this,
    measureText: (text) => ({ width: text.length * 6 }),
    createRadialGradient: () => ({ addColorStop() {} }),
    getImageData: () => {
      const n = /^#[0-9a-f]{6}$/i.test(state.fillStyle) ? parseInt(state.fillStyle.slice(1), 16) : 0;
      return { data: [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255] };
    },
  };
  return new Proxy(state, { get: (target, name) => target[name] ?? (() => {}) });
};

HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
  return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0 };
};
