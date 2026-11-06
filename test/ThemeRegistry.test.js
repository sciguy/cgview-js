import ProkseeThemes from '../src/themes/ProkseeThemes';
import Color from '../src/Color';
import {Themes, themeForMode} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = color => new Color(color).rgbaString;
const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const ocean = {
  id: 'ocean',
  name: 'Ocean',
  componentDefaults: {
    ruler: ['#123456', '#f3f4f6']
  }
};
const reverseKeys = value => {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reverseKeys(entry)]));
};

describe('Map themes and registered presets', () => {
  let source;
  let cgv;

  const mapWithTheme = definition => {
    source.theme.apply(definition, {draw: false, mode: 'light'});
    return savedMap(source);
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="source"></div><div id="map"></div>';
    source = new Viewer('#source', {sequence: {length: 2400}, legend: {items: [{name: 'CDS'}]}});
    cgv = new Viewer('#map');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('attaches an embedded custom theme without registering it', () => {
    const registry = cgv.theme.themes;
    const saved = mapWithTheme(ocean);
    cgv.io.loadJSON(saved);

    expect(cgv.theme.currentId).toBe('ocean');
    expect(cgv.theme.toJSON()).toEqual(saved.cgview.theme);
    expect(cgv.theme.themes).toEqual(registry);
    expect(cgv.theme.ids).not.toContain('ocean');
    expect(cgv.theme.matches('ocean')).toBe(false);
    expect(cgv.theme.matches(ocean)).toBe(true);
    expect(() => cgv.theme.apply('ocean')).toThrow(/Unknown theme ID/);
    expect(savedMap(cgv).cgview.theme).toEqual(saved.cgview.theme);
  });

  test('successive maps sharing an ID reapply their own embedded definitions', () => {
    const first = mapWithTheme(ocean);
    const second = mapWithTheme({ ...ocean,
      componentDefaults: { ...ocean.componentDefaults,
        ruler: ['#654321', '#f3f4f6']
      }
    });
    cgv.io.loadJSON(first);
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#123456'));
    cgv.io.loadJSON(second);
    const definition = cgv.theme.definition;
    cgv.ruler.update({color: 'rgba(200,100,50,0.4)'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.theme.definition).toEqual(definition);
    expect(cgv.ruler.color.rgbaString).toBe('rgba(200,100,50,0.4)');

    cgv.theme.apply(cgv.theme.definition, {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe('rgba(101,67,33,0.4)');
    expect(cgv.theme.currentMode).toBe('light');
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.ids).not.toContain('ocean');
    expect(savedMap(cgv).cgview.theme.colors).toEqual(second.cgview.theme.colors);
    expect(savedMap(cgv).cgview.theme.componentDefaults).toEqual(second.cgview.theme.componentDefaults);
  });

  test.each(['modern', 'ocean'])('keeps the registered %s preset separate from a conflicting map theme', id => {
    if (id === 'ocean') cgv.theme.register(id, ocean);
    const registered = cgv.theme.themes[id];
    const saved = mapWithTheme({...registered, name: 'Saved map theme', componentDefaults: {...registered.componentDefaults, ruler: ['#654321', '#f3f4f6']}});
    cgv.io.loadJSON(saved);

    expect(cgv.theme.definition.name).toBe('Saved map theme');
    expect(cgv.theme.currentId).toBe(id);
    expect(cgv.theme.matches(id)).toBe(false);
    expect(cgv.theme.themes[id]).toEqual(registered);
    cgv.ruler.update({color: '#abcdef'});
    cgv.theme.apply(cgv.theme.definition, {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#654321'));
    expect(cgv.theme.themes[id]).toEqual(registered);

    cgv.theme.apply(id, {draw: false});
    expect(cgv.theme.matches(id)).toBe(true);
    expect(cgv.theme.definition.name).toBe(registered.name);
    expect(cgv.ruler.color.rgbaString).toBe(rgba(themeForMode(registered).ruler.color));
    expect(savedMap(cgv).cgview.theme).not.toHaveProperty('definition');
    expect(cgv.theme.matches(registered)).toBe(true);
  });

  test('can explicitly register a map theme for reuse after loading another map', () => {
    cgv.io.loadJSON(mapWithTheme(ocean));
    cgv.theme.register('ocean', cgv.theme.definition);
    cgv.io.loadJSON(mapWithTheme({ ...ocean,
      componentDefaults: { ...ocean.componentDefaults,
        ruler: ['#654321', '#f3f4f6']
      }
    }));
    expect(cgv.theme.matches('ocean')).toBe(false);
    cgv.theme.apply('ocean', {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#123456'));
    expect(cgv.theme.matches('ocean')).toBe(true);
  });

  test('matches a loaded preset despite JSON key order, selected mode, and custom colors', () => {
    source.theme.apply('modern', {draw: false, mode: 'dark'});
    source.ruler.update({color: '#abcdef'});
    const saved = reverseKeys(savedMap(source));
    cgv.io.loadJSON(saved);
    const definition = cgv.theme.definition;
    const registry = cgv.theme.themes;
    const onTheme = jest.fn();
    cgv.on('theme-update.registry-test', onTheme);

    expect(cgv.theme.matches('modern')).toBe(true);
    expect(cgv.theme.matches(Themes.modern)).toBe(true);
    expect(cgv.theme.matches('classic')).toBe(false);
    expect(cgv.theme.currentMode).toBe('dark');
    expect(cgv.theme.customized).toBe(true);
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#abcdef'));
    expect(cgv.theme.definition).toEqual(definition);
    expect(cgv.theme.themes).toEqual(registry);
    expect(cgv.dataHasChanged).toBe(false);
    expect(onTheme).not.toHaveBeenCalled();
  });

  test('matches a partial registered preset after its defaults have been saved in a map', () => {
    cgv.theme.register('ocean', ocean);
    cgv.io.loadJSON(mapWithTheme(ocean));
    expect(cgv.theme.definition.colors.backbone).toEqual(Themes.classic.colors.backbone);
    expect(cgv.theme.matches('ocean')).toBe(true);
    expect(cgv.theme.matches({ ...ocean,
      sequence: {
        color: '#abcdef'
      }
    })).toBe(true);
  });

  test('compares the base definition rather than only its ID or rendered colors', () => {
    cgv.theme.apply(ocean, {draw: false});
    expect(cgv.theme.matches({ ...ocean,
      name: 'Different Ocean'
    })).toBe(false);
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.theme.matches(ocean)).toBe(true);
    expect(cgv.theme.matches({ ...ocean,
      componentDefaults: { ...ocean.componentDefaults,
        ruler: ['#654321', '#f3f4f6']
      }
    })).toBe(false);
    const definition = cgv.theme.definition;
    const palette = definition.palette;
    expect(cgv.theme.matches({...definition, palette: {light: [...palette.light].reverse(), dark: [...palette.dark].reverse()}}))
      .toBe(false);
  });

  test('compares custom colorOrder arrays by their preferred positions', () => {
    const definition = { ...ocean,
      colorOrder: ['Alpha', 'Beta']
    };
    cgv.theme.apply(definition, {draw: false});
    expect(cgv.theme.matches({ ...definition,
      colorOrder: ['Beta', 'Alpha']
    })).toBe(false);
  });

  test.each([0, 1, 2, 'all'])('rejects colorOrder holes at %s before changing the registry or map', hole => {
    const colorOrder = hole === 'all' ? new Array(3) : ['Alpha', 'Beta', 'Gamma'];
    if (hole !== 'all') delete colorOrder[hole];
    const invalid = {...ocean, colorOrder};
    cgv.theme.register('editable', ocean);
    cgv.theme.apply('modern', {draw: false});
    cgv.dataHasChanged = false;
    const registry = cgv.theme.themes;
    const before = savedMap(cgv);
    const onTheme = jest.fn();
    cgv.on('theme-update.validation-test', onTheme);

    expect(() => themeForMode(invalid)).toThrow(/colorOrder must be an array of names/);
    expect(() => cgv.theme.register('invalid', invalid)).toThrow(/colorOrder must be an array of names/);
    expect(() => cgv.theme.register('editable', invalid, {overwrite: true})).toThrow(/colorOrder must be an array of names/);
    expect(() => cgv.theme.apply(invalid, {draw: false})).toThrow(/colorOrder must be an array of names/);
    expect(cgv.theme.themes).toEqual(registry);
    expect(cgv.theme.ids).not.toContain('invalid');
    expect(savedMap(cgv)).toEqual(before);
    expect(cgv.dataHasChanged).toBe(false);
    expect(onTheme).not.toHaveBeenCalled();
    expect(Object.keys(colorOrder)).toHaveLength(hole === 'all' ? 0 : 2);
    cgv.theme.apply('editable', {draw: false});
    expect(cgv.theme.matches('editable')).toBe(true);
  });

  test('matches an anonymous theme without registering an ID', () => {
    const anonymous = {
      componentDefaults: {
        ruler: ['#123456', '#f3f4f6']
      }
    };
    cgv.io.loadJSON(mapWithTheme(anonymous));
    expect(cgv.theme.currentId).toBeUndefined();
    expect(cgv.theme.definition).toBeDefined();
    expect(cgv.theme.matches(anonymous)).toBe(true);
  });

  test('returns false for unknown presets and unthemed maps', () => {
    expect(cgv.theme.matches('missing')).toBe(false);
    expect(cgv.theme.matches('toString')).toBe(false);
    cgv.theme.detach();
    expect(cgv.theme.matches('classic')).toBe(false);
    expect(cgv.theme.matches(Themes.classic)).toBe(false);
  });

  test('definitions retain descriptions while saved maps share only the canonical color policy', () => {
    const definition = {...ProkseeThemes.blueprint, description: 'Display this in the theme picker.'};
    const original = JSON.stringify(definition);
    cgv.theme.register('blueprint-copy', definition);
    cgv.theme.apply('blueprint-copy', {draw: false, mode: 'dark'});
    expect(cgv.theme.definition).toEqual(cgv.theme.themes['blueprint-copy']);
    expect(cgv.theme.current.description).toBe(definition.description);
    const {description, ...policy} = cgv.theme.definition;
    expect(cgv.theme.toJSON()).toEqual({schemaVersion: 1, ...policy, mode: 'dark'});
    const map = savedMap(cgv);
    expect(JSON.stringify(map)).not.toContain(description);
    source.io.loadJSON(map);
    expect(source.theme.definition).toEqual(policy);
    expect(source.theme.matches(cgv.theme.definition)).toBe(true);
    expect(cgv.theme.themes['blueprint-copy'].description).toBe(description);
    expect(JSON.stringify(definition)).toBe(original);
  });

  test('a shared role replaces Classic exceptions unless an explicit component pair overrides it', () => {
    const definition = {colors: {muted: ['#123456', '#abcdef']},
      componentDefaults: {dividers: {slot: ['#654321', '#fedcba']}}};
    cgv.dividers.track.update({mirror: false});
    cgv.theme.apply(definition, {draw: false});
    for (const [mode, muted, slot] of [['light', '#123456', '#654321'], ['dark', '#abcdef', '#fedcba']]) {
      cgv.theme.setMode(mode, {draw: false});
      expect(cgv.backbone.colorAlternate.rgbString).toBe(new Color(muted).rgbString);
      expect(cgv.dividers.track.color.rgbString).toBe(new Color(muted).rgbString);
      expect(cgv.dividers.slot.color.rgbString).toBe(new Color(slot).rgbString);
    }
  });

  test.each(['mode', 'primaryColor', 'colorModes', 'settings', 'legendItems'])(
    'rejects expanded authoring field %s before changing the registry or map', field => {
      cgv.theme.apply('modern', {draw: false});
      const before = savedMap(cgv).cgview.theme;
      const invalid = {...Themes.modern, [field]: {}};
      expect(() => cgv.theme.apply(invalid, {draw: false})).toThrow(/Unknown theme definition field/);
      expect(() => cgv.theme.register('invalid', invalid)).toThrow(/Unknown theme definition field/);
      expect(cgv.theme.ids).not.toContain('invalid');
      expect(cgv.theme.toJSON()).toEqual(before);
    },
  );
});
