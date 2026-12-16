//////////////////////////////////////////////////////////////////////////////
// ContigLabelRenderer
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

// Measure and place contig names before drawing so other labels can
// avoid the space they occupy.

import { clipLabelRanges, labelOverlayBounds } from './labels/LabelGeometry';

const PADDING = 3;
const RULER_SPACING = 8;
const MEASUREMENT_CACHE_LIMIT = 256;
const TAU = 2 * Math.PI;

function fitsViewport({bounds}, {width, height}) {
  return bounds.x >= 0 && bounds.y >= 0 &&
    bounds.x + bounds.width <= width && bounds.y + bounds.height <= height;
}

function overlapsLabel(placement, box, labelHeight) {
  const {bounds, rotation, point, totalWidth} = placement;
  if (bounds.x >= box.x + box.width || box.x >= bounds.x + bounds.width ||
      bounds.y >= box.y + box.height || box.y >= bounds.y + bounds.height) { return false; }
  if (!rotation) { return true; }
  // Screen bounds intersect. Check the rotated text's two axes as well.
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const dx = box.x + box.width / 2 - point.x, dy = box.y + box.height / 2 - point.y;
  const width = box.width * Math.abs(cos) + box.height * Math.abs(sin);
  const height = box.width * Math.abs(sin) + box.height * Math.abs(cos);
  return Math.abs(dx * cos + dy * sin) < (width + totalWidth) / 2 + PADDING &&
    Math.abs(dy * cos - dx * sin) < (height + labelHeight) / 2 + PADDING;
}

// Keep the padded text on the selected side of the ruler and within its contig.
function radiusForStraightLabel(rim, span, relativeAngle, halfWidth, halfHeight, outside) {
  const cos = Math.cos(relativeAngle), sin = Math.sin(relativeAngle);
  const slope = Math.tan(Math.min(span, Math.PI) / 2);
  let minimum = 0;
  // On the outside, put the nearest edge on the tangent to the ruler.
  let radius = outside ? rim + halfWidth * Math.abs(cos) + halfHeight * Math.abs(sin) : rim;
  // Opposite corners have equal absolute radial and tangential projections.
  for (const y of [-halfHeight, halfHeight]) {
    const radial = Math.abs(halfWidth * cos - y * sin);
    const tangent = Math.abs(halfWidth * sin + y * cos);
    minimum = Math.max(minimum, radial + tangent / slope);
    if (!outside) {
      if (tangent > rim) { return; }
      radius = Math.min(radius, Math.sqrt((rim - tangent) * (rim + tangent)) - radial);
    }
  }
  if (minimum <= radius) { return radius; }
}

/**
 * Fit complete contig names on either side of the tracks and ruler.
 * Placement is recalculated from current geometry for every draw.
 * @private
 */
class ContigLabelRenderer {
  /**
   * Create a renderer without drawing or attaching event handlers.
   * @param {Layout} layout - Layout that owns this renderer.
   */
  constructor(layout) {
    this.layout = layout;
    this._measurements = new Map();
  }

  get viewer() { return this.layout.viewer; }
  get canvas() { return this.layout.canvas; }
  get font() { return this.viewer.sequence.contigSettings.labelFont; }

  _measurement(text, ctx, curved) {
    const key = `${this.font.css}\n${curved}\n${text}`;
    let measurement = this._measurements.get(key);
    if (!measurement) {
      ctx.font = this.font.css;
      if (curved) {
        const characters = Array.from(text);
        const widths = characters.map(character => Math.max(1, ctx.measureText(character).width));
        measurement = {characters, widths, totalWidth: widths.reduce((sum, width) => sum + width, 0)};
      } else {
        measurement = {totalWidth: ctx.measureText(text).width};
      }
      if (this._measurements.size >= MEASUREMENT_CACHE_LIMIT) { this._measurements.clear(); }
      this._measurements.set(key, measurement);
    }
    return measurement;
  }

