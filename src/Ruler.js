//////////////////////////////////////////////////////////////////////////////
// Ruler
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

import CGObject from './CGObject';
import Color from './Color';
import Font from './Font';
import {UNITS_PER_POINT} from './Figure';
import {labelOverlayBounds} from './labels/LabelGeometry';
import utils from './Utils';
import * as d3 from 'd3';

const LABEL_POSITIONS = ['inside', 'outside', 'both', 'none'];
const LABEL_ORIENTATIONS = ['horizontal', 'curved'];
const COORDINATE_SYSTEMS = ['map', 'contig'];
const LABEL_HALO_WIDTH = 5;
const CURVED_LABEL_CACHE_LIMIT = 64;
const FULL_TURN = 2 * Math.PI;
const REFERENCE_UNITS = [
  {bp: 1e9, symbol: 'Gb'}, {bp: 1e6, symbol: 'Mb'}, {bp: 1e3, symbol: 'kb'}, {bp: 1, symbol: 'bp'},
];
const UNIT_PADDING = LABEL_HALO_WIDTH / 2 + 2;
const boxesOverlap = (a, b, gap) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap &&
  a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/**
 * The Ruler controls and draws the sequence ruler in bp.
 *
 * ### Action and Events
 *
 * Action                                  | Viewer Method              | Ruler Method        | Event
 * ----------------------------------------|----------------------------|---------------------|-----
 * [Update](../docs.html#updating-records) | -                          | [update()](#update) | ruler-update
 * [Read](../docs.html#reading-records)    | [ruler](Viewer.html#ruler) | -                   | -
 *
 * <a name="attributes"></a>
 * ### Attributes
 *
 * Attribute                        | Type      | Description
 * ---------------------------------|-----------|------------
 * [font](#font)                    | String    | A string describing the font [Default: 'sans-serif, plain, 10']. See {@link Font} for details.
 * [color](#color)                  | String    | A string describing the color [Default: 'black']. See {@link Color} for details.
 * [coordinateSystem](#coordinateSystem) | String | Coordinate numbering: 'map' for cumulative positions, or 'contig' to restart at 1 in each contig [Default: 'map']
 * [labelPosition](#labelPosition)  | String    | Side on which labels are drawn: 'inside', 'outside', 'both', or 'none' [Default: 'inside']
 * [labelOrientation](#labelOrientation) | String | Label presentation: 'horizontal' or 'curved' [Default: 'curved']
 * [visible](CGObject.html#visible) | Boolean   | Rulers are visible [Default: true]
 * [meta](CGObject.html#meta)       | Object    | [Meta data](../tutorials/details-meta-data.html) for ruler
 *
 * ### Examples
 * ```js
 * // Draw curved labels outside the map while retaining ruler ticks on both sides.
 * cgv.ruler.update({
 *   labelPosition: 'outside',
 *   labelOrientation: 'curved'
 * });
 * ```
 *
 * @extends CGObject
 */
class Ruler extends CGObject {

  /**
   * Create a new ruler
   * @param {Viewer} viewer - The viewer
   * @param {Object} options - [Attributes](#attributes) used to create the ruler
   * @param {Object} [meta] - User-defined [Meta data](../tutorials/details-meta-data.html) to add to the ruler.
   */
  constructor(viewer, options = {}, meta = {}) {
    super(viewer, options, meta);
    this._curvedLabelMeasurementCache = new Map();
    this._labelPosition = 'inside';
    this._labelOrientation = 'curved';
    this._coordinateSystem = 'map';
    this.tickCount = utils.defaultFor(options.tickCount, 10);
    this.tickWidth = utils.defaultFor(options.tickWidth, 1);
    this.tickLength = utils.defaultFor(options.tickLength, 4);
    this.rulerPadding = utils.defaultFor(options.rulerPadding, 10);
    this.spacing = utils.defaultFor(options.spacing, 2);
    this.font = utils.defaultFor(options.font, 'sans-serif, plain, 10');
    this.color = new Color( utils.defaultFor(options.color, 'black') );
    this.labelPosition = utils.defaultFor(options.labelPosition, 'inside');
    this.labelOrientation = utils.defaultFor(options.labelOrientation, 'curved');
    this.coordinateSystem = utils.defaultFor(options.coordinateSystem, 'map');
    this.lineCap = 'round';

    this.viewer.trigger('ruler-update', { attributes: this.toJSON({includeDefaults: true}) });
  }

