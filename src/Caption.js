//////////////////////////////////////////////////////////////////////////////
// Caption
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
import Box from './Box';
import Font from './Font';
import Color from './Color';
import utils from './Utils';
import * as d3 from 'd3';

const HALO_WIDTH_RATIO = 0.25;

// Drawing, hit testing and label placement all use this same projected box.
class CaptionBox extends Box {
  refresh(force = false) {
    super.refresh(force);
    if (this.on === 'map' && this.viewer.figure?.layout && this.viewer.format === 'linear' && this.viewer.ruler) {
      this._y = this.viewer.ruler._topForFigureCaption(this);
    }
  }
}

/**
 * Captions are used to add additional annotation to the map.
 *
 * ### Action and Events
 *
 * Action                                     | Viewer Method                                  | Caption Method       | Event
 * -------------------------------------------|------------------------------------------------|----------------------|-----
 * [Add](../docs.html#adding-records)         | [addCaptions()](Viewer.html#addCaptions)       | -                    | captions-add
 * [Update](../docs.html#updating-records)    | [updateCaptions()](Viewer.html#updateCaptions) | [update()](#update)  | captions-update
 * [Remove](../docs.html#removing-records)    | [removeCaptions()](Viewer.html#removeCaptions) | [remove()](#remove) | captions-remove
 * [Reorder](../docs.html#reordering-records) | [moveCaption()](Viewer.html#moveCaption)       | [move()](#move)      | captions-reorder
 * [Read](../docs.html#reading-records)       | [captions()](Viewer.html#captions)             | -                    | -
 *
 * <a name="attributes"></a>
 * ### Attributes
 *
 * Attribute                        | Type      | Description
 * ---------------------------------|-----------|------------
 * [name](#name)                    | String    | Text of the caption
 * [position](#position)            | String\|Object | Where to draw the caption [Default: 'middle-center']. See {@link Position} for details.
 * [anchor](#anchor)                | String\|Object | Where to anchor the caption box to the position [Default: 'middle-center']. See {@link Anchor} for details.
 * [font](#font)                    | String    | A string describing the font [Default: 'sans-serif, plain, 8']. See {@link Font} for details.
 * [fontColor](#fontColor)          | String    | A string describing the color [Default: 'black']. See {@link Color} for details.
 * [textAlignment](#textAlignment)  | String    | Alignment of caption text: *left*, *center*, or *right* [Default: 'left']
 * [backgroundColor](#backgroundColor) | String | Color of the rectangle or text halo, including opacity. Omit or set to undefined to inherit the current map background color. See {@link Color} for details.
 * [backgroundStyle](#backgroundStyle) | String | Background presentation: *rect* or *halo* [Default: 'rect']. Halo stroke width is one quarter of the font size.
 * [on](#on)<sup>ic</sup>           | String    | Place the caption relative to the 'canvas' or 'map' [Default: 'canvas']
 * [visible](CGObject.html#visible) | Boolean   | Caption is visible [Default: true]
 * [meta](CGObject.html#meta)       | Object    | [Meta data](../tutorials/details-meta-data.html) for Caption
 * 
 * <sup>ic</sup> Ignored on Caption creation
 *
 * ### Examples
 *
 * ```js
 * cgv.addCaptions({
 *   name: 'Genome title',
 *   font: 'sans-serif, bold, 24',
 *   backgroundStyle: 'halo',
 *   backgroundColor: 'rgba(255,255,255,0.8)',
 * });
 * // Resume following the map background color, including future changes.
 * cgv.captions(1).update({backgroundColor: undefined});
 * ```
 *
 * @extends CGObject
 */
class Caption extends CGObject {

