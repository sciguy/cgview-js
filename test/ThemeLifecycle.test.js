import ProkseeThemes from '../src/themes/ProkseeThemes';
import Color from '../src/Color';
import {Themes, themeForMode} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = (color) => new Color(color).rgbaString;
const savedMap = (viewer) => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const swatches = (viewer) => Object.fromEntries(viewer.legend.items().map((item) => [
  item.name, item.swatchColor.rgbaString,
]));

describe('Theme lifecycle', () => {
  let cgv;
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    jest.spyOn(console, 'log').mockImplementation(() => {});
    cgv = new Viewer('#map');
    cgv.theme.apply('classic', {draw: false});
  });
  afterEach(() => jest.restoreAllMocks());

  const editedFields = [
    ['settings', 'backgroundColor', '#fff0dc'],
    ['settings', 'borderColor', '#223344'],
    ['backbone', 'color', '#123456'],
    ['backbone', 'colorAlternate', '#334455'],
    ['ruler', 'color', '#445566'],
    ['dividers.track', 'color', '#556677'],
    ['dividers.slot', 'color', '#667788'],
    ['annotation', 'color', '#224466'],
    ['legend', 'backgroundColor', 'rgba(240,220,240,0.5)'],
    ['legend', 'defaultFontColor', '#663399'],
    ['caption', 'backgroundColor', 'rgba(250,230,210,0.35)'],
    ['caption', 'fontColor', '#123456'],
    ['item', 'swatchColor', '#222222'],
    ['item', 'fontColor', '#224466'],
  ];
  const recordFor = (viewer, path) => {
    if (path === 'caption') return viewer.captions()[0];
    if (path === 'item') return viewer.legend.items()[0];
    return path.split('.').reduce((object, key) => object[key], viewer);
  };

  test.each(editedFields)('%s.%s retains its source through modes and reload', (path, key, color) => {
    cgv.theme.apply('modern', {draw: false, mode: 'light'});
    cgv.addCaptions({name: 'Title'});
    cgv.legend.addItems({name: 'CDS'});
    recordFor(cgv, path).update({[key]: color});
    expect(cgv.theme.customized).toBe(true);
    cgv.theme.setMode('dark', {draw: false});
    const saved = savedMap(cgv);
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.toJSON().overrides).toEqual(saved.cgview.theme.overrides);
    expect(recordFor(loaded, path)[key].rgbaString).toBe(recordFor(cgv, path)[key].rgbaString);

    loaded.theme.setMode('light', {draw: false});
    expect(recordFor(loaded, path)[key].rgbaString).toBe(rgba(color));
    loaded.theme.apply('classic', {draw: false});
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.currentMode).toBe('light');
  });

  test('preserves independent divider colors', () => {
    cgv.dividers.mirrorDivider();
    cgv.dividers.track.update({color: '#123456'});
    cgv.dividers.slot.update({color: '#654321'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.dividers.track.color.rgbaString).toBe(rgba('#123456'));
    expect(cgv.dividers.slot.color.rgbaString).toBe(rgba('#654321'));
  });

  test('center-line viewer options stay independent when applying a theme', () => {
    const centerLine = {color: rgba('rgba(12,34,56,0.4)'), visible: true, thickness: 3, dashes: [4, 2]};
    const viewer = new Viewer('#loaded-map', {centerLine});
    expect(viewer.theme.current).toBeUndefined();
    viewer.theme.apply('classic', {draw: false});
    expect(viewer.centerLine.toJSON()).toEqual(centerLine);
    expect(viewer.theme.currentId).toBe('classic');
    expect(viewer.theme.customized).toBe(false);
    expect(viewer.theme.overrides).not.toHaveProperty('centerLine');
  });

  test('center-line edits stay independent of theme application, modes, and persistence', () => {
    cgv.theme.apply('modern', {draw: false, mode: 'light'});
    const onTheme = jest.fn();
    cgv.on('theme-update.center-line-test', onTheme);
    cgv.centerLine.update({color: '#778899', visible: true, thickness: 3, dashes: [4, 2]});
    expect(cgv.theme.customized).toBe(false);
    cgv.centerLine.color = '#112233';
    expect(cgv.theme.customized).toBe(false);
    cgv.centerLine.color.setColor('rgba(45,67,89,0.4)');
    expect(cgv.theme.customized).toBe(false);
    expect(onTheme).not.toHaveBeenCalled();
    const original = cgv.centerLine;
    const settings = original.toJSON();

    cgv.theme.apply('vibrant', {draw: false});
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.centerLine).toBe(original);
    expect(cgv.centerLine.toJSON()).toEqual(settings);
    expect(cgv.theme.customized).toBe(false);

    const saved = savedMap(cgv);
    expect(saved.cgview).not.toHaveProperty('centerLine');
    expect(saved.cgview.theme).not.toHaveProperty('centerLine');
    expect((saved.cgview.theme.overrides || {})).not.toHaveProperty('centerLine');
    const loaded = new Viewer('#loaded-map');
    const centerLine = loaded.centerLine;
    const before = centerLine.toJSON();
    loaded.io.loadJSON(saved);
    expect(loaded.centerLine).toBe(centerLine);
    expect(loaded.centerLine.toJSON()).toEqual(before);
    expect(loaded.theme.customized).toBe(false);
  });

  test.each([{color: '#ff0000'}, {color: 'obsolete-invalid-color'}])('ignores legacy center-line definition %j and settings on load', (definition) => {
    cgv.theme.apply('modern', {draw: false, mode: 'dark'});
    const saved = savedMap(cgv);
    saved.cgview.centerLine = {color: '#ff0000', visible: false, thickness: 9, dashes: []};
    saved.cgview.theme.centerLine = definition;
    saved.cgview.theme.overrides = {centerLine: {color: ['#ff0000', 'dark']}};
    const loaded = new Viewer('#loaded-map', {
      centerLine: {color: '#123456', visible: true, thickness: 3, dashes: [4, 2]},
    });
    const centerLine = loaded.centerLine;
    const before = centerLine.toJSON();
    loaded.io.loadJSON(saved);
    expect(loaded.centerLine).toBe(centerLine);
    expect(loaded.centerLine.toJSON()).toEqual(before);
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.matches('modern')).toBe(true);
    expect(loaded.theme.definition).not.toHaveProperty('centerLine');
    expect(loaded.theme.current).not.toHaveProperty('centerLine');
    expect(loaded.theme.overrides).not.toHaveProperty('centerLine');

    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.centerLine.toJSON()).toEqual(before);
    const resaved = savedMap(loaded);
    expect(resaved.cgview).not.toHaveProperty('centerLine');
    expect(loaded.theme.matches(Themes.modern)).toBe(true);
    expect(resaved.cgview.theme.overrides || {}).not.toHaveProperty('centerLine');
    expect(resaved.cgview.theme.schemaVersion).toBe(1);
  });

  test('detects direct setters and Color mutations before changing mode', () => {
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    const caption = cgv.addCaptions({name: 'Title'})[0];
    item.swatchColor = '#222222';
    caption.fontColor = '#663399';
    cgv.ruler.color.setColor('#112233');
    cgv.sequence.baseColors = {onLight: {A: '#ff8800'}};
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(item.swatchColor.rgbaString).toBe(rgba('#222222'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#663399'));
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#112233'));
    expect(cgv.sequence.baseColors.onLight.A).toBe('#ff8800');
  });

  test('a no-op color update does not create a customization', () => {
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    item.update({swatchColor: item.swatchColor.rgbaString});
    cgv.backbone.update({color: cgv.backbone.color.rgbaString});
    expect(cgv.theme.customized).toBe(false);
  });

  test('the latest edit in either appearance replaces the shared source', () => {
    cgv.ruler.update({color: '#222222'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.ruler.update({color: '#ffa500'});
    const source = cgv.theme.overrides.ruler.color;
    expect(source).toEqual({color: rgba('#ffa500'), authoredMode: 'dark'});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.ruler.color.rgbaString).not.toBe(rgba('#222222'));
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#ffa500'));
    expect(cgv.theme.overrides.ruler.color).toEqual(source);
  });

  test('preserves inherited legend text and annotation colors', () => {
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    cgv.annotation.update({color: '#123456'});
    item.update({fontColor: '#123456'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.annotation.update({color: undefined});
    item.update({fontColor: undefined});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.annotation.color).toBeUndefined();
    expect(loaded.legend.items()[0].usingDefaultFontColor).toBe(true);
  });

  test('automatic assignments survive incremental additions, modes, and reloads', () => {
    cgv.legend.addItems({name: 'Beta'});
    cgv.legend.addItems({name: 'Alpha'});
    const before = swatches(cgv);
    cgv.theme.setMode('light', {draw: false});
    expect(swatches(cgv)).toEqual(before);
    cgv.theme.setMode('dark', {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    expect(swatches(loaded)).toEqual(before);
    const gamma = loaded.legend.addItems({name: 'Gamma'})[0];
    expect(Object.values(before)).not.toContain(gamma.swatchColor.rgbaString);
    expect(swatches(loaded)).toEqual({...before, Gamma: gamma.swatchColor.rgbaString});
  });

  test('adding a colliding name after reload does not duplicate an automatic color', () => {
    cgv.legend.addItems({name: 'Beta'});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.legend.addItems({name: 'Alpha'});
    expect(loaded.theme.currentMode).toBe('light');
    expect(loaded.io.toJSON().cgview.theme.mode).toBe('light');
    expect(new Set(Object.values(swatches(loaded))).size).toBe(2);
    expect(loaded.theme.customized).toBe(false);
  });

  test('omitted assignments reconcile authoritative component colors', () => {
    cgv.legend.addItems({name: 'Beta'});
    cgv.legend.addItems({name: 'Alpha'});
    const before = swatches(cgv);
    cgv.theme.setMode('dark', {draw: false});
    const saved = savedMap(cgv);
    delete saved.cgview.theme.legendAssignments;
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(swatches(loaded)).toEqual(Object.fromEntries(saved.cgview.legend.items.map(item => [item.name, item.swatchColor])));
    const dark = swatches(loaded);
    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    expect(swatches(loaded)).toEqual(dark);
    expect(Object.keys(dark)).toEqual(Object.keys(before));
  });

  test('custom colors reserve palette entries for newly added automatic items', () => {
    cgv.theme.apply('modern', {draw: false});
    const custom = cgv.legend.addItems({name: 'Fixed'})[0];
    custom.update({swatchColor: themeForMode(Themes.modern).legendItems.palette[1]});
    cgv.legend.addItems({name: 'Beta'});
    expect(cgv.legend.items('Beta').swatchColor.rgbaString).not.toBe(custom.swatchColor.rgbaString);
  });

  test('partial presets replace customizations and resolve consistently from Classic', () => {
    cgv.backbone.update({color: '#00aabb'});
    cgv.sequence.update({baseColors: {onLight: {A: '#ff8800'}}});
    const baseColors = cgv.sequence.baseColors;
    cgv.legend.addItems({name: 'CDS', swatchColor: '#ff8800'});
    const partial = {
      id: 'paper',
      colors: {
        background: ['#fff4cc', '#111827']
      }
    };
    cgv.theme.apply(partial, {draw: false});
    const definition = cgv.theme.definition;
    expect(cgv.backbone.color.rgbaString).toBe(rgba(themeForMode(Themes.classic).backbone.color));
    expect(cgv.sequence.baseColors).toEqual(baseColors);
    expect(swatches(cgv).CDS).toBe(rgba(themeForMode(Themes.classic).legendItems.colors.cds));
    expect(cgv.theme.customized).toBe(false);
    const before = savedMap(cgv);
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.sequence.baseColors).toEqual(baseColors);
    expect(swatches(cgv)).toEqual({CDS: before.cgview.legend.items[0].swatchColor});
    cgv.backbone.update({color: '#abcdef'});
    cgv.theme.apply(partial, {draw: false});
    expect(cgv.theme.definition).toEqual(definition);
  });

  test('creation honors explicit caption and legend text colors before and after reload', () => {
    cgv.theme.apply('vibrant', {draw: false});
    const options = {name: 'Duplicate title', fontColor: '#ff00ff', backgroundColor: 'rgba(1,2,3,0.35)'};
    const first = cgv.addCaptions(options)[0];
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    const second = loaded.addCaptions(options)[0];
    expect(second.fontColor.rgbaString).toBe(first.fontColor.rgbaString);
    expect(second.backgroundColor.rgbaString).toBe(first.backgroundColor.rgbaString);
    const item = loaded.legend.addItems({name: 'CDS', fontColor: '#ff00ff'})[0];
    expect(item.fontColor.rgbaString).toBe(rgba('#ff00ff'));
    const automatic = loaded.addCaptions({name: 'Automatic'})[0];
    expect(automatic.fontColor.rgbaString).toBe(rgba(themeForMode(Themes.vibrant).captions.fontColor));
    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    expect(second.fontColor.rgbaString).toBe(rgba('#ff00ff'));
    expect(item.fontColor.rgbaString).toBe(rgba('#ff00ff'));
  });

  test('caption customizations follow records through reordering, renaming, and deletion', () => {
    const [first, second] = cgv.addCaptions([{name: 'Same'}, {name: 'Same'}]);
    first.update({fontColor: '#112233'});
    second.update({fontColor: '#445566'});
    cgv.moveCaption(0, 1);
    first.update({name: 'Renamed'});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('dark', {draw: false});
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.captions()[0].fontColor.rgbaString).toBe(rgba('#445566'));
    expect(loaded.captions()[1].fontColor.rgbaString).toBe(rgba('#112233'));
    loaded.removeCaptions(loaded.captions());
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.overrides.captions).toBeUndefined();
  });

  test('legend customizations follow renaming and are removed with the item', () => {
    const item = cgv.legend.addItems({name: 'CDS', swatchColor: '#ff8800', fontColor: '#112233'})[0];
    item.update({name: 'Changed'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(item.swatchColor.rgbaString).toBe(rgba('#ff8800'));
    expect(cgv.theme.overrides.legendItems.cds).toBeUndefined();
    expect(cgv.theme.overrides.legendItemFonts.changed.color).toBe(rgba('#112233'));
    cgv.legend.removeItems(item);
    expect(cgv.theme.customized).toBe(false);
  });

  test('a primary color derives the main backbone and inherits Classic alternate colors', () => {
    cgv.theme.apply({primary: Themes.modern.primary, palette: Themes.modern.palette}, {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba(themeForMode(Themes.modern).backbone.color));
    expect(cgv.backbone.colorAlternate.rgbaString).toBe(rgba(themeForMode(Themes.classic).backbone.colorAlternate));
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba(themeForMode(Themes.modern).backbone.color));
  });

  test('mirrored divider colors round trip without inventing customizations', () => {
    cgv.theme.apply({
      componentDefaults: {
        dividers: {
          track: ['#123456', '#94a3b8'],
          slot: ['#654321', '#94a3b8']
        }
      }
    }, {draw: false});
    expect(cgv.dividers.track).toBe(cgv.dividers.slot);
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.dividers.slot.color.rgbaString).toBe(rgba('#654321'));
  });

  test('unmirroring dividers in dark mode retains their original source', () => {
    cgv.dividers.slot.update({color: '#112233'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.dividers.mirrorDivider();
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.dividers.track.color.rgbaString).toBe(rgba('#112233'));
    expect(cgv.dividers.slot.color.rgbaString).toBe(rgba('#112233'));
  });

  test('sequence palette editing does not associate an unthemed map', () => {
    cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {length: 1000, baseDisplayMode: 'uniformBoxes'}}});
    expect(cgv.theme.current).toBeUndefined();
    cgv.sequence.update({baseColors: {onDark: {A: '#abcdef'}}});
    expect(cgv.sequence.baseColors.onDark.A).toBe('#abcdef');
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.io.toJSON().cgview.sequence.baseColors.onDark.A).toBe('#abcdef');
  });

  test('mode selection survives preset changes unless explicitly replaced', () => {
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.apply(ProkseeThemes.arctic, {draw: false});
    expect(cgv.theme.currentMode).toBe('dark');
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba(themeForMode(ProkseeThemes.arctic, 'dark').settings.backgroundColor));
    cgv.theme.apply(ProkseeThemes.arctic, {draw: false, mode: 'light'});
    expect(cgv.theme.currentMode).toBe('light');
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba(themeForMode(ProkseeThemes.arctic).settings.backgroundColor));
  });
});
