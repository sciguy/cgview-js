//////////////////////////////////////////////////////////////////////////////
// IO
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

// FIXME: Check at the end: A low performance polyfill based on toDataURL.

import { version as currentVersion } from '../package.json';
import CGArray from './CGArray';
import Sequence from './Sequence';
import Settings from './Settings';
import Ruler from './Ruler';
import Backbone from './Backbone';
import Annotation from './Annotation';
import Dividers from './Dividers';
import { Highlighter } from './Highlighter';
import Legend, {resolveLegendNames} from './Legend';
import utils from './Utils';
import { pngWithResolution } from './Figure';
import { projectView } from './MapView';
import * as d3 from 'd3';

class IO {

  /**
   * Interface for reading and writing data to and from CGView
   * @param {Viewer} viewer - Viewer
   */
  constructor(viewer) {
    this._viewer = viewer;
  }

  /**
   * @member {Viewer} - Get the viewer.
   */
  get viewer() {
    return this._viewer;
  }

  /**
   * @member {Number} - Get or set the ability to drag-n-drop JSON files on to viewer
   * @private
   */
  get allowDragAndDrop() {
    return this._allowDragAndDrop;
  }

  set allowDragAndDrop(value) {
    this._allowDragAndDrop = value;
    if (value) {
      this.io.initializeDragAndDrop();
    } else {
      // console.log('COMONE')
      // d3.select(this.canvas.node('ui')).on('.dragndrop', null);
    }
  }

