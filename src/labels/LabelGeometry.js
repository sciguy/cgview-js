//////////////////////////////////////////////////////////////////////////////
// LabelGeometry
//////////////////////////////////////////////////////////////////////////////

/**
 * CGView.js – Interactive Circular Genome Viewer
 * Copyright © 2016–2026 Jason R. Grant
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// Shared geometry for clipping visible ranges, reserving space for map
// overlays and checking label and leader line collisions.

const EPSILON = 1e-7;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const TAU = Math.PI * 2;

/**
 * Compare two snapshots of reserved text rectangles in display order.
 * @param {Object[]} first - Screen rectangles with x, y, width and height.
 * @param {Object[]} second - Previously reserved rectangles.
 * @returns {Boolean} Whether the bounds match. No side effects.
 */
export function sameLabelBounds(first, second) {
  return first.length === second.length && first.every((r, i) =>
    r.x === second[i].x && r.y === second[i].y && r.width === second[i].width && r.height === second[i].height);
}

/**
 * Measure the visible legend and captions for label placement in this viewport.
 * @param {Viewer} viewer - Viewer owning the overlays.
 * @param {Number} [padding=0] - Clearance to include around each box in pixels.
 * @returns {Object[]} Screen rectangles. Refreshes the overlay box positions.
 */
export function labelOverlayBounds(viewer, padding = 0) {
  const rectangles = [];
  for (const overlay of [viewer.legend, ...viewer.captions()]) {
    if (!overlay?.visible || !overlay.box) { continue; }
    overlay.box.refresh(true);
    const {x, y, width, height} = overlay.box;
    if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
      rectangles.push({x: x - padding, y: y - padding, width: width + 2 * padding, height: height + 2 * padding});
    }
  }
  return rectangles;
}

/**
 * Intersect label paths with the viewport, keeping disjoint visible arcs separate.
 * @param {number[][]} ranges - Ordered endpoints in screen x or unwrapped clockwise radians, at most one turn per range.
 * @param {Object} map - Projection with circular, x, y, radius, width and height in pixels.
 * @returns {number[][]} Visible intervals in the input coordinates. No side effects.
 */
export function clipLabelRanges(ranges, map) {
  if (!map.circular) {
    return map.y < 0 || map.y > map.height ? [] : ranges.map(([a, b]) => [Math.max(0, a), Math.min(map.width, b)])
      .filter(([a, b]) => a <= b);
  }
  if (map.x - map.radius >= 0 && map.x + map.radius <= map.width &&
      map.y - map.radius >= 0 && map.y + map.radius <= map.height) { return ranges; }
  const angles = [];
  for (const x of [0, map.width]) {
    const ratio = (x - map.x) / map.radius;
    if (Math.abs(ratio) <= 1) { const a = Math.acos(ratio); angles.push(a, -a); }
  }
  for (const y of [0, map.height]) {
    const ratio = (y - map.y) / map.radius;
    if (Math.abs(ratio) <= 1) { const a = Math.asin(ratio); angles.push(a, Math.PI - a); }
  }
  const inside = a => {
    const x = map.x + map.radius * Math.cos(a), y = map.y + map.radius * Math.sin(a);
    return x >= -1e-6 && x <= map.width + 1e-6 && y >= -1e-6 && y <= map.height + 1e-6;
  };
  const clipped = [];
  for (const [start, stop] of ranges) {
    if (start === stop) { if (inside(start)) { clipped.push([start, stop]); } continue; }
    const cuts = [start, stop];
    for (const angle of angles) {
      const a = angle + Math.ceil((start - angle) / TAU) * TAU;
      if (a > start && a < stop) { cuts.push(a); }
    }
    cuts.sort((a, b) => a - b);
    let previous;
    for (let i = 1; i < cuts.length; i++) {
      const lo = cuts[i - 1], hi = cuts[i];
      if (hi <= lo || !inside((lo + hi) / 2)) { continue; }
      if (previous && previous[1] === lo) {
        previous[1] = hi;
      } else {
        previous = [lo, hi];
        clipped.push(previous);
      }
    }
  }
  return clipped;
}

/**
 * Test closed segments, including touching and collinear overlap. No side effects.
 * @param {Object} a - First segment start {x, y}.
 * @param {Object} b - First segment end.
 * @param {Object} c - Second segment start.
 * @param {Object} d - Second segment end.
 * @returns {Boolean} Whether the segments meet.
 */
export function segmentsIntersect(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const on = (p, q, r) => r.x >= Math.min(p.x, q.x) - EPSILON && r.x <= Math.max(p.x, q.x) + EPSILON &&
    r.y >= Math.min(p.y, q.y) - EPSILON && r.y <= Math.max(p.y, q.y) + EPSILON;
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > EPSILON && abD < -EPSILON) || (abC < -EPSILON && abD > EPSILON)) &&
    ((cdA > EPSILON && cdB < -EPSILON) || (cdA < -EPSILON && cdB > EPSILON))) { return true; }
  return (Math.abs(abC) <= EPSILON && on(a, b, c)) || (Math.abs(abD) <= EPSILON && on(a, b, d)) ||
    (Math.abs(cdA) <= EPSILON && on(c, d, a)) || (Math.abs(cdB) <= EPSILON && on(c, d, b));
}

