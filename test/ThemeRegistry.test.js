import Color from '../src/Color';
import {Themes} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = color => new Color(color).rgbaString;
const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const ocean = {id: 'ocean', name: 'Ocean', mode: 'light', ruler: {color: '#123456'}};
const reverseKeys = value => {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, entry]) => [key, reverseKeys(entry)]));
};

describe('Map themes and registered presets', () => {
  let source;
  let cgv;

  const mapWithTheme = definition => {
    source.theme.apply(definition, {draw: false, mode: 'default'});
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
    const second = mapWithTheme({...ocean, ruler: {color: '#654321'}});
    cgv.io.loadJSON(first);
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#123456'));
    cgv.io.loadJSON(second);
    const definition = cgv.theme.definition;
    cgv.ruler.update({color: 'rgba(200,100,50,0.4)'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.theme.definition).toBe(definition);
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
    const saved = mapWithTheme({...registered, name: 'Saved map theme', ruler: {color: '#654321'}});
    cgv.io.loadJSON(saved);

    expect(cgv.theme.definition.name).toBe('Saved map theme');
    expect(cgv.theme.currentId).toBe(id);
    expect(cgv.theme.matches(id)).toBe(false);
    expect(cgv.theme.themes[id]).toBe(registered);
    cgv.ruler.update({color: '#abcdef'});
    cgv.theme.apply(cgv.theme.definition, {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#654321'));
    expect(cgv.theme.themes[id]).toBe(registered);

    cgv.theme.apply(id, {draw: false});
    expect(cgv.theme.matches(id)).toBe(true);
    expect(cgv.theme.definition.name).toBe(registered.name);
    expect(cgv.ruler.color.rgbaString).toBe(rgba(registered.ruler.color));
    expect(savedMap(cgv).cgview.theme).not.toHaveProperty('definition');
    expect(cgv.theme.matches(registered)).toBe(true);
  });

  test('can explicitly register a map theme for reuse after loading another map', () => {
    cgv.io.loadJSON(mapWithTheme(ocean));
    cgv.theme.register('ocean', cgv.theme.definition);
    cgv.io.loadJSON(mapWithTheme({...ocean, ruler: {color: '#654321'}}));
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
    expect(cgv.theme.definition).toBe(definition);
    expect(cgv.theme.themes).toEqual(registry);
    expect(cgv.dataHasChanged).toBe(false);
    expect(onTheme).not.toHaveBeenCalled();
  });

  test('matches a partial registered preset after its defaults have been saved in a map', () => {
    cgv.theme.register('ocean', ocean);
    cgv.io.loadJSON(mapWithTheme(ocean));
    expect(cgv.theme.definition.backbone).toEqual(Themes.classic.backbone);
    expect(cgv.theme.matches('ocean')).toBe(true);
    expect(cgv.theme.matches({...ocean, sequence: {color: '#abcdef'}})).toBe(true);
  });

  test('compares the base definition rather than only its ID or rendered colors', () => {
    cgv.theme.apply(ocean, {draw: false});
    expect(cgv.theme.matches({...ocean, name: 'Different Ocean'})).toBe(false);
    expect(cgv.theme.matches({...ocean, mode: 'dark'})).toBe(false);
    expect(cgv.theme.matches({...ocean, ruler: {color: '#654321'}})).toBe(false);
    const definition = cgv.theme.definition;
    const legendItems = definition.legendItems;
    expect(cgv.theme.matches({...definition, legendItems: {...legendItems, palette: [...legendItems.palette].reverse()}}))
      .toBe(false);
  });

  test('compares custom colorOrder arrays by their preferred positions', () => {
    const definition = {...ocean, legendItems: {colorOrder: ['Alpha', 'Beta']}};
    cgv.theme.apply(definition, {draw: false});
    expect(cgv.theme.matches({...definition, legendItems: {colorOrder: ['Beta', 'Alpha']}})).toBe(false);
  });

  test('matches an anonymous theme without registering an ID', () => {
    const anonymous = {ruler: {color: '#123456'}};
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
});
