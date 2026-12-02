//////////////////////////////////////////////////////////////////////////////
// Annotation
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
import ExternalLabelRendererHost from './ExternalLabelRendererHost';
import Font from './Font';
import Color from './Color';
import NCList from './NCList';
import utils from './Utils';
import FeatureLabelRenderer from './FeatureLabelRenderer';

/**
 * Annotation controls the drawing and layout of features labels
 * See [label settings and JSON migration](../docs.html#s.label-settings) for
 * shared outside-label options and compatibility with older maps.
 *
 * ### Action and Events
 *
 * Action                                    | Viewer Method                        | Annotation Method   | Event
 * ------------------------------------------|--------------------------------------|---------------------|-----
 * [Update](../docs.html#s.updating-records) | -                                    | [update()](#update) | annotation-update
 * [Read](../docs.html#s.reading-records)    | [annotation](Viewer.html#annotation) | -                   | -
 *
 * <a name="attributes"></a>
 * ### Attributes
 *
 * Attribute                        | Type      | Description
 * ---------------------------------|-----------|------------
 * [font](#font)                    | String    | A string describing the font [Default: 'monospace, plain, 12']. See {@link Font} for details.
 * [color](#color)                  | String   | A string describing the color of all labels [Default: undefined]. When undefined, outside labels use the feature legend color and inline labels choose black or white for contrast. See {@link Color} for details.
 * [onlyDrawFavorites](#onlyDrawFavorites) | Boolean   | Only draw labels for features that are favorited [Default: false]
 * [labelLineThickness](#labelLineThickness) | Number | Thickness of outside label leader lines in pixels. Must be positive; fractional values are supported [Default: 1]
 * [labelMethod](#labelMethod) | String | Outside label method: 'adaptive', 'classic', or a registered custom renderer [Default: 'adaptive']
 * [labelDensity](#labelDensity) | Number | Outside label density, from Clean (0) to Maximum (1). Shared by Classic and Adaptive [Default: 0]
 * [keepLabelsInView](#keepLabelsInView) | Boolean | Keep outside labels within the viewport [Default: true]
 * [labelSpacing](#labelSpacing) | Number | Minimum spacing between outside labels, also used as viewport padding, in pixels [Default: 3]. Adaptive triples the spacing between labels on different contigs when sequence.contigSettings.gap > 0.
 * [labelPosition](#labelPosition) | String | Where feature labels are drawn. Choices: 'outside', 'inline', 'auto'. With 'auto', outside labels are fallbacks for labels that do not fit inline [Default: 'auto']
 * [inlineLabelAllowShrinking](#inlineLabelAllowShrinking) | Boolean | Shrink inline labels down to the renderer's minimum font size [Default: true]
 * [inlineLabelAllowTruncation](#inlineLabelAllowTruncation) | Boolean | Truncate inline labels with an ellipsis when the full name cannot fit [Default: false]
 * [inlineLabelColor](#inlineLabelColor) | String | Optional inline-label color override. When omitted, `color` is used if defined; otherwise black or white is selected for contrast against the rendered feature color.
 * [visible](CGObject.html#visible) | Boolean   | Labels are visible [Default: true]
 * [meta](CGObject.html#meta)       | Object    | [Meta data](../tutorials/details-meta-data.html) for Annotation
 *
 * ### Examples
 * ```js
 * // Only draw labels for features that have been marked as a favorite
 * cgv.annotation.update({
 *   onlyDrawFavorites: true
 * });
 *
 * // Choose Classic outside labels with shared density and spacing.
 * cgv.annotation.update({
 *   labelMethod: 'classic',
 *   labelDensity: 0.5,
 *   keepLabelsInView: true,
 *   labelSpacing: 3
 * });
 *
 * // Use inline labels where possible and outside labels as fallbacks.
 * cgv.annotation.update({
 *   labelPosition: 'auto',
 *   inlineLabelAllowShrinking: true,
 *   inlineLabelAllowTruncation: true
 * });
 * ```
 *
 * @extends CGObject
 */
class Annotation extends CGObject {

