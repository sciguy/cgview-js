//////////////////////////////////////////////////////////////////////////////
// Figure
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

// Each publication figure saves a map view, physical dimensions and optional
// layout settings. Figures share the viewer's map data, so edits appear in
// every figure while each retains its own position and zoom.

import Font from './Font';
import { captureView, readView, restoreView } from './MapView';

const MM_PER_INCH = 25.4;
const UNITS_PER_INCH = 96;
export const UNITS_PER_POINT = UNITS_PER_INCH / 72;
const mmToUnits = mm => mm / MM_PER_INCH * UNITS_PER_INCH;

// Limits apply before allocating a canvas, including its drawing layers.
const MAX_FIGURE_SIDE = 16000;
const MAX_FIGURE_PIXELS = 48000000;

function validateCanvas(width, height) {
  if (![width, height].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Enter a positive figure width and height.');
  }
  if (Math.max(width, height) > MAX_FIGURE_SIDE || width * height > MAX_FIGURE_PIXELS) {
    throw new RangeError('Figure exceeds 16,000 pixels per side or 48 megapixels. Reduce the size or PNG resolution, or download SVG.');
  }
}

function numericOptions(options, keys, distances = false) {
  if (options === undefined) { return undefined; }
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('Figure settings must be an object.');
  }
  const result = {};
  for (const key of keys) {
    if (!Object.hasOwn(options, key)) { continue; }
    const value = options[key];
    const allowsZero = distances && key !== 'minInlineLabelPt';
    if (!Number.isFinite(value) || !Number.isFinite(value * UNITS_PER_INCH) ||
        (allowsZero ? value < 0 : value <= 0)) {
      throw new RangeError(key + ' must be a finite ' + (allowsZero ? 'nonnegative' : 'positive') + ' number.');
    }
    result[key] = value;
  }
  return Object.freeze(result);
}

function frameSize({widthMm, heightMm}, layout) {
  if (![widthMm, heightMm].every(Number.isFinite)) { throw new TypeError('Figure dimensions must be numbers.'); }
  const width = mmToUnits(widthMm);
  const height = mmToUnits(heightMm);
  validateCanvas(width, height);
  if (layout?.marginMm && Math.min(width, height) - 2 * mmToUnits(layout.marginMm) < 1) {
    throw new RangeError('Reduce the figure margin to leave at least one drawing unit inside each dimension.');
  }
  return {width, height};
}

function readRecord(record) {
  const {name, widthMm, heightMm} = record;
  if (typeof name !== 'string' || !name.trim()) { throw new TypeError('Enter a figure name.'); }
  const layout = numericOptions(record.layout, ['marginMm', 'boxPaddingMm', 'minInlineLabelPt'], true);
  frameSize(record, layout);
  const textSizePt = numericOptions(record.textSizePt, ['featureLabels', 'ruler', 'legend', 'captions']);
  const lineWidthPt = numericOptions(record.lineWidthPt,
    ['backbone', 'labelConnector', 'trackDivider', 'slotDivider', 'featureOutline', 'majorTick']);
  const result = {name: name.trim(), widthMm, heightMm, view: Object.freeze(readView(record.view))};
  if (record.units !== undefined && !['mm', 'in'].includes(record.units)) {
    throw new TypeError('Figure units must be mm or in.');
  }
  if (record.units === 'in') { result.units = 'in'; }
  if (record.aspectRatioLocked !== undefined && typeof record.aspectRatioLocked !== 'boolean') {
    throw new TypeError('aspectRatioLocked must be a boolean.');
  }
  if (record.aspectRatioLocked) { result.aspectRatioLocked = true; }
  if (layout) { result.layout = layout; }
  if (textSizePt && Object.keys(textSizePt).length) { result.textSizePt = textSizePt; }
  if (lineWidthPt && Object.keys(lineWidthPt).length) { result.lineWidthPt = lineWidthPt; }
  return Object.freeze(result);
}

function sameView(a, b) {
  return a.format === b.format && ['zoom', 'bp', 'bbOffset', 'displayPosition'].every(key =>
    a[key] === b[key] || Math.abs(a[key] - b[key]) < 1e-9);
}

/**
 * Set the pHYs chunk of a browser-encoded PNG, preserving its compressed image data.
 * @param {Uint8Array} bytes Encoded PNG from canvas.toBlob().
 * @param {number} dpi Pixels per inch.
 * @returns {Blob} PNG with a physical resolution chunk and its CRC.
 * @private
 */
