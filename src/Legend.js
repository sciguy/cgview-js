//////////////////////////////////////////////////////////////////////////////
// Legend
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
import CGArray from './CGArray';
import LegendItem from './LegendItem';
import Color from './Color';
import Font from './Font';
import Box from './Box';
import utils from './Utils';
import * as d3 from 'd3';

const HALO_WIDTH_RATIO = 0.25;

/**
 * The Legend contains the [legendItems](LegendItem.html) for the maps and can be placed anywhere on the canvas or map.
 *
 * ### Action and Events
 *
 * Action                                  | Viewer Method                | Legend Method                  | Event
 * ----------------------------------------|------------------------------|--------------------------------|-----
 * [Update](../docs.html#updating-records) | -                            | [update()](Legend.html#update) | legend-update
 * [Read](../docs.html#reading-records)    | [legend](Viewer.html#legend) | -                              | -
 *
 * <a name="attributes"></a>
 * ### Attributes
 *
 * Attribute                          | Type      | Description
 * -----------------------------------|-----------|------------
 * [position](#position)              | String\|Object | Where to draw the legend [Default: 'top-right']. See {@link Position} for details.
 * [anchor](#anchor)                  | String\|Object | Where to anchor the legend box to the position [Default: 'auto']. See {@link Anchor} for details.
 * [defaultFont](#defaultFont)        | String    | A string describing the default font [Default: 'sans-serif, plain, 14']. See {@link Font} for details.
 * [defaultFontColor](#defaultFontColor) | String    | A string describing the default font color [Default: 'black']. See {@link Color} for details.
 * [defaultDecoration](#defaultDecoration) | String | Default decoration for legend items that do not define their own. Choices: 'arc', 'arrow', 'auto', 'score', 'none' [Default: 'auto']
 * [defaultMinArcLength](#defaultMinArcLength) | Number    | Default minimum length in pixels to use when drawing arcs. From 0 to 2 pixels [Default: 1]
 * [textAlignment](#textAlignment)    | String    | Alignment of legend text: *left*, or *right* [Default: 'left']
 * [backgroundColor](#backgroundColor) | String   | Color of the rectangle or text halos and swatch outlines, including opacity. Omit or set to undefined to inherit the current map background color. See {@link Color} for details.
 * [backgroundStyle](#backgroundStyle) | String   | Background presentation: *rect* or *halo* [Default: 'rect']. Halo stroke width is one quarter of each item's font size, with matching outlines outside the swatches.
 * [on](#on)<sup>ic</sup>             | String    | Place the legend relative to the 'canvas' or 'map' [Default: 'canvas']
 * [items](#items)<sup>iu</sup>       | Array     | Array of legend item data.
 * [visible](CGObject.html#visible)   | Boolean   | Legend is visible [Default: true]
 * [meta](CGObject.html#meta)         | Object    | [Meta data](../tutorials/details-meta-data.html)
 * 
 * <sup>ic</sup> Ignored on Legend creation
 * <sup>iu</sup> Ignored on Legend update
 *
 * ### Examples
 *
 * ```js
 * cgv.legend.update({backgroundStyle: 'halo'});
 * // Use an explicit color for the text halos and swatch outlines.
 * cgv.legend.update({backgroundColor: 'rgba(255,255,255,0.8)'});
 * // Resume following the map background color, including future changes.
 * cgv.legend.update({backgroundColor: undefined});
 * ```
 *
 * @extends CGObject
 */
class Legend extends CGObject {

  /**
   * Create a new Legend.
   * @param {Viewer} viewer - The viewer
   * @param {Object} options - [Attributes](#attributes) used to create the legend
   * @param {Object} [meta] - User-defined [Meta data](../tutorials/details-meta-data.html) to add to the legend.
   */
  constructor(viewer, options = {}, meta = {}) {
    super(viewer, options, meta);
    this._items = new CGArray();
    this._backgroundStyle = 'rect';
    this.backgroundStyle = utils.defaultFor(options.backgroundStyle, 'rect');
    this.backgroundColor = options.backgroundColor;
    // FIXME: start using defaultFontColor, etc from JSON
    this.defaultFontColor = utils.defaultFor(options.defaultFontColor, 'black');
    this.defaultDecoration = utils.defaultFor(options.defaultDecoration, 'auto');
    this.textAlignment = utils.defaultFor(options.textAlignment, 'left');
    this.box = new Box(viewer, {
      position: utils.defaultFor(options.position, 'top-right'),
      anchor: utils.defaultFor(options.anchor, 'middle-center')
    });
    // Setting font will refresh legend and draw
    this.defaultFont = utils.defaultFor(options.defaultFont, 'sans-serif, plain, 14');
    this.defaultMinArcLength = utils.defaultFor(options.defaultMinArcLength, 1);

    this.viewer.trigger('legend-update', { attributes: this.toJSON({includeDefaults: true}) });

    if (options.items) {
      this.addItems(options.items);
    }
    // FIXME: should be done whenever an item is added
    this.refresh();
  }

