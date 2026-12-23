/** Repulsion between the nodes, plus a push when two spheres overlap. */
const MIN_SQUARED = 25; // closer than this the repulsion stops growing
const GAP = 6; // free space between two spheres

/** What multiplies the vector between two nodes, given its squared length. */
function pairWeight(squared, reach, charge) {
  let w = charge / Math.max(squared, MIN_SQUARED);
  if (squared < reach * reach) {
    const length = Math.sqrt(squared);
    w += ((reach - length) / length) * 0.35;
  }
  return w;
}

/** Compares all the pairs. */
export function repelPairs(nodes, charge) {
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    const A = nodes[i];
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let j = i + 1; j < n; j++) {
      const B = nodes[j];
      let dx = B.x - A.x;
      let dy = B.y - A.y;
      let dz = B.z - A.z;
      let l = dx * dx + dy * dy + dz * dz;
      if (l === 0) {
        // Same spot: any direction will do, as long as it is always the same
        dx = 1e-3 * ((i % 3) + 1);
        dy = 1e-3 * ((j % 5) + 1);
        l = dx * dx + dy * dy;
      }
      const w = pairWeight(l, A.r + B.r + GAP, charge);
      dx *= w;
      dy *= w;
      dz *= w;
      ax += dx;
      ay += dy;
      az += dz;
      B.vx += dx;
      B.vy += dy;
      B.vz += dz;
    }
    A.vx -= ax;
    A.vy -= ay;
    A.vz -= az;
  }
}