export function pngWithResolution(bytes, dpi) {
  const chunk = new Uint8Array(21);
  const data = new DataView(chunk.buffer);
  const perMetre = Math.round(dpi / 0.0254);
  data.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // pHYs
  data.setUint32(8, perMetre);
  data.setUint32(12, perMetre);
  chunk[16] = 1;
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) { crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  }
  data.setUint32(17, crc ^ 0xffffffff);

  const source = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [bytes.subarray(0, 8)];
  for (let start = 8; start < bytes.length;) {
    const end = start + 12 + source.getUint32(start);
    if (end > bytes.length) { throw new Error('Incomplete PNG image.'); }
    const type = String.fromCharCode(...bytes.subarray(start + 4, start + 8));
    if (type !== 'pHYs') { parts.push(bytes.subarray(start, end)); }
    if (type === 'IHDR') { parts.push(chunk); }
    start = end;
  }
  return new Blob(parts, {type: 'image/png'});
}

/**
 * Use `cgv.figure` to manage the named figures saved in `cgview.figures`.
 * Each figure stores a name, dimensions in millimetres (`widthMm`, `heightMm`)
 * and a `view`. See the [Publication figures tutorial](../tutorials/details-figures.html)
 * for examples of creating, saving and exporting figures.
 *
 * ### Print settings
 *
 * The frame includes its margins and uses 96 drawing units per inch.
 * Omitted settings inherit the map's appearance. Text sizes and line widths
 * are in points (72 per inch).
 *
 * Optional group | Fields and behavior
 * ---------------|--------------------
 * `textSizePt` | Set sizes for `featureLabels`, `ruler`, `legend` and `captions`. Each retains its font family and style.
 * `lineWidthPt` | Set widths for `backbone`, `labelConnector`, `trackDivider`, `slotDivider`, `featureOutline` and `majorTick`.
 * `layout` | `marginMm` sets the inset on each edge. `boxPaddingMm` sets padding inside legends and captions. `minInlineLabelPt` limits inline label shrinking (default 6 pt or the original size if smaller).
 *
 * Include `layout: {}` to enable the following rules with default spacing.
 * Omit `layout` in JSON to use the map's usual layout. When editing a figure,
 * [apply()](#apply) keeps omitted groups and removes a group set to `null`.
 *
 * - Track names use the feature label size and retain their own font family and style.
 * - Major ticks are half the ruler font size, with a minimum length of 3 pt.
 *   Minor ticks use 60% of the major tick length and 80% of its width.
 * - The full reference length determines the ruler unit (bp, kb, Mb or Gb) at every zoom.
 *   Tick spacing sets decimal precision. Labels skip ticks as needed to fit.
 *   Contig coordinates still restart at each contig origin.
 * - On linear figures, captions at the map edge can move vertically to clear ruler
 *   values without changing the saved anchor or offset.
 */
class Figure {
  constructor(viewer) {
    this.viewer = viewer;
    this._records = [];
    this._index = -1;
    this.switching = false;
    this._fonts = new WeakMap();
    this._magnification = 'fit';
    this.displayScale = 1;
    this.viewport = {width: viewer.width, height: viewer.height};
  }

  /** Read-only saved figures in document order. */
  get records() { return this._records.slice(); }
  get length() { return this._records.length; }
  /** Zero-based index, or -1 for the automatic map. */
  get index() { return this._index; }
  get current() { return this._records[this._index]; }
  get active() { return this._index >= 0; }
  /** Whether an unsaved frame is being previewed on the live drawing surface. */
  get previewing() { return Boolean(this._preview); }
  get _previewingDraft() { return this.previewing && !this._preview.resizing; }
  /** The composition being painted, including a synchronous export of another figure. @private */
  get _drawingRecord() { return this._exportRecord ?? this._preview?.record ?? this.current; }
  /** Working camera, including while a figure is selected. */
  get automaticView() { return {...(this._automaticView ?? this._preview?.sourceView ?? this.view)}; }
  get automaticCenterLine() {
    const line = this.viewer.centerLine.toJSON();
    return {...line, dashes: [...line.dashes]};
  }
  get automaticFormat() { return this._automaticView?.format ?? this._preview?.sourceView.format ?? this.viewer.format; }

