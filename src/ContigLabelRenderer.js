// Contig names. Copyright 2016-2026 Jason R. Grant. Apache-2.0.
import Font from './Font';

const PADDING = 3;
const INNER_SPACING = 8;
const MEASUREMENT_CACHE_LIMIT = 256;
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width &&
  a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Fit complete contig names in a separate lane inside the map and ruler.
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
    this.font = new Font('sans-serif, bold, 12');
    this._measurements = new Map();
  }

  get viewer() { return this.layout.viewer; }
  get canvas() { return this.layout.canvas; }

  _measurement(text, ctx) {
    const key = `${this.font.css}\n${text}`;
    let measurement = this._measurements.get(key);
    if (!measurement) {
      ctx.font = this.font.css;
      const characters = Array.from(text);
      const widths = characters.map(character => Math.max(1, ctx.measureText(character).width));
      measurement = {characters, widths, curvedWidth: widths.reduce((sum, width) => sum + width, 0),
        linearWidth: ctx.measureText(text).width};
      if (this._measurements.size >= MEASUREMENT_CACHE_LIMIT) { this._measurements.clear(); }
      this._measurements.set(key, measurement);
    }
    return measurement;
  }

  _centerOffset(ctx) {
    const ruler = this.viewer.ruler;
    let inset = 0;
    if (ruler.visible) {
      let labelDepth = 0;
      if (['inside', 'both'].includes(ruler.labelPosition)) {
        labelDepth = ruler.font.height;
        if (this.viewer.format === 'circular' && ruler.labelOrientation === 'horizontal') {
          // Horizontal labels near the sides can extend inward by their full width.
          const widths = ruler.majorTicks.map(bp =>
            ruler.font.width(ctx, ruler._labelForTick(bp).replace(/([kM])?$/, ' $1bp')));
          labelDepth = Math.hypot(Math.max(0, ...widths), ruler.font.height);
        }
        labelDepth += ruler.rulerPadding + 2.5; // Ruler text halo.
      }
      inset = this.viewer.dividers.track.adjustedThickness + ruler.spacing +
        Math.max(ruler.tickLength + ruler.tickWidth / 2, labelDepth);
    }
    return this.layout.centerInsideOffset - inset - INNER_SPACING - this.font.height / 2;
  }

  _bounds(bp, centerOffset, totalWidth, maxGlyphWidth) {
    const halfHeight = this.font.height / 2 + PADDING;
    const halfWidth = totalWidth / 2 + PADDING;
    if (this.viewer.format === 'linear') {
      const point = this.canvas.pointForBp(bp, centerOffset);
      return {x: point.x - halfWidth, y: point.y - halfHeight, width: halfWidth * 2, height: halfHeight * 2};
    }

    // Bound the complete text annulus, including the glyph corners and halo.
    const inner = centerOffset - halfHeight;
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
    return {x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y};
  }

  _overlayBounds() {
    return [...this.viewer.captions(), this.viewer.legend].filter(record => record.visible).map(record => {
      record.box.refresh();
      const {x, y, width, height} = record.box;
      return {x: x - PADDING, y: y - PADDING, width: width + 2 * PADDING, height: height + 2 * PADDING};
    });
  }

  /**
   * Plan centered, untruncated names that fit their contigs and the viewport.
   * Call after the ruler has updated its ticks for the current draw.
   * @param {CanvasRenderingContext2D|Object} [ctx] - Canvas or SVG text measurement context.
   * @returns {Object[]} New drawing plans. May populate the bounded measurement
   *   cache and refresh overlay box positions; preserves context styles.
   */
  plans(ctx = this.canvas.context('foreground')) {
    if (!this.viewer.sequence.contigSettings.showNames) { return []; }
    ctx.save();
    try {
      const centerOffset = this._centerOffset(ctx);
      const circular = this.viewer.format === 'circular';
      const innerRadius = centerOffset - this.font.height / 2 - PADDING;
      if (!Number.isFinite(centerOffset) || (circular && innerRadius < this.font.height)) { return []; }
      const pixelsPerBp = this.canvas.pixelsPerBp(circular ? innerRadius : centerOffset);
      if (!Number.isFinite(pixelsPerBp) || pixelsPerBp <= 0) { return []; }
      const occupied = this._overlayBounds();
      const plans = [];
      for (const contig of this.viewer.contigs()) {
        if (!contig.visible || contig.length <= 0) { continue; }
        const available = Math.min(contig.length * pixelsPerBp, circular ? Math.PI * innerRadius : Infinity);
        if (available <= 2 * PADDING) { continue; }
        const bp = contig.lengthOffset + (contig.length + 1) / 2;
        const point = this.canvas.pointForBp(bp, centerOffset);
        if (point.x < 0 || point.x > this.canvas.width || point.y < 0 || point.y > this.canvas.height) { continue; }
        const text = String(contig.name || '').replace(/\s+/g, ' ').trim();
        if (!text) { continue; }
        const measurement = this._measurement(text, ctx);
        const totalWidth = circular ? measurement.curvedWidth : measurement.linearWidth;
        if (totalWidth + 2 * PADDING > available) { continue; }
        const maxGlyphWidth = measurement.widths.reduce((max, width) => Math.max(max, width), 0);
        const bounds = this._bounds(bp, centerOffset, totalWidth, maxGlyphWidth);
        if (bounds.x < 0 || bounds.y < 0 || bounds.x + bounds.width > this.canvas.width ||
            bounds.y + bounds.height > this.canvas.height || occupied.some(other => overlaps(bounds, other))) { continue; }
        occupied.push(bounds);
        plans.push({contig, text, bp, centerOffset, totalWidth, bounds, ...measurement});
      }
      return plans;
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
      if (this.viewer.format === 'circular') {
        this.canvas.drawTextAlongArc({...plan, layer: 'foreground', font: this.font.css,
          color, haloColor: background.rgbaString, haloWidth: 3});
      } else {
        const point = this.canvas.pointForBp(plan.bp, plan.centerOffset);
        ctx.save();
        ctx.font = this.font.css;
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        this.canvas.drawText(ctx, plan.text, point.x, point.y, {haloColor: background.rgbaString, haloWidth: 3});
        ctx.restore();
      }
    }
  }
}

export default ContigLabelRenderer;
