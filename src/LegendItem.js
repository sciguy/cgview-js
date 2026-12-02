//////////////////////////////////////////////////////////////////////////////
// LegendItem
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
import utils from './Utils';

/**
 * A legendItem is used to add text to a map legend. Individual
 * Features and Plots can be linked to a legendItem, so that the feature
 * or plot color will use the swatchColor of legendItem.
 *
 * ### Action and Events
 *
 * Action                                     | Legend Method                            | LegendItem Method   | Event
 * -------------------------------------------|------------------------------------------|---------------------|-----
 * [Add](../docs.html#adding-records)         | [addItems()](Legend.html#addItems)       | -                   | legendItems-add
 * [Update](../docs.html#updating-records)    | [updateItems()](Legend.html#updateItems) | [update()](#update) | legendItems-update
 * [Remove](../docs.html#removing-records)    | [removeItems()](Legend.html#removeItems) | [remove()](#remove) | legendItems-remove
 * [Reorder](../docs.html#reordering-records) | [moveItem()](Legend.html#moveItem)       | [move()](#move)     | legendItems-moved
 * [Read](../docs.html#reading-records)       | [items()](Legend.html#items)             | -                   | -
 *
 * <a name="attributes"></a>
 * ### Attributes
 *
 * Attribute                        | Type      | Description
 * ---------------------------------|-----------|------------
 * [name](#name)                    | String    | Name to diplay for legendItem 
 * [font](#font)                    | String    | A string describing the font. Defaults to [Legend.defaultFont](Legend.html#defaultFont). See {@link Font} for details.
 * [fontColor](#fontColor)          | String    | A string describing the font color. Defaults to [Legend.defaultFontColor](Legend.html#defaultFontColor). See {@link Color} for details.
 * [fontColorOpacity](#fontColorOpacity) | Number | Text opacity from 0 to 1. Can be set independently while RGB follows the legend default.
 * [decoration](#decoration)        | String    | How the features should be drawn. Choices: 'arc', 'arrow', 'auto', 'score', 'none'. Auto uses an arc at or below 5 pixels, then grows an arrowhead while retaining a 5-pixel body. Defaults to [Legend.defaultDecoration](Legend.html#defaultDecoration) ('auto').
 * [swatchColor](#swatchColor)      | String    | A string describing the legendItem display color [Default: 'black']. See {@link Color} for details.
 * [minArcLength](#minArcLength)    | Number    | Minimum length in pixels to use when drawing arcs. From 0 to 2 pixels [Default: 1]
 * [drawSwatch](#drawSwatch)        | Boolean   | Draw the swatch beside the legendItem name [Default: true]
 * [visible](CGObject.html#visible) | Boolean   | LegendItem is visible [Default: true]
 * [meta](CGObject.html#meta)       | Object    | [Meta data](../tutorials/details-meta-data.html)
 *
 * ### Examples
 *
 * @extends CGObject
 */
class LegendItem extends CGObject {

  /**
   * Create a new legendItem. By default a legendItem will use its parent legend defaultFont,
   * defaultFontColor, defaultDecoration, and defaultMinArcLength.
   * @param {Viewer} viewer - The viewer
   * @param {Object} options - [Attributes](#attributes) used to create the legendItem
   * @param {Object} [meta] - User-defined [Meta data](../tutorials/details-meta-data.html) to add to the legendItem.
   */
  constructor(legend, options = {}, meta = {}) {
    super(legend.viewer, options, meta);
    this.legend = legend;

    this.name = utils.defaultFor(options.name, '');
    this.font = options.font;
    this.fontColor = options.fontColor;
    if (options.fontColorOpacity !== undefined) this.fontColorOpacity = options.fontColorOpacity;
    this.minArcLength = options.minArcLength;
    this.decoration = options.decoration;
    this._drawSwatch = utils.defaultFor(options.drawSwatch, true);
    // ThemeManager uses this creation-time intent to distinguish an explicit
    // map override from the LegendItem default color.
    this._swatchColorExplicit = options.swatchColor !== undefined;
    // Sequence extraction supplies an internal fallback without authoring an override.
    const defaultSwatchColor = utils.defaultFor(options._defaultSwatchColor, 'black');
    this._swatchColor = new Color( utils.defaultFor(options.swatchColor, defaultSwatchColor) );
    this._initializationComplete = true;
    this.refresh();
  }

