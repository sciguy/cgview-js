//////////////////////////////////////////////////////////////////////////////
// Canvas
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

import Color from './Color';
import utils from './Utils';
import * as d3 from 'd3';

const AUTO_ARROW_MIN_LENGTH_PIXELS = 5;
const ADAPTIVE_BORDER_MIN_SIZE_PIXELS = 2;
const AUTO_BORDER_BLEND = 0.5;


/**
 * The canvas object controls the map layers and has methods for drawing and erasing on the layers.
 * Each layer is an HTML canvas element.
 *
 * <a name="layers"></a>
 * ### Layers
 *
 * Layer             | Description
 * ------------------|---------------
 * background        | for drawing behind the map
 * map               | main layer, where the map is drawn
 * labels            | external label renderers that animate independently of the map
 * foreground        | for drawing in front of the map (e.g. map-based captions/legend, centerLine)
 * canvas            | layer for drawing static components (e.g. canvas-based captions/legend)
 * debug             | layer to draw debug information
 * ui                | layer for capturing interactions
 */
class Canvas {


  /**
   * Create the Canvas object.
   * @param {Viewer} viewer - The viewer
   * @param {d3Element} container - D3 Element where canvas layers will be added
   * @param {Object} options - Possible properties: width [Default: 600], height [Default: 600]
   */
  constructor(viewer, container, options = {}) {
    this._viewer = viewer;
    this.width = utils.defaultFor(options.width, 600);
    this.height = utils.defaultFor(options.height, 600);

    // Create layers
    this.determinePixelRatio(container);
    this._layerNames = ['background', 'map', 'labels', 'foreground', 'canvas', 'debug', 'ui'];
    this._layers = this.createLayers(container, this._layerNames, this._width, this._height);

    // This value is used to restrict the draw range for testing (see _testDrawRange)
    this._drawRange = 0.4;
    // Minimum arc length for drawing (in pixels) when minArcLength is 0
    this._pixelLengthThreshold = 0.1; // pixels
  }

  /**
   * @member {Number} - Get the pixel ratio for the canvas.
   */
  get pixelRatio() {
    return this._pixelRatio;
  }

  /**
   * Determines the pixel ratio for the provided d3 element.
   * @param {d3Element} container - D3 Element
   * @private
   */
  determinePixelRatio(container) {
    const testNode = container.append('canvas')
      .style('position',  'absolute')
      .style('top',  0)
      .style('left',  0)
      .attr('width', this._width)
      .attr('height', this._height).node();
    // Check for canvas support
    if (testNode.getContext) {
      // Get pixel ratio and upscale canvas depending on screen resolution
      // http://www.html5rocks.com/en/tutorials/canvas/hidpi/
      this._pixelRatio = utils.getPixelRatio(testNode);
    } else {
      container.html('<h3>CGView requires Canvas, which is not supported by this browser.</h3>');
    }
    d3.select(testNode).remove();
  }

  /**
   * Creates a layer for each element in layerNames.
   * @param {d3Element} container - D3 Element
   * @param {Array} layerNames - Array of layer names
   * @param {Number} width - Width of each layer
   * @param {Number} height - Height of each layer
   * @param {Boolean} scaleLayer - Sclaes the layers basedon the pixel ratio [Default: true]
   * @private
   */
  createLayers(container, layerNames, width, height, scaleLayers = true) {
    const layers = {};

    for (let i = 0, len = layerNames.length; i < len; i++) {
      const layerName = layerNames[i];
      const zIndex = (i + 1) * 10;
      const node = container.append('canvas')
        .classed('cgv-layer', true)
        .classed(`cgv-layer-${layerName}`, true)
        .style('z-index',  zIndex)
        .style('user-select', 'none')
        .style('-webkit-user-select', 'none')
        .style('-webkit-user-drag', 'none')
        .attr('draggable', false)
        .attr('width', width)
        .attr('height', height).node();

      if (scaleLayers) {
        utils.scaleResolution(node, this.pixelRatio);
      }

      // Set viewer context
      const ctx = node.getContext('2d');

      // Consider this to help make linear horizontal lines cleaner
      // ctx.translate(0.5, 0.5);

      layers[layerName] = { ctx: ctx, node: node };
    }
    return layers;
  }

  /**
   * Resize all layers to a new width and height.
   * @param {Number} width - New width for each layer
   * @param {Number} height - New height for each layer
   */
  resize(width, height) {
    this.width = width;
    this.height = height;
    this.resizeLayers();
    this.layout.updateScales();
  }

