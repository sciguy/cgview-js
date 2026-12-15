import Color from '../src/Color';
import Viewer from '../src/Viewer';

const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const itemFor = viewer => viewer.legend.items('Automatic');
const swatch = viewer => itemFor(viewer).swatchColor.rgbaString;
const sources = viewer => viewer.theme.toJSON().legendAssignments;
const luminance = value => {
  const {r, g, b} = new Color(value).rgb;
  const channels = [r, g, b].map(channel => {
    const scaled = channel / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
};
const contrast = (first, second) => {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
};

describe('Theme colors with custom backgrounds', () => {
  let cgv;
  let loaded;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div><div id="loaded"></div>';
    cgv = new Viewer('#map', {
      sequence: {length: 2400}, legend: {items: [{name: 'Automatic'}, {name: 'Seed'}]},
    });
    cgv.theme.apply({
      id: 'paper',
      palette: {
        light: ['#222222'],
        dark: ['#727272']
      },
      legendColors: {},
      colorOrder: []
    }, {draw: false, mode: 'light', legendAssignments: {automatic: ['#222222', 'light'], seed: 0}});
    loaded = new Viewer('#loaded');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  const setBackgrounds = viewer => {
    viewer.settings.update({backgroundColor: '#555555'});
    viewer.legend.update({backgroundColor: '#555555'});
  };

  test('inherited backgrounds follow the map across mode changes and reloads', () => {
    cgv.theme.apply('classic', {draw: false});
    const [caption, fixed] = cgv.addCaptions([{name: 'Inherited'}, {name: 'Fixed'}]);
    // The light map and the preset panels start with identical colors.
    const panelColor = fixed.backgroundColor.rgbaString;
    expect(panelColor).toBe(cgv.settings.backgroundColor.rgbaString);
    caption.update({backgroundColor: undefined});
    cgv.legend.update({backgroundColor: undefined});
    cgv.theme.toggleMode({draw: false});
    const saved = savedMap(cgv);
    expect(saved.cgview.legend).not.toHaveProperty('backgroundColor');
    expect(saved.cgview.captions[0]).not.toHaveProperty('backgroundColor');
    expect(saved.cgview.captions[1]).toHaveProperty('backgroundColor');
    expect(saved.cgview.theme.overrides).toBeUndefined();

    loaded.io.loadJSON(saved);
    loaded.theme.toggleMode({draw: false});
    loaded.settings.update({backgroundColor: 'rgba(1,2,3,0.4)'});
    expect(loaded.legend.backgroundColor).toBe(loaded.settings.backgroundColor);
    expect(loaded.captions(1).backgroundColor).toBe(loaded.settings.backgroundColor);
    expect(loaded.captions(2).backgroundColor.rgbaString).toBe(panelColor);
    loaded.theme.apply('modern', {draw: false});
    expect(loaded.legend.toJSON()).toHaveProperty('backgroundColor');
    expect(loaded.captions(1).toJSON()).toHaveProperty('backgroundColor');
  });

  test('an omitted background supersedes a stale saved color override', () => {
    const [caption] = cgv.addCaptions({name: 'Title'});
    caption.update({backgroundColor: '#ff8800'});
    cgv.legend.update({backgroundColor: '#ff8800'});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.overrides.legend.backgroundColor).toBeDefined();
    expect(saved.cgview.theme.overrides.captions[0].backgroundColor).toBeDefined();
    delete saved.cgview.legend.backgroundColor;
    delete saved.cgview.captions[0].backgroundColor;
    loaded.io.loadJSON(saved);
    loaded.theme.toggleMode({draw: false});
    expect(loaded.theme.toJSON().overrides).toBeUndefined();
    expect(loaded.legend.backgroundColor).toBe(loaded.settings.backgroundColor);
    expect(loaded.captions(1).backgroundColor).toBe(loaded.settings.backgroundColor);
  });

  test('mode changes and repeated reloads retain automatic sources and opacity', () => {
    itemFor(cgv).swatchColor.opacity = 0.4;
    const light = swatch(cgv);
    const assignments = sources(cgv);
    cgv.theme.setMode('dark', {draw: false});
    setBackgrounds(cgv);
    for (let cycle = 0; cycle < 3; cycle++) {
      cgv.theme.setMode('light', {draw: false});
      expect(swatch(cgv)).toBe(light);
      cgv.theme.setMode('dark', {draw: false});
      const saved = savedMap(cgv);
      const dark = swatch(cgv);
      cgv.io.loadJSON(saved);
      expect(swatch(cgv)).toBe(dark);
      expect(cgv.theme.toJSON().overrides).toEqual(saved.cgview.theme.overrides);
      expect(cgv.theme.overrides.legendItems).toBeUndefined();
      expect(sources(cgv)).toEqual(assignments);
      expect(itemFor(cgv).swatchColor.opacity).toBe(0.4);
    }
    cgv.theme.setMode('light', {draw: false});
    expect(swatch(cgv)).toBe('rgba(34,34,34,0.4)');
  });

  test.each(['settings', 'legend', 'both'])('%s background edits immediately refresh automatic derived colors', target => {
    cgv.theme.setMode('dark', {draw: false});
    const before = swatch(cgv);
    const assignments = sources(cgv);
    const updates = jest.fn();
    cgv.on('theme-update.background-test', updates);
    if (target === 'both') setBackgrounds(cgv);
    else cgv[target].update({backgroundColor: '#555555'});

    expect(swatch(cgv)).not.toBe(before);
    expect(contrast(swatch(cgv), cgv.settings.backgroundColor.rgbaString)).toBeGreaterThanOrEqual(3);
    expect(contrast(swatch(cgv), cgv.legend.backgroundColor.rgbaString)).toBeGreaterThanOrEqual(3);
    expect(sources(cgv)).toEqual(assignments);
    expect(cgv.theme.overrides.legendItems).toBeUndefined();
    expect(updates).toHaveBeenCalledTimes(target === 'both' ? 2 : 1);
    const saved = savedMap(cgv);
    loaded.io.loadJSON(saved);
    expect(swatch(loaded)).toBe(swatch(cgv));
    expect(loaded.theme.toJSON().overrides).toEqual(saved.cgview.theme.overrides);
  });

  test('background edits leave automatic colors exact in their authored appearance', () => {
    const light = swatch(cgv);
    const assignments = sources(cgv);
    setBackgrounds(cgv);
    expect(swatch(cgv)).toBe(light);
    expect(sources(cgv)).toEqual(assignments);
    expect(cgv.theme.overrides.legendItems).toBeUndefined();
  });

  test('dark-authored automatic colors refresh in light mode and retain their original dark source', () => {
    cgv.theme.apply({
      palette: {
        light: ['#919191'],
        dark: ['#dddddd']
      },
      legendColors: {},
      colorOrder: []
    }, {draw: false, mode: 'dark', legendAssignments: {automatic: ['#dddddd', 'dark'], seed: 0}});
    const dark = swatch(cgv);
    const assignments = sources(cgv);
    cgv.theme.setMode('light', {draw: false});
    const before = swatch(cgv);
    cgv.settings.update({backgroundColor: '#aaaaaa'});
    cgv.legend.update({backgroundColor: '#aaaaaa'});
    expect(swatch(cgv)).not.toBe(before);
    expect(contrast(swatch(cgv), '#aaaaaa')).toBeGreaterThanOrEqual(3);
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.overrides.legendItems).toBeUndefined();
    expect(sources(loaded)).toEqual(assignments);
    loaded.theme.setMode('dark', {draw: false});
    expect(swatch(loaded)).toBe(dark);
  });

  test('restoring preset backgrounds restores the derived shade without drift', () => {
    cgv.theme.setMode('dark', {draw: false});
    const dark = swatch(cgv);
    const assignments = sources(cgv);
    for (let cycle = 0; cycle < 3; cycle++) {
      setBackgrounds(cgv);
      cgv.settings.update({backgroundColor: cgv.theme.current.settings.backgroundColor});
      cgv.legend.update({backgroundColor: cgv.theme.current.legend.backgroundColor});
      expect(swatch(cgv)).toBe(dark);
      expect(sources(cgv)).toEqual(assignments);
      expect(cgv.theme.customized).toBe(false);
    }
  });

  test('manual swatch colors stay exact in their authored appearance during background edits', () => {
    cgv.theme.setMode('dark', {draw: false});
    itemFor(cgv).update({swatchColor: 'rgba(10,20,30,0.35)'});
    const overrides = cgv.theme.overrides.legendItems;
    setBackgrounds(cgv);
    expect(swatch(cgv)).toBe('rgba(10,20,30,0.35)');
    expect(cgv.theme.overrides.legendItems).toEqual(overrides);
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    expect(swatch(loaded)).toBe('rgba(10,20,30,0.35)');
    expect(loaded.theme.overrides.legendItems).toEqual(overrides);
  });

  test('refreshes derived foreground overrides against map, legend, and caption backgrounds', () => {
    const caption = cgv.addCaptions({name: 'Title'})[0];
    cgv.ruler.update({color: 'rgba(34,34,34,0.3)'});
    cgv.legend.update({defaultFontColor: '#222222'});
    caption.update({fontColor: 'rgba(34,34,34,0.4)'});
    itemFor(cgv).update({fontColor: 'rgba(34,34,34,0.5)'});
    const overrides = cgv.theme.overrides;
    cgv.theme.setMode('dark', {draw: false});
    setBackgrounds(cgv);
    caption.update({backgroundColor: '#555555'});
    for (const color of [cgv.ruler.color, cgv.legend.defaultFontColor, caption.fontColor, itemFor(cgv).fontColor]) {
      expect(contrast(color.rgbaString, '#555555')).toBeGreaterThanOrEqual(3);
    }
    const saved = savedMap(cgv);
    loaded.io.loadJSON(saved);
    expect(loaded.theme.toJSON().overrides).toEqual(saved.cgview.theme.overrides);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.ruler.color.rgbaString).toBe('rgba(34,34,34,0.3)');
    expect(loaded.captions()[0].fontColor.rgbaString).toBe('rgba(34,34,34,0.4)');
    expect(itemFor(loaded).fontColor.rgbaString).toBe('rgba(34,34,34,0.5)');
    expect(loaded.theme.overrides.ruler).toEqual(overrides.ruler);
    expect(loaded.theme.overrides.legendItems).toEqual(overrides.legendItems);
  });

  test.each(['setter', 'Color'])('synchronizes direct %s background edits before saving concrete colors', method => {
    cgv.theme.setMode('dark', {draw: false});
    const dark = swatch(cgv);
    const assignments = sources(cgv);
    for (const record of [cgv.settings, cgv.legend]) {
      if (method === 'setter') record.backgroundColor = '#555555';
      else record.backgroundColor.setColor('#555555');
    }
    const saved = savedMap(cgv);
    expect(swatch(cgv)).not.toBe(dark);
    expect(saved.cgview.legend.items[0].swatchColor).toBe(swatch(cgv));
    expect(saved.cgview.theme.legendAssignments).toEqual(assignments);
    loaded.io.loadJSON(saved);
    expect(swatch(loaded)).toBe(swatch(cgv));
    expect(loaded.theme.overrides.legendItems).toBeUndefined();
    loaded.theme.setMode('light', {draw: false});
    expect(swatch(loaded)).toBe('rgba(34,34,34,1)');
  });

  test('captures simultaneous foreground edits before refreshing derived colors', () => {
    const caption = cgv.addCaptions({name: 'Title'})[0];
    cgv.theme.setMode('dark', {draw: false});
    cgv.settings.backgroundColor.setColor('#555555');
    cgv.legend.backgroundColor = '#555555';
    itemFor(cgv).swatchColor = 'rgba(1,2,3,0.4)';
    caption.update({backgroundColor: '#555555', fontColor: 'rgba(4,5,6,0.5)'});
    expect(swatch(cgv)).toBe('rgba(1,2,3,0.4)');
    expect(caption.fontColor.rgbaString).toBe('rgba(4,5,6,0.5)');
    const saved = savedMap(cgv);
    loaded.io.loadJSON(saved);
    expect(loaded.theme.toJSON().overrides).toEqual(saved.cgview.theme.overrides);
    expect(swatch(loaded)).toBe(swatch(cgv));
  });

  test('new categories use final backgrounds without replacing existing assignments', () => {
    cgv.theme.setMode('dark', {draw: false});
    const automatic = sources(cgv).automatic;
    setBackgrounds(cgv);
    const existing = swatch(cgv);
    const added = cgv.legend.addItems({name: 'Another category'})[0];
    // Expanded palettes use the existing 2.5 minimum; adapted sources use 3.
    expect(contrast(added.swatchColor.rgbaString, '#555555')).toBeGreaterThanOrEqual(2.5);
    expect(added.swatchColor.rgbaString).not.toBe(existing);
    expect(swatch(cgv)).toBe(existing);
    expect(sources(cgv).automatic).toEqual(automatic);
    const saved = savedMap(cgv);
    loaded.io.loadJSON(saved);
    expect(loaded.theme.overrides.legendItems).toBeUndefined();
    expect(sources(loaded)).toEqual(saved.cgview.theme.legendAssignments);
    loaded.theme.setMode('light', {draw: false});
    expect(swatch(loaded)).toBe('rgba(34,34,34,1)');
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.legend.items('Another category').swatchColor.rgbaString).toBe(added.swatchColor.rgbaString);
    expect(sources(loaded)).toEqual(saved.cgview.theme.legendAssignments);
  });

  test('keeps actual edits to saved swatches authoritative with custom backgrounds', () => {
    cgv.theme.setMode('dark', {draw: false});
    setBackgrounds(cgv);
    const saved = savedMap(cgv);
    saved.cgview.legend.items[0].swatchColor = 'rgba(255,136,0,0.4)';
    loaded.io.loadJSON(saved);
    expect(swatch(loaded)).toBe('rgba(255,136,0,0.4)');
    expect(loaded.theme.overrides.legendItems.automatic).toEqual({
      color: 'rgba(255,136,0,0.4)', authoredMode: 'dark',
    });
    expect(sources(loaded)).toEqual(saved.cgview.theme.legendAssignments);
    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    expect(swatch(loaded)).toBe('rgba(255,136,0,0.4)');
  });

  test('background refresh honors outer draw suppression and does not treat opacity edits as RGB edits', () => {
    cgv.theme.setMode('dark', {draw: false});
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    cgv.batchUpdates(() => setBackgrounds(cgv), {draw: false});
    expect(draw).not.toHaveBeenCalled();
    const before = swatch(cgv);
    const overrides = cgv.theme.overrides;
    cgv.settings.backgroundColor.opacity = 0.25;
    cgv.legend.backgroundColor.opacity = 0;
    itemFor(cgv).swatchColor.opacity = 0.4;
    const saved = savedMap(cgv);
    expect(itemFor(cgv).swatchColor.rgbString).toBe(new Color(before).rgbString);
    expect(cgv.theme.overrides).toEqual(overrides);
    loaded.io.loadJSON(saved);
    expect(swatch(loaded)).toBe(swatch(cgv));
    expect(itemFor(loaded).swatchColor.opacity).toBe(0.4);
  });
});
