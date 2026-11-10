// Contig names. Copyright 2016-2026 Jason R. Grant. Apache-2.0.
import {segmentIntersectsRect} from './labels/LabelGeometry';

const PADDING = 3;
const RULER_SPACING = 8;
const MEASUREMENT_CACHE_LIMIT = 256;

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

function crossesLeader(placement, a, b, labelHeight, halfLine) {
  if (!segmentIntersectsRect(a, b, placement.bounds, halfLine)) { return false; }
  if (!placement.rotation) { return true; }
  const {point, rotation, totalWidth} = placement;
  const cos = Math.cos(rotation), sin = Math.sin(rotation);
  const local = ({x, y}) => ({
    x: (x - point.x) * cos + (y - point.y) * sin,
    y: (y - point.y) * cos - (x - point.x) * sin,
  });
  const rect = {x: -totalWidth / 2, y: -labelHeight / 2, width: totalWidth, height: labelHeight};
  return segmentIntersectsRect(local(a), local(b), rect, halfLine + PADDING);
}

function overlapsFeatureLabels(placement, features, labelHeight, halfLine) {
  for (const {rect, points = []} of features) {
    if (overlapsLabel(placement, rect, labelHeight)) { return true; }
    for (let i = 1; i < points.length; i++) {
      if (crossesLeader(placement, points[i - 1], points[i], labelHeight, halfLine)) { return true; }
    }
  }
  return false;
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
        labelDepth = ruler.font.height;
        if (this.viewer.format === 'circular' && ruler.labelOrientation === 'horizontal') {
          // Horizontal ruler labels near the sides can extend by their full width.
          const widths = ruler.majorTicks.map(bp =>
            ruler.font.width(ctx, ruler._labelForTick(bp).replace(/([kM])?$/, ' $1bp')));
          labelDepth = Math.hypot(Math.max(0, ...widths), ruler.font.height);
        }
        labelDepth += ruler.rulerPadding + 2.5; // Ruler text halo.
      }
      inset = this.viewer.dividers.track.adjustedThickness + ruler.spacing +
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

  _overlayBounds() {
    return [...this.viewer.captions(), this.viewer.legend].filter(record => record.visible).map(record => {
      record.box.refresh();
      const {x, y, width, height} = record.box;
      return {x: x - PADDING, y: y - PADDING, width: width + 2 * PADDING, height: height + 2 * PADDING};
    });
  }

  _plansForSide(ctx, position, overlays, unitsPerBp) {
    const {annotation, sequence, format} = this.viewer;
    const outside = position === 'outside';
    const direction = outside ? 1 : -1;
    const edgeOffset = this._edgeOffset(ctx, position);
    const circular = format === 'circular';
    if (!Number.isFinite(edgeOffset) || (circular && edgeOffset <= 0)) { return []; }
    const orientation = sequence.contigSettings.labelOrientation;
    const curved = circular && orientation === 'curved', radial = orientation === 'radial';
    const labelHeight = this.font.height;
    const minWidth = (radial ? labelHeight : 0) + 2 * PADDING;
    const minSpan = circular ? 2 * Math.atan2(minWidth / 2, edgeOffset + PADDING) : minWidth;
    const occupied = overlays.slice();
    const features = outside && annotation.visible && annotation.labelPosition !== 'inline' ?
      (this.layout._exportLabels?.placements ?? annotation.externalLabelPlacements) : [];
    const halfLine = annotation.labelLineThickness / 2;
    const plans = [];
    for (const contig of this.viewer.contigs()) {
      if (!contig.visible || contig.length <= 0) { continue; }
      const span = contig.length * unitsPerBp;
      if (span < minSpan) { continue; }
      const bp = contig.lengthOffset + (contig.length + 1) / 2;
      const text = String(contig.name || '').replace(/\s+/g, ' ').trim();
      if (!text) { continue; }
      const placement = curved ? this._curvedPlacement(bp, span, edgeOffset, direction, text, ctx) :
        this._straightPlacement(bp, span, edgeOffset, direction, text, ctx, radial);
      if (!placement) { continue; }
      const {bounds} = placement;
      if (bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > this.canvas.width ||
          bounds.y + bounds.height > this.canvas.height ||
          occupied.some(box => overlapsLabel(placement, box, labelHeight)) ||
          overlapsFeatureLabels(placement, features, labelHeight, halfLine)) { continue; }
      // Straight labels fit wholly in their own contig even when the screen
      // bounding boxes of two diagonal labels overlap.
      if (curved) { occupied.push(bounds); }
      plans.push({contig, text, bp, position, ...placement});
    }
    return plans;
  }

  /**
   * Plan centered, untruncated names that fit their contigs and the viewport.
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
      const overlays = this._overlayBounds();
      const positions = settings.labelPosition === 'both' ? ['inside', 'outside'] : [settings.labelPosition];
      return positions.flatMap(position => this._plansForSide(ctx, position, overlays, unitsPerBp));
    } finally {
      ctx.restore();
    }
  }

  /**
   * Draw fitting names on the foreground with a background-colored halo.
   * @returns {void} Paints on Canvas or SVG; preserves drawing styles and models.
   */
  draw() {
    const ctx = this.canvas.context('foreground');
    const plans = this.plans(ctx);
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
