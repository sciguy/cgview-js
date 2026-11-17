import SegmentedMap from '../src/SegmentedMap';

describe('Shared segmented geometry', () => {
  test.each([0, 0.1, 0.5, 1])('ratio %s reserves the same total fraction in either format', ratio => {
    for (const circular of [false, true]) {
      for (const lengths of [[100], [100, 200], [1, 20, 300, 7], Array(1000).fill(1)]) {
        const map = new SegmentedMap(lengths, ratio, {circular});
        const gaps = circular ? lengths.length : lengths.length - 1;
        const fraction = gaps ? ratio / 2 : 0;
        expect(map.gapCount).toBe(gaps);
        expect(map.gapFraction).toBe(fraction);
        expect(map.unitsPerBp * map.length + gaps * map.gapSize).toBeCloseTo(1, 12);
        expect(map.gapBp * map.unitsPerBp).toBeCloseTo(map.gapSize, 12);
        map.segments.forEach((segment, index) => {
          expect(segment.stopPosition - segment.startPosition).toBeCloseTo(lengths[index] * map.unitsPerBp, 12);
        });
      }
    }
  });

  test('linear boundaries distinguish half-base cells, gaps and the next contig', () => {
    const map = new SegmentedMap([1, 20, 300, 7], 0.6);
    for (const segment of map.segments) {
      for (const bp of [segment.start, (segment.start + segment.stop) / 2, segment.stop]) {
        expect(map.bpForPosition(map.positionForBp(bp), {gap: 'none'})).toBeCloseTo(bp, 9);
      }
      expect(map.positionForBp(segment.start - 0.5, segment)).toBeCloseTo(segment.startPosition, 12);
      expect(map.positionForBp(segment.stop + 0.5, segment)).toBeCloseTo(segment.stopPosition, 12);
    }
    map.segments.slice(0, -1).forEach((segment, index) => {
      const next = map.segments[index + 1];
      for (const fraction of [0.001, 0.25, 0.5, 0.75, 0.999]) {
        const point = segment.stopPosition + map.gapSize * fraction;
        expect(map.bpForPosition(point, {gap: 'none'})).toBeUndefined();
        expect(map.bpForPosition(point)).toBe(fraction <= 0.5 ? segment.stop : next.start);
      }
    });
    expect(map.segments[0].startPosition).toBe(0);
    expect(map.segments[3].stopPosition).toBeCloseTo(1, 12);
  });

  test('linear coordinates extrapolate without wrapping at either end', () => {
    const map = new SegmentedMap([100, 200], 0.2);
    for (const bp of [-100, 0, 301, 500]) {
      expect(map.bpForPosition(map.positionForBp(bp))).toBeCloseTo(bp, 10);
    }
    expect(map.bpForPosition(NaN)).toBeUndefined();
    expect(map.bpForPosition(Infinity)).toBeUndefined();
  });

  test('viewport intersections exclude gaps and clip to biological cells', () => {
    const map = new SegmentedMap([100, 200, 300], 1);
    const first = map.segments[0];
    expect(map.rangesForPositions(first.stopPosition + 0.01, first.stopPosition + 0.1)).toEqual([]);
    expect(map.rangesForPositions(-2, -1)).toEqual([]);
    expect(map.rangesForPositions(2, 3)).toEqual([]);
    expect(map.rangesForPositions(-1, 2)).toEqual([
      {start: 1, stop: 100}, {start: 101, stop: 300}, {start: 301, stop: 600},
    ]);
    const ranges = map.rangesForPositions(map.positionForBp(95), map.positionForBp(105));
    expect(ranges).toHaveLength(2);
    expect(ranges[0].start).toBeCloseTo(95, 10);
    expect(ranges[0].stop).toBe(100);
    expect(ranges[1].start).toBe(101);
    expect(ranges[1].stop).toBeCloseTo(105, 10);
  });

  test('scale copies retain their range when the active linear scale zooms', () => {
    const map = new SegmentedMap([100, 200], 0.2);
    const scale = map.scale([-400, 400]);
    const copy = scale.copy();
    scale.range([-2000, 2000]);
    expect(copy.range()).toEqual([-400, 400]);
    expect(copy.invert(copy(101))).toBeCloseTo(101, 10);
    expect(scale(101)).toBeCloseTo(copy(101) * 5, 10);
    expect(Object.isFrozen(copy.mapping)).toBe(true);
    expect(Object.isFrozen(copy.mapping.segments[0])).toBe(true);
  });
});