  _edgeOffset(ctx, position) {
    const ruler = this.viewer.ruler;
    let inset = 0;
    if (ruler.visible) {
      let labelDepth = 0;
      if (ruler.labelPosition === position || ruler.labelPosition === 'both') {
        labelDepth = ruler._labelDepth(ctx) + ruler.rulerPadding + 2.5; // Ruler text halo.
      }
      inset = this.viewer.dividers.drawingThickness('track') + ruler.spacing +
        Math.max(ruler.tickLength + ruler.tickWidth / 2, labelDepth);
    }
    const spacing = inset + RULER_SPACING;
    return position === 'outside' ? this.layout.centerOutsideOffset + spacing : this.layout.centerInsideOffset - spacing;
  }

  _curvedPlacement(bp, span, edgeOffset, direction, text, ctx) {
    const centerOffset = edgeOffset + direction * this.font.height / 2;
    const halfHeight = this.font.height / 2 + PADDING;
    const inner = centerOffset - halfHeight;
    if (inner < this.font.height) { return; }
    const point = this.canvas.pointForBp(bp, centerOffset);
    if (point.x < 0 || point.x > this.canvas.width || point.y < 0 || point.y > this.canvas.height) { return; }
    const {characters, widths, totalWidth} = this._measurement(text, ctx, true);
    const halfWidth = totalWidth / 2 + PADDING;
    if (halfWidth * 2 > Math.min(span, Math.PI) * inner) { return; }

    // Bound the complete text annulus, including the glyph corners and halo.
    const maxGlyphWidth = widths.reduce((max, width) => Math.max(max, width), 0);
    const outer = Math.hypot(centerOffset + halfHeight, maxGlyphWidth / 2 + PADDING);
    const angle = this.viewer.scale.bp(bp);
    const halfAngle = halfWidth / inner;
    const start = angle - halfAngle, stop = angle + halfAngle;
    const angles = [start, stop];
    for (let i = Math.ceil(start / (Math.PI / 2)); i <= Math.floor(stop / (Math.PI / 2)); i++) {
      angles.push(i * Math.PI / 2);
    }
    const points = angles.flatMap(value => [inner, outer].map(radius =>
      this.layout.delegate.pointForAngle(value, radius)));
    const xs = points.map(point => point.x), ys = points.map(point => point.y);
    const x = Math.min(...xs), y = Math.min(...ys);
    const bounds = {x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y};
    return {centerOffset, totalWidth, bounds, characters, widths};
  }

  _straightPlacement(bp, span, edgeOffset, direction, text, ctx, radial) {
    const circular = this.viewer.format === 'circular';
    if (!circular) {
      const {x} = this.canvas.pointForBp(bp, edgeOffset);
      if (x < 0 || x > this.canvas.width) { return; }
    }
    const {totalWidth} = this._measurement(text, ctx, false);
    const halfWidth = totalWidth / 2 + PADDING, halfHeight = this.font.height / 2 + PADDING;
    let rotation = 0, centerOffset;
    if (circular) {
      const angle = this.viewer.scale.bp(bp);
      if (radial) { rotation = Math.cos(angle) < 0 ? angle - Math.PI : angle; }
      centerOffset = radiusForStraightLabel(edgeOffset - direction * PADDING, span, rotation - angle, halfWidth, halfHeight, direction > 0);
      if (centerOffset === undefined) { return; }
    } else {
      if (2 * (radial ? halfHeight : halfWidth) > span) { return; }
      rotation = radial ? -direction * Math.PI / 2 : 0;
      centerOffset = edgeOffset + direction * (radial ? totalWidth : this.font.height) / 2;
    }
    const point = this.canvas.pointForBp(bp, centerOffset);
    const cos = Math.abs(Math.cos(rotation)), sin = Math.abs(Math.sin(rotation));
    const dx = halfWidth * cos + halfHeight * sin, dy = halfWidth * sin + halfHeight * cos;
    const bounds = {x: point.x - dx, y: point.y - dy, width: dx * 2, height: dy * 2};
    return {centerOffset, totalWidth, bounds, point, rotation};
  }

