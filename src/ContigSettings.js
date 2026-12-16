//////////////////////////////////////////////////////////////////////////////
// ContigSettings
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

// A sequence shares one set of gap, edge and label settings across its contigs.

import Color from './Color';
import Font from './Font';

const DEFAULT_LABEL_FONT = 'sans-serif,bold,12';
const LABEL_ORIENTATIONS = ['curved', 'radial', 'horizontal'];
const LABEL_POSITIONS = ['inside', 'outside', 'both'];

/**
 * Display settings shared by all contigs in a {@link Sequence}. Changing the
 * gap changes display coordinates only. Edges and names work with or without gaps.
 *
 * ### Action and Events
 *
 * Action | Method | Event
 * -------|--------|------
 * Update | [update()](#update) | sequence-contig-settings-update
 *
 * ### Attributes
 *
 * Attribute | Type | Description
 * ----------|------|------------
 * [gap](#gap) | Number | Relative total gap size from 0 (off) to 1 (half the map), shared by both formats [Default: 0].
 * [showEdges](#showEdges) | Boolean | Draw lines across the tracks at the start and end of each visible contig [Default: false].
 * [edgeColor](#edgeColor) | String | Boundary line color. Omit or set to null to follow the track divider color.
 * [edgeThickness](#edgeThickness) | Number | Boundary line width in pixels. Omit or set to null to follow the track divider thickness; 0 hides the lines.
 * [showLabels](#showLabels) | Boolean | Show complete contig names where they fit [Default: false].
 * [labelFont](#labelFont) | String | Font used to measure and draw contig names [Default: 'sans-serif,bold,12']. See {@link Font}.
 * [labelOrientation](#labelOrientation) | String | Contig label orientation: 'curved', 'radial', or 'horizontal' [Default: 'radial'].
 * [labelPosition](#labelPosition) | String | Side of the map for contig labels: 'inside', 'outside', or 'both' [Default: 'inside'].
 *
 * @example
 * cgv.sequence.contigSettings.update({gap: 0.1, showEdges: true, showLabels: true});
 */
class ContigSettings {
  /**
   * @param {Sequence} sequence - Owner of these settings.
   * @param {Object} [options] - Initial display options from sequence.contigSettings.
   */
  constructor(sequence, options = {}) {
    this._sequence = sequence;
    this._gap = 0;
    this.gap = options.gap;
    this._showEdges = Boolean(options.showEdges);
    this._showLabels = Boolean(options.showLabels);
    this.labelFont = options.labelFont;
    this._labelOrientation = 'radial';
    this.labelOrientation = options.labelOrientation;
    this._labelPosition = 'inside';
    this.labelPosition = options.labelPosition;
    this.edgeColor = options.edgeColor;
    this.edgeThickness = options.edgeThickness;
  }

  toString() { return 'ContigSettings'; }

  /**
   * @member {Number} - Gap ratio from 0 to 1. Circular maps include a gap after
   * each contig; linear maps only between contigs. Invalid values are ignored.
   */
  get gap() { return this._gap; }
  set gap(value) {
    if (!Number.isFinite(value) || value < 0 || value > 1 || value === this._gap) { return; }
    this._gap = value;
    if (this._sequence.mapContig) { this._sequence._updateScale(); }
  }

  /**
   * @member {Boolean} - Show both edges of each visible contig. Adjacent contigs
   * share a line where their edges meet. Hiding the track divider leaves
   * contig edges visible.
   */
  get showEdges() { return this._showEdges; }
  set showEdges(value) { this._setAppearance('_showEdges', Boolean(value)); }

  /** @member {Boolean} - Draw full contig names on the selected side when space permits. */
  get showLabels() { return this._showLabels; }
  set showLabels(value) { this._setAppearance('_showLabels', Boolean(value)); }

  /** @member {Font} - Contig name font. Accepts a Font or a family,style,size descriptor. */
  get labelFont() { return this._labelFont; }
  set labelFont(value) {
    const font = value?.toString() === 'Font' ? value : new Font(value ?? DEFAULT_LABEL_FONT);
    this._setAppearance('_labelFont', font);
  }