  /**
   * Create a new Caption.
   * @param {Viewer} viewer - The viewer.
   * @param {Object} options - [Attributes](#attributes) used to create the caption.
   * @param {Object} [meta] - User-defined [Meta data](../tutorials/details-meta-data.html) to add to the caption.
   */
  constructor(viewer, options = {}, meta = {}) {
    super(viewer, options, meta);
    this.viewer = viewer;
    this._name = utils.defaultFor(options.name, '');
    // Preserve creation-time color choices when an active theme supplies defaults.
    this._explicitColors = ['backgroundColor', 'fontColor']
      .filter((key) => options[key] !== undefined);
    this._backgroundStyle = 'rect';
    this.backgroundStyle = utils.defaultFor(options.backgroundStyle, 'rect');
    this.backgroundColor = options.backgroundColor;
    // this.backgroundColor = 'black';
    this.fontColor = utils.defaultFor(options.fontColor, 'black');
    this.textAlignment = utils.defaultFor(options.textAlignment, 'left');
    this.box = new CaptionBox(viewer, {
      position: utils.defaultFor(options.position, 'middle-center'),
      anchor: utils.defaultFor(options.anchor, 'middle-center')
    });
    // Setting font will refresh the caption and draw
    this.font = utils.defaultFor(options.font, 'sans-serif, plain, 8');
    this.pluginOptions = options.pluginOptions;
    // FIXME: go through caption initialization and reduce to calles to Refresh (we only need one)
  }

  /**
   * Return the class name as a string.
   * @return {String} - 'Caption'
   */
  toString() {
    return 'Caption';
  }

  /**
   * @member {Viewer} - Get or set the *Viewer*
   */
  get viewer() {
    return this._viewer;
  }

  set viewer(viewer) {
    this._viewer = viewer;
    viewer._captions.push(this);
  }

  get visible() {
    return this._visible;
  }

  set visible(value) {
    // super.visible = value;
    this._visible = value;
    this.viewer.refreshCanvasLayer();
    // this.viewer ? this.viewer.refreshCanvasLayer() : this.refresh();
    // this.refresh();
  }

  /**
   * @member {String} - Get or set where the caption will be relative to. Values: 'map', 'canvas'
   */
  get on() {
    return this.box.on;
  }

  set on(value) {
    this.box.on = value;
    this.refresh();
  }

  /**
   * @member {String} - Get or set the caption [anchor](Anchor.html) position. 
   */
  get anchor() {
    return this.box.anchor;
  }

  set anchor(value) {
    this.box.anchor = value;
    this.refresh();
  }

  /**
   * @member {Boolean} - Returns true if the caption is positioned on the map
   */
  get onMap() {
    return this.position.onMap;
  }

  /**
   * @member {Boolean} - Returns true if the caption is positioned on the canvas
   */
  get onCanvas() {
    return this.position.onCanvas;
  }

  /**
   * @member {Context} - Get the Context for drawing.
   * @private
   */
  get ctx() {
    const layer = (this.onMap) ? 'foreground' : 'canvas';
    return this.canvas.context(layer);
  }

  /**
   * @member {String} - Get or set the caption [position](Position.html). 
   */
  get position() {
    return this.box.position;
  }

  set position(value) {
    this.box.position = value;
    // this.refresh();
    this.viewer.refreshCanvasLayer();
    // FIXME: need to update anchor 
  }

  /**
   * @member {Color} - Get the resolved background color, or set an explicit color
   * string or {@link Color}. An omitted or undefined value inherits the current
   * {@link Settings#backgroundColor}, including opacity. Inherited backgrounds
   * are omitted from JSON, even with includeDefaults, to retain that behavior
   * when reloaded.
   */
  get backgroundColor() {
    return this._backgroundColor ?? this.viewer.settings.backgroundColor;
  }

  set backgroundColor(color) {
    if (color === undefined) {
      this._backgroundColor = undefined;
    } else if (color.toString() === 'Color') {
      this._backgroundColor = color;
    } else {
      this._backgroundColor = new Color(color);
    }
    this.refresh();
  }

  /**
   * @member {String} - Get or set the background presentation: *rect* (default)
   * or *halo*. Both use backgroundColor, including its opacity. The halo stroke
   * width is one quarter of the font size; positioning and hit bounds are shared
   * by both styles.
   */
  get backgroundStyle() {
    return this._backgroundStyle;
  }

