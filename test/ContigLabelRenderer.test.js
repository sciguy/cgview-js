import Viewer from '../src/Viewer';
import Font from '../src/Font';
import {segmentIntersectsRect} from '../src/labels/LabelGeometry';

describe.each(['circular', 'linear'])('Contig names in %s maps', format => {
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

  function create({sequence = {}, settings = {}, showLabels = true, ...options} = {}) {
    cgv = new Viewer('#map', {
      width: 800, height: 600,
      sequence: {contigSettings: {gap: 0.2}, contigs: [
        {name: 'Chromosome', length: 18000}, {name: 'Replicon', length: 10000}, {name: 'Plasmid', length: 6000},
      ], ...sequence},
      settings: {format, showTrackLabels: false, ...settings},
      annotation: {visible: false, labelMethod: 'classic'},
      legend: {visible: false}, centerLine: {visible: false},
      ...options,
    });
    cgv.addFeatures({name: 'Gene', start: 100, stop: 300, source: 'test'});
    cgv.addTracks(['inside', 'outside'].map(position => ({position, dataType: 'feature',
      dataMethod: 'source', dataKeys: 'test', separateFeaturesBy: 'none'})));
    // Use realistic, deterministic character widths; jest-canvas-mock uses 1 px.
    jest.spyOn(cgv.canvas.context('foreground'), 'measureText').mockImplementation(text =>
      ({width: Array.from(String(text)).length * 7}));
    if (showLabels) { cgv.sequence.contigSettings.update({showLabels: true}); }
  }

  function plans() {
    cgv.layout.drawExport();
    return cgv.layout._contigLabelRenderer.plans();
  }

  function focus(bp, zoom, displayPosition) {
    cgv.layout.zoom(zoom, bp);
    const domains = cgv.layout.domainsFor(bp, cgv.zoomFactor, 0, displayPosition);
    cgv.scale.x.domain(domains.slice(0, 2));
    cgv.scale.y.domain(domains.slice(2));
  }

  test('defaults off and saves the same switch through JSON and format changes', () => {
    create({showLabels: false});
    expect(plans()).toEqual([]);
    const draw = jest.spyOn(cgv, 'drawFull');
    const changed = jest.fn();
    cgv.on('sequence-contig-settings-update.contig-names', changed);
    cgv.sequence.contigSettings.update({showLabels: true});
    expect(draw).toHaveBeenCalled();
    expect(changed).toHaveBeenCalledWith(expect.objectContaining({attributes: {showLabels: true}}));
    expect(plans()).toHaveLength(3);
    const json = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    expect(json.cgview.sequence.contigSettings.showLabels).toBe(true);
    cgv.io.loadJSON(json);
    expect(plans()).toHaveLength(3);
    cgv.settings.update({format: format === 'circular' ? 'linear' : 'circular'});
    expect(plans()).toHaveLength(3);
    cgv.sequence.contigSettings.update({showLabels: false});
    expect(plans()).toEqual([]);
    expect(cgv.io.toJSON().cgview.sequence.contigSettings.showLabels).toBe(false);
  });

  test('defaults to radial and preserves explicit orientations through JSON', () => {
    create({width: 1000, height: 1000, ruler: {visible: false}});
    expect(cgv.sequence.contigSettings.labelOrientation).toBe('radial');
    expect(cgv.sequence.contigSettings.toJSON()).not.toHaveProperty('labelOrientation');
    expect(cgv.sequence.contigSettings.toJSON({includeDefaults: true}).labelOrientation).toBe('radial');
    for (const orientation of ['curved', 'horizontal', 'radial']) {
      cgv.sequence.contigSettings.update({labelOrientation: orientation});
      const json = cgv.io.toJSON();
      expect(json.cgview.sequence.contigSettings.labelOrientation).toBe(orientation === 'radial' ? undefined : orientation);
      cgv.io.loadJSON(json);
      expect(cgv.sequence.contigSettings.labelOrientation).toBe(orientation);
      expect(plans()).toHaveLength(3);
    }
  });

  test('measures, fits and draws names with the configured font and restores it from JSON', () => {
    create({showLabels: false, sequence: {contigSettings: {gap: 0.2, labelOrientation: 'curved'}}});
    const ctx = cgv.canvas.context('foreground');
    ctx.measureText.mockImplementation(text => {
      const size = Number(ctx.font.match(/([\d.]+)px/)[1]);
      return {width: Array.from(String(text)).length * 7 * size / 12};
    });
    const settings = cgv.sequence.contigSettings;
    expect(settings.labelFont.string).toBe('sans-serif,bold,12');
    settings.update({showLabels: true});
    const initial = plans()[0];
    const font = new Font('Times New Roman, italic, 16');
    const draw = jest.spyOn(cgv, 'drawFull');
    settings.update({labelFont: font});
    expect(draw).toHaveBeenCalledTimes(1);
    const resized = plans();
    expect(resized[0].text).toBe(initial.text);
    expect(resized[0].totalWidth).toBeCloseTo(initial.totalWidth * 16 / 12);
    expect(resized.map(plan => plan.text)).toContain('Replicon');

    const paintedFonts = new Set();
    jest.spyOn(ctx, 'fillText').mockImplementation(() => paintedFonts.add(ctx.font));
    ctx.font = 'italic 16px Times New Roman';
    const expectedCSS = ctx.font;
    ctx.font = '10px serif';
    cgv.layout._contigLabelRenderer.draw();
    expect(paintedFonts).toEqual(new Set([expectedCSS]));

    const json = cgv.io.toJSON();
    expect(json.cgview.sequence.contigSettings.labelFont).toBe('Times New Roman,italic,16');
    settings.update({labelFont: 'monospace,bold,72'});
    expect(plans().map(plan => plan.text)).not.toContain('Replicon');
    cgv.io.loadJSON(json);
    expect(cgv.sequence.contigSettings.labelFont.string).toBe('Times New Roman,italic,16');
    expect(plans().map(plan => plan.text)).toEqual(resized.map(plan => plan.text));
  });

  test.each(['radial', 'horizontal'])('fits %s labels inside their contigs in the selected direction', labelOrientation => {
    create({width: 1000, height: 1000, ruler: {visible: false},
      sequence: {contigSettings: {gap: 0.2, labelOrientation}}});
    const labels = plans();
    expect(labels.map(plan => plan.text)).toEqual(['Chromosome', 'Replicon', 'Plasmid']);
    const halfHeight = cgv.sequence.contigSettings.labelFont.height / 2;
    for (const {bp, contig, point, totalWidth, rotation} of labels) {
      const angle = cgv.scale.bp(bp);
      if (labelOrientation === 'horizontal') {
        expect(rotation).toBe(0);
      } else if (format === 'linear') {
        expect(rotation).toBe(Math.PI / 2);
      } else {
        expect(Math.sin(rotation - angle)).toBeCloseTo(0);
        expect(Math.cos(rotation)).toBeGreaterThanOrEqual(0);
      }
      // Verify the actual text corners against the displayed contig and the inner track.
      for (const x of [-totalWidth / 2, totalWidth / 2]) {
        for (const y of [-halfHeight, halfHeight]) {
          const cornerX = point.x + x * Math.cos(rotation) - y * Math.sin(rotation);
          const cornerY = point.y + x * Math.sin(rotation) + y * Math.cos(rotation);
          if (format === 'linear') {
            expect(cornerX).toBeGreaterThan(cgv.canvas.pointForBp(contig.mapStart).x);
            expect(cornerX).toBeLessThan(cgv.canvas.pointForBp(contig.mapStop).x);
            expect(cornerY).toBeGreaterThan(cgv.canvas.pointForBp(bp, cgv.layout.centerInsideOffset).y);
          } else {
            const dx = cornerX - cgv.scale.x(0), dy = cornerY - cgv.scale.y(0);
            expect(Math.hypot(dx, dy)).toBeLessThan(cgv.layout.centerInsideOffset);
            const delta = Math.atan2(dy, dx) - angle;
            expect(Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)))).toBeLessThan(contig.length * cgv.canvas.pixelsPerBp(1) / 2);
          }
        }
      }
    }
    const settings = cgv.sequence.contigSettings;
    settings.update({labelOrientation: 'diagonal'});
    expect(settings.labelOrientation).toBe(labelOrientation);
    const json = cgv.io.toJSON();
    expect(json.cgview.sequence.contigSettings.labelOrientation).toBe(labelOrientation === 'radial' ? undefined : labelOrientation);
    cgv.io.loadJSON(json);
    cgv.settings.update({format: format === 'circular' ? 'linear' : 'circular'});
    expect(cgv.sequence.contigSettings.labelOrientation).toBe(labelOrientation);
    expect(plans()).toHaveLength(3);
  });

  test('a short contig can fit a long radial label, and the label yields to a caption', () => {
    create({width: 800, height: 800, ruler: {visible: false}, sequence: {contigSettings: {gap: 0.2, labelOrientation: 'curved'}, contigs: [
      {name: 'Long plasmid', length: 3000}, {name: 'Chromosome', length: 31000},
    ]}});
    expect(plans().map(plan => plan.text)).not.toContain('Long plasmid');
    cgv.sequence.contigSettings.update({labelOrientation: 'radial'});
    const label = plans().find(plan => plan.text === 'Long plasmid');
    expect(label).toBeDefined();
    const caption = cgv.addCaptions({name: 'Reserved', anchor: 'middle-center', position: {
      xPercent: label.point.x / cgv.width * 100, yPercent: label.point.y / cgv.height * 100,
    }})[0];
    expect(plans().map(plan => plan.text)).not.toContain(label.text);
    caption.update({visible: false});
    expect(plans().map(plan => plan.text)).toContain(label.text);
  });

  test.each(['curved', 'radial', 'horizontal'])('fits %s labels independently on the selected sides', labelOrientation => {
    create({width: 1000, height: 1000, ruler: {labelPosition: 'both'}, sequence: {
      contigSettings: {gap: 0.2, labelOrientation, labelPosition: 'both'},
    }});
    const settings = cgv.sequence.contigSettings;
    const both = plans();
    const names = ['Chromosome', 'Replicon', 'Plasmid'];
    for (const position of ['inside', 'outside']) {
      const side = both.filter(plan => plan.position === position);
      expect(side.map(plan => plan.text)).toEqual(names);
      for (const plan of side) {
        if (position === 'outside') {
          expect(plan.centerOffset).toBeGreaterThan(cgv.layout.centerOutsideOffset);
        } else {
          expect(plan.centerOffset).toBeLessThan(cgv.layout.centerInsideOffset);
        }
        if (format === 'linear' && labelOrientation === 'radial') {
          expect(plan.rotation).toBe(position === 'outside' ? -Math.PI / 2 : Math.PI / 2);
        }
      }
      settings.update({labelPosition: position});
      expect(plans()).toEqual(side);
    }
    settings.update({labelPosition: 'both'});
    settings.update({labelPosition: 'above'});
    const json = cgv.io.toJSON();
    expect(json.cgview.sequence.contigSettings.labelPosition).toBe('both');
    cgv.io.loadJSON(json);
    cgv.settings.update({format: format === 'circular' ? 'linear' : 'circular'});
    expect(plans().map(p => p.text)).toEqual([...names, ...names]);
    cgv.sequence.contigSettings.update({gap: 0});
    expect(plans().map(p => p.text)).toEqual([...names, ...names]);
  });

  test.each(['classic', 'adaptive'])('reserves outside names for %s text and draws crossing leaders under the halo', labelMethod => {
    create({width: 1000, height: 1000, ruler: {visible: false}, sequence: {
      contigSettings: {gap: 0.2, labelPosition: 'both', labelOrientation: 'curved'},
    }});
    const copies = () => cgv.layout._contigLabelRenderer.plans().filter(p => p.text === 'Chromosome');
    const [inside, outside] = copies();
    const insidePoint = cgv.canvas.pointForBp(inside.bp, inside.centerOffset);
    const caption = cgv.addCaptions({name: 'Reserved', anchor: 'middle-center', position: {
      xPercent: insidePoint.x / cgv.width * 100, yPercent: insidePoint.y / cgv.height * 100,
    }})[0];
    expect(copies().map(p => p.position)).toEqual(['outside']);
    caption.update({visible: false});
    cgv.features(1).update({start: Math.floor(outside.bp) - 5, stop: Math.ceil(outside.bp) + 5});
    cgv.annotation.update({visible: true, labelPosition: 'outside', labelMethod});
    cgv.drawFull();
    jest.advanceTimersByTime(2000);
    expect(cgv.annotation.externalLabelPlacements).toHaveLength(1);
    const [{rect, points}] = cgv.annotation.externalLabelPlacements;
    const b = outside.bounds;
    expect(rect.x + rect.width <= b.x || b.x + b.width <= rect.x ||
      rect.y + rect.height <= b.y || b.y + b.height <= rect.y).toBe(true);
    expect(points).toHaveLength(2);
    expect(segmentIntersectsRect(points[0], points[1], b)).toBe(true);
    expect(copies().map(p => p.position)).toEqual(['inside', 'outside']);
    const renderer = cgv.layout._contigLabelRenderer;
    const planned = jest.spyOn(renderer, 'plans');
    cgv.drawExport();
    expect(planned.mock.results.at(-1).value.filter(p => p.text === 'Chromosome').map(p => p.position)).toEqual(['inside', 'outside']);
    cgv.annotation.update({visible: false});
    cgv.drawFull();
    expect(copies().map(p => p.position)).toEqual(['inside', 'outside']);
  });

  test.each([0, 0.2, 1])('centers full curved names inside their contigs with gap=%s', gap => {
    create({sequence: {contigSettings: {gap, labelOrientation: 'curved'}}});
    const names = plans();
    expect(names.map(plan => plan.text)).toEqual(format === 'circular' && gap === 1 ?
      ['Chromosome'] : ['Chromosome', 'Replicon', 'Plasmid']);
    for (const plan of names) {
      expect(plan.text).toBe(plan.contig.name);
      expect(plan.bp).toBe((plan.contig.mapStart + plan.contig.mapStop) / 2);
      expect(plan.centerOffset + 6).toBeLessThan(cgv.layout.centerInsideOffset);
      expect(plan.bounds.x).toBeGreaterThanOrEqual(0);
      expect(plan.bounds.y).toBeGreaterThanOrEqual(0);
      expect(plan.bounds.x + plan.bounds.width).toBeLessThanOrEqual(cgv.width);
      expect(plan.bounds.y + plan.bounds.height).toBeLessThanOrEqual(cgv.height);
    }
    expect(cgv.sequence.length).toBe(34000);
  });

  test('hides names that do not fit and reveals them when zooming gives enough space', () => {
    create({sequence: {contigs: [{name: 'Small', length: 10}, {name: 'Large', length: 33990}]}});
    expect(plans().map(plan => plan.text)).toEqual(['Large']);
    focus(5.5, 500);
    const names = plans();
    expect(names.map(plan => plan.text)).toContain('Small');
    expect(names.every(plan => !plan.text.includes('…'))).toBe(true);
    cgv.layout.translate(cgv.width * 2, 0);
    expect(plans()).toEqual([]);
  });

  test.each(['curved', 'radial', 'horizontal'])('moves %s names along the visible contig on both sides', labelOrientation => {
    create({ruler: {visible: false}, sequence: {
      contigSettings: {gap: 0.4, labelPosition: 'both', labelOrientation},
    }});
    const contig = cgv.contigs('Chromosome');
    const midpoint = (contig.mapStart + contig.mapStop) / 2;
    const copies = () => plans().filter(plan => plan.contig === contig);
    expect(copies().map(plan => plan.bp)).toEqual([midpoint, midpoint]);

    for (const target of [contig.mapStart + 100, contig.mapStop - 100]) {
      focus(target, 30);
      const labels = copies();
      expect(labels.map(plan => plan.position)).toEqual(['inside', 'outside']);
      for (const {bp, centerOffset, bounds} of labels) {
        const original = cgv.canvas.pointForBp(midpoint, centerOffset);
        expect(original.x < 0 || original.x > cgv.width || original.y < 0 || original.y > cgv.height).toBe(true);
        expect(bp).toBeGreaterThan(contig.mapStart);
        expect(bp).toBeLessThan(contig.mapStop);
        expect(Math.abs(bp - target)).toBeLessThan(Math.abs(bp - midpoint));
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(cgv.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(cgv.height);
        if (format === 'linear') {
          const start = cgv.canvas.pointForBp(contig.mapStart - 0.5).x;
          const stop = cgv.canvas.pointForBp(contig.mapStop).x + cgv.canvas.pixelsPerBp(1) / 2;
          expect(cgv.canvas.pointForBp(bp).x).toBeCloseTo((Math.max(0, start) + Math.min(cgv.width, stop)) / 2);
        }
      }
    }
    focus(0, 1);
    expect(copies().map(plan => plan.bp)).toEqual([midpoint, midpoint]);
  });

  test('a viewport entirely in a gap offers no space to either neighboring name', () => {
    create({ruler: {visible: false}, sequence: {contigSettings: {gap: 1, labelPosition: 'both'}}});
    const gap = format === 'circular' ? cgv.layout.circularMap.segments[0].stopAngle + cgv.layout.circularMap.gap / 2 :
      cgv.layout.segmentedMap.segments[0].stopPosition + cgv.layout.segmentedMap.gapSize / 2;
    focus(cgv.contigs(1).mapStop, 60, gap);
    expect(plans()).toEqual([]);
  });

  test('starts following a fractional pan while the biological midpoint is still visible', () => {
    create({ruler: {visible: false}, sequence: {contigSettings: {gap: 0}}});
    const contig = cgv.contigs(1);
    const midpoint = (contig.mapStart + contig.mapStop) / 2;
    focus(midpoint, 30);
    const before = plans().find(plan => plan.contig === contig);
    focus(midpoint + 0.25, 30);
    const after = plans().find(plan => plan.contig === contig);
    const point = cgv.canvas.pointForBp(midpoint, after.centerOffset);
    expect(point.x).toBeGreaterThan(0);
    expect(point.x).toBeLessThan(cgv.width);
    expect(point.y).toBeGreaterThan(0);
    expect(point.y).toBeLessThan(cgv.height);
    expect(after.bp - before.bp).toBeGreaterThan(0);
    expect(after.bp - before.bp).toBeLessThan(1);
  });

  if (format === 'circular') {
    test('keeps a single ungapped contig name centered as the view crosses base 1', () => {
      create({ruler: {visible: false}, sequence: {contigs: [{name: 'Ring', length: 34000}],
        contigSettings: {gap: 0, labelPosition: 'both'}}});
      for (const target of [33999, 1, 2]) {
        focus(target, 40);
        const labels = plans();
        expect(labels.map(plan => plan.position)).toEqual(['inside', 'outside']);
        for (const {bp, centerOffset} of labels) {
          expect(Math.abs(cgv.canvas.pointForBp(bp, centerOffset).x - cgv.width / 2)).toBeLessThan(1);
        }
      }
    });

    test('centers the name on the longer of two visible arcs of the same contig', () => {
      create({width: 800, height: 320, ruler: {visible: false}, sequence: {
        contigs: [{name: 'Chromosome', length: 23000}, {name: 'Replicon', length: 10000}],
        contigSettings: {gap: 0.15, labelPosition: 'outside'},
      }});
      focus(0, 3);
      const [label] = plans().filter(plan => plan.text === 'Chromosome');
      // Top and bottom clip the circle. The chromosome covers the whole
      // right-hand arc and only the lower part of the left-hand arc.
      expect(label.centerOffset).toBeGreaterThan(cgv.height / 2);
      expect(label.centerOffset).toBeLessThan(cgv.width / 2);
      expect(cgv.scale.bp(label.bp)).toBeCloseTo(0, 8);
    });

    test.each(['curved', 'radial', 'horizontal'])('moves a %s name when the rim fits but its text would be cropped', labelOrientation => {
      create({ruler: {visible: false}, sequence: {
        contigs: [{name: 'Chromosome', length: 10000}, {name: 'Replicon', length: 10000}],
        contigSettings: {gap: 0, labelPosition: 'outside', labelOrientation},
      }});
      const original = plans()[0];
      const edge = cgv.layout._contigLabelRenderer._edgeOffset(cgv.canvas.context('foreground'), 'outside');
      const radius = labelOrientation === 'curved' ? original.centerOffset : edge;
      const dx = cgv.width - 1 - (cgv.scale.x(0) + radius);
      expect(original.bounds.x + dx + original.bounds.width).toBeGreaterThan(cgv.width);
      cgv.layout.translate(dx, 0);
      const moved = plans().find(plan => plan.contig === original.contig);
      expect(moved).toBeDefined();
      expect(moved.bp).not.toBe(original.bp);
      expect(moved.bounds.x + moved.bounds.width).toBeLessThanOrEqual(cgv.width);
    });
  }

  test('keeps names clear of curved and horizontal ruler labels, including large fonts', () => {
    create({sequence: {contigSettings: {gap: 0.2, labelOrientation: 'curved'}}});
    for (const labelOrientation of ['curved', 'horizontal']) {
      cgv.ruler.update({font: 'sans-serif,plain,18', labelOrientation, labelPosition: 'inside'});
      const inside = plans();
      expect(inside.length).toBeGreaterThan(0);
      const offset = inside[0].centerOffset;
      cgv.ruler.update({labelPosition: 'outside'});
      expect(plans()[0].centerOffset).toBeGreaterThan(offset);
    }
    cgv.ruler.update({visible: false});
    const [plan] = plans();
    expect(cgv.layout.centerInsideOffset - plan.centerOffset).toBe(14);
  });

  test('follows renaming, hidden contigs, reordering, adding and removing contigs', () => {
    create();
    cgv.contigs('Chromosome').update({name: 'Renamed'});
    expect(plans().map(plan => plan.text)).toContain('Renamed');
    cgv.contigs('Replicon').update({visible: false});
    expect(plans().map(plan => plan.text)).toEqual(['Renamed', 'Plasmid']);
    cgv.sequence.moveContig(2, 0);
    expect(plans().map(plan => plan.text)).toEqual(['Plasmid', 'Renamed']);
    const added = cgv.sequence.addContigs({name: 'New', length: 5000})[0];
    expect(plans().map(plan => plan.text)).toContain('New');
    cgv.sequence.removeContigs(added);
    expect(plans().map(plan => plan.text)).not.toContain('New');
    cgv.contigs('Renamed').update({name: '   '});
    expect(plans().map(plan => plan.text)).toEqual(['Plasmid']);
  });

  test('updates placement after resizing and changing the inside tracks', () => {
    create();
    const before = plans()[0];
    cgv.tracks(1).update({visible: false});
    expect(plans()[0].centerOffset).not.toBe(before.centerOffset);
    cgv.resize(1000, 800);
    expect(plans()).toHaveLength(3);
  });

  test('leaves room for visible captions and restores the name when the caption is hidden', () => {
    create();
    const [plan] = plans();
    const point = cgv.canvas.pointForBp(plan.bp, plan.centerOffset);
    const caption = cgv.addCaptions({name: 'Reserved space', position: {
      xPercent: point.x / cgv.width * 100, yPercent: point.y / cgv.height * 100,
    }, anchor: 'middle-center', font: 'sans-serif,plain,24'})[0];
    expect(plans().map(value => value.text)).not.toContain(plan.text);
    caption.update({visible: false});
    expect(plans().map(value => value.text)).toContain(plan.text);
  });

  test.each(['drawFast', 'drawFull', 'drawExport'])('draws full names using the shared text helpers through %s', method => {
    create({sequence: {contigSettings: {gap: 0.2, labelOrientation: 'curved'}}});
    const arc = jest.spyOn(cgv.canvas, 'drawTextAlongArc');
    const straight = jest.spyOn(cgv.canvas, 'drawText');
    cgv.layout[method]();
    while (cgv.layout.fullDrawInProgress) { jest.runOnlyPendingTimers(); }
    const names = cgv.contigs().map(contig => contig.name);
    const painted = format === 'circular' ? arc.mock.calls.map(([args]) => args.characters.join('')) :
      straight.mock.calls.map(([, text]) => text);
    expect(painted.filter(text => names.includes(text))).toEqual(Array.from(names));
  });

  test('chooses readable text on dark backgrounds and bounds its measurement cache', () => {
    create({settings: {backgroundColor: 'black'}});
    const colors = [];
    const ctx = cgv.canvas.context('foreground');
    jest.spyOn(ctx, 'fillText').mockImplementation(() => colors.push(ctx.fillStyle));
    cgv.layout._contigLabelRenderer.draw();
    expect(colors.length).toBeGreaterThan(0);
    expect(new Set(colors)).toEqual(new Set(['#ffffff']));
    const renderer = cgv.layout._contigLabelRenderer;
    for (let i = 0; i < 300; i++) { renderer._measurement(`Contig ${i}`, ctx, format === 'circular'); }
    expect(renderer._measurements.size).toBeLessThanOrEqual(256);
  });
});