  /**
   * Return the class name as a string.
   * @return {String} - 'LegendItem'
   */
  toString() {
    return 'LegendItem';
  }

  /**
   * @member {Legend} - Get the *Legend*
   */
  get legend() {
    return this._legend;
  }

  set legend(legend) {
    legend._items.push(this);
    this._legend = legend;
  }

  get visible() {
    return this._visible;
  }

  set visible(value) {
    // super.visible = value;
    this._visible = value;
    this.refresh();
  }

  /**
   * @member {String} - Get or set the name. The name is the text shown for the legendItem.
   * Names are case-insensitive. When setting a name, if it's not unique it
   * will be appended with a number.
   * For example, if 'my_name' already exists, it will be changed to 'my_name-2'.
   */
  get name() {
    return this._name;
  }

  set name(value) {
    const valueString = `${value}`;
    const allNames = this.legend._items
      .filter((item) => item !== this)
      .map((item) => item.name.toLowerCase());
    let suffix = 1;
    let uniqueName = valueString;
    while (allNames.includes(uniqueName.toLowerCase())) {
      suffix += 1;
      uniqueName = `${valueString}-${suffix}`;
    }
    this._name = uniqueName;
    if (this._name !== valueString) {
      console.log(`LegendItem with name '${valueString}' already exists, using name '${this._name}' instead.`)
    }
    this.refresh();
  }

  /**
   * @member {String} - Get the text alignment of the parent *Legend* text alignment. Possible values are *left*, *center*, or *right*.
   * @private
   */
  get textAlignment() {
    return this.legend.textAlignment;
  }

  /**
   * @member {Number} - Get the width in pixels.
   */
  get width() {
    return this._width;
  }

  /**
   * @member {Number} - Get the height in pixels. This will be the same as the font size.
   */
  get height() {
    return this.drawingFont.height;
  }

  /**
   * @member {Font} - Get or set the font. When setting the font, a string representing the font or a {@link Font} object can be used. For details see {@link Font}.
   */
  // get font() {
  //   return this._font;
  // }
  //
  // set font(value) {
  //   if (value === undefined) {
  //     this._font = this.legend.defaultFont;
  //   } else if (value.toString() === 'Font') {
  //     this._font = value;
  //   } else {
  //     this._font = new Font(value);
  //   }
  //   this.refresh();
  // }
  get font() {
    return this._font || this.legend.defaultFont;
  }

  /** Effective font for measurement and painting in the selected figure. */
  get drawingFont() { return this.viewer.figure.fontFor('legend', this.font); }

  set font(value) {
    if (value === undefined) {
      this._font = undefined;
    } else if (value.toString() === 'Font') {
      this._font = value;
    } else {
      this._font = new Font(value);
    }
    this.refresh();
  }

  /**
   * @member {Boolean} - Returns true if using the default legend font
   */
  get usingDefaultFont() {
    return this.font === this.legend.defaultFont;
  }

  /**
   * @member {Color} - Get or set the fontColor using a color string or {@link Color}.
   * Setting undefined restores the legend's default RGB while retaining the item's
   * current opacity. Set fontColorOpacity to undefined to inherit opacity as well.
   */
  get fontColor() {
    if (this._inheritedFontColor) {
      const color = this._inheritedFontColor;
      if (color.rgbString !== this._inheritedFontRGB) {
        // A direct RGB edit to the returned Color ends RGB inheritance.
        this._fontColor = color;
        this._inheritedFontColor = undefined;
      } else {
        const inheritedRGB = this.legend.defaultFontColor.rgbString;
        if (this._inheritedFontRGB !== inheritedRGB) {
          this._inheritedFontRGB = inheritedRGB;
          color.setColor(inheritedRGB);
        }
        return color;
      }
    }
    return this._fontColor || this.legend.defaultFontColor;
  }

