//////////////////////////////////////////////////////////////////////////////
// SegmentedMap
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

// Map base pairs to display positions shared by linear and circular maps.
// Gaps take up space on screen without adding bases to the sequence.

const clamp = (value, start, stop) => Math.max(start, Math.min(stop, value));

/**
 * Immutable biological-to-display mapping on a unit interval.
 * @private
 */
class SegmentedMap {
  /**
   * Reserve up to half the display span for gaps without adding biological bases.
   * @param {Number[]} lengths - Positive visible contig lengths in map order.
   * @param {Number} ratio - Gap setting from 0 (off) to 1 (half the display span).
   * @param {Object} [options] - circular: include a gap after the final contig.
   * @returns {SegmentedMap} Independent geometry; does not modify sequence models.
   * @example
   * const map = new SegmentedMap([100, 200], 0.1);
   * map.bpForPosition(map.positionForBp(101)); // 101
   */
  constructor(lengths, ratio, {circular = false} = {}) {
    this.circular = circular;
    this.length = lengths.reduce((sum, length) => sum + length, 0);
    this.gapCount = circular ? lengths.length : Math.max(0, lengths.length - 1);
    this.gapFraction = this.gapCount ? ratio / 2 : 0;
    this.gapSize = this.gapCount ? this.gapFraction / this.gapCount : 0;
    this.unitsPerBp = (1 - this.gapFraction) / this.length;
    this.gapBp = this.gapSize / this.unitsPerBp;
    let offset = 0;
    this.segments = lengths.map((length, index) => {
      const start = offset + 1;
      const startPosition = offset * this.unitsPerBp + index * this.gapSize;
      offset += length;
      return Object.freeze({start, stop: offset, startPosition,
        stopPosition: startPosition + length * this.unitsPerBp});
    });
    Object.freeze(this.segments);
    Object.freeze(this);
  }

