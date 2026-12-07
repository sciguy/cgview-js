import Font from './Font';
import {captureView, readView, restoreView} from './MapView';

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

function copyCenterLine(line) { return {...line, dashes: [...line.dashes]}; }

function readRecord(record) {
  const {name, widthMm, heightMm, centerLine} = record;
  if (typeof name !== 'string' || !name.trim()) { throw new TypeError('Enter a figure name.'); }
  const layout = numericOptions(record.layout, ['marginMm', 'boxPaddingMm', 'minInlineLabelPt'], true);
  frameSize(record, layout);
  const textSizePt = numericOptions(record.textSizePt, ['featureLabels', 'ruler', 'legend', 'captions']);
  const lineWidthPt = numericOptions(record.lineWidthPt,
    ['backbone', 'labelConnector', 'trackDivider', 'slotDivider', 'featureOutline', 'majorTick']);
  const result = {name: name.trim(), widthMm, heightMm, view: Object.freeze(readView(record.view))};
  if (layout) { result.layout = layout; }
  if (textSizePt && Object.keys(textSizePt).length) { result.textSizePt = textSizePt; }
  if (lineWidthPt && Object.keys(lineWidthPt).length) { result.lineWidthPt = lineWidthPt; }
  if (centerLine !== undefined) {
    if (!centerLine || typeof centerLine !== 'object' || Array.isArray(centerLine) ||
        (centerLine.visible !== undefined && typeof centerLine.visible !== 'boolean') ||
        (centerLine.color !== undefined && typeof centerLine.color !== 'string') ||
        (centerLine.thickness !== undefined && !(Number.isFinite(centerLine.thickness) && centerLine.thickness >= 0)) ||
        (centerLine.dashes !== undefined && !(Array.isArray(centerLine.dashes) && centerLine.dashes.every(n => Number.isFinite(n) && n >= 0)))) {
      throw new TypeError('Invalid figure center line.');
    }
    const {visible, color, thickness, dashes} = centerLine;
    const line = {};
    if (visible !== undefined) { line.visible = visible; }
    if (color !== undefined) { line.color = color; }
    if (thickness !== undefined) { line.thickness = thickness; }
    if (dashes !== undefined) { line.dashes = Object.freeze([...dashes]); }
    result.centerLine = Object.freeze(line);
  }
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

/** Named publication figures and their shared drawing surface. A selection lasts for the current session. */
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
  /** The composition being painted, including a synchronous export of another figure. @private */
  get _drawingRecord() { return this._exportRecord ?? this.current; }
  /** Working camera and center line, including while a figure is selected. */
  get automaticView() { return {...(this._automatic?.view ?? this.view)}; }
  get automaticCenterLine() {
    const line = this._automatic?.centerLine ?? this.viewer.centerLine.toJSON();
    return copyCenterLine(line);
  }
  get automaticFormat() { return this._automatic?.view.format ?? this.viewer.format; }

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
    return this.active ? {widthMm: this.current.widthMm, heightMm: this.current.heightMm} : {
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
    return this.active && sameView(this.view, this._renderedView ?? this.current.view);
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
  get magnification() { return this._magnification; }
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
   * @returns {void} Updates display magnification.
   */
  fit(width = this.viewport.width, height = this.viewport.height) {
    this.viewport = {width, height};
    if (!this.active) { return; }
    const v = this.viewer;
    const frame = this.frameSize;
    this.displayScale = this.magnification === 'fit' ? Math.min(width / frame.width, height / frame.height) : this.magnification;
    const inset = this.margin * this.displayScale;
    const box = this._displayBox;
    box.style.width = (frame.width * this.displayScale) + 'px';
    box.style.height = (frame.height * this.displayScale) + 'px';
    box.classList.toggle('cgv-figure-inset', Boolean(inset));
    v._wrapper.style('transform', `translate(${inset}px, ${inset}px) scale(${this.displayScale})`);
  }

  /** Add and select a figure. Unspecified dimensions and camera come from the current frame.
   * @param {Object} [options] Figure details, optionally including a view copied from a bookmark.
   * @returns {number} Zero-based position in the collection. Marks the document changed.
   */
  add(options = {}) {
    let number = this._records.length + 1;
    while (this._records.some(record => record.name === 'Figure ' + number)) { number++; }
    const record = readRecord({name: 'Figure ' + number, ...this.dimensions, view: this.view,
      centerLine: this.viewer.centerLine.toJSON(), ...options});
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
    this.observeCenterLine();
    const fields = {...this.current, ...options};
    for (const key of ['layout', 'textSizePt', 'lineWidthPt', 'centerLine']) {
      if (fields[key] === null) { delete fields[key]; }
    }
    const record = readRecord(fields);
    if (JSON.stringify(record) === JSON.stringify(this.current)) {
      if (options.view && !this.atSavedView) { this.goToSavedView(); }
      return;
    }
    const exploring = !options.view && !this.atSavedView ? this.view : undefined;
    const nameOnly = Object.keys(options).every(key => key === 'name');
    this._records[this.index] = record;
    if (!nameOnly) { this._show(record, {exploring}); }
    this.viewer.trigger('figures-update', {index: this.index});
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
    if (index === this.index) { return; }
    if (!this.active) {
      this._automatic = {view: this.view, centerLine: this.automaticCenterLine};
    }
    this.observeCenterLine();
    this._index = index;
    this._show(this.current, {radius});
    if (!this.active) { this._automatic = undefined; }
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
  _show(record, {radius, exploring}) {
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
      let view = record?.view ?? this._automatic.view;
      const size = record ? this.frameSize : this.viewport;
      if (v.format !== view.format) { v.settings.update({format: view.format}); }
      v.centerLine.update(copyCenterLine({...this._automatic.centerLine, ...record?.centerLine}));
      v._resizeCanvas(size.width - 2 * this.margin, size.height - 2 * this.margin, false, false);
      this.fit();
      v.annotation.refreshLabelWidths();
      if (radius !== undefined && view.bp !== 0) {
        view = Object.freeze({...view, bbOffset: v.backbone.adjustedCenterOffset - radius * v.minDimension});
        this._records[this.index] = Object.freeze({...record, view});
      }
      this.restoreView(view);
      this._renderedView = record && this.view;
      if (exploring) { this.restoreView(exploring); }
      this._renderedCenterLine = record && copyCenterLine(v.centerLine.toJSON());
      v.trigger('figure-update', {index: this.index, dimensions: this.active ? this.dimensions : null});
    } finally {
      this.switching = false;
    }
  }

  /** Restore a bookmark-style view to the current frame without animating.
   * @param {Object} view Saved camera or a bookmark.
   * @returns {void} Applies the map format and redraws at the saved position.
   */
  restoreView(view) { restoreView(this.viewer, readView(view)); }

  /** Collect center line edits, including edits through setters that do not emit an event. @private */
  observeCenterLine() {
    if (!this.active || this.switching || this.viewer.loading) { return false; }
    const record = this.current;
    const actual = this.viewer.centerLine.toJSON();
    const changes = Object.fromEntries(Object.keys(actual).filter(key =>
      JSON.stringify(actual[key]) !== JSON.stringify(this._renderedCenterLine[key])).map(key => [key, actual[key]]));
    if (!Object.keys(changes).length) { return false; }
    this._renderedCenterLine = copyCenterLine(actual);
    this._records[this.index] = readRecord({...record, centerLine: {...record.centerLine, ...changes}});
    return true;
  }

  /** Resolve an export before allocating a surface. A current-view export uses the live camera. @private */
  _exportFrame(target) {
    let record = this.current;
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
    this.observeCenterLine();
    return JSON.parse(JSON.stringify(this._records));
  }
}

export default Figure;
