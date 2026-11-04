import Color from '../src/Color';
import {Themes, themeForMode} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = value => new Color(value).rgbaString;
const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));

describe('Primary-derived theme backbone with automatic borders', () => {
  test.each([
    ['classic', '#000099', '#000099', '#00004d', '#8080cc'],
    ['modern', '#4e79a7', '#4e79a7', '#273d54', '#a7bcd3'],
    ['vibrant', '#0088ff', '#0088ff', '#004480', '#80c4ff'],
    ['colorblind', '#3f90da', '#3f90da', '#20486d', '#9fc8ed'],
    ['arctic', '#0d4080', '#75b8ef', '#072040', '#badcf7'],
    ['aurora', '#12856d', '#7ee8c4', '#094337', '#bff4e2'],
    ['blueprint', '#156aab', '#4d99d8', '#0b3556', '#a6ccec'],
  ])('%s blends the reviewed primary for each appearance', (id, lightPrimary, darkPrimary, light, dark) => {
    const source = Themes[id];
    const original = JSON.parse(JSON.stringify(source));
    expect(source.primaryColor).toBe(source.mode === 'light' ? lightPrimary : darkPrimary);
    expect(source.backbone.color).toBe(source.mode === 'light' ? light : dark);
    expect(source.settings.borderColor).toBeNull();

    ['light', 'dark'].forEach(mode => {
      const theme = themeForMode(source, mode);
      expect(theme.primaryColor).toBe(mode === 'light' ? lightPrimary : darkPrimary);
      expect(theme.backbone.color).toBe(mode === 'light' ? light : dark);
      expect(theme.settings.borderColor).toBeNull();
    });
    const roundTrip = themeForMode(themeForMode(source, 'dark'), 'light');
    expect(roundTrip.backbone.color).toBe(light);
    expect(roundTrip.settings.borderColor).toBeNull();
    expect(source).toEqual(original);
  });

  test('a copied preset can replace either concrete color independently', () => {
    const source = Themes.arctic;
    const customBorder = {
      ...source,
      settings: {...source.settings, borderColor: '#ff8800'},
    };
    const customBackbone = {
      ...source,
      backbone: {...source.backbone, color: '#ff8800'},
    };
    expect(themeForMode(customBorder, 'dark').settings.borderColor).toBe('#ff8800');
    expect(themeForMode(customBorder, 'dark').backbone.color).toBe('#badcf7');
    expect(themeForMode(customBackbone, 'dark').backbone.color).toBe('#ff8800');
    expect(themeForMode(customBackbone, 'dark').settings.borderColor).toBeNull();
  });
});

describe('Primary colors through map edits and saves', () => {
  let cgv;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    cgv = new Viewer('#map');
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('mode switches and JSON reloads retain the primary, backbone opacity, and automatic borders', () => {
    cgv.backbone.color.opacity = 0.4;
    cgv.settings.borderColor = 'rgba(0,0,0,0.7)';
    cgv.theme.apply('arctic', {draw: false});
    expect(cgv.settings.borderColor).toBeUndefined();
    for (let cycle = 0; cycle < 3; cycle++) {
      cgv.theme.setMode('dark', {draw: false});
      expect(cgv.backbone.color.rgbaString).toBe('rgba(186,220,247,0.4)');
      expect(cgv.settings.borderColor).toBeUndefined();
      cgv.theme.setMode('light', {draw: false});
      expect(cgv.backbone.color.rgbaString).toBe('rgba(7,32,64,0.4)');
      expect(cgv.settings.borderColor).toBeUndefined();
    }
    cgv.theme.setMode('dark', {draw: false});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.primary).toBe(0);
    expect(saved.cgview.theme.palette.light[0]).toBe('#0d4080');
    expect(saved.cgview.theme.componentDefaults?.settings).toBeUndefined();
    expect(saved.cgview.settings.borderColor).toBeNull();
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe('rgba(7,32,64,0.4)');
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.settings.borderColor).toBeUndefined();
    expect(loaded.theme.customized).toBe(false);
  });

  test('custom primary supplies the omitted backbone color while borders remain automatic', () => {
    cgv.theme.apply({mode: 'light', primaryColor: '#2185c5'}, {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#114363'));
    expect(cgv.settings.borderColor).toBeUndefined();
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#90c2e2'));
    expect(cgv.settings.borderColor).toBeUndefined();

    cgv.theme.apply({
      mode: 'light', primaryColor: '#2185c5',
      settings: {borderColor: '#ff8800'}, backbone: {color: '#ff8800'},
    }, {draw: false, mode: 'light'});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#ff8800'));
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#ff8800'));
    expect(cgv.settings.borderColor.rgbaString).toBe(rgba('#ff8800'));
  });

  test('manual backbone and border edits survive switches and reloads independently', () => {
    cgv.theme.apply('arctic', {draw: false});
    cgv.backbone.update({color: '#123456'});
    cgv.settings.update({borderColor: '#654321'});
    cgv.theme.setMode('dark', {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe(rgba('#123456'));
    expect(loaded.settings.borderColor.rgbaString).toBe(rgba('#654321'));
    expect(loaded.theme.customized).toBe(true);
  });

  test('older saved definitions keep their own backbone and border colors', () => {
    const {primaryColor, ...legacy} = Themes.arctic;
    legacy.backbone = {...legacy.backbone, color: '#1a6fa8'};
    legacy.settings = {...legacy.settings, borderColor: '#1a6fa8'};
    cgv.theme.apply(legacy, {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.definition).not.toHaveProperty('primaryColor');
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.matches('arctic')).toBe(false);
    loaded.theme.setMode('dark', {draw: false});
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe(rgba('#1a6fa8'));
    expect(loaded.settings.borderColor.rgbaString).toBe(rgba('#1a6fa8'));
  });
});