  /**
   * Create the annotation.
   * @param {Viewer} viewer - The viewer
   * @param {Object} options - [Attributes](#attributes) used to create the annotation
   * @param {Object} [meta] - User-defined [Meta data](../tutorials/details-meta-data.html) to add to the annotation.
   */
  constructor(viewer, options = {}, meta = {}) {
    super(viewer, options, meta);
    this._labels = new CGArray();
    this.font = utils.defaultFor(options.font, 'monospace, plain, 12');
    this.labelLineLength = utils.defaultFor(options.labelLineLength, 20);
    this._labelLineMarginInner = 10;
    this._labelLineMarginOuter = 5; // NOT REALLY IMPLEMENTED YET
    this.labelLineThickness = utils.defaultFor(options.labelLineThickness, 1);
    this.refresh();
    this._visibleLabels = new CGArray();
    this.color = options.color;
    this.lineCap = 'round';
    // this.lineCap = 'butt';
    /**
     * Draw labels only for features whose [favorite](Feature.html#favorite) flag is set.
     * @member {Boolean} Annotation#onlyDrawFavorites
     * @default false
     */
    this.onlyDrawFavorites = utils.defaultFor(options.onlyDrawFavorites, false);
    this.labelPosition = utils.defaultFor(options.labelPosition, 'auto');
    this.inlineLabelAllowShrinking = utils.defaultFor(options.inlineLabelAllowShrinking, true);
    this.inlineLabelAllowTruncation = utils.defaultFor(options.inlineLabelAllowTruncation, false);
    this.inlineLabelColor = options.inlineLabelColor;
    this._featureLabelRenderer = new FeatureLabelRenderer(this);

    this.labelDensity = options.labelDensity;
    this.keepLabelsInView = options.keepLabelsInView;
    this.labelSpacing = options.labelSpacing;
    this._externalLabels = new ExternalLabelRendererHost(this, options.labelMethod);

    this.viewer.trigger('annotation-update', { attributes: this.toJSON({includeDefaults: true}) });

    // this._debug = true;
  }

  /**
   * Return the class name as a string.
   * @return {String} - 'Annotation'
   */
  toString() {
    return 'Annotation';
  }

  /**
   * @member {Color} - Get or set the label color. When setting the color, a
   * string representing the color or a {@link Color} object can be used. For
   * details see {@link Color}.
   */
  get color() {
    return this._color;
  }

  set color(value) {
    if (value === undefined || value.toString() === 'Color') {
      this._color = value;
    } else {
      this._color = new Color(value);
    }
  }

  /**
   * @member {Number} - Get or set the label line length.
   */
  get labelLineLength() {
    return this._labelLineLength;
  }

  set labelLineLength(value) {
    this._labelLineLength = value;
  }

  /**
   * @member {Font} - Get or set the font. When setting the font, a string
   * representing the font or a {@link Font} object can be used. For details
   * see {@link Font}.
   */
  get font() {
    return this._font;
  }

  /** Effective font for measurement and painting in the selected figure. */
  get drawingFont() { return this.viewer.figure.fontFor('featureLabels', this.font); }

  set font(value) {
    if (value.toString() === 'Font') {
      this._font = value;
    } else {
      this._font = new Font(value);
    }
    this.refreshLabelWidths();
    // FIXME: can we use update to do this??
    this._font.on('change', () => this.refreshLabelWidths());
  }

  /**
   * @member {Number} - The number of labels in the set.
   */
  get length() {
    return this._labels.length;
  }

  /**
   * @member {String} - Where feature labels are drawn: 'outside', 'inline',
   * or 'auto'. In 'auto' mode, outside labels are only used when inline
   * placement is unavailable.
   */
  get labelPosition() {
    return this._labelPosition;
  }

  set labelPosition(value) {
    this._labelPosition = ['outside', 'inline', 'auto'].includes(value) ? value : 'auto';
  }

  /**
   * @member {Boolean} - Whether inline labels may shrink to fit their feature.
   */
  get inlineLabelAllowShrinking() {
    return this._inlineLabelAllowShrinking;
  }

  set inlineLabelAllowShrinking(value) {
    this._inlineLabelAllowShrinking = Boolean(value);
  }

  /**
   * @member {Boolean} - Whether inline labels may be shortened with an ellipsis.
   */
  get inlineLabelAllowTruncation() {
    return this._inlineLabelAllowTruncation;
  }

  set inlineLabelAllowTruncation(value) {
    this._inlineLabelAllowTruncation = Boolean(value);
  }

  /**
   * @member {Color} - Optional inline-label color override.
   */
  get inlineLabelColor() {
    return this._inlineLabelColor;
  }

  set inlineLabelColor(value) {
    if (value === undefined || value === null || value === '' || value.toString() === 'Color') {
      this._inlineLabelColor = value || undefined;
    } else {
      this._inlineLabelColor = new Color(value);
    }
  }