  /**
   * Return the class name as a string.
   * @return {String} - 'Ruler'
   */
  toString() {
    return 'Ruler';
  }

  /**
   * @member {Font} - Get or set the font. When setting the font, a string representing the font or a {@link Font} object can be used. For details see {@link Font}.
   */
  get font() {
    return this._font;
  }

  /** Effective font for measurement and painting in the selected figure. */
  get drawingFont() { return this.viewer.figure.fontFor('ruler', this.font); }

  set font(value) {
    if (value.toString() === 'Font') {
      this._font = value;
    } else {
      this._font = new Font(value);
    }
    this._curvedLabelMeasurementCache?.clear();
  }

  /**
   * @member {Color} - Get or set the Color. When setting the color, a string representing the color or a {@link Color} object can be used. For details see {@link Color}.
   */
  get color() {
    return this._color;
  }

  set color(color) {
    if (color.toString() === 'Color') {
      this._color = color;
    } else {
      this._color.setColor(color);
    }
  }

  get tickCount() {
    return this._tickCount;
  }

  set tickCount(count) {
    this._tickCount = count;
  }

  get tickWidth() {
    return this.viewer.figure.lineWidth('majorTick', this.mapTickWidth);
  }

  /** Major tick width inherited from the map, in drawing units. */
  get mapTickWidth() { return this._tickWidth; }

  set tickWidth(width) {
    this._tickWidth = width;
  }

  get tickLength() {
    return this.viewer.figure?.layout ? Math.max(3 * UNITS_PER_POINT, this.drawingFont.size / 2) : this._tickLength;
  }

  /** Effective minor tick length in drawing units. */
  get minorTickLength() { return this.tickLength * (this.viewer.figure?.layout ? 0.6 : 0.5); }

  /** Effective minor tick width in drawing units. */
  get minorTickWidth() { return this.tickWidth * (this.viewer.figure?.layout ? 0.8 : 1); }

  set tickLength(length) {
    this._tickLength = length;
  }

  get rulerPadding() {
    return this.viewer.figure?.layout ? this.tickLength + Math.max(0, this._rulerPadding - this._tickLength) : this._rulerPadding;
  }

  set rulerPadding(padding) {
    this._rulerPadding = padding;
  }

  // Distance between divider and tick marks
  get spacing() {
    return this._spacing;
  }

  set spacing(value) {
    this._spacing = value;
  }

  /**
   * @member {String} - Side on which labels are drawn: 'inside', 'outside',
   * 'both', or 'none'. Tick marks remain visible on both sides.
   */
  get labelPosition() {
    return this._labelPosition;
  }

  set labelPosition(value) {
    if (utils.validate(value, LABEL_POSITIONS)) {
      this._labelPosition = value;
    }
  }

  /**
   * @member {String} - Label presentation: 'horizontal' or 'curved'. Curved
   * labels fall back to horizontal text for linear maps.
   */
  get labelOrientation() {
    return this._labelOrientation;
  }

  set labelOrientation(value) {
    if (utils.validate(value, LABEL_ORIENTATIONS)) {
      this._labelOrientation = value;
    }
  }

  /**
   * @member {String} - Coordinate numbering: 'map' (default) uses cumulative
   * positions; 'contig' restarts at 1 in each visible contig's displayed sequence.
   * Major and minor ticks use local coordinates in contig mode, with a shared
   * interval based on the visible span. Works in both formats, with or without gaps.
   * @example
   * cgv.ruler.update({coordinateSystem: 'contig'});
   * cgv.draw();
   */
  get coordinateSystem() {
    return this._coordinateSystem;
  }

  set coordinateSystem(value) {
    if (utils.validate(value, COORDINATE_SYSTEMS)) {
      this._coordinateSystem = value;
    }
  }

  /**
   * @member {Array} - Get the major tick positions in map coordinates, regardless
   * of the coordinate system used for the labels.
   */
  get majorTicks() {
    return this._majorTicks;
  }