  /** Optional, read-only publication layout. An empty object opts in to the derived typography and tick rules. */
  get layout() { return this._drawingRecord?.layout; }

  /** Outer frame size in logical drawing units, including its margins. */
  get frameSize() {
    const record = this._drawingRecord;
    return record ? {width: mmToUnits(record.widthMm), height: mmToUnits(record.heightMm)} :
      {width: this.viewer.width, height: this.viewer.height};
  }

  /** Inset on each side in logical drawing units. The viewer canvas occupies the remaining area. */
  get margin() { return mmToUnits(this.layout?.marginMm ?? 0); }

  /** Shared legend and caption padding in drawing units, or undefined for the text-based default. */
  get boxPadding() {
    if (this.layout?.boxPaddingMm !== undefined) { return mmToUnits(this.layout.boxPaddingMm); }
  }

  /**
   * Fill the live frame as one surface to avoid seams at the scaled canvas edge.
   * @param {HTMLCanvasElement} canvas Background layer being cleared.
   * @param {string} color Viewer background color.
   * @returns {boolean} Whether the preview frame filled the background.
   * @private
   */
  _fillPreviewBackground(canvas, color) {
    if (!this._displayBox?.contains(canvas)) { return false; }
    const hasMargin = this.margin > 0;
    this._displayBox.style.backgroundColor = hasMargin ? color : '';
    return hasMargin;
  }

  /** Applied size, or the current logical canvas converted to millimetres. */
  get dimensions() {
    const record = this._drawingRecord;
    return record ? {widthMm: record.widthMm, heightMm: record.heightMm} : {
      widthMm: this.viewer.width * MM_PER_INCH / UNITS_PER_INCH,
      heightMm: this.viewer.height * MM_PER_INCH / UNITS_PER_INCH,
    };
  }

  /** Current biological view in map coordinates, independent of CSS display size. */
  get view() {
    return captureView(this.viewer);
  }

  /** Whether the live camera is at the selected figure's saved position. */
  get atSavedView() {
    return this.active && !this._previewingDraft && sameView(this.view, this._renderedView ?? this.current.view);
  }

  /** Save the current position, or set and display a manually edited position.
   * @param {Object} [view] Camera in bookmark coordinates. Omit to capture the live view.
   * @returns {void} Updates the selected figure and marks a changed position as a document edit.
   * @example cgv.figure.setSavedView();
   */
  setSavedView(view) {
    if (!this.active) { throw new Error('Select a figure before setting its position.'); }
    if (view === undefined && this.atSavedView) { return; }
    const position = readView(view ?? this.view);
    if (!sameView(position, this.view)) { this.restoreView(position); }
    this._renderedView = this.view;
    position.zoom = this._renderedView.zoom;
    if (!sameView(position, this.current.view)) {
      this._records[this.index] = Object.freeze({...this.current, view: Object.freeze(position)});
      this.viewer.trigger('figures-update', {index: this.index});
    }
  }

  /** Return the live camera to the selected figure without editing it.
   * @param {number} [duration=0] Animation duration in milliseconds. Zero restores synchronously.
   * @returns {void} Moves the live camera to the saved position.
   */
  goToSavedView(duration = 0) {
    if (!this.active) { return; }
    const view = this.current.view;
    if (duration > 0) {
      const index = this.index;
      restoreView(this.viewer, view, duration, () => {
        if (this.index === index && sameView(this.current.view, view)) { this.goToSavedView(); }
        else { this.viewer.drawFull(); }
      });
    } else {
      this.restoreView(view);
      this._renderedView = this.view;
    }
  }

  /** Resolve a figure text size against a map font without editing its family, style or size.
   * @param {string} key Group in textSizePt.
   * @param {Font} font Underlying map font.
   * @returns {Font} Font to use for measurement and painting.
   */
  fontFor(key, font) {
    const points = this._drawingRecord?.textSizePt?.[key];
    if (points === undefined) { return font; }
    const size = points * UNITS_PER_POINT;
    let cached = this._fonts.get(font);
    if (cached?.size !== size || cached.family !== font.family || cached.style !== font.style) {
      cached = new Font({family: font.family, style: font.style, size});
      this._fonts.set(font, cached);
    }
    return cached;
  }

  /** Resolve a stroke in logical drawing units without modifying the map.
   * @param {string} key Group in lineWidthPt.
   * @param {number} [inherited] Working map's effective stroke.
   * @returns {number|undefined} Selected print weight converted to drawing units, or inherited.
   */
  lineWidth(key, inherited) {
    const points = this._drawingRecord?.lineWidthPt?.[key];
    return points === undefined ? inherited : points * UNITS_PER_POINT;
  }

