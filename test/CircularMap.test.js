import CircularMap from '../src/CircularMap';

const radians = degrees => degrees * Math.PI / 180;

describe('Segmented circular coordinate transformation', () => {
  test.each([[100], [100, 100], [1, 20, 300, 7]])('preserves proportional biological spans for %j', (...lengths) => {
    const map = new CircularMap(lengths, 0.2);
    const length = lengths.reduce((sum, value) => sum + value, 0);
    const perBase = radians(324) / length;
    expect(map.length).toBe(length);
    expect(map.angleForBp(1)).toBeCloseTo(-Math.PI / 2, 12);
    map.segments.forEach((segment, index) => {
      expect(segment.stopAngle - segment.startAngle).toBeCloseTo(lengths[index] * perBase, 12);
      const next = map.segments[(index + 1) % lengths.length];
      const nextAngle = next.startAngle + (index === lengths.length - 1 ? 2 * Math.PI : 0);
      expect(nextAngle - segment.stopAngle).toBeCloseTo(radians(36 / lengths.length), 12);
    });
  });

  test('zero gaps reproduce the legacy linear angular formula', () => {
    const map = new CircularMap([100, 200, 300], 0);
    for (const bp of [-10, 0.5, 1, 99.9, 100, 100.5, 101, 300, 600, 700]) {
      expect(map.angleForBp(bp)).toBeCloseTo(-Math.PI / 2 + (bp - 1) * 2 * Math.PI / 600, 12);
    }
  });

  test('reserves at least half the circumference regardless of count or requested gap', () => {
    const map = new CircularMap(Array(1000).fill(1), 1);
    expect(map.gap).toBeCloseTo(Math.PI / 1000, 12);
    expect(map.radiansPerBp * map.length).toBeCloseTo(Math.PI, 12);
    expect(new CircularMap([1], 1).gap).toBeCloseTo(Math.PI, 12);
  });

  test.each([0, 1, 2])('maps both sides of boundary %i without adding biological coordinates', index => {
    const map = new CircularMap([10, 20, 30], 0.2);
    const segment = map.segments[index];
    const next = map.segments[(index + 1) % 3];
    for (const bp of [segment.start, segment.start + 0.01, segment.stop - 0.01, segment.stop]) {
      expect(map.bpForAngle(map.angleForBp(bp), {gap: 'none'})).toBeCloseTo(bp, 10);
    }
    const turn = index === 2 ? Math.PI * 2 : 0;
    expect(map.angleForBp(next.start) + turn - map.angleForBp(segment.stop))
      .toBeCloseTo(map.gap + map.radiansPerBp, 12);
    expect(map.angleForBp(segment.stop + 0.5, segment)).toBeCloseTo(segment.stopAngle, 12);
    expect(map.angleForBp(next.start - 0.5, next)).toBeCloseTo(next.startAngle, 12);
    expect(map.bpForAngle(segment.stopAngle)).toBe(segment.stop);
    expect(map.bpForAngle(next.startAngle)).toBe(next.start);
    expect(map.bpForAngle(segment.stopAngle + map.gap * 0.1)).toBe(segment.stop);
    expect(map.bpForAngle(segment.stopAngle + map.gap * 0.9)).toBe(next.start);
    expect(map.bpForAngle(segment.stopAngle + map.gap / 2)).toBe(segment.stop);
    for (const fraction of [0.001, 0.5, 0.999]) {
      expect(map.bpForAngle(segment.stopAngle + map.gap * fraction, {gap: 'none'})).toBeUndefined();
    }
  });

  test('one-base contigs retain nonzero cells and invert to their only base', () => {
    const map = new CircularMap([1, 1], 1 / 9);
    for (const segment of map.segments) {
      expect(segment.stopAngle - segment.startAngle).toBeCloseTo(radians(170), 12);
      expect(map.bpForAngle(segment.startAngle + radians(85))).toBe(segment.start);
    }
  });

  test('wraps angles and preserves turns for unwrapped bp used in navigation', () => {
    const map = new CircularMap([100, 200], 1 / 9);
    for (const turns of [-3, -1, 0, 2]) {
      expect(map.angleForBp(150 + turns * 300)).toBeCloseTo(map.angleForBp(150) + turns * 2 * Math.PI);
      expect(map.bpForAngle(map.angleForBp(150) + turns * 2 * Math.PI)).toBeCloseTo(150);
    }
  });

  test('splits biological and cell-edge ranges without bridging any gap', () => {
    const map = new CircularMap([10, 20, 30], 0.1);
    const pairs = pieces => pieces.map(({start, stop}) => [start, stop]);
    expect(pairs(map.rangesFor(8, 33))).toEqual([[8, 10], [11, 30], [31, 33]]);
    expect(pairs(map.rangesFor(58, 12))).toEqual([[58, 60], [1, 10], [11, 12]]);
    expect(pairs(map.rangesFor(1, 60))).toEqual([[1, 10], [11, 30], [31, 60]]);
    expect(pairs(map.rangesFor(10, 10))).toEqual([[10, 10]]);
    expect(pairs(map.rangesFor(8.5, 12.5, {edges: true}))).toEqual([[8.5, 10.5], [10.5, 12.5]]);
    expect(pairs(map.rangesFor(0.5, 60.5, {edges: true})))
      .toEqual([[0.5, 10.5], [10.5, 30.5], [30.5, 60.5]]);
  });

  test('angular viewport intersections exclude gaps, including the final gap', () => {
    const map = new CircularMap([100, 200], 2 / 9);
    for (const segment of map.segments) {
      expect(map.rangesForAngles(segment.stopAngle + radians(1), segment.stopAngle + radians(19))).toEqual([]);
      const ranges = map.rangesForAngles(map.angleForBp(segment.stop - 5), segment.stopAngle + radians(1));
      expect(ranges).toHaveLength(1);
      expect(ranges[0].start).toBeCloseTo(segment.stop - 5);
      expect(ranges[0].stop).toBe(segment.stop);
    }
    expect(map.rangesForAngles(map.angleForBp(290), map.angleForBp(5))).toHaveLength(2);
  });

  test('scale copies retain an immutable coordinate snapshot', () => {
    const map = new CircularMap([10, 20], 1 / 18);
    const scale = map.scale();
    const copy = scale.copy();
    expect(copy).not.toBe(scale);
    expect(copy.domain()).toEqual([1, 30]);
    expect(copy(12)).toBe(scale(12));
    expect(copy.invert(copy(12))).toBeCloseTo(12);
    expect(Object.isFrozen(copy.mapping.segments[0])).toBe(true);
  });
});