  /**
   * @member {Number} - Get distance between major tick marks.
   */
  get majorTickStep() {
    return this._majorTickStep;
  }

  /**
   * @member {Array} - Get the minor tick positions in map coordinates, regardless
   * of the coordinate system used for the labels.
   */
  get minorTicks() {
    return this._minorTicks;
  }

  /**
   * @member {Number} - Get distance between minor tick marks.
   */
  get minorTickStep() {
    return this._minorTickStep;
  }

  /**
   * @member {Object} - Get the d3 formatter for printing the tick labels
   */
  get tickFormater() {
    return this._tickFormater;
  }

  // Use the full reference even when only a small interval or one contig is visible.
  get _referenceUnit() {
    return REFERENCE_UNITS.find(unit => this.sequence.length >= unit.bp) || REFERENCE_UNITS.at(-1);
  }

  /**
   * Resolve the text for both measuring and painting a tick.
   * @param {String} label - Coordinate formatted with the current major tick interval.
   * @returns {String} Numeric publication text or the ordinary label with its bp suffix.
   * @private
   */
  _tickText(label) {
    return this.viewer.figure?.layout ? label : label.replace(/([kM])?$/, ' $1bp');
  }

  /**
   * Measure the radial space occupied by tick text. Horizontal text can extend
   * by its entire width at the sides of a circular map.
   * @param {Object} ctx - Drawing context used to measure the current ruler font.
   * @returns {Number} Conservative text depth in logical drawing units. Sets the context font when measuring.
   * @private
   */
  _labelDepth(ctx) {
    if (this.viewer.format !== 'circular' || this.labelOrientation !== 'horizontal') { return this.drawingFont.height; }
    const width = this.majorTicks.reduce((widest, bp) =>
      Math.max(widest, this.drawingFont.width(ctx, this._tickText(this._labelForTick(bp)))), 0);
    return Math.hypot(width, this.drawingFont.height);
  }

  /**
   * Create d3 tickFormat based on the distance between ticks
   * @param {Number} tickStep - Distance between ticks
   * @return {Object}
   * @private
   */
  _createTickFormatter(tickStep) {
    if (this.viewer.figure?.layout) {
      const {bp} = this._referenceUnit;
      const precision = d3.precisionFixed(Math.max(1, tickStep) / bp);
      const number = d3.format(`.${precision}~f`);
      return value => number(value / bp);
    }
    let tickFormat, tickPrecision;
    if (tickStep <= 50) {
      tickFormat = d3.formatPrefix(',.0', 1);
    } else if (tickStep <= 50e3) {
      tickPrecision = d3.precisionPrefix(tickStep, 1e3);
      tickFormat = d3.formatPrefix(`.${tickPrecision}`, 1e3);
    } else if (tickStep <= 50e6) {
      tickPrecision = d3.precisionPrefix(tickStep, 1e6);
      tickFormat = d3.formatPrefix(`.${tickPrecision}`, 1e6);
    } else if (tickStep <= 50e9) {
      tickPrecision = d3.precisionPrefix(tickStep, 1e9);
      tickFormat = d3.formatPrefix(`.${tickPrecision}`, 1e9);
    }
    return tickFormat;
  }

