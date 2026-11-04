import Color from '../src/Color';
import Viewer from '../src/Viewer';
import {Themes, themeForMode} from '../src/PluginTheme';

const rgba = value => new Color(value).rgbaString;
const snapshot = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const pairedTheme = () => ({
  id: 'paired', mode: 'light',
  legendItems: {colors: {cds: '#123456'}, palette: ['#345678', '#864210']},
  colorModes: {
    light: {legendItems: {colors: {cds: '#123456'}, palette: ['#345678', '#864210']}},
    dark: {legendItems: {colors: {cds: '#fedcba'}, palette: ['#78cdef', '#f5c065']}},
  },
});

describe('Authored theme color pairs', () => {
  test('returns exact named colors and palettes without mutating the source', () => {
    const source = pairedTheme();
    // Intentionally low contrast authored choices are not silently changed.
    source.colorModes.dark.legendItems.colors.cds = '#101010';
    const original = JSON.parse(JSON.stringify(source));
    const dark = themeForMode(source, 'dark');
    expect(dark.legendItems.colors.cds).toBe('#101010');
    expect(dark.legendItems.palette).toEqual(['#78cdef', '#f5c065']);
    expect(themeForMode(dark, 'light').legendItems).toEqual(source.legendItems);
    expect(source).toEqual(original);
  });

  test('copied presets adapt edited colors and replacement palettes independently', () => {
    const source = pairedTheme();
    source.legendItems.colors.cds = '#ff8800';
    source.legendItems.palette = ['#ee8844'];
    const dark = themeForMode(source, 'dark');
    expect(dark.legendItems.colors.cds).toBe('#ff8800');
    expect(dark.legendItems.palette).toEqual(['#ee8844']);
  });

  test('reviewed GC pairs remain exact, including low contrast and separate crimson appearances', () => {
    expect(themeForMode(Themes.modern, 'light').legendItems.colors['gc skew-']).toBe('#edc948');
    expect(themeForMode(Themes.copper, 'dark').legendItems.colors['gc skew-']).toBe('#9b7a5c');
    expect(themeForMode(Themes.deep_crimson, 'light').legendItems.colors['gc skew-']).toBe('#8c5a76');
    expect(themeForMode(Themes.deep_crimson, 'dark').legendItems.colors['gc skew-']).toBe('#d0a1ba');
  });
});