  set backgroundStyle(value) {
    if (typeof value !== 'string' || !utils.validate(value, ['rect', 'halo'])) { return; }
    this._backgroundStyle = value;
    this.refresh();
  }

  /**
   * @member {Font} - Get or set the font. When setting the font, a string representing the font or a {@link Font} object can be used. For details see {@link Font}.
   */
  get font() {
    return this._font;
  }

  /** Effective font for measurement and painting in the selected figure. */
  get drawingFont() { return this.viewer.figure.fontFor('captions', this.font); }

  set font(value) {
    if (value.toString() === 'Font') {
      this._font = value;
    } else {
      this._font = new Font(value);
    }
    this.refresh();
  }

  /**
   * @member {Color} - Get or set the fontColor. When setting the color, a string representing the color or a {@link Color} object can be used. For details see {@link Color}.
   */
  get fontColor() {
    // return this._fontColor.rgbaString;
    return this._fontColor;
  }

  set fontColor(value) {
    if (value.toString() === 'Color') {
      this._fontColor = value;
    } else {
      this._fontColor = new Color(value);
    }
    this.refresh();
  }

  /**
   * @member {String} - Get or set the text alignment. Possible values are *left*, *center*, or *right*.
   */
  get textAlignment() {
    return this._textAlignment;
  }

  set textAlignment(value) {
    if ( utils.validate(value, ['left', 'center', 'right']) ) {
      this._textAlignment = value;
    }
    this.refresh();
  }

  /**
   * @member {String} - Get or set the text shown for this caption.
   */
  get name() {
    return this._name || '';
  }

  set name(value) {
    this._name = value;
    this.refresh();
  }

  /**
   * @member {String} - Get the name split into an array of lines.
   * @private
   */
  get lines() {
    return this.name.split('\n');
  }

  /**
   * Update caption [attributes](#attributes).
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {Object} attributes - Object describing the properties to change
   */
  update(attributes) {
    this.viewer.updateCaptions(this, attributes);
  }

  /**
   * Move the map to center the caption. Only works with caption positioned on
   * the map (not the canvas).
   * @param {Number} duration - Duration of move animation
   */
  moveTo(duration=1000) {
    this.position.moveTo(duration);
  }

  /**
   * Recalculates the *Caption* size and position.
   * @param {Boolean} [redraw=true] - Repaint the shared layers after measuring.
   * @private
   */
  refresh(redraw = true) {
    const box = this.box;
    if (!box) { return; }
    if (this.viewer.updating) {
      this.viewer._deferCanvasRefresh();
      return;
    }

    box.padding = this.viewer.figure?.boxPadding ?? this.drawingFont.size / 2;

    // Calculate Caption Width
    const lines = this.lines;
    const fonts = lines.map( () => this.drawingFont.css );
    const itemWidths = Font.calculateWidths(this.ctx, fonts, lines);
    const width = d3.max(itemWidths) + (box.padding * 2);

    const height = this.drawingFont.size * lines.length + (this.drawingFont.size / 2) * (lines.length - 1) + 2 * box.padding;

    box.resize(width, height);

    if (redraw) { this.draw(); }
  }

  /**
   * Fill rectangular backgrounds. Halo backgrounds are painted with the text.
   * @private
   */
  fillBackground() {
    if (this.backgroundStyle === 'halo') { return; }
    const box = this.box;
    this.ctx.fillStyle = this.backgroundColor.rgbaString;
    // Publication draws start with clean layers. Clearing around the box would
    // erase a strip of foreground artwork that is present in the exported figure.
    if (!this.viewer.figure?.layout) { box.clear(this.ctx); }
    this.ctx.fillRect(box.x, box.y, box.width, box.height);
  }

  /**
   * Invert the font and any explicit background color. Inherited backgrounds
   * continue following the map, which is inverted separately by the viewer.
   */
  invertColors() {
    const attributes = {fontColor: this.fontColor.invert().rgbaString};
    if (this._backgroundColor !== undefined) {
      attributes.backgroundColor = this._backgroundColor.invert().rgbaString;
    }
    this.update(attributes);
  }