  // Below the zoomFactorCutoff, all ticks are calculated for the entire map
  // Above the zoomFactorCutoff, ticks are created for the visible range
  _updateTicks(innerCenterOffset, outerCenterOffset) {
    const zoomFactorCutoff = 5;
    const sequenceLength = this.sequence.length;
    let start = 0;
    let stop = 0;
    let majorTicks = [];
    let majorTickStep = 0;
    let minorTicks = [];
    let minorTickStep = 0;
    let tickCount = this.tickCount;

    // Find start and stop to create ticks
    if (this.viewer.zoomFactor < zoomFactorCutoff) {
      start = 1;
      stop = sequenceLength;
    } else {
      tickCount = Math.ceil(tickCount / 2);
      const innerRange = this.canvas.visibleRangeForCenterOffset(innerCenterOffset);
      const outerRange = this.canvas.visibleRangeForCenterOffset(outerCenterOffset);
      if (innerRange && outerRange) {
        const mergedRange = innerRange.mergeWithRange(outerRange);
        start = mergedRange.start;
        stop = mergedRange.stop;
      } else if (innerRange) {
        start = innerRange.start;
        stop = innerRange.stop;
      } else if (outerRange) {
        start = outerRange.start;
        stop = outerRange.stop;
      }
    }

    if (this.coordinateSystem === 'contig' || this.viewer.figure?.layout) {
      this._updateGridTicks(start, stop, tickCount);
      return;
    }

    // Create Major ticks and tickStep
    if (stop > start) {
      majorTicks = majorTicks.concat( d3.ticks(start, stop, tickCount) );
      majorTickStep = d3.tickStep(start, stop, tickCount);
    } else if (stop < start) {
      // Ratio of the sequence length before 0 to sequence length after zero
      // The number of ticks will for each region will depend on this ratio
      const tickCountRatio = (sequenceLength - start) / this.sequence.lengthOfRange(start, stop);
      const ticksBeforeZero = Math.round(tickCount * tickCountRatio);
      const ticksAfterZero = Math.round(tickCount * (1 - tickCountRatio)) * 2; // Multiply by 2 for a margin of safety
      if (ticksBeforeZero > 0) {
        majorTicks = majorTicks.concat( d3.ticks(start, sequenceLength, ticksBeforeZero) );
        majorTickStep = Math.round(d3.tickStep(start, sequenceLength, ticksBeforeZero));
        for (let i = 1; i <= ticksAfterZero; i ++) {
          if (majorTickStep * i < start) {
            majorTicks.push( majorTickStep * i );
          }
        }
      } else {
        majorTicks = majorTicks.concat( d3.ticks(1, stop, tickCount) );
        majorTickStep = Math.round(d3.tickStep(1, stop, tickCount));
      }
    }

    // Find Minor ticks
    minorTicks = [];
    if ( !(majorTickStep % 5) ) {
      minorTickStep = majorTickStep / 5;
    } else if ( !(majorTickStep % 2) ) {
      minorTickStep = majorTickStep / 2;
    } else {
      minorTickStep = 0;
    }
    if (minorTickStep) {
      if (this.sequence.lengthOfRange(majorTicks[majorTicks.length - 1], majorTicks[0]) <= 3 * majorTickStep) {
        start = 0;
        stop = sequenceLength;
      } else {
        start = majorTicks[0] - majorTickStep;
        stop = majorTicks[majorTicks.length - 1] + majorTickStep;
      }
      if (start < stop) {
        for (let tick = start; tick <= stop; tick += minorTickStep) {
          if (tick % majorTickStep) {
            minorTicks.push(tick);
          }
        }
      } else {
        for (let tick = start; tick <= sequenceLength; tick += minorTickStep) {
          if (tick % majorTickStep) {
            minorTicks.push(tick);
          }
        }
        for (let tick = 0; tick <= stop; tick += minorTickStep) {
          if (tick % majorTickStep) {
            minorTicks.push(tick);
          }
        }
      }
    }
    this._majorTicks = majorTicks;
    this._majorTickStep = majorTickStep;
    this._minorTicks = minorTicks;
    this._minorTickStep = minorTickStep;
    this._tickFormater = this._createTickFormatter(majorTickStep);
  }

