import Viewer from '../src/Viewer';

describe('IO', () => {

  let cgv;

  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>';
    cgv = new Viewer('#map');
  });

  afterEach(() => {
    cgv.stopAnimate();
    clearTimeout(cgv.layout._slotTimeoutID);
    cgv.annotation._externalLabels.destroy();
  });

  describe('publication figures', () => {
    test.each(['fit', 1, 2])('previews a selected frame resize and commits the visible result at %s', scale => {
      const {figure} = cgv;
      const original = {widthMm: 127, heightMm: 63.5};
      const size = {widthMm: 95.25, heightMm: 127};
      figure.add({...original, layout: {marginMm: 6.35}});
      figure.magnification = scale;
      if (scale === 2) { figure.restoreView({format: 'linear', bp: 125, zoom: 2, bbOffset: 10}); }
      const record = figure.current;
      const source = figure.view;
      cgv.update({dataHasChanged: false});
      for (const cancel of [true, false]) {
        figure.previewResize({...size, heightMm: 95.25});
        figure.previewResize(size);
        expect(figure.current).toBe(record);
        expect(figure.magnification).toBe(scale);
        expect(cgv.width).toBeCloseTo(312);
        expect(cgv.height).toBeCloseTo(432);
        expect(cgv.dataHasChanged).toBe(false);
        expect(figure.atSavedView).toBe(scale !== 2);
        if (cancel) {
          figure.cancelPreview();
          expect(figure.dimensions).toEqual(original);
          expect(figure.view).toEqual(source);
          expect(cgv.dataHasChanged).toBe(false);
        } else {
          const preview = figure.view;
          figure.apply(size);
          expect(figure.current).toEqual({...record, ...size});
          expect(figure.view).toEqual(preview);
          expect(figure.atSavedView).toBe(scale !== 2);
          expect(cgv.dataHasChanged).toBe(true);
        }
        expect(figure.previewing).toBe(false);
      }
    });

    test.each([false, true])('redraws a draft and restores its source (saved figure: %s)', selected => {
      const {figure} = cgv;
      cgv.resize(600, 360);
      if (selected) { figure.add({widthMm: 127, heightMm: 63.5}); }
      figure.restoreView({format: 'circular', bp: 125.25, zoom: 2, bbOffset: 10});
      const source = {view: figure.view, width: cgv.width, height: cgv.height, records: figure.toJSON()};
      cgv.update({dataHasChanged: false});
      const square = {widthMm: 127, heightMm: 127, layout: {marginMm: 6.35}};
      figure.previewFrame(square);
      expect(cgv.width).toBeCloseTo(432);
      expect(cgv.height).toBeCloseTo(432);
      expect(figure.frameSize).toEqual({width: 480, height: 480});
      expect(() => figure.previewFrame({...square, widthMm: 1e9})).toThrow(RangeError);
      expect(figure.toJSON()).toEqual(source.records);
      expect(cgv.dataHasChanged).toBe(false);
      const squareView = figure.view;
      figure.previewFrame({...square, view: {format: 'linear', bp: 80, zoom: 4, bbOffset: 0}});
      expect(cgv.io.toJSON().cgview.settings.format).toBe('circular');
      figure.previewFrame(square);
      expect(figure.view.bp).toBeCloseTo(squareView.bp, 8);
      expect(figure.view.bbOffset).toBeCloseTo(squareView.bbOffset, 8);
      figure.cancelPreview();
      expect([cgv.width, cgv.height]).toEqual([source.width, source.height]);
      expect(figure.view.bp).toBeCloseTo(source.view.bp, 8);
      expect(figure.view.bbOffset).toBeCloseTo(source.view.bbOffset, 8);
      expect(figure.toJSON()).toEqual(source.records);
      expect(cgv.dataHasChanged).toBe(false);
      figure.previewFrame(square);
      const preview = figure.view;
      figure.add(square);
      expect(figure.previewing).toBe(false);
      expect(figure.length).toBe(source.records.length + 1);
      expect(figure.view.bp).toBeCloseTo(preview.bp, 8);
      expect(figure.view.bbOffset).toBeCloseTo(preview.bbOffset, 8);
    });

    test.each([1, 2])('routes the wheel by visible frame size at %s×', scale => {
      const {figure} = cgv;
      figure.add({name: 'Overview', widthMm: 127, heightMm: 63.5, layout: {marginMm: 2}});
      figure.magnification = scale;
      const width = 480 * scale, height = 240 * scale;
      const acceptsZoom = cgv._zoom.filter();
      const wheel = new WheelEvent('wheel');
      for (const [w, h, fits] of [[width, height, true], [width - 1, height, false],
        [width, height - 1, false], [width + 1, height + 1, true]]) {
        cgv.resize(w, h);
        expect(acceptsZoom(wheel)).toBe(fits);
        expect(acceptsZoom(new WheelEvent('wheel', {ctrlKey: true}))).toBe(true);
      }
    });

    test('magnifies the display across figures and viewport resizes for this document session', () => {
      const {figure} = cgv;
      figure.add({name: 'Overview', widthMm: 254, heightMm: 127});
      figure.add({name: 'Detail', widthMm: 127, heightMm: 127});
      figure.select(0);
      cgv.resize(480, 360);
      const saved = cgv.io.toJSON();
      const view = figure.view;
      cgv.update({dataHasChanged: false});
      expect(figure.magnification).toBe('fit');
      expect(figure.displayScale).toBeCloseTo(0.5);
      for (const scale of [1, 2]) {
        figure.magnification = scale;
        expect(figure.displayScale).toBe(scale);
        expect(cgv.width).toBe(960);
        expect(cgv.canvas.node('map').width).toBe(Math.round(cgv.width * cgv.canvas.pixelRatio * scale));
        expect(figure.view).toEqual(view);
        expect(cgv.io.toJSON().cgview.figures).toEqual(saved.cgview.figures);
      }
      cgv.resize(300, 250);
      figure.release();
      expect(figure.displayScale).toBe(1);
      expect(cgv.width).toBe(300);
      figure.select(1);
      expect(figure.displayScale).toBe(2);
      expect(cgv.dataHasChanged).toBe(false);
      expect(() => { figure.magnification = 0; }).toThrow(RangeError);
      cgv.io.loadJSON(saved);
      figure.select(0);
      expect(figure.magnification).toBe('fit');
      expect(figure.displayScale).toBeCloseTo(300 / 960);
    });

    test.each([
      [89, 89, 300, 1051, 1051], [89, 89, 600, 2102, 2102],
      [183, 80, 300, 2161, 945], [183, 80, 600, 4323, 1890],
    ])('converts %s by %s mm at %s dpi', (widthMm, heightMm, dpi, width, height) => {
      cgv.figure.apply({widthMm, heightMm});
      expect(cgv.figure.pixelsAt(dpi)).toEqual({width, height});
      expect(cgv.width).toBeCloseTo(widthMm * 96 / 25.4, 10);
    });

    test('restores the frame and camera while keeping the viewer center line on a legacy load', () => {
      const legacy = cgv.io.toJSON();
      expect(legacy.cgview.figures).toBeUndefined();
      cgv.figure.apply({widthMm: 89, heightMm: 89});
      cgv.figure.restoreView({format: 'circular', bp: 125.25, zoom: 1.25, bbOffset: 10});
      cgv.figure.setSavedView();
      cgv.centerLine.update({visible: !cgv.centerLine.visible});
      const viewerLine = cgv.centerLine.toJSON();
      const saved = cgv.io.toJSON();
      expect(saved.cgview.figures[0]).not.toHaveProperty('centerLine');
      cgv.resize(425, 360);
      cgv.io.loadJSON(saved);
      expect(cgv.figure.active).toBe(false);
      cgv.figure.select(0);
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figures);
      expect(cgv.dataHasChanged).toBe(false);
      cgv.resize(350, 320);
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figures);
      expect(cgv.dataHasChanged).toBe(false);
      cgv.layout.translate(5, -2);
      cgv.trigger('zoom');
      expect(cgv.dataHasChanged).toBe(false);
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figures);
      cgv.io.loadJSON(legacy);
      expect(cgv.figure.active).toBe(false);
      expect([cgv.width, cgv.height]).toEqual([350, 320]);
      expect(cgv.centerLine.toJSON()).toEqual(viewerLine);
      expect(cgv.io.toJSON().cgview.figure).toBeUndefined();
    });

    test.each(['linear', 'circular'])('saves and renders the saved %s position while exploring', format => {
      const {figure} = cgv;
      const saved = {format, bp: 370.25, zoom: 2, bbOffset: 15};
      figure.add({name: 'Detail', widthMm: 120, heightMm: 90, view: saved});
      const collection = figure.toJSON();
      cgv.update({dataHasChanged: false});
      figure.restoreView({format: format === 'linear' ? 'circular' : 'linear', bp: 280.75, zoom: 3, bbOffset: 9});
      const live = figure.view;
      expect(figure.atSavedView).toBe(false);
      expect(cgv.dataHasChanged).toBe(false);
      expect(cgv.io.toJSON().cgview.figures).toEqual(collection);
      const zoom = jest.fn();
      cgv.on('zoom.export-test', zoom);
      expect(() => cgv.io._withTemporaryExportLayers(cgv.canvas.layerNames, 1, 1, () => {
        expect(figure.view.format).toBe(format);
        expect(figure.view.bp).toBeCloseTo(saved.bp, 8);
        throw new Error('Export failed');
      })).toThrow('Export failed');
      expect(zoom).not.toHaveBeenCalled();
      expect(figure.view).toEqual(live);
      expect(cgv.dataHasChanged).toBe(false);
      figure.apply({name: 'Renamed', widthMm: 125});
      expect(figure.current.view).toEqual(saved);
      expect(figure.view.format).toEqual(live.format);
      expect(figure.view.bp).toBeCloseTo(live.bp, 8);
      figure.setSavedView();
      expect(figure.current.view.bp).toBeCloseTo(live.bp, 8);
      figure.restoreView(saved);
      figure.goToSavedView();
      expect(figure.atSavedView).toBe(true);
      expect(figure.view.bp).toBeCloseTo(live.bp, 8);
      figure.setSavedView(saved);
      expect(figure.current.view).toEqual(saved);
      expect(figure.atSavedView).toBe(true);
      figure.setSavedView({...saved, zoom: cgv.maxZoomFactor * 2});
      expect(figure.current.view.zoom).toBe(cgv.zoomFactor);
    });

    test('validates an incoming camera before replacing the live map', () => {
      cgv.figure.apply({widthMm: 89, heightMm: 89});
      const before = cgv.figure.toJSON();
      const incoming = cgv.io.toJSON();
      incoming.cgview.figures[0].view.bp = Infinity;
      expect(() => cgv.io.loadJSON(incoming)).toThrow(/bp/);
      expect(cgv.figure.toJSON()).toEqual(before);
      expect(cgv.annotation._externalLabels.renderer).toBeDefined();
    });

    test.each([true, false])('restores the editor after a different export target fails, with figure selected: %s', selected => {
      const {figure, io} = cgv;
      const a = figure.add({name: 'Overview', widthMm: 89, heightMm: 89, layout: {marginMm: 2}});
      const b = figure.add({name: 'Detail', widthMm: 183, heightMm: 80, layout: {marginMm: 3},
        view: {format: 'linear', bp: 370, zoom: 4, bbOffset: 3}});
      figure.select(selected ? a : -1);
      cgv.centerLine.update({visible: !cgv.centerLine.visible});
      figure.magnification = 2;
      figure.restoreView({format: 'circular', bp: 180.25, zoom: 2, bbOffset: 11});
      cgv.update({dataHasChanged: false});
      const line = cgv.centerLine, layers = cgv.canvas._layers;
      const state = () => [figure.index, figure.view, figure.magnification, figure.toJSON(), cgv.width, cgv.height,
        cgv.scale.x.domain(), cgv.scale.y.domain(), cgv._zoom.scaleExtent(), line.toJSON(), cgv.dataHasChanged];
      const before = state();
      const switched = jest.fn();
      for (const event of ['figure-update', 'figures-update', 'zoom', 'centerLine-update', 'settings-update']) {
        cgv.on(event + '.check-export', switched);
      }
      expect(figure.pixelsAt(300, {target: b})).toEqual({width: 2161, height: 945});
      expect(() => figure.pixelsAt(6000, {target: b})).toThrow(RangeError);
      expect(figure.pixelsAt(6000, {target: b, checkLimits: false}).width).toBe(43228);
      expect(() => figure.pixelsAt(300, {target: 99})).toThrow(RangeError);
      const fail = () => {
        expect(figure.index).toBe(selected ? a : -1);
        expect(figure.view.format).toBe('linear');
        expect(cgv.centerLine).toBe(line);
        expect(cgv.width).toBeCloseTo((183 - 6) * 96 / 25.4);
        throw new Error('Encoding failed');
      };
      expect(() => io._withTemporaryExportLayers(cgv.canvas.layerNames, 1, 1, fail, figure._exportFrame(b))).toThrow('Encoding failed');
      expect(state()).toEqual(before);
      expect(cgv.centerLine).toBe(line);
      expect(cgv.canvas._layers).toBe(layers);
      expect(switched).not.toHaveBeenCalled();
    });

    test('switches named figures by value while preserving the working map and shared edits', () => {
      cgv.addCaptions({name: 'Title', font: 'serif,italic,12'});
      cgv.legend.addItems({name: 'Key', font: 'monospace,bold,13'});
      const {figure} = cgv;
      const base = cgv.io.toJSON().cgview;
      const normal = figure.view;
      const bookmark = cgv.addBookmarks({name: 'Locus', format: 'linear', bp: 600.49, zoom: 2, bbOffset: 3})[0];
      const a = figure.add({name: 'Overview', widthMm: 89, heightMm: 89,
        layout: {}, lineWidthPt: {trackDivider: 1, slotDivider: 0.5, majorTick: 0.25}});
      const b = figure.add({name: 'Detail', widthMm: 183, heightMm: 80, view: bookmark,
        textSizePt: {legend: 18, captions: 24}, lineWidthPt: {backbone: 2, labelConnector: 1}});
      bookmark.remove();
      expect(figure.view.bp).toBeCloseTo(600.49, 8);
      expect(cgv.legend.items(1).drawingFont.string).toBe('monospace,bold,24');
      expect(cgv.captions(1).drawingFont.string).toBe('serif,italic,32');
      expect(cgv.addCaptions({name: 'Shared', font: 'monospace,plain,9'})[0].drawingFont.size).toBe(32);
      const edited = cgv.io.toJSON().cgview;
      for (const key of ['settings', 'legend', 'dividers', 'backbone', 'ruler', 'annotation']) {
        expect(edited[key]).toEqual(base[key]);
      }
      expect(edited.captions[1].font).toBe('monospace,plain,9');
      expect(edited.figures[1].view).toEqual({format: 'linear', bp: 600.49, zoom: 2, bbOffset: 3});
      cgv.update({dataHasChanged: false});
      figure.select(a);
      expect(cgv.dividers.drawingThickness('track')).toBeCloseTo(96 / 72);
      expect(cgv.dividers.drawingThickness('slot')).toBeCloseTo(0.5 * 96 / 72);
      expect(cgv.captions(1).drawingFont.size).toBe(12);
      figure.release();
      expect(figure.view).toEqual(normal);
      figure.select(b);
      expect(cgv.dataHasChanged).toBe(false);
      expect(figure.toJSON()).toEqual(edited.figures);
      cgv.io.loadJSON({cgview: edited});
      expect(figure.index).toBe(-1);
      figure.select(b);
      expect(figure.current).toEqual(edited.figures[b]);
      figure.remove(a);
      expect(figure.index).toBe(0);
      expect(figure.current.name).toBe('Detail');
      figure.remove();
      expect(figure.active).toBe(false);
      expect(cgv.io.toJSON().cgview.figures).toBeUndefined();
    });

    test('round trips the editing lock using only the saved frame dimensions and a boolean', () => {
      const {figure} = cgv;
      figure.add({widthMm: 183, heightMm: 80});
      const unlocked = figure.toJSON()[0];
      expect(unlocked).not.toHaveProperty('aspectRatioLocked');
      cgv.update({dataHasChanged: false});
      figure.apply({aspectRatioLocked: true});
      expect(cgv.dataHasChanged).toBe(true);
      const doc = cgv.io.toJSON();
      expect(doc.cgview.figures).toEqual([{...unlocked, aspectRatioLocked: true}]);
      cgv.io.loadJSON(doc);
      figure.select(0);
      expect(figure.current.aspectRatioLocked).toBe(true);
      figure.apply({aspectRatioLocked: false});
      expect(figure.toJSON()).toEqual([unlocked]);
    });

    test('round trips inch display units without converting the physical frame', () => {
      const {figure} = cgv;
      figure.add({widthMm: 183, heightMm: 80});
      const legacy = figure.current;
      const pixels = figure.pixelsAt(300);
      figure.apply({units: 'in'});
      const doc = cgv.io.toJSON();
      expect(doc.cgview.figures[0]).toEqual({...legacy, units: 'in'});
      cgv.io.loadJSON(doc);
      figure.select(0);
      expect(figure.current.units).toBe('in');
      expect(figure.pixelsAt(300)).toEqual(pixels);
      expect(() => figure.apply({units: 'px'})).toThrow();
      figure.apply({units: 'mm'});
      expect(figure.toJSON()).toEqual([legacy]);
    });

    test('legacy figure center lines are ignored and viewer edits leave saved figures clean', () => {
      const doc = cgv.io.toJSON();
      const record = {name: 'Print', widthMm: 89, heightMm: 89,
        view: {format: 'circular', bp: 0, zoom: 1, bbOffset: 0},
        textSizePt: {ruler: 7}};
      const viewerLine = cgv.centerLine.toJSON();
      doc.cgview.figures = [{...record, centerLine: {visible: !viewerLine.visible, color: 'black'}}];
      cgv.io.loadJSON(doc);
      cgv.figure.select(0);
      expect(cgv.centerLine.toJSON()).toEqual(viewerLine);
      expect(cgv.figure.current).toEqual(record);
      expect(cgv.io.toJSON().cgview.figures).toEqual([record]);
      cgv.centerLine.update({visible: !viewerLine.visible, thickness: 3});
      expect(cgv.dataHasChanged).toBe(false);
      cgv.figure.release();
      expect(cgv.figure.current).toBeUndefined();
      expect(cgv.centerLine.toJSON()).toEqual({...viewerLine, visible: !viewerLine.visible, thickness: 3});
      expect(cgv.io.toJSON().cgview.figures).toEqual([record]);
    });

    test('returning and resizing keep the working linear locus and vertical pan', () => {
      const view = {format: 'linear', bp: 333.125, zoom: 4, bbOffset: 19};
      cgv.figure.restoreView(view);
      cgv.figure.add({name: 'Circle', widthMm: 89, heightMm: 89,
        view: {format: 'circular', bp: 0, bbOffset: 0, zoom: 1}});
      cgv.resize(500, 450);
      cgv.figure.release();
      cgv.resize(410, 305);
      expect(cgv.figure.view.bbOffset).toBeCloseTo(19, 9);
      expect(cgv.figure.view.bp).toBeCloseTo(333.125, 9);
      expect(cgv.figure.view.zoom).toBe(4);
    });

    test.each(['circular', 'linear'])('restores a frame centered in a %s contig gap', format => {
      cgv.io.loadJSON({cgview: {version: '1.9.0', settings: {format},
        sequence: {contigs: [{name: 'A', length: 10000}, {name: 'B', length: 10000}], contigSettings: {gap: 0.4}}}});
      const position = format === 'circular' ? 0.44 : 0.48;
      const view = {format, displayPosition: position, zoom: 2, bbOffset: 15};
      cgv.figure.add({name: 'Gap', widthMm: 100, heightMm: 80, view});
      const before = [cgv.scale.x.domain(), cgv.scale.y.domain()];
      expect(cgv.figure.view.displayPosition).toBeCloseTo(position, 12);
      expect(cgv.figure.view.bp).toBeUndefined();
      const doc = cgv.io.toJSON();
      cgv.resize(345, 278);
      cgv.io.loadJSON(doc);
      cgv.figure.select(0);
      expect(cgv.figure.current.view).toEqual(view);
      [cgv.scale.x.domain(), cgv.scale.y.domain()].forEach((axis, i) =>
        axis.forEach((value, j) => expect(value).toBeCloseTo(before[i][j], 10)));
      expect(cgv.dataHasChanged).toBe(false);
    });

    test('rejects excessive raster sizes before rendering and preserves the frame', async () => {
      cgv.figure.apply({widthMm: 800, heightMm: 20});
      const frame = cgv.figure.toJSON();
      await expect(cgv.io.getFigurePNG(600)).rejects.toThrow(/16,000/);
      expect(cgv.figure.toJSON()).toEqual(frame);
    });

    test('keeps the outer frame fixed and applies layout only while it is present', () => {
      const legacy = cgv.io.toJSON();
      const size = {widthMm: 100, heightMm: 80};
      const layout = {marginMm: 3, boxPaddingMm: 2};
      cgv.figure.apply(size);
      const fixed = cgv.io.toJSON();
      cgv.addCaptions({name: 'Two\nlines', font: 'serif,italic,12'});
      cgv.legend.addItems({name: 'Key'});
      cgv.figure.apply({...size, layout, lineWidthPt: {majorTick: 0.5}});
      expect(cgv.width).toBeCloseTo(94 * 96 / 25.4, 10);
      expect(cgv.height).toBeCloseTo(74 * 96 / 25.4, 10);
      expect(cgv.figure.frameSize.width).toBeCloseTo(100 * 96 / 25.4, 10);
      expect(cgv.figure.pixelsAt(254)).toEqual({width: 1000, height: 800});
      expect(cgv.legend.box.padding).toBeCloseTo(2 * 96 / 25.4);
      expect(cgv.captions(1).box.padding).toBe(cgv.legend.box.padding);
      expect(cgv.addCaptions({name: 'Later'})[0].box.padding).toBe(cgv.legend.box.padding);
      cgv.annotation.update({font: 'monospace,italic,24'});
      cgv.ruler.update({font: 'serif,plain,20'});
      expect(cgv.layout._trackLabelRenderer.font.string).toBe('sans-serif,bold,24');
      expect(cgv.ruler.tickLength).toBe(10);
      expect(cgv.ruler.minorTickLength).toBe(6);
      expect(cgv.ruler.minorTickWidth).toBeCloseTo(0.5 * 96 / 72 * 0.8);
      const saved = cgv.io.toJSON();
      expect(saved.cgview.figures[0].layout).toEqual(layout);
      cgv.io.loadJSON(saved);
      cgv.figure.select(0);
      expect(cgv.figure.layout).toEqual(layout);
      cgv.figure.apply({widthMm: 110, heightMm: 80});
      expect(cgv.figure.layout).toEqual(layout);
      cgv.figure.apply({...size, layout: {boxPaddingMm: 0}});
      expect(cgv.legend.box.padding).toBe(0);
      cgv.io.loadJSON(fixed);
      cgv.figure.select(0);
      expect(cgv.figure.layout).toBeUndefined();
      expect(cgv.ruler.tickLength).toBe(4);
      expect(cgv.layout._trackLabelRenderer.font.string).toBe('sans-serif,bold,10');
      cgv.figure.apply({...size, layout: {}});
      expect(cgv.figure.current.layout).toEqual({});
      cgv.figure.apply({...size, layout: null});
      expect(cgv.figure.current.layout).toBeUndefined();
      cgv.io.loadJSON(legacy);
      expect(cgv.figure.active).toBe(false);
    });

    test.each([{marginMm: 45}, {marginMm: -1}, {boxPaddingMm: Infinity},
      {minInlineLabelPt: 0}, {minInlineLabelPt: '1'}, []])('rejects invalid layout before modifying a map', layout => {
      cgv.figure.apply({widthMm: 89, heightMm: 89, layout: {marginMm: 2}});
      const saved = cgv.io.toJSON();
      expect(() => cgv.figure.apply({widthMm: 89, heightMm: 89, layout})).toThrow();
      const invalid = {...saved, cgview: {...saved.cgview, figures: [{...saved.cgview.figures[0], layout}]}};
      expect(() => cgv.io.loadJSON(invalid)).toThrow();
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figures);
    });
  });

  describe('formatDate', () => {
    // Local dates keep these expectations portable. Run with a non-UTC TZ
    // (for example, America/Edmonton) to also catch accidental UTC formatting.
    test.each([
      ['pads single-digit components', [2026, 0, 2, 3, 4, 5], '2026-01-02 03:04:05'],
      ['preserves two-digit components', [2026, 10, 23, 14, 56, 57], '2026-11-23 14:56:57'],
      ['formats midnight on New Year\'s Day', [2026, 0, 1, 0, 0, 0], '2026-01-01 00:00:00'],
      ['formats leap day', [2024, 1, 29, 12, 34, 56], '2024-02-29 12:34:56'],
      ['formats the last second of the year', [2025, 11, 31, 23, 59, 59], '2025-12-31 23:59:59'],
      ['omits milliseconds without rounding', [2025, 11, 31, 23, 59, 59, 999], '2025-12-31 23:59:59'],
    ])('%s', (description, parts, expected) => {
      expect(cgv.io.formatDate(new Date(...parts))).toBe(expected);
    });

    test.each([
      [7, '0007-01-02 03:04:05'],
      [42, '0042-01-02 03:04:05'],
      [999, '0999-01-02 03:04:05'],
    ])('pads year %i to four digits', (year, expected) => {
      const date = new Date(2000, 0, 2, 3, 4, 5);
      // The Date constructor interprets years 0–99 as 1900–1999.
      date.setFullYear(year);
      expect(cgv.io.formatDate(date)).toBe(expected);
    });

    test('does not modify the supplied date', () => {
      const date = new Date(2026, 0, 2, 3, 4, 5, 678);
      const timestamp = date.getTime();

      cgv.io.formatDate(date);

      expect(date.getTime()).toBe(timestamp);
    });
  });

  describe('outside label migration', () => {
    const map = (version, annotation) => ({cgview: {version, sequence: {length: 1234}, annotation}});

    test('new viewers and current-format maps default to Adaptive', () => {
      expect(cgv.annotation.toJSON()).toMatchObject({labelMethod: 'adaptive', labelDensity: 0, labelSpacing: 3, keepLabelsInView: true});
      for (const annotation of [undefined, {}, {font: 'serif,plain,14'}]) {
        cgv.io.loadJSON(map('1.9.0', annotation));
        expect(cgv.annotation.labelMethod).toBe('adaptive');
      }
    });

    test.each(['0.1', '0.2', '1.0.0', '1.4.0', '1.5.0', '1.7.0', '1.8.0'])(
      '%s maps retain Classic when placement was implicit', version => {
        for (const annotation of [undefined, {}, {font: 'serif,plain,14'}]) {
          const json = map(version, annotation);
          // Structural migrations of early formats expect these sections.
          Object.assign(json.cgview, {settings: {general: {}}, legend: {}, tracks: [], layout: {tracks: []}});
          cgv.io.loadJSON(json);
          expect(cgv.annotation.labelMethod).toBe('classic');
        }
      });

    test.each(['1.8.0', '1.9.0'])('%s legacy fields convert before annotation construction', version => {
      for (const [previous, current] of [['default', 'classic'], ['angled', 'adaptive']]) {
        for (const field of ['labelPlacement', 'externalLabelRenderer']) {
          const annotation = {[field]: previous, priorityMax: 17, labelLineThickness: 2,
            color: 'red', font: 'serif,plain,14', onlyDrawFavorites: true, labelPosition: 'outside',
            externalLabelRendererOptions: {labelDensity: 0.6, gap: 8, constrainToViewport: false}};
          const json = map(version, annotation);
          cgv.io.loadJSON(JSON.stringify(json));
          expect(cgv.annotation.labelMethod).toBe(current);
          expect(cgv.annotation.toJSON()).toMatchObject({
            labelLineThickness: 2, font: 'serif,plain,14', onlyDrawFavorites: true, labelPosition: 'outside',
            labelDensity: 0.6, labelSpacing: 8, keepLabelsInView: false,
          });
          expect(cgv.annotation.color.rgbString).toBe('rgb(255,0,0)');
          const saved = cgv.io.toJSON();
          for (const key of ['labelPlacement', 'labelPlacementFast', 'labelPlacementFull', 'priorityMax', 'externalLabelRenderer', 'externalLabelRendererOptions']) {
            expect(saved.cgview.annotation).not.toHaveProperty(key);
          }
          cgv.io.loadJSON(saved);
          expect(cgv.annotation.toJSON()).toEqual(saved.cgview.annotation);
        }
      }
    });

    test.each(['classic', 'adaptive'])('%s imports drop retired tuning options and preserve shared options', method => {
      const shared = {labelDensity: 0.6, gap: 7, constrainToViewport: false};
      const json = map('1.9.0', {externalLabelRenderer: method,
        externalLabelRendererOptions: {...shared, maxLabels: 8, animate: false, density: 'airy'}});
      const original = JSON.parse(JSON.stringify(json));
      cgv.io.loadJSON(json);
      const flat = {labelMethod: method, labelDensity: 0.6, labelSpacing: 7, keepLabelsInView: false};
      expect(cgv.annotation).toMatchObject(flat);
      const saved = cgv.io.toJSON();
      expect(saved.cgview.annotation).toMatchObject(flat);
      for (const key of ['externalLabelRenderer', 'externalLabelRendererOptions', 'maxLabels', 'animate', 'density']) {
        expect(saved.cgview.annotation).not.toHaveProperty(key);
      }
      cgv.io.loadJSON(saved);
      expect(cgv.annotation).toMatchObject(flat);
      expect(json).toEqual(original);
    });

    test('1.9 experimental maps with only a priority cap retain Classic', () => {
      cgv.io.loadJSON(map('1.9.0', {priorityMax: 0}));
      expect(cgv.annotation.labelMethod).toBe('classic');
    });

    test('reloading the same old object does not change its implicit method', () => {
      const json = map('1.8.0');
      cgv.io.loadJSON(json);
      expect(cgv.annotation.labelMethod).toBe('classic');
      cgv.io.loadJSON(json);
      expect(cgv.annotation.labelMethod).toBe('classic');
      expect(json.cgview.version).toBe('1.8.0');
      expect(json.cgview.annotation).toBeUndefined();
    });

    test.each(['classic', 'adaptive'])('explicit %s wins over legacy placement and defaults', method => {
      for (const version of ['1.8.0', '1.9.0']) {
        for (const labelPlacement of ['default', 'angled']) {
          for (const field of ['labelMethod', 'externalLabelRenderer']) {
            cgv.io.loadJSON(map(version, {[field]: method, labelPlacement, priorityMax: 50}));
            expect(cgv.annotation.labelMethod).toBe(method);
          }
        }
      }
    });

    test('explicit flat fields override nested settings, including zero and false', () => {
      const flat = {labelMethod: 'classic', labelDensity: 0, labelSpacing: 0, keepLabelsInView: false};
      const json = map('1.9.0', {...flat, labelPlacement: 'angled', externalLabelRenderer: 'adaptive',
        externalLabelRendererOptions: {labelDensity: 1, gap: 12, constrainToViewport: true}});
      const original = JSON.parse(JSON.stringify(json));
      expect(cgv.io.updateJSON(json).cgview.annotation).toEqual(flat);
      cgv.io.loadJSON(json);
      expect(cgv.annotation.toJSON()).toMatchObject(flat);
      expect(json).toEqual(original);
    });

    test('mixed-format imports fill only missing flat settings from the old options', () => {
      const json = map('1.9.0', {labelDensity: 0, externalLabelRendererOptions: {
        labelDensity: 1, gap: 8, constrainToViewport: false}});
      cgv.io.loadJSON(json);
      expect(cgv.annotation.toJSON()).toMatchObject({labelMethod: 'adaptive', labelDensity: 0, labelSpacing: 8, keepLabelsInView: false});
    });

    test('conversion is idempotent and does not overwrite the supplied annotation or options', () => {
      const annotation = {labelPlacement: 'angled', priorityMax: 50,
        externalLabelRendererOptions: {labelDensity: 0.5, gap: 4}};
      const original = JSON.parse(JSON.stringify(annotation));
      const first = cgv.io.updateJSON(map('1.8.0', annotation));
      const second = cgv.io.updateJSON(first);
      expect(second).toEqual(first);
      expect(annotation).toEqual(original);
      expect(first.cgview.annotation).toEqual({labelMethod: 'adaptive', labelDensity: 0.5, labelSpacing: 4});
    });

    test('conversion preserves explicit custom renderer IDs and rejects unknown methods on load', () => {
      const json = map('1.8.0', {labelMethod: 'custom-renderer', labelPlacement: 'default'});
      expect(cgv.io.updateJSON(json).cgview.annotation.labelMethod).toBe('custom-renderer');
      expect(() => cgv.io.loadJSON(json)).toThrow("Unknown external label renderer 'custom-renderer'");
    });
  });

  describe('loadJSON', () => {

    test('load JSON object literal', () => {
      const json = { cgview: { version: '1.7.0', sequence: { length: 1234 } } };
      expect(cgv.sequence.length).toBe(1000); // The default
      cgv.io.loadJSON(json);
      expect(cgv.sequence.length).toBe(1234);
    });

    test('load JSON string', () => {
      const json = "{\"cgview\":{\"version\":\"1.7.0\",\"sequence\":{\"length\":1234}}}";
      expect(cgv.sequence.length).toBe(1000); // The default
      cgv.io.loadJSON(json);
      expect(cgv.sequence.length).toBe(1234);
    });

    test.each(['1.7.0', '1.8.2', '1.9.0'])('loads the %s feature track position "both" and saves it as "around"', version => {
      cgv.io.loadJSON({cgview: {
        version, sequence: {length: 500},
        tracks: [{dataType: 'feature', separateFeaturesBy: 'strand', position: 'both'}],
      }});
      expect(cgv.tracks(1).position).toBe('around');
      const saved = cgv.io.toJSON();
      expect(saved.cgview.tracks[0].position).toBe('around');
      cgv.io.loadJSON(saved);
      expect(cgv.tracks(1).position).toBe('around');
    });

    test('keeps numbered legend references and the first case-insensitive match across reloads', () => {
      const json = {cgview: {
        version: '1.8.2', sequence: {length: 500},
        legend: {items: [
          {name: 'CDS', swatchColor: 'red'},
          {name: 'cds', swatchColor: 'yellow'},
          {name: 'CDS-2', swatchColor: 'blue'},
        ]},
        features: [{start: 10, stop: 30, legend: 'CDS-2'}, {start: 40, stop: 60, legend: 'cds'}],
        plots: [{positions: [1, 100], scores: [1, -1], legendPositive: 'cds-2', legendNegative: 'cds'}],
      }};
      const original = JSON.parse(JSON.stringify(json));
      const checkLinks = () => {
        const items = cgv.legend.items();
        expect(items.map(item => item.name)).toEqual(['CDS', 'cds-3', 'CDS-2']);
        expect(cgv.features(1).legendItem).toBe(items[2]);
        expect(cgv.features(1).legendItem.swatchColor.rgbString).toBe('rgb(0,0,255)');
        expect(cgv.features(2).legendItem).toBe(items[0]);
        expect(cgv.plots(1).legendPositive).toBe(items[2]);
        expect(cgv.plots(1).legendNegative).toBe(items[0]);
      };

      cgv.io.loadJSON(json);
      checkLinks();
      expect(json).toEqual(original);
      cgv.io.loadJSON(JSON.stringify(cgv.io.toJSON()));
      checkLinks();
    });

    test('keeps references to historically numbered exact duplicates before resolving case collisions', () => {
      const json = {cgview: {
        version: '1.8.2', sequence: {length: 500},
        legend: {items: [
          {name: 'CDS', swatchColor: 'red'},
          {name: 'cds', swatchColor: 'yellow'},
          {name: 'CDS', swatchColor: 'blue'},
          {name: 'CDS-2', swatchColor: 'green'},
        ]},
        features: [{start: 10, stop: 30, legend: 'CDS-2'}],
        plots: [{positions: [1, 100], scores: [1, -1], legendPositive: 'CDS-2-2', legendNegative: 'cds-2'}],
      }};
      const converted = cgv.io.updateJSON(json);
      expect(cgv.io.updateJSON(converted)).toEqual(converted);
      expect(json.cgview.legend.items.map(item => item.name)).toEqual(['CDS', 'cds', 'CDS', 'CDS-2']);

      cgv.io.loadJSON(json);
      const checkLinks = () => {
        const items = cgv.legend.items();
        expect(items.map(item => item.name)).toEqual(['CDS', 'cds-3', 'CDS-2', 'CDS-2-2']);
        expect(cgv.features(1).legendItem).toBe(items[2]);
        expect(cgv.plots(1).legendNegative).toBe(items[2]);
        expect(cgv.plots(1).legendPositive).toBe(items[3]);
      };
      checkLinks();
      cgv.io.loadJSON(cgv.io.toJSON());
      checkLinks();
    });

    test('reserves names supplied only by features and plots when numbering duplicate legend items', () => {
      cgv.io.loadJSON({cgview: {
        version: '1.8.2', sequence: {length: 500},
        legend: {items: [{name: 'CDS'}, {name: 'cds'}]},
        features: [{start: 10, stop: 30, legend: 'CDS-2'}],
        plots: [
          {positions: [1, 100], scores: [1, -1], legend: 'CDS-3'},
          {positions: [1, 100], scores: [1, -1], legendPositive: 'CDS-4', legendNegative: 'CDS-5'},
        ],
      }});

      expect(cgv.legend.items(2).name).toBe('cds-6');
      expect(cgv.features(1).legendItem.name).toBe('CDS-2');
      expect(cgv.plots(1).legendPositive.name).toBe('CDS-3');
      expect(cgv.plots(2).legendPositive.name).toBe('CDS-4');
      expect(cgv.plots(2).legendNegative.name).toBe('CDS-5');
    });

    test('redraws loaded captions after clearing the old legend canvas', () => {
      const context = cgv.canvas.context('canvas');
      const clear = jest.spyOn(context, 'clearRect').mockClear();
      const text = jest.spyOn(context, 'fillText').mockClear();
      cgv.io.loadJSON({cgview: {
        version: '1.9.0',
        sequence: {length: 1234},
        captions: [{name: 'Loaded caption', backgroundColor: 'rgba(255,255,255,0.25)'}],
        legend: {items: [{name: 'CDS'}]},
      }});
      const lastClear = clear.mock.calls.findLastIndex(([x, y, width, height]) => (
        x === 0 && y === 0 && width === cgv.width && height === cgv.height
      ));
      const captionDraw = text.mock.calls.findLastIndex(([name]) => name === 'Loaded caption');
      expect(lastClear).toBeGreaterThanOrEqual(0);
      expect(captionDraw).toBeGreaterThanOrEqual(0);
      expect(text.mock.invocationCallOrder[captionDraw]).toBeGreaterThan(clear.mock.invocationCallOrder[lastClear]);
      jest.restoreAllMocks();
    });

    test('leaves the center line unchanged when loading JSON without a theme', () => {
      cgv.centerLine.update({color: '#123456', visible: true, thickness: 3, dashes: [4, 2]});
      const centerLine = cgv.centerLine;
      const before = centerLine.toJSON();

      cgv.io.loadJSON({cgview: {
        version: '1.9.0',
        sequence: {length: 1234},
        centerLine: {color: '#ff0000', visible: false, thickness: 9, dashes: []},
      }});

      expect(cgv.centerLine).toBe(centerLine);
      expect(cgv.centerLine.toJSON()).toEqual(before);
      expect(cgv.io.toJSON({includeDefaults: true}).cgview).not.toHaveProperty('centerLine');
    });

    test('defaults to adaptive 1 px borders when border settings are omitted', () => {
      expect(cgv.settings.borderThickness).toBe(1);
      expect(cgv.settings.adaptiveBorderThickness).toBe(true);
      cgv.settings.update({borderThickness: 2.5, adaptiveBorderThickness: false});
      cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {length: 1234}}});
      expect(cgv.settings.borderThickness).toBe(1);
      expect(cgv.settings.adaptiveBorderThickness).toBe(true);
    });

    test.each([false, true])('loads, updates, and saves adaptiveBorderThickness=%s', adaptive => {
      cgv.io.loadJSON({cgview: {
        version: '1.9.0', sequence: {length: 1234},
        settings: {adaptiveBorderThickness: adaptive, borderThickness: 2.5},
      }});
      expect(cgv.settings.adaptiveBorderThickness).toBe(adaptive);
      const drawFull = jest.spyOn(cgv, 'drawFull');
      const onUpdate = jest.fn();
      cgv.on('settings-update.border-test', onUpdate);
      cgv.settings.update({adaptiveBorderThickness: !adaptive});
      expect(drawFull).toHaveBeenCalled();
      expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
        attributes: {adaptiveBorderThickness: !adaptive},
      }));
      const json = cgv.io.toJSON();
      expect(json.cgview.settings.adaptiveBorderThickness).toBe(!adaptive);
      cgv.io.loadJSON(json);
      expect(cgv.settings.adaptiveBorderThickness).toBe(!adaptive);
      expect(cgv.settings.borderThickness).toBe(2.5);
    });

    test('throws an error if no "cgview" property present', () => {
      const json = { sequence: { length: 1234 } };
      expect( () => cgv.io.loadJSON(json) ).toThrow("No 'cgview' property found in JSON.");;
    });

    test('clears loading state when a load observer throws and allows another load', () => {
      const json = {cgview: {version: '1.9.0', sequence: {length: 1234}}};
      const error = new Error('Load observer failed');
      cgv.on('cgv-json-loaded.failure', () => { throw error; });
      expect(() => cgv.io.loadJSON(json)).toThrow(error);
      expect(cgv.loading).toBe(false);
      cgv.off('cgv-json-loaded.failure');
      cgv.io.loadJSON(json);
      expect(cgv.loading).toBe(false);
      expect(cgv.sequence.length).toBe(1234);
    });

    test('propagates invalid map data while clearing loading state', () => {
      const json = {cgview: {version: '1.9.0', sequence: null}};
      expect(() => cgv.io.loadJSON(json)).toThrow();
      expect(cgv.loading).toBe(false);
      expect(() => cgv.io.loadJSON('{')).toThrow(SyntaxError);
      expect(cgv.loading).toBe(false);
    });

    test('loads annotation JSON with automatic labels by default', () => {
      const json = {
        cgview: {
          version: '1.8.0',
          sequence: {length: 1234},
          annotation: {font: 'sans-serif,plain,12'},
        },
      };

      cgv.io.loadJSON(json);

      expect(cgv.annotation.labelPosition).toBe('auto');
      expect(cgv.annotation.inlineLabelAllowShrinking).toBe(true);
      expect(cgv.annotation.inlineLabelAllowTruncation).toBe(false);
    });

    test('round trips inline annotation settings through CGView JSON', () => {
      document.body.innerHTML = '<div id="map"></div><div id="second-map"></div>';
      const firstViewer = new Viewer('#map', {
        annotation: {
          labelPosition: 'auto',
          inlineLabelAllowShrinking: false,
          inlineLabelAllowTruncation: true,
          inlineLabelColor: 'navy',
        },
      });
      const secondViewer = new Viewer('#second-map');

      secondViewer.io.loadJSON(firstViewer.io.toJSON());

      expect(secondViewer.annotation.toJSON()).toEqual(firstViewer.annotation.toJSON());
      expect(secondViewer.annotation.labelPosition).toBe('auto');
      expect(secondViewer.annotation.inlineLabelAllowShrinking).toBe(false);
      expect(secondViewer.annotation.inlineLabelAllowTruncation).toBe(true);
      expect(secondViewer.annotation.inlineLabelColor.rgbaString).toBe('rgba(0,0,128,1)');
      expect(secondViewer.annotation.toJSON()).not.toHaveProperty('inlineLabelMinFontSize');
      expect(secondViewer.annotation.toJSON()).not.toHaveProperty('inlineLabelPadding');
    });

  });

  describe('exports', () => {

    test.each(['map', 'figure'])('cleans unset svgcanvas attributes without changing %s styles', target => {
      if (target === 'figure') { cgv.figure.add({widthMm: 89, heightMm: 89}); }
      cgv.externals.SVGContext = function() {
        const context = document.createElement('canvas').getContext('2d');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.innerHTML = `
          <text text-decoration="undefined">Label</text><text text-decoration="underline">Title</text>
          <path stroke-dasharray=""/><path stroke-dasharray="3,1"/>
          <g stroke-dasharray="4 2"><g><path stroke-dasharray=""/><path/></g></g>
          <g style="stroke-dasharray: 2 3"><path stroke-dasharray=""/></g>`;
        context.getSvg = () => svg;
        context.getSerializedSvg = () => svg.outerHTML;
        return context;
      };

      const result = cgv.io.getSVG();
      expect(result).toContain('<text>Label</text>');
      expect(result).toContain('<text text-decoration="underline">Title</text>');
      const svg = new DOMParser().parseFromString(result, 'image/svg+xml');
      expect(svg.querySelector('[stroke-dasharray=""]')).toBeNull();
      expect(svg.querySelector('g').getAttribute('stroke-dasharray')).toBe('4 2');
      expect(Array.from(svg.querySelectorAll('path'), path => path.getAttribute('stroke-dasharray')))
        .toEqual([null, '3,1', 'none', null, 'none']);
    });

    test.each(['map', 'canvas'])('paints a translucent %s legend once per SVG or PNG export', on => {
      const item = cgv.legend.addItems({name: 'Export legend', swatchColor: 'rgba(10,30,50,0.5)'})[0];
      cgv.legend.update({on, backgroundStyle: 'halo', backgroundColor: 'rgba(255,255,255,0.5)'});
      let svgContext;
      cgv.externals.SVGContext = function() {
        svgContext = document.createElement('canvas').getContext('2d');
        svgContext.getSerializedSvg = () => '<svg></svg>';
        return svgContext;
      };
      cgv.io.getSVG();
      expect(svgContext.strokeText.mock.calls.filter(call => call[0] === item.name)).toHaveLength(1);
      expect(svgContext.fillText.mock.calls.filter(call => call[0] === item.name)).toHaveLength(1);
      expect(svgContext.strokeRect).toHaveBeenCalledTimes(1);

      const createLayers = jest.spyOn(cgv.canvas, 'createLayers');
      const download = jest.spyOn(cgv.io, 'download').mockImplementation(() => {});
      try {
        cgv.io.downloadImage(1200, 1200);
        const ctx = createLayers.mock.results[0].value[on === 'map' ? 'foreground' : 'canvas'].ctx;
        expect(ctx.strokeText.mock.calls.filter(call => call[0] === item.name)).toHaveLength(1);
        expect(ctx.fillText.mock.calls.filter(call => call[0] === item.name)).toHaveLength(1);
        expect(ctx.strokeRect).toHaveBeenCalledTimes(1);
        expect(ctx.scale).toHaveBeenCalledWith(2, 2);
      } finally {
        createLayers.mockRestore();
        download.mockRestore();
      }
    });

    test.each(['map', 'canvas'])('paints a translucent %s caption once per SVG or PNG export', on => {
      const caption = cgv.addCaptions({
        name: 'Export halo', backgroundStyle: 'halo', backgroundColor: 'rgba(255,255,255,0.5)',
      })[0];
      caption.on = on;
      let svgContext;
      cgv.externals.SVGContext = function() {
        svgContext = document.createElement('canvas').getContext('2d');
        svgContext.getSerializedSvg = () => '<svg></svg>';
        return svgContext;
      };
      cgv.io.getSVG();
      expect(svgContext.strokeText.mock.calls.filter(call => call[0] === caption.name)).toHaveLength(1);
      expect(svgContext.fillText.mock.calls.filter(call => call[0] === caption.name)).toHaveLength(1);

      const createLayers = jest.spyOn(cgv.canvas, 'createLayers');
      const download = jest.spyOn(cgv.io, 'download').mockImplementation(() => {});
      try {
        cgv.io.downloadImage(1200, 1200);
        const ctx = createLayers.mock.results[0].value[on === 'map' ? 'foreground' : 'canvas'].ctx;
        expect(ctx.strokeText.mock.calls.filter(call => call[0] === caption.name)).toHaveLength(1);
        expect(ctx.fillText.mock.calls.filter(call => call[0] === caption.name)).toHaveLength(1);
        expect(ctx.scale).toHaveBeenCalledWith(2, 2);
      } finally {
        createLayers.mockRestore();
        download.mockRestore();
      }
    });

    const SVGContext = function() {
      const context = document.createElement('canvas').getContext('2d');
      context.getSerializedSvg = () => '<svg></svg>';
      return context;
    };

    const setPendingDraw = (viewer) => {
      if (viewer.layout._slotTimeoutID !== undefined) {
        clearTimeout(viewer.layout._slotTimeoutID);
      }
      const timeoutID = setTimeout(() => {}, 1000);
      viewer.layout._slotTimeoutID = timeoutID;
      return () => {
        clearTimeout(timeoutID);
        viewer.layout._slotTimeoutID = undefined;
      };
    };

    test('resumes an in-progress Canvas draw after SVG export', () => {
      cgv.externals.SVGContext = SVGContext;
      const originalLayers = cgv.canvas._layers;
      const clearPendingDraw = setPendingDraw(cgv);
      const drawFull = jest.spyOn(cgv, 'drawFull').mockImplementation(() => {});

      try {
        expect(cgv.io.getSVG()).toBe('<svg></svg>');
        expect(cgv.canvas._layers).toBe(originalLayers);
        expect(drawFull).toHaveBeenCalledTimes(1);
      } finally {
        clearPendingDraw();
      }
    });

    test('resumes an in-progress Canvas draw after PNG export', () => {
      const originalLayers = cgv.canvas._layers;
      const clearPendingDraw = setPendingDraw(cgv);
      const drawFull = jest.spyOn(cgv, 'drawFull').mockImplementation(() => {});
      cgv.io.download = jest.fn();

      try {
        cgv.io.downloadImage();
        expect(cgv.canvas._layers).toBe(originalLayers);
        expect(drawFull).toHaveBeenCalledTimes(1);
      } finally {
        clearPendingDraw();
      }
    });

    test('does not restart a Canvas draw when the viewer was settled', () => {
      cgv.externals.SVGContext = SVGContext;
      const drawFull = jest.spyOn(cgv, 'drawFull').mockImplementation(() => {});

      expect(cgv.layout.fullDrawInProgress).toBe(false);
      expect(cgv.io.getSVG()).toBe('<svg></svg>');
      expect(drawFull).not.toHaveBeenCalled();
    });

    test('flushes batched overlay changes on live layers before exporting', () => {
      cgv.externals.SVGContext = SVGContext;
      cgv.addCaptions({name: 'Before', position: 'top-left'});
      const originalLayers = cgv.canvas._layers;
      const liveText = jest.spyOn(cgv.canvas.context('canvas'), 'fillText').mockClear();
      cgv.batchUpdates(() => cgv.captions(1).update({name: 'After', font: 'serif, bold, 20'}), {draw: false});
      expect(liveText).not.toHaveBeenCalled();

      expect(cgv.io.getSVG()).toBe('<svg></svg>');
      expect(cgv.canvas._layers).toBe(originalLayers);
      expect(liveText.mock.calls.map(([label]) => label)).toContain('After');
      expect(cgv.captions(1).box.height).toBe(40);
    });

    test('restores live layers when export rendering throws', () => {
      cgv.externals.SVGContext = SVGContext;
      const originalLayers = cgv.canvas._layers;
      jest.spyOn(cgv, 'drawExport').mockImplementation(() => {
        throw new Error('Export rendering failed');
      });

      expect(() => cgv.io.getSVG()).toThrow('Export rendering failed');
      expect(cgv.canvas._layers).toBe(originalLayers);
    });

    test('renders inline feature labels through the SVG canvas context', () => {
      let svgContext;
      cgv.externals.SVGContext = function() {
        svgContext = document.createElement('canvas').getContext('2d');
        svgContext.getSerializedSvg = () => '<svg></svg>';
        return svgContext;
      };
      cgv.annotation.update({labelPosition: 'inline'});
      cgv.addFeatures([{name: 'svg label', source: 'test', start: 100, stop: 900, legend: 'Feature'}]);
      cgv.addTracks({
        dataType: 'feature',
        dataMethod: 'source',
        dataKeys: 'test',
        position: 'outside',
      });

      expect(cgv.io.getSVG()).toBe('<svg></svg>');
      expect(svgContext.fillText.mock.calls.map(call => call[0]))
        .toEqual(expect.arrayContaining(Array.from('svg label')));
    });

  });

});
