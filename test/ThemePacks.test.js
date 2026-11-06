import Color from '../src/Color';
import Viewer from '../src/Viewer';
import {Themes} from '../src/PluginTheme';
import ProkseeThemes from '../src/themes/ProkseeThemes';

const copy = value => JSON.parse(JSON.stringify(value));
const save = viewer => copy(viewer.io.toJSON());
const mapContent = viewer => {
  const {created, updated, ...content} = save(viewer).cgview;
  return content;
};
const builtins = ['classic', 'modern', 'vibrant', 'colorblind', 'okabe_ito', 'tol_muted', 'tol_bright', 'paired', 'soft', 'rich'];

describe('Optional Proksee theme pack', () => {
  let source;
  let loaded;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="source"></div><div id="loaded"></div>';
    source = new Viewer('#source', {
      sequence: {length: 2400},
      legend: {items: ['CDS', 'tRNA', 'ORF', 'Custom'].map(name => ({name}))},
    });
    loaded = new Viewer('#loaded');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('importing the optional definitions leaves the ten built-ins and viewer registries unchanged', () => {
    expect(Object.keys(Themes)).toEqual(builtins);
    expect(source.theme.ids).toEqual(builtins);
    expect(loaded.theme.ids).toEqual(builtins);
    expect(Object.keys(ProkseeThemes)).toHaveLength(25);
    expect(Object.keys(ProkseeThemes).some(id => builtins.includes(id))).toBe(false);
    expect(() => source.theme.apply('blueprint')).toThrow(/Unknown theme ID/);
  });

  test('registering the pack is local to a viewer and does not apply a theme', () => {
    source.theme.apply('classic', {mode: 'dark', draw: false});
    const before = mapContent(source);
    for (const [id, definition] of Object.entries(ProkseeThemes)) {
      source.theme.register(id, definition);
    }
    expect(source.theme.ids).toEqual([...builtins, ...Object.keys(ProkseeThemes)]);
    expect(loaded.theme.ids).toEqual(builtins);
    expect(mapContent(source)).toEqual(before);
  });

  test.each(Object.entries(ProkseeThemes))('%s saves and restores without the pack registered', (id, definition) => {
    const original = copy(definition);
    source.theme.register(id, definition);
    source.theme.apply(id, {mode: 'dark', draw: false});
    source.legend.items('CDS').update({swatchColor: 'rgba(110,80,180,0.4)'});
    source.legend.items('Custom').update({swatchColor: 'rgba(180,120,40,0.3)'});
    source.backbone.color.opacity = 0.6;
    const saved = save(source);
    expect(source.theme.definition.description).toBe(definition.description);
    expect(saved.cgview.theme).not.toHaveProperty('description');
    expect(saved.cgview.theme).not.toHaveProperty('defaultMode');
    const warning = jest.fn();
    loaded.on('theme-load-warning.pack-test', warning);
    loaded.io.loadJSON(saved);
    expect(warning).not.toHaveBeenCalled();
    expect(loaded.theme.currentId).toBe(id);
    expect(loaded.theme.ids).toEqual(builtins);
    expect(loaded.theme.matches(id)).toBe(false);
    expect(loaded.theme.matches(definition)).toBe(true);
    expect(mapContent(loaded)).toEqual(mapContent(source));

    for (const mode of ['light', 'dark', 'light']) {
      source.theme.setMode(mode, {draw: false});
      loaded.theme.setMode(mode, {draw: false});
      expect(mapContent(loaded)).toEqual(mapContent(source));
      expect(loaded.legend.items('CDS').swatchColor.opacity).toBe(0.4);
      expect(loaded.legend.items('Custom').swatchColor.opacity).toBe(0.3);
      expect(loaded.backbone.color.opacity).toBe(0.6);
    }
    loaded.theme.apply(loaded.theme.definition, {draw: false});
    expect(loaded.legend.items('CDS').swatchColor.rgbString).toBe(new Color(definition.palette.light[0]).rgbString);
    expect(loaded.legend.items('CDS').swatchColor.opacity).toBe(0.4);
    expect(loaded.theme.customized).toBe(false);
    expect(definition).toEqual(original);
  });
});
