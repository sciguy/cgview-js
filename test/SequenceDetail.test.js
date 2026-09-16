import Viewer from '../src/Viewer';

describe('Sequence zoom detail', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div><div id="second-map"></div>';
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each(['circular', 'linear'])('removes hidden sequence expansion and updates slot offsets in %s maps', (format) => {
    const cgv = new Viewer('#map', {sequence: {seq: 'ATG'.repeat(100), visible: false}});
    cgv.format = format;
    cgv.addFeatures({start: 10, stop: 50, source: 'test'});
    cgv.addTracks({dataType: 'feature', dataMethod: 'source', dataKeys: 'test', position: 'outside'});
    const sequence = cgv.sequence;
    const pixels = jest.spyOn(cgv.backbone, 'pixelsPerBp');
    const bases = jest.spyOn(sequence, '_drawBase');
    const codons = jest.spyOn(sequence.translation, '_forEachCodon');
    const slot = cgv.tracks(1).slots(1);

    for (const translationVisible of [true, false]) {
      sequence.translation.visible = translationVisible;
      for (const pixelsPerBp of [0.5, 2, 6, 12, 20]) {
        pixels.mockReturnValue(pixelsPerBp);
        bases.mockClear();
        codons.mockClear();
        sequence.update({visible: false});
        cgv.drawFast();
        const hiddenThickness = Math.min(cgv.zoomFactor, 4) * cgv.backbone.thickness;
        const hiddenSlotOffset = slot.bbOffset;
        expect(cgv.backbone.bpThicknessAddition).toBe(0);
        expect(cgv.backbone.adjustedThickness).toBe(hiddenThickness);
        expect(bases).not.toHaveBeenCalled();
        expect(codons).not.toHaveBeenCalled();

        sequence.update({visible: true});
        cgv.drawFast();
        if (pixelsPerBp > 1) {
          expect(cgv.backbone.adjustedThickness).toBeGreaterThan(hiddenThickness);
          expect(slot.bbOffset).toBeGreaterThan(hiddenSlotOffset);
        }

        // Direct assignment must also collapse the space without changing zoom.
        sequence.visible = false;
        cgv.drawFast();
        expect(cgv.backbone.adjustedThickness).toBe(hiddenThickness);
        expect(slot.bbOffset).toBe(hiddenSlotOffset);
      }
    }
  });

  test('does not expand hidden sequence placeholders', () => {
    const cgv = new Viewer('#map', {sequence: {length: 1000, visible: false}});
    jest.spyOn(cgv.backbone, 'pixelsPerBp').mockReturnValue(20);
    cgv.drawFast();
    expect(cgv.backbone.bpThicknessAddition).toBe(0);
    cgv.sequence.visible = true;
    cgv.drawFast();
    expect(cgv.backbone.bpThicknessAddition).toBeGreaterThan(0);
  });

  test('uses curved base text by default and omits it from normal JSON', () => {
    const cgv = new Viewer('#map', {sequence: {seq: 'ATGC'}});

    expect(cgv.sequence.baseTextOrientation).toBe('curved');
    expect(cgv.sequence.toJSON()).not.toHaveProperty('baseTextOrientation');
    expect(cgv.sequence.toJSON({includeDefaults: true}).baseTextOrientation)
      .toBe('curved');
  });

  test('lets smaller bases match amino-acid height without changing their saved font', () => {
    const cgv = new Viewer('#map', {sequence: {
      seq: 'ATG'.repeat(100), font: 'sans-serif,plain,10', baseTextOrientation: 'horizontal', translation: {visible: true},
    }});
    const sequence = cgv.sequence;
    const translation = sequence.translation;
    const ctx = cgv.canvas.context('map');
    const baseWidth = sequence.bpSpacing - sequence.bpMargin;

    for (const size of [11, 13]) {
      translation.font = `monospace,bold,${size}`;
      const cell = sequence._baseCellGeometry(1, 100);
      const layout = translation._layoutForScale(1);
      expect(sequence._baseGlyphsForContext(ctx).fontSize).toBe(size);
      expect(sequence._baseDetailFont.family).toBe('sans-serif');
      expect(sequence._baseDetailFont.style).toBe('plain');
      expect(2 * cell.halfHeight + cell.borderWidth).toBe(layout.highlightHeight);
      expect(2 * sequence._baseRowCenterOffset - layout.highlightHeight).toBe(sequence.bpMargin);
      expect(sequence._baseRowCenterOffset + layout.highlightHeight / 2).toBeLessThan(sequence.baseThickness / 2);
      expect(sequence.detailScaleFactor(baseWidth)).toBe(1);
    }

    expect(sequence.font.string).toBe('sans-serif,plain,10');
    expect(sequence.toJSON().font).toBe('sans-serif,plain,10');
    translation.visible = false;
    expect(sequence._baseGlyphsForContext(ctx).fontSize).toBe(10);
    sequence.font = 'sans-serif,plain,16';
    translation.visible = true;
    expect(sequence._baseGlyphsForContext(ctx).fontSize).toBe(16);
  });

  test('draws curved circular bases on the readable local tangent', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGC', baseTextOrientation: 'curved'},
    });
    const ctx = cgv.canvas.context('map');
    const pointForBp = jest.spyOn(cgv.canvas, 'pointForBp').mockReturnValue({x: 12, y: 34});
    const orientation = jest.spyOn(cgv.canvas, 'tangentialTextOrientationForBp')
      .mockReturnValue({angle: 0.4, flipped: false});

    cgv.sequence._drawBase(ctx, 'A', 2, 100, 5);

    expect(pointForBp).toHaveBeenCalledWith(2, 100);
    expect(orientation).toHaveBeenCalledWith(2);
    expect(ctx.translate).toHaveBeenLastCalledWith(12, 34);
    expect(ctx.rotate).toHaveBeenLastCalledWith(0.4);
    expect(ctx.fillText).toHaveBeenLastCalledWith('A', 0, 5);
  });

  test('keeps horizontal circular bases unrotated', () => {
    const cgv = new Viewer('#map', {sequence: {seq: 'ATGC', baseTextOrientation: 'horizontal'}});
    const ctx = cgv.canvas.context('map');
    jest.spyOn(cgv.canvas, 'pointForBp').mockReturnValue({x: 12, y: 34});
    const orientation = jest.spyOn(cgv.canvas, 'tangentialTextOrientationForBp');
    ctx.rotate.mockClear();
    ctx.fillText.mockClear();

    cgv.sequence._drawBase(ctx, 'A', 2, 100, 5);

    expect(orientation).toHaveBeenCalledWith(2);
    expect(ctx.rotate).not.toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenLastCalledWith('A', 12, 39);
  });

  test('falls back to horizontal text on linear maps', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGC', baseTextOrientation: 'curved'},
    });
    cgv.format = 'linear';
    const ctx = cgv.canvas.context('map');
    jest.spyOn(cgv.canvas, 'pointForBp').mockReturnValue({x: 12, y: 34});
    const orientation = jest.spyOn(cgv.canvas, 'tangentialTextOrientationForBp');
    ctx.rotate.mockClear();
    ctx.fillText.mockClear();

    cgv.sequence._drawBase(ctx, 'A', 2, 100, 5);

    expect(orientation).not.toHaveBeenCalled();
    expect(ctx.rotate).not.toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenLastCalledWith('A', 12, 39);
  });

  test('reuses one calculated angle for paired sequence bases', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGC', baseTextOrientation: 'curved'},
    });
    const ctx = cgv.canvas.context('map');
    jest.spyOn(cgv.canvas, 'pointForBp').mockReturnValue({x: 12, y: 34});
    const orientation = jest.spyOn(cgv.canvas, 'tangentialTextOrientationForBp');
    ctx.rotate.mockClear();

    const tangent = {angle: 0.4, flipped: false};
    cgv.sequence._drawBase(ctx, 'A', 2, 105, 5, tangent);
    cgv.sequence._drawBase(ctx, 'T', 2, 95, 5, tangent, -1);

    expect(orientation).not.toHaveBeenCalled();
    expect(ctx.rotate).toHaveBeenCalledTimes(2);
    expect(ctx.rotate).toHaveBeenLastCalledWith(0.4);
  });

  test('updates both settings and rejects unsupported values', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGC'},
    });
    const listener = jest.fn();
    cgv.on('sequence-update.sequence-detail-test', listener);

    cgv.sequence.update({baseDisplayMode: 'uniformBoxes', baseTextOrientation: 'horizontal'});
    expect(cgv.sequence.baseDisplayMode).toBe('uniformBoxes');
    expect(cgv.sequence.baseTextOrientation).toBe('horizontal');
    expect(listener).toHaveBeenCalledWith({
      attributes: {baseDisplayMode: 'uniformBoxes', baseTextOrientation: 'horizontal'},
    });

    jest.spyOn(console, 'error').mockImplementation(() => {});
    cgv.sequence.update({baseDisplayMode: 'invalid', baseTextOrientation: 'invalid'});
    expect(cgv.sequence.baseDisplayMode).toBe('uniformBoxes');
    expect(cgv.sequence.baseTextOrientation).toBe('horizontal');
  });

  test.each(['curved', 'horizontal'])('round trips %s base text orientation', (orientation) => {
    const firstViewer = new Viewer('#map', {
      sequence: {seq: 'ATGC', baseTextOrientation: orientation},
    });
    const json = firstViewer.io.toJSON();
    const secondViewer = new Viewer('#second-map');

    expect(json.cgview.sequence.baseTextOrientation).toBe(orientation === 'curved' ? undefined : orientation);
    secondViewer.io.loadJSON(json);
    expect(secondViewer.sequence.baseTextOrientation).toBe(orientation);
  });

  test('never returns an upside-down tangential angle', () => {
    const cgv = new Viewer('#map', {sequence: {length: 360}});

    for (let bp = 1; bp <= 360; bp += 5) {
      const {angle} = cgv.canvas.tangentialTextOrientationForBp(bp);
      expect(angle).toBeGreaterThanOrEqual(-Math.PI / 2);
      expect(angle).toBeLessThanOrEqual(Math.PI / 2);
    }
  });

  test.each([[2, 0], [4, 0], [5.5, 0.15625], [7, 0.5], [8.5, 0.84375], [10, 1], [12, 1]])(
    'linear base boxes at %s px per base leave a %s px gap on both strands', (pixelsPerBp, expectedGap) => {
      const cgv = new Viewer('#map', {sequence: {seq: 'ATG'.repeat(100)}});
      cgv.format = 'linear';
      const sequence = cgv.sequence;
      const ctx = cgv.canvas.context('map');
      jest.spyOn(cgv.canvas, 'pixelsPerBp').mockReturnValue(pixelsPerBp);
      jest.spyOn(cgv.canvas, 'pointForBp').mockImplementation((bp, offset) => ({x: bp * pixelsPerBp, y: offset}));
      const cell = sequence._baseCellGeometry(sequence.detailScaleFactor(pixelsPerBp), 100);
      for (const strand of [1, -1]) {
        const edges = [];
        for (const bp of [10, 10 + strand]) {
          ctx.moveTo.mockClear();
          ctx.lineTo.mockClear();
          sequence._drawBase(ctx, 'A', bp, 100, 5, undefined, strand, cell);
          edges.push({head: ctx.lineTo.mock.calls.slice(0, 3),
            tail: [ctx.moveTo.mock.calls[0], ctx.lineTo.mock.calls[4], ctx.lineTo.mock.calls[3]]});
        }
        for (let i = 0; i < 3; i++) {
          const gap = (edges[1].tail[i][0] - edges[0].head[i][0]) * strand - cell.borderWidth;
          expect(gap).toBeCloseTo(expectedGap, 10);
          expect(edges[0].head[i][1]).toBeCloseTo(edges[1].tail[i][1], 10);
        }
        if (expectedGap === 0) {
          // Both side edges stay flat, including the optical tip adjustment.
          for (const edge of [edges[0].head, edges[0].tail]) {
            expect(edge[0][0]).toBe(edge[1][0]);
            expect(edge[1][0]).toBe(edge[2][0]);
          }
          expect(cell.tipCenterOffset).toBe(0);
        } else {
          expect((edges[0].head[1][0] - edges[0].head[0][0]) * strand).toBeGreaterThan(0);
        }
        const origin = cgv.canvas.pointForBp(10, 100);
        expect((edges[0].head[1][0] - origin.x) * strand).toBeGreaterThan(0);
      }
      const translationCell = sequence.translation._cellGeometry(sequence.translation._layoutForScale(1), 100);
      expect(cell.tipLength / cell.halfHeight).toBeLessThan(translationCell.tipLength / translationCell.halfHeight);
    });

  test.each([[2, 0], [4, 0], [5.5, 0.15625], [7, 0.5], [8.5, 0.84375], [10, 1], [12, 1]])(
    'curved base boxes at %s px per base leave a %s px gap on both strands', (pixelsPerBp, expectedGap) => {
      const cgv = new Viewer('#map', {sequence: {seq: 'ATG'.repeat(8)}});
      const sequence = cgv.sequence;
      const centerOffset = sequence.length * pixelsPerBp / (2 * Math.PI);
      const cell = sequence._baseCellGeometry(sequence.detailScaleFactor(pixelsPerBp), centerOffset);
      const pointForBp = jest.spyOn(cgv.canvas, 'pointForBp');
      const ctx = cgv.canvas.context('map');
      expect(cell.curved).toBe(true);
      for (const strand of [1, -1]) {
        const boundaries = [];
        for (const bp of [10, 10 + strand]) {
          pointForBp.mockClear();
          ctx.arc.mockClear();
          sequence._drawBase(ctx, 'A', bp, centerOffset, 5, undefined, strand, cell);
          boundaries.push({head: pointForBp.mock.calls[1], notch: pointForBp.mock.calls[3]});
          expect(ctx.arc).toHaveBeenCalledTimes(2);
        }
        const gap = (boundaries[1].notch[0] - boundaries[0].head[0]) * strand * cell.pixelsPerBp - cell.borderWidth;
        expect(gap).toBeCloseTo(expectedGap, 10);
        expect(boundaries[0].head[1]).toBe(boundaries[1].notch[1]);
        if (expectedGap === 0) {
          expect(cell.tipLength).toBe(0);
          expect(boundaries[0].head[1]).toBe(centerOffset);
        }
      }
    });
  test('theme changes do not alter base text orientation', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGC', baseTextOrientation: 'curved'},
    });

    cgv.theme.apply('modern', {draw: false});
    cgv.theme.setMode('dark', {draw: false});

    expect(cgv.sequence.baseTextOrientation).toBe('curved');
  });
});
