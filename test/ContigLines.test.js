import Viewer from '../src/Viewer';
import Color from '../src/Color';

describe.each(['circular', 'linear'])('Contig boundary lines on %s maps', format => {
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

  function create({sequence = {}, settings = {}, dividers = {}} = {}) {
    cgv = new Viewer('#map', {
      width: 800, height: 600,
      settings: {format, showContigLines: true, showTrackLabels: false, ...settings},
      sequence: {contigGap: 0.4, contigs: [
        {name: 'a', length: 1000}, {name: 'b', length: 2000}, {name: 'c', length: 1000},
      ], ...sequence},
      annotation: {visible: false, labelMethod: 'classic'},
      dividers,
      ruler: {visible: false}, centerLine: {visible: false}, legend: {visible: false},
    });
    cgv.addFeatures({start: 900, stop: 1100, source: 'test'});
    cgv.addTracks(['inside', 'outside'].map(position => ({position, dataType: 'feature',
      dataMethod: 'source', dataKeys: 'test', separateFeaturesBy: 'none'})));
  }

  function lines(method = 'drawExport') {
    const ctx = cgv.canvas.context('foreground');
    ctx.moveTo.mockClear();
    ctx.lineTo.mockClear();
    cgv.layout[method]();
    while (cgv.layout.fullDrawInProgress) { jest.runOnlyPendingTimers(); }
    return ctx.moveTo.mock.calls.map(([x, y], i) => ({
      inner: {x, y}, outer: {x: ctx.lineTo.mock.calls[i][0], y: ctx.lineTo.mock.calls[i][1]},
    }));
  }

  function strokeStyles() {
    const ctx = cgv.canvas.context('foreground');
    const styles = [];
    const stroke = jest.spyOn(ctx, 'stroke').mockImplementation(() => {
      styles.push({color: ctx.strokeStyle, width: ctx.lineWidth});
    });
    lines();
    stroke.mockRestore();
    return styles;
  }

  // Compare strokes to the half-base edges around the first/last base centers.
  function expectEdges(actual) {
    const contigs = cgv.contigs().filter(contig => contig.visible && contig.length > 0);
    expect(actual).toHaveLength(contigs.length * 2);
    contigs.forEach((contig, index) => {
      for (const [edge, bp, direction] of [[0, contig.mapStart, -1], [1, contig.mapStop, 1]]) {
        for (const [side, offset] of [['inner', cgv.layout.centerInsideOffset], ['outer', cgv.layout.centerOutsideOffset]]) {
          const center = cgv.canvas.pointForBp(bp, offset);
          let expected;
          if (cgv.format === 'circular') {
            const origin = {x: cgv.scale.x(0), y: cgv.scale.y(0)};
            const angle = Math.atan2(center.y - origin.y, center.x - origin.x) +
              direction * cgv.canvas.pixelsPerBp(offset) / offset / 2;
            expected = {x: origin.x + offset * Math.cos(angle), y: origin.y + offset * Math.sin(angle)};
          } else {
            expected = {x: center.x + direction * cgv.canvas.pixelsPerBp(offset) / 2, y: center.y};
          }
          expect(actual[index * 2 + edge][side].x).toBeCloseTo(expected.x, 8);
          expect(actual[index * 2 + edge][side].y).toBeCloseTo(expected.y, 8);
        }
      }
    });
  }

  test('defaults to off and updates, redraws, and persists through JSON and format switches', () => {
    create({settings: {showContigLines: undefined}});
    expect(cgv.settings.showContigLines).toBe(false);
    expect(lines()).toHaveLength(0);
    const changed = jest.fn();
    cgv.on('settings-update.contig-lines', changed);
    const draw = jest.spyOn(cgv, 'drawFull');
    cgv.settings.update({showContigLines: true});
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({attributes: {showContigLines: true}}));
    expect(draw).toHaveBeenCalled();
    const saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    expect(saved.cgview.settings.showContigLines).toBe(true);
    cgv.io.loadJSON(saved);
    expectEdges(lines());
    cgv.settings.update({format: format === 'circular' ? 'linear' : 'circular'});
    expectEdges(lines());
    cgv.settings.update({showContigLines: false});
    expect(lines()).toHaveLength(0);
    expect(cgv.io.toJSON().cgview.settings.showContigLines).toBe(false);
  });

  test.each(['drawFast', 'drawFull', 'drawExport'])('places both edges of every contig above tracks through %s', method => {
    create();
    expectEdges(lines(method));
  });

  test('keeps boundaries aligned after zoom, pan, resize and track visibility changes', () => {
    create();
    cgv.layout.zoom(5, 1000);
    cgv.layout.translate(37, -21);
    expectEdges(lines());
    cgv.resize(1000, 700);
    cgv.tracks(1).update({visible: false});
    expectEdges(lines());
  });

  test('follows contig hiding, reordering, addition and removal', () => {
    create();
    cgv.contigs('b').update({visible: false});
    expectEdges(lines());
    cgv.sequence.moveContig(2, 0);
    expectEdges(lines());
    const added = cgv.sequence.addContigs({name: 'd', length: 750})[0];
    expectEdges(lines());
    cgv.sequence.removeContigs(added);
    expectEdges(lines());
    cgv.removeFeatures(cgv.features());
    cgv.sequence.updateContigs(cgv.contigs(), {visible: false});
    expect(lines()).toHaveLength(0);
  });

  test('draws shared zero-gap edges once, including the circular origin', () => {
    create({sequence: {contigGap: 0}});
    const actual = lines();
    expect(actual).toHaveLength(format === 'circular' ? 3 : 4);
    expect(new Set(actual.map(line => `${line.inner.x},${line.inner.y}`)).size).toBe(actual.length);
    cgv.sequence.updateContigs([cgv.contigs('a'), cgv.contigs('b')], {visible: false});
    expect(lines()).toHaveLength(format === 'circular' ? 1 : 2);
  });

  test('handles one contig and a single-base segmented map', () => {
    create({sequence: {contigs: [{length: 1}], contigGap: 1}});
    const actual = lines();
    expect(actual).toHaveLength(2);
    expect(actual.flatMap(line => [line.inner.x, line.inner.y, line.outer.x, line.outer.y]).every(Number.isFinite)).toBe(true);
    if (format === 'circular') { expectEdges(actual); }
  });

  test('uses the divider color and thickness regardless of visibility or zoom, and restores context styles', () => {
    create();
    cgv.dividers.track.update({color: 'rgba(12,34,56,0.4)', visible: false, thickness: 4});
    cgv.layout.zoom(10, 1000);
    const ctx = cgv.canvas.context('foreground');
    const styles = [];
    jest.spyOn(ctx, 'stroke').mockImplementation(() => {
      styles.push([ctx.strokeStyle, ctx.lineWidth, ctx.getLineDash()]);
    });
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 4]);
    cgv.layout._drawContigLines();
    expect(styles).toEqual([['rgba(12, 34, 56, 0.4)', 4, []]]);
    expect(ctx.strokeStyle).toBe('#ff0000');
    expect(ctx.lineWidth).toBe(3);
    expect(ctx.getLineDash()).toEqual([2, 4]);
  });

  test.each([undefined, null])('inherits current divider styles when edge options are %s', value => {
    create({sequence: {contigEdgeColor: value, contigEdgeThickness: value},
      dividers: {track: {color: '#123456', thickness: 2}}});
    expect(strokeStyles()).toEqual([{color: '#123456', width: 2}]);
    expect(cgv.sequence.toJSON()).not.toHaveProperty('contigEdgeColor');
    expect(cgv.sequence.toJSON()).not.toHaveProperty('contigEdgeThickness');
    cgv.dividers.track.update({color: '#abcdef', thickness: 3.5});
    expect(strokeStyles()).toEqual([{color: '#abcdef', width: 3.5}]);
    cgv.dividers.track.update({mirror: false});
    cgv.dividers.track.update({color: '#fedcba', thickness: 4});
    expect(strokeStyles()).toEqual([{color: '#fedcba', width: 4}]);
  });

  test.each([undefined, null])('overrides styles independently and resets inheritance with %s', reset => {
    create({dividers: {track: {color: '#123456', thickness: 2}}});
    const changed = jest.fn();
    cgv.on('sequence-update.edge-styles', changed);
    const color = new Color('rgba(100,50,150,0.5)');
    cgv.sequence.update({contigEdgeColor: color});
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({attributes: {contigEdgeColor: color}}));
    expect(cgv.sequence.contigEdgeColor).toBe(color);
    expect(strokeStyles()).toEqual([{color: 'rgba(100, 50, 150, 0.5)', width: 2}]);
    cgv.dividers.track.update({color: '#abcdef', thickness: 4});
    expect(strokeStyles()).toEqual([{color: 'rgba(100, 50, 150, 0.5)', width: 4}]);
    cgv.sequence.update({contigEdgeColor: reset, contigEdgeThickness: 0.5});
    expect(strokeStyles()).toEqual([{color: '#abcdef', width: 0.5}]);
    cgv.dividers.track.update({color: '#fedcba', thickness: 3});
    expect(strokeStyles()).toEqual([{color: '#fedcba', width: 0.5}]);
    cgv.sequence.update({contigEdgeThickness: reset});
    expect(strokeStyles()).toEqual([{color: '#fedcba', width: 3}]);
  });

  test.each([false, true])('preserves explicit styles and inheritance through JSON with includeDefaults=%s', includeDefaults => {
    create({sequence: {contigEdgeColor: 'rgba(100,50,150,0.5)', contigEdgeThickness: 2.5}});
    expect(strokeStyles()).toEqual([{color: 'rgba(100, 50, 150, 0.5)', width: 2.5}]);
    for (const color of ['rgba(100,50,150,0.5)', 'rgba(100,50,150,0)', null]) {
      for (const width of [2.5, 0, null]) {
        cgv.sequence.update({contigEdgeColor: color, contigEdgeThickness: width});
        const saved = JSON.parse(JSON.stringify(cgv.io.toJSON({includeDefaults})));
        expect(saved.cgview.sequence.contigEdgeColor).toBe(color ?? (includeDefaults ? null : undefined));
        expect(saved.cgview.sequence.contigEdgeThickness).toBe(width ?? (includeDefaults ? null : undefined));
        cgv.io.loadJSON(saved);
        cgv.dividers.track.update({color: '#123456', thickness: 4});
        cgv.settings.update({format: cgv.format === 'circular' ? 'linear' : 'circular'});
        expect(cgv.sequence.contigEdgeColor.rgbaString).toBe(color ?? 'rgba(18,52,86,1)');
        expect(cgv.sequence.contigEdgeThickness).toBe(width ?? 4);
        if (width === 0) { expect(strokeStyles()).toHaveLength(0); }
      }
    }
  });

  test('ignores invalid thicknesses and omits zero-width strokes', () => {
    create({sequence: {contigEdgeThickness: -1}, dividers: {track: {thickness: 3}}});
    expect(cgv.sequence.contigEdgeThickness).toBe(3);
    cgv.sequence.update({contigEdgeThickness: 2});
    for (const value of [-1, NaN, Infinity, -Infinity, '3', true]) {
      cgv.sequence.update({contigEdgeThickness: value});
      expect(cgv.sequence.contigEdgeThickness).toBe(2);
    }
    cgv.sequence.update({contigEdgeThickness: 0});
    expect(strokeStyles()).toHaveLength(0);
    cgv.sequence.update({contigEdgeThickness: null});
    cgv.dividers.track.update({thickness: 0});
    expect(strokeStyles()).toHaveLength(0);
    cgv.sequence.update({contigEdgeThickness: 2});
    expect(strokeStyles()).toHaveLength(1);
  });

  test('inverts explicit colors while preserving inherited colors', () => {
    create({dividers: {track: {color: 'rgba(20,40,60,0.25)'}}});
    cgv.sequence.invertColors();
    expect(cgv.dividers.track.color.rgbaString).toBe('rgba(20,40,60,0.25)');
    cgv.invertMapColors();
    expect(cgv.sequence.contigEdgeColor.rgbaString).toBe('rgba(235,215,195,0.25)');
    expect(cgv.sequence.toJSON()).not.toHaveProperty('contigEdgeColor');
    cgv.sequence.update({contigEdgeColor: 'rgba(10,30,50,0.5)'});
    cgv.invertMapColors();
    expect(cgv.sequence.contigEdgeColor.rgbaString).toBe('rgba(245,225,205,0.5)');
    expect(cgv.dividers.track.color.rgbaString).toBe('rgba(20,40,60,0.25)');
  });
});
