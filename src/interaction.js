/**
 * Mouse, pen, fingers and keyboard. Dragging the background turns the map, dragging a sphere
 * moves it, Shift + drag or two fingers pan. The first click on a node selects it, the second
 * opens it.
 */
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * The node under the pointer: the nearest to the viewer among the ones touched, otherwise the
 * closest to the pointer within the margin (wider for fingers).
 */
export function nodeAt(view, p, margin) {
  const { selected } = view;
  // The selected sphere is drawn over the others even when it is behind them
  if (selected?.scale && Math.hypot(p.x - selected.sx, p.y - selected.sy) <= Math.max(selected.sr + 3, 12)) {
    return selected;
  }
  let best = null;
  let close = null;
  let closeDistance = margin;
  view.model.active.forEach((n) => {
    if (!n.scale || n.fade < 0.5) {
      return;
    }
    const d = Math.hypot(p.x - n.sx, p.y - n.sy) - n.sr;
    if (d <= 0) {
      if (!best || n.depth < best.depth) {
        best = n;
      }
    } else if (d < closeDistance) {
      close = n;
      closeDistance = d;
    }
  });
  return best || close;
}

/** @param {AbortSignal} signal removes all the listeners */
export function addInteraction(view, signal) {
  const { host, canvas } = view;
  const pointers = new Map();
  let drag = null;
  let pinch = null;
  let click = null; // what to do with the click that follows the release: 'block' or 'open'
  let lastTap = { t: 0, x: 0, y: 0 };

  const local = (evt) => {
    const box = host.getBoundingClientRect();
    return { x: evt.clientX - box.left, y: evt.clientY - box.top };
  };
  const setCursor = (cursor) => { host.style.cursor = cursor; };
  const restCursor = () => setCursor(view.hovered ? 'pointer' : '');
  const pinchState = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const setDrag = (value) => {
    drag = value;
    view.dragging = Boolean(value);
  };
  const releaseNode = () => {
    if (drag?.node?.pinned) {
      drag.node.pinned = false;
      view.simulation.alphaTarget = 0;
      view.reheat(0.15);
    }
  };

  function down(evt) {
    if (evt.pointerType === 'mouse' && evt.button !== 0) {
      return;
    }
    const p = local(evt);
    pointers.set(evt.pointerId, p);
    view.busy = true;
    view.touched();
    if (pointers.size === 2) {
      // Second finger: from now on it is a pinch
      releaseNode();
      setDrag(null);
      pinch = pinchState();
      click = 'block';
    } else if (pointers.size === 1) {
      setDrag({
        node: nodeAt(view, p, evt.pointerType === 'mouse' ? 4 : 16),
        pan: evt.shiftKey,
        start: p,
        last: p,
        moved: false,
        threshold: evt.pointerType === 'mouse' ? 4 : 8,
      });
      click = null;
    }
  }

  function move(evt) {
    const p = local(evt);
    if (!pointers.has(evt.pointerId)) {
      if (evt.pointerType === 'mouse') {
        view.hover(nodeAt(view, p, 4));
        restCursor();
      }
      return;
    }
    pointers.set(evt.pointerId, p);
    view.touched();
    if (pinch && pointers.size >= 2) {
      const now = pinchState();
      view.pan(now.x - pinch.x, now.y - pinch.y);
      view.zoom(now.d / pinch.d, now.x, now.y);
      pinch = now;
    } else if (drag) {
      if (!drag.moved) {
        if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) < drag.threshold) {
          return;
        }
        startDragging(evt.pointerId);
      }
      dragTo(p);
    }
  }

  function startDragging(pointerId) {
    drag.moved = true;
    // Only now: a pointer captured on press would keep the click away from the link
    try {
      host.setPointerCapture(pointerId);
    } catch { /* already released */ }
    setCursor('grabbing');
    if (drag.node && !drag.pan) {
      view.autoFit = false;
      drag.node.pinned = true;
      // The rest of the graph adapts while a node is dragged
      view.simulation.alphaTarget = 0.3;
      view.reheat(0.3);
    }
  }

  function dragTo(p) {
    const dx = p.x - drag.last.x;
    const dy = p.y - drag.last.y;
    if (drag.pan) {
      view.pan(dx, dy);
    } else if (drag.node) {
      // The sphere moves in the plane of the screen, at its own depth
      const d = view.camera.planeDelta(dx, dy, drag.node.depth);
      drag.node.x += d.x;
      drag.node.y += d.y;
      drag.node.z += d.z;
      view.schedule();
    } else {
      view.rotate(dx, dy);
    }
    drag.last = p;
  }

  function up(evt) {
    if (!pointers.delete(evt.pointerId)) {
      return;
    }
    view.busy = pointers.size > 0;
    view.touched();
    if (pinch) {
      if (pointers.size < 2) {
        pinch = null;
        // The finger left on the map keeps turning it, without jumps
        const [last] = pointers.values();
        setDrag(last ? { node: null, pan: false, last, moved: true } : null);
      }
      return;
    }
    if (!drag) {
      return;
    }
    releaseNode();
    const { node, moved } = drag;
    setDrag(null);
    restCursor();
    if (moved) {
      click = 'block';
    } else if (evt.type !== 'pointercancel') {
      tap(evt, node);
    }
  }

  function tap(evt, node) {
    if (node) {
      // Ctrl, Cmd or Shift + click: the browser opens the link in a new tab or window
      const modified = evt.ctrlKey || evt.metaKey || evt.shiftKey;
      if (view.selected === node || modified) {
        click = modified ? null : 'open';
      } else {
        click = 'block';
        view.select(node);
        view.reveal(node);
      }
      return;
    }
    // On the background: a tap closes the card, a double tap zooms
    click = 'block';
    const p = local(evt);
    const now = performance.now();
    if (now - lastTap.t < 300 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 30) {
      view.zoom(1.8, p.x, p.y);
      lastTap.t = 0;
    } else {
      lastTap = { t: now, ...p };
      if (view.selected) {
        view.select(null);
      }
    }
  }

  function wheel(evt) {
    evt.preventDefault();
    view.touched();
    const p = local(evt);
    const delta = evt.deltaMode === 1 ? evt.deltaY * 16 : evt.deltaY;
    // The spheres slide under the pointer: the hovered one is found again at the next move
    view.hover(null);
    // A pinch on the touchpad arrives with ctrlKey and smaller deltas
    view.zoom(Math.exp(-delta * (evt.ctrlKey ? 0.01 : 0.0015)), p.x, p.y);
  }

  function key(evt) {
    if (evt.ctrlKey || evt.metaKey || evt.altKey) {
      return;
    }
    const arrow = ARROWS[evt.key];
    if (arrow) {
      view[evt.shiftKey ? 'pan' : 'rotate'](arrow[0] * 25, arrow[1] * 25);
    } else if (evt.key === '+' || evt.key === '=') {
      view.zoom(1.2);
    } else if (evt.key === '-') {
      view.zoom(1 / 1.2);
    } else if (evt.key === 'PageDown') {
      view.step(1);
    } else if (evt.key === 'PageUp') {
      view.step(-1);
    } else if (evt.key === 'Enter' && view.selected) {
      view.open(view.selected);
    } else {
      return;
    }
    evt.preventDefault();
    view.touched();
  }

  const on = (target, name, handler, options) => target.addEventListener(name, handler, { signal, ...options });
  on(host, 'pointerdown', down);
  on(host, 'pointermove', move);
  // On the window: the button may be released outside the map before the drag starts
  on(window, 'pointerup', up);
  on(window, 'pointercancel', up);
  on(host, 'pointerleave', (evt) => {
    if (evt.pointerType === 'mouse' && !drag) {
      view.hover(null);
    }
  });
  // The link over the sphere follows only a clean click: not after a drag nor at the first tap
  on(host, 'click', (evt) => {
    const action = click;
    click = null;
    if (action) {
      evt.preventDefault();
    }
    if (action === 'open' && view.selected) {
      view.open(view.selected);
    }
  }, { capture: true });
  on(host, 'wheel', wheel, { passive: false });
  // Dragging the link natively would get in the way of dragging the node
  on(host, 'dragstart', (evt) => evt.preventDefault());
  on(canvas, 'keydown', key);
  canvas.tabIndex = 0;
}