  _indexFor(value, key) {
    let low = 0;
    let high = this.segments.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (this.segments[middle][key] <= value) { low = middle; } else { high = middle - 1; }
    }
    return low;
  }

  /**
   * Find the contig containing a base cell, wrapping only circular maps.
   * @param {Number} bp - Biological position, possibly fractional or unwrapped.
   * @returns {Object} Immutable segment; no model changes.
   */
  segmentForBp(bp) {
    const position = this.circular ? bp - Math.floor((bp - 0.5) / this.length) * this.length : bp;
    return this.segments[this._indexFor(position + 0.5, 'start')];
  }

  /**
   * Project a biological position; explicit segment context resolves cell edges.
   * @param {Number} bp - Biological bp, possibly fractional or unwrapped.
   * @param {Object} [segment] - A segment returned by this mapping.
   * @returns {Number} Unit display position; does not change state.
   */
  positionForBp(bp, segment) {
    if (segment) {
      return segment.startPosition + (bp - segment.start + 0.5) * this.unitsPerBp;
    }
    const turns = this.circular ? Math.floor((bp - 0.5) / this.length) : 0;
    const local = bp - turns * this.length;
    return this.positionForBp(local, this.segmentForBp(local)) + turns;
  }

  /**
   * Invert display space, explicitly distinguishing gaps from biological cells.
   * @param {Number} position - Unit display position, possibly outside the map.
   * @param {Object} [options] - gap: 'none' returns undefined inside a gap;
   *   otherwise snap to the nearest boundary base, with ties going left.
   * @returns {Number|undefined} Biological bp; no state changes.
   */
  bpForPosition(position, {gap = 'nearest'} = {}) {
    if (!Number.isFinite(position)) { return undefined; }
    let local = this.circular ? ((position % 1) + 1) % 1 : position;
    if (this.circular && 1 - local < 1e-13) { local = 0; }
    const index = this._indexFor(local + 1e-13, 'startPosition');
    const segment = this.segments[index];
    const bp = segment.start - 0.5 + (local - segment.startPosition) / this.unitsPerBp;
    // Preserve linear extrapolation outside the map, where no internal gap exists.
    if (!this.circular && (local < 0 || local > 1)) { return bp; }
    if (local <= segment.stopPosition + 1e-13) { return clamp(bp, segment.start, segment.stop); }
    if (gap === 'none') { return undefined; }
    const next = this.segments[(index + 1) % this.segments.length];
    return local - segment.stopPosition <= this.gapSize / 2 + 1e-13 ? segment.stop : next.start;
  }

  /**
   * Split a biological range into continuous contig pieces, including wrapped ranges.
   * @param {Number} start - First biological position.
   * @param {Number} stop - Last position; less than start means crossing the origin.
   * @param {Object} [options] - edges: include half-base cell edges.
   * @returns {Object[]} New {start, stop, segment} pieces, in traversal order.
   */
  rangesFor(start, stop, {edges = false} = {}) {
    if (!Number.isFinite(start) || !Number.isFinite(stop)) { return []; }
    const padding = edges ? 0.5 : 0;
    const end = Math.min(stop < start ? stop + this.length : stop, start + this.length);
    const firstTurn = Math.floor((start - 0.5) / this.length);
    const lastTurn = Math.floor((end - 0.5) / this.length);
    const ranges = [];
    for (let turn = firstTurn; turn <= lastTurn; turn++) {
      const offset = turn * this.length;
      const localStart = start - offset;
      const localStop = end - offset;
      const first = this._indexFor(localStart + padding, 'start');
      for (let index = first; index < this.segments.length; index++) {
        const segment = this.segments[index];
        if (segment.start - padding > localStop) { break; }
        const a = Math.max(localStart, segment.start - padding);
        const b = Math.min(localStop, segment.stop + padding);
        if (a <= b && (!edges || a < b || start === stop)) {
          ranges.push({start: a, stop: b, segment});
        }
      }
    }
    return ranges;
  }

  /**
   * Intersect a display interval with sequence cells for viewport culling.
   * @param {Number} start - First unit display position.
   * @param {Number} stop - Last unit position, wrapping only on circular maps.
   * @returns {Object[]} Biological ranges; gap-only intervals return an empty array.
   */
  rangesForPositions(start, stop) {
    const end = this.circular && stop < start ? stop + 1 : stop;
    const ranges = [];
    const firstTurn = this.circular ? Math.floor(start) : 0;
    const lastTurn = this.circular ? Math.floor(end) : 0;
    for (let turn = firstTurn; turn <= lastTurn; turn++) {
      for (const segment of this.segments) {
        const a = Math.max(start - turn, segment.startPosition);
        const b = Math.min(end - turn, segment.stopPosition);
        if (a <= b) {
          const toBp = position => clamp(segment.start - 0.5 +
            (position - segment.startPosition) / this.unitsPerBp, segment.start, segment.stop);
          ranges.push({start: toBp(a), stop: toBp(b)});
        }
      }
    }
    return ranges;
  }

  /**
   * Project immutable geometry onto a mutable pixel or angular range.
   * @param {Number[]} [range=[0, 1]] - Display coordinates at the outer cell edges.
   * @returns {Function} Callable scale with inverse, independent copy and range access.
   *   Changing the scale's range never changes the underlying geometry.
   */
  scale(range = [0, 1]) {
    let output = range.slice();
    const toValue = position => output[0] + position * (output[1] - output[0]);
    const toPosition = value => (value - output[0]) / (output[1] - output[0]);
    const scale = bp => toValue(this.positionForBp(bp));
    scale.forSegment = (bp, segment) => toValue(this.positionForBp(bp, segment));
    scale.invert = (value, options) => this.bpForPosition(toPosition(value), options);
    scale.rangesForValues = (start, stop) => this.rangesForPositions(toPosition(start), toPosition(stop));
    scale.copy = () => this.scale(output);
    scale.domain = () => [1, this.length];
    scale.range = values => {
      if (values === undefined) { return output.slice(); }
      output = values.slice();
      return scale;
    };
    scale.mapping = this;
    return scale;
  }
}

export default SegmentedMap;