  /** Resize the live backing layers at the current logical size, preserving the map's coordinate scales. @private */
  resizeLayers() {
    const {width, height} = this;
    const figure = this.viewer.figure;
    const ratio = figure._drawingRecord ? figure._screenPixelRatio : this.pixelRatio;
    for (const layerName of this.layerNames) {
      const layerNode = this.layers(layerName).node;
      layerNode.style.width = `${width}px`;
      layerNode.style.height = `${height}px`;

      if (figure._drawingRecord) {
        layerNode.width = Math.max(1, Math.round(width * ratio));
        layerNode.height = Math.max(1, Math.round(height * ratio));
        const ctx = layerNode.getContext('2d');
        ctx.setTransform(layerNode.width / width, 0, 0, layerNode.height / height, 0, 0);
        ctx.textRendering = 'geometricPrecision';
      } else {
        layerNode.width = width;
        layerNode.height = height;
        utils.scaleResolution(layerNode, this.pixelRatio);
      }
    }
  }

  /**
   * Resolve a mouse or touch event to logical canvas coordinates after display fitting.
   * @param {Event} event Browser mouse, wheel, pointer or touch event.
   * @returns {{x: number, y: number}} Logical position relative to the UI layer.
   */
  pointForEvent(event) {
    const touches = event.touches;
    if (touches?.length || this.viewer.figure._drawingRecord) {
      const rect = this.node('ui').getBoundingClientRect();
      const points = touches?.length ? Array.from(touches) : [event];
      if (rect.width && rect.height && Number.isFinite(points[0].clientX)) {
        const x = points.reduce((sum, p) => sum + p.clientX, 0) / points.length;
        const y = points.reduce((sum, p) => sum + p.clientY, 0) / points.length;
        return {x: (x - rect.left) * this.width / rect.width, y: (y - rect.top) * this.height / rect.height};
      }
    }
    return {x: event.offsetX, y: event.offsetY};
  }

  /**
   * @member {Viewer} - Get the viewer.
   */
  get viewer() {
    return this._viewer;
  }

  /**
   * @member {Layout} - Get the layout.
   */
  get layout() {
    return this.viewer.layout;
  }

  /**
   * @member {Array} - Get the names of the layers.
   */
  get layerNames() {
    return this._layerNames;
  }

  /**
   * @member {Sequence} - Get the sequence.
   */
  get sequence() {
    return this.viewer.sequence;
  }

  /**
   * @member {Number} - Get the width of the canvas. Changing this value will not resize the layers. Use [resize](#resize) instead.
   */
  get width() {
    return this._width;
  }

  set width(width) {
    this._width = width;
  }

  /**
   * @member {Number} - Get the width of the canvas. Changing this value will not resize the layers. Use [resize](#resize) instead.
   */
  get height() {
    return this._height;
  }

  set height(height) {
    this._height = height;
  }

  /**
   * @member {String} - Get or set the cursor style for the mouse when it's on the canvas.
   */
  get cursor() {
    return d3.select(this.node('ui')).style('cursor');
  }

  set cursor(value) {
    d3.select(this.node('ui')).style('cursor', value);
  }

  /**
   * Clear the viewer canvas.
   * @param {String} layerName - Name of layer to clear [Default: 'map']. A special value of 'all' will clear all the layers.
   */
  clear(layerName = 'map') {
    if (layerName === 'all') {
      for (let i = 0, len = this.layerNames.length; i < len; i++) {
        this.clear(this.layerNames[i]);
      }
    } else if (layerName === 'background') {
      const {ctx, node} = this.layers('background');
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.fillStyle = this.viewer.settings.backgroundColor.rgbaString;
      if (this.viewer.figure?._fillPreviewBackground(node, ctx.fillStyle)) { return; }
      ctx.fillRect(0, 0, this.width, this.height);
    } else {
      // this.context(layerName).clearRect(0, 0, this.width, this.height);
      if (this._testDrawRange) {
        this.context(layerName).clearRect(0, 0, this.width / this._drawRange, this.height / this._drawRange);
      } else {
        this.context(layerName).clearRect(0, 0, this.width, this.height);
      }
    }
  }

  /**
   * Return the screen-space arrowhead length used by {@link Canvas#drawElement}.
   * Auto arrows preserve a short body and collapse to an arc when the whole
   * feature is below that threshold.
   * @param {Object} options - Arrow geometry.
   * @param {Boolean} [options.autoArrow=false] - Apply automatic arrow sizing.
   * @param {Number} options.centerOffset - Distance from the map center.
   * @param {Number} options.featureLengthBp - Drawn feature length in bp.
   * @param {Number} options.width - Drawn feature thickness in pixels.
   * @return {Number} Arrowhead length in pixels, or 0 for an auto arc.
   * @private
   */
  arrowHeadLengthPixels(options = {}) {
    const {
      autoArrow = false,
      centerOffset,
      featureLengthBp,
      width = 1,
    } = options;
    const configuredLength = width * this.viewer.settings.arrowHeadLength;
    if (!autoArrow) { return configuredLength; }

    const pixelsPerBp = this.pixelsPerBp(centerOffset);
    if (!Number.isFinite(pixelsPerBp) || pixelsPerBp <= 0) { return 0; }
    const availableLength = (featureLengthBp * pixelsPerBp) - AUTO_ARROW_MIN_LENGTH_PIXELS;
    return Math.max(0, Math.min(configuredLength, availableLength));
  }