/**
 * Test whether a closed segment meets a rectangle in the same coordinate system.
 * @param {Object} a - Segment start {x, y}.
 * @param {Object} b - Segment end {x, y}.
 * @param {Object} rect - Rectangle with x, y, width and height.
 * @param {Number} [padding=0] - Clearance around each edge in pixels.
 * @returns {Boolean} Whether the segment touches or enters the padded rectangle.
 * @private
 */
export function segmentIntersectsRect(a, b, rect, padding = 0) {
  const x = rect.x - padding, y = rect.y - padding;
  const right = rect.x + rect.width + padding, bottom = rect.y + rect.height + padding;
  if (Math.max(a.x, b.x) < x || Math.min(a.x, b.x) > right ||
    Math.max(a.y, b.y) < y || Math.min(a.y, b.y) > bottom) { return false; }
  const corners = [{x, y}, {x: right, y}, {x: right, y: bottom}, {x, y: bottom}];
  return (a.x >= x && a.x <= right && a.y >= y && a.y <= bottom) ||
    corners.some((c, i) => segmentsIntersect(a, b, c, corners[(i + 1) % 4]));
}

function pointSegmentDistanceSquared(point, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)) : 0;
  return (point.x - a.x - t * dx) ** 2 + (point.y - a.y - t * dy) ** 2;
}

/**
 * Check whether two segments intersect or leave less than the required gap.
 * Equality is allowed, with a small tolerance for floating-point coordinates.
 * No side effects. Used for visible leader clearance, independently of text.
 * @param {Object} a - First segment start {x, y}.
 * @param {Object} b - First segment end.
 * @param {Object} c - Second segment start.
 * @param {Object} d - Second segment end.
 * @param {Number} gap - Minimum separation in canvas pixels (nonnegative).
 * @returns {Boolean} Whether the segments intersect or are too close.
 */
export function segmentsTooClose(a, b, c, d, gap) {
  const padding = gap + EPSILON;
  if (Math.max(a.x, b.x) + padding < Math.min(c.x, d.x) || Math.max(c.x, d.x) + padding < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) + padding < Math.min(c.y, d.y) || Math.max(c.y, d.y) + padding < Math.min(a.y, b.y)) { return false; }
  if (segmentsIntersect(a, b, c, d)) { return true; }
  const minimumSquared = Math.max(0, gap - EPSILON) ** 2;
  return pointSegmentDistanceSquared(a, c, d) < minimumSquared || pointSegmentDistanceSquared(b, c, d) < minimumSquared ||
    pointSegmentDistanceSquared(c, a, b) < minimumSquared || pointSegmentDistanceSquared(d, a, b) < minimumSquared;
}

/**
 * Resolve text spacing for a pair of projected labels. No side effects.
 * @param {Object} a - First label, with an optional contigId snapshot.
 * @param {Object} b - Second label, with an optional contigId snapshot.
 * @param {Object} options - gap and optional contigSpacing, in pixels.
 * @returns {Number} Inter-contig spacing for distinct known contigs, otherwise gap.
 */
export function labelGap(a, b, options) {
  return a?.contigId != null && b?.contigId != null && a.contigId !== b.contigId ?
    options.contigSpacing ?? options.gap : options.gap;
}

/**
 * Minimum squared-displacement packing of a fixed ordered sequence on a line.
 * Pool adjacent violators after removing the mandatory spacing. No side effects.
 * @param {Array} items - {size, desired, weight?} in fixed display order.
 * @param {Number} low - Start of the available interval, pixels.
 * @param {Number} high - End of the interval, pixels.
 * @param {Number|Function} gap - Minimum gap in pixels, or (previous, current) => gap.
 * @returns {?Array<Number>} Packed centers, or null if the sequence cannot fit.
 */
export function packOrdered(items, low, high, gap) {
  if (!items.length) { return []; }
  const offsets = [items[0].size / 2];
  for (let i = 1; i < items.length; i++) {
    const spacing = typeof gap === 'function' ? gap(items[i - 1], items[i]) : gap;
    offsets[i] = offsets[i - 1] + (items[i - 1].size + items[i].size) / 2 + spacing;
  }
  const upper = high - offsets[offsets.length - 1] - items[items.length - 1].size / 2;
  if (upper < low - 1e-7) { return null; }
  const blocks = [];
  items.forEach((item, i) => {
    const weight = item.weight || 1;
    blocks.push({start: i, end: i, weight, sum: (item.desired - offsets[i]) * weight});
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1], a = blocks[blocks.length - 2];
      if (a.sum / a.weight <= b.sum / b.weight) { break; }
      blocks.splice(-2, 2, {start: a.start, end: b.end, sum: a.sum + b.sum, weight: a.weight + b.weight});
    }
  });
  const result = [];
  for (const block of blocks) {
    const base = clamp(block.sum / block.weight, low, upper);
    for (let i = block.start; i <= block.end; i++) { result[i] = base + offsets[i]; }
  }
  return result;
}