  /**
   * @member {String} - Curved labels follow the backbone. Radial labels follow a
   * circular spoke or read away from the tracks on a linear map. Horizontal
   * labels read from left to right in both formats.
   */
  get labelOrientation() { return this._labelOrientation; }
  set labelOrientation(value) {
    if (LABEL_ORIENTATIONS.includes(value)) { this._setAppearance('_labelOrientation', value); }
  }

  /**
   * @member {String} - Inside is below a linear map, outside is above it.
   * With 'both', each copy is shown independently when it fits.
   */
  get labelPosition() { return this._labelPosition; }
  set labelPosition(value) {
    if (LABEL_POSITIONS.includes(value)) { this._setAppearance('_labelPosition', value); }
  }

  /** @member {Color} - Resolved boundary color. Null or undefined restores live track divider inheritance. */
  get edgeColor() { return this._edgeColor ?? this._sequence.viewer.dividers.track.color; }
  set edgeColor(value) {
    const color = value == null ? undefined : (value.toString() === 'Color' ? value : new Color(value));
    this._setAppearance('_edgeColor', color);
  }

  /** @member {Number} - Resolved width in pixels, independent of zoom. Null or undefined follows the track divider. */
  get edgeThickness() { return this._edgeThickness ?? this._sequence.viewer.dividers.track.thickness; }
  set edgeThickness(value) {
    if (value == null || (Number.isFinite(value) && value >= 0)) {
      this._setAppearance('_edgeThickness', value ?? undefined);
    }
  }

  _setAppearance(key, value) {
    if (this[key] === value) { return; }
    this[key] = value;
    if (!this._sequence.mapContig) { return; }
    if (this._batching) { this._needsDraw = true; }
    else { this._sequence.viewer.drawFull(); }
  }

  /**
   * Update contig display settings and emit sequence-contig-settings-update.
   * Appearance changes redraw once; a gap-only change updates scales and lets
   * the caller choose a fast or full draw.
   * @param {Object} attributes - Settings to change; omitted fields are preserved.
   * @returns {void}
   */
  update(attributes) {
    const viewer = this._sequence.viewer;
    this._batching = true;
    try {
      viewer.updateRecords(this, attributes, {recordClass: 'ContigSettings',
        validKeys: ['gap', 'showEdges', 'edgeColor', 'edgeThickness', 'showLabels', 'labelFont', 'labelOrientation', 'labelPosition']});
    } finally {
      this._batching = false;
      if (this._needsDraw) { this._needsDraw = false; viewer.drawFull(); }
    }
    viewer.trigger('sequence-contig-settings-update', {attributes});
  }

  /** Invert only an explicit color; inherited colors follow the divider. @private */
  invertColors() {
    if (this._edgeColor !== undefined) { this.update({edgeColor: this._edgeColor.invert().rgbaString}); }
  }

  /**
   * @param {Object} [options] - includeDefaults writes default label styles, zero gap and null inherited styles.
   * @returns {Object} JSON settings, without resolving or changing inherited values.
   */
  toJSON(options = {}) {
    const json = {showEdges: this.showEdges, showLabels: this.showLabels};
    if (this.labelFont.string !== DEFAULT_LABEL_FONT || options.includeDefaults) { json.labelFont = this.labelFont.string; }
    if (this.labelOrientation !== 'radial' || options.includeDefaults) { json.labelOrientation = this.labelOrientation; }
    if (this.labelPosition !== 'inside' || options.includeDefaults) { json.labelPosition = this.labelPosition; }
    if (this.gap !== 0 || options.includeDefaults) { json.gap = this.gap; }
    if (this._edgeColor !== undefined || options.includeDefaults) { json.edgeColor = this._edgeColor?.rgbaString ?? null; }
    if (this._edgeThickness !== undefined || options.includeDefaults) { json.edgeThickness = this._edgeThickness ?? null; }
    return json;
  }
}

export default ContigSettings;
