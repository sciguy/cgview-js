import ProkseeThemes from '../src/themes/ProkseeThemes';
import Color from '../src/Color';
import Viewer from '../src/Viewer';
import {Themes, themeForMode} from '../src/PluginTheme';
import {decodeTheme} from '../src/ThemeSchema';
// Captured before implementation from 71e65d7, covering all 29 reviewed presets.
import baseline from './fixtures/theme-preset-baseline.json';
import example from './fixtures/compact-theme.json';
import ordinary from '../docs/test/maps/version_linear.1.6.json';

const copy = value => JSON.parse(JSON.stringify(value));
const savedMap = viewer => copy(viewer.io.toJSON());
const rgb = value => new Color(value).rgbString;
const mapContent = viewer => {
  const {theme, created, updated, ...content} = savedMap(viewer).cgview;
  return content;
};

describe('Compact theme schema 1', () => {
  let cgv;
  let loaded;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div><div id="loaded"></div>';
    cgv = new Viewer('#map', {sequence: {length: 2400}, annotation: {color: '#123456'}});
    loaded = new Viewer('#loaded');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each(Object.keys(baseline))('%s archived definition retains its colors when the registered preset changes', id => {
    const definitions = {...Themes, ...ProkseeThemes};
    const presets = JSON.stringify(definitions);
    const pair = path => {
      const values = ['light', 'dark'].map(mode => path.split('.').reduce((value, key) => value[key], baseline[id][mode]));
      return values.every(value => value === null) ? null : values;
    };
    const archived = {
      id, name: definitions[id].name,
      colors: {
        background: pair('settings.backgroundColor'), panel: pair('captions.backgroundColor'),
        foreground: pair('captions.fontColor'), muted: pair('dividers.color'), backbone: pair('backbone.color'),
      },
      componentDefaults: {
        settings: {borderColor: pair('settings.borderColor')},
        backbone: {colorAlternate: pair('backbone.colorAlternate')},
        ruler: pair('ruler.color'), annotation: pair('annotation.color'),
        legend: {backgroundColor: pair('legend.backgroundColor'), defaultFontColor: pair('legend.defaultFontColor')},
      },
      palette: {light: baseline[id].light.legendItems.palette, dark: baseline[id].dark.legendItems.palette},
      legendColors: Object.fromEntries(Object.keys(baseline[id].light.legendItems.colors)
        .map(name => [name, pair(`legendItems.colors.${name}`)])),
    };
    const names = Object.keys(baseline[id].light.legendItems.colors);
    cgv.legend.addItems(names.map(name => ({name})));
    const caption = cgv.addCaptions({name: 'Baseline'})[0];
    for (const mode of ['light', 'dark']) {
      const expected = baseline[id][mode];
      cgv.theme.apply(archived, {mode, draw: false});
      for (const section of ['settings', 'backbone', 'ruler', 'annotation', 'legend']) {
        for (const [key, value] of Object.entries(expected[section])) {
          expect(cgv[section][key]?.rgbString ?? null).toBe(value === null ? null : rgb(value));
        }
      }
      expect(cgv.dividers.track.color.rgbString).toBe(rgb(expected.dividers.color));
      expect(cgv.dividers.slot.color.rgbString).toBe(rgb(expected.dividers.color));
      expect(caption.fontColor.rgbString).toBe(rgb(expected.captions.fontColor));
      expect(caption.backgroundColor.rgbString).toBe(rgb(expected.captions.backgroundColor));
      expect(cgv.legend.items().map(item => item.swatchColor.rgbString))
        .toEqual(names.map(name => rgb(expected.legendItems.colors[name])));
      expect(cgv.legend.items().every(item => item.usingDefaultFontColor)).toBe(true);
      const saved = savedMap(cgv);
      expect(saved.cgview.theme).toMatchObject({schemaVersion: 1, id, mode});
      expect(saved.cgview.theme.palette[mode]).toEqual(expected.legendItems.palette);
      for (const key of ['definition', 'description', 'colorOrder', 'overrides', 'legendAssignments']) {
        expect(saved.cgview.theme).not.toHaveProperty(key);
      }
      const before = mapContent(cgv);
      loaded.io.loadJSON(saved);
      expect(mapContent(loaded)).toEqual(before);
      expect(loaded.theme.matches(id)).toBe(false);
      expect(loaded.theme.customized).toBe(false);
      expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
      loaded.theme.setMode(mode === 'light' ? 'dark' : 'light', {draw: false});
      loaded.theme.setMode(mode, {draw: false});
      expect(mapContent(loaded)).toEqual(before);
    }
    expect(JSON.stringify({...Themes, ...ProkseeThemes})).toBe(presets);
  });

  test('the complete spec example restores direct defaults, separate sources, and allocation provenance', () => {
    const original = JSON.stringify(example);
    const {definition} = decodeTheme(example);
    cgv.legend.addItems(['CDS', 'Transport', 'New category'].map(name => ({name})));
    cgv.theme.apply(definition, {mode: example.mode, overrides: example.overrides,
      legendAssignments: example.legendAssignments, draw: false});
    expect(cgv.theme.toJSON()).toEqual(example);
    const before = mapContent(cgv);
    loaded.io.loadJSON(savedMap(cgv));
    expect(mapContent(loaded)).toEqual(before);
    expect(loaded.theme.toJSON()).toEqual(example);
    expect(themeForMode(loaded.theme.definition, 'dark').ruler.color).toBe('#b8c7dc');
    expect(loaded.legend.items('CDS').usingDefaultFontColor).toBe(false);
    expect(loaded.legend.items('Transport').usingDefaultFontColor).toBe(true);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.ruler.color.rgbString).toBe(rgb('#334455'));
    expect(loaded.legend.items('CDS').swatchColor.rgbString).toBe(rgb('#222222'));
    expect(loaded.legend.items('New category').swatchColor.rgbString).toBe(rgb('#6b85c9'));
    loaded.theme.setMode('dark', {draw: false});
    expect(mapContent(loaded)).toEqual(before);
    expect(JSON.stringify(example)).toBe(original);
  });

  test.each(['slot', 'track'])('loading a custom %s divider does not copy its source to the other divider', name => {
    cgv.dividers.track.update({mirror: false});
    cgv.theme.apply('modern', {mode: 'light', draw: false});
    cgv.dividers[name].update({color: 'rgba(100,120,80,0.6)'});
    const saved = savedMap(cgv);
    loaded.io.loadJSON(saved);
    expect(mapContent(loaded)).toEqual(mapContent(cgv));
    expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
    for (const mode of ['dark', 'light', 'dark']) {
      cgv.theme.setMode(mode, {draw: false});
      loaded.theme.setMode(mode, {draw: false});
      expect(mapContent(loaded)).toEqual(mapContent(cgv));
      expect(loaded.theme.toJSON()).toEqual(cgv.theme.toJSON());
    }
  });

  test('legend items inherit the complete default color until an explicit font color is set', () => {
    cgv.legend.addItems(['A', 'B', 'C'].map(name => ({name})));
    cgv.theme.apply(ProkseeThemes.aurora, {mode: 'light', draw: false});
    cgv.legend.items('C').update({fontColor: 'rgba(3,4,5,0.4)'});
    cgv.legend.update({defaultFontColor: 'rgba(51,68,85,0.6)'});
    const sources = cgv.theme.toJSON().overrides;
    expect(Object.keys(sources)).toEqual(['legend', 'legendItemFonts']);
    expect(sources.legend.defaultFontColor).toEqual(['rgba(51,68,85,0.6)', 'light']);
    expect(sources.legendItemFonts).toEqual({c: ['rgba(3,4,5,0.4)', 'light']});
    for (const mode of ['dark', 'light', 'dark', 'light']) {
      cgv.theme.setMode(mode, {draw: false});
      cgv.io.loadJSON(savedMap(cgv));
      expect(cgv.theme.toJSON().overrides).toEqual(sources);
      expect(cgv.legend.items().map(item => item.usingDefaultFontColor)).toEqual([true, true, false]);
      expect(cgv.legend.items().map(item => item.fontColor.opacity)).toEqual([0.6, 0.6, 0.4]);
    }
    const item = cgv.legend.items('C');
    item.update({swatchColor: '#abcdef', name: 'C.2'});
    expect(cgv.theme.toJSON().overrides.legendItemFonts['c.2']).toEqual(sources.legendItemFonts.c);
    item.update({fontColor: undefined});
    expect(cgv.theme.toJSON().overrides).not.toHaveProperty('legendItemFonts');
    expect(item.fontColor.rgbaString).toBe(cgv.legend.defaultFontColor.rgbaString);
    expect(cgv.theme.toJSON().overrides.legendItems['c.2']).toBeDefined();
    cgv.legend.removeItems(item);
    expect(cgv.theme.toJSON().overrides).toEqual({legend: sources.legend});
  });

  test.each([0, 0.3])('changing inherited text opacity to %s records one explicit font color', opacity => {
    const [edited, sibling] = cgv.legend.addItems([{name: 'A'}, {name: 'B'}]);
    cgv.theme.apply('modern', {mode: 'light', draw: false});
    const original = cgv.legend.defaultFontColor.rgbaString;
    edited.fontColor.opacity = opacity;
    const explicit = edited.fontColor.rgbaString;
    expect(sibling.fontColor.rgbaString).toBe(original);
    expect(edited.usingDefaultFontColor).toBe(false);
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.overrides.legendItemFonts).toEqual({a: [explicit, 'light']});
    expect(saved.cgview.legend.items[0].fontColor).toBe(explicit);
    expect(saved.cgview.legend.items[1]).not.toHaveProperty('fontColor');

    loaded.io.loadJSON(saved);
    for (const mode of ['dark', 'light']) {
      loaded.theme.setMode(mode, {draw: false});
      expect(loaded.legend.items('A').fontColor.opacity).toBe(opacity);
      expect(loaded.legend.items('A').usingDefaultFontColor).toBe(false);
      expect(loaded.legend.items('B').fontColor.rgbaString).toBe(loaded.legend.defaultFontColor.rgbaString);
      expect(loaded.legend.items('B').usingDefaultFontColor).toBe(true);
    }
    expect(loaded.legend.items('A').fontColor.rgbaString).toBe(explicit);
  });

  test('nullable component defaults and opting out of an explicit theme-wide item font survive', () => {
    const definition = { ...Themes.modern,
      componentDefaults: { ...Themes.modern.componentDefaults,
        annotation: null,
        legendItemFonts: ['#123456', '#f3f4f6']
      },
      palette: {
        light: ['#4e79a7', '#cb803b', '#e15759', '#5b9c97', '#59a14f', '#edc948', '#b07aa1', '#d37580', '#9c755f', '#7f8c8d', '#356e74', '#5b4f8a'],
        dark: ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#7f8c8d', '#83c3c8', '#a59fd7']
      },
      legendColors: {
        cds: 0,
        'gc content': 3,
        'gc skew+': 4,
        'gc skew-': 5,
        orf: 6,
        rrna: 2,
        trna: 1
      }
    };
    cgv.legend.addItems([{name: 'A'}, {name: 'B'}]);
    cgv.theme.apply(definition, {mode: 'light', draw: false});
    expect(cgv.annotation.color).toBeUndefined();
    cgv.legend.defaultFontColor.opacity = 0.2;
    cgv.legend.items('A').update({fontColor: undefined});
    const compact = cgv.theme.toJSON();
    expect(compact.componentDefaults.annotation).toBeNull();
    expect(compact.componentDefaults.legendItemFonts).toEqual(['#123456', '#f3f4f6']);
    expect(compact.overrides.legendItemFonts.a).toEqual([null, 'light']);
    loaded.io.loadJSON(savedMap(cgv));
    for (const mode of ['dark', 'light']) {
      loaded.theme.setMode(mode, {draw: false});
      expect(loaded.annotation.color).toBeUndefined();
      expect(loaded.legend.items('A').usingDefaultFontColor).toBe(true);
      expect(loaded.legend.items('B').usingDefaultFontColor).toBe(false);
      expect(loaded.legend.items('A').fontColor.opacity).toBe(0.2);
    }
    expect(loaded.theme.toJSON()).toEqual(compact);
  });

  test('signed categories with trailing separators keep their palette indices across reloads', () => {
    const names = ['GC Skew+', 'GC Skew-', 'GC_skew_+_', 'GC_skew_-_'];
    cgv.legend.addItems(names.map(name => ({name})));
    cgv.theme.apply({legendColors: {'GC_skew_+_': 0, 'GC_skew_-_': 1}}, {draw: false});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.legendColors).toEqual({'gc skew+': 0, 'gc skew-': 1});
    expect(saved.cgview.theme).not.toHaveProperty('legendAssignments');

    loaded.io.loadJSON(saved);
    expect(loaded.theme.matches(cgv.theme.definition)).toBe(true);
    loaded.theme.setMode('dark', {draw: false});
    const [positive, negative] = saved.cgview.theme.palette.dark.map(rgb);
    expect(loaded.legend.items().map(item => item.swatchColor.rgbString))
      .toEqual([positive, negative, positive, negative]);
  });

  test('normalizes one-appearance seeds once and keeps generated source colors reversible', () => {
    cgv.legend.addItems(['Alpha', 'Beta', 'Gamma'].map(name => ({name})));
    cgv.theme.apply({
      palette: {
        light: ['#222222'],
        dark: ['#727272']
      }
    }, {draw: false});
    const initial = cgv.theme.toJSON();
    const assignments = initial.legendAssignments;
    expect(Object.values(assignments).filter(Number.isInteger)).toHaveLength(1);
    const generated = Object.entries(assignments).filter(([, value]) => Array.isArray(value));
    expect(generated).toHaveLength(2);
    expect(cgv.theme.customized).toBe(false);
    cgv.theme.setMode('dark', {draw: false});
    cgv.settings.update({backgroundColor: '#555555'});
    cgv.legend.update({backgroundColor: '#555555'});
    expect(cgv.theme.toJSON().palette).toEqual(initial.palette);
    expect(cgv.theme.toJSON().legendAssignments).toEqual(assignments);
    const before = mapContent(cgv);
    loaded.io.loadJSON(savedMap(cgv));
    expect(mapContent(loaded)).toEqual(before);
    loaded.theme.setMode('light', {draw: false});
    generated.forEach(([name, source]) => {
      expect(loaded.legend.items(name).swatchColor.rgbString).toBe(rgb(source[0]));
    });
    loaded.legend.addItems({name: 'Delta'});
    for (const [name, source] of Object.entries(assignments)) {
      expect(loaded.theme.toJSON().legendAssignments[name]).toEqual(source);
    }
    expect(loaded.theme.toJSON().overrides).not.toHaveProperty('legendItems');
  });

  test('component font inheritance remains authoritative even when RGB equals the legend default', () => {
    cgv.legend.addItems({name: 'A'});
    cgv.theme.apply('modern', {mode: 'light', draw: false});
    const saved = savedMap(cgv);
    saved.cgview.legend.items[0].fontColor = saved.cgview.legend.defaultFontColor;
    loaded.io.loadJSON(saved);
    expect(loaded.legend.items('A').usingDefaultFontColor).toBe(false);
    expect(loaded.theme.toJSON().overrides.legendItemFonts.a).toEqual([saved.cgview.legend.defaultFontColor, 'light']);
    const explicit = savedMap(loaded);
    delete explicit.cgview.legend.items[0].fontColor;
    loaded.io.loadJSON(explicit);
    expect(loaded.legend.items('A').usingDefaultFontColor).toBe(true);
    expect(loaded.theme.toJSON()).not.toHaveProperty('overrides');
  });

  test('omits unnecessary null font sources while retaining explicit named colors', () => {
    cgv.legend.addItems({name: 'A', swatchColor: '#123456'});
    cgv.theme.apply({
      legendColors: {
        a: ['#123456', '#abcdef']
      }
    }, {draw: false,
      overrides: {legendItemFonts: {a: [null, 'light']}}});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.legendColors.a).toEqual(['#123456', '#abcdef']);
    expect(saved.cgview.theme).not.toHaveProperty('overrides');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.legend.items('A').swatchColor.rgbString).toBe(rgb('#123456'));
    expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
  });

  test.each(['light', 'dark'])('scalar null defaults preserve inheritance in both modes when starting in %s', mode => {
    cgv.legend.addItems({name: 'A', fontColor: 'rgba(18,52,86,0.35)'});
    cgv.settings.update({borderColor: 'rgba(18,52,86,0.4)'});
    const definition = {
      description: 'Display-only description',
      colors: {foreground: ['#123456', '#abcdef']},
      componentDefaults: {annotation: null, legendItemFonts: null, settings: {borderColor: null}},
    };
    const original = JSON.stringify(definition);
    cgv.theme.apply(definition, {mode, draw: false});
    for (const next of [mode, mode === 'light' ? 'dark' : 'light', mode]) {
      cgv.theme.setMode(next, {draw: false});
      const profile = themeForMode(definition, next);
      expect(profile.annotation.color).toBeNull();
      expect(profile.settings.borderColor).toBeNull();
      expect(profile.legendItems.fontColor).toBeNull();
      expect(cgv.ruler.color.rgbString).toBe(rgb(profile.ruler.color));
      expect(cgv.annotation.color).toBeUndefined();
      expect(cgv.settings.borderColor).toBeUndefined();
      expect(cgv.legend.items('A').usingDefaultFontColor).toBe(true);
      expect(cgv.legend.items('A').fontColor.rgbaString).toBe(cgv.legend.defaultFontColor.rgbaString);
      const saved = savedMap(cgv);
      expect(saved.cgview.theme.componentDefaults.annotation).toBeNull();
      expect(saved.cgview.theme).not.toHaveProperty('description');
      loaded.io.loadJSON(saved);
      expect(mapContent(loaded)).toEqual(mapContent(cgv));
      expect(loaded.theme.toJSON()).toEqual(saved.cgview.theme);
      expect(loaded.theme.customized).toBe(false);
      cgv.io.loadJSON(savedMap(loaded));
    }
    expect(JSON.stringify(definition)).toBe(original);
  });

  test.each([
    ['annotation null pair', {componentDefaults: {annotation: [null, null]}}],
    ['annotation light inheritance', {componentDefaults: {annotation: [null, '#ffffff']}}],
    ['annotation dark inheritance', {componentDefaults: {annotation: ['#123456', null]}}],
    ['border null pair', {componentDefaults: {settings: {borderColor: [null, null]}}}],
    ['border light automatic', {componentDefaults: {settings: {borderColor: [null, '#ffffff']}}}],
    ['border dark automatic', {componentDefaults: {settings: {borderColor: ['#123456', null]}}}],
    ['font null pair', {componentDefaults: {legendItemFonts: [null, null]}}],
    ['font mixed pair', {componentDefaults: {legendItemFonts: [null, '#ffffff']}}],
    ['null named color', {legendColors: {a: null}}],
    ['named null pair', {legendColors: {a: [null, null]}}],
    ['named light null', {legendColors: {a: [null, '#ffffff']}}],
    ['named dark null', {legendColors: {a: ['#123456', null]}}],
    ['null shared role', {colors: {foreground: null}}],
    ['null primary', {primary: null}],
    ['null ruler', {componentDefaults: {ruler: null}}],
    ['null caption text', {componentDefaults: {captions: {fontColor: null}}}],
  ])('rejects %s in public definition APIs before changing a map or registry', (label, definition) => {
    cgv.theme.apply('modern', {draw: false});
    cgv.update({dataHasChanged: false});
    const before = savedMap(cgv);
    expect(() => themeForMode(definition)).toThrow(/Theme/);
    expect(() => cgv.theme.register('invalid', definition)).toThrow(/Theme/);
    expect(() => cgv.theme.apply(definition, {draw: false})).toThrow(/Theme/);
    expect(cgv.theme.ids).not.toContain('invalid');
    expect(savedMap(cgv)).toEqual(before);
    expect(cgv.dataHasChanged).toBe(false);
  });

  test('duplicate RGB in one appearance never collapses paired positions or a manual source', () => {
    const definition = {
      palette: {
        light: ['#123456', '#123456'],
        dark: ['#abcdef', '#fedcba']
      },
      legendColors: {}
    };
    cgv.legend.addItems([{name: 'Automatic'}, {name: 'Manual'}]);
    cgv.theme.apply(definition, {mode: 'light', draw: false,
      legendAssignments: {automatic: 1}, overrides: {legendItems: {manual: ['#123456', 'light']}}});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.palette.light).toEqual(['#123456', '#123456']);
    loaded.io.loadJSON(saved);
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.legend.items('Automatic').swatchColor.rgbString).toBe(rgb('#fedcba'));
    expect(loaded.legend.items('Manual').swatchColor.rgbString).not.toBe(rgb('#abcdef'));
    expect(loaded.legend.items('Manual').swatchColor.rgbString).not.toBe(rgb('#fedcba'));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('Manual').swatchColor.rgbString).toBe(rgb('#123456'));
    expect(loaded.theme.toJSON().overrides.legendItems.manual).toEqual(['#123456', 'light']);
  });

  test('a manual edit back to its own seed retains its source rather than a reviewed partner', () => {
    const item = cgv.legend.addItems({name: 'Automatic'})[0];
    cgv.theme.apply({
      palette: {
        light: ['#123456'],
        dark: ['#fedcba']
      }
    }, {draw: false});
    item.update({swatchColor: '#654321'});
    item.update({swatchColor: '#123456'});
    const source = cgv.theme.toJSON().overrides.legendItems.automatic;
    expect(source).toEqual(['rgba(18,52,86,1)', 'light']);
    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbString).not.toBe(rgb('#fedcba'));
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.toJSON().overrides.legendItems.automatic).toEqual(source);
  });

  test('allocates distinct paired positions even when their light RGB values coincide', () => {
    cgv.legend.addItems([{name: 'A'}, {name: 'B'}]);
    cgv.theme.apply({
      palette: {
        light: ['#123456', '#123456'],
        dark: ['#abcdef', '#fedcba']
      }
    }, {draw: false});
    expect(new Set(Object.values(cgv.theme.toJSON().legendAssignments))).toEqual(new Set([0, 1]));
    expect(cgv.legend.items().map(item => item.swatchColor.rgbString)).toEqual([rgb('#123456'), rgb('#123456')]);
    cgv.legend.addItems({name: 'Generated'});
    expect(Array.isArray(cgv.theme.toJSON().legendAssignments.generated)).toBe(true);
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('dark', {draw: false});
    expect(new Set(loaded.legend.items().slice(0, 2).map(item => item.swatchColor.rgbString)))
      .toEqual(new Set([rgb('#abcdef'), rgb('#fedcba')]));
  });

  test('matching compares effective colors, ignores descriptions, and retains palette order and identity', () => {
    cgv.theme.apply('modern', {draw: false});
    expect(cgv.theme.matches({...Themes.modern, description: 'Display only',
      colors: {...Themes.modern.colors, foreground: Themes.modern.colors.foreground.map(rgb)}})).toBe(true);
    expect(cgv.theme.matches({ ...Themes.modern,
      name: 'Another name'
    })).toBe(false);
    expect(cgv.theme.matches({...Themes.modern, palette: {light: [...Themes.modern.palette.light].reverse(), dark: [...Themes.modern.palette.dark].reverse()}})).toBe(false);
  });

  test('prunes valid stale sources while retaining full item-name and caption-index identity', () => {
    const {definition} = decodeTheme(example);
    cgv.legend.addItems([{name: 'CDS.2'}, {name: 'CDS-2'}, {name: 'CDS_2'}]);
    cgv.addCaptions({name: '0'});
    cgv.theme.apply(definition, {draw: false, overrides: {
      legendItems: {'CDS.2': ['#123456', 'light'], 'CDS-2': ['#654321', 'dark'], retired: ['#fff', 'dark']},
      legendItemFonts: {'CDS_2': ['#abcdef', 'light'], retired: [null, 'light']},
      captions: {0: {fontColor: ['#123456', 'light']}, 12: {fontColor: ['#fff', 'dark']}},
    }});
    const saved = cgv.theme.toJSON();
    expect(Object.keys(saved.overrides.legendItems)).toEqual(['cds-2', 'cds.2']);
    expect(Object.keys(saved.overrides.legendItemFonts)).toEqual(['cds_2']);
    expect(Object.keys(saved.overrides.captions)).toEqual(['0']);
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.toJSON()).toEqual(saved);
  });

  test('ordinary released map JSON remains unthemed through conversion and reload', () => {
    const input = JSON.stringify(ordinary);
    cgv.theme.apply(ProkseeThemes.aurora, {draw: false});
    cgv.io.loadJSON(copy(ordinary));
    expect(cgv.theme.current).toBeUndefined();
    const before = mapContent(cgv);
    const saved = savedMap(cgv);
    expect(saved.cgview).not.toHaveProperty('theme');
    loaded.io.loadJSON(saved);
    expect(mapContent(loaded)).toEqual(before);
    expect(loaded.theme.current).toBeUndefined();
    expect(JSON.stringify(ordinary)).toBe(input);
  });
});
