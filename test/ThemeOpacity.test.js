import Color from '../src/Color';
import Viewer from '../src/Viewer';

const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const withOpacity = (value, opacity) => {
  const color = new Color(value);
  color.opacity = opacity;
  return color.rgbaString;
};
const fields = [
  ['settings', 'backgroundColor'],
  ['backbone', 'color'], ['backbone', 'colorAlternate'], ['ruler', 'color'],
  ['dividers.track', 'color'], ['dividers.slot', 'color'],
  ['annotation', 'color'], ['legend', 'backgroundColor'], ['legend', 'defaultFontColor'],
  ['caption', 'backgroundColor'], ['caption', 'fontColor'],
  ['item', 'swatchColor'],
];
const recordFor = (viewer, path) => {
  if (path === 'caption') return viewer.captions()[0];
  if (path === 'item') return viewer.legend.items()[0];
  return path.split('.').reduce((record, key) => record[key], viewer);
};

describe('Theme RGB and map opacity', () => {
  let cgv;
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    cgv = new Viewer('#map', {annotation: {color: '#123456'}});
    cgv.addCaptions({name: 'Title'});
    cgv.legend.addItems({name: 'CDS'});
    cgv.dividers.track.update({mirror: false});
    cgv.theme.apply('modern', {draw: false, mode: 'light'});
  });
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each(fields)('%s.%s keeps opacity through preset, mode, and JSON changes', (path, key) => {
    for (const opacity of [0, 0.35]) {
      const record = recordFor(cgv, path);
      record.update({[key]: withOpacity('#a12765', opacity)});
      cgv.theme.apply('modern', {draw: false});
      const expected = record[key].rgbaString;
      expect(record[key].opacity).toBe(opacity);
      expect(cgv.theme.customized).toBe(false);

      const loaded = new Viewer('#loaded-map');
      loaded.io.loadJSON(savedMap(cgv));
      expect(recordFor(loaded, path)[key].rgbaString).toBe(expected);
      expect(loaded.theme.customized).toBe(false);
      loaded.theme.setMode('dark', {draw: false});
      expect(recordFor(loaded, path)[key].opacity).toBe(opacity);
      loaded.theme.setMode('light', {draw: false});
      expect(recordFor(loaded, path)[key].rgbaString).toBe(expected);
      expect(loaded.theme.customized).toBe(false);
    }
  });

  test.each(fields)('%s.%s opacity-only edits do not customize the theme', (path, key) => {
    const record = recordFor(cgv, path);
    record.update({[key]: withOpacity(record[key].rgbaString, 0)});
    expect(cgv.theme.customized).toBe(false);
    const expected = record[key].rgbaString;
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(recordFor(loaded, path)[key].rgbaString).toBe(expected);
    expect(loaded.theme.customized).toBe(false);
  });

  test.each([0, 0.35])('explicit theme borders retain opacity %s through modes and JSON changes', opacity => {
    cgv.settings.update({borderColor: withOpacity('#a12765', opacity)});
    cgv.theme.apply({
      componentDefaults: {
        settings: {
          borderColor: ['#273d54', '#5e748d']
        }
      }
    }, {draw: false});
    const expected = withOpacity('#273d54', opacity);
    expect(cgv.settings.borderColor.rgbaString).toBe(expected);
    expect(cgv.theme.customized).toBe(false);
    cgv.settings.borderColor.opacity = 0.7;
    expect(cgv.theme.customized).toBe(false);
    cgv.settings.borderColor.opacity = opacity;

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.settings.borderColor.rgbaString).toBe(expected);
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.settings.borderColor.opacity).toBe(opacity);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.settings.borderColor.rgbaString).toBe(expected);
    expect(loaded.theme.customized).toBe(false);
  });

  test.each([0, 0.25])('overrides retain opacity %s when the theme defaults to automatic colors', opacity => {
    cgv.theme.apply({componentDefaults: {annotation: null}}, {draw: false});
    const color = withOpacity('#0c2238', opacity);
    cgv.settings.update({borderColor: color});
    cgv.annotation.update({color});
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.settings.borderColor.opacity).toBe(opacity);
    expect(cgv.annotation.color.opacity).toBe(opacity);

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.settings.borderColor.rgbaString).toBe(color);
    expect(loaded.annotation.color.rgbaString).toBe(color);
  });

  test('the latest opacity does not replace an RGB source authored in another mode', () => {
    const item = cgv.legend.items('CDS');
    item.update({swatchColor: 'rgba(34,34,34,0.4)'});
    const source = cgv.theme.overrides.legendItems.cds;
    cgv.theme.setMode('dark', {draw: false});
    item.swatchColor.opacity = 0.7;
    expect(cgv.theme.overrides.legendItems.cds).toEqual(source);
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('CDS').swatchColor.rgbaString).toBe('rgba(34,34,34,0.7)');
    expect(loaded.theme.customized).toBe(true);
    loaded.theme.apply('modern', {draw: false});
    expect(loaded.legend.items('CDS').swatchColor.opacity).toBe(0.7);
    expect(loaded.theme.customized).toBe(false);
  });

  test('external JSON opacity edits preserve the RGB source and latest opacity', () => {
    cgv.backbone.update({color: 'rgba(34,34,34,0.4)'});
    cgv.theme.setMode('dark', {draw: false});
    const saved = savedMap(cgv);
    const source = saved.cgview.theme.overrides.backbone.color;
    saved.cgview.backbone.color = withOpacity(saved.cgview.backbone.color, 0);
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.toJSON().overrides.backbone.color).toEqual(source);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe('rgba(34,34,34,0)');
  });

  test('a new item with matching text RGB and its own opacity has an explicit font color', () => {
    const fontColor = withOpacity(cgv.legend.defaultFontColor.rgbaString, 0.4);
    const item = cgv.legend.addItems({
      name: 'tRNA',
      swatchColor: withOpacity(cgv.theme.current.legendItems.colors.trna, 0.3),
      fontColor,
    })[0];
    const caption = cgv.addCaptions({
      name: 'Second', fontColor: withOpacity(cgv.theme.current.captions.fontColor, 0.5),
    })[0];
    expect(cgv.theme.customized).toBe(true);
    expect(cgv.theme.overrides).toEqual({legendItemFonts: {trna: {color: fontColor, authoredMode: 'light'}}});
    expect(item.swatchColor.opacity).toBe(0.3);
    expect(item.usingDefaultFontColor).toBe(false);
    expect(item.fontColor.opacity).toBe(0.4);
    expect(caption.fontColor.opacity).toBe(0.5);
  });

  test('applying a preset restores the full legend color and clears individual text overrides', () => {
    const item = cgv.legend.items('CDS');
    cgv.legend.defaultFontColor.opacity = 0.6;
    item.update({fontColor: withOpacity(cgv.legend.defaultFontColor.rgbaString, 0.3)});
    expect(item.usingDefaultFontColor).toBe(false);
    expect(cgv.theme.customized).toBe(true);
    cgv.theme.apply('modern', {draw: false});
    expect(cgv.theme.customized).toBe(false);
    expect(item.usingDefaultFontColor).toBe(true);
    expect(item.fontColor.opacity).toBe(0.6);
    expect(item.fontColor.rgbaString).toBe(cgv.legend.defaultFontColor.rgbaString);
  });

  test('includeDefaults keeps inherited text linked across reload and mode changes', () => {
    const saved = cgv.io.toJSON({includeDefaults: true});
    expect(saved.cgview.legend.items[0]).not.toHaveProperty('fontColor');
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(JSON.stringify(saved));
    const item = loaded.legend.items('CDS');
    expect(loaded.theme.overrides.legendItemFonts).toBeUndefined();
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.theme.customized).toBe(false);
    expect(item.usingDefaultFontColor).toBe(true);
    expect(item.fontColor.rgbaString).toBe(loaded.legend.defaultFontColor.rgbaString);
  });

  test('direct text edits survive default changes and retain the original RGB source across modes', () => {
    const item = cgv.legend.items('CDS');
    item.fontColor.opacity = 0.2;
    const expected = item.fontColor.rgbaString;
    cgv.legend.update({defaultFontColor: '#667788'});
    expect(item.fontColor.rgbaString).toBe(expected);
    item.fontColor.setColor('#aabbcc');
    expect(cgv.theme.overrides.legendItemFonts.cds.color).toBe('rgba(170,187,204,0.2)');
    cgv.theme.setMode('dark', {draw: false});
    item.fontColor.opacity = 0.5;
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('CDS').fontColor.rgbaString).toBe('rgba(170,187,204,0.5)');
  });

  test('theme alpha is ignored, including transparent palette seeds', () => {
    const items = cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    cgv.backbone.color.opacity = 0.4;
    items[0].swatchColor.opacity = 0.3;
    cgv.theme.apply({
      colors: {
        backbone: ['rgba(17,34,51,0)', 'rgba(101, 117, 138, 0)']
      },
      palette: {
        light: ['rgba(255,0,0,0)', 'rgba(255,0,0,0.8)', '#0000ff'],
        dark: ['rgba(255,0,0,0)', 'rgba(255,0,0,0.8)', '#7951f6']
      }
    }, {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe('rgba(17,34,51,0.4)');
    expect(new Set(items.map(item => item.swatchColor.rgbString))).toEqual(new Set(['rgb(255,0,0)', 'rgb(0,0,255)']));
    expect(items[0].swatchColor.opacity).toBe(0.3);
    expect(cgv.theme.customized).toBe(false);
  });

  test('unlinking dividers retains opacity without creating an RGB override or extra draw', () => {
    cgv.dividers.track.update({mirror: true});
    cgv.dividers.track.color.opacity = 0.3;
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    cgv.batchUpdates(() => cgv.dividers.track.update({mirror: false}));
    expect(draw).toHaveBeenCalledTimes(1);
    expect(cgv.dividers.track.color.opacity).toBe(0.3);
    expect(cgv.dividers.slot.color.opacity).toBe(0.3);
    expect(cgv.theme.customized).toBe(false);
  });

  test('center-line opacity stays with the viewer through theme and JSON changes', () => {
    cgv.centerLine.color.opacity = 0.2;
    cgv.theme.apply('modern', {draw: false});
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.centerLine.color.opacity).toBe(0.2);
    expect(cgv.theme.customized).toBe(false);
    cgv.io.loadJSON(savedMap(cgv));
    expect(cgv.centerLine.color.opacity).toBe(0.2);
  });
});
