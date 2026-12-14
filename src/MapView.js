//////////////////////////////////////////////////////////////////////////////
// MapView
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

// Bookmarks and figures use these helpers to capture, validate and restore
// map views. Figures can also store a display position when the center of
// the view falls in a gap between contigs.

import * as d3 from 'd3';

const TAU = 2 * Math.PI;

/** Capture the current camera in bookmark coordinates. A figure can retain the exact
 * position in a drawn contig gap, where there is no corresponding base.
 * @param {Viewer} viewer Viewer with an initialized map.
 * @param {boolean} [allowDisplayPosition=true] Allow a display fraction in place of bp.
 * @returns {Object} A detached view. Does not move the camera.
 */
export function captureView(viewer, allowDisplayPosition = true) {
  const format = viewer.format;
  const zoom = viewer.zoomFactor;
  const center = {x: viewer.width / 2, y: viewer.height / 2};
  const x = viewer.scale.x.invert(center.x), y = viewer.scale.y.invert(center.y);
  if (allowDisplayPosition && Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9) {
    return {format, bp: 0, zoom, bbOffset: 0};
  }
  const bbOffset = viewer.bbOffset;
  const bp = viewer.canvas.bpForCanvasCenter({float: true, gap: allowDisplayPosition ? 'none' : 'nearest'});
  const mapping = viewer.layout.segmentedMap;
  if (allowDisplayPosition && (mapping || bp === 0)) {
    const position = viewer.layout.delegate.displayPositionForPoint(center);
    const origin = mapping?.origin ?? (-Math.PI / 2 - Math.PI / viewer.sequence.length);
    const fraction = format === 'circular' ? ((position - origin) / TAU % 1 + 1) % 1 : position;
    // At a boundary the inverse can clamp to the nearest base as well.
    const geometry = mapping?.geometry ?? mapping;
    if (bp === 0 || bp === undefined || Math.abs(geometry.positionForBp(bp) - fraction) > 1e-12) {
      return {format, displayPosition: fraction, zoom, bbOffset};
    }
  }
  return {format, bp, zoom, bbOffset};
}

/** Validate and copy just the camera fields, including when copying a named bookmark.
 * @param {Object} view Bookmark-style camera.
 * @returns {Object} Detached normalized camera. Throws before modifying the viewer.
 */
export function readView(view) {
  const {format, bp, displayPosition, zoom, bbOffset} = view ?? {};
  if (!['circular', 'linear'].includes(format) || !Number.isFinite(zoom) || zoom <= 0 || !Number.isFinite(bbOffset)) {
    throw new TypeError('A figure view requires a map format, positive zoom and finite bbOffset.');
  }
  if ((bp === undefined) === (displayPosition === undefined) || !Number.isFinite(bp ?? displayPosition)) {
    throw new TypeError('A figure view requires either a finite bp or a finite displayPosition.');
  }
  return {format, ...(bp === undefined ? {displayPosition} : {bp}), zoom, bbOffset};
}

/** Resolve a saved position for both animated bookmark navigation and immediate figure restoration. */
function target(viewer, view) {
  if (view.displayPosition === undefined) { return {bp: view.bp}; }
  const fraction = view.displayPosition;
  const mapping = viewer.layout.segmentedMap;
  const geometry = mapping?.geometry ?? mapping;
  const bp = geometry?.bpForPosition(fraction) ?? 1;
  if (view.format === 'linear') { return {bp, position: fraction}; }
  const origin = mapping?.origin ?? (-Math.PI / 2 - Math.PI / viewer.sequence.length);
  return {bp, position: origin + TAU * fraction};
}

/** Project a camera for drawing without moving the interactive zoom transform or emitting events.
 * @param {Viewer} viewer Destination viewer with a sized drawing surface.
 * @param {Object} view Validated bookmark-style camera.
 * @returns {void} Updates layout geometry and scale domains synchronously.
 */
export function projectView(viewer, view) {
  const layout = viewer.layout;
  if (viewer.format !== view.format) { layout._setType(view.format, false); }
  viewer._zoomFactor = Math.max(viewer.minZoomFactor, Math.min(view.zoom, viewer.maxZoomFactor));
  layout.adjustBpScaleRange();
  layout._adjustProportions({preserveFocus: false});
  const {bp, position} = target(viewer, view);
  const [x0, x1, y0, y1] = layout.domainsFor(bp, viewer.zoomFactor, view.bbOffset, position);
  viewer.scale.x.domain([x0, x1]);
  viewer.scale.y.domain([y0, y1]);
  layout.updateLayout(true);
}

/** Restore a captured camera after the frame and format have been established.
 * @param {Viewer} viewer The destination viewer.
 * @param {Object} view A validated bookmark-style camera.
 * @param {number} [duration] Animate a bookmark for this many ms, or restore a figure synchronously.
 * @param {Function} [callback] Optional completion callback for an animated move.
 * @returns {void} Updates the zoom transform and redraws the viewer.
 */
export function restoreView(viewer, view, duration, callback) {
  if (viewer.format !== view.format) { viewer.settings.update({format: view.format}); }
  if (duration !== undefined) {
    const {bp, position} = target(viewer, view);
    const options = {duration, bbOffset: view.bbOffset, callback};
    if (position !== undefined) { options[view.format === 'linear' ? '_centerPosition' : '_centerAngle'] = position; }
    viewer.zoomTo(bp, view.zoom, options);
    return;
  }
  const node = viewer.canvas.node('ui');
  d3.select(node).interrupt();
  projectView(viewer, view);
  d3.zoomTransform(node).k = viewer.zoomFactor;
  viewer.refreshCanvasLayer();
  viewer.drawFull();
  viewer.trigger('zoom');
}