  /**
   * Screen scale for figures in the current document. Use 'fit' to follow the viewport,
   * or a positive number of CSS pixels per logical drawing unit. Sets displayScale
   * immediately for the selected figure and emits figure-update. Map zoom and exports
   * use the logical drawing dimensions at every magnification.
   * @type {number|string}
   * @example cgv.figure.magnification = 2;
   */
  get magnification() { return this._previewingDraft ? 'fit' : this._magnification; }
  set magnification(value) {
    if (value !== 'fit' && !(Number.isFinite(value) && value > 0)) {
      throw new RangeError('Figure magnification must be fit or a positive number.');
    }
    if (value === this._magnification) { return; }
    const previousRatio = this.active && this._screenPixelRatio;
    this._magnification = value;
    if (this.active) {
      this.fit();
      if (this._screenPixelRatio !== previousRatio) {
        this.viewer.canvas.resizeLayers();
        this.viewer.fillBackground();
        this.viewer.refreshCanvasLayer();
        this.viewer.drawFull();
      }
      this.viewer.trigger('figure-update', {index: this.index, dimensions: this.dimensions, magnification: value});
    }
  }

  /** Backing pixels per drawing unit for the live canvases, within the figure raster limits. @private */
  get _screenPixelRatio() {
    const {width, height, pixelRatio} = this.viewer.canvas;
    const scale = this.magnification === 'fit' ? 1 : this.magnification;
    return Math.min(pixelRatio * scale, MAX_FIGURE_SIDE / Math.max(width, height),
      Math.sqrt(MAX_FIGURE_PIXELS / (width * height)));
  }

  /**
   * Apply the current figure magnification within a browser viewport.
   * @param {number} [width] Available CSS width.
   * @param {number} [height] Available CSS height.
   * @param {number} [maxScale] Upper limit for fit magnification during a frame resize gesture.
   * @returns {void} Updates display magnification.
   */
  fit(width = this.viewport.width, height = this.viewport.height, maxScale = Infinity) {
    this.viewport = {width, height};
    if (!this._displayBox) { return; }
    const v = this.viewer;
    const frame = this.frameSize;
    this.displayScale = this.magnification === 'fit' ? Math.min(width / frame.width, height / frame.height, maxScale) : this.magnification;
    const inset = this.margin * this.displayScale;
    const box = this._displayBox;
    box.style.width = (frame.width * this.displayScale) + 'px';
    box.style.height = (frame.height * this.displayScale) + 'px';
    box.classList.toggle('cgv-figure-inset', Boolean(inset));
    v._wrapper.style('transform', `translate(${inset}px, ${inset}px) scale(${this.displayScale})`);
  }

  get _previewSource() {
    return this._preview ?? {sourceView: this.view, sourceRadius: this._relativeRadius(), exploring: this.active && !this.atSavedView};
  }

  /**
   * Draw a draft at its physical size without adding or changing a saved figure.
   * @param {Object} options Figure dimensions and optional appearance and camera settings.
   * @returns {void} Resizes the live drawing surface and preserves the source view for cancellation.
   * @example cgv.figure.previewFrame({widthMm: 100, heightMm: 100});
   */
  previewFrame(options) {
    const source = this._previewSource;
    const returning = !options.view && source.explicitView;
    const view = options.view ?? (returning ? source.sourceView : this.view);
    const record = readRecord({...options, name: 'Preview', view});
    const radius = options.view ? undefined : returning ? source.sourceRadius : this._relativeRadius();
    this._preview = {...source, record, resizing: false, explicitView: Boolean(options.view)};
    this._show(record, {radius});
  }

  /** Preview new dimensions of the selected figure at the current camera and magnification.
   * @param {Object} size Frame dimensions in millimetres.
   * @returns {void} Redraws without editing the record. Use apply(size) to commit or cancelPreview() to restore it.
   */
  previewResize({widthMm, heightMm}) {
    if (!this.active) { throw new Error('Select a figure before resizing it.'); }
    if (this._preview?.resizing && this.dimensions.widthMm === widthMm && this.dimensions.heightMm === heightMm) { return; }
    const record = Object.freeze({...this.current, widthMm, heightMm});
    frameSize(record, record.layout);
    const source = this._previewSource;
    this._preview = {...source, record, resizing: true};
    this._show(record, {exploring: source.exploring && source.sourceView});
  }