describe('Paired palettes through legend editing and persistence', () => {
  let cgv;
  let loaded;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div><div id="loaded"></div>';
    cgv = new Viewer('#map', {sequence: {length: 2400}});
    loaded = new Viewer('#loaded');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each(['light', 'dark'])('automatic seed assignments pair by position when first applied in %s', start => {
    const definition = pairedTheme();
    const items = cgv.legend.addItems([{name: 'One'}, {name: 'Two'}]);
    cgv.theme.apply(definition, {mode: start, draw: false});
    const original = items.map(item => item.swatchColor.rgbaString);
    const sources = cgv.theme.toJSON().legendAssignments;
    const indices = original.map(value => definition.colorModes[start].legendItems.palette.map(rgba).indexOf(value));
    expect([...indices].sort()).toEqual([0, 1]);
    items[0].swatchColor.opacity = 0.4;
    const other = start === 'light' ? 'dark' : 'light';
    cgv.theme.setMode(other, {draw: false});
    items.forEach((item, i) => {
      expect(item.swatchColor.rgbString).toBe(new Color(definition.colorModes[other].legendItems.palette[indices[i]]).rgbString);
    });
    expect(items[0].swatchColor.opacity).toBe(0.4);
    cgv.legend.addItems({name: 'Generated'});
    expect(cgv.theme.toJSON().legendAssignments.one).toEqual(sources.one);
    const saved = snapshot(cgv);
    loaded.io.loadJSON(saved);
    expect(loaded.theme.customized).toBe(false);
    for (const mode of ['light', 'dark']) {
      expect(loaded.theme.definition.colorModes[mode].legendItems.palette).toEqual(definition.colorModes[mode].legendItems.palette);
      expect(loaded.theme.definition.colorModes[mode].legendItems.colors).toEqual(definition.colorModes[mode].legendItems.colors);
    }
    for (let cycle = 0; cycle < 3; cycle++) {
      loaded.theme.setMode(start, {draw: false});
      loaded.legend.items().slice(0, 2).forEach((item, i) => {
        expect(item.swatchColor.rgbString).toBe(new Color(original[i]).rgbString);
      });
      loaded.theme.setMode(other, {draw: false});
      expect(loaded.legend.items('One').swatchColor.rgbaString).toBe(items[0].swatchColor.rgbaString);
      expect(loaded.theme.customized).toBe(false);
    }
  });

  test('a manual swatch matching a seed keeps its own source instead of the seed partner', () => {
    const item = cgv.legend.addItems({name: 'One'})[0];
    cgv.theme.apply(pairedTheme(), {draw: false});
    item.update({swatchColor: '#864210'});
    // Edit after assignment so this is a real override even if that seed was allocated.
    item.update({swatchColor: '#345678'});
    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbaString).not.toBe(rgba('#78cdef'));
    loaded.io.loadJSON(snapshot(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('One').swatchColor.rgbaString).toBe(rgba('#345678'));
  });

  test('ORF has a named palette pair in every preset through mode changes and reloads', () => {
    const [orf] = cgv.legend.addItems([{name: ' OrF '}, {name: 'ORF-2'}]);
    orf.swatchColor.opacity = 0.4;
    for (const id of Object.keys(Themes)) {
      cgv.theme.apply(id, {mode: 'light', draw: false});
      for (const mode of ['light', 'dark']) {
        cgv.theme.setMode(mode, {draw: false});
        const expected = themeForMode(Themes[id], mode).legendItems.palette[6];
        expect(orf.swatchColor.rgbString).toBe(new Color(expected).rgbString);
        expect(orf.swatchColor.opacity).toBe(0.4);
        const saved = snapshot(cgv);
        expect(saved.cgview.theme.legendColors.orf).toBe(6);
        expect(saved.cgview.theme.legendAssignments).not.toHaveProperty('orf');
        expect(saved.cgview.theme.legendAssignments).toHaveProperty('orf 2');
        loaded.io.loadJSON(saved);
        expect(loaded.legend.items(' OrF ').swatchColor.rgbaString).toBe(orf.swatchColor.rgbaString);
        expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
        expect(loaded.theme.customized).toBe(false);
        expect(loaded.theme.matches(id)).toBe(true);
      }
    }
  });

  test('all twelve preset seeds are available before generation and retain their paired positions on reload', () => {
    const items = cgv.legend.addItems(Array.from({length: 12}, (_, i) => ({name: `Category ${i + 1}`})));
    for (const id of Object.keys(Themes)) {
      cgv.theme.apply(id, {mode: 'dark', draw: false});
      const assignments = cgv.theme.toJSON().legendAssignments;
      expect(Object.values(assignments).sort((a, b) => a - b))
        .toEqual(Array.from({length: 12}, (_, i) => i));
      const overflow = cgv.legend.addItems({name: 'Overflow'})[0];
      expect(Array.isArray(cgv.theme.toJSON().legendAssignments.overflow)).toBe(true);
      expect(items.map(item => item.swatchColor.rgbString)).not.toContain(overflow.swatchColor.rgbString);
      for (const mode of ['light', 'dark']) {
        cgv.theme.setMode(mode, {draw: false});
        const palette = themeForMode(Themes[id], mode).legendItems.palette;
        items.forEach((item, i) => {
          expect(item.swatchColor.rgbString).toBe(new Color(palette[assignments[`category ${i + 1}`]]).rgbString);
        });
        const saved = snapshot(cgv);
        loaded.io.loadJSON(saved);
        expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
        expect(loaded.legend.items().map(item => item.swatchColor.rgbaString))
          .toEqual(cgv.legend.items().map(item => item.swatchColor.rgbaString));
        expect(loaded.theme.matches(id)).toBe(true);
        expect(loaded.theme.customized).toBe(false);
      }
      cgv.legend.removeItems(overflow);
    }
  });

  test('a copied preset with a replacement palette uses that palette for new dark categories', () => {
    const definition = pairedTheme();
    definition.legendItems = {colors: {}, palette: ['#dd8844']};
    cgv.theme.apply(definition, {mode: 'dark', draw: false});
    const item = cgv.legend.addItems({name: 'New'})[0];
    expect(item.swatchColor.rgbaString).toBe(rgba('#dd8844'));
  });
});