  /**
   * Highlight the caption by drawing a box around it.
   * @param {Color} color - Color of the highlighting outline
   */
  highlight(color = this.fontColor) {
    if (!this.visible) { return; }
    // let ctx = this.canvas.context('background');
    // ctx.fillStyle = color;
    // ctx.fillRect(this.originX, this.originY, this.width, this.height);
    const ctx = this.canvas.context('ui');
    ctx.lineWidth = 1;
    ctx.strokeStyle = color.rgbaString;
    const box = this.box;

    // ctx.strokeRect(box.x, box.y, box.width, box.height);

    const corner = Math.min((box.height / 4), 4);
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, [corner]);
    ctx.stroke();
  }

  /**
   * Returns the x position for drawing the caption text. Depnds on the textAlignment.
   * @private
   */
  textX() {
    const box = this.box;
    if (this.textAlignment === 'left') {
      return box.leftPadded;
    } else if (this.textAlignment === 'center') {
      return box.centerX;
    } else if (this.textAlignment === 'right') {
      return box.rightPadded;
    }
  }

  /**
   * Clear the box containing this caption.
   */
  clear() {
    if (this.viewer.updating) {
      this.viewer._deferCanvasRefresh();
      return;
    }
    this.box.clear(this.ctx);
  }

  /**
   * Draw the caption, repainting its shared layers to preserve overlapping text
   * and avoid accumulating translucent halos on repeated draws.
   */
  draw() {
    if (this.viewer.updating) {
      this.viewer._deferCanvasRefresh();
      return;
    }
    if (this.viewer.loading) {
      this._draw();
    } else {
      this.viewer.refreshCanvasLayer();
    }
  }

  /**
   * Paint once onto a layer prepared by the viewer or export renderer.
   * @private
   */
  _draw() {
    if (!this.visible) { return; }
    const ctx = this.ctx;
    const box = this.box;

    // Update the box origin if relative to the map
    box.refresh();

    this.fillBackground();
    ctx.save();
    ctx.textBaseline = 'alphabetic'; // The default baseline works best across canvas and svg
    ctx.font = this.drawingFont.css;
    ctx.textAlign = this.textAlignment;
    ctx.fillStyle = this.fontColor.rgbaString;

    const lines = this.lines;
    this.canvas.drawText(ctx, lines, this.textX(), box.y + box.padding + this.drawingFont.size, {
      lineHeight: this.drawingFont.size * 1.5,
      haloColor: this.backgroundStyle === 'halo' ? this.backgroundColor.rgbaString : undefined,
      haloWidth: this.drawingFont.size * HALO_WIDTH_RATIO,
    });
    ctx.restore();
  }


  /**
   * Remove caption
   */
  remove() {
    // const viewer = this.viewer;
    // viewer._captions = viewer._captions.remove(this);
    // viewer.clear('canvas');
    // viewer.refreshCanvasLayer();
    this.viewer.removeCaptions(this);
  }


  /**
   * Move this caption to a new index in the array of Viewer captions.
   * @param {Number} newIndex - New index for this caption (0-based)
   */
  move(newIndex) {
    const currentIndex = this.viewer.captions().indexOf(this);
    this.viewer.moveCaption(currentIndex, newIndex);
  }


  /**
   * Returns JSON representing the object
   */
  toJSON(options = {}) {
    const json = {
      name: this.name,
      position: this.position.toJSON(options),
      textAlignment: this.textAlignment,
      font: this.font.string,
      fontColor: this.fontColor.rgbaString,
      backgroundStyle: this.backgroundStyle,
      // visible: this.visible
    };
    if (this.position.onMap) {
      json.anchor = this.anchor.toJSON();
    }
    // Omission represents inheritance, rather than a fixed default color.
    if (this._backgroundColor !== undefined) {
      json.backgroundColor = this.backgroundColor.rgbaString;
    }
    // Optionally add default values
    if (!this.visible || options.includeDefaults) {
      json.visible = this.visible;
    }
    if (this.pluginOptions) {
      json.pluginOptions = this.pluginOptions;
    }
    return json;
  }

}

export default Caption;