  /** End the preview and restore the working map or selected figure and its original camera. */
  cancelPreview() {
    if (!this.previewing) { return; }
    const {sourceView, exploring} = this._preview;
    this._preview = undefined;
    this._show(this.current, {view: this.current?.view ?? sourceView, exploring: exploring ? sourceView : undefined});
  }

  /** Add and select a figure. Unspecified dimensions and camera come from the current frame.
   * @param {Object} [options] Figure details, optionally including a view copied from a bookmark.
   * @returns {number} Zero-based position in the collection. Marks the document changed.
   */
  add(options = {}) {
    let number = this._records.length + 1;
    while (this._records.some(record => record.name === 'Figure ' + number)) { number++; }
    const record = readRecord({name: 'Figure ' + number, ...this.dimensions, view: this.view, ...options});
    const index = this._records.push(record) - 1;
    this._select(index, options.view === undefined ? this._relativeRadius() : undefined);
    this.viewer.trigger('figures-update', {index});
    return index;
  }

  /** Apply a draft to the selected figure, creating one in automatic mode.
   * @param {Object} options Fields to replace. Pass null to clear an optional appearance group.
   * @returns {void} Reframes the drawing and marks the figure changed.
   */
  apply(options) {
    if (!this.active) {
      const fields = Object.fromEntries(Object.entries(options).filter(([, value]) => value !== null));
      this.add(fields);
      return;
    }
    const fields = {...this.current, ...options};
    for (const key of ['layout', 'textSizePt', 'lineWidthPt']) {
      if (fields[key] === null) { delete fields[key]; }
    }
    const record = readRecord(fields);
    // Changing the display unit or name leaves the live drawing and camera in place.
    const drawing = ({name, units, ...settings}) => JSON.stringify(settings);
    const sameDrawing = drawing(record) === drawing(this.current);
    const changed = !sameDrawing || record.name !== this.current.name || record.units !== this.current.units;
    const preview = this._preview;
    if (!changed && !preview) {
      if (options.view && !this.atSavedView) { this.goToSavedView(); }
      return;
    }
    const exploring = preview ? preview.exploring && preview.sourceView : !this.atSavedView && this.view;
    const redraw = preview ? !preview.resizing || drawing(record) !== drawing(preview.record) : !sameDrawing;
    this._preview = undefined;
    if (changed) { this._records[this.index] = record; }
    if (redraw || options.view) { this._show(record, {exploring: !options.view && exploring}); }
    else if (preview) { this.viewer.trigger('figure-update', {index: this.index, dimensions: this.dimensions}); }
    if (changed) { this.viewer.trigger('figures-update', {index: this.index}); }
  }

  /** Select an existing figure by its zero-based position. Selection is session state.
   * @param {number} index Figure position, or -1 to return to automatic.
   * @returns {void} Restores the chosen frame, appearance and camera immediately.
   */
  select(index) { this._select(index); }

  _select(index, radius) {
    if (!Number.isInteger(index) || index < -1 || index >= this._records.length) {
      throw new RangeError('Unknown figure position.');
    }
    if (index === this.index) { this.cancelPreview(); return; }
    if (!this.active) { this._automaticView = this._preview?.sourceView ?? this.view; }
    this._preview = undefined;
    this._index = index;
    this._show(this.current, {radius});
    if (!this.active) { this._automaticView = undefined; }
  }

  /** Return to the working map, retaining every saved figure. */
  release() { this.select(-1); }

  /** Remove a figure, returning to automatic if it was selected.
   * @param {number} [index] Zero-based position, defaulting to the active figure.
   * @returns {void} Removes the record and marks the document changed.
   */
  remove(index = this.index) {
    if (!Number.isInteger(index) || !this._records[index]) { throw new RangeError('Unknown figure position.'); }
    if (index === this.index) { this.release(); }
    this._records.splice(index, 1);
    if (index < this.index) { this._index--; }
    this.viewer.trigger('figures-update', {index});
  }

  /** Load a collection, opening the automatic working map.
   * @param {Object[]} [records] Portable figure records in document order.
   * @returns {void} Replaces the collection only after validating every record.
   * @private
   */
  load(records = []) {
    if (!Array.isArray(records)) { throw new TypeError('figures must be an array.'); }
    const next = records.map(readRecord);
    this._magnification = 'fit';
    this.release();
    this._records = next;
  }