  /**
   * Draw names inside the supplied visible feature bodies.
   * @param {Feature[]} features - Features painted by the current slot pass.
   * @param {Number} centerOffset - Slot center offset.
   * @param {Number} slotThickness - Slot thickness.
   * @param {CGRange} visibleRange - Visible slot range.
   * @param {Slot} slot - Slot being drawn.
   * @param {String} [layer='map'] - Canvas layer on which to draw the labels.
   * @private
   */
  drawFeatureLabels(features, centerOffset, slotThickness, visibleRange, slot, layer = 'map') {
    if (!this.visible || !['inline', 'auto'].includes(this.labelPosition)) { return; }
    this._featureLabelRenderer.draw(features, centerOffset, slotThickness, visibleRange, slot, layer);
  }

  /**
   * Returns a [CGArray](CGArray.html) of internal [feature labels](Feature.html#label) or a single label.
   * @param {Integer|String|Array} term - See [CGArray.get](CGArray.html#get) for details.
   * @return {CGArray}
   */
  labels(term) {
    return this._labels.get(term);
  }

  /**
   * Add a new label to the set.
   * @param {Object} label - The internal [feature label](Feature.html#label) to add to the set.
   */
  addLabel(label) {
    this._labels.push(label);
  }

  /**
   * Remove a label or an array of labels from the set.
   * @param {Object|Array} labels - Internal [feature labels](Feature.html#label) to remove from the set.
   */
  removeLabels(labels) {
    labels = (labels.toString() === 'CGArray') ? labels : new CGArray(labels);
    this._labels = this._labels.filter( i => !labels.includes(i) );
    this.refresh();
  }

  // Called from Viewer.add/removeFeatures() and Sequence.updateContigs(), Viewer.updateFeatures(), Viewer.updateTracks()
  refresh() {
    this._externalLabels?.clear('data');
    // Remove labels that are on invisible contigs
    // const labels = this._labels.filter( (l) => l.feature.contig.visible);

    // Remove labels:
    // - on invisible features
    // - with features on invisible contigs
    // - with features on invisible tracks
    // - contig is undefined (contig?)
    const labels = this._labels.filter( (l) => l.feature.visible && l.feature.contig?.visible && l.feature.tracks().some( (t) => t.visible ));

    this._availableLabels = labels;
    // Update default Bp for labels
    for (const label of labels) {
      label.bpDefault = label.feature.mapRange.middle;
    }
    this._labelsNCList = new NCList(labels, {
      circularLength: this.sequence.length, startProperty: 'mapStart', stopProperty: 'mapStop', rangeProperty: 'mapRange',
    });
  }

  refreshLabelWidths() {
    const labelFonts = this._labels.map( i => i.font.css );
    const labelTexts = this._labels.map( i => i.name );
    const labelWidths = Font.calculateWidths(this.canvas.context('map'), labelFonts, labelTexts);
    for (let i = 0, len = this._labels.length; i < len; i++) {
      this._labels[i].width = labelWidths[i];
    }
  }

  // Determine basepair position for each label.
  // This will just be the center of the feature,
  // unless the the whole feature is not visible.
  _calculatePositions(labels) {
    labels = labels || this._labels;
    const visibleRange = this._visibleRange;
    let label, feature, containsStart, containsStop;
    let featureLengthDownStream, featureLengthUpStream;
    const sequence = this.sequence;
    for (let i = 0, len = labels.length; i < len; i++) {
      label = labels[i];
      feature = label.feature;
      const mapRange = feature.mapRange;
      if (mapRange.isWrapped() && !mapRange.isMapDomain()) {
        // An origin-crossing contig has two separated pieces on the map. Anchor
        // to its midpoint when visible, otherwise to the largest visible piece.
        label.bp = label.bpDefault;
        if (!visibleRange.containsMapBp(label.bp)) {
          let longest = 0;
          const visibleSegments = visibleRange.mapRanges;
          for (const segment of feature.mapRanges) {
            for (const visible of visibleSegments) {
              const start = Math.max(segment.start, visible.start);
              const stop = Math.min(segment.stop, visible.stop);
              if (stop - start + 1 > longest) {
                longest = stop - start + 1;
                label.bp = (start + stop) / 2;
              }
            }
          }
        }
        label.lineAttachment = this.viewer.layout.clockPositionForBp(label.bp, true);
        continue;
      }
      containsStart = visibleRange.containsMapBp(feature.mapStart);
      containsStop = visibleRange.containsMapBp(feature.mapStop);
      if (containsStart && containsStop) {
        label.bp = label.bpDefault;
        label.lineAttachment = label.lineAttachmentDefault;
        // console.log(label.lineAttachment)
      } else {
        if (containsStart) {
          label.bp = feature.mapRange.getStartPlus( sequence.lengthOfRange(feature.mapStart, visibleRange.stop) / 2 );
        } else if (containsStop) {
          label.bp = feature.mapRange.getStopPlus( -sequence.lengthOfRange(visibleRange.start, feature.mapStop) / 2 );
        } else {
          featureLengthDownStream = sequence.lengthOfRange(visibleRange.stop, feature.mapStop);
          featureLengthUpStream = sequence.lengthOfRange(feature.mapStart, visibleRange.start);
          const halfVisibleRangeLength = visibleRange.length / 2;
          const center = visibleRange.start + halfVisibleRangeLength;
          if (featureLengthUpStream > featureLengthDownStream) {
            label.bp = center + (halfVisibleRangeLength * featureLengthDownStream / (featureLengthDownStream + featureLengthUpStream));
          } else {
            label.bp = center + (halfVisibleRangeLength * featureLengthUpStream / (featureLengthDownStream + featureLengthUpStream));
          }
        }
        // Calculate where the label line should attach to Label.
        // The attachemnt point should be the opposite clock position of the feature.
        // This might need to be recalculated of the label has moved alot
        label.lineAttachment = this.viewer.layout.clockPositionForBp(label.bp, true);
      }
    }
  }