  /**
   * Generate whole-base ticks on one regular grid, including across the origin.
   * Contig coordinates restart the grid at each contig with the same interval.
   * @param {Number} start - First visible map bp; greater than stop means wrapping.
   * @param {Number} stop - Last visible map bp; zero means no visible sequence.
   * @param {Number} tickCount - Approximate number of major ticks across the view.
   * @returns {undefined}
   * @private
   */
  _updateGridTicks(start, stop, tickCount) {
    this._majorTicks = [];
    this._minorTicks = [];
    this._contigOrigins = new Set();
    this._contigTickValues = new Map();
    this._majorTickStep = 0;
    this._minorTickStep = 0;
    this._tickFormater = this._createTickFormatter(0);
    if (start < 1 || stop < 1 || !(tickCount > 0)) { return; }

    const length = this.sequence.lengthOfRange(start, stop);
    const majorStep = Math.max(1, d3.tickStep(0, Math.max(1, length - 1), tickCount));
    if (!Number.isFinite(majorStep)) { return; }
    const minorStep = majorStep % 5 === 0 ? majorStep / 5 : majorStep % 2 === 0 ? majorStep / 2 : 0;
    this._majorTickStep = majorStep;
    this._minorTickStep = minorStep;
    this._tickFormater = this._createTickFormatter(majorStep);
    const ranges = start > stop ? [[start, this.sequence.length], [1, stop]] : [[start, stop]];
    const local = this.coordinateSystem === 'contig';
    const contigs = local ? this.sequence.contigs() : [this.sequence.mapContig];
    for (const [rangeStart, rangeStop] of ranges) {
      for (const contig of contigs) {
        if (!contig.visible || contig.length < 1) { continue; }
        const offset = local ? contig.lengthOffset : 0;
        const localStart = Math.max(1, Math.ceil(rangeStart - offset));
        const localStop = Math.min(contig.length, Math.floor(rangeStop - offset));
        if (localStart > localStop) { continue; }
        if (local && localStart === 1) { this._contigOrigins.add(offset + 1); }
        for (let tick = Math.ceil(localStart / majorStep) * majorStep; tick <= localStop; tick += majorStep) {
          this._majorTicks.push(offset + tick);
          if (local) { this._contigTickValues.set(offset + tick, tick); }
        }
        if (minorStep) {
          for (let tick = Math.ceil(localStart / minorStep) * minorStep; tick <= localStop; tick += minorStep) {
            if (tick !== 1 && tick % majorStep) { this._minorTicks.push(offset + tick); }
          }
        }
      }
    }
  }

  /**
   * Format a generated major tick using the selected coordinate system.
   * @param {Number} bp - Major tick position in map coordinates.
   * @returns {String} Tick label without the bp suffix. Does not change state.
   * @private
   */
  _labelForTick(bp) {
    const value = this.coordinateSystem === 'contig' ? this._contigTickValues.get(bp) : bp;
    return this.tickFormater(value);
  }

  /**
   * Refresh tick positions and formatting before labels are measured for this view.
   * @param {Number} innerCenterOffset - Inner ruler offset before spacing.
   * @param {Number} outerCenterOffset - Outer ruler offset before spacing.
   * @returns {void} Updates the visible ruler's tick data without drawing.
   * @private
   */
  prepareTicks(innerCenterOffset, outerCenterOffset) {
    this._figureLabelRows = undefined;
    this._unitLabel = undefined;
    if (!this.visible) { return; }
    const inner = innerCenterOffset - this.spacing, outer = outerCenterOffset + this.spacing;
    this._updateTicks(inner, outer);
    if (!this.viewer.figure?.layout) { return; }
    const ctx = this.canvas.context('foreground');
    if (this.viewer.format === 'linear') {
      this._figureLabelRows = {};
      for (const [side, offset, labelSide] of [['inner', inner, 'inside'], ['outer', outer, 'outside']]) {
        if (this.labelPosition !== labelSide && this.labelPosition !== 'both') { continue; }
        this._figureLabelRows[side] = this._spacedTicks(ctx, offset, side);
      }
    }
    this._unitLabel = this._placeUnitLabel(ctx, inner, outer);
  }

  /**
   * Padded rectangle reserved for the shared unit on the current drawing surface.
   * @private
   */
  get _unitLabelBounds() { return this._unitLabel ? [this._unitLabel] : []; }