  /**
   * Return the class name as a string.
   * @return {String} - 'Legend'
   */
  toString() {
    return 'Legend';
  }

  get visible() {
    return this._visible;
  }

  set visible(value) {
    // super.visible = value;
    this._visible = value;
    this.viewer.refreshCanvasLayer();
    // this.refresh();
  }

  /**
   * @member {Context} - Get the *Context* for drawing.
   * @private
   */
  // FIXME: 
  // - if this is slow we could be set when setting "on" (e.g. this._ctx = ...)
  get ctx() {
    // return this._ctx || this.canvas.context('forground');
    const layer = (this.on === 'map') ? 'foreground' : 'canvas';
    return this.canvas.context(layer);
  }
  //
  // /**
  //  * @member {String} - Alias for getting the position. Useful for querying CGArrays.
  //  */
  // get id() {
  //   return this.position;
  // }

  /**
   * @member {Position} - Get or set the position
   */
  get position() {
    return this.box.position;
  }

  set position(value) {
    this.box.position = value;
    this.viewer.refreshCanvasLayer();
    // this.refresh();
  }

  /**
   * @member {String} - Get or set where the legend should be position: 'canvas', 'map'
   */
  get on() {
    return this.box.on;
  }

  set on(value) {
    this.box.on = value;
    this.refresh();
  }

  /**
   * @member {Anchor} - Get or set legend anchor
   */
  get anchor() {
    return this.box.anchor;
  }

