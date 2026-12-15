import ProkseeThemes from '../src/themes/ProkseeThemes';
import Color from '../src/Color';
import {Themes, themeForMode} from '../src/PluginTheme';
import {primaryBackboneColor} from '../src/ThemeSchema';
import Viewer from '../src/Viewer';

const rgba = value => new Color(value).rgbaString;
const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));

describe('Preset backbone colors with automatic borders', () => {
  test.each([
    ['classic', '#7f7fcc', '#aaaaf0', '#808080', '#c8c8c8'],
    ['modern', '#4e79a7', '#4e79a7', '#677d94', '#8ba1b8'],
    ['vibrant', '#0088ff', '#0088ff', '#4084c0', '#64a8e4'],
    ['colorblind', '#3f90da', '#3f90da', '#6088ad', '#84acd1'],
    ['arctic', '#223c70', '#5e86c4', '#515e78', '#93a7c6'],
    ['aurora', '#218b69', '#3adca3', '#518675', '#81d2b6'],
    ['blueprint', '#1b77b7', '#5bb8ef', '#4e7c9c', '#92c0dc'],
  ])('%s retains the reviewed primary and backbone for each appearance', (id, lightPrimary, darkPrimary, light, dark) => {
    const source = Themes[id] || ProkseeThemes[id];
    const original = JSON.parse(JSON.stringify(source));
    expect(source.primary).toBe(0);
    expect(source.colors.backbone).toEqual([light, dark]);
    expect(themeForMode(source).settings.borderColor).toBeNull();

    ['light', 'dark'].forEach(mode => {
      const theme = themeForMode(source, mode);
      expect(theme.primaryColor).toBe(mode === 'light' ? lightPrimary : darkPrimary);
      expect(theme.backbone.color).toBe(mode === 'light' ? light : dark);
      expect(theme.settings.borderColor).toBeNull();
    });
    const roundTrip = themeForMode(source, 'light');
    expect(roundTrip.backbone.color).toBe(light);
    expect(roundTrip.settings.borderColor).toBeNull();
    expect(source).toEqual(original);
  });

  const presets = Object.values({...Themes, ...ProkseeThemes}).filter(theme => theme.id !== 'classic');
  test.each(presets)('$id blends with Classic gray and uses Nature’s alternate in dark mode', source => {
    for (const mode of ['light', 'dark']) {
      const theme = themeForMode(source, mode);
      expect(theme.backbone.color).toBe(primaryBackboneColor(theme.primaryColor, mode));
    }
    expect(themeForMode(source, 'dark').backbone.colorAlternate).toBe('#647086');
  });

  test('lightening alternate contigs preserves the original dividers', () => {
    const theme = themeForMode(ProkseeThemes.aurora, 'light');
    expect(theme.backbone.colorAlternate).toBe('#cbd5e1');
    expect(theme.dividers.track.color).toBe('#64748b');
  });

  test('a copied preset can replace either concrete color independently', () => {
    const source = ProkseeThemes.arctic;
    const customBorder = { ...source,
      colors: { ...source.colors,
        background: ['#f0f4f8', '#111827']
      },
      componentDefaults: { ...source.componentDefaults,
        settings: { ...source.componentDefaults?.settings,
          borderColor: ['#ff8800', '#ff8800']
        }
      }
    };
    const customBackbone = { ...source,
      colors: { ...source.colors,
        backbone: ['#ff8800', '#ff8800']
      },
      componentDefaults: { ...source.componentDefaults,
        backbone: { ...source.componentDefaults?.backbone,
          colorAlternate: ['#e4e8ec', '#94a3b8']
        }
      }
    };
    expect(themeForMode(customBorder, 'dark').settings.borderColor).toBe('#ff8800');
    expect(themeForMode(customBorder, 'dark').backbone.color).toBe('#93a7c6');
    expect(themeForMode(customBackbone, 'dark').backbone.color).toBe('#ff8800');
    expect(themeForMode(customBackbone, 'dark').backbone.colorAlternate).toBe('#94a3b8');
    expect(themeForMode(customBackbone, 'dark').settings.borderColor).toBeNull();
  });

  test('changing a copied Classic primary preserves its independent backbone pair', () => {
    const custom = { ...Themes.classic,
      primary: ['#2185c5', '#2185c5']
    };
    const dark = themeForMode(custom, 'dark');
    expect(dark.backbone).toEqual({color: '#c8c8c8', colorAlternate: '#808080'});
    expect(themeForMode(custom, 'light').backbone).toEqual({color: '#808080', colorAlternate: '#c8c8c8'});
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

  test('Classic retains its paired neutral backbone colors and opacity through saves', () => {
    cgv.backbone.colorAlternate.opacity = 0.6;
    cgv.theme.apply('classic', {draw: false});
    cgv.theme.setMode('dark', {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    for (const mode of ['light', 'dark', 'light']) {
      loaded.theme.setMode(mode, {draw: false});
      const [main, alternate] = mode === 'light' ? [128, 200] : [200, 128];
      expect(loaded.backbone.color.rgbaString).toBe(`rgba(${main},${main},${main},1)`);
      expect(loaded.backbone.colorAlternate.rgbaString)
        .toBe(`rgba(${alternate},${alternate},${alternate},0.6)`);
      expect(loaded.theme.customized).toBe(false);
    }
  });

  test('mode switches and JSON reloads retain the primary, backbone opacity, and automatic borders', () => {
    cgv.backbone.color.opacity = 0.4;
    cgv.settings.borderColor = 'rgba(0,0,0,0.7)';
    cgv.theme.apply(ProkseeThemes.arctic, {draw: false});
    expect(cgv.settings.borderColor).toBeUndefined();
    for (let cycle = 0; cycle < 3; cycle++) {
      cgv.theme.setMode('dark', {draw: false});
      expect(cgv.backbone.color.rgbaString).toBe('rgba(147,167,198,0.4)');
      expect(cgv.settings.borderColor).toBeUndefined();
      cgv.theme.setMode('light', {draw: false});
      expect(cgv.backbone.color.rgbaString).toBe('rgba(81,94,120,0.4)');
      expect(cgv.settings.borderColor).toBeUndefined();
    }
    cgv.theme.setMode('dark', {draw: false});
    const saved = savedMap(cgv);
    expect(saved.cgview.theme.primary).toBe(0);
    expect(saved.cgview.theme.palette.light[0]).toBe('#223c70');
    expect(saved.cgview.theme.componentDefaults?.settings).toBeUndefined();
    expect(saved.cgview.settings.borderColor).toBeNull();
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe('rgba(81,94,120,0.4)');
    loaded.theme.setMode('dark', {draw: false});
    expect(loaded.backbone.colorAlternate.rgbaString).toBe(rgba('#647086'));
    expect(loaded.settings.borderColor).toBeUndefined();
    expect(loaded.theme.customized).toBe(false);
  });

  test('custom primary supplies the omitted backbone color while borders remain automatic', () => {
    cgv.theme.apply({
      primary: ['#2185c5', '#2185c5']
    }, {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#5183a3'));
    expect(cgv.settings.borderColor).toBeUndefined();
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#75a7c7'));
    expect(cgv.settings.borderColor).toBeUndefined();

    cgv.theme.apply({
      colors: {
        backbone: ['#ff8800', '#ff8800']
      },
      componentDefaults: {
        settings: {
          borderColor: ['#ff8800', '#ff8800']
        }
      },
      primary: ['#2185c5', '#2185c5']
    }, {draw: false, mode: 'light'});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#ff8800'));
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#ff8800'));
    expect(cgv.settings.borderColor.rgbaString).toBe(rgba('#ff8800'));
  });

  test('manual backbone and border edits survive switches and reloads independently', () => {
    cgv.theme.apply(ProkseeThemes.arctic, {draw: false});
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
    const {primary, ...legacy} = ProkseeThemes.arctic;
    legacy.colors = {...legacy.colors, backbone: ['#1a6fa8', '#8eafca']};
    legacy.componentDefaults = {...legacy.componentDefaults, settings: {borderColor: ['#1a6fa8', '#8eafca']}};
    cgv.theme.apply(legacy, {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.definition).not.toHaveProperty('primary');
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.matches('arctic')).toBe(false);
    loaded.theme.setMode('dark', {draw: false});
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.backbone.color.rgbaString).toBe(rgba('#1a6fa8'));
    expect(loaded.settings.borderColor.rgbaString).toBe(rgba('#1a6fa8'));
  });
});
