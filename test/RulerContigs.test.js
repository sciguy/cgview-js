import Viewer from '../src/Viewer';
import CGRange from '../src/CGRange';

describe.each(['circular', 'linear'])('Contig ruler on %s maps', format => {
  let cgv;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div>';
  });

  afterEach(() => {
    cgv?.stopAnimate();
    cgv?.selection.detach();
    cgv?.annotation._externalLabels.destroy();
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function create({sequence = {}, ruler = {}} = {}) {
    cgv = new Viewer('#map', {
      width: 800, height: 600,
      settings: {format},
      sequence: {contigSettings: {gap: 0.4}, contigs: [
        {name: 'a', length: 1203}, {name: 'b', length: 797}, {name: 'c', length: 2000},
      ], ...sequence},
      ruler: {coordinateSystem: 'contig', ...ruler},
    });
  }

  function draw() {
    cgv.ruler.draw(120, 160, 'foreground');
  }

  function visibleRange(start, stop) {
    cgv._zoomFactor = 10;
    jest.spyOn(cgv.canvas, 'visibleRangeForCenterOffset').mockReturnValue(
      start == null ? undefined : new CGRange(cgv.sequence.mapContig, start, stop));
  }

  test('uses the reference unit for local numbering, including a wrapped publication view', () => {
    create();
    cgv.figure.apply({widthMm: 183, heightMm: 160, layout: {}});
    visibleRange(3900, 100);
    draw();
    expect(cgv.ruler._unitLabel.text).toBe('Position (kb)');
    expect(cgv.ruler.majorTicks).toEqual([3900, 3950, 4000, 50, 100]);
    expect(cgv.ruler.majorTicks.map(bp => cgv.ruler._labelForTick(bp))).toEqual(['1.9', '1.95', '2', '0.05', '0.1']);
  });

  test('defaults to map coordinates and persists the selected system through JSON', () => {
    create({ruler: {coordinateSystem: undefined}});
    expect(cgv.ruler.coordinateSystem).toBe('map');
    const listener = jest.fn();
    cgv.on('ruler-update.coordinates', listener);
    cgv.ruler.update({coordinateSystem: 'contig'});
    expect(listener).toHaveBeenCalledWith({attributes: {coordinateSystem: 'contig'}});
    const saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    expect(saved.cgview.ruler.coordinateSystem).toBe('contig');
    cgv.io.loadJSON(saved);
    expect(cgv.ruler.coordinateSystem).toBe('contig');
    cgv.format = format === 'circular' ? 'linear' : 'circular';
    draw();
    expect(cgv.ruler._labelForTick(1703)).toBe('0.5k');
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    cgv.ruler.update({coordinateSystem: 'chromosome'});
    expect(cgv.ruler.coordinateSystem).toBe('contig');
    expect(error).toHaveBeenCalledTimes(1);
    delete saved.cgview.ruler.coordinateSystem;
    cgv.io.loadJSON(saved);
    expect(cgv.ruler.coordinateSystem).toBe('map');
    expect(cgv.ruler.toJSON({includeDefaults: true}).coordinateSystem).toBe('map');
  });

  test.each([0, 0.4])('restarts major and minor ticks at each contig with gap=%s', gap => {
    create({sequence: {contigSettings: {gap}}});
    const label = jest.spyOn(cgv.ruler, 'drawLabel').mockImplementation(() => {});
    const ray = jest.spyOn(cgv.canvas, 'radiantLine');
    draw();
    expect(cgv.ruler.majorTickStep).toBe(500);
    expect(cgv.ruler.majorTicks).toEqual([500, 1000, 1703, 2500, 3000, 3500, 4000]);
    expect(label.mock.calls.map(([bp, text]) => [bp, text])).toEqual([
      [500, '0.5k'], [1000, '1.0k'], [1703, '0.5k'],
      [2500, '0.5k'], [3000, '1.0k'], [3500, '1.5k'], [4000, '2.0k'],
    ]);
    expect(cgv.ruler.minorTickStep).toBe(100);
    expect(cgv.ruler.minorTicks).toContain(1303);
    expect(cgv.ruler.minorTicks).not.toContain(1300);
    const origins = ray.mock.calls.filter(call => call[4] === cgv.ruler.tickWidth * 2);
    expect(origins.map(call => call[1])).toEqual([1, 1204, 2001, 1, 1204, 2001]);
    for (const [, bp, radius] of ray.mock.calls) {
      expect(Number.isInteger(bp)).toBe(true);
      expect(bp).toBeGreaterThanOrEqual(1);
      expect(bp).toBeLessThanOrEqual(cgv.sequence.length);
      expect(cgv.canvas.bpForPoint(cgv.canvas.pointForBp(bp, radius), {gap: 'none'})).toBe(bp);
    }
  });

  test('updates offsets after contigs are hidden, reordered, reversed, added or removed', () => {
    create();
    cgv.sequence.moveContig(2, 0);
    cgv.contigs('b').update({visible: false});
    cgv.contigs('a').update({orientation: '-'});
    draw();
    expect(cgv.ruler.majorTicks).toEqual([500, 1000, 1500, 2000, 2500, 3000]);
    expect(cgv.ruler._labelForTick(2500)).toBe('0.5k');
    expect([...cgv.ruler._contigOrigins]).toEqual([1, 2001]);
    cgv.sequence.addContigs({name: 'd', length: 800});
    draw();
    expect(cgv.ruler.majorTicks).toContain(3703);
    expect(cgv.ruler._labelForTick(3703)).toBe('0.5k');
    cgv.sequence.removeContigs(cgv.contigs('a'));
    draw();
    expect(cgv.ruler.majorTicks).toContain(2400);
    expect(cgv.ruler._labelForTick(2400)).toBe('0.4k');
    cgv.sequence.updateContigs(cgv.contigs(), {visible: false});
    draw();
    expect(cgv.ruler.majorTicks).toEqual([]);
    expect(cgv.ruler.minorTicks).toEqual([]);
    expect([...cgv.ruler._contigOrigins]).toEqual([]);
  });

  test('limits zoomed ticks to the visible contig ranges on either side of a boundary', () => {
    create();
    visibleRange(1170, 1390);
    const label = jest.spyOn(cgv.ruler, 'drawLabel').mockImplementation(() => {});
    draw();
    expect(cgv.ruler.majorTicks).toEqual([1200, 1253, 1303, 1353]);
    expect(label.mock.calls.map(([bp, text]) => [bp, text])).toEqual([
      [1200, '1,200'], [1253, '50'], [1303, '100'], [1353, '150'],
    ]);
    expect([...cgv.ruler._contigOrigins]).toEqual([1204]);
    expect(cgv.ruler.minorTicks.every(bp => bp >= 1170 && bp <= 1390)).toBe(true);
  });

  test('handles wrapping visible ranges without duplicate ticks or map-unit labels', () => {
    create();
    visibleRange(3900, 100);
    draw();
    expect(cgv.ruler.majorTicks).toEqual([3900, 3950, 4000, 50, 100]);
    expect(cgv.ruler._labelForTick(3900)).toBe('1,900');
    expect(cgv.ruler._labelForTick(50)).toBe('50');
    const ticks = [...cgv.ruler.majorTicks, ...cgv.ruler.minorTicks];
    expect(new Set(ticks).size).toBe(ticks.length);
    expect(ticks.every(bp => bp >= 3900 || bp <= 100)).toBe(true);
  });

  test('draws no ruler ticks when neither side has visible sequence', () => {
    create();
    visibleRange();
    const ray = jest.spyOn(cgv.canvas, 'radiantLine');
    draw();
    expect(cgv.ruler.majorTicks).toEqual([]);
    expect(cgv.ruler.minorTicks).toEqual([]);
    expect(ray).not.toHaveBeenCalled();
  });

  test('handles a single-base view and a single-base contig without fractional ticks', () => {
    create();
    visibleRange(1210, 1210);
    const label = jest.spyOn(cgv.ruler, 'drawLabel').mockImplementation(() => {});
    draw();
    expect(cgv.ruler.majorTicks).toEqual([1210]);
    expect(label).toHaveBeenCalledWith(1210, '7', expect.any(Number), 'inner', 'foreground');
    cgv.io.loadJSON({cgview: {version: '1.9.0', settings: {format}, sequence: {length: 1, contigSettings: {gap: 1}},
      ruler: {coordinateSystem: 'contig'}}});
    cgv._zoomFactor = 1;
    draw();
    expect(cgv.ruler.majorTicks).toEqual([1]);
    expect(cgv.ruler.minorTicks).toEqual([]);
    expect(cgv.ruler._labelForTick(1)).toBe('1');
  });

  test.each(['inside', 'outside', 'both', 'none'])('retains %s label placement with local coordinates', labelPosition => {
    create({ruler: {labelPosition}});
    const label = jest.spyOn(cgv.ruler, 'drawLabel').mockImplementation(() => {});
    draw();
    const sides = label.mock.calls.filter(call => call[0] === 1703).map(call => call[3]);
    expect(sides).toEqual({inside: ['inner'], outside: ['outer'], both: ['inner', 'outer'], none: []}[labelPosition]);
    for (const call of label.mock.calls.filter(call => call[0] === 1703)) { expect(call[1]).toBe('0.5k'); }
  });

  test('restores the original map tick positions and labels when switched back', () => {
    create({ruler: {coordinateSystem: 'map'}});
    draw();
    const before = {major: cgv.ruler.majorTicks, minor: cgv.ruler.minorTicks,
      labels: cgv.ruler.majorTicks.map(bp => cgv.ruler._labelForTick(bp))};
    cgv.ruler.update({coordinateSystem: 'contig'});
    draw();
    expect(cgv.ruler.majorTicks).not.toEqual(before.major);
    cgv.ruler.update({coordinateSystem: 'map'});
    draw();
    expect({major: cgv.ruler.majorTicks, minor: cgv.ruler.minorTicks,
      labels: cgv.ruler.majorTicks.map(bp => cgv.ruler._labelForTick(bp))}).toEqual(before);
  });
});