  /**
   * Blend an element fill toward the black or white that contrasts most with
   * the map background, preserving fill opacity. Translucent backgrounds are
   * evaluated over white. Inputs are unchanged; results are cached by fill and
   * the current background so legend and background edits take effect on redraw.
   * @param {String} color - Element fill, normally the feature's legend color.
   * @returns {String} Automatic border color as an RGBA string.
   * @private
   */
  _automaticBorderColor(color) {
    const background = this.viewer.settings.backgroundColor;
    if (this._automaticBorderColors?.background !== background.rgbaString) {
      this._automaticBorderColors = {
        background: background.rgbaString,
        target: background.compositeOver('white').contrastColor().rgb.r,
        colors: new Map(),
      };
    }
    const {colors, target} = this._automaticBorderColors;
    if (!colors.has(color)) {
      const {r, g, b, a} = new Color(color).rgba;
      const blend = channel => Math.round(channel + ((target - channel) * AUTO_BORDER_BLEND));
      colors.set(color, new Color({r: blend(r), g: blend(g), b: blend(b), a}).rgbaString);
    }
    return colors.get(color);
  }

  /**
   * Draws an arc or arrow on the map.
   *
   * @param {Object} options - Drawing options
   * @param {String} [options.layer='map'] - Name of layer to draw element on
   * @param {Number} options.start - Start position (bp) of element
   * @param {Number} options.stop - Stop position (bp) of element
   * @param {Number} options.centerOffset - Distance from center of map to draw element
   * @param {String} [options.color='#000000'] - A string describing the color. {@link Color} for details.
   * @param {Number} [options.width=1] - Width of element
   * @param {String} [options.decoration='arc'] - How the element should be drawn.
   *   Values: 'arc', 'clockwise-arrow', 'counterclockwise-arrow', 'none'
   * @param {Boolean} [options.autoArrow=false] - Draw a short directional element as an
   *   arc, then grow its arrowhead while preserving the minimum arc length
   * @param {Boolean} [options.showShading] - Should the element be drawn with shading
   *   [Default: value from settings {@link Settings#showShading}]
   * @param {Boolean} [options.showBorder] - Should the element be drawn with a border
   *   [Default: value from settings {@link Settings#showBorder}]
   * @param {String} [options.borderColor] - Override the settings border color.
   *   When neither provides a color, derive it from the element fill and background.
   * @param {Number} [options.borderThickness] - Fixed border width in screen pixels,
   *   overriding the settings width and adaptive sizing.
   * @param {Number} [options.shadingWidth] - Shaded edge width in screen pixels.
   * @param {Boolean} [options.fast=false] - Fast drawing mode
   * @param {Boolean} [options.selected=false] - Is the element selected
   * @param {Number} [options.minArcLength] - Minimum arc length in pixels
   *   [Default: value from legend {@link Legend#defaultMinArcLength}]
   * @private
   */
  // Decoration: arc, clockwise-arrow, counterclockwise-arrow, none
  //
  // - clockwise-arrow (drawn clockwise from arcStartBp; direction = 1):
  //
  //       arcStartBp (feature start)      arcStopBp
  //              |                        |
  //              --------------------------  arrowTipBp
  //              |                          \|
  //              |                           x - arrowTipPt (feature stop)
  //              |                          /
  //              -------------------------x
  //                                       |
  //                                       innerArcStartPt
  //
  // - counterclockwise-arrow (drawn counterclockwise from arcStartBp; direction = -1):
  //
  //                     arcStopBp                      arcStartBp (feature stop)
  //                            |                        |
  //                arrowTipBp   -------------------------
  //                         | /                         |
  //            arrowTipPt - x                           |
  //       (feature start)    \                          |
  //                            x-------------------------
  //                            |
  //                            innerArcStartPt
  //
  // If the zoomFactor gets too large, the arc drawing becomes unstable.
  // (ie the arc wiggle in the map as zooming)
  // So when the zoomFactor is large, switch to drawing lines ([path](#path) handles this).

  drawElement(options = {}) {
    const mapping = this.layout?.segmentedMap;
    if (!mapping) { return this._drawElement(options); }
    const pieces = mapping.rangesFor(options.start, options.stop);
    pieces.forEach((piece, index) => {
      let decoration = options.decoration;
      // A split feature keeps its arrow only at its biological terminal end.
      if ((decoration === 'clockwise-arrow' && index < pieces.length - 1) ||
        (decoration === 'counterclockwise-arrow' && index > 0)) {
        decoration = 'arc';
      }
      this._drawElement({...options, ...piece, decoration});
    });
  }

