import Viewer from '../src/Viewer';

describe('IO', () => {

  let cgv;

  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>';
    cgv = new Viewer('#map');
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
