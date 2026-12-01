import Viewer from '../src/Viewer';
import CGRange from '../src/CGRange';
import LabelProjection from '../src/labels/LabelProjection';

describe('Segmented linear maps', () => {
  let cgv;
  beforeEach(() => { document.body.innerHTML = '<div id="map"></div>'; });
  afterEach(() => {
    jest.restoreAllMocks();
    if (!cgv) { return; }
    cgv.stopAnimate();
    cgv.selection.detach();
    clearTimeout(cgv.layout._slotTimeoutID);
    cgv.annotation._externalLabels.destroy();
  });

  function create(sequence = {}) {
    cgv = new Viewer('#map', {width: 800, height: 600,
      sequence: {contigs: [{name: 'a', length: 1000}, {name: 'b', length: 2000}, {name: 'c', length: 1000}],
        contigSettings: {gap: 0.4}, ...sequence},
      settings: {format: 'linear', showShading: false, showBorder: false},
      annotation: {labelMethod: 'classic'},
    });
    return cgv;
  }

  function gapPosition(index = 0) {
    const map = cgv.layout.segmentedMap;
    return map.segments[index].stopPosition + map.gapSize / 2;
  }

  function gapPoint(index = 0, offset = 0) {
    return cgv.layout.delegate.pointForDisplayPosition(gapPosition(index), offset);
  }

  function expectNoGapLines(ctx) {
    const events = ['moveTo', 'lineTo'].flatMap(type => ctx[type].mock.calls.map((point, index) =>
      ({type, point, order: ctx[type].mock.invocationCallOrder[index]}))).sort((a, b) => a.order - b.order);
    expect(events.length).toBeGreaterThan(0);
    let previous;
    for (const event of events) {
      if (previous && event.type === 'lineTo') {
        expect(cgv.canvas.bpForPoint({x: (previous[0] + event.point[0]) / 2}, {gap: 'none'})).toBeDefined();
      }
      previous = event.point;
    }
  }

  test('gaps occupy the requested fraction with no outer padding or added bases', () => {
    create();
    const map = cgv.layout.segmentedMap;
    expect(map.gapCount).toBe(2);
    expect(map.gapFraction).toBe(0.2);
    expect(map.gapBp).toBe(500);
    expect(cgv.sequence.length).toBe(4000);
    const left = cgv.canvas.pointForBp(0.5, 0, map.segments[0]);
    const right = cgv.canvas.pointForBp(4000.5, 0, map.segments[2]);
    expect(right.x - left.x).toBeCloseTo(800);
    map.segments.slice(0, -1).forEach((segment, index) => {
      const a = cgv.canvas.pointForBp(segment.stop + 0.5, 0, segment);
      const next = map.segments[index + 1];
      const b = cgv.canvas.pointForBp(next.start - 0.5, 0, next);
      expect(b.x - a.x).toBeCloseTo(80);
    });
    for (const bp of [1, 1000, 1001, 3000, 3001, 4000]) {
      expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(bp))).toBe(bp);
    }
  });

  test('one contig retains legacy geometry while preserving the saved ratio', () => {
    create({contigs: [{length: 1000}], contigSettings: {gap: 1}});
    const positions = [1, 500, 1000].map(bp => cgv.canvas.pointForBp(bp));
    expect(cgv.layout.segmentedMap).toBeUndefined();
    expect(cgv.sequence.toJSON().contigSettings.gap).toBe(1);
    cgv.sequence.contigSettings.update({gap: 0});
    expect([1, 500, 1000].map(bp => cgv.canvas.pointForBp(bp))).toEqual(positions);
  });

  test('zero gaps restore original draw commands and positions', () => {
    create({contigSettings: {gap: 0}});
    const ctx = cgv.canvas.context('map');
    const draw = () => {
      ctx.__clearDrawCalls();
      cgv.canvas.drawElement({start: 990, stop: 1010, centerOffset: 0, width: 10});
      return ctx.__getDrawCalls();
    };
    const before = draw();
    const position = cgv.canvas.pointForBp(1001);
    cgv.sequence.contigSettings.update({gap: 1});
    cgv.sequence.contigSettings.update({gap: 0});
    expect(draw()).toEqual(before);
    expect(cgv.canvas.pointForBp(1001)).toEqual(position);
  });

  test.each(['arc', 'clockwise-arrow', 'counterclockwise-arrow'])('%s feature paths and borders never cross gaps', decoration => {
    create();
    const ctx = cgv.canvas.context('map');
    for (const [start, stop] of [[990, 1010], [3990, 10], [1000, 1000], [1001, 1001]]) {
      ctx.moveTo.mockClear();
      ctx.lineTo.mockClear();
      cgv.canvas.drawElement({start, stop, centerOffset: 0, width: 10, decoration,
        showBorder: true, showShading: true, selected: true, minArcLength: 100});
      expectNoGapLines(ctx);
    }
  });

  test.each(['contour', 'legacy', 'bar'])('%s plot paths end at contig boundaries', renderer => {
    create();
    cgv.settings.plotRenderer = renderer === 'bar' ? 'legacy' : renderer;
    const plot = cgv.addPlots({type: renderer === 'bar' ? 'bar' : 'line', positions: [1, 999, 1001, 1003, 2999, 3001, 3999],
      scores: [0.5, 1, -1, 0.2, 0.8, -0.5, 0.6], baseline: 0, axisMin: -1, axisMax: 1})[0];
    const ctx = cgv.canvas.context('map');
    ctx.moveTo.mockClear();
    ctx.lineTo.mockClear();
    plot.draw(cgv.canvas, 50, 20, false, new CGRange(cgv.sequence.mapContig, 1, 4000));
    expectNoGapLines(ctx);
  });

  test('gap hover and marquee start do not select sequence content', () => {
    create();
    cgv.addFeatures({name: 'boundary', start: 999, stop: 1002, source: 'test'});
    cgv.addTracks({dataType: 'feature', dataMethod: 'source', dataKeys: 'test'});
    for (const index of [0, 1]) {
      const point = gapPoint(index);
      const event = cgv.eventMonitor._createEvent({offsetX: point.x, offsetY: point.y, shiftKey: true});
      expect(event.bp).toBeUndefined();
      expect(event.inGap).toBe(true);
      expect(event.elementType).toBeUndefined();
      expect(cgv.selection.canStartMarquee(event)).toBe(false);
      expect(cgv.canvas.bpForPoint(point)).toBe(cgv.layout.segmentedMap.segments[index].stop);
    }
  });

  test('a viewport entirely inside a gap has no sequence range or center line', () => {
    create();
    const position = gapPosition();
    cgv.zoomFactor = 30;
    const domains = cgv.layout.domainsFor(1000, 30, 0, position);
    cgv.scale.x.domain(domains.slice(0, 2));
    cgv.scale.y.domain(domains.slice(2));
    expect(cgv.canvas.visibleRangeForCenterOffset(0)).toBeUndefined();
    const ctx = cgv.canvas.context('foreground');
    ctx.lineTo.mockClear();
    cgv.layout.delegate.drawCenterLine();
    expect(ctx.lineTo).not.toHaveBeenCalled();
    expect(Number.isFinite(cgv.bp)).toBe(true);
  });

  test('zoom anchors and panning preserve display positions in gaps', () => {
    create();
    const point = gapPoint();
    const position = cgv.layout.delegate.displayPositionForPoint(point);
    cgv.layout.zoom(5, cgv.canvas.bpForPoint(point), position);
    const zoomed = cgv.layout.delegate.pointForDisplayPosition(position);
    expect(zoomed.x).toBeCloseTo(point.x);
    expect(zoomed.y).toBeCloseTo(point.y);
    cgv.layout.translate(25, -18);
    const panned = cgv.layout.delegate.pointForDisplayPosition(position);
    expect(panned.x).toBeCloseTo(point.x + 25);
    expect(panned.y).toBeCloseTo(point.y - 18);
    expect(cgv.canvas.bpForPoint(panned, {gap: 'none'})).toBeUndefined();
  });

  test('range navigation fits and centers the display span including its gap', () => {
    create();
    const zoom = jest.spyOn(cgv, 'zoomTo').mockImplementation(() => {});
    cgv.moveTo(990, 1010, {duration: 0});
    const [bp, factor, options] = zoom.mock.calls[0];
    const map = cgv.layout.segmentedMap;
    const a = map.positionForBp(990), b = map.positionForBp(1010);
    expect(factor * (b - a)).toBeCloseTo(1);
    expect(options._centerPosition).toBeCloseTo((a + b) / 2);
    const before = cgv.scale.bp.range();
    const props = cgv._moveProps(bp, factor, 0, options._centerPosition);
    expect((props.endProps.domainX0 + props.endProps.domainX1) / 2)
      .toBeCloseTo(((a + b) / 2 - 0.5) * cgv.width * factor);
    expect(cgv.scale.bp.range()).toEqual(before);
  });

  test('inline and adaptive label intervals are split at linear gaps', () => {
    create();
    const feature = cgv.addFeatures({name: 'boundary label', start: 900, stop: 1100})[0];
    const intervals = cgv.annotation._featureLabelRenderer._visibleSegments(feature, new CGRange(cgv.sequence.mapContig, 1, 4000));
    expect(intervals.map(segment => [segment.start, segment.stop])).toEqual([[900, 1000], [1001, 1100]]);
    const projection = new LabelProjection(cgv.annotation);
    const candidates = projection._candidates([feature.label], projection._map(50));
    expect(candidates[0].ranges).toHaveLength(2);
    for (const [start, stop] of candidates[0].ranges) {
      expect(cgv.canvas.bpForPoint({x: (start + stop) / 2}, {gap: 'none'})).toBeDefined();
    }
  });

  test('visibility, membership, resize and JSON loading keep the single setting', () => {
    create();
    cgv.sequence.updateContigs([cgv.contigs('a'), cgv.contigs('c')], {visible: false});
    expect(cgv.layout.segmentedMap).toBeUndefined();
    expect(cgv.sequence.contigSettings.gap).toBe(0.4);
    cgv.sequence.addContigs({name: 'd', length: 1000});
    expect(cgv.layout.segmentedMap.gapCount).toBe(1);
    const gapBp = cgv.layout.segmentedMap.gapBp;
    cgv.resize(1600, 900);
    expect(cgv.layout.segmentedMap.gapBp).toBe(gapBp);
    expect(cgv.canvas.bpForPoint(gapPoint(), {gap: 'none'})).toBeUndefined();
    const saved = cgv.io.toJSON();
    cgv.io.loadJSON(saved);
    expect(cgv.sequence.contigSettings.gap).toBe(0.4);
    expect(cgv.layout.segmentedMap.gapBp).toBe(gapBp);
    expect(cgv.sequence.length).toBe(3000);
  });
});
