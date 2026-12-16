//////////////////////////////////////////////////////////////////////////////
// LabelProjection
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

// Project visible features into screen coordinates for label placement
// on circular and linear maps.

import { clipLabelRanges, sameLabelBounds } from './LabelGeometry';

const TAU = Math.PI * 2;

/** Project eligible features without retaining drawing or layout state. @private */
export default class LabelProjection {
  /**
   * Create independent placement and drawing state for one annotation.
   * @param {Annotation} annotation - Viewer models and projection helpers.
   * @param {Object} [options={}] - gap and constrainToViewport.
   * @returns {LabelProjection} Renderer with no pending animation work.
   */
  constructor(annotation, options = {}) {
    this.annotation = annotation;
    const number = (key, fallback) => Number.isFinite(Number(options[key])) ? Number(options[key]) : fallback;
    this.options = {gap: Math.max(0, number('gap', 3)),
      constrainToViewport: options.constrainToViewport !== false};
  }

  get viewer() { return this.annotation.viewer; }

  get canvas() { return this.viewer.canvas; }

  _map(outerOffset) {
    const circular = this.viewer.format === 'circular';
    const origin = this.canvas.pointForBp(1, circular ? 0 : outerOffset + 2);
    return {circular, x: origin.x, y: origin.y, radius: Math.max(1, outerOffset + 2),
      width: this.canvas.width, height: this.canvas.height};
  }

  _parameter(bp, map) {
    const scale = this.viewer.layout.scale;
    const value = scale.bp(bp);
    return map.circular ? value : scale.x(value);
  }

  _bp(a, map) {
    const bp = map.circular ? this.viewer.layout.scale.bp.invert(a) : this.canvas.bpForPoint({x: a, y: map.y}, {float: true});
    const length = this.viewer.sequence.length;
    return ((bp - 1) % length + length) % length + 1;
  }

  _split(start, stop) {
    const mapping = this.viewer.layout.segmentedMap;
    if (mapping) { return mapping.rangesFor(start, stop).map(range => [range.start, range.stop]); }
    return start <= stop ? [[start, stop]] : [[start, this.viewer.sequence.length], [1, stop]];
  }

  _candidates(labels, map) {
    const nodes = [];
    const mapping = this.viewer.layout.segmentedMap;
    for (const label of labels) {
      const feature = label.feature;
      const locations = feature.hasLocations ? feature.locations.flatMap(([start, stop]) =>
        this._split(start + feature.contig.lengthOffset, stop + feature.contig.lengthOffset)) :
        feature.mapStart <= feature.mapStop ? this._split(feature.mapStart, feature.mapStop) :
          feature.mapRanges.flatMap(range => this._split(range.start, range.stop));
      const midpoint = this._parameter(label.bpDefault, map);
      const ranges = clipLabelRanges(locations.map(([start, stop]) => {
        let a = this._parameter(start, map), b = this._parameter(stop, map);
        if (map.circular) {
          if (b < a) { b += TAU; }
          const shift = Math.round((midpoint - (a + b) / 2) / TAU) * TAU;
          a += shift;
          b += shift;
        }
        return [a, b];
      }), map);
      if (!ranges.length) { continue; }
      const preferred = ranges.map(([start, stop]) => Math.max(start, Math.min(stop, midpoint)))
        .sort((a, b) => Math.abs(a - midpoint) - Math.abs(b - midpoint))[0];
      // The segment's start is a stable snapshot of contig membership, including
      // features stored in map coordinates rather than on individual contigs.
      const contigId = mapping?.segmentForBp(this._bp(preferred, map)).start;
      nodes.push({id: label, width: label.width, height: label.height, favorite: feature.favorite, ranges, preferred, contigId});
    }
    return nodes;
  }

  _sameInput(candidates, map, options, old) {
    if (!old || Object.keys(map).some(key => map[key] !== old.map[key]) ||
      !sameLabelBounds(options.obstacles, old.options.obstacles) ||
      Object.keys(options).some(key => key !== 'obstacles' && options[key] !== old.options[key]) ||
      candidates.length !== old.candidates.length) { return false; }
    return candidates.every((n, i) => {
      const b = old.candidates[i];
      return n.id === b.id && n.width === b.width && n.height === b.height && n.favorite === b.favorite &&
        n.preferred === b.preferred && n.contigId === b.contigId && n.ranges.length === b.ranges.length &&
        n.ranges.every(([start, stop], j) => start === b.ranges[j][0] && stop === b.ranges[j][1]);
    });
  }
}