  /**
   * Draw one continuous element, bounded by its segment when present.
   * @private
   */
  _drawElement(options = {}) {
    const settings = this.viewer.settings;
    let {
      layer = 'map',
      start,
      stop,
      centerOffset,
      color = '#000000',
      width = 1,
      decoration = 'arc',
      autoArrow = false,
      showShading = settings.showShading,
      shadingWidth,
      showBorder = settings.showBorder,
      borderColor = settings.borderColor?.rgbaString,
      borderThickness,
      fast = false,
      selected = false,
      minArcLength = this.viewer.legend.defaultMinArcLength,
      segment,
    } = options;

    const path = (...args) => {
      if (segment) { args[6] = segment; }
      return this.path(...args);
    };
    const pointForBp = (...args) => {
      if (segment) { args[2] = segment; }
      return this.pointForBp(...args);
    };
    const constrainEdges = () => {
      if (segment) {
        start = Math.max(start, segment.start - 0.5);
        stop = Math.min(stop, segment.stop + 0.5);
      }
    };

    // Nothing to draw
    if (decoration === 'none') { return; }

    // Canvas context
    const ctx = this.context(layer);
    ctx.lineCap = 'butt';
    // ctx.lineJoin = 'round';


    // Shading settings
    const shadowFraction = 0.10;
    const shadowColorDiff = 0.15;
    const shadowWidth = Math.min(
      width / 2,
      Math.max(0, Number(utils.defaultFor(shadingWidth, width * shadowFraction)) || 0),
    );

    // When drawing elements (arcs or arrows), the element should be offset by
    // half a bp on each side. This will allow single base features to be
    // drawn. It also reduces ambiguity for where features start/stop.
    // For example, if the start and stop is 10, the feature will be drwan from
    // 9.5 to 10.5.
    start -= 0.5;
    stop += 0.5;

    // Measure before minimum arc/arrow lengths enlarge barely visible features.
    const figureWidth = this.viewer.figure?.lineWidth('featureOutline');
    const configuredBorderWidth = Number(borderThickness ?? figureWidth ?? settings.borderThickness);
    let borderWidth = Number.isFinite(configuredBorderWidth) ? Math.max(0, configuredBorderWidth) : 0;
    const selectedBorderDash = [3, 1];
    if (showBorder && !selected && borderThickness === undefined && figureWidth === undefined && settings.adaptiveBorderThickness) {
      const lengthPixels = this.sequence.lengthOfRange(start, stop) * this.pixelsPerBp(centerOffset);
      const availableSize = Math.max(0, Math.min(lengthPixels, width) - ADAPTIVE_BORDER_MIN_SIZE_PIXELS);
      // Each edge uses at most a quarter of the available smaller dimension,
      // leaving space for the feature fill as its border grows.
      const zoomMultiplier = Math.min(this.viewer.zoomFactor, 2) / 2;
      borderWidth = Math.min(borderWidth, availableSize / 4) * zoomMultiplier;
    }
    if (selected) { borderWidth = 2.5; }
    // Canvas ignores a zero lineWidth, so omit the stroke and its inset geometry.
    const drawBorder = selected || (showBorder && borderWidth > 0);
    if (drawBorder && borderColor == null) {
      borderColor = this._automaticBorderColor(color);
    }

    let autoArrowHeadLengthPixels;
    const isDirectionalArrow = decoration === 'clockwise-arrow' ||
      decoration === 'counterclockwise-arrow';
    if (autoArrow && isDirectionalArrow) {
      const featureLengthBp = this.sequence.lengthOfRange(start, stop);
      const featureLengthPixels = featureLengthBp * this.pixelsPerBp(centerOffset);
      if (featureLengthPixels <= AUTO_ARROW_MIN_LENGTH_PIXELS) {
        decoration = 'arc';
      } else {
        autoArrowHeadLengthPixels = this.arrowHeadLengthPixels({
          autoArrow,
          centerOffset,
          featureLengthBp,
          width,
        });
      }
    }

    if (decoration === 'arc') {
      // Adjust feature start and stop based on minimum arc length.
      // Minimum arc length refers to the minimum size (in pixels) an arc will be drawn.
      // At some scales, small features will have an arc length of a fraction
      // of a pixel. In these cases, the arcs are hard to see.
      // A minArcLength of 0 means no adjustments will be made.
      // const minArcLengthPixels = settings.minArcLength;
      const minArcLengthPixels = utils.defaultFor(minArcLength, this.viewer.legend.defaultMinArcLength);
      const featureLengthBp = this.sequence.lengthOfRange(start, stop);
      const minArcLengthBp = minArcLengthPixels / this.pixelsPerBp(centerOffset);
      if ( featureLengthBp < minArcLengthBp ) {
        const middleBP = start + ( featureLengthBp / 2 );
        start = middleBP - (minArcLengthBp / 2);
        stop = middleBP + (minArcLengthBp / 2);
      }
      constrainEdges();

      // Skip drawing features that are too small to see (less than 0.1 pixels)
      // Only skip if minArcLengthPixels is 0 (i.e. no minimum length adjustment)
      const ppbp = this.pixelsPerBp(centerOffset);
      const featureLengthPx = featureLengthBp * ppbp;
      if (minArcLengthPixels === 0 && featureLengthPx < this._pixelLengthThreshold) {
        return;
      }

      if (showShading && !fast) {
        // Main Arc
        const mainWidth = width - (2 * shadowWidth);
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = mainWidth;
        path(layer, centerOffset, start, stop);
        ctx.stroke();

        const shadowOffsetDiff = (mainWidth / 2) + (shadowWidth / 2);
        ctx.lineWidth = shadowWidth;
        // Highlight
        ctx.beginPath();
        ctx.strokeStyle = new Color(color).lighten(shadowColorDiff).rgbaString;
        path(layer, centerOffset + shadowOffsetDiff, start, stop);
        ctx.stroke();

        // Shadow
        ctx.beginPath();
        ctx.strokeStyle = new Color(color).darken(shadowColorDiff).rgbaString;
        path(layer, centerOffset - shadowOffsetDiff, start, stop);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        path(layer, centerOffset, start, stop);
        ctx.stroke();
      }

      if (drawBorder) {

        if (selected) {
          ctx.setLineDash(selectedBorderDash)
        }

        const halfMainWidth =  width * 0.5;
        // const borderWidth = 1;
        const adjustedBorderWidth = (borderWidth / 2);
        // const adjustedBorderWidth = borderWidth;
        ctx.beginPath();
        // ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = borderWidth;
        path(layer, centerOffset + halfMainWidth - adjustedBorderWidth, start, stop);

        // ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        // ctx.lineTo(shadowPt.x, shadowPt.y);
        path(layer, centerOffset - halfMainWidth + adjustedBorderWidth, stop, stop, true, 'noMoveTo');
        path(layer, centerOffset - halfMainWidth + adjustedBorderWidth, stop, start, true, 'noMoveTo');
        ctx.closePath();

        ctx.stroke();

        // Reset dash if Selected
        if (selected) {
          ctx.setLineDash([]);
        }
      }
    }

    // Looks like we're drawing an arrow
    if (decoration === 'clockwise-arrow' || decoration === 'counterclockwise-arrow') {
      // Determine Arrowhead length
      // Using width which changes according zoom factor upto a point
      const arrowHeadLengthPixels = autoArrowHeadLengthPixels ??
        this.arrowHeadLengthPixels({centerOffset, featureLengthBp: this.sequence.lengthOfRange(start, stop), width});
      let arrowHeadLengthBp = arrowHeadLengthPixels / this.pixelsPerBp(centerOffset);

      // If arrow head length is longer than feature length, adjust start and stop
      const featureLength = this.sequence.lengthOfRange(start, stop);
      if ( featureLength < arrowHeadLengthBp ) {
        const middleBP = start + ( featureLength / 2 );
        // Originally, the feature was adjusted to be the arrow head length.
        // However, this caused an issue with SVG drawing because the arc part of
        // the arrow would essentially be 0 bp. Drawing an arc of length 0 caused weird artifacts.
        // So here we add an additional 0.1 bp to the adjusted length.
        const adjustedFeatureHalfLength = (arrowHeadLengthBp + 0.1) / 2;
        start = middleBP - adjustedFeatureHalfLength;
        stop = middleBP + adjustedFeatureHalfLength;
      }
      constrainEdges();
      if (segment) { arrowHeadLengthBp = Math.min(arrowHeadLengthBp, stop - start); }

      // Set up drawing direction
      const arcStartBp = (decoration === 'clockwise-arrow') ? start : stop;
      const arrowTipBp = (decoration === 'clockwise-arrow') ? stop : start;
      const direction = (decoration === 'clockwise-arrow') ? 1 : -1;

      // Calculate important points
      const halfWidth = width / 2;
      const arcStopBp = arrowTipBp - (direction * arrowHeadLengthBp);
      const arrowTipPt = pointForBp(arrowTipBp, centerOffset);
      // const innerArcStartPt = pointForBp(arcStopBp, centerOffset - halfWidth);
      let innerArcStartPt;
      if (drawBorder) {
        innerArcStartPt = pointForBp(arcStopBp, centerOffset - halfWidth + (borderWidth / 2));
      } else {
        innerArcStartPt = pointForBp(arcStopBp, centerOffset - halfWidth);
      }

      if (showShading && !fast) {
        const halfMainWidth = (width / 2) - shadowWidth;
        const shadowPt = pointForBp(arcStopBp, centerOffset - halfMainWidth);

        // Main Arrow
        ctx.beginPath();
        ctx.fillStyle = color;
        path(layer, centerOffset + halfMainWidth, arcStartBp, arcStopBp, direction === -1);
        ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        ctx.lineTo(shadowPt.x, shadowPt.y);
        path(layer, centerOffset - halfMainWidth, arcStopBp, arcStartBp, direction === 1, 'noMoveTo');
        ctx.closePath();
        ctx.fill();

        // Highlight
        const highlightPt = pointForBp(arcStopBp, centerOffset + halfMainWidth);
        ctx.beginPath();
        ctx.fillStyle = new Color(color).lighten(shadowColorDiff).rgbaString;
        path(layer, centerOffset + halfWidth, arcStartBp, arcStopBp, direction === -1);
        ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        ctx.lineTo(highlightPt.x, highlightPt.y);
        path(layer, centerOffset + halfMainWidth, arcStopBp, arcStartBp, direction === 1, 'noMoveTo');
        ctx.closePath();
        ctx.fill();

        // Shadow
        ctx.beginPath();
        ctx.fillStyle = new Color(color).darken(shadowColorDiff).rgbaString;
        path(layer, centerOffset - halfWidth, arcStartBp, arcStopBp, direction === -1);
        ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        ctx.lineTo(shadowPt.x, shadowPt.y);
        path(layer, centerOffset - halfMainWidth, arcStopBp, arcStartBp, direction === 1, 'noMoveTo');
        ctx.closePath();
        ctx.fill();
      } else {
        // Draw arc with arrow head
        ctx.beginPath();
        ctx.fillStyle = color;
        path(layer, centerOffset + halfWidth, arcStartBp, arcStopBp, direction === -1);
        ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        ctx.lineTo(innerArcStartPt.x, innerArcStartPt.y);
        path(layer, centerOffset - halfWidth, arcStopBp, arcStartBp, direction === 1, 'noMoveTo');
        ctx.closePath();
        ctx.fill();
      }

      if (drawBorder) {
        const halfMainWidth =  width * 0.5;
        // const borderWidth = 1;
        const adjustedBorderWidth = (borderWidth / 2);

        if (selected) {
          ctx.setLineDash(selectedBorderDash)
        }

        // const adjustedBorderWidth = borderWidth;
        ctx.beginPath();
        // ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = borderWidth;
        path(layer, centerOffset + halfMainWidth - adjustedBorderWidth, arcStartBp, arcStopBp, direction === -1);

        ctx.lineTo(arrowTipPt.x, arrowTipPt.y);
        ctx.lineTo(innerArcStartPt.x, innerArcStartPt.y);

        path(layer, centerOffset - halfMainWidth + adjustedBorderWidth, arcStopBp, arcStartBp, direction === 1, 'noMoveTo');
        ctx.closePath();

        ctx.stroke();

        if (selected) {
          ctx.setLineDash([]);
        }
      }
    }
  }

