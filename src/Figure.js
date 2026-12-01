import * as d3 from 'd3';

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

function publicationLayout(layout) {
  if (layout === undefined || layout === null) { return undefined; }
  if (typeof layout !== 'object' || Array.isArray(layout)) { throw new TypeError('Figure layout must be an object.'); }
  const result = {};
  for (const key of ['marginMm', 'boxPaddingMm', 'majorTickWidthPt', 'minInlineLabelPt']) {
    if (!Object.hasOwn(layout, key)) { continue; }
    const value = layout[key];
    const allowsZero = key === 'marginMm' || key === 'boxPaddingMm';
    if (!Number.isFinite(value) || !Number.isFinite(allowsZero ? mmToUnits(value) : value * UNITS_PER_POINT) ||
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

function validateView({zoom, centerX, centerY} = {}) {
  if (![zoom, centerX, centerY].every(Number.isFinite) || zoom <= 0) {
    throw new TypeError('A figure view requires positive zoom and finite centerX and centerY.');
  }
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

/** Physical dimensions, display fit, and saved framing for one CGView viewer. */
class Figure {
  constructor(viewer) {
    this.viewer = viewer;
    this.displayScale = 1;
    this.viewport = {width: viewer.width, height: viewer.height};
  }

  get active() { return Boolean(this._dimensions); }

  /** Optional, read-only publication layout. An empty object opts in to the derived typography and tick rules. */
  get layout() { return this._layout; }

  /** Outer frame size in logical drawing units, including its margins. */
  get frameSize() {
    return this.active ? {width: mmToUnits(this._dimensions.widthMm), height: mmToUnits(this._dimensions.heightMm)} :
      {width: this.viewer.width, height: this.viewer.height};
  }

  /** Inset on each side in logical drawing units. The viewer canvas occupies the remaining area. */
  get margin() { return mmToUnits(this.layout?.marginMm ?? 0); }

  /** Shared legend and caption padding in drawing units, or undefined for the text-based default. */
  get boxPadding() {
    if (this.layout?.boxPaddingMm !== undefined) { return mmToUnits(this.layout.boxPaddingMm); }
  }

  /** Match the frame edges to the live background, including translucent colors. @private */
  _setMarginColor(color) {
    this._displayBox?.style.setProperty('--cgv-frame-background', color);
  }

  /** Applied size, or the current logical canvas converted to millimetres. */
  get dimensions() {
    return this.active ? {...this._dimensions} : {
      widthMm: this.viewer.width * MM_PER_INCH / UNITS_PER_INCH,
      heightMm: this.viewer.height * MM_PER_INCH / UNITS_PER_INCH,
    };
  }

  /** Current biological view in map coordinates, independent of CSS display size. */
  get view() {
    const {width, height, scale, zoomFactor} = this.viewer;
    return {zoom: zoomFactor, centerX: scale.x.invert(width / 2), centerY: scale.y.invert(height / 2)};
  }

  /**
   * Fit the frame uniformly to a browser viewport without changing map geometry.
   * @param {number} [width] Available CSS width.
   * @param {number} [height] Available CSS height.
   * @returns {void} Updates display magnification.
   */
  fit(width = this.viewport.width, height = this.viewport.height) {
    this.viewport = {width, height};
    if (!this.active) { return; }
    const v = this.viewer;
    const frame = this.frameSize;
    this.displayScale = Math.min(width / frame.width, height / frame.height);
    const inset = this.margin * this.displayScale;
    const box = this._displayBox;
    box.style.width = (frame.width * this.displayScale) + 'px';
    box.style.height = (frame.height * this.displayScale) + 'px';
    box.classList.toggle('cgv-figure-inset', Boolean(inset));
    box.style.boxShadow = inset ? `inset 0 0 0 ${inset}px var(--cgv-frame-background)` : '';
    v._wrapper.style('transform', `translate(${inset}px, ${inset}px) scale(${this.displayScale})`);
  }

  /**
   * Apply physical dimensions to the existing map and retain its biological focus.
   * @param {Object} dimensions Positive widthMm and heightMm, with an optional layout.
   * Omit layout to keep existing rules, pass an object to replace them, or null to clear them.
   * @returns {void} Resizes the logical drawing surface and emits figure-update.
   * @example cgv.figure.apply({widthMm: 89, heightMm: 89});
   */
  apply({widthMm, heightMm, layout = this.layout}) {
    const v = this.viewer;
    const nextLayout = publicationLayout(layout);
    const frame = frameSize({widthMm, heightMm}, nextLayout);
    const inset = mmToUnits(nextLayout?.marginMm ?? 0);
    const width = frame.width - 2 * inset, height = frame.height - 2 * inset;
    const oldView = !v.loading && this.view;
    const oldWidth = v.width;
    const oldMin = v.minDimension;
    const entering = !this.active;
    const layoutChanged = layout !== this.layout;
    if (entering) {
      this.automaticCenterLine = v.centerLine.toJSON();
      const wrapper = v._wrapper.node();
      const box = document.createElement('div');
      box.className = 'cgv-figure-display';
      box.style.cssText = 'position:relative;overflow:clip';
      wrapper.before(box);
      box.appendChild(wrapper);
      v._wrapper.style('transform-origin', 'top left');
      this._displayBox = box;
    }
    this._dimensions = {widthMm, heightMm};
    this._layout = nextLayout;
    if (Math.abs(width - oldWidth) > 1e-9 || Math.abs(height - v.height) > 1e-9) {
      v._resizeCanvas(width, height, false, false);
      const scale = v.format === 'linear' ? width / oldWidth : v.minDimension / oldMin;
      if (oldView) {
        this.restoreView({...oldView, centerX: oldView.centerX * scale,
          centerY: oldView.centerY * (v.format === 'linear' ? 1 : scale)});
      }
    } else if ((entering || layoutChanged) && !v.loading) {
      v.refreshCanvasLayer();
      v.drawFull();
    }
    this.fit();
    v.trigger('figure-update', {dimensions: this.dimensions});
  }

  /** Validate the saved frame before IO replaces any part of the current map. @private */
  _validateRecord(record) {
    if (record.layout === null) { throw new TypeError('Figure layout must be an object.'); }
    frameSize(record, publicationLayout(record.layout));
    validateView(record.view);
  }

  /**
   * Restore the biological view after sizing the frame and tracks.
   * @param {Object} view Saved zoom, centerX and centerY in logical map coordinates.
   * @returns {void} Redraws the map and signals the camera change.
   */
  restoreView(view) {
    validateView(view);
    const {zoom, centerX, centerY} = view;
    const v = this.viewer;
    const node = v.canvas.node('ui');
    d3.select(node).interrupt();
    v._zoomFactor = Math.max(v.minZoomFactor, Math.min(zoom, v.maxZoomFactor));
    d3.zoomTransform(node).k = v.zoomFactor;
    v.layout.adjustBpScaleRange();
    v.scale.x.domain([centerX - v.width / 2, centerX + v.width / 2]);
    v.scale.y.domain([centerY + v.height / 2, centerY - v.height / 2]);
    v.layout.updateLayout(true);
    v.refreshCanvasLayer();
    v.drawFull();
    v.trigger('zoom');
  }

  /** Release the frame and resume host sizing with the current map appearance. */
  release() {
    if (!this.active) { return; }
    const v = this.viewer;
    const wrapper = v._wrapper.node();
    this._displayBox.before(wrapper);
    this._displayBox.remove();
    this._displayBox = undefined;
    this._dimensions = undefined;
    this._layout = undefined;
    this.displayScale = 1;
    v._wrapper.style('transform', null).style('transform-origin', null);
    v._resizeCanvas(this.viewport.width, this.viewport.height);
    v.trigger('figure-update', {dimensions: null});
  }

  /**
   * Compute the prepared raster size, rounded independently on each axis.
   * @param {number} dpi Pixels per inch.
   * @returns {{width: number, height: number}} Output dimensions, checked before allocation.
   */
  pixelsAt(dpi) {
    if (!Number.isFinite(dpi) || dpi <= 0) { throw new RangeError('Enter a positive PNG resolution.'); }
    const {widthMm, heightMm} = this.dimensions;
    const width = Math.round(widthMm / MM_PER_INCH * dpi);
    const height = Math.round(heightMm / MM_PER_INCH * dpi);
    validateCanvas(width, height);
    return {width, height};
  }

  /** Remember the view and center line that were last marked saved. @private */
  markClean() {
    this._cleanView = this.view;
    this._cleanCenterLine = JSON.stringify(this.viewer.centerLine.toJSON());
  }

  /** Check only figure fields affected by otherwise transient viewer events. @private */
  hasChanged(event) {
    if (event === 'centerLine-update') {
      return JSON.stringify(this.viewer.centerLine.toJSON()) !== this._cleanCenterLine;
    }
    if (event === 'zoom' && this._cleanView) {
      const view = this.view;
      return Object.keys(view).some(key => Math.abs(view[key] - this._cleanView[key]) > 1e-9);
    }
    return false;
  }

  /** Return the optional portable figure record for CGView JSON. */
  toJSON() {
    if (this.active) {
      return {...this.dimensions, ...(this.layout && {layout: {...this.layout}}),
        view: this.view, centerLine: this.viewer.centerLine.toJSON()};
    }
  }
}

export default Figure;
