import ProkseeThemes from '../src/themes/ProkseeThemes';
import Viewer from '../src/Viewer';
import {Themes, themeForMode} from '../src/PluginTheme';
import {decodeTheme} from '../src/ThemeSchema';

const copy = value => JSON.parse(JSON.stringify(value));
const savedMap = viewer => copy(viewer.io.toJSON());
const mapContentFromJSON = json => {
  const {theme, created, updated, ...content} = json.cgview;
  return content;
};
const mapContent = viewer => mapContentFromJSON(savedMap(viewer));

describe('Independent theme and appearance', () => {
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

  test.each(Object.keys(Themes))('%s has two equal-status appearances and starts in light', id => {
    const definition = Themes[id];
    const applied = cgv.theme.apply(id, {draw: false});
    expect(definition).not.toHaveProperty('defaultMode');
    expect(cgv.theme.definition).not.toHaveProperty('defaultMode');
    expect(cgv.theme.currentMode).toBe('light');
    expect(applied).toEqual(themeForMode(definition, 'light'));
    expect(themeForMode(definition)).toEqual(applied);
    expect(cgv.theme.toJSON()).toMatchObject({id, mode: 'light'});
    expect(cgv.theme.toJSON()).not.toHaveProperty('defaultMode');
    expect(cgv.theme.toJSON()).not.toHaveProperty('description');
    expect(cgv.theme.definition.description).toBe(definition.description);
  });

  test.each(['light', 'dark'])('changing themes keeps the selected %s appearance', mode => {
    const events = [];
    cgv.on('theme-update.mode-test', event => events.push(event));
    cgv.theme.apply('classic', {draw: false, mode});
    for (const id of cgv.theme.ids) {
      const result = cgv.theme.apply(id, {draw: false});
      expect(result).toEqual(themeForMode(Themes[id], mode));
      expect(cgv.theme.currentMode).toBe(mode);
      expect(events.at(-1)).toMatchObject({id, mode, theme: {mode}});
    }
  });

  test('explicit mode selection overrides the retained appearance', () => {
    cgv.theme.apply(ProkseeThemes.aurora, {draw: false, mode: 'dark'});
    cgv.theme.apply(ProkseeThemes.bioluminescence, {draw: false, mode: 'light'});
    expect(cgv.theme.currentMode).toBe('light');
    cgv.theme.toggleMode({draw: false});
    cgv.theme.apply('classic', {draw: false});
    expect(cgv.theme.currentMode).toBe('dark');
  });

  test('rejects default selections and definitions before changing map or registry state', () => {
    cgv.theme.apply('modern', {draw: false, mode: 'dark'});
    cgv.theme.register('custom', {colors: {foreground: ['#123456', '#fedcba']}});
    const saved = savedMap(cgv);
    const registry = cgv.theme.themes;
    const updates = jest.fn();
    cgv.on('theme-update.mode-test', updates);
    cgv.dataHasChanged = false;
    expect(() => cgv.theme.apply('classic', {mode: 'default'})).toThrow(/Invalid theme mode/);
    expect(() => cgv.theme.setMode()).toThrow(/Invalid theme mode/);
    expect(() => cgv.theme.setMode('default')).toThrow(/Invalid theme mode/);
    expect(() => themeForMode(Themes.classic, 'default')).toThrow(/Invalid theme mode/);
    expect(() => cgv.theme.apply({...Themes.classic, defaultMode: 'dark'})).toThrow(/defaultMode/);
    expect(() => cgv.theme.register('custom', {...Themes.classic, defaultMode: 'light'}, {overwrite: true})).toThrow(/defaultMode/);
    expect(cgv.theme.themes).toEqual(registry);
    expect(cgv.theme.toJSON()).toEqual(saved.cgview.theme);
    expect(mapContent(cgv)).toEqual(mapContentFromJSON(saved));
    expect(cgv.dataHasChanged).toBe(false);
    expect(updates).not.toHaveBeenCalled();
  });

  test.each(['light', 'dark'].flatMap(defaultMode => ['default', 'light', 'dark'].map(mode => [defaultMode, mode])))
  ('loads earlier compact state with defaultMode %s and mode %s without changing appearance', (defaultMode, mode) => {
    const appearance = mode === 'default' ? defaultMode : mode;
    cgv.legend.addItems([{name: 'CDS'}, {name: 'Custom'}]);
    cgv.theme.apply(ProkseeThemes.aurora, {draw: false, mode: appearance});
    cgv.ruler.update({color: 'rgba(30,90,160,0.45)'});
    cgv.legend.items('Custom').update({swatchColor: 'rgba(170,80,190,0.3)'});
    const saved = savedMap(cgv);
    saved.cgview.theme.defaultMode = defaultMode;
    saved.cgview.theme.mode = mode;
    const original = copy(saved);
    const warnings = jest.fn();
    loaded.on('theme-load-warning.mode-test', warnings);
    loaded.io.loadJSON(saved);
    expect(warnings).not.toHaveBeenCalled();
    expect(saved).toEqual(original);
    expect(loaded.theme.currentMode).toBe(appearance);
    expect(loaded.theme.matches(ProkseeThemes.aurora)).toBe(true);
    expect(mapContent(loaded)).toEqual(mapContent(cgv));
    expect(loaded.theme.toJSON()).toEqual(cgv.theme.toJSON());
    for (const next of ['dark', 'light', appearance]) {
      cgv.theme.setMode(next, {draw: false});
      loaded.theme.setMode(next, {draw: false});
      expect(mapContent(loaded)).toEqual(mapContent(cgv));
    }
    const current = savedMap(loaded);
    loaded.io.loadJSON(current);
    expect(loaded.theme.toJSON()).toEqual(current.cgview.theme);
    expect(loaded.theme.currentMode).toBe(appearance);
  });

  test.each([undefined, null, 'default', 'paper'])('does not guess the appearance for invalid older default %s', defaultMode => {
    cgv.theme.apply('classic', {draw: false});
    const saved = cgv.theme.toJSON();
    saved.mode = 'default';
    if (defaultMode !== undefined) saved.defaultMode = defaultMode;
    expect(() => decodeTheme(saved)).toThrow(/Invalid theme/);
  });

  test('unthemed maps remain unassociated and do not gain a stored appearance', () => {
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.currentMode).toBeUndefined();
    expect(loaded.theme.toJSON()).toBeUndefined();
    expect(savedMap(loaded).cgview).not.toHaveProperty('theme');
  });
});