  _visibleRanges(radius, unitsPerBp) {
    const {width, height} = this.canvas;
    if (this.viewer.format === 'linear') { return [[0, width]]; }
    const {scale} = this.viewer;
    const origin = scale.bp(1) - unitsPerBp / 2;
    return clipLabelRanges([[origin, origin + TAU]], {
      circular: true, x: scale.x(0), y: scale.y(0), radius, width, height,
    });
  }

  _visibleSpans(contig, ranges, unitsPerBp) {
    const bp = contig.lengthOffset + (contig.length + 1) / 2;
    const span = contig.length * unitsPerBp;
    const {scale, format} = this.viewer;
    const position = scale.bp(bp);
    const center = format === 'circular' ? position : scale.x(position);
    const start = center - span / 2, stop = center + span / 2;
    const halfBase = unitsPerBp / 2 + Number.EPSILON * Math.max(1, Math.abs(center), span) * 4;
    const pieces = [];
    for (const [lo, hi] of ranges) {
      const left = Math.max(0, lo - start), right = Math.max(0, stop - hi);
      const visibleSpan = span - left - right;
      if (visibleSpan <= 0) { continue; }
      // Whole terminal bases in view keep the exact biological midpoint, including
      // the first and last base centered on each edge of an ungapped linear map.
      if (left <= halfBase && right <= halfBase) { return [{bp, span}]; }
      pieces.push({bp: bp + (left - right) / (2 * unitsPerBp), span: visibleSpan});
    }
    // A single ungapped circular contig continues across base 1. If the
    // viewport straddles that seam, its two end pieces are one visible arc.
    const {sequence} = this.viewer;
    if (pieces.length > 1 && format === 'circular' && !this.layout.circularMap && contig.length === sequence.length) {
      const origin = scale.bp(1) - unitsPerBp / 2;
      if (ranges[0][0] === origin && ranges[ranges.length - 1][1] === origin + TAU) {
        const first = pieces.shift(), last = pieces.pop();
        pieces.push({bp: sequence.addBp(last.bp, first.span / (2 * unitsPerBp)), span: last.span + first.span});
      }
    }
    return pieces.sort((a, b) => b.span - a.span || a.bp - b.bp);
  }

  _fitVisibleSpan({bp, span}, unitsPerBp, placeAt) {
    const placement = placeAt(bp, span);
    if (!placement) { return; }
    if (fitsViewport(placement, this.canvas)) { return {bp, ...placement}; }

    // A label's center can be visible while its glyphs are cropped. Inset the
    // viewport by the measured footprint, then recheck the fit at the new position.
    const {bounds, centerOffset} = placement;
    const width = this.canvas.width - bounds.width, height = this.canvas.height - bounds.height;
    if (width < 0 || height < 0) { return; }
    const {scale, format} = this.viewer;
    const circular = format === 'circular';
    const center = this.canvas.pointForBp(bp, centerOffset);
    const left = center.x - bounds.x, top = center.y - bounds.y;
    const anchor = circular ? scale.bp(bp) : center.x - left;
    const ranges = clipLabelRanges([[anchor - span / 2, anchor + span / 2]], {
      circular, radius: centerOffset, width, height,
      x: scale.x(0) - left, y: (circular ? scale.y(0) : center.y) - top,
    }).sort(([a, b], [c, d]) => (d - c) - (b - a));
    for (const [start, stop] of ranges) {
      const shift = (start + stop) / 2 - anchor;
      const movedBp = bp + shift / unitsPerBp;
      const moved = placeAt(movedBp, span - 2 * Math.abs(shift));
      if (moved && fitsViewport(moved, this.canvas)) { return {bp: movedBp, ...moved}; }
    }
  }