  /**
   * Place one horizontal axis title inside the logical canvas, clear of authored overlays.
   * @private
   */
  _placeUnitLabel(ctx, inner, outer) {
    const {canvas, drawingFont: font, viewer} = this;
    const {width, height} = canvas;
    const pad = UNIT_PADDING;
    const unit = this._referenceUnit.symbol;
    let text = `Position (${unit})`;
    if (font.width(ctx, text) + 2 * pad > width) { text = unit; }
    const w = font.width(ctx, text) + 2 * pad, h = font.height * 1.25 + 2 * pad;
    const box = (x, y) => ({x, y, width: w, height: h, text});
    const right = Math.max(0, width - w), bottom = Math.max(0, height - h);
    const corners = [box(0, bottom), box(right, bottom), box(0, 0), box(right, 0)];
    const overlays = labelOverlayBounds(viewer);
    const candidates = [];
    let clearOfMap;
    if (viewer.format === 'linear') {
      const above = canvas.pointForBp(1, outer + this.rulerPadding).y - h;
      const below = canvas.pointForBp(1, inner - this.rulerPadding).y;
      const top = above - (this._figureLabelRows.outer?.length ? font.height * 1.25 : 0);
      const base = below + (this._figureLabelRows.inner?.length ? font.height * 1.25 : 0);
      for (const y of this.labelPosition === 'outside' ? [top, base] : [base, top]) {
        candidates.push(box(0, y), box(right, y));
      }
      clearOfMap = b => b.y <= top || b.y >= base;
    } else {
      const center = canvas.pointForBp(1, 0);
      const halfDiagonal = Math.hypot(w, h) / 2;
      const room = this.rulerPadding + this._labelDepth(ctx) + LABEL_HALO_WIDTH / 2;
      let {x, y} = center;
      if (viewer.centerLine?.visible) {
        // Keep the title behind the start of the radial center line.
        const bp = canvas.bpForCanvasCenter({float: true, gap: 'none'});
        if (bp !== undefined) {
          const angle = viewer.scale.bp(bp);
          x -= Math.cos(angle) * (halfDiagonal + viewer.centerLine.thickness);
          y -= Math.sin(angle) * (halfDiagonal + viewer.centerLine.thickness);
        }
      }
      candidates.push(box(x - w / 2, y - h / 2));
      clearOfMap = b => {
        const distance = Math.hypot(b.x + w / 2 - center.x, b.y + h / 2 - center.y);
        return distance + halfDiagonal <= inner - room || distance - halfDiagonal >= outer + room;
      };
    }
    candidates.push(...corners, box(right / 2, bottom), box(right / 2, 0));
    const available = candidates.filter(b => b.x >= 0 && b.y >= 0 && b.x <= right && b.y <= bottom &&
      !overlays.some(other => boxesOverlap(b, other, 0)));
    return available.find(clearOfMap) || available[0] || corners[0];
  }

  /** Find the nearest top edge that clears the printed ruler on the caption's chosen side. @private */
  _topForFigureCaption(box) {
    const y = box.y;
    const {mapOffset: offset, lengthPercent} = box.position.value;
    const row = this._figureLabelRows?.[offset < 0 ? 'inner' : 'outer'];
    if (!row || offset === undefined || (offset === 0 && lengthPercent === 50)) { return y; }
    // The center-caption anchor is independent of the map edges. Edge captions
    // keep their genomic position and move only as far as the figure permits.
    const gap = LABEL_HALO_WIDTH / 2 + 2;
    const label = row.find(label => boxesOverlap(box, label.box, gap))?.box;
    if (!label) { return y; }
    return offset < 0 ? Math.max(y, Math.min(label.y + label.height + gap, this.canvas.height - box.height)) :
      Math.min(y, Math.max(0, label.y - gap - box.height));
  }

  draw(innerCenterOffset, outerCenterOffset, layer = 'map', ticksPrepared = false) {
    if (this.visible) {
      if (!ticksPrepared) { this.prepareTicks(innerCenterOffset, outerCenterOffset); }
      innerCenterOffset -= this.spacing;
      outerCenterOffset += this.spacing;
      const insideLabels = ['inside', 'both'].includes(this.labelPosition);
      const outsideLabels = ['outside', 'both'].includes(this.labelPosition);
      this.drawForCenterOffset(innerCenterOffset, 'inner', insideLabels, layer);
      this.drawForCenterOffset(outerCenterOffset, 'outer', outsideLabels, layer);
      if (this._unitLabel) {
        const ctx = this.canvas.context(layer);
        const {text, x, y} = this._unitLabel;
        // The two ruler sides share a single editable text element in SVG.
        ctx.fillText(text, x + UNIT_PADDING, y + UNIT_PADDING + this.drawingFont.height);
      }
    }
  }


