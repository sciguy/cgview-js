//////////////////////////////////////////////////////////////////////////////
// CircularMap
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

// Convert between base pairs and angles on a circular map, including the
// gap between the last contig and the first.

import SegmentedMap from './SegmentedMap';

const TAU = 2 * Math.PI;

/**
 * Immutable angular projection of the shared contig geometry.
 * @private
 */
class CircularMap {
  /**
   * Add a gap after every contig, including the final or sole contig.
   * @param {Number[]} lengths - Positive visible contig lengths in map order.
   * @param {Number} ratio - Shared gap setting, from 0 to 1.
   * @returns {CircularMap} Independent projection; no sequence changes.
   */
  constructor(lengths, ratio) {
    this.geometry = new SegmentedMap(lengths, ratio, {circular: true});
    this.length = this.geometry.length;
    this.gapCount = this.geometry.gapCount;
    this.gapFraction = this.geometry.gapFraction;
    this.gapBp = this.geometry.gapBp;
    this.gap = this.geometry.gapSize * TAU;
    this.radiansPerBp = this.geometry.unitsPerBp * TAU;
    // Keep the center of base 1 at twelve o'clock.
    this.origin = -Math.PI / 2 - this.radiansPerBp / 2;
    this.segments = this.geometry.segments.map(segment => Object.freeze({...segment,
      startAngle: this.origin + segment.startPosition * TAU,
      stopAngle: this.origin + segment.stopPosition * TAU}));
    Object.freeze(this.segments);
    Object.freeze(this);
  }

  /**
   * Find the contig containing a biological base cell.
   * @param {Number} bp - Biological position, possibly fractional or unwrapped.
   * @returns {Object} Immutable segment; no model changes.
   */
  segmentForBp(bp) { return this.geometry.segmentForBp(bp); }

  /**
   * Project a bp, using segment context to disambiguate shared cell edges.
   * @param {Number} bp - Biological bp, possibly fractional or unwrapped.
   * @param {Object} [segment] - Segment returned by this mapping.
   * @returns {Number} Display angle in radians; no state changes.
   */
  angleForBp(bp, segment) {
    return this.origin + this.geometry.positionForBp(bp, segment) * TAU;
  }

  /**
   * Invert an angle, distinguishing gaps from sequence cells.
   * @param {Number} angle - Display angle in radians, on any turn.
   * @param {Object} [options] - gap: 'none' returns undefined in gaps; otherwise
   *   use the nearest boundary base, with ties choosing the preceding contig.
   * @returns {Number|undefined} Biological bp; no state changes.
   */
  bpForAngle(angle, options) {
    return this.geometry.bpForPosition((angle - this.origin) / TAU, options);
  }

  /**
   * Split a biological range into continuous contig pieces.
   * @param {Number} start - First biological position.
   * @param {Number} stop - Last position, possibly preceding start across the origin.
   * @param {Object} [options] - edges: include half-base cell edges.
   * @returns {Object[]} New {start, stop, segment} pieces; inputs are unchanged.
   */
  rangesFor(start, stop, options) { return this.geometry.rangesFor(start, stop, options); }

  /**
   * Intersect a clockwise angular viewport with sequence cells.
   * @param {Number} start - First display angle in radians.
   * @param {Number} stop - Last angle, wrapping if less than start.
   * @returns {Object[]} New biological ranges; gap-only intervals return none.
   */
  rangesForAngles(start, stop) {
    return this.geometry.rangesForPositions((start - this.origin) / TAU, (stop - this.origin) / TAU);
  }

  /**
   * Create a callable angular scale without changing this geometry.
   * @returns {Function} Scale with inverse, independent copy, domain and range access.
   */
  scale() {
    const scale = this.geometry.scale([this.origin, this.origin + TAU]);
    scale.mapping = this;
    scale.copy = () => this.scale();
    return scale;
  }
}

export default CircularMap;
