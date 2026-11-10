import Viewer from '../src/Viewer';
import CGRange from '../src/CGRange';
import LabelProjection from '../src/labels/LabelProjection';

describe('Segmented circular maps', () => {
  let cgv;

  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>';
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (!cgv) { return; }
    cgv.stopAnimate();
    cgv.selection.detach();
    clearTimeout(cgv.layout._slotTimeoutID);
    cgv.annotation._externalLabels.destroy();
  });

  function create(sequence = {}, options = {}) {
    cgv = new Viewer('#map', {
      width: 800, height: 600,
      sequence: {contigs: [{name: 'a', length: 1000}, {name: 'b', length: 2000}], contigSettings: {gap: 2 / 9}, ...sequence},
      settings: {showShading: false, showBorder: false},
      annotation: {labelMethod: 'classic'},
      ...options,
    });
    return cgv;
  }

  function gapPoint(index = 0, radius = cgv.backbone.adjustedCenterOffset, fraction = 0.5) {
    const mapping = cgv.layout.circularMap;
    return cgv.layout.delegate.pointForAngle(mapping.segments[index].stopAngle + mapping.gap * fraction, radius);
  }

  function expectSequenceArcs(ctx) {
    const arcs = ctx.arc.mock.calls;
    expect(arcs.length).toBeGreaterThan(0);
    for (const [, , radius, start, stop] of arcs) {
      expect(Number.isFinite(radius)).toBe(true);
      expect(cgv.layout.circularMap.segments.some(segment =>
        Math.min(start, stop) >= segment.startAngle - 1e-9 &&
        Math.max(start, stop) <= segment.stopAngle + 1e-9)).toBe(true);
    }
  }

  test.each([{length: 1000}, {contigs: [{length: 1}]}, {contigs: [{length: 1000}, {length: 1000}]}])(
    'supports one contig, a single base and equal contigs: %j', sequence => {
      if (sequence.length) { sequence = {contigs: [{length: sequence.length}]}; }
      create(sequence);
      const length = cgv.contigs().reduce((sum, contig) => sum + contig.length, 0);
      expect(cgv.sequence.length).toBe(length);
      expect(cgv.sequence.mapContig.length).toBe(length);
      expect(cgv.layout.circularMap.segments).toHaveLength(cgv.contigs().length);
      expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(1))).toBe(1);
      expect(cgv.canvas.bpForPoint(gapPoint(), {gap: 'none'})).toBeUndefined();
    });

  test('keeps contig-local feature coordinates, offsets and biological ranges', () => {
    create();
    const feature = cgv.addFeatures({contig: 'b', start: 1, stop: 100, name: 'boundary'})[0];
    expect(feature.mapStart).toBe(1001);
    expect(feature.mapStop).toBe(1100);
    expect(feature.length).toBe(100);
    expect(cgv.sequence.bpForContig(cgv.contigs('b'), 1)).toBe(1001);
    expect(cgv.contigs('b').lengthOffset).toBe(1000);
    expect(cgv.sequence.lengthOfRange(2990, 10)).toBe(20);
    cgv.sequence.moveContig(1, 0);
    expect(feature.mapStart).toBe(1);
    expect(cgv.sequence.length).toBe(3000);
    expect(cgv.layout.circularMap.segments[0].stop).toBe(2000);
  });

  test('rebuilds the transformation after hiding, adding and removing contigs', () => {
    create();
    cgv.contigs('a').update({visible: false});
    expect(cgv.sequence.length).toBe(2000);
    expect(cgv.layout.circularMap.segments).toHaveLength(1);
    expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(1))).toBe(1);
    const added = cgv.sequence.addContigs({name: 'c', length: 500})[0];
    expect(cgv.layout.circularMap.segments.map(segment => segment.stop)).toEqual([2000, 2500]);
    cgv.sequence.removeContigs(added);
    expect(cgv.layout.circularMap.length).toBe(2000);
  });

  test('coordinate lookup skips consecutive hidden contigs', () => {
    create({contigs: [{name: 'a', length: 100}, {name: 'b', length: 200}, {name: 'c', length: 300}]});
    cgv.sequence.updateContigs([cgv.contigs('a'), cgv.contigs('b')], {visible: false});
    expect(cgv.sequence.contigForBp(1)).toBe(cgv.contigs('c'));
    expect(cgv.sequence.contigForBp(300)).toBe(cgv.contigs('c'));
    expect(cgv.layout.circularMap.segments).toHaveLength(1);
  });

  test('defaults and zero gaps retain the original scale and draw commands', () => {
    create({contigSettings: {gap: 0}});
    const ctx = cgv.canvas.context('map');
    ctx.__clearDrawCalls();
    cgv.canvas.drawElement({start: 990, stop: 1010, centerOffset: 100, width: 10});
    const original = ctx.__getDrawCalls();
    const positions = [1, 1000, 1001, 3000].map(bp => cgv.canvas.pointForBp(bp));
    expect(cgv.layout.circularMap).toBeUndefined();
    expect(cgv.sequence.toJSON()).not.toHaveProperty('contigSettings.gap');
    expect(cgv.sequence.toJSON({includeDefaults: true}).contigSettings.gap).toBe(0);
    cgv.sequence.contigSettings.update({gap: 0.1});
    cgv.sequence.contigSettings.update({gap: 0});
    ctx.__clearDrawCalls();
    cgv.canvas.drawElement({start: 990, stop: 1010, centerOffset: 100, width: 10});
    expect(ctx.__getDrawCalls()).toEqual(original);
    expect([1, 1000, 1001, 3000].map(bp => cgv.canvas.pointForBp(bp))).toEqual(positions);
    cgv.io.loadJSON({cgview: {version: '1.8.0', sequence: {length: 3000}}});
    expect(cgv.sequence.contigSettings.gap).toBe(0);
    expect(cgv.scale.bp(1001)).toBeCloseTo(-Math.PI / 2 + 1000 * 2 * Math.PI / 3000);
  });

  test('reads and writes contig display options only under sequence.contigSettings', () => {
    create();
    cgv.io.loadJSON({cgview: {version: '1.9.0',
      sequence: {length: 3000, contigGap: 0.5, contigEdgeColor: 'red', contigEdgeThickness: 5,
        contigSettings: {showNames: true, font: 'serif,italic,16', labelOrientation: 'diagonal', labelPosition: 'above'}},
      settings: {showContigLines: true, showContigLabels: true}}});
    const settings = cgv.sequence.contigSettings;
    expect(settings.toJSON({includeDefaults: true})).toEqual({
      gap: 0, showEdges: false, edgeColor: null, edgeThickness: null, showLabels: false,
      labelFont: 'sans-serif,bold,12', labelOrientation: 'curved', labelPosition: 'inside',
    });
    settings.update({gap: 0.2, showEdges: true, edgeColor: 'red', edgeThickness: 0, showLabels: true});
    settings.update({edgeColor: null});
    const saved = cgv.io.toJSON().cgview;
    expect(saved.sequence.contigSettings).toEqual({gap: 0.2, showEdges: true, edgeThickness: 0, showLabels: true});
    for (const key of ['contigGap', 'contigEdgeColor', 'contigEdgeThickness']) {
      expect(saved.sequence).not.toHaveProperty(key);
      expect(cgv.sequence).not.toHaveProperty(key);
    }
    for (const key of ['showContigLines', 'showContigLabels']) {
      expect(saved.settings).not.toHaveProperty(key);
      expect(cgv.settings).not.toHaveProperty(key);
    }
    cgv.io.loadJSON({cgview: saved});
    expect(cgv.sequence.contigSettings.toJSON()).toEqual(saved.sequence.contigSettings);
  });

  test('one saved ratio applies to both layouts and survives format switches', () => {
    create({contigSettings: {gap: 0.2}});
    expect(cgv.layout.circularMap.gapFraction).toBeCloseTo(0.1);
    cgv.format = 'linear';
    expect(cgv.layout.circularMap).toBeUndefined();
    expect(cgv.layout.segmentedMap.gapFraction).toBeCloseTo(0.1);
    expect(cgv.layout.segmentedMap.gapCount).toBe(1);
    expect(cgv.sequence.contigSettings.gap).toBe(0.2);
    cgv.format = 'circular';
    expect(cgv.layout.circularMap.gapCount).toBe(2);
    expect(cgv.sequence.contigSettings.gap).toBe(0.2);
  });

  test('serializes the requested setting and rejects invalid values', () => {
    create({contigSettings: {gap: 1}});
    expect(cgv.layout.circularMap.gap).toBeCloseTo(Math.PI / 2);
    const saved = cgv.io.toJSON();
    expect(saved.cgview.sequence.contigSettings.gap).toBe(1);
    cgv.io.loadJSON(saved);
    expect(cgv.sequence.contigSettings.gap).toBe(1);
    expect(cgv.sequence.length).toBe(3000);
    for (const invalid of [-1, 1.001, 2, NaN, Infinity, '0.5', null]) {
      cgv.sequence.contigSettings.update({gap: invalid});
      expect(cgv.sequence.contigSettings.gap).toBe(1);
    }
    expect(cgv.canvas.bpForPoint(gapPoint(), {gap: 'none'})).toBeUndefined();
  });

  test.each(['arc', 'clockwise-arrow', 'counterclockwise-arrow'])('%s geometry splits at contig boundaries and the origin', decoration => {
    create();
    const ctx = cgv.canvas.context('map');
    for (const [start, stop] of [[990, 1010], [2990, 10], [1000, 1000], [1001, 1001]]) {
      ctx.arc.mockClear();
      ctx.lineTo.mockClear();
      cgv.canvas.drawElement({start, stop, centerOffset: 100, width: 10, decoration,
        showBorder: true, showShading: true, selected: true, minArcLength: 100});
      if (ctx.arc.mock.calls.length) { expectSequenceArcs(ctx); }
      else { expect(ctx.lineTo.mock.calls.length).toBeGreaterThan(0); }
      // Arrow points and border connections must also avoid gap interiors.
      for (const [x, y] of ctx.lineTo.mock.calls) {
        expect(cgv.canvas.bpForPoint({x, y}, {gap: 'none'})).toBeDefined();
      }
    }
  });

  test('feature drawing and backbone, slot, divider and highlight paths use the same geometry', () => {
    create();
    cgv.addFeatures({name: 'across boundary', start: 990, stop: 1010, source: 'test'});
    cgv.addTracks({dataType: 'feature', dataMethod: 'source', dataKeys: 'test'});
    cgv.slots().forEach(slot => slot.draw(cgv.canvas, false));
    const ctx = cgv.canvas.context('map');
    ctx.arc.mockClear();
    cgv.backbone.draw(false);
    cgv.features(1).draw('map', 100, 10, new CGRange(cgv.sequence.mapContig, 1, 3000));
    cgv.dividers.draw();
    expectSequenceArcs(ctx);
    const ui = cgv.canvas.context('ui');
    ui.arc.mockClear();
    cgv.features(1).highlight();
    expectSequenceArcs(ui);
  });

  test.each(['contour', 'legacy'])('%s plots close each contig separately without sampling across a gap', renderer => {
    create();
    cgv.settings.plotRenderer = renderer;
    const plot = cgv.addPlots({positions: [1, 999, 1001, 1003, 2999], scores: [0.5, 1, -1, 0.2, 0.8],
      baseline: 0, axisMin: -1, axisMax: 1})[0];
    const ctx = cgv.canvas.context('map');
    const fills = jest.spyOn(plot._renderer, '_drawPlotFill');
    const steps = jest.spyOn(plot, '_drawPath');
    ctx.arc.mockClear();
    plot.draw(cgv.canvas, 100, 20, false, new CGRange(cgv.sequence.mapContig, 990, 1010));
    expectSequenceArcs(ctx);
    if (renderer === 'contour') {
      const geometries = fills.mock.calls.map(call => call[2]);
      expect(geometries.length).toBeGreaterThanOrEqual(2);
      for (const geometry of geometries) {
        expect(geometry.samples.every(sample => sample.bp >= geometry.start && sample.bp <= geometry.stop)).toBe(true);
        expect(geometry.start <= 1000 ? geometry.stop <= 1000.5 : geometry.start >= 1000.5).toBe(true);
      }
    } else {
      expect(steps).toHaveBeenCalled();
      expect(steps.mock.calls.map(call => [call[4].start, call[4].stop])).toContainEqual([1001, 1010]);
    }
  });

  test.each(['line', 'bar'])('%s plots occupy the cell of a one-base contig', type => {
    create({contigs: [{length: 1}, {length: 1}], contigSettings: {gap: 2 / 9}});
    const plot = cgv.addPlots({type, positions: [1, 2], scores: [0.8, -0.7], baseline: 0, axisMin: -1, axisMax: 1})[0];
    const ctx = cgv.canvas.context('map');
    ctx.arc.mockClear();
    plot.draw(cgv.canvas, 100, 20, false, new CGRange(cgv.sequence.mapContig, 1, 2));
    expectSequenceArcs(ctx);
    for (const segment of cgv.layout.circularMap.segments) {
      expect(ctx.arc.mock.calls.some(([, , , start, stop]) =>
        Math.abs(Math.abs(stop - start) - (segment.stopAngle - segment.startAngle)) < 1e-9)).toBe(true);
    }
  });

  test.each(['contour', 'legacy'])('%s plots split a wrapped origin range', renderer => {
    create();
    cgv.settings.plotRenderer = renderer;
    const plot = cgv.addPlots({positions: [1, 4, 2995, 2999], scores: [1, 0.5, 0.9, -1], baseline: 0, axisMin: -1, axisMax: 1})[0];
    const ctx = cgv.canvas.context('map');
    ctx.arc.mockClear();
    plot.draw(cgv.canvas, 100, 20, false, new CGRange(cgv.sequence.mapContig, 2990, 10));
    expectSequenceArcs(ctx);
  });

  test('gap hits report no feature, plot, contig or translation, and cannot start selection', () => {
    create();
    cgv.addFeatures({name: 'boundary', start: 999, stop: 1002, source: 'test'});
    cgv.addTracks({dataType: 'feature', dataMethod: 'source', dataKeys: 'test'});
    for (const index of [0, 1]) {
      const point = gapPoint(index);
      const event = cgv.eventMonitor._createEvent({offsetX: point.x, offsetY: point.y, button: 0, shiftKey: true});
      expect(event.bp).toBeUndefined();
      expect(event.inGap).toBe(true);
      expect(event.elementType).toBeUndefined();
      expect(cgv.selection.canStartMarquee(event)).toBe(false);
      expect(cgv.canvas.bpForPoint(point)).toBe(cgv.layout.circularMap.segments[index].stop);
    }
    const point = cgv.canvas.pointForBp(1000);
    expect(cgv.eventMonitor._createEvent({offsetX: point.x, offsetY: point.y}).inGap).toBe(false);
  });

  test('plot slots have no gap hit and overlays remain interactive there', () => {
    create();
    cgv.addPlots({source: 'plot', positions: [1], scores: [0.5]});
    cgv.addTracks({position: 'inside', dataType: 'plot', dataMethod: 'source', dataKeys: 'plot'});
    const slot = cgv.slots(1);
    expect(Number.isFinite(slot.centerOffset)).toBe(true);
    slot.draw(cgv.canvas, false);
    const point = gapPoint(0, slot.centerOffset);
    expect(cgv.eventMonitor._createEvent({offsetX: point.x, offsetY: point.y}).elementType).toBeUndefined();
    const caption = cgv.addCaptions({name: 'Overlay'})[0];
    jest.spyOn(caption.box, 'containsPt').mockReturnValue(true);
    const event = cgv.eventMonitor._createEvent({offsetX: point.x, offsetY: point.y});
    expect(event.inGap).toBe(true);
    expect(event.element).toBe(caption);
    expect(event.elementType).toBe('caption');
  });

  test('gap-only viewports have no visible sequence and no center-line indicator', () => {
    create();
    cgv.zoomFactor = 50;
    const angle = cgv.layout.circularMap.segments[0].stopAngle + cgv.layout.circularMap.gap / 2;
    const domains = cgv.layout.domainsFor(1000, cgv.zoomFactor, 0, angle);
    cgv.scale.x.domain(domains.slice(0, 2));
    cgv.scale.y.domain(domains.slice(2));
    expect(cgv.canvas.visibleRangeForCenterOffset(cgv.backbone.adjustedCenterOffset)).toBeUndefined();
    const ray = jest.spyOn(cgv.canvas, 'radiantLine');
    cgv.layout.delegate.drawCenterLine();
    expect(ray).not.toHaveBeenCalled();
    expect(Number.isFinite(cgv.bp)).toBe(true);
  });

  test('visible range envelopes include every on-screen base around all gaps', () => {
    create({contigs: [{length: 3}, {length: 37}, {length: 1200}, {length: 1760}], contigSettings: {gap: 2 / 3}});
    for (const zoom of [1, 2, 5, 20]) {
      cgv.zoomFactor = zoom;
      for (const segment of cgv.layout.circularMap.segments) {
        for (const fraction of [0, 0.5, 1]) {
          const angle = segment.stopAngle + cgv.layout.circularMap.gap * fraction;
          const domains = cgv.layout.domainsFor(segment.stop, zoom, 0, angle);
          cgv.scale.x.domain(domains.slice(0, 2));
          cgv.scale.y.domain(domains.slice(2));
          const radius = cgv.backbone.adjustedCenterOffset;
          const range = cgv.canvas.visibleRangeForCenterOffset(radius);
          for (let bp = 1; bp <= 3000; bp += 13) {
            const point = cgv.canvas.pointForBp(bp, radius);
            if (point.x >= 0 && point.x <= cgv.width && point.y >= 0 && point.y <= cgv.height) {
              expect(range).toBeDefined();
              expect(range.containsMapBp(bp)).toBe(true);
            }
          }
        }
      }
    }
  });

  test('zooming on a gap preserves its display anchor and panning preserves inverse coordinates', () => {
    create();
    const point = gapPoint();
    const angle = cgv.layout.delegate.angleForPoint(point);
    cgv.layout.zoom(5, cgv.canvas.bpForPoint(point), angle);
    const after = cgv.layout.delegate.pointForAngle(angle);
    expect(after.x).toBeCloseTo(point.x);
    expect(after.y).toBeCloseTo(point.y);
    cgv.layout.translate(25, -18);
    const panned = cgv.layout.delegate.pointForAngle(angle);
    expect(panned.x).toBeCloseTo(point.x + 25);
    expect(panned.y).toBeCloseTo(point.y - 18);
    expect(cgv.canvas.bpForPoint(panned, {gap: 'none'})).toBeUndefined();
    for (const bp of [1, 1000, 1001, 3000]) {
      expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(bp))).toBe(bp);
    }
  });

  test('animated movement interpolates across the gap in angular space', () => {
    create();
    cgv.zoomFactor = 5;
    const domains = cgv.layout.domainsFor(1000, 5);
    cgv.scale.x.domain(domains.slice(0, 2));
    cgv.scale.y.domain(domains.slice(2));
    const {startProps, endProps} = cgv._moveProps(1001, 5);
    const angle = (startProps.angle + endProps.angle) / 2;
    expect(cgv.layout.circularMap.bpForAngle(angle, {gap: 'none'})).toBeUndefined();
    expect(endProps.angle - startProps.angle).toBeCloseTo(cgv.layout.circularMap.gap + cgv.layout.circularMap.radiansPerBp);
    expect(cgv.layout.domainsFor(1000.5, 5, 0, angle).every(Number.isFinite)).toBe(true);
  });

  test('moveTo a range reserves gap angles when fitting and centering the range', () => {
    create();
    const zoom = jest.spyOn(cgv, 'zoomTo').mockImplementation(() => {});
    cgv.moveTo(990, 1010, {duration: 0});
    const [bp, zoomFactor, options] = zoom.mock.calls[0];
    const a = cgv.scale.bp(990);
    const b = cgv.scale.bp(1010);
    expect(zoomFactor * cgv.backbone.centerOffset * (b - a)).toBeCloseTo(cgv.width);
    expect(options._centerAngle).toBeCloseTo((a + b) / 2);
    const props = cgv._moveProps(bp, zoomFactor, 0, options._centerAngle);
    const radius = cgv.backbone.centerOffset * zoomFactor;
    expect((props.endProps.domainX0 + props.endProps.domainX1) / 2).toBeCloseTo(radius * Math.cos(options._centerAngle));
  });

  test('selection marquee paths also split at contig boundaries', () => {
    create();
    cgv.selection._marquee = {startBp: 990, stopBp: 1010, stopBpUnwrapped: 1010};
    const ctx = cgv.canvas.context('ui');
    ctx.arc.mockClear();
    cgv.selection.drawMarquee();
    expectSequenceArcs(ctx);
  });

  test('ruler ticks project onto valid sequence positions', () => {
    create();
    const ray = jest.spyOn(cgv.canvas, 'radiantLine');
    cgv.ruler.draw(80, 120);
    expect(ray).toHaveBeenCalled();
    for (const [, bp, radius] of ray.mock.calls) {
      expect(bp).toBeGreaterThanOrEqual(1);
      expect(bp).toBeLessThanOrEqual(cgv.sequence.length);
      expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(bp, radius), {gap: 'none'})).toBe(bp);
    }
  });

  test('Safari polylines use segment angles and stay out of gaps', () => {
    create({}, {useSafariArcWorkaround: true});
    const ctx = cgv.canvas.context('map');
    ctx.arc.mockClear();
    ctx.lineTo.mockClear();
    cgv.canvas.drawElement({start: 900, stop: 1100, centerOffset: 10000, width: 10, showBorder: true});
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(ctx.lineTo.mock.calls.length).toBeGreaterThan(4);
    for (const [x, y] of ctx.lineTo.mock.calls) {
      expect(cgv.canvas.bpForPoint({x, y}, {gap: 'none'})).toBeDefined();
    }
  });

  test('inline and adaptive label candidates cannot bridge a contig gap', () => {
    create();
    const feature = cgv.addFeatures({name: 'boundary label', start: 900, stop: 1100})[0];
    const inline = cgv.annotation._featureLabelRenderer._visibleSegments(feature, new CGRange(cgv.sequence.mapContig, 1, 3000));
    expect(inline.map(segment => [segment.start, segment.stop])).toEqual([[900, 1000], [1001, 1100]]);
    const projection = new LabelProjection(cgv.annotation);
    const map = projection._map(100);
    const candidates = projection._candidates([feature.label], map);
    expect(candidates).toHaveLength(1);
    expect(candidates[0].ranges).toHaveLength(2);
    for (const [start, stop] of candidates[0].ranges) {
      expect(cgv.layout.circularMap.bpForAngle((start + stop) / 2, {gap: 'none'})).toBeDefined();
    }
  });

  test('resizing keeps angular coordinates and inverse conversions aligned', () => {
    create();
    const angle = cgv.scale.bp(1001);
    cgv.resize(1600, 1200);
    expect(cgv.scale.bp(1001)).toBe(angle);
    expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(1001))).toBe(1001);
    expect(cgv.canvas.bpForPoint(gapPoint(), {gap: 'none'})).toBeUndefined();
  });
});
