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
    test.each([
      [89, 89, 300, 1051, 1051], [89, 89, 600, 2102, 2102],
      [183, 80, 300, 2161, 945], [183, 80, 600, 4323, 1890],
    ])('converts %s by %s mm at %s dpi', (widthMm, heightMm, dpi, width, height) => {
      cgv.figure.apply({widthMm, heightMm});
      expect(cgv.figure.pixelsAt(dpi)).toEqual({width, height});
      expect(cgv.width).toBeCloseTo(widthMm * 96 / 25.4, 10);
    });

    test('restores the frame, camera and center line, then resumes automatic sizing on a legacy load', () => {
      const legacy = cgv.io.toJSON();
      expect(legacy.cgview.figure).toBeUndefined();
      const originalCenterLine = cgv.centerLine.toJSON();
      cgv.figure.apply({widthMm: 89, heightMm: 89});
      cgv.figure.restoreView({zoom: 1.25, centerX: 12.5, centerY: -9.25});
      cgv.centerLine.update({visible: !originalCenterLine.visible});
      const saved = cgv.io.toJSON();
      cgv.resize(425, 360);
      cgv.io.loadJSON(saved);
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figure);
      expect(cgv.dataHasChanged).toBe(false);
      cgv.resize(350, 320);
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figure);
      expect(cgv.dataHasChanged).toBe(false);
      cgv.layout.translate(5, -2);
      cgv.trigger('zoom');
      expect(cgv.dataHasChanged).toBe(true);
      cgv.io.loadJSON(legacy);
      expect(cgv.figure.active).toBe(false);
      expect([cgv.width, cgv.height]).toEqual([350, 320]);
      expect(cgv.centerLine.toJSON()).toEqual(originalCenterLine);
      expect(cgv.io.toJSON().cgview.figure).toBeUndefined();
    });

    test('validates an incoming camera before replacing the live map', () => {
      cgv.figure.apply({widthMm: 89, heightMm: 89});
      const before = cgv.figure.toJSON();
      const incoming = cgv.io.toJSON();
      incoming.cgview.figure.view = {zoom: 1, centerX: Infinity, centerY: 0};
      expect(() => cgv.io.loadJSON(incoming)).toThrow(/centerX/);
      expect(cgv.figure.toJSON()).toEqual(before);
      expect(cgv.annotation._externalLabels.renderer).toBeDefined();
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
      const layout = {marginMm: 3, boxPaddingMm: 2, majorTickWidthPt: 0.5};
      cgv.figure.apply(size);
      const fixed = cgv.io.toJSON();
      cgv.addCaptions({name: 'Two\nlines', font: 'serif,italic,12'});
      cgv.legend.addItems({name: 'Key'});
      cgv.figure.apply({...size, layout});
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
      expect(saved.cgview.figure.layout).toEqual(layout);
      cgv.io.loadJSON(saved);
      expect(cgv.figure.layout).toEqual(layout);
      cgv.figure.apply({widthMm: 110, heightMm: 80});
      expect(cgv.figure.layout).toEqual(layout);
      cgv.figure.apply({...size, layout: {boxPaddingMm: 0}});
      expect(cgv.legend.box.padding).toBe(0);
      cgv.io.loadJSON(fixed);
      expect(cgv.figure.layout).toBeUndefined();
      expect(cgv.ruler.tickLength).toBe(4);
      expect(cgv.layout._trackLabelRenderer.font.string).toBe('sans-serif,bold,10');
      cgv.figure.apply({...size, layout: {}});
      expect(cgv.figure.toJSON().layout).toEqual({});
      cgv.figure.apply({...size, layout: null});
      expect(cgv.figure.toJSON().layout).toBeUndefined();
      cgv.io.loadJSON(legacy);
      expect(cgv.figure.active).toBe(false);
    });

    test.each([{marginMm: 45}, {marginMm: -1}, {boxPaddingMm: Infinity},
      {minInlineLabelPt: 0}, {majorTickWidthPt: '1'}, []])('rejects invalid layout before modifying a map', layout => {
      cgv.figure.apply({widthMm: 89, heightMm: 89, layout: {marginMm: 2}});
      const saved = cgv.io.toJSON();
      expect(() => cgv.figure.apply({widthMm: 89, heightMm: 89, layout})).toThrow();
      const invalid = {...saved, cgview: {...saved.cgview, figure: {...saved.cgview.figure, layout}}};
      expect(() => cgv.io.loadJSON(invalid)).toThrow();
      expect(cgv.figure.toJSON()).toEqual(saved.cgview.figure);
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