  set fontColor(color) {
    // Reset RGB inheritance independently of the item's existing text opacity.
    const opacity = color === undefined && this._initializationComplete ? this.fontColor.opacity : undefined;
    this._inheritedFontColor = undefined;
    if (color === undefined) {
      this._fontColor = undefined;
      if (opacity !== undefined && opacity !== this.legend.defaultFontColor.opacity) {
        this._inheritedFontColor = this.legend.defaultFontColor.copy();
        this._inheritedFontColor.opacity = opacity;
        this._inheritedFontRGB = this.legend.defaultFontColor.rgbString;
      }
    } else if (color.toString() === 'Color') {
      this._fontColor = color;
    } else {
      this._fontColor = new Color(color);
    }
    this.refresh();
  }

  get usingDefaultFontColor() {
    return this.fontColor === (this._inheritedFontColor || this.legend.defaultFontColor);
  }

  /**
   * @member {Number} - Get or set text opacity without changing its RGB source.
   * When the text uses the legend's default RGB, its own opacity is saved as
   * `fontColorOpacity`. For inherited RGB, undefined also restores inherited opacity.
   */
  get fontColorOpacity() {
    return this.fontColor.opacity;
  }

  set fontColorOpacity(value) {
    const color = this.fontColor;
    if (value === undefined) {
      this._inheritedFontColor = undefined;
    } else if (this.usingDefaultFontColor) {
      this._inheritedFontColor = color.copy();
      this._inheritedFontColor.opacity = value;
      this._inheritedFontRGB = color.rgbString;
    } else {
      color.opacity = value;
    }
    this.refresh();
  }

  /**
   * @member {Number} - Get or set the minArcLength for legend items. The value must be between 0 to 2 pixels [Default: 1].
   *   Minimum arc length refers to the minimum size (in pixels) an arc will be drawn.
   *   At some scales, small features will have an arc length of a fraction
   *   of a pixel. In these cases, the arcs are hard to see.
   *   A minArcLength of 0 means no adjustments will be made.
   */
  get minArcLength() {
    return (this._minArcLength === undefined) ? this.legend.defaultMinArcLength : this._minArcLength;
  }

  set minArcLength(value) {
    if (value === undefined) {
      this._minArcLength = undefined;
    } else {
      this._minArcLength = utils.constrain(Number(value), 0, 2);
    }
  }

  /**
   * @member {Boolean} - Returns true if using the default min arc length
   */
  get usingDefaultMinArcLength() {
    // return this.minArcLength === this.legend.defaultMinArcLength;
    return this._minArcLength === undefined;
  }

  /**
   * @member {Boolean} - Get or set the drawSwatch property. If true a swatch will be
   * drawn beside the legendItem text.
   */
  get drawSwatch() {
    return this._drawSwatch;
  }

  set drawSwatch(value) {
    this._drawSwatch = value;
    this.refresh();
  }

  /**
   * @member {Number} - Get the swatch width (same as legendItem height).
   */
  get swatchWidth() {
    return this.height;
  }

  /**
   * @member {Color} - Get or set the swatchColor. When setting the color, a string representing the color or a {@link Color} object can be used. For details see {@link Color}.
   */
  get swatchColor() {
    return this._swatchColor;
  }

  set swatchColor(color) {
    if (color.toString() === 'Color') {
      this._swatchColor = color;
    } else {
      this._swatchColor.setColor(color);
    }
    this.refresh();
  }

  /**
   * @member {String} - Get or set the decoration. Choices are *arc*, *arrow*, *auto*, *score*, *none*.
   * When unset, the parent legend's defaultDecoration is used.
   * Auto uses an arc at or below 5 pixels, then grows an arrowhead while retaining
   * a 5-pixel body until the configured head length is reached.
   */
  get decoration() {
    return (this._decoration === undefined) ? this.legend.defaultDecoration : this._decoration;
  }