  visibleLabels() {
    let labelArray = new CGArray();
    const visibleRange = this._visibleRange;
    if (visibleRange) {
      if (visibleRange.start === 1 && visibleRange.stop === this.sequence.length) {
        // labelArray = this._labels;
        labelArray = this._availableLabels; // Only labels that are on visible contigs;
      } else {
        labelArray = this._labelsNCList.find(visibleRange.start, visibleRange.stop);
      }
    }
    return labelArray;
  }

  // Labels must already be sorted so favorite are first
  _onlyFavoriteLabels(labels) {
    labels = labels || this._labels;
    const nonFavoriteIndex = labels.findIndex( (label) => !label.feature.favorite );
    if (nonFavoriteIndex !== -1) {
      return labels.slice(0, nonFavoriteIndex);
    } else {
      return labels;
    }
  }

  _sortByPriority(labels) {
    labels = labels || this._labels;
    labels.sort( (a, b) => {
      if (b.feature.favorite === a.feature.favorite) {
        return b.feature.length - a.feature.length;
      } else {
        return a.feature.favorite ? -1 : 1;
      }
    });
    return labels;
  }

  /**
   * Invert color
   */
  invertColors() {
    const attributes = {};
    if (this.color) {
      attributes.color = this.color.copy().invert().rgbaString;
    }
    if (this.inlineLabelColor) {
      attributes.inlineLabelColor = this.inlineLabelColor.copy().invert().rgbaString;
    }
    if (Object.keys(attributes).length > 0) {
      this.update(attributes);
    }
  }

  /** Registered outside-label renderer ID. Adaptive is the default. */
  get labelMethod() { return this._externalLabels.id; }
  set labelMethod(id) { this._externalLabels.select(id); }

  /** Outside-label density from Clean (0) to Maximum (1), clamped to this range. */
  get labelDensity() { return this._labelDensity; }
  set labelDensity(value) {
    const density = Number(value);
    this._labelDensity = Number.isFinite(density) ? Math.max(0, Math.min(1, density)) : 0;
    this._externalLabels?.updateOptions(this._labelRendererOptions);
  }

  /** Keep outside labels within the viewport, inset by labelSpacing. Defaults to true. */
  get keepLabelsInView() { return this._keepLabelsInView; }
  set keepLabelsInView(value) {
    this._keepLabelsInView = value !== false;
    this._externalLabels?.updateOptions(this._labelRendererOptions);
  }

  /**
   * Nonnegative outside-label spacing and viewport padding in pixels. Defaults to 3.
   * Adaptive uses three times this spacing between different contigs when sequence.contigSettings.gap > 0.
   */
  get labelSpacing() { return this._labelSpacing; }
  set labelSpacing(value) {
    const spacing = Number(value);
    this._labelSpacing = Number.isFinite(spacing) ? Math.max(0, spacing) : 3;
    this._externalLabels?.updateOptions(this._labelRendererOptions);
  }

  /**
   * Assemble the renderer's internal option names from shared annotation settings.
   * @returns {Object} Independent snapshot; changing it does not change Annotation.
   * @private
   */
  get _labelRendererOptions() {
    return {labelDensity: this.labelDensity, constrainToViewport: this.keepLabelsInView, gap: this.labelSpacing};
  }

  /** Latest displayed external label counts and synchronous draw time. */
  get externalLabelStats() { return this._externalLabels.stats; }