  drawForCenterOffset(centerOffset, position = 'inner', drawLabels = true, layer = 'map') {
    const ctx = this.canvas.context(layer);
    const direction = position === 'inner' ? -1 : 1;
    const tickLength = direction * this.tickLength;
    // ctx.fillStyle = 'black'; // Label Color
    ctx.fillStyle = this.color.rgbaString; // Label Color
    ctx.font = this.drawingFont.css;
    ctx.textAlign = 'left';
    // ctx.textBaseline = 'top';
    ctx.textBaseline = 'alphabetic'; // The default baseline works best across canvas and svg
    const printedTicks = drawLabels && this.viewer.figure?.layout ?
      new Set((this._figureLabelRows?.[position] ?? this._spacedTicks(ctx, centerOffset, position)).map(label => label.bp)) : undefined;
    // Mark the map origin, or the visible origin of each contig.
    const origins = this.coordinateSystem === 'contig' ? this._contigOrigins : new Set([1]);
    for (const bp of origins) {
      this.canvas.radiantLine(layer, bp, centerOffset, tickLength, this.tickWidth * 2, this.color.rgbaString, this.lineCap);
    }
    // Draw Major ticks
    this.majorTicks.forEach( (bp) => {
      if (this.coordinateSystem === 'map' || !origins.has(bp)) {
        this.canvas.radiantLine(layer, bp, centerOffset, tickLength, this.tickWidth, this.color.rgbaString, this.lineCap);
      }
      if (drawLabels && (!printedTicks || printedTicks.has(bp))) {
        const label = this._labelForTick(bp);
        this.drawLabel(bp, label, centerOffset, position, layer);
      }
    });
    // Draw Minor ticks
    for (const bp of this.minorTicks) {
      if (bp > this.sequence.length) { break; }
      if (this.layout.segmentedMap && bp < 1) { continue; }
      this.canvas.radiantLine(layer, bp, centerOffset, direction * this.minorTickLength, this.minorTickWidth, this.color.rgbaString, this.lineCap);
    }
  }

  drawLabel(bp, label, centerOffset, position = 'inner', layer = 'map') {
    const ctx = this.canvas.context(layer);
    label = this._tickText(label);
    if (this.labelOrientation === 'curved' && this.viewer.format === 'circular') {
      this.drawCurvedLabel(bp, label, centerOffset, position, layer);
      return;
    }

    const box = this._horizontalLabelBox(ctx, bp, label, centerOffset, position);
    if (box) { this._drawHorizontalLabel(ctx, label, box.x, box.y + this.drawingFont.height); }
  }

  _horizontalLabelBox(ctx, bp, label, centerOffset, position) {
    const direction = position === 'inner' ? -1 : 1;
    const labelAnchor = this.canvas.pointForBp(bp, centerOffset + (direction * this.rulerPadding));
    const attachmentPosition = this.layout.clockPositionForBp(bp, position === 'outer');
    const labelWidth = this.drawingFont.width(ctx, label);
    const labelPt = utils.rectOriginForAttachementPoint(labelAnchor, attachmentPosition, labelWidth, this.drawingFont.height);
    if (this.viewer.figure._drawingRecord && this.viewer.format === 'linear') {
      // An interval can end exactly on a major tick. Keep its printed value legible.
      if (labelAnchor.x < -0.5 || labelAnchor.x > this.canvas.width + 0.5) { return; }
      labelPt.x = utils.constrain(labelPt.x, 1, Math.max(1, this.canvas.width - labelWidth - 1));
    }
    // The alphabetic baseline is one font height below the top. Include descenders in collision checks.
    return {...labelPt, width: labelWidth, height: this.drawingFont.height * 1.25};
  }

  _drawHorizontalLabel(ctx, label, x, y) {
    this.canvas.drawText(ctx, label, x, y, {
      haloColor: this.viewer.settings.backgroundColor.rgbaString,
      haloWidth: LABEL_HALO_WIDTH,
    });
  }

