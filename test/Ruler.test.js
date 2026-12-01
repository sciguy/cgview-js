import Viewer from '../src/Viewer';

describe('Ruler labels', () => {

  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>';
  });

  function viewer(options = {}) {
    return new Viewer('#map', {
      width: 800,
      height: 600,
      sequence: {length: 1000},
      ...options,
    });
  }

  test('defaults to curved labels inside the map and serializes them', () => {
    const cgv = viewer();

    expect(cgv.ruler.labelPosition).toBe('inside');
    expect(cgv.ruler.labelOrientation).toBe('curved');
    expect(cgv.ruler.toJSON()).toMatchObject({
      labelPosition: 'inside',
      labelOrientation: 'curved',
    });
  });

  test('updates and serializes an explicit horizontal label orientation', () => {
    const cgv = viewer({
      ruler: {
        labelPosition: 'outside',
        labelOrientation: 'horizontal',
      },
    });

    expect(cgv.ruler.labelPosition).toBe('outside');
    expect(cgv.ruler.labelOrientation).toBe('horizontal');

    cgv.ruler.update({labelPosition: 'both'});
    expect(cgv.io.toJSON().cgview.ruler).toMatchObject({
      labelPosition: 'both',
      labelOrientation: 'horizontal',
    });
  });

  test('keeps the current value when an invalid presentation is supplied', () => {
    const cgv = viewer({
      ruler: {
        labelPosition: 'outside',
        labelOrientation: 'curved',
      },
    });
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    cgv.ruler.update({labelPosition: 'outer', labelOrientation: 'tangential'});

    expect(cgv.ruler.labelPosition).toBe('outside');
    expect(cgv.ruler.labelOrientation).toBe('curved');
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  test.each([
    ['inside', true, false],
    ['outside', false, true],
    ['both', true, true],
    ['none', false, false],
  ])('draws labels at the requested %s position', (labelPosition, insideLabels, outsideLabels) => {
    const cgv = viewer({ruler: {labelPosition}});
    jest.spyOn(cgv.ruler, '_updateTicks').mockImplementation(() => {});
    const drawForCenterOffset = jest.spyOn(cgv.ruler, 'drawForCenterOffset').mockImplementation(() => {});

    cgv.ruler.draw(100, 200, 'foreground');

    expect(drawForCenterOffset).toHaveBeenNthCalledWith(1, 98, 'inner', insideLabels, 'foreground');
    expect(drawForCenterOffset).toHaveBeenNthCalledWith(2, 202, 'outer', outsideLabels, 'foreground');
  });

  test('places an outside horizontal label away from the map with a halo', () => {
    const cgv = viewer({ruler: {labelPosition: 'outside', labelOrientation: 'horizontal'}});
    const ctx = cgv.canvas.context('foreground');
    const pointForBp = jest.spyOn(cgv.canvas, 'pointForBp');
    const clockPositionForBp = jest.spyOn(cgv.layout, 'clockPositionForBp');
    ctx.fillText.mockClear();
    ctx.strokeText.mockClear();

    cgv.ruler.drawLabel(250, '250', 150, 'outer', 'foreground');

    expect(pointForBp).toHaveBeenCalledWith(250, 160);
    expect(clockPositionForBp).toHaveBeenCalledWith(250, true);
    expect(ctx.strokeText).toHaveBeenCalledWith('250 bp', expect.any(Number), expect.any(Number));
    expect(ctx.fillText).toHaveBeenCalledWith('250 bp', expect.any(Number), expect.any(Number));
    expect(ctx.strokeText.mock.invocationCallOrder[0])
      .toBeLessThan(ctx.fillText.mock.invocationCallOrder[0]);
  });

  test('uses the shared arc renderer and caches curved ruler measurements', () => {
    const cgv = viewer({ruler: {labelPosition: 'outside', labelOrientation: 'curved'}});
    const ctx = cgv.canvas.context('foreground');
    const drawTextAlongArc = jest.spyOn(cgv.canvas, 'drawTextAlongArc').mockReturnValue(true);
    ctx.measureText.mockClear();

    cgv.ruler.drawLabel(250, '250', 150, 'outer', 'foreground');

    expect(drawTextAlongArc).toHaveBeenCalledWith(expect.objectContaining({
      layer: 'foreground',
      bp: 250,
      centerOffset: 165,
      characters: Array.from('250 bp'),
      haloWidth: 5,
    }));
    expect(ctx.measureText).toHaveBeenCalledTimes(Array.from('250 bp').length);

    ctx.measureText.mockClear();
    cgv.ruler.drawLabel(250, '250', 150, 'outer', 'foreground');
    expect(ctx.measureText).not.toHaveBeenCalled();

    cgv.ruler.font = 'serif, plain, 12';
    cgv.ruler.drawLabel(250, '250', 150, 'outer', 'foreground');
    expect(ctx.measureText).toHaveBeenCalledTimes(Array.from('250 bp').length);
  });

  test('falls back to protected horizontal labels in linear maps', () => {
    const cgv = viewer({
      ruler: {labelPosition: 'outside', labelOrientation: 'curved'},
    });
    cgv.format = 'linear';
    const ctx = cgv.canvas.context('foreground');
    const drawTextAlongArc = jest.spyOn(cgv.canvas, 'drawTextAlongArc');
    ctx.fillText.mockClear();
    ctx.strokeText.mockClear();

    cgv.ruler.drawLabel(250, '250', 150, 'outer', 'foreground');

    expect(drawTextAlongArc).not.toHaveBeenCalled();
    expect(ctx.strokeText).toHaveBeenCalledWith('250 bp', expect.any(Number), expect.any(Number));
    expect(ctx.fillText).toHaveBeenCalledWith('250 bp', expect.any(Number), expect.any(Number));
    expect(ctx.strokeText.mock.invocationCallOrder[0])
      .toBeLessThan(ctx.fillText.mock.invocationCallOrder[0]);
  });

  test('spaces printed numbers around each circular ring while retaining every tick', () => {
    const cgv = viewer({sequence: {length: 60000}, ruler: {font: 'sans-serif,plain,16'}});
    cgv.figure.apply({widthMm: 180, heightMm: 100, layout: {}});
    const ruler = cgv.ruler;
    ruler._majorTickStep = 5000;
    ruler._majorTicks = Array.from({length: 12}, (_, i) => (i + 1) * 5000);
    ruler._minorTicks = [];
    ruler._tickFormater = ruler._createTickFormatter(5000);
    ruler._curvedLabelMeasurementCache.clear();
    const ctx = cgv.canvas.context('foreground');
    ctx.measureText.mockImplementation(text => ({width: text === ' ' ? 4 : text.length * 8}));
    const draw = jest.spyOn(ruler, 'drawLabel').mockImplementation(() => {});
    const tick = jest.spyOn(cgv.canvas, 'radiantLine').mockImplementation(() => {});
    ruler.drawForCenterOffset(100, 'inner', true, 'foreground');
    expect(draw.mock.calls.map(([bp]) => bp)).toEqual([10000, 20000, 30000, 40000, 50000, 60000]);
    expect(tick.mock.calls.map(call => call[1])).toEqual([1, ...ruler.majorTicks]);
    draw.mockClear();
    ruler.drawForCenterOffset(200, 'outer', true, 'foreground');
    expect(draw.mock.calls.map(([bp]) => bp)).toEqual(ruler.majorTicks);
    expect(ruler._spacedCircularTicks(ctx, 1, 'inner').size).toBe(0);
    ruler.labelOrientation = 'horizontal';
    const horizontal = [...ruler._spacedCircularTicks(ctx, 65, 'inner')];
    expect(horizontal.length).toBeGreaterThan(1);
    expect(horizontal.length).toBeLessThan(ruler.majorTicks.length);
    expect([...ruler._spacedCircularTicks(ctx, 300, 'outer')]).toEqual(expect.arrayContaining(ruler.majorTicks));
  });

  test.each([['inside', -32], ['outside', 32]])('clears the %s linear ruler with a map caption', (labelPosition, mapOffset) => {
    const cgv = viewer({ruler: {labelPosition, font: 'serif,italic,24'}});
    cgv.format = 'linear';
    const position = {lengthPercent: 50, mapOffset};
    const caption = cgv.addCaptions({name: 'Region', position, anchor: 'middle-center', font: 'serif,bold,32'})[0];
    const size = {widthMm: 160, heightMm: 100};
    cgv.figure.apply({...size, layout: {boxPaddingMm: 3}});
    cgv.drawFull();
    const box = caption.box;
    const naturalY = () => caption.position.y - box.height / 2;
    const placedY = box.y;
    expect((placedY - naturalY()) * Math.sign(-mapOffset)).toBeGreaterThan(0);
    expect(box.centerX).toBeCloseTo(caption.position.x);
    expect(box.containsPt(box.centerX, placedY + box.height / 2)).toBe(true);
    box.refresh(true);
    expect(box.y).toBe(placedY);
    const erase = jest.spyOn(box, 'clear');
    caption.draw();
    expect(erase).not.toHaveBeenCalled();
    const saved = cgv.io.toJSON();
    expect(saved.cgview.captions[0].position).toEqual(position);
    cgv.io.loadJSON(saved);
    expect(cgv.captions(1).box.y).toBeCloseTo(placedY);
    cgv.ruler.update({visible: false});
    cgv.drawFull();
    const loaded = cgv.captions(1);
    expect(loaded.box.centerY).toBeCloseTo(loaded.position.y);
    cgv.ruler.update({visible: true});
    cgv.figure.apply({...size, layout: null});
    expect(loaded.box.centerY).toBeCloseTo(loaded.position.y);
  });

  test('draws the ruler on the foreground after map data and track labels', () => {
    const cgv = viewer();
    const drawSlots = jest.spyOn(cgv.layout, 'drawAllSlots').mockImplementation(() => {});
    const drawSequence = jest.spyOn(cgv.sequence, 'draw').mockImplementation(() => {});
    const drawTrackLabels = jest.spyOn(cgv.layout._trackLabelRenderer, 'draw').mockImplementation(() => {});
    const drawRuler = jest.spyOn(cgv.ruler, 'draw').mockImplementation(() => {});

    cgv.layout.drawExport();

    expect(drawSlots.mock.invocationCallOrder[0]).toBeLessThan(drawRuler.mock.invocationCallOrder[0]);
    expect(drawSequence.mock.invocationCallOrder[0]).toBeLessThan(drawRuler.mock.invocationCallOrder[0]);
    expect(drawTrackLabels.mock.invocationCallOrder[0]).toBeLessThan(drawRuler.mock.invocationCallOrder[0]);
    expect(drawRuler).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'foreground', true);
  });
});