  /**
   * Format created and updated JSON timestamps in local time.
   * @param {Date} d - Date to format
   * @returns {String} Timestamp in YYYY-MM-DD HH:mm:ss format.
   * @private
   */
  formatDate(d) {
    const pad = (value, width = 2) => String(value).padStart(width, '0');
    return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
      `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  /**
   * Return the CGView map as a JSON object. The JSON can later be loaded using [loadJSON](#loadJSON).
   * See the [JSON page](../json.html) for details on the JSON structure.
   */
  toJSON(options = {}) {
    const v = this.viewer;
    const jsonInfo = v._jsonInfo || {};
    const theme = v.theme?.toJSON();

    const json = {
      cgview: {
        version: currentVersion,
        created: jsonInfo.created || this.formatDate(new Date()),
        updated: this.formatDate(new Date()),
        id: v.id,
        name: v.name,
        ...(theme && {theme}),
        ...(v.figure.length && {figures: v.figure.toJSON()}),
        // format: v.format,
        // geneticCode: v.geneticCode,
        settings: {...v.settings.toJSON(options), format: v.figure.automaticFormat},
        backbone: v.backbone.toJSON(options),
        ruler: v.ruler.toJSON(options),
        annotation: v.annotation.toJSON(options),
        dividers: v.dividers.toJSON(options),
        highlighter: v.highlighter.toJSON(options),
        captions: [],
        legend: v.legend.toJSON(options),
        sequence: v.sequence.toJSON(options),
        features: [],
        plots: [],
        bookmarks: [],
        tracks: []
      }
    };
    v.captions().each( (i, caption) => {
      json.cgview.captions.push(caption.toJSON(options));
    });
    v.features().each( (i, feature) => {
      // Only export features that were not extracted from the sequence.
      if (!feature.extractedFromSequence ||
          feature.tracks().filter( t => t.dataMethod !== 'sequence' ).length > 0) {
        json.cgview.features.push(feature.toJSON(options));
      }
    });
    v.plots().each( (i, plot) => {
      // Only export plots that were not extracted from the sequence.
      if (!plot.extractedFromSequence ||
          plot.tracks().filter( t => t.dataMethod !== 'sequence' ).length > 0) {
        json.cgview.plots.push(plot.toJSON(options));
      }
    });
    v.bookmarks().each( (i, bookmark) => {
      json.cgview.bookmarks.push(bookmark.toJSON(options));
    });
    v.tracks().each( (i, track) => {
      json.cgview.tracks.push(track.toJSON(options));
    });
    // Meta Data (TODO: add an option to exclude this)
    if (v.meta && Object.keys(v.meta).length > 0) {
      json.cgview.meta = v.meta;
    }
    return json;
  }

  /**
   * Load data from object literal or JSON string ([Format details](../json.html)).
   * The map data must be contained within a top level "cgview" property.
   * Removes any previous viewer data and overrides options that are already set.
   * Invalid theme metadata is discarded with a theme-load-warning event while
   * the map retains its saved colors. Other loading errors are rethrown.
   * @param {Object} data - JSON string or Object Literal
   */
  loadJSON(json) {
    try {
      this._loadJSON(json);
    } catch (error) {
      const msg = `Loading Error: ${error}`
      console.log(msg);
      const canvas = this.viewer.canvas;
      canvas.clear('debug');
      const ctx = canvas.context('debug');
      ctx.fillText(msg, 5, 15);
      // Re-throw the error so it can be caught by the caller
      throw error;
    } finally {
      // Component construction and load observers can fail before normal cleanup.
      this.viewer._loading = false;
    }
  }

  _loadJSON(json) {

    let data = json;
    if (typeof json === 'string') {
      data = JSON.parse(json);
    }

    if (!data?.cgview) {
      throw new Error("No 'cgview' property found in JSON.");
    }

    console.log(`Loading map JSON version: '${data?.cgview?.version}'`);
    data = this.updateJSON(data);

    data = data && data.cgview;

    const viewer = this._viewer;
    viewer.figure.load(data.figures);
    viewer._loading = true;
    viewer.clear('all');
    viewer.annotation?._externalLabels?.destroy();

    // Reset objects
    viewer._objects = {};

    viewer.trigger('cgv-json-load', data); // would 'io-load' be a better name?
    // In events this should mention how everything is reset (e.g. tracks, features, etc)

    // Viewer attributes
    viewer.update({
      id: data.id,
      name: data.name,
      // geneticCode: data.geneticCode,
    });

    viewer._jsonInfo = {
      version: data.version,
      created: data.created
    };

    // Reset arrays
    viewer._features = new CGArray();
    viewer._tracks = new CGArray();
    viewer._plots = new CGArray();
    viewer._captions = new CGArray();
    viewer._bookmarks = new CGArray();

    // Load Sequence
    viewer._sequence = new Sequence(viewer, data.sequence);
    // Format (This format will be overridden by the format in setting if it exists.)
    // This lets us set the format from 2 places (settings and JSON)
    viewer.format = utils.defaultFor(data.format, 'circular');
    // Load Settings
    // const settings = data.settings || {};
    // General Settings
    viewer._settings = new Settings(viewer, data.settings);
    // Ruler
    viewer._ruler = new Ruler(viewer, data.ruler);
    // Backbone
    viewer._backbone = new Backbone(viewer, data.backbone);
    // Annotation (legacy methods have already been converted by updateJSON).
    viewer._annotation = new Annotation(viewer, data.annotation);
    // Slot Dividers
    // viewer.slotDivider = new Divider(viewer, settings.dividers.slot);
    viewer._dividers = new Dividers(viewer, data.dividers);
    // Highlighter
    // NOTE: The only option we kinda support (in toJSON) is 'visible' but 
    // it's more of a manual override thing. Let's skip this for now.
    // Also if we do this we override Highlighter settings from creating the Viewer.
    // viewer._highlighter = new Highlighter(viewer, data.highlighter);

    // Load Bookmarks
    if (data.bookmarks) {
      viewer.addBookmarks(data.bookmarks);
    }

    // Load Captions
    if (data.captions) {
      viewer.addCaptions(data.captions);
    }

    // Load Legend
    viewer._legend = new Legend(viewer, data.legend);
    // FIXME: This is a quick way to clear the previous legend box
    // - but we should probably do this directly in the Legend constructor
    viewer.clear('canvas');
    viewer.refreshCanvasLayer();

    // Create features
    if (data.features) {
      viewer.addFeatures(data.features);
    }

    // Create plots
    if (data.plots) {
      viewer.addPlots(data.plots);
      // data.plots.forEach((plotData) => {
      //   new Plot(viewer, plotData);
      // });
    }

    // Create tracks
    if (data.tracks) {
      viewer.addTracks(data.tracks);
    }

    // Add Meta data
    if (data.meta) {
      viewer.meta = data.meta;
    }

    // Refresh Annotations
    viewer.annotation.refresh();

    // Components and their concrete colors must exist before plugins attach
    // supplemental state such as a persisted theme definition.
    viewer.trigger('cgv-json-loaded', data);

    viewer._loading = false;
    viewer.layout._adjustProportions();
    viewer.zoomTo(0, 1, {duration: 0});
    viewer.update({dataHasChanged: false});
  }

  /**
   * Update old CGView JSON formats to the current version.
   * The map data must be contained within a top level "cgview" property.
   * This method will continue to call itself until the JSON is updated to the latest version.
   * @param {Object} data - Object Literal
   */
  updateJSON(data) {
    // Keep the caller's version so repeatedly loading the same object preserves
    // the distinction between legacy and current implicit label defaults.
    data = data && {...data.cgview};

    function parseVersion(version) {
      const result = version.match(/^(\d+)\.(\d+)/)
      if (result) {
        return { string: version, major: Number(result[1]), minor: Number(result[2]), };
      } else {
        throw new Error(`Can not read cgview version '${version}'`);
      }
    }

    const version = parseVersion(data.version);
    const lastestVersion = parseVersion(currentVersion);

    switch (true) {
      case (version.string === '0.1'):
        data = this._updateVersion_0_1(data)
        console.log(`Update JSON version: ${version.string} -> ${data.version}`)
        return this.updateJSON({cgview: data});
      case (version.string === '0.2'):
        data = this._updateVersion_0_2(data)
        console.log(`Update JSON version: ${version.string} -> ${data.version}`)
        return this.updateJSON({cgview: data});
      case (version.string === '1.0.0'):
        data = this._updateVersion_1_0(data);
        console.log(`Update JSON version: ${version.string} -> ${data.version}`)
        return this.updateJSON({cgview: data});
      case (version.major <= 1 && version.minor <= 4):
        data = this._updateVersion_1_4(data);
        console.log(`Update JSON version: ${version.string} -> ${data.version}`)
        return this.updateJSON({cgview: data});
      case (version.string === lastestVersion.string):
        console.log(`JSON at latest version: ${version.string}`)
        break;
      case (version.major <= lastestVersion.major && version.minor <= lastestVersion.minor):
        console.log(`Update JSON to latest version: ${version.string} -> ${currentVersion}`)
        data.version = currentVersion;
        break;
      // case (version.major === 1):
      //   console.log('No need to convert.')
      //   break;
      default:
        throw new Error(`Unknown cgview version '${version.string}'`);
    }
    if (data.legend) { data.legend = resolveLegendNames(data); }
    return {cgview: this._updateExternalLabels(data, version)};
  }

  /**
   * Normalize legacy outside-label settings before Annotation is constructed.
   * @param {Object} data - Map data after structural JSON upgrades.
   * @param {Object} version - Parsed input version, before the final version upgrade.
   * @returns {Object} Shallow copy with modern annotation settings. Does not mutate
   *   the input annotation or its renderer options; repeated conversion is safe.
   * @private
   */
  _updateExternalLabels(data, version) {
    const annotation = {...data.annotation};
    const method = annotation.labelMethod ?? annotation.externalLabelRenderer ?? annotation.labelPlacement;
    const oldDefaults = version.major < 1 || (version.major === 1 && version.minor < 9) ||
      Object.hasOwn(annotation, 'priorityMax');
    annotation.labelMethod = method === 'angled' ? 'adaptive' : method === 'default' ? 'classic' :
      method ?? (oldDefaults ? 'classic' : 'adaptive');
    const options = annotation.externalLabelRendererOptions;
    for (const [key, previous] of [['labelDensity', 'labelDensity'], ['keepLabelsInView', 'constrainToViewport'], ['labelSpacing', 'gap']]) {
      if (annotation[key] === undefined && options?.[previous] !== undefined) { annotation[key] = options[previous]; }
    }
    delete annotation.externalLabelRenderer;
    delete annotation.externalLabelRendererOptions;
    delete annotation.labelPlacement;
    delete annotation.labelPlacementFast;
    delete annotation.labelPlacementFull;
    delete annotation.priorityMax;
    return {...data, annotation};
  }

  // TODO: When version 1.9 is released, add update function here
  // Version 1.9 started on 2026-??-??
  // _updateVersion_1_8(data) {
  //   - Remove the auto conversion (and deprecation) in track position
  //   - Update track position from 'both' to 'around'
  // }

  // Version 1.7 started on 2024-10-02
  // - no update required

  // Version 1.6 started on 2023-11-29
  // - no update required

  // Version 1.5 started on 2023-09-28
  // Moves the minArcLength from Settings to Legend and LegendItems
  _updateVersion_1_4(data) {
    data.legend.defaultMinArcLength = data.settings.minArcLength;
    // Version
    data.version = '1.5.0';
    return data;
  }

  // Version 1.1 released on 2021-09-29
  _updateVersion_1_0(data) {
    // Contigs are the only change for this version
    const contigs = data.sequence && data.sequence.contigs;
    if (contigs) {
      for (const contig of contigs) {
        contig.name = contig.id;
      }
    }
    // Version
    data.version = '1.1.0';
    return data;
  }

  // This version is all over the place so concentrate on tracks
  // Version 0.2 started on 2018-08-22
  _updateVersion_0_2(data) {
    // Tracks
    const tracks = data.layout && data.layout.tracks || data.tracks;
    for (const track of tracks) {
      if (track.readingFrame === 'separated') {
        track.separateFeaturesBy = 'readingFrame';
      } else if (track.strand === 'separated') {
        track.separateFeaturesBy = 'strand';
      } else {
        track.separateFeaturesBy = 'none';
      }
      track.dataType = track.contents && track.contents.type || track.dataType;
      track.dataMethod = track.contents && track.contents.from || track.dataMethod;
      track.dataKeys = track.contents && track.contents.extract || track.dataKeys;
    }
    data.tracks = tracks;
    // Version
    data.version = '1.1.0';
    return data;
  }

  _updateVersion_0_1(data) {
    const positionMap = {
      'lower-left': 'bottom-left',
      'lower-center': 'bottom-center',
      'lower-right': 'bottom-right',
      'upper-left': 'top-left',
      'upper-center': 'top-center',
      'upper-right': 'top-right',
    }
    // Captions
    const captions = data.captions;
    if (captions) {
      for (const caption of captions) {
        caption.position = positionMap[caption.position] || caption.position;
        caption.font = caption.items[0].font || caption.font;
        caption.fontColor = caption.items[0].fontColor || caption.fontColor;
        caption.name = caption.items.map(i => i.name).join('\n');
      }
    }
    // Legend
    const legend = data.legend;
    legend.position = positionMap[legend.position] || legend.position;
    legend.defaultFont = legend.font;
    // Tracks
    const tracks = data.layout.tracks || [];
    for (const track of tracks) {
      if (track.readingFrame === 'separated') {
        track.separateFeaturesBy = 'readingFrame';
      } else if (track.strand === 'separated') {
        track.separateFeaturesBy = 'strand';
      } else {
        track.separateFeaturesBy = 'none';
      }
      track.dataType = track.contents.type;
      track.dataMethod = track.contents.from;
      track.dataKeys = track.contents.extract;
    }
    data.tracks = tracks;
    // From Settings
    data.annotaion = data.settings.annotaion;
    data.backbone = data.settings.backbone;
    data.dividers = data.settings.dividers;
    data.ruler = data.settings.ruler;
    data.settings = data.settings.general;
    // Plots aren't saved properly on CGView Server so we can ignore
    // Version
    data.version = '1.1.0';
    return data;
  }

  /**
   * Render with temporary export layers, then restore the live viewer state.
   * If export rendering interrupts a progressive Canvas draw, restart it only
   * after the live layers have been restored.
   * @param {Array} layerNames - Canvas layer names to create.
   * @param {Number} width - Export width.
   * @param {Number} height - Export height.
   * @param {Function} render - Callback that renders with the temporary layers.
   * @param {Object} [frame] Resolved export frame and optional saved camera.
   * @return {*} The callback result.
   * @private
   */
  _withTemporaryExportLayers(layerNames, width, height, render, frame = this.viewer.figure._exportFrame()) {
    const viewer = this._viewer;
    // Finish deferred overlay sizing on the live layers before switching them.
    viewer._flushCanvasLayer();
    const canvas = viewer.canvas;
    const origLayers = canvas._layers;
    const debug = viewer.debug;
    const resumeCanvasDraw = viewer.layout.fullDrawInProgress;
    const figure = viewer.figure;
    const otherFrame = frame.record && frame.record !== figure._drawingRecord;
    const live = frame.view && (otherFrame || !figure.atSavedView) ? {
      view: figure.view, x: viewer.scale.x.domain(), y: viewer.scale.y.domain(),
      width: viewer.width, height: viewer.height,
    } : undefined;
    const tempLayers = canvas.createLayers(d3.create('div'), layerNames, width, height, false);

    try {
      viewer.debug = false;
      canvas._layers = tempLayers;
      if (otherFrame) {
        figure._exportRecord = frame.record;
        for (const layer of Object.values(tempLayers)) { layer.ctx.textRendering = 'geometricPrecision'; }
        this._sizeExportFrame(frame.width - 2 * figure.margin, frame.height - 2 * figure.margin);
      }
      if (live) {
        projectView(viewer, frame.view);
        for (const overlay of [...viewer.captions(), viewer.legend]) {
          if (otherFrame) { overlay.refresh(false); }
          else { overlay.box.refresh(); }
        }
      }
      return render(tempLayers);
    } finally {
      canvas._layers = origLayers;
      viewer._debug = debug;

      if (otherFrame) {
        figure._exportRecord = undefined;
        this._sizeExportFrame(live.width, live.height);
      }

      if (live) {
        projectView(viewer, live.view);
        // Preserve the exact live domains, including a partially animated or off-map camera.
        viewer.scale.x.domain(live.x);
        viewer.scale.y.domain(live.y);
        viewer.refreshCanvasLayer();
      }
      if (live || resumeCanvasDraw) { viewer.drawFull(); }
    }
  }

  /** Size the logical projection without resizing the editor DOM or its live canvas layers. @private */
  _sizeExportFrame(width, height) {
    const viewer = this.viewer;
    viewer._width = viewer.canvas.width = width;
    viewer._height = viewer.canvas.height = height;
    viewer.layout._adjustProportions({preserveFocus: false});
    viewer.layout.updateScales();
    viewer.annotation.refreshLabelWidths();
  }

  /**
   * Download the selected figure at its saved position, or the visible map, as a PNG.
   * @param {Number} width - Width of image
   * @param {Number} height - Height of image
   * @param {String} filename - Name to save image file as
   * @param {Object} [options] Export options.
   * @param {Number|String} [options.target] Saved figure index, or 'current' to use the live view.
   */
  downloadImage(width, height, filename = 'image.png', {target} = {}) {
    const viewer = this._viewer;
    const canvas = viewer.canvas;
    const frame = viewer.figure._exportFrame(target);
    if (frame.record) {
      const output = this._figureRaster(width || Math.round(frame.width), height || Math.round(frame.height), true, frame);
      output.toBlob(blob => this.download(blob, filename, 'image/png'));
      return;
    }
    width = width || viewer.width;
    height = height || viewer.height;

    // Create new layers and add export layer
    const layerNames = canvas.layerNames.concat(['export']);
    this._withTemporaryExportLayers(layerNames, width, height, (tempLayers) => {
      // Calculate scaling factor
      const minNewDimension = d3.min([width, height]);
      const scaleFactor = minNewDimension / viewer.minDimension;

      // Scale context of layers, excluding the 'export' layer
      for (const name of canvas.layerNames) {
        tempLayers[name].ctx.scale(scaleFactor, scaleFactor);
      }

      // Draw map on to new layers
      viewer.drawExport();
      viewer.fillBackground();
      // Map overlays were already painted by drawExport. Paint canvas overlays
      // once, in the same order as refreshCanvasLayer, to preserve opacity.
      for (let i = 0, len = viewer._captions.length; i < len; i++) {
        if (viewer._captions[i].onCanvas) { viewer._captions[i]._draw(); }
      }
      if (viewer.legend.on === 'canvas') { viewer.legend._draw(); }

      // Copy drawing layers to export layer
      const exportContext = tempLayers.export.ctx;
      exportContext.drawImage(tempLayers.background.node, 0, 0);
      exportContext.drawImage(tempLayers.map.node, 0, 0);
      exportContext.drawImage(tempLayers.labels.node, 0, 0);
      exportContext.drawImage(tempLayers.foreground.node, 0, 0);
      exportContext.drawImage(tempLayers.canvas.node, 0, 0);

      // Generate image from export layer
      tempLayers.export.node.toBlob(blob => this.download(blob, filename, 'image/png'));
    });
  }

  /**
   * Render a figure at print resolution without selecting it or changing the live camera.
   * @param {Number} dpi Pixels per inch, for example 300 or 600.
   * @param {Object} [options] Export options.
   * @param {number|string} [options.target] Saved figure index, or 'current' for the live camera in the full frame.
   * Defaults to the selected figure's saved position.
   * @returns {Promise<Blob>} PNG with physical resolution metadata. Rejects unsupported sizes.
   * @example const png = await cgv.io.getFigurePNG(300, {target: 1});
   */
  async getFigurePNG(dpi, {target} = {}) {
    const {figure} = this.viewer;
    const frame = figure._exportFrame(target);
    if (!frame.record && target !== 'current') { throw new Error('Apply a figure size before exporting at a print resolution.'); }
    const {width, height} = figure.pixelsAt(dpi, {target});
    const output = this._figureRaster(width, height, false, frame);
    const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
    if (!blob) { throw new Error('Unable to create the PNG. Reduce its size or download SVG.'); }
    return pngWithResolution(new Uint8Array(await blob.arrayBuffer()), dpi);
  }

  /** Paint a full frame into a new bitmap. Fit arbitrary pixel requests without stretching the map. @private */
  _figureRaster(width, height, fit = false, frame = this.viewer.figure._exportFrame()) {
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    const ctx = output.getContext('2d');
    if (!ctx) { throw new Error('Unable to create the PNG canvas. Reduce its size or download SVG.'); }
    // Keep printed glyph positions independent of the display device's pixel grid.
    ctx.textRendering = 'geometricPrecision';
    if (fit) {
      const scale = Math.min(width / frame.width, height / frame.height);
      ctx.translate((width - frame.width * scale) / 2, (height - frame.height * scale) / 2);
      ctx.scale(scale, scale);
    } else {
      ctx.scale(width / frame.width, height / frame.height);
    }
    this._drawIllustration(ctx, frame);
    return output;
  }

  /**
   * Render an SVG without changing the editor. Requires the SVGCanvas external dependency.
   * @param {Object} [options] Export options.
   * @param {number|string} [options.target] Saved figure index, or 'current' for the live camera in the full frame.
   * Defaults to the selected figure's saved position or the visible map.
   * @returns {string|undefined} Serialized SVG when SVGContext is available.
   * @example const svg = cgv.io.getSVG({target: 'current'});
   */
  getSVG({target} = {}) {
    const SVGContext = this.viewer.externals.SVGContext;
    if (!SVGContext) {
      console.error('SVGContext is not set. This should be set to svgcanvas.Context from https://github.com/zenozeng/svgcanvas')
      return;
    }
    const viewer = this._viewer;
    const frame = viewer.figure._exportFrame(target);
    const {width, height, record} = frame;
    const svgContext = new SVGContext(width, height);
    this._drawIllustration(svgContext, frame);
    const svg = svgContext.getSvg?.();
    // svgcanvas 2.3 serializes an unset underline as the literal string "undefined".
    svg?.querySelectorAll('text[text-decoration="undefined"]').forEach(text => text.removeAttribute('text-decoration'));
    // svgcanvas writes an empty dash array for solid strokes. Override any inherited pattern.
    svg?.querySelectorAll('[stroke-dasharray=""]').forEach(element => {
      if (element.parentElement?.closest('[stroke-dasharray], [style*="stroke-dasharray"]')) {
        element.setAttribute('stroke-dasharray', 'none');
      } else {
        element.removeAttribute('stroke-dasharray');
      }
    });
    if (record) {
      const {widthMm, heightMm} = record;
      svg.setAttribute('width', widthMm + 'mm');
      svg.setAttribute('height', heightMm + 'mm');
      svg.setAttribute('viewBox', [0, 0, width, height].join(' '));
      // Keep glyph positions fractional when a publication SVG is placed at print or slide size.
      svg.setAttribute('text-rendering', 'geometricPrecision');
    }
    return svgContext.getSerializedSvg();
  }

  /** Paint in final layer order into a dedicated SVG or raster context. @private */
  _drawIllustration(context, frame) {
    const viewer = this.viewer;
    // Only the output allocates a full-size bitmap. The other layers isolate
    // transient clears and debug/UI operations from the live viewer.
    this._withTemporaryExportLayers(viewer.canvas.layerNames, 1, 1, layers => {
      for (const name of ['map', 'labels', 'foreground', 'canvas']) { layers[name].ctx = context; }
      context.clearRect = () => {};
      context.fillStyle = viewer.settings.backgroundColor.rgbaString;
      const {width, height} = viewer.figure.frameSize;
      context.fillRect(0, 0, width, height);
      const margin = viewer.figure.margin;
      if (margin) {
        context.save();
        context.translate(margin, margin);
        context.beginPath();
        context.rect(0, 0, viewer.width, viewer.height);
        context.clip();
      }
      viewer.drawExport();
      for (const caption of viewer._captions) {
        if (caption.onCanvas) { caption._draw(); }
      }
      if (viewer.legend.on === 'canvas') { viewer.legend._draw(); }
      if (margin) { context.restore(); }
    }, frame);
  }

  /**
   * Download the currently visible map as a SVG image.
   * Requires SVGContext external dependency:
   * https://github.com/zenozeng/svgcanvas
   * @param {String} filename - Name to save image file as
   * @param {Object} [options] Export options for getSVG, including the target.
   */
  downloadSVG(filename = 'image.svg', options) {
    const svg = this.getSVG(options);
    if (svg) {
      this.download(svg, filename, 'image/svg+xml');
    }
  }

  /**
   * Download the map sequence in FASTA format.
   * @param {String} fastaId - ID line for FASTA (i.e. text after '>')
   * @param {String} filename - Name for saved file
   * @param {Object} options - Options for FASTA (see [Sequence.asFasta](Sequence.html#asFasta))
   */
  downloadFasta(fastaId, filename = 'sequence.fa', options = {}) {
    const fasta = this.viewer.sequence.asFasta(fastaId, options);
    this.download(fasta, filename, 'text/plain');
  }

  /**
   * Download the map as a JSON object
   * @param {String} filename - Name for saved file
   * @param {Object} options - Options passed to toJSON
   */
  downloadJSON(filename = 'cgview.json', options = {}) {
    const json = this.viewer.io.toJSON(options);
    this.download(JSON.stringify(json), filename, 'text/json');
  }

  // https://stackoverflow.com/questions/13405129/javascript-create-and-save-file
  /**
   * Download data to a file
   * @param {Object} data - Data to download
   * @param {String} filename - Name for saved file
   * @param {String} type - Mime type for the file
   * @private
   */
  download(data, filename, type = 'text/plain') {
    const file = new Blob([data], {type: type});
    if (window.navigator.msSaveOrOpenBlob) {
      // IE10+
      window.navigator.msSaveOrOpenBlob(file, filename);
    } else {
      // Others
      const a = document.createElement('a');
      const	url = URL.createObjectURL(file);
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function() {
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
      }, 0);
    }
  }

  /**
   * Initialize Viewer Drag-n-Drop.
   * TODO: Check if this works still
   * @private
   */
  initializeDragAndDrop() {
    const viewer = this.viewer;
    const canvas = viewer.canvas;
    d3.select(canvas.node('ui')).on('dragleave.dragndrop', (d3Event) => {
      d3Event.preventDefault();
      d3Event.stopPropagation();
      viewer.drawFull();
    });

    d3.select(canvas.node('ui')).on('dragover.dragndrop', (d3Event) => {
      d3Event.preventDefault();
      d3Event.stopPropagation();
    });

    d3.select(canvas.node('ui')).on('drop.dragndrop', (d3Event) => {
      d3Event.preventDefault();
      d3Event.stopPropagation();
      viewer.drawFull();
      const file = d3Event.dataTransfer.files[0];
      const reader = new FileReader();
      reader.onload = function() {
        const jsonObj = reader.result;
        try {
          const jsonParsed = JSON.parse(jsonObj);
          // sv.trigger('drop');
          viewer.io.loadJSON(jsonParsed.cgview);
          viewer.drawFull();
        } catch (e) {
          // sv.draw();
          // sv.flash('Could not read file: ' + e.message);
        }
      };
      reader.readAsText(file);
    });
  }

}

// // A low performance polyfill based on toDataURL.
// if (!HTMLCanvasElement.prototype.toBlob) {
//   Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
//     value: function (callback, type, quality) {
//       const binStr = atob( this.toDataURL(type, quality).split(',')[1] ),
//         len = binStr.length,
//         arr = new Uint8Array(len);
//
//       for (let i = 0; i < len; i++ ) {
//         arr[i] = binStr.charCodeAt(i);
//       }
//
//       callback( new Blob( [arr], {type: type || 'image/png'} ) );
//     }
//   });
// }

export default IO;