  set anchor(value) {
    this.box.anchor = value;
    this.refresh();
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
   * or *halo*. Both use backgroundColor, including its opacity. Text halo stroke
   * width is one quarter of each item's font size. Swatch outlines extend the
   * same distance outside their fills, preserving swatch colors and hit bounds.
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
   * @member {Font} - Get or set the default font. When setting the font, a string representing the font or a {@link Font} object can be used. For details see {@link Font}.
   */
  get defaultFont() {
    return this._defaultFont;
  }

  set defaultFont(value) {
    if (value.toString() === 'Font') {
      this._defaultFont = value;
    } else {
      this._defaultFont = new Font(value);
    }

    // Trigger update events for items with default font
    for (let i = 0, len = this._items.length; i < len; i++) {
      const item = this._items[i];
      if (item.usingDefaultFont) {
        item.update({font: undefined});
      }
    }

    this.refresh();
  }

  /**
   * @member {Color} - Get or set the defaultFontColor. When setting the color, a string representing the color or a {@link Color} object can be used. For details see {@link Color}.
   */
  get defaultFontColor() {
    // return this._fontColor.rgbaString;
    return this._defaultFontColor;
  }

  set defaultFontColor(value) {
    if (value.toString() === 'Color') {
      this._defaultFontColor = value;
    } else {
      this._defaultFontColor = new Color(value);
    }

    // Trigger update events for items with default font color
    for (let i = 0, len = this._items.length; i < len; i++) {
      const item = this._items[i];
      if (item.usingDefaultFontColor) {
        item.update({fontColor: undefined, fontColorOpacity: item._inheritedFontColor?.opacity});
      }
    }

    this.refresh();
  }

  /**
   * @member {String} - Get or set the default decoration for legend items that do not define their own.
   * Choices are *arc*, *arrow*, *auto* [Default], *score*, *none*.
   */
  get defaultDecoration() {
    return this._defaultDecoration;
  }

  set defaultDecoration(value) {
    if (!utils.validate(value, ['arc', 'arrow', 'auto', 'score', 'none'])) { return; }

    this._defaultDecoration = value;

    // Trigger update events for items using the default decoration
    for (let i = 0, len = this._items.length; i < len; i++) {
      const item = this._items[i];
      if (item.usingDefaultDecoration) {
        item.update({decoration: undefined});
      }
    }
  }

  /**
   * @member {String} - Get or set the text alignment. Possible values are *left*, or *right*.
   */
  get textAlignment() {
    return this._textAlignment;
  }

  set textAlignment(value) {
    if ( utils.validate(value, ['left', 'right']) ) {
      this._textAlignment = value;
    }
    this.refresh();
  }

  /**
   * @member {Number} - Get or set the defaultMinArcLength for legend items. The value must be between 0 to 2 pixels [Default: 1].
   *   Minimum arc length refers to the minimum size (in pixels) an arc will be drawn.
   *   At some scales, small features will have an arc length of a fraction
   *   of a pixel. In these cases, the arcs are hard to see.
   *   A minArcLength of 0 means no adjustments will be made.
   */
  get defaultMinArcLength() {
    return this._defaultMinArcLength;
  }

  set defaultMinArcLength(value) {
    this._defaultMinArcLength = utils.constrain(Number(value), 0, 2);

    // Trigger update events for items with default font
    for (let i = 0, len = this._items.length; i < len; i++) {
      const item = this._items[i];
      if (item.usingDefaultMinArcLength) {
        item.update({minArcLength: undefined});
      }
    }
  }
  /**
   * @member {LegendItem} - Get or set the selected swatch legendItem
   * @private
   */
  get selectedSwatchedItem() {
    return this._selectedSwatchedItem;
  }

  set selectedSwatchedItem(value) {
    this._selectedSwatchedItem = value;
  }

  /**
   * @member {LegendItem} - Get or set the highlighted swatch legendItem
   * @private
   */
  get highlightedSwatchedItem() {
    return this._highlightedSwatchedItem;
  }

  set highlightedSwatchedItem(value) {
    this._highlightedSwatchedItem = value;
  }

  /**
   * Update legend [attributes](#attributes).
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {Object} attributes - Object describing the properties to change
   */
  update(attributes) {
    this.viewer.updateRecords(this, attributes, {
      recordClass: 'Legend',
      validKeys: ['on', 'position', 'anchor', 'defaultFont', 'defaultFontColor', 'defaultDecoration', 'defaultMinArcLength', 'textAlignment', 'backgroundColor', 'backgroundStyle', 'visible']
    });
    this.viewer.trigger('legend-update', { attributes });
  }

  /**
   * @member {CGArray} - Get the 
   */
  /**
   * Returns a [CGArray](CGArray.html) of legendItems or a single legendItem.
   * See [reading records](../docs.html#s.reading-records) for details.
   * @param {Integer|String|Array} term - See [CGArray.get](CGArray.html#get) for details.
   * @return {LegendItem|CGArray}
   */
  items(term) {
    return this._items.get(term);
  }

  /**
   * @member {CGArray} - Get the vidible legendItems
   * @private
   */
  visibleItems(term) {
    return this._items.filter( i => i.visible ).get(term);
  }

  /**
   * Add one or more [legendItems](LegendItem.html) (see [attributes](LegendItem.html#attributes)).
   * See [adding records](../docs.html#s.adding-records) for details
   * @param {Object|Array} data - Object or array of objects describing the legendItems
   * @return {CGArray<LegendItem>} CGArray of added legendItems
   */
  addItems(itemData = []) {
    itemData = CGArray.arrayerize(itemData);
    const items = itemData.map( (data) => new LegendItem(this, data));
    this.viewer.trigger('legendItems-add', items);
    return items;
  }

  /**
   * Remove legendItems.
   * See [removing records](../docs.html#s.removing-records) for details
   * @param {LegendItem|Array} items - legendItem or a array of legendItems to remove
   */
  removeItems(items) {
    items = CGArray.arrayerize(items);
    this._items = this._items.filter( i => !items.includes(i) );
    this.viewer.clear('canvas');
    this.viewer.refreshCanvasLayer();
    // Remove from Objects
    items.forEach( i => i.deleteFromObjects() );
    this.viewer.trigger('legendItems-remove', items);
  }

  /**
   * Update [attributes](LegendItem.html#attributes) for one or more legendItems.
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {LegendItem|Array|Object} itemsOrUpdates - legendItem, array of legendItems or object describing updates
   * @param {Object} attributes - Object describing the properties to change
   */
  updateItems(itemsOrUpdates, attributes) {
    const { records: items, updates } = this.viewer.updateRecords(itemsOrUpdates, attributes, {
      recordClass: 'LegendItem',
      validKeys: ['name', 'font', 'fontColor', 'fontColorOpacity', 'drawSwatch',  'swatchColor', 'decoration', 'minArcLength', 'visible']
    });
    this.viewer.trigger('legendItems-update', { items, attributes, updates });
  }

  /**
   * Move a legendItem from one index to a new one
   * @param {Number} oldIndex - Index of legendItem to move (0-based)
   * @param {Number} newIndex - New index for the legendItem (0-based)
   */
  moveItem(oldIndex, newIndex) {
    this._items.move(oldIndex, newIndex);
    this.viewer.trigger('legendItems-moved', {oldIndex: oldIndex, newIndex: newIndex});
    this.refresh();
  }

  /**
   * Move to the Legend position (if it's position on the map)
   * @param {Number} duration - Duration of the animation
   */
  moveTo(duration) {
    this.position.moveTo(duration);
  }

  /**
   * Recalculates the *Legend* size and position.
   * @param {Boolean} [redraw=true] - Repaint shared layers after measuring.
   * @private
   */
  refresh(redraw = true) {
    const box = this.box;
    if (!box) { return; }
    if (this.viewer.updating) {
      this.viewer._deferCanvasRefresh();
      return;
    }

    let height = 0;
    let maxHeight = 0;

    const visibleItems = this.visibleItems();
    for (let i = 0, len = visibleItems.length; i < len; i++) {
      const item = visibleItems[i];
      const itemHeight = item.height;
      height += itemHeight;
      if (i < len - 1) {
        // Add spacing
        height += (itemHeight / 2);
      }
      if (itemHeight > maxHeight) {
        maxHeight = itemHeight;
      }
    }

    this._swatchPadding = maxHeight / 4;
    box.padding = this.viewer.figure?.boxPadding ?? maxHeight / 2;
    height += box.padding * 2;

    // Calculate Legend Width
    const itemFonts = visibleItems.map( i => i.drawingFont.css );
    const itemNames = visibleItems.map( i => i.name );
    const itemWidths = Font.calculateWidths(this.ctx, itemFonts, itemNames);
    for (let i = 0, len = itemWidths.length; i < len; i++) {
      const item = visibleItems[i];
      if (item.drawSwatch) {
        itemWidths[i] += item.height + this.swatchPadding;
      }
      item._width = itemWidths[i];
    }
    const width = d3.max(itemWidths) + (box.padding * 2);

    box.resize(width, height);

    if (redraw) { this.draw(); }
  }

  /**
   * Sets the position of the [ColorPicker](ColorPicker.html).
   * @private
   */
  setColorPickerPosition(cp) {
    const margin = 5;
    const originX = this.box.x;
    const originY = this.box.y;

    // Default: left of legend and aligned with top
    let pos = {x: originX - cp.width - margin, y: originY + margin};

    const legendWidth = this.box.width;
    const legendHeight = this.box.height;
    if (originX < cp.width) {
      pos.x = originX + legendWidth + margin;
    }
    if ( (this.viewer.height - originY) < cp.height) {
      pos.y = this.box.bottom - cp.height - margin;
    }

    cp.setPosition(pos);
  }

  /**
   * @member {Number} - Get the swatch padding
   * @private
   */
  get swatchPadding() {
    return this._swatchPadding;
  }

  /**
   * Fill rectangular backgrounds. Halo backgrounds are painted with the items.
   * @private
   */
  fillBackground() {
    if (this.backgroundStyle === 'halo') { return; }
    const box = this.box;
    this.ctx.fillStyle = this.backgroundColor.rgbaString;
    this.clear();
    this.ctx.fillRect(box.x, box.y, box.width, box.height);
  }

  /**
   * Invert item colors, the default font color, and any explicit background.
   * Inherited backgrounds continue following the map, which is inverted
   * separately by the viewer.
   */
  invertColors(all = true) {
    const attributes = {defaultFontColor: this.defaultFontColor.invert().rgbaString};
    if (this._backgroundColor !== undefined) {
      attributes.backgroundColor = this._backgroundColor.invert().rgbaString;
    }
    this.update(attributes);
    this.items().each( (i, item) => item.invertColors(all) );
  }

  /**
   * Find the legendItem with the provided name or return undefined.
   * @param {String} name - Name of legendItem
   * @return {LegendItem} Returns undefined if not found
   */
  findLegendItemByName(name) {
    if (typeof name !== 'string') { return; }
    // console.log(name)
    return this._items.find( i => name.toLowerCase() === i.name.toLowerCase() );
  }

  /**
   * Find the legendItem with the provided name or create a new legendItem.
   * @param {String} name - Name of legendItem
   * @param {Color} color - Use this color if creating a new legendItem
   * @param {String} [decoration] - Use this decoration if creating a new legendItem. The legend default is used when omitted.
   * @return {LegendItem}
   *
   */
  findLegendItemOrCreate(name = 'Unknown', color = null, decoration) {
    let item = this.findLegendItemByName(name);
    if (!item) {
      const obj = this.viewer.objects(name);
      if (obj && obj.toString() === 'LegendItem') {
        item = obj;
      }
    }
    if (!item) {
      const itemData = {
        name: name,
        decoration: decoration
      };
      if (color) {
        itemData.swatchColor = color;
      } else if (!this.viewer.theme?.current?.legendItems) {
        const currentColors = this._items.map( i => i.swatchColor );
        // color = Color.getColor(currentColors);
        itemData.swatchColor = Color.getColor(currentColors).rgbaString;
      }
      item = this.addItems(itemData)[0];
    }
    return item;
  }

  /**
   * Returns a CGArray of LegendItems that only occur for the supplied features.
   * (i.e. the returned LegendItems are not being used for any features (or plots) not provided.
   * This is useful for determining if LegendItems should be deleted after deleting features.
   * @private
   */
  uniqueLegendsItemsFor(options = {}) {
    const selectedFeatures = new Set(options.features || []);
    const selectedPlots = new Set(options.plots || []);
    const uniqueItems = new Set();

    selectedFeatures.forEach( (f) => {
      uniqueItems.add(f.legend);
    });
    selectedPlots.forEach( (p) => {
      uniqueItems.add(p.legendItemPositive);
      uniqueItems.add(p.legendItemNegative);
    });

    const nonSelectedFeatures = new Set();
    this.viewer.features().each( (i, f) => {
      if (!selectedFeatures.has(f)) {
        nonSelectedFeatures.add(f);
      }
    });
    const nonSelectedPlots = new Set();
    this.viewer.plots().each( (i, p) => {
      if (!selectedPlots.has(p)) {
        nonSelectedPlots.add(p);
      }
    });

    nonSelectedFeatures.forEach( (f) => {
      if (uniqueItems.has(f.legend)) {
        uniqueItems.delete(f.legend);
      }
    });
    nonSelectedPlots.forEach( (p) => {
      if (uniqueItems.has(p.legendItemPositive)) {
        uniqueItems.delete(p.legendItemPositive);
      }
      if (uniqueItems.has(p.legendItemNegative)) {
        uniqueItems.delete(p.legendItemNegative);
      }
    });
    return Array.from(uniqueItems);
  }

  /**
   * Clear the box containing the legend
   */
  clear() {
    if (this.viewer.updating) {
      this.viewer._deferCanvasRefresh();
      return;
    }
    this.box.clear(this.ctx);
  }

  /**
   * Draw the legend, repainting its shared layers to preserve overlapping text
   * and avoid accumulating translucent halos or outlines on repeated draws.
   * @private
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

    // Update the box origin if relative to the map
    this.box.refresh();

    ctx.save();
    this.fillBackground();
    const haloColor = this.backgroundStyle === 'halo' ? this.backgroundColor.rgbaString : undefined;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'miter';
    ctx.setLineDash([]);
    // ctx.textBaseline = 'top';
    ctx.textBaseline = 'alphabetic'; // The default baseline works best across canvas and svg
    for (let i = 0, len = this._items.length; i < len; i++) {
      const legendItem = this._items[i];
      if (!legendItem.visible) { continue; }
      const y = legendItem.textY();
      const drawSwatch = legendItem.drawSwatch;
      const swatchWidth = legendItem.swatchWidth;
      const haloWidth = legendItem.drawingFont.size * HALO_WIDTH_RATIO;
      ctx.font = legendItem.drawingFont.css;
      ctx.textAlign = legendItem.textAlignment;
      if (drawSwatch) {
        const swatchX = legendItem.swatchX();
        if (haloColor) {
          // Match the visible half of the text stroke without painting beneath
          // translucent swatch fills. The stroke's inner edge meets the fill.
          const outlineWidth = haloWidth / 2;
          const offset = outlineWidth / 2;
          ctx.lineWidth = outlineWidth;
          ctx.strokeStyle = haloColor;
          ctx.strokeRect(swatchX - offset, y - offset, swatchWidth + outlineWidth, swatchWidth + outlineWidth);
        }
        // Draw Swatch
        ctx.fillStyle = legendItem.swatchColor.rgbaString;
        ctx.fillRect(swatchX, y, swatchWidth, swatchWidth);
        // Draw box around Swatch depending on state
        if (legendItem.swatchSelected || legendItem.swatchHighlighted) {
          const border = 2;
          ctx.lineWidth = 1;
          ctx.strokeStyle = legendItem.swatchSelected ? 'black' : 'grey';
          ctx.strokeRect(swatchX - border, y - border, swatchWidth + (border * 2), swatchWidth + (border * 2));
        }
      }
      // Draw Text Label
      ctx.fillStyle = legendItem.fontColor.rgbaString;
      this.canvas.drawText(ctx, legendItem.name, legendItem.textX(), y + legendItem.height - 1, {
        haloColor,
        haloWidth,
      });
    }
    ctx.restore();
  }

  /**
   * Returns JSON representing the object
   */
  toJSON(options = {}) {
    const json = {
      name: this.name,
      position: this.position.toJSON(options),
      textAlignment: this.textAlignment,
      defaultFont: this.defaultFont.string,
      defaultFontColor: this.defaultFontColor.rgbaString,
      defaultDecoration: this.defaultDecoration,
      defaultMinArcLength: this.defaultMinArcLength,
      backgroundStyle: this.backgroundStyle,
      items: []
    };
    // Omission represents inheritance, rather than a fixed default color.
    if (this._backgroundColor !== undefined) {
      json.backgroundColor = this.backgroundColor.rgbaString;
    }
    if (this.position.onMap) {
      json.anchor = this.anchor.toJSON(options);
    }
    // Optionally add default values
    if (!this.visible || options.includeDefaults) {
      json.visible = this.visible;
    }
    this.items().each( (i, item) => {
      json.items.push(item.toJSON(options));
    });
    return json;
  }

}

/**
 * Preserve legacy legend references when initializing a map. Older viewers
 * numbered exact duplicates in order, then looked up names ignoring case.
 * @param {Object} data - Viewer options or map data with legend, features and plots.
 * @returns {Object|undefined} Legend options with conflicting items renamed.
 *   The supplied map and items are never modified.
 * @private
 */
export function resolveLegendNames({legend, features, plots}) {
  const items = legend?.items;
  if (!Array.isArray(items) || items.length < 2) { return legend; }

  let updated = items;
  const rename = (index, name) => {
    if (updated === items) { updated = [...items]; }
    updated[index] = {...items[index], name};
  };

  const exact = new Set();
  const reserved = new Set();
  const conflicts = [];
  items.forEach(({name = ''}, index) => {
    // A reference to CDS-2 can already belong to the second item named CDS.
    const base = String(name);
    let assigned = base;
    for (let suffix = 2; exact.has(assigned); suffix += 1) {
      assigned = `${base}-${suffix}`;
    }
    exact.add(assigned);
    if (assigned !== base) { rename(index, assigned); }
    const key = assigned.toLowerCase();
    if (reserved.has(key)) { conflicts.push({index, name: assigned}); }
    reserved.add(key);
  });

  if (conflicts.length) {
    // References can create implicit items. Only scan records for case collisions.
    const reserve = name => {
      if (typeof name === 'string') { reserved.add(name.toLowerCase()); }
    };
    const records = value => Array.isArray(value) ? value : [value];
    for (const feature of records(features)) { reserve(feature?.legend); }
    for (const plot of records(plots)) {
      reserve(plot?.legend);
      reserve(plot?.legendPositive);
      reserve(plot?.legendNegative);
    }

    // Keep the first match and skip all explicit and implicit names.
    for (const {index, name} of conflicts) {
      const key = name.toLowerCase();
      let suffix = 2;
      while (reserved.has(`${key}-${suffix}`)) { suffix += 1; }
      reserved.add(`${key}-${suffix}`);
      rename(index, `${name}-${suffix}`);
    }
  }

  return updated === items ? legend : {...legend, items: updated};
}

export default Legend;