  /** Relative radial displacement preserves an off-center circle when authoring a new frame size. */
  _relativeRadius() {
    const v = this.viewer;
    if (v.format === 'circular') {
      return Math.hypot(v.scale.x.invert(v.width / 2), v.scale.y.invert(v.height / 2)) / v.minDimension;
    }
  }

  /** Apply the current record to the physical surface without modifying document data. @private */
  _show(record, {radius, exploring, view = record?.view ?? this._automaticView}) {
    const v = this.viewer;
    this.switching = true;
    try {
      const wrapper = v._wrapper.node();
      if (record && !this._displayBox) {
        const box = document.createElement('div');
        box.className = 'cgv-figure-display';
        box.style.cssText = 'position:relative;overflow:clip';
        wrapper.before(box);
        box.appendChild(wrapper);
        v._wrapper.style('transform-origin', 'top left');
        this._displayBox = box;
      } else if (!record && this._displayBox) {
        this._displayBox.before(wrapper);
        this._displayBox.remove();
        this._displayBox = undefined;
        this.displayScale = 1;
        v._wrapper.style('transform', null).style('transform-origin', null);
      }
      const size = record ? this.frameSize : this.viewport;
      if (v.format !== view.format) { v.settings.update({format: view.format}); }
      v._resizeCanvas(size.width - 2 * this.margin, size.height - 2 * this.margin, false, false);
      this.fit();
      v.annotation.refreshLabelWidths();
      if (radius !== undefined && view.bp !== 0) {
        const zoom = Math.max(v.minZoomFactor, Math.min(view.zoom, v.maxZoomFactor));
        view = Object.freeze({...view, bbOffset: v.layout.circularBackboneRadius(zoom) * zoom - radius * v.minDimension});
        if (this.previewing) { this._preview.record = Object.freeze({...record, view}); }
        else { this._records[this.index] = Object.freeze({...record, view}); }
      }
      this.restoreView(view);
      if (!this._previewingDraft) { this._renderedView = record && this.view; }
      if (exploring) { this.restoreView(exploring); }
      if (!this.previewing) { v.trigger('figure-update', {index: this.index, dimensions: this.active ? this.dimensions : null}); }
    } finally {
      this.switching = false;
    }
  }

  /** Restore a bookmark-style view to the current frame without animating.
   * @param {Object} view Saved camera or a bookmark.
   * @returns {void} Applies the map format and redraws at the saved position.
   */
  restoreView(view) { restoreView(this.viewer, readView(view)); }

  /** Resolve an export before allocating a surface. A current-view export uses the live camera. @private */
  _exportFrame(target) {
    let record = target === 'current' ? this._drawingRecord : this.current ?? this._preview?.record;
    if (target !== undefined && target !== 'current') {
      if (!Number.isInteger(target) || !this._records[target]) { throw new RangeError('Unknown figure position.'); }
      record = this._records[target];
    }
    const size = record ? frameSize(record, record.layout) : this.frameSize;
    return {...size, record, view: target === 'current' ? undefined : record?.view};
  }

  /**
   * Compute the PNG dimensions, rounded independently on each axis.
   * @param {number} dpi Pixels per inch.
   * @param {Object} [options] Export options.
   * @param {number|string} [options.target] Saved figure index or 'current'. Defaults to the selected frame.
   * @param {boolean} [options.checkLimits=true] Set to false to display the requested dimensions even if they exceed raster limits.
   * @returns {{width: number, height: number}} Output dimensions in pixels.
   * @example cgv.figure.pixelsAt(300, {target: 0});
   */
  pixelsAt(dpi, {target, checkLimits = true} = {}) {
    if (!Number.isFinite(dpi) || dpi <= 0) { throw new RangeError('Enter a positive PNG resolution.'); }
    const {widthMm, heightMm} = this._exportFrame(target).record ?? this.dimensions;
    const width = Math.round(widthMm / MM_PER_INCH * dpi);
    const height = Math.round(heightMm / MM_PER_INCH * dpi);
    if (checkLimits) { validateCanvas(width, height); }
    return {width, height};
  }

  /** Return detached records suitable for a portable CGView document. */
  toJSON() {
    return JSON.parse(JSON.stringify(this._records));
  }
}

export default Figure;