  _curvedLabelMeasurement(ctx, label) {
    const key = `${this.drawingFont.css}\n${label}`;
    let measurement = this._curvedLabelMeasurementCache.get(key);
    if (!measurement) {
      ctx.font = this.drawingFont.css;
      const characters = Array.from(label);
      const widths = characters.map(character => Math.max(1, ctx.measureText(character).width));
      measurement = {
        characters,
        widths,
        totalWidth: widths.reduce((sum, width) => sum + width, 0),
      };
      if (this._curvedLabelMeasurementCache.size >= CURVED_LABEL_CACHE_LIMIT) {
        this._curvedLabelMeasurementCache.clear();
      }
      this._curvedLabelMeasurementCache.set(key, measurement);
    }
    return measurement;
  }

  _curvedLabelRadius(centerOffset, position) {
    const radialDirection = position === 'inner' ? -1 : 1;
    return centerOffset + radialDirection * (this.rulerPadding + this.drawingFont.height / 2);
  }

  /**
   * Fit numeric labels on one ruler side, including the gap across a circular origin.
   * @private
   */
  _spacedTicks(ctx, centerOffset, position) {
    const curved = this.viewer.format === 'circular' && this.labelOrientation === 'curved';
    const radius = this._curvedLabelRadius(centerOffset, position);
    const gap = LABEL_HALO_WIDTH + this.drawingFont.width(ctx, ' ');
    const labels = this.majorTicks.map(bp => {
      const text = this._tickText(this._labelForTick(bp));
      const value = this.coordinateSystem === 'contig' ? this._contigTickValues.get(bp) : bp;
      // Give coarser multiples of the original tick interval first choice.
      const index = Math.round(value / this.majorTickStep);
      let stride = 1;
      while (stride < this.majorTicks.length && index % (2 * stride) === 0) { stride *= 2; }
      const label = {bp, stride, angle: this.viewer.scale.bp(bp)};
      if (curved) { label.width = this._curvedLabelMeasurement(ctx, text).totalWidth; }
      else { label.box = this._horizontalLabelBox(ctx, bp, text, centerOffset, position); }
      return label;
    }).filter(label => curved || label.box).sort((a, b) => b.stride - a.stride || a.bp - b.bp);
    const crowded = (a, b) => {
      if (!curved) { return boxesOverlap(a.box, b.box, gap); }
      const angle = Math.abs(a.angle - b.angle) % FULL_TURN;
      const arc = Math.min(angle, FULL_TURN - angle) * radius;
      return arc < (a.width + b.width) / 2 + gap;
    };
    const placed = [];
    for (const label of labels) {
      if (curved && label.width + gap > FULL_TURN * radius) { continue; }
      if (!placed.some(other => crowded(label, other))) { placed.push(label); }
    }
    return placed;
  }

  drawCurvedLabel(bp, label, centerOffset, position, layer = 'map') {
    const ctx = this.canvas.context(layer);
    const labelCenterOffset = this._curvedLabelRadius(centerOffset, position);
    const measurement = this._curvedLabelMeasurement(ctx, label);
    this.canvas.drawTextAlongArc({
      layer,
      bp,
      centerOffset: labelCenterOffset,
      characters: measurement.characters,
      widths: measurement.widths,
      totalWidth: measurement.totalWidth,
      font: this.drawingFont.css,
      color: this.color.rgbaString,
      haloColor: this.viewer.settings.backgroundColor.rgbaString,
      haloWidth: LABEL_HALO_WIDTH,
    });
  }

  invertColors() {
    this.update({
      color: this.color.invert().rgbaString
    });
  }

  /**
   * Update ruler [attributes](#attributes).
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {Object} attributes - Object describing the properties to change
   */
  update(attributes) {
    this.viewer.updateRecords(this, attributes, {
      recordClass: 'Ruler',
      validKeys: ['color', 'font', 'coordinateSystem', 'labelPosition', 'labelOrientation', 'visible']
    });
    this.viewer.trigger('ruler-update', { attributes });
  }

  /**
   * Returns JSON representing the object
   */
  toJSON(options = {}) {
    const json = {
      font: this.font.string,
      color: this.color.rgbaString,
      coordinateSystem: this.coordinateSystem,
      labelPosition: this.labelPosition,
      labelOrientation: this.labelOrientation,
      // visible: this.visible
    };
    // Optionally add default values
    if (!this.visible || options.includeDefaults) {
      json.visible = this.visible;
    }
    return json;
  }

}

export default Ruler;