  /**
   * This method adds a path to the canvas and uses the underlying Layout for the actual drawing.
   * For circular layouts the path is usually an arc, however, if the zoomFactor is very large,
   * the arc is added as a straight line.
   * @param {String} layer - Name of layer to draw the path on
   * @param {Number} centerOffset - Distance form center of map to draw path
   * @param {Number} startBp - Start position (bp) of path
   * @param {Number} stopBp - Stop position (bp) of path
   * @param {Boolean} anticlockwise - Should the elment be drawn in an anticlockwise direction
   * @param {String} startType - How the path should be started. Allowed values:
   * <br /><br />
   *  - moveTo:  *moveTo* start; *lineTo* stop
   *  - lineTo: *lineTo* start; *lineTo* stop
   *  - noMoveTo:  ingore start; *lineTo* stop
   * @private
   */
  // FIXME: try calling layout.path with object parameters and compare speed
  // e.g. path({layer: 'map', offset = radius, etc})
  path(layer, centerOffset, startBp, stopBp, anticlockwise = false, startType = 'moveTo', segment) {
    this.layout.path(layer, centerOffset, startBp, stopBp, anticlockwise, startType, segment);
  }

  /**
   * Draw a line radiating from the map at a particular basepair position.
   * // TODO: change arguments to an object {}
   * @param {String} layer - Name of layer to draw the path on
   * @param {Number} bp - Basepair position of the line
   * @param {Number} centerOffset - Distance from center of map to start the line
   * @param {Number} length - Length of line
   * @param {Color} color - A string describing the color. {@link Color} for details.
   * @param {String} cap - The stroke linecap for the starting and ending points for the line. Values: 'butt', 'square', 'round'
   * @param {Array} dashes - The dash pattern for the line [Default: []]
   * @private
   */
  radiantLine(layer, bp, centerOffset, length, lineWidth = 1, color = 'black', cap = 'butt', dashes = []) {
    const innerPt = this.pointForBp(bp, centerOffset);
    const outerPt = this.pointForBp(bp, centerOffset + length);
    const ctx = this.context(layer);

    ctx.beginPath();
    ctx.moveTo(innerPt.x, innerPt.y);
    ctx.lineTo(outerPt.x, outerPt.y);
    ctx.strokeStyle = color;

    ctx.lineCap = cap;
    ctx.setLineDash(dashes);

    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  /**
   * Alias for Layout [pointForBp](Layout.html#pointForBp)
   * @private
   */
  pointForBp(bp, centerOffset, segment) {
    return this.layout.pointForBp(bp, centerOffset, segment);
  }

  /**
   * Return a readable tangential orientation for circular-map text. The angle
   * stays within a quarter turn of horizontal so glyphs are never upside down.
   * @param {Number} bp - Base-pair position.
   * @return {Object} Tangential angle in radians and whether it was flipped.
   * @private
   */
  tangentialTextOrientationForBp(bp) {
    let angle = this.viewer.scale.bp(bp) + (Math.PI / 2);
    while (angle > Math.PI) { angle -= Math.PI * 2; }
    while (angle <= -Math.PI) { angle += Math.PI * 2; }

    let flipped = false;
    if (angle > Math.PI / 2) {
      angle -= Math.PI;
      flipped = true;
    } else if (angle < -Math.PI / 2) {
      angle += Math.PI;
      flipped = true;
    }
    return {angle, flipped};
  }

  /**
   * Draw straight text with an optional halo, using the context's current font,
   * fill color, alignment, and baseline. Multiline halos are completed before
   * any fills. Paints on the supplied context without clearing or changing its
   * drawing state.
   * @param {CanvasRenderingContext2D|Object} ctx - Canvas or SVG drawing context.
   * @param {String|String[]} text - Text or individually positioned lines.
   * @param {Number} x - Text anchor in canvas coordinates.
   * @param {Number} y - Baseline of the first line.
   * @param {Object} [options] - Text drawing options.
   * @param {Number} [options.lineHeight=0] - Baseline spacing for multiple lines.
   * @param {String} [options.haloColor] - Stroke color, including opacity.
   * @param {Number} [options.haloWidth=5] - Protective stroke width in pixels.
   * @returns {void}
   * @example
   * cgv.canvas.drawText(ctx, ['Title', 'Subtitle'], 20, 30, {
   *   lineHeight: 18, haloColor: 'rgba(255,255,255,0.8)', haloWidth: 3,
   * });
   * @private
   */
  drawText(ctx, text, x, y, {lineHeight = 0, haloColor, haloWidth = 5} = {}) {
    const lines = Array.isArray(text) ? text : [text];
    ctx.save();
    if (haloColor && haloWidth > 0) {
      ctx.strokeStyle = haloColor;
      ctx.lineWidth = haloWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
      ctx.setLineDash([]);
      lines.forEach((line, index) => ctx.strokeText(line, x, y + index * lineHeight));
    }
    lines.forEach((line, index) => ctx.fillText(line, x, y + index * lineHeight));
    ctx.restore();
  }

  /**
   * Draw measured glyphs along the circular map path. Callers retain
   * responsibility for text measurement and caching.
   * @param {Object} options - Curved-text drawing options.
   * @param {String} [options.layer='map'] - Canvas layer.
   * @param {Number} options.bp - Center base-pair position.
   * @param {Number} options.centerOffset - Distance from the map center.
   * @param {String[]} options.characters - Measured glyphs.
   * @param {Number[]} options.widths - Natural glyph widths in pixels.
   * @param {Number} [options.widthScale=1] - Scale applied to glyph widths and rendering.
   * @param {Number} options.totalWidth - Scaled total width in pixels.
   * @param {String} options.font - CSS font used to draw the glyphs.
   * @param {String} options.color - Fill color.
   * @param {String} [options.haloColor] - Optional stroke color.
   * @param {Number} [options.haloWidth=5] - Protective stroke width.
   * @return {Boolean} Whether text was drawn.
   * @private
   */
  drawTextAlongArc(options = {}) {
    const {
      layer = 'map',
      bp,
      centerOffset,
      characters = [],
      widths = [],
      widthScale = 1,
      totalWidth,
      font,
      color,
      haloColor,
      haloWidth = 5,
    } = options;
    const pixelsPerBp = this.pixelsPerBp(centerOffset);
    if (!Number.isFinite(pixelsPerBp) || pixelsPerBp <= 0 ||
      !Number.isFinite(totalWidth) || characters.length === 0 || widths.length < characters.length) {
      return false;
    }

    const {flipped} = this.tangentialTextOrientationForBp(bp);
    const textDirection = flipped ? -1 : 1;
    const ctx = this.context(layer);

    ctx.save();
    ctx.font = font;
    ctx.fillStyle = color;
    if (haloColor && haloWidth > 0) {
      ctx.strokeStyle = haloColor;
      ctx.lineWidth = haloWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const drawGlyphPass = (method) => {
      let cursor = -totalWidth / 2;
      for (let index = 0; index < characters.length; index += 1) {
        const width = widths[index] * widthScale;
        const pixelOffset = cursor + (width / 2);
        const glyphBp = bp + (textDirection * pixelOffset / pixelsPerBp);
        // Glyph spacing is display distance. Biological interpolation would
        // introduce a gap into a word positioned beside a contig boundary.
        const radians = this.layout?.circularMap ?
          this.viewer.scale.bp(bp) + textDirection * pixelOffset / centerOffset : this.viewer.scale.bp(glyphBp);
        const point = this.layout?.circularMap ?
          this.layout.delegate.pointForAngle(radians, centerOffset) : this.pointForBp(glyphBp, centerOffset);
        const angle = radians + (Math.PI / 2) + (flipped ? Math.PI : 0);
        ctx.save();
        ctx.translate(point.x, point.y);
        ctx.rotate(angle);
        if (widthScale !== 1) {
          // Scale around the fixed glyph center instead of selecting a new
          // fractional CSS font size, whose baseline can move as it is hinted.
          ctx.scale(widthScale, widthScale);
        }
        ctx[method](characters[index], 0, 0);
        ctx.restore();
        cursor += width;
      }
    };

    // Finish every halo stroke before any fill so later glyph strokes cannot
    // wash over already-painted text.
    if (haloColor && haloWidth > 0) {
      drawGlyphPass('strokeText');
    }
    drawGlyphPass('fillText');
    ctx.restore();
    return true;
  }

  /**
   * Returns the bp for the current mouse position on the canvas
   * @private
   */
  bpForMouse() {
    // const pos = d3.mouse(this.node('ui'));
    // return this.bpForPoint({x: pos[0], y: pos[1]});
    const event = this.viewer.mouse
    if (event) {
      return this.bpForPoint({x: event.canvasX, y: event.canvasY});
    }
  }

  /**
   * Returns the bp for the center of the canvas.
   * @private
   */
  bpForCanvasCenter(options={}) {
    return this.bpForPoint({x: this.width / 2, y: this.height / 2}, options);
  }

  /**
   * Alias for Layout [bpForPoint](Layout.html#bpForPoint)
   * FIXME: this should be removed and everywhere should call layout method OR not
   * @param {Point} - Point object with x and y properties
   * @param {Object} options - Use float: true for fractional bp. On segmented
   * circular maps, gap: 'none' returns undefined inside a gap; the default
   * gap: 'nearest' returns the closest contig boundary base.
   * @private
   */
  bpForPoint(point, options={}) {
    return this.layout.bpForPoint(point, options);
  }


  /**
   * Alias for Layout [visibleRangeForCenterOffset](Layout.html#visibleRangeForCenterOffset)
   * @private
   */
  // visibleRangeForCenterOffset(centerOffset, margin = 0) {
  visibleRangeForCenterOffset(centerOffset, options = {}) {
    // return this.layout.visibleRangeForCenterOffset(centerOffset, margin);
    return this.layout.visibleRangeForCenterOffset(centerOffset, options);
  }

  /**
   * At the current zoom level, how many pixels are there per basepair.
   * @param {Number} centerOffset - Distance from map center to calculate. This
   * makes no difference for linear maps.
   * @private
   */
  pixelsPerBp(centerOffset = this.viewer.backbone.adjustedCenterOffset) {
    return this.layout.pixelsPerBp(centerOffset);
  }

  /**
   * Returns the layer with the specified name (defaults to map layer)
   * @param {String} layer - Name of layer to return
   * @private
   */
  layers(layer='map') {
    if (this._layerNames.includes(layer)) {
      return this._layers[layer];
    } else {
      console.error('Returning map layer by default');
      return this._layers.map;
    }
  }

  /**
   * Returns the context for the specified layer (defaults to map layer)
   * @param {String} layer - Name of layer to return context
   * @private
   */
  context(layer) {
    if (this._layerNames.includes(layer)) {
      return this.layers(layer).ctx;
    } else {
      console.error('Returning map layer by default');
      return this.layers('map').ctx;
    }
  }

  /**
   * Return the node for the specified layer (defaults to map layer)
   * @param {String} layer - Name of layer to return node element
   * @private
   */
  node(layer) {
    if (this._layerNames.includes(layer)) {
      return this.layers(layer).node;
    } else {
      console.error('Returning map layer by default');
      return this.layers('map').node;
    }
  }

  /**
   * This test method reduces the canvas width and height so
   * you can see how the features are reduced (not drawn) as
   * you move the map out of the visible range.
   * @member {Boolean}
   * @private
   */
  get _testDrawRange() {
    return this.__testDrawRange;
  }

  set _testDrawRange(value) {
    this.__testDrawRange = value;
    if (value) {
      // Change canvas dimensions
      this.width = this.width * this._drawRange;
      this.height = this.height * this._drawRange;
      // Draw Rect around test area
      const ctx = this.context('canvas');
      ctx.strokeStyle = 'grey';
      ctx.rect(0, 0, this.width, this.height);
      ctx.stroke();
      // ctx.translate(100, 100);
    } else {
      // Return canvas dimensions to normal
      this.width = this.width / this._drawRange;
      this.height = this.height / this._drawRange;
      // Clear rect around test area
      const ctx = this.context('canvas');
      ctx.clearRect(0, 0, this.width, this.height);
    }
    this.viewer.drawFull();
  }


}

export default Canvas;