  set decoration(value) {
    if (value === undefined) {
      this._decoration = undefined;
    } else if ( utils.validate(value, ['arc', 'arrow', 'auto', 'score', 'none']) ) {
      this._decoration = value;
    }
  }

  /**
   * @member {Boolean} - Returns true if using the parent legend's default decoration.
   */
  get usingDefaultDecoration() {
    return this._decoration === undefined;
  }

  /**
   * @member {Color} - Alias for  [swatchColor](LegendItem.html#swatchColor).
   * @private
   */
  get color() {
    return this.swatchColor;
  }

  set color(color) {
    this.swatchColor = color;
  }

  /**
   * @member {Boolean} - Get or set whether this item is selected
   * @private
   */
  get swatchSelected() {
    return this.legend.selectedSwatchedItem === this;
  }

  set swatchSelected(value) {
    if (value) {
      this.legend.selectedSwatchedItem = this;
    } else {
      if (this.legend.selectedSwatchedItem === this) {
        this.legend.selectedSwatchedItem = undefined;
      }
    }
  }

  /**
   * @member {Boolean} - Get or set whether this item is highlighted
   * @private
   */
  get swatchHighlighted() {
    return this.legend.highlightedSwatchedItem === this;
  }

  set swatchHighlighted(value) {
    if (value) {
      this.legend.highlightedSwatchedItem = this;
    } else {
      if (this.legend.highlightedSwatchedItem === this) {
        this.legend.highlightedSwatchedItem = undefined;
      }
    }
  }

  /**
   * Refresh parent legend
   * @private
   */
  refresh() {
    if (this._initializationComplete) {
      this.legend.refresh();
    }
  }

  /**
   * Returns the text x position
   * @private
   */
  textX() {
    const legend = this.legend;
    const box = legend.box;
    if (this.textAlignment === 'left') {
      return this.drawSwatch ? (this.swatchX() + this.swatchWidth + legend.swatchPadding) : box.leftPadded;
    // } else if (this.textAlignment === 'center') {
    //   return box.centerX;
    } else if (this.textAlignment === 'right') {
      return this.drawSwatch ? (this.swatchX() - legend.swatchPadding) : box.rightPadded;
    }
  }

  /**
   * Returns the text y position
   * @private
   */
  textY() {
    const legend = this.legend;
    // let y = legend.originY + legend.padding;
    let y = legend.box.topPadded;
    const visibleItems = this.legend.visibleItems();
    for (let i = 0, len = visibleItems.length; i < len; i++) {
      const item = visibleItems[i];
      if (item === this) { break; }
      y += (item.height * 1.5);
    }
    return y;
  }


  /**
   * Returns the swatch x position
   * @private
   */
  swatchX() {
    const box = this.legend.box;
    if (this.textAlignment === 'left') {
      return box.leftPadded;
    // } else if (this.textAlignment === 'center') {
    //   return box.leftPadded;
    } else if (this.textAlignment === 'right') {
      return box.rightPadded - this.swatchWidth;
    }
  }

  /**
   * Returns the swatch y position
   * @private
   */
  swatchY() {
    return this.textY();
  }

  /**
   * Returns true if the swatch contains the provided point
   * @private
   */
  _swatchContainsPoint(pt) {
    const x = this.swatchX();
    const y = this.swatchY();
    if (pt.x >= x && pt.x <= x + this.height && pt.y >= y && pt.y <= y + this.height) {
      return true;
    }
  }

  /**
   * Returns true if the text contains the provided point
   * @private
   */
  _textContainsPoint(pt) {
    const textX = this.textX();
    const textY = this.textY();
    if (this.textAlignment === 'right') {
      if (pt.x <= textX && pt.x >= textX - this.width && pt.y >= textY && pt.y <= textY + this.height) {
        return true;
      }
    } else {
      if (pt.x >= textX && pt.x <= textX + this.width && pt.y >= textY && pt.y <= textY + this.height) {
        return true;
      }
    }
  }