  _plansForSide(ctx, position, overlays, unitsPerBp) {
    const {sequence, format} = this.viewer;
    const outside = position === 'outside';
    const direction = outside ? 1 : -1;
    const edgeOffset = this._edgeOffset(ctx, position);
    const circular = format === 'circular';
    if (!Number.isFinite(edgeOffset) || (circular && edgeOffset <= 0)) { return []; }
    const orientation = sequence.contigSettings.labelOrientation;
    const curved = circular && orientation === 'curved', radial = orientation === 'radial';
    const labelHeight = this.font.height;
    const ranges = this._visibleRanges(curved ? edgeOffset + direction * labelHeight / 2 : edgeOffset, unitsPerBp);
    if (!ranges.length) { return []; }
    const minWidth = (radial ? labelHeight : 0) + 2 * PADDING;
    const minSpan = circular ? 2 * Math.atan2(minWidth / 2, edgeOffset + PADDING) : minWidth;
    const occupied = overlays.slice();
    const plans = [];
    for (const contig of this.viewer.contigs()) {
      if (!contig.visible || contig.length <= 0) { continue; }
      if (contig.length * unitsPerBp < minSpan) { continue; }
      const text = String(contig.name || '').replace(/\s+/g, ' ').trim();
      if (!text) { continue; }
      const placeAt = (bp, span) => curved ? this._curvedPlacement(bp, span, edgeOffset, direction, text, ctx) :
        this._straightPlacement(bp, span, edgeOffset, direction, text, ctx, radial);
      for (const piece of this._visibleSpans(contig, ranges, unitsPerBp)) {
        const placement = this._fitVisibleSpan(piece, unitsPerBp, placeAt);
        if (!placement) { continue; }
        const {bounds} = placement;
        if (occupied.some(box => overlapsLabel(placement, box, labelHeight))) { continue; }
        // Straight labels fit wholly in their own contig even when the screen
        // bounding boxes of two diagonal labels overlap.
        if (curved) { occupied.push(bounds); }
        plans.push({contig, text, position, ...placement});
        break;
      }
    }
    return plans;
  }

  /**
   * Center each full name on the longest visible portion of its contig where it fits.
   * Call after the ruler has updated its ticks for the current draw.
   * @param {CanvasRenderingContext2D|Object} [ctx] - Canvas or SVG text measurement context.
   * @returns {Object[]} New drawing plans. May populate the bounded measurement
   *   cache and refresh overlay box positions; preserves context styles.
   */
  plans(ctx = this.canvas.context('foreground')) {
    const settings = this.viewer.sequence.contigSettings;
    if (!settings.showLabels) { return []; }
    ctx.save();
    try {
      // At unit radius the circular scale gives radians per bp. Linear spans are in pixels.
      const unitsPerBp = this.canvas.pixelsPerBp(1);
      if (!Number.isFinite(unitsPerBp) || unitsPerBp <= 0) { return []; }
      const overlays = labelOverlayBounds(this.viewer, PADDING).concat(this.viewer.ruler._unitLabelBounds);
      const positions = settings.labelPosition === 'both' ? ['inside', 'outside'] : [settings.labelPosition];
      return positions.flatMap(position => this._plansForSide(ctx, position, overlays, unitsPerBp));
    } finally {
      ctx.restore();
    }
  }

  /**
   * Draw fitting names on the foreground with a background-colored halo.
   * @param {Object[]} [plans] - Contig placements reserved for this draw.
   * @returns {void} Paints on Canvas or SVG; preserves drawing styles and models.
   */
  draw(plans = this.plans()) {
    const ctx = this.canvas.context('foreground');
    if (!plans.length) { return; }
    const background = this.viewer.settings.backgroundColor;
    const color = background.contrastColor().rgbaString;
    for (const plan of plans) {
      if (plan.characters) {
        this.canvas.drawTextAlongArc({...plan, layer: 'foreground', font: this.font.css,
          color, haloColor: background.rgbaString, haloWidth: 3});
      } else {
        let {x, y} = plan.point;
        ctx.save();
        if (plan.rotation) {
          ctx.translate(x, y);
          ctx.rotate(plan.rotation);
          x = 0;
          y = 0;
        }
        ctx.font = this.font.css;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        this.canvas.drawText(ctx, plan.text, x, y, {haloColor: background.rgbaString, haloWidth: 3});
        ctx.restore();
      }
    }
  }
}

export default ContigLabelRenderer;