  /**
   * Live label counts, independent of export and not saved in map JSON.
   * @returns {{total: Number, drawn: Number}} Named feature labels in the map and
   *   currently drawn labels (outside plus distinct inline features). Constant-time
   *   read; does not calculate placement or trigger drawing. Outside placements
   *   can extend offscreen when viewport containment is disabled.
   */
  get labelStats() {
    const outside = this.labelPosition !== 'inline' ? this.externalLabelStats.visible : 0;
    const inline = this.labelPosition !== 'outside' ? this._featureLabelRenderer.drawnFeatures.size : 0;
    return {total: this._labels.length, drawn: this.visible ? outside + inline : 0};
  }

  /** Last published placements, including the displayed hit boxes and leaders. */
  get externalLabelPlacements() { return this._externalLabels.placements; }

  /** External label stroke thickness in pixels. */
  get labelLineThickness() { return this._labelLineThickness; }
  get drawingLabelLineThickness() { return this.viewer.figure.lineWidth('labelConnector', this.labelLineThickness); }
  set labelLineThickness(value) {
    const thickness = Number(value);
    if (!Number.isFinite(thickness) || thickness <= 0) { throw new RangeError('labelLineThickness must be positive'); }
    this._labelLineThickness = thickness;
  }

  drawLabelLine(label, ctx, lineWidth) {
    this._externalLabels.drawLabelLine(label, ctx, lineWidth);
  }

  draw(innerCenterOffset, outerCenterOffset, fast, contigLabelBounds) {
    this._featureLabelRenderer.beginDraw();
    if (!['outside', 'auto'].includes(this.labelPosition)) {
      this._visibleLabels = new CGArray();
      return;
    }
    this._fastDraw = fast;
    // TRY refreshing through addFeatures/remove
    // if (this._labels.length !== this._labelsNCList.length) {
    //   this.refresh();
    // }

    // this._visibleRange = this.canvas.visibleRangeForCenterOffset(outerCenterOffset);
    this._visibleRange = this.canvas.visibleRangeForCenterOffset(outerCenterOffset, { float: true, margin: 100 });

    this._innerCenterOffset = innerCenterOffset;
    this._outerCenterOffset = outerCenterOffset;

    // Find Labels that are within the visible range and calculate bounds
    let possibleLabels = this.visibleLabels(outerCenterOffset);

    // Inline labels take precedence in auto mode. Features rejected by
    // fitting or collision checks remain available as outside fallbacks.
    if (this.labelPosition === 'auto') {
      const inlineFeatures = this._featureLabelRenderer.visibleInlineFeatures();
      if (inlineFeatures.size > 0) {
        possibleLabels = possibleLabels.filter(label => !inlineFeatures.has(label.feature));
      }
    }

    possibleLabels = this._sortByPriority(possibleLabels);
    if (this.onlyDrawFavorites) {
      possibleLabels = this._onlyFavoriteLabels(possibleLabels);
    }
    this._externalLabels.draw(possibleLabels, innerCenterOffset, outerCenterOffset, fast, contigLabelBounds);
  }

  /**
   * Update annotation [attributes](#attributes).
   * See [updating records](../docs.html#s.updating-records) for details.
   * @param {Object} attributes - Object describing the properties to change
   */
  update(attributes) {
    this.viewer.updateRecords(this, attributes, {
      recordClass: 'Annotation',
      validKeys: ['labelMethod', 'labelDensity', 'keepLabelsInView', 'labelSpacing', 'labelLineThickness', 'color', 'font', 'onlyDrawFavorites', 'visible', 'labelPosition', 'inlineLabelAllowShrinking', 'inlineLabelAllowTruncation', 'inlineLabelColor']
    });
    this.viewer.trigger('annotation-update', { attributes });
  }

  /**
   * Returns JSON representing the object
   */
  toJSON(options = {}) {
    const json = {
      font: this.font.string,
      color: this.color && this.color.rgbaString,
      onlyDrawFavorites: this.onlyDrawFavorites,
      labelPosition: this.labelPosition,
      inlineLabelAllowShrinking: this.inlineLabelAllowShrinking,
      inlineLabelAllowTruncation: this.inlineLabelAllowTruncation,
      inlineLabelColor: this.inlineLabelColor && this.inlineLabelColor.rgbaString,
      labelMethod: this.labelMethod,
      labelDensity: this.labelDensity,
      keepLabelsInView: this.keepLabelsInView,
      labelSpacing: this.labelSpacing,
      labelLineThickness: this.labelLineThickness,
      visible: this.visible
    };
    // Optionally add default values
    // if (!this.visible || options.includeDefaults) {
    //   json.visible = this.visible;
    // }
    return json;
  }

}


export default Annotation;