  /**
   * Highlight this legendItem
   * @param {Color} color - Color for the highlight
   */
  highlight(color = this.fontColor) {
    if (!this.visible || !this.legend.visible) { return; }
    // let ctx = this.canvas.context('background');
    // ctx.fillStyle = color;
    // ctx.fillRect(this.textX(), this.textY(), this.width, this.height);
    const ctx = this.canvas.context('ui');
    let x = this.textX();
    // if (this.textAlignment === 'center') {
    //   x -= (this.width / 2);
    if (this.textAlignment === 'right') {
      x -= this.width;
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = color.rgbaString;

    // Rectangle Outline
    // ctx.strokeRect(x, this.textY(), this.width, this.height);

    // Rounded Rectangle Outline
    const padding = 2;
    const corner = this.height / 4;
    ctx.beginPath();
    ctx.roundRect(x - padding, this.textY() - padding, this.width + (2*padding), this.height + (2*padding), [corner]);
    ctx.stroke();
  }

  /**
   * Invert the swatch color
   */
  invertColors(all = true) {
    const attributes = {};
    if (all) {
      attributes.swatchColor = this.swatchColor.invert().rgbaString;
      // swatchColor: this.swatchColor.invert().rgbaString
    };
    if (!this.usingDefaultFontColor) {
      attributes.fontColor = this.fontColor.invert().rgbaString;
    }
    this.update(attributes);
  }

  /**
   * Remove legendItem
   */
  remove() {
    this.legend.removeItems(this);
  }

  /**
   * Move this legendItem to a new index in the array of Legend legendItems.
   * @param {Number} newIndex - New index for this caption (0-based)
   */
  move(newIndex) {
    const currentIndex = this.legend.items().indexOf(this);
    this.legend.moveItem(currentIndex, newIndex);
  }

  /**
   * Update legendItem [attributes](#attributes).
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {Object} attributes - Object describing the properties to change
   */
  update(attributes) {
    this.legend.updateItems(this, attributes);
  }

  /**
   * Returns the features that have this legendItem
   * @param {Integer|String|Array} term - See [CGArray.get](CGArray.html#get) for details.
   * @return {Feature|CGArray}
   */
  features(term) {
    return this.viewer._features.filter( f => f.legendItem === this ).get(term);
  }

  /**
   * Returns the plots that have this legendItem
   * @param {Integer|String|Array} term - See [CGArray.get](CGArray.html#get) for details.
   * @return {Feature|CGArray}
   */
  plots(term) {
    return this.viewer._plots.filter( p => p.legendItem.includes(this) ).get(term);
  }

  /**
   * Returns JSON representing the object
   */
  toJSON(options = {}) {
    const json = {
      name: this.name,
      // font: this.font.string,
      // fontColor: this.fontColor.rgbaString,
      swatchColor: this.swatchColor.rgbaString
      // visible: this.visible
    };
    // Optionally add default values
    if (!this.usingDefaultDecoration || options.includeDefaults) {
      json.decoration = this.decoration;
    }
    if (!this.visible || options.includeDefaults) {
      json.visible = this.visible;
    }
    if (!this.usingDefaultFontColor || (options.includeDefaults && !this._inheritedFontColor)) {
      json.fontColor = this.fontColor.rgbaString;
    }
    if (this._inheritedFontColor) {
      json.fontColorOpacity = this.fontColor.opacity;
    }
    if (!this.usingDefaultFont || options.includeDefaults) {
      json.font = this.font.string;
    }
    if (!this.usingDefaultMinArcLength || options.includeDefaults) {
      json.minArcLength = this.minArcLength;
    }
    // Meta Data (TODO: add an option to exclude this)
    if (Object.keys(this.meta).length > 0) {
      json.meta = this.meta;
    }
    return json;
  }

}

export default LegendItem;
