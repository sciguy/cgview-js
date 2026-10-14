import Color from '../src/Color';
import Font from '../src/Font';
import Viewer from '../src/Viewer';

const rgba = color => new Color(color).rgbaString;

describe('Viewer update batching', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div>';
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function createViewer({format = 'circular', ...options} = {}) {
    const cgv = new Viewer('#map', {
      sequence: {length: 10000},
      legend: {items: [{name: 'CDS'}, {name: 'tRNA'}, {name: 'rRNA'}]},
      ...options,
    });
    cgv.format = format;
    cgv.addCaptions({name: 'Original caption', position: 'top-left'});
    return cgv;
  }

  function addTracks(cgv) {
    cgv.addFeatures([
      {source: 'first', start: 100, stop: 300, legend: 'CDS'},
      {source: 'second', start: 500, stop: 700, legend: 'tRNA'},
    ]);
    cgv.addTracks(['first', 'second'].map(source => ({
      dataMethod: 'source', dataKeys: source, position: 'outside', separateFeaturesBy: 'none',
    })));
  }

  test.each([true, false])('the outer batch controls drawing when draw is %s', draw => {
    const cgv = createViewer();
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    const fastPaint = jest.spyOn(cgv.layout, 'drawFast');
    const exportPaint = jest.spyOn(cgv.layout, 'drawExport');
    const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');

    const result = cgv.batchUpdates(() => {
      cgv.settings.update({showShading: false, showBorder: true});
      expect(cgv.updating).toBe(true);
      expect(cgv.batchUpdates(() => {
        cgv.backbone.update({showShading: true, showBorder: false});
        cgv.draw();
        cgv.drawFull();
        cgv.drawFast();
        cgv.drawExport();
        return 'inner result';
      }, {draw: !draw})).toBe('inner result');
      cgv.legend.updateItems(cgv.legend.items(), {decoration: 'arrow'});
      expect(paint).not.toHaveBeenCalled();
      expect(fastPaint).not.toHaveBeenCalled();
      expect(exportPaint).not.toHaveBeenCalled();
      return 'outer result';
    }, {draw});

    expect(result).toBe('outer result');
    expect(cgv.updating).toBe(false);
    expect(paint).toHaveBeenCalledTimes(draw ? 1 : 0);
    expect(calculation).not.toHaveBeenCalled();
    expect(cgv.settings.showShading).toBe(false);
    expect(cgv.backbone.showShading).toBe(true);
    expect(cgv.legend.items().every(item => item.decoration === 'arrow')).toBe(true);
  });

  test.each(['draw', 'drawFull', 'drawFast', 'drawExport'])(
    '%s flushes deferred painting and measures each overlay once', drawMethod => {
      const cgv = createViewer();
      const caption = cgv.captions(1);
      const widths = jest.spyOn(Font, 'calculateWidths');
      const clear = jest.spyOn(cgv.canvas, 'clear');
      const background = cgv.canvas.context('background');
      const backgroundFill = jest.spyOn(background, 'fillRect').mockClear();
      const text = jest.spyOn(cgv.canvas.context('canvas'), 'fillText').mockClear();
      const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');

      cgv.batchUpdates(() => {
        cgv.settings.update({backgroundColor: '#eeeeee', borderColor: '#123456'});
        cgv.settings.update({backgroundColor: '#112233'});
        cgv.legend.updateItems(cgv.legend.items(), {swatchColor: 'rgba(10,20,30,0.5)'});
        caption.update({name: 'Updated caption', font: 'serif, bold, 20', fontColor: '#334455'});
        cgv.legend.update({backgroundColor: 'rgba(255,255,255,0.25)'});
        caption.clear();
        caption.draw();
        cgv.legend.draw();
        cgv.refreshCanvasLayer();
      }, {draw: false});

      expect(widths).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
      expect(backgroundFill).not.toHaveBeenCalled();
      expect(text).not.toHaveBeenCalled();
      expect(caption.name).toBe('Updated caption');

      cgv[drawMethod]();
      expect(widths).toHaveBeenCalledTimes(2);
      expect(widths.mock.calls.map(([, , strings]) => Array.from(strings))).toEqual([
        ['Updated caption'], ['CDS', 'tRNA', 'rRNA'],
      ]);
      // Layout.drawProgress also repaints the background during a map draw.
      expect(backgroundFill).toHaveBeenCalledTimes(2);
      expect(background.fillStyle).toBe('#112233');
      expect(text.mock.calls.map(([label]) => label)).toEqual(['Updated caption', 'CDS', 'tRNA', 'rRNA']);
      expect(caption.box.height).toBe(40);
      expect(calculation).not.toHaveBeenCalled();

      cgv[drawMethod]();
      expect(widths).toHaveBeenCalledTimes(2);
      expect(backgroundFill).toHaveBeenCalledTimes(3);
    },
  );

  test.each(['map', 'labels', 'all'])('defers %s label cleanup until the next draw', layerName => {
    const cgv = createViewer();
    const host = cgv.annotation._externalLabels;
    const clearLabels = jest.spyOn(host, 'clear');
    const clearCanvas = jest.spyOn(cgv.canvas, 'clear');
    const drawnFeatures = cgv.annotation._featureLabelRenderer.drawnFeatures;
    drawnFeatures.add({});
    jest.spyOn(cgv.layout, 'drawFull').mockImplementation(() => {});

    cgv.batchUpdates(() => cgv.clear(layerName), {draw: false});
    expect(clearLabels).not.toHaveBeenCalled();
    expect(clearCanvas).not.toHaveBeenCalled();
    expect(drawnFeatures.size).toBe(1);

    cgv.drawFull();
    expect(clearLabels).toHaveBeenCalledWith('redraw');
    expect(clearCanvas).toHaveBeenCalledWith(layerName);
    if (layerName === 'map') expect(clearCanvas).toHaveBeenCalledWith('labels');
    expect(drawnFeatures.size).toBe(layerName === 'labels' ? 1 : 0);
    expect(cgv._pendingLayerClears.size).toBe(0);
  });

  test.each(['circular', 'linear'])('retains layout batching, events, and focus in %s maps', format => {
    const cgv = createViewer({format});
    addTracks(cgv);
    cgv.layout.zoom(8, 3471.25);
    const domains = cgv.layout.domainsFor(3471.25, 8, 13);
    cgv.scale.x.domain(domains.slice(0, 2));
    cgv.scale.y.domain(domains.slice(2));
    cgv.layout.updateLayout(true);
    const focus = [cgv.bpFloat, cgv.bbOffset, cgv.zoomFactor];
    const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    const events = [];
    ['tracks-update', 'settings-update'].forEach(event => cgv.on(event, () => {
      events.push(event);
      expect(calculation).toHaveBeenCalledTimes(1);
      expect(cgv.tracks(1).computedInitialSlotThickness).toBeCloseTo(80);
      expect(cgv.tracks(2).computedInitialSlotThickness).toBeCloseTo(40);
      expect(paint).not.toHaveBeenCalled();
      // An observer requesting a draw also waits for the outer viewer batch.
      cgv.draw();
    }));

    cgv.batchUpdates(() => {
      cgv.layout.batchProportionUpdates(() => {
        cgv.tracks(1).setThickness(80, {mode: 'pixels'});
        cgv.batchUpdates(() => cgv.tracks(2).setThickness(40, {mode: 'pixels'}));
      });
      expect(calculation).not.toHaveBeenCalled();
      expect(events).toEqual([]);
    });

    expect(calculation).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['settings-update', 'tracks-update', 'settings-update', 'tracks-update']);
    expect(paint).toHaveBeenCalledTimes(1);
    expect(cgv.bpFloat).toBeCloseTo(focus[0], 7);
    expect(cgv.bbOffset).toBeCloseTo(focus[1], 7);
    expect(cgv.zoomFactor).toBe(focus[2]);
    expect(cgv.canvas.node('ui').__transition).toBeUndefined();
  });

  test('a failed batch flushes applied geometry and leaves deferred overlays for the next draw', () => {
    const cgv = createViewer();
    addTracks(cgv);
    const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    const text = jest.spyOn(cgv.canvas.context('canvas'), 'fillText').mockClear();

    expect(() => cgv.batchUpdates(() => {
      cgv.batchUpdates(() => {
        cgv.tracks(1).setThickness(80, {mode: 'pixels'});
        cgv.captions(1).update({name: 'Applied before error'});
        throw new Error('Interrupted update');
      });
    })).toThrow('Interrupted update');

    expect(cgv.updating).toBe(false);
    expect(calculation).toHaveBeenCalledTimes(1);
    expect(cgv.tracks(1).computedInitialSlotThickness).toBeCloseTo(80);
    expect(paint).not.toHaveBeenCalled();
    expect(text).not.toHaveBeenCalled();

    cgv.batchUpdates(() => cgv.settings.update({showShading: false}));
    expect(paint).toHaveBeenCalledTimes(1);
    expect(text.mock.calls.map(([label]) => label)).toContain('Applied before error');
  });

  test('an exception in a queued layout observer also restores batch state', () => {
    const cgv = createViewer();
    addTracks(cgv);
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    cgv.on('tracks-update.test', () => { throw new Error('Observer error'); });
    expect(() => cgv.batchUpdates(() => cgv.tracks(1).update({thicknessRatio: 2})))
      .toThrow('Observer error');
    expect(cgv.updating).toBe(false);
    expect(paint).not.toHaveBeenCalled();
    cgv.off('.test');
    cgv.batchUpdates(() => cgv.tracks(1).update({thicknessRatio: 1}));
    expect(paint).toHaveBeenCalledTimes(1);
  });

  test('removes old overlays and sizes additions and moved overlays before painting', () => {
    const cgv = createViewer();
    const oldCaption = cgv.captions(1);
    const widths = jest.spyOn(Font, 'calculateWidths');
    const clear = jest.spyOn(cgv.canvas, 'clear');
    const canvasText = jest.spyOn(cgv.canvas.context('canvas'), 'fillText').mockClear();
    const mapText = jest.spyOn(cgv.canvas.context('foreground'), 'fillText').mockClear();

    cgv.batchUpdates(() => {
      oldCaption.remove();
      cgv.addCaptions({name: 'New map caption', position: 'bottom-left'});
      cgv.captions(1).update({position: {lengthPercent: 50, mapOffset: 20}});
      cgv.legend.removeItems(cgv.legend.items(1));
      cgv.legend.addItems({name: 'New legend item'});
      expect(clear).not.toHaveBeenCalled();
      expect(widths).not.toHaveBeenCalled();
    });

    expect(clear).toHaveBeenCalledWith('canvas');
    expect(widths).toHaveBeenCalledTimes(2);
    expect(canvasText.mock.calls.map(([label]) => label)).toEqual(['tRNA', 'rRNA', 'New legend item']);
    expect(mapText.mock.calls.map(([label]) => label)).toContain('New map caption');
    expect(cgv.captions(1).box.height).toBeGreaterThan(0);
  });

  test.each(['apply', 'setMode'])('theme %s draws once without introducing overrides', method => {
    const cgv = createViewer();
    if (method === 'setMode') cgv.theme.apply('classic', {draw: false});
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    const widths = jest.spyOn(Font, 'calculateWidths');
    const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');
    const notifications = jest.fn(() => {
      expect(cgv.theme.customized).toBe(false);
      expect(paint).not.toHaveBeenCalled();
    });
    cgv.on('theme-update.test', notifications);

    const theme = method === 'apply' ? cgv.theme.apply('modern') : cgv.theme.setMode('dark');
    expect(theme).toBe(cgv.theme.current);
    expect(notifications).toHaveBeenCalledTimes(1);
    expect(cgv.theme.overrides).toEqual({legendItems: {}});
    expect(paint).toHaveBeenCalledTimes(1);
    expect(widths).toHaveBeenCalledTimes(2);
    expect(calculation).not.toHaveBeenCalled();
  });

  test('themes honor an outer batch and draw:false while retaining custom colors', () => {
    const cgv = createViewer();
    const paint = jest.spyOn(cgv.layout, 'drawFull');
    const fill = jest.spyOn(cgv.canvas.context('background'), 'fillRect').mockClear();
    const widths = jest.spyOn(Font, 'calculateWidths');
    cgv.batchUpdates(() => {
      cgv.theme.apply('modern');
      cgv.settings.update({backgroundColor: '#ffeedd'});
      cgv.captions(1).update({fontColor: '#123456'});
      cgv.theme.setMode('dark');
    }, {draw: false});
    cgv.theme.setMode('light', {draw: false});

    expect(paint).not.toHaveBeenCalled();
    expect(fill).not.toHaveBeenCalled();
    expect(widths).not.toHaveBeenCalled();
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba('#ffeedd'));
    expect(cgv.captions(1).fontColor.rgbaString).toBe(rgba('#123456'));
    expect(cgv.theme.customized).toBe(true);
    cgv.draw();
    expect(paint).toHaveBeenCalledTimes(1);
    expect(fill).toHaveBeenCalledTimes(2);
    expect(widths).toHaveBeenCalledTimes(2);
  });
});
