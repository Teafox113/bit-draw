import {protectionMask} from './sampling.js';
import {validateProtection} from './pixel-finish.js';

// Alpha connectivity, independent of palette colors. Diagonal strands stay joined.
export function cleanIslands(p, pixels, options = {}) {
  const {maxArea = 4, keepDistance = 1, protect = p.metadata?.extensions?.detailProtection?.regions ?? []} = options;
  if (!Number.isInteger(maxArea) || maxArea < 1 || maxArea > 64 ||
      !Number.isInteger(keepDistance) || keepDistance < 0 || keepDistance > 16) {
    throw Error('離散碎點面積需 1–64 px，保留距離需 0–16 px');
  }
  if (options.region !== undefined) throw Error('離散碎點清理使用整個目前圖層，不接受 region');
  if (options.protect === undefined) validateProtection(p);
  const w = p.width, h = p.height, n = w * h, protectedMask = protectionMask(protect, w, h);
  const labels = new Int32Array(n).fill(-1), queue = new Int32Array(n), components = [];
  const visitNeighbors = (i, visit) => {
    const x = i % w, y = Math.floor(i / w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
      visit(i + dy * w + dx);
    }
  };
  let largest = 0;
  for (let i = 0; i < n; i++) {
    if (!pixels[i * 4 + 3] || labels[i] >= 0) continue;
    const id = components.length; let head = 0, tail = 1, protectedPart = false;
    queue[0] = i; labels[i] = id;
    while (head < tail) {
      const at = queue[head++]; protectedPart ||= !!protectedMask[at];
      visitNeighbors(at, j => { if (pixels[j * 4 + 3] && labels[j] < 0) { labels[j] = id; queue[tail++] = j; } });
    }
    components.push({area: tail, protected: protectedPart, near: false}); largest = Math.max(largest, tail);
  }
  // All largest ties, substantial components and protected components are anchors.
  // Candidates never anchor each other, so a chain of specks cannot bridge a gap.
  const anchors = components.map(c => c.area === largest || c.area > maxArea || c.protected);
  const distance = new Int16Array(n).fill(-1); let head = 0, tail = 0;
  for (let i = 0; i < n; i++) if (labels[i] >= 0 && anchors[labels[i]]) { distance[i] = 0; queue[tail++] = i; }
  // keepDistance counts empty cells between components (Chebyshev / 8-neighbor).
  while (head < tail) {
    const at = queue[head++]; if (distance[at] >= keepDistance + 1) continue;
    visitNeighbors(at, j => { if (distance[j] < 0) { distance[j] = distance[at] + 1; queue[tail++] = j; } });
  }
  for (let i = 0; i < n; i++) if (labels[i] >= 0 && distance[i] >= 0) components[labels[i]].near = true;
  const removed = components.map((c, i) => !anchors[i] && !c.near);
  let removedPixels = 0, minX = w, minY = h, maxX = -1, maxY = -1;
  for (let i = 0; i < n; i++) if (labels[i] >= 0 && removed[labels[i]]) {
    pixels.fill(0, i * 4, i * 4 + 4); removedPixels++;
    minX = Math.min(minX, i % w); maxX = Math.max(maxX, i % w);
    minY = Math.min(minY, Math.floor(i / w)); maxY = Math.max(maxY, Math.floor(i / w));
  }
  return {components: components.length, removedComponents: removed.filter(Boolean).length, removedPixels,
    protectedComponents: components.filter(c => c.protected).length,
    keptNearby: components.filter((c, i) => !anchors[i] && c.near).length,
    maxArea, keepDistance, bounds: removedPixels ? {x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1} : null};
}
