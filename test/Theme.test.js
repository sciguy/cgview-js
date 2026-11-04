import Color from '../src/Color';
import ThemePlugin, {
  ThemeManager,
  Themes,
  normalizeLegendName,
  themeForMode,
} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = (color) => new Color(color).rgbaString;

const relativeLuminance = (color) => {
  const {r, g, b} = new Color(color).rgb;
  const channels = [r, g, b].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * channels[0]) + (0.7152 * channels[1]) + (0.0722 * channels[2]);
};

const contrastRatio = (first, second) => {
  const luminances = [relativeLuminance(first), relativeLuminance(second)]
    .sort((a, b) => b - a);
  return (luminances[0] + 0.05) / (luminances[1] + 0.05);
};

const prokseeThemeNames = [
  'arctic',
  'aurora',
  'bioluminescence',
  'blueprint',
  'botanical',
  'copper',
  'crystal',
  'daylight',
  'deep_crimson',
  'deep_ocean',
  'forest',
  'glacier',
  'heatwave',
  'infrared',
  'ink',
  'iron_oxide',
  'lava_flow',
  'magma_ocean',
  'neon_cyber',
  'obsidian',
  'quantum',
  'radiant_ocean',
  'sepia',
  'solar_flare',
  'supernova',
];

describe('ThemePlugin', () => {
  let cgv;

  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>';
    jest.spyOn(console, 'log').mockImplementation(() => {});
    cgv = new Viewer('#map');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('is installed as a standard per-viewer plugin without an active theme', () => {
    expect(cgv.plugins.includes(ThemePlugin.id)).toBe(true);
    expect(cgv.theme).toBeInstanceOf(ThemeManager);
    expect(cgv.theme.ids).toEqual(Object.keys(Themes));
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.definition).toBeUndefined();
    expect(cgv.theme.currentId).toBeUndefined();
    expect(cgv.theme.currentMode).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.toJSON()).toBeUndefined();
    expect(cgv.io.toJSON().cgview).not.toHaveProperty('theme');
  });

  test('serializes Classic only after explicitly applying it', () => {
    cgv.theme.apply('classic', {draw: false});
    expect(cgv.theme.matches(Themes.classic)).toBe(true);
    expect(cgv.theme.definition.mode).toBe(Themes.classic.mode);
    expect(cgv.theme.currentId).toBe('classic');
    expect(cgv.theme.currentMode).toBe('default');
    expect(cgv.io.toJSON().cgview.theme).toMatchObject({
      schemaVersion: 1, id: 'classic', mode: 'default', defaultMode: 'light',
    });
    expect(cgv.io.toJSON().cgview.theme).not.toHaveProperty('definition');
    expect(cgv.io.toJSON().cgview.theme).not.toHaveProperty('overrides');
  });

  test('does not serialize registered themes that are not active', () => {
    cgv.theme.register('unused', {
      name: 'Unused',
      mode: 'light',
      settings: {backgroundColor: '#ffffff'},
    });

    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.io.toJSON().cgview).not.toHaveProperty('theme');
    cgv.theme.apply('classic', {draw: false});
    const themeJSON = cgv.io.toJSON().cgview.theme;
    expect(themeJSON.id).toBe('classic');
    expect(JSON.stringify(themeJSON)).not.toContain('Unused');
  });

  test('preserves component defaults and explicit constructor colors without a theme', () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="custom-map"></div>');
    const viewer = new Viewer('#custom-map', {
      settings: {backgroundColor: '#fff4cc'},
      backbone: {color: 'rgba(17,34,51,0.4)'},
      legend: {items: [{name: 'CDS'}, {name: 'tRNA', swatchColor: '#ff8800'}]},
    });

    expect(viewer.settings.backgroundColor.rgbaString).toBe(rgba('#fff4cc'));
    expect(viewer.backbone.color.rgbaString).toBe('rgba(17,34,51,0.4)');
    expect(viewer.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('black'));
    expect(viewer.legend.items('tRNA').swatchColor.rgbaString).toBe(rgba('#ff8800'));
    expect(viewer.theme.current).toBeUndefined();
    expect(viewer.theme.customized).toBe(false);
    expect(viewer.io.toJSON().cgview).not.toHaveProperty('theme');
  });

  test.each(['1.8.0', '1.9.0'])('edits and %s JSON round trips keep a map unthemed', (version) => {
    cgv.ruler.update({color: '#112233'});
    cgv.legend.addItems({name: 'CDS', swatchColor: 'rgba(34,51,68,0.4)'});
    cgv.addCaptions({name: 'Title', fontColor: '#663399'});
    const saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    saved.cgview.version = version;
    expect(saved.cgview).not.toHaveProperty('theme');
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides).toEqual({});

    cgv.theme.apply('modern', {draw: false});
    cgv.io.loadJSON(saved);
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.io.toJSON().cgview).not.toHaveProperty('theme');
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#112233'));
    expect(cgv.legend.items('CDS').swatchColor.rgbaString).toBe('rgba(34,51,68,0.4)');
    expect(cgv.captions()[0].fontColor.rgbaString).toBe(rgba('#663399'));
  });

  test('uses the original legend-color generator until a theme is applied', () => {
    const generateColor = jest.spyOn(Color, 'getColor');
    const [first, second] = cgv.addFeatures([
      {start: 1, stop: 10, legend: 'CDS'},
      {start: 20, stop: 30, legend: 'rRNA'},
    ]);
    expect(generateColor).toHaveBeenCalledTimes(2);
    expect(first.legend.swatchColor.rgbaString).not.toBe(second.legend.swatchColor.rgbaString);
    expect(cgv.theme.current).toBeUndefined();

    generateColor.mockClear();
    cgv.theme.apply('classic', {draw: false});
    const themed = cgv.addFeatures({start: 40, stop: 50, legend: 'tRNA'})[0];
    expect(generateColor).not.toHaveBeenCalled();
    expect(themed.legend.swatchColor.rgbaString).toBe(rgba(Themes.classic.legendItems.colors.trna));
    expect(first.legend.swatchColor.rgbaString).toBe(rgba(Themes.classic.legendItems.colors.cds));
  });

  test('includes and applies the Proksee Theme set', () => {
    expect(Object.keys(Themes)).toEqual([
      'classic',
      'modern',
      'vibrant',
      'colorblind',
      ...prokseeThemeNames,
    ]);
    Object.entries(Themes).forEach(([id, theme]) => {
      expect(theme.id).toBe(id);
      expect(theme.name).toEqual(expect.any(String));
      expect(theme.name).not.toHaveLength(0);
      expect(theme.description).toEqual(expect.any(String));
      expect(theme.description).not.toHaveLength(0);
      expect(['light', 'dark']).toContain(theme.mode);
      expect(theme).not.toHaveProperty('sequence');
      expect(theme).not.toHaveProperty('centerLine');
    });
    expect(Themes.deep_ocean.name).toBe('Deep Ocean');
    expect(Themes.magma_ocean.legendItems.palette.slice(0, 8)).toEqual([
      '#e7784e',
      '#b49adf',
      '#e2bc60',
      '#f39c12',
      '#c0392b',
      '#7b2d8b',
      '#c9b2de',
      '#b8a58c',
    ]);

    const cds = cgv.legend.addItems({name: 'CDS'})[0];
    prokseeThemeNames.forEach((id) => {
      const theme = Themes[id];
      cgv.theme.apply(id, {draw: false});

      expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba(theme.settings.backgroundColor));
      expect(theme.legendItems.colors.cds).toBe(theme.legendItems.palette[0]);
      expect(theme.legendItems.colors.cds).not.toBe(theme.backbone.color);
      expect(cds.swatchColor.rgbaString).toBe(rgba(theme.legendItems.colors.cds));
    });
  });

  test('adapts the Proksee Theme set to opposite light and dark modes', () => {
    const modes = ['light', 'dark'];

    prokseeThemeNames.forEach((id) => {
      const source = Themes[id];
      modes.forEach((mode) => {
        const theme = themeForMode(source, mode);
        const backgrounds = [theme.settings.backgroundColor, theme.legend.backgroundColor];

        expect(theme.id).toBe(id);
        expect(theme.name).toBe(source.name);
        expect(theme.mode).toBe(mode);
        expect(theme).not.toHaveProperty('centerLine');
        expect(themeForMode(source, 'default')).toBe(source);
        expect(theme.legendItems.colors.cds).toBe(theme.legendItems.palette[0]);
        expect(theme.legendItems.colors.cds).not.toBe(theme.backbone.color);
        expect(new Set(theme.legendItems.palette).size).toBe(theme.legendItems.palette.length);

        if (theme !== source) {
          expect(theme.settings.backgroundColor).toBe(mode === 'light' ? '#ffffff' : '#111827');
          expect(theme.ruler.color).toBe(mode === 'light' ? '#172033' : '#f3f4f6');
          [
            ...theme.legendItems.palette,
            ...Object.values(theme.legendItems.colors),
            theme.backbone.color,
          ].forEach((color) => {
            backgrounds.forEach((background) => {
              expect(contrastRatio(color, background)).toBeGreaterThanOrEqual(3);
            });
          });
        }
      });
    });
  });

  test('tracks and reports the applied mode while default uses the preset appearance', () => {
    const updates = [];
    cgv.on('theme-update.mode-test', (event) => updates.push(event));

    const lightAurora = cgv.theme.apply('aurora', {draw: false, mode: 'light'});

    expect(lightAurora).not.toBe(Themes.aurora);
    expect(lightAurora.mode).toBe('light');
    expect(cgv.theme.current).toBe(lightAurora);
    expect(cgv.theme.currentId).toBe('aurora');
    expect(cgv.theme.currentMode).toBe('light');
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba('#ffffff'));
    expect(updates.at(-1)).toEqual(expect.objectContaining({
      id: 'aurora',
      mode: 'light',
    }));

    const defaultAurora = cgv.theme.apply('aurora', {draw: false, mode: 'default'});
    expect(defaultAurora).toBe(cgv.theme.definition);
    expect(cgv.theme.matches(Themes.aurora)).toBe(true);
    expect(defaultAurora.mode).toBe('dark');
    expect(cgv.theme.currentMode).toBe('default');
    expect(updates.at(-1)).toEqual(expect.objectContaining({
      id: 'aurora',
      mode: 'default',
    }));
  });

  test.each(['default', 'light', 'dark'])('discards legacy center-line definitions in %s mode without mutating inputs', (mode) => {
    const legacy = {...Themes.modern, centerLine: {color: '#ff0000'}};
    const original = JSON.parse(JSON.stringify(legacy));
    const centerLine = cgv.centerLine.toJSON();

    expect(themeForMode(legacy, mode)).not.toHaveProperty('centerLine');
    cgv.theme.apply(legacy, {draw: false, mode});
    expect(cgv.theme.definition).not.toHaveProperty('centerLine');
    expect(cgv.theme.current).not.toHaveProperty('centerLine');
    expect(cgv.theme.matches('modern')).toBe(true);
    expect(cgv.theme.matches(legacy)).toBe(true);
    expect(cgv.io.toJSON().cgview.theme).not.toHaveProperty('definition');

    cgv.theme.register('legacy', legacy);
    expect(cgv.theme.themes.legacy).not.toHaveProperty('centerLine');
    cgv.theme.apply('legacy', {draw: false, mode});
    expect(cgv.theme.definition).not.toHaveProperty('centerLine');
    expect(cgv.centerLine.toJSON()).toEqual(centerLine);
    expect(legacy).toEqual(original);
  });

  test('changes mode from the base definition without clearing item overrides', () => {
    cgv.theme.apply('classic', {draw: false});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    item.update({swatchColor: '#222222'});

    expect(item.swatchColor.rgbaString).toBe(rgba('#222222'));
    expect(cgv.theme.overrides.legendItems.cds).toEqual({
      color: rgba('#222222'),
      authoredMode: 'light',
    });

    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbaString).not.toBe(rgba('#222222'));
    expect(cgv.theme.overrides.legendItems.cds.color).toBe(rgba('#222222'));

    cgv.theme.setMode('light', {draw: false});
    expect(item.swatchColor.rgbaString).toBe(rgba('#222222'));
  });

  test.each([
    ['modern', 'default', 'dark', 'light'],
    ['aurora', 'default', 'light', 'dark'],
    [{settings: {backgroundColor: '#fafafa'}}, 'default', 'dark', 'light'],
    [{settings: {backgroundColor: '#121212'}}, 'default', 'light', 'dark'],
    [{}, 'default', 'dark', 'light'],
    ['aurora', 'light', 'dark', 'light'],
    ['modern', 'dark', 'light', 'dark'],
  ])('toggles %j from %s to %s and back to %s', (theme, mode, nextMode, originalMode) => {
    cgv.theme.apply(theme, {draw: false, mode});
    const definition = cgv.theme.definition;
    const background = cgv.settings.backgroundColor.rgbaString;

    const result = cgv.theme.toggleMode({draw: false});
    expect(result).toBe(cgv.theme.current);
    expect(result.mode).toBe(nextMode);
    expect(cgv.theme.currentMode).toBe(nextMode);
    expect(cgv.theme.definition).toBe(definition);
    expect(cgv.settings.backgroundColor.rgbaString).not.toBe(background);
    expect(cgv.theme.customized).toBe(false);

    cgv.theme.toggleMode({draw: false});
    expect(cgv.theme.currentMode).toBe(originalMode);
    expect(cgv.settings.backgroundColor.rgbaString).toBe(background);
    expect(cgv.theme.definition).toBe(definition);
    expect(cgv.theme.customized).toBe(false);
  });

  test('toggling synchronizes direct color edits and preserves their source and opacity', () => {
    cgv.theme.apply('classic', {draw: false});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    const sourceColor = 'rgba(34,34,34,0.4)';
    item.swatchColor.setColor(sourceColor);

    cgv.theme.toggleMode({draw: false});
    expect(item.swatchColor.rgbString).not.toBe('rgb(34,34,34)');
    expect(item.swatchColor.opacity).toBe(0.4);
    expect(cgv.theme.overrides.legendItems.cds).toEqual({
      color: sourceColor,
      authoredMode: 'light',
    });
    expect(cgv.theme.customized).toBe(true);

    cgv.theme.toggleMode({draw: false});
    expect(item.swatchColor.rgbaString).toBe(sourceColor);
    expect(cgv.theme.customized).toBe(true);
  });

  test('toggling notifies controls once and respects the draw option', () => {
    cgv.theme.apply('classic', {draw: false});
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    const onTheme = jest.fn();
    cgv.on('theme-update.toggle-test', onTheme);

    cgv.theme.toggleMode({draw: false});
    expect(draw).not.toHaveBeenCalled();
    expect(onTheme).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenLastCalledWith({
      theme: cgv.theme.current, id: 'classic', mode: 'dark',
    });

    cgv.theme.toggleMode();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenCalledTimes(2);
    expect(onTheme).toHaveBeenLastCalledWith({
      theme: cgv.theme.current, id: 'classic', mode: 'light',
    });
  });

  test('toggling without an active theme fails without changing the map', () => {
    const settings = cgv.settings.toJSON();
    const onTheme = jest.fn();
    cgv.on('theme-update.toggle-test', onTheme);
    const draw = jest.spyOn(cgv.layout, 'drawFull');

    expect(() => cgv.theme.toggleMode()).toThrow('No active theme is available for a mode change.');
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.currentMode).toBeUndefined();
    expect(cgv.settings.toJSON()).toEqual(settings);
    expect(onTheme).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();
  });

  test('uses the latest dark-mode edit as the semantic source color', () => {
    cgv.theme.apply('classic', {draw: false});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    cgv.theme.setMode('dark', {draw: false});
    item.update({swatchColor: '#ffa500'});

    expect(cgv.theme.overrides.legendItems.cds).toEqual({
      color: rgba('#ffa500'),
      authoredMode: 'dark',
    });

    cgv.theme.setMode('light', {draw: false});
    expect(item.swatchColor.rgbaString).not.toBe(rgba('#ffa500'));

    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbaString).toBe(rgba('#ffa500'));
  });

  test('infers mode for custom themes without mode metadata', () => {
    const customTheme = {
      settings: {backgroundColor: '#ffffff'},
    };

    expect(themeForMode(customTheme, 'light')).toBe(customTheme);
    expect(themeForMode(customTheme, 'dark')).toEqual(expect.objectContaining({
      mode: 'dark',
      settings: expect.objectContaining({backgroundColor: '#111827'}),
    }));
  });

  test.each([
    ['CDS', 'cds'],
    [' cds-2 ', 'cds 2'],
    ['CDS-12', 'cds 12'],
    ['CDS-2-2', 'cds 2 2'],
    ['Repeat_region', 'repeat region'],
    ['repeat-region', 'repeat region'],
    ['Repeat_region-2', 'repeat region 2'],
    ['GC Skew +', 'gc skew+'],
    ['GC Skew-', 'gc skew-'],
  ])('normalizes the legend name %s', (name, normalized) => {
    expect(normalizeLegendName(name)).toBe(normalized);
  });

  test('applies custom colors to map components and normalized legend names', () => {
    const caption = cgv.addCaptions({name: 'Test caption'})[0];
    const [cds, duplicateCds, repeat, unmatched] = cgv.legend.addItems([
      {name: 'CDS', swatchColor: '#000000'},
      {name: 'CDS-2', swatchColor: '#000000'},
      {name: 'Repeat_region', swatchColor: '#000000'},
      {name: 'Unmatched item', swatchColor: '#000000'},
    ]);
    const palette = ['#778899'];

    cgv.theme.apply({
      id: 'custom',
      name: 'Custom',
      settings: {backgroundColor: '#101820', borderColor: '#f2aa4c'},
      backbone: {color: '#111111', colorAlternate: '#222222'},
      ruler: {color: '#333333'},
      dividers: {color: '#444444'},
      annotation: {color: '#777777'},
      legend: {backgroundColor: '#888888', defaultFontColor: '#999999'},
      captions: {backgroundColor: '#aaaaaa', fontColor: '#bbbbbb'},
      legendItems: {
        colors: {
          cds: '#123456',
          'CDS-2': '#234567',
          'repeat-region': '#654321',
        },
        palette,
        fontColor: null,
      },
    }, {draw: false});

    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba('#101820'));
    expect(cgv.settings.borderColor.rgbaString).toBe(rgba('#f2aa4c'));
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#111111'));
    expect(cgv.backbone.colorAlternate.rgbaString).toBe(rgba('#222222'));
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#333333'));
    expect(cgv.dividers.track.color.rgbaString).toBe(rgba('#444444'));
    expect(cgv.annotation.color).toBeUndefined();
    expect(cgv.legend.backgroundColor.rgbaString).toBe(rgba('#888888'));
    expect(cgv.legend.defaultFontColor.rgbaString).toBe(rgba('#999999'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('#aaaaaa'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#bbbbbb'));
    expect(cds.swatchColor.rgbaString).toBe(rgba('#123456'));
    expect(duplicateCds.swatchColor.rgbaString).toBe(rgba('#234567'));
    expect(repeat.swatchColor.rgbaString).toBe(rgba('#654321'));
    expect(unmatched.swatchColor.rgbaString).toBe(rgba(palette[0]));
    expect(cds.usingDefaultFontColor).toBe(true);

    const json = cgv.io.toJSON().cgview;
    expect(json.settings.backgroundColor).toBe(rgba('#101820'));
    expect(json.legend.items.find((item) => item.name === 'CDS').swatchColor)
      .toBe(rgba('#123456'));
  });

  test('applying a preset replaces an explicit annotation color', () => {
    cgv.annotation.update({color: '#123456'});

    cgv.theme.apply('vibrant', {draw: false});
    expect(cgv.annotation.color.rgbaString).toBe(rgba(Themes.vibrant.annotation.color));

    expect(cgv.theme.customized).toBe(false);
  });

  test('preserves legend and individual caption background opacities', () => {
    cgv.legend.update({backgroundColor: 'rgba(1,2,3,0.75)'});
    const [firstCaption, secondCaption] = cgv.addCaptions([
      {name: 'First', backgroundColor: 'rgba(4,5,6,0.4)'},
      {name: 'Second', backgroundColor: 'rgba(7,8,9,0.65)'},
    ]);

    cgv.theme.apply({
      legend: {backgroundColor: '#888888'},
      captions: {backgroundColor: '#aaaaaa'},
    }, {draw: false});

    expect(cgv.legend.backgroundColor.rgbaString)
      .toBe(rgba('rgba(136,136,136,0.75)'));
    expect(firstCaption.backgroundColor.rgbaString)
      .toBe(rgba('rgba(170,170,170,0.4)'));
    expect(secondCaption.backgroundColor.rgbaString)
      .toBe(rgba('rgba(170,170,170,0.65)'));

    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.legend.backgroundColor.rgbaString).toBe(rgba('rgba(136,136,136,0.75)'));
    expect(firstCaption.backgroundColor.opacity).toBe(0.4);
    expect(secondCaption.backgroundColor.opacity).toBe(0.65);
  });

  test('uses a stable fallback palette for equivalent unmatched names', () => {
    const [first, second] = cgv.legend.addItems([
      {name: 'Novel_item'},
      {name: 'Novel-item'},
    ]);

    cgv.theme.apply({
      legendItems: {palette: ['#ff0000', '#00ff00', '#0000ff']},
    }, {draw: false});

    expect(first.swatchColor.rgbaString).toBe(second.swatchColor.rgbaString);
  });

  test('uses every seed color before generating additional legend colors', () => {
    const items = cgv.legend.addItems([
      {name: 'Alpha'},
      {name: 'Beta'},
      {name: 'Gamma'},
    ]);
    const palette = ['#ff0000', '#00ff00', '#0000ff'];

    cgv.theme.apply({legendItems: {palette}}, {draw: false});

    const assignedColors = items.map((item) => item.swatchColor.rgbaString);
    expect(new Set(assignedColors)).toEqual(new Set(palette.map((color) => rgba(color))));
  });

  test('uses a palette seed for AMR in every preset without reserving absent categories', () => {
    const item = cgv.legend.addItems({name: 'AMR'})[0];
    Object.values(Themes).forEach((theme) => {
      cgv.theme.apply(theme.id, {draw: false, mode: 'default'});
      expect(theme.legendItems.palette.map(rgba)).toContain(item.swatchColor.rgbaString);
      expect(cgv.theme.toJSON()).not.toHaveProperty('colorOrder');
    });
  });

  test('reserves present named colors and exhausts the remaining seed colors', () => {
    const cds = cgv.legend.addItems({name: 'CDS'})[0];
    const amr = cgv.legend.addItems({name: 'AMR'})[0];
    const fallbackItems = cgv.legend.addItems(
      Array.from({length: Themes.blueprint.legendItems.palette.length}, (_, index) => ({
        name: `Unlisted category ${index + 1}`,
      })),
    );

    cgv.theme.apply('blueprint', {draw: false});

    const fallbackColors = [amr, ...fallbackItems].map((item) => item.swatchColor.rgbaString);
    const cdsColor = rgba(Themes.blueprint.legendItems.colors.cds);
    Themes.blueprint.legendItems.palette.slice(1).forEach((color) => {
      expect(fallbackColors).toContain(rgba(color));
    });
    expect(fallbackColors).not.toContain(cdsColor);
    expect(new Set(fallbackColors).size).toBe(fallbackItems.length + 1);
    expect(cds.swatchColor.rgbaString).toBe(cdsColor);
  });

  test('unknown and hypothetical categories use palette colors instead of divider gray', () => {
    const names = ['Other', 'Unknown', 'Unknown function', 'Hypothetical', 'Hypothetical protein'];
    const items = cgv.legend.addItems(names.map(name => ({name})));
    cgv.theme.apply('blueprint', {draw: false});

    const palette = Themes.blueprint.legendItems.palette.map(rgba);
    items.forEach(item => expect(palette).toContain(item.swatchColor.rgbaString));
    expect(new Set(items.map(item => item.swatchColor.rgbaString)).size).toBe(items.length);
    expect(Object.keys(cgv.theme.toJSON().legendAssignments)).toEqual(names.map(name => name.toLowerCase()).sort());
  });

  test('every preset has explicit core colors that do not depend on palette positions at runtime', () => {
    const names = ['cds', 'trna', 'rrna', 'gc content', 'gc skew+', 'gc skew-', 'orf'];
    const items = cgv.legend.addItems(names.map(name => ({name})));
    Object.values(Themes).forEach((theme) => {
      const expected = theme.id === 'classic'
        ? ['#000099', '#990099', '#009935', '#555555', '#009900', '#990099', theme.legendItems.palette[6]]
        : theme.legendItems.palette.slice(0, 7);
      expect(Object.keys(theme.legendItems.colors)).toEqual(names);
      cgv.theme.apply({
        ...theme,
        legendItems: {...theme.legendItems, palette: [...theme.legendItems.palette].reverse()},
      }, {draw: false, mode: 'default'});
      expect(items.map(item => item.swatchColor.rgbaString)).toEqual(expected.map(rgba));
      expect(cgv.theme.toJSON()).not.toHaveProperty('legendAssignments');
    });
  });

  test('generates distinct colors when legend items outnumber the seed palette', () => {
    const items = cgv.legend.addItems(Array.from({length: 12}, (_, index) => ({
      name: `Novel category ${index + 1}`,
    })));
    const palette = ['#e41a1c', '#377eb8', '#4daf4a'];

    cgv.theme.apply({legendItems: {palette}}, {draw: false});

    const assignedColors = items.map((item) => item.swatchColor.rgbaString);
    expect(new Set(assignedColors).size).toBe(items.length);
    palette.forEach((color) => expect(assignedColors).toContain(rgba(color)));
  });

  test('assigns explicit core colors and distinct automatic colors across a large legend', () => {
    const names = [
      'CDS',
      'tRNA',
      'rRNA',
      'GC Content',
      'GC Skew+',
      'GC Skew-',
      'tmRNA',
      'CARD',
      'ncRNA',
      'Integration/Excision',
      'Replication/Recombination/Repair',
      'Transfer',
      'Stability/Transfer/Defense',
      'CRISPR',
      'Phage',
      'ncRNA Region',
      'ORF',
      'Repeat Region',
      'oriC',
      'Regulatory',
      'Misc Feature',
      'Rep Origin',
      'Alien Hunter',
      'Gene',
      'oriT',
      'Lysis',
      'Terminase',
      'Tail Protein',
      'Integrase',
      'Transposase',
      'AMR',
    ];
    const items = cgv.legend.addItems(names.map((name) => ({name})));

    cgv.theme.apply('blueprint', {draw: false});

    const assignedColors = items.map((item) => item.swatchColor.rgbaString);
    expect(new Set(assignedColors).size).toBe(items.length);
    expect(assignedColors.slice(0, 6))
      .toEqual(Themes.blueprint.legendItems.palette.slice(0, 6).map(rgba));
    Themes.blueprint.legendItems.palette.forEach(color => expect(assignedColors).toContain(rgba(color)));
    expect(items[names.indexOf('ORF')].swatchColor.rgbaString)
      .toBe(rgba(Themes.blueprint.legendItems.palette[6]));
    expect(Object.keys(cgv.theme.toJSON().legendAssignments)).toHaveLength(names.length - 7);
  });

  test('honors intentional explicit duplicates without reusing them for fallbacks', () => {
    const [first, second, fallback] = cgv.legend.addItems([
      {name: 'Fixed A'},
      {name: 'Fixed B'},
      {name: 'Generated'},
    ]);

    cgv.theme.apply({
      legendItems: {
        colors: {
          'fixed a': '#ff0000',
          'fixed b': '#ff0000',
        },
        palette: ['#ff0000', '#00ff00'],
      },
    }, {draw: false});

    expect(first.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(second.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(fallback.swatchColor.rgbaString).toBe(rgba('#00ff00'));
  });

  test('keeps existing assignments when a new legend item is added', () => {
    const initialItems = cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    const theme = {legendItems: {palette: ['#ff0000', '#0000ff']}};
    cgv.theme.apply(theme, {draw: false});
    const initialColors = initialItems.map((item) => item.swatchColor.rgbaString);

    const addedItem = cgv.legend.addItems({name: 'Gamma'})[0];

    expect(initialItems.map((item) => item.swatchColor.rgbaString)).toEqual(initialColors);
    expect(new Set([...initialColors, addedItem.swatchColor.rgbaString]).size).toBe(3);
  });

  test('records explicit added colors but themes colors omitted during addition', () => {
    cgv.theme.apply('classic', {draw: false});
    const explicit = cgv.legend.addItems({
      name: 'CDS',
      swatchColor: '#ff8800',
    })[0];
    const themed = cgv.legend.addItems({name: 'tRNA'})[0];

    expect(explicit.swatchColor.rgbaString).toBe(rgba('#ff8800'));
    expect(themed.swatchColor.rgbaString)
      .toBe(rgba(Themes.classic.legendItems.colors.trna));
    expect(cgv.theme.overrides.legendItems).toEqual({
      cds: {color: rgba('#ff8800'), authoredMode: 'light'},
    });
  });

  test('records colors from individual legend item update maps', () => {
    cgv.theme.apply('classic', {draw: false});
    const [cds, secondCds] = cgv.legend.addItems([
      {name: 'CDS'},
      {name: 'CDS-2'},
    ]);

    cgv.legend.updateItems({
      [cds.cgvID]: {swatchColor: '#ff8800'},
      [secondCds.cgvID]: {swatchColor: '#663399'},
    });

    expect(cgv.theme.overrides.legendItems).toEqual({
      cds: {color: rgba('#ff8800'), authoredMode: 'light'},
      'cds-2': {color: rgba('#663399'), authoredMode: 'light'},
    });
  });

  test.each(['classic', 'aurora'])('the first explicit legend color can match %s without customizing it', (id) => {
    cgv.theme.apply(id, {draw: false});
    const color = Themes[id].legendItems.colors.cds;
    const item = cgv.legend.addItems({name: 'CDS', swatchColor: color})[0];
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides.legendItems).toBeUndefined();

    cgv.theme.toggleMode({draw: false});
    cgv.theme.toggleMode({draw: false});
    expect(item.swatchColor.rgbaString).toBe(rgba(color));
    expect(cgv.theme.customized).toBe(false);
  });

  test('keeps full-name overrides independent for numbered legend items', () => {
    cgv.theme.apply('classic', {draw: false});
    const [cds, secondCds] = cgv.legend.addItems([
      {name: 'CDS'},
      {name: 'CDS-2'},
    ]);

    expect(cds.swatchColor.rgbaString).toBe(rgba(Themes.classic.legendItems.colors.cds));
    expect(secondCds.swatchColor.rgbaString)
      .not.toBe(cds.swatchColor.rgbaString);

    cds.update({swatchColor: '#ff8800'});
    secondCds.update({swatchColor: '#663399'});
    cds.update({name: 'cds'});

    expect(cgv.theme.overrides.legendItems).toEqual({
      cds: {color: rgba('#ff8800'), authoredMode: 'light'},
      'cds-2': {color: rgba('#663399'), authoredMode: 'light'},
    });

    secondCds.update({name: 'Secondary CDS'});
    expect(cgv.theme.overrides.legendItems['cds-2']).toBeUndefined();
    expect(cgv.theme.overrides.legendItems['secondary cds']).toEqual({
      color: rgba('#663399'),
      authoredMode: 'light',
    });

    cgv.legend.removeItems(secondCds);
    expect(cgv.theme.overrides.legendItems['secondary cds']).toBeUndefined();
  });

  test('does not record internal theme colors as overrides', () => {
    cgv.theme.apply('classic', {draw: false});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    expect(cgv.theme.customized).toBe(false);

    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbaString)
      .toBe(rgba(themeForMode(Themes.classic, 'dark').legendItems.colors.cds));
    expect(cgv.theme.overrides.legendItems).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
  });

  test('assigns the same colors regardless of initial legend-item order', () => {
    const names = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];
    const theme = {legendItems: {palette: ['#ff0000', '#0000ff']}};
    const firstItems = cgv.legend.addItems(names.map((name) => ({name})));
    cgv.theme.apply(theme, {draw: false});
    const firstAssignments = Object.fromEntries(firstItems.map((item) => [
      item.name,
      item.swatchColor.rgbaString,
    ]));

    document.body.insertAdjacentHTML('beforeend', '<div id="map-reversed"></div>');
    const reversedViewer = new Viewer('#map-reversed');
    const reversedItems = reversedViewer.legend.addItems(
      names.slice().reverse().map((name) => ({name})),
    );
    reversedViewer.theme.apply(theme, {draw: false});
    const reversedAssignments = Object.fromEntries(reversedItems.map((item) => [
      item.name,
      item.swatchColor.rgbaString,
    ]));

    expect(reversedAssignments).toEqual(firstAssignments);
  });

  test('fills omitted custom theme sections from Classic', () => {
    const item = cgv.legend.addItems({name: 'CDS', swatchColor: '#000000'})[0];

    cgv.theme.apply({
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    expect(item.swatchColor.rgbaString).toBe(rgba('#abcdef'));
    expect(cgv.backbone.color.rgbaString).toBe(rgba(Themes.classic.backbone.color));
  });

  test('a palette-only custom theme colors biological categories without Classic mappings', () => {
    const items = cgv.legend.addItems(['CDS', 'tRNA', 'rRNA'].map(name => ({name})));
    const palette = ['#114477', '#aa2255', '#338866'];
    const theme = {legendItems: {palette}};
    cgv.theme.apply(theme, {draw: false});

    const colors = items.map(item => item.swatchColor.rgbaString);
    expect(new Set(colors)).toEqual(new Set(palette.map(rgba)));
    expect(cgv.theme.definition.legendItems.colors).toEqual({});
    expect(cgv.theme.definition.backbone).toEqual(Themes.classic.backbone);
    expect(theme).toEqual({legendItems: {palette}});

    cgv.theme.setMode('dark', {draw: false});
    const saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    document.body.insertAdjacentHTML('beforeend', '<div id="loaded-map"></div>');
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.definition.legendItems.colors).toEqual({});
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString)).toEqual(colors);
  });

  test('custom named colors replace the default mapping and inherit only omitted palette and style', () => {
    const [cds, trna] = cgv.legend.addItems([{name: 'CDS'}, {name: 'tRNA'}]);
    cgv.theme.apply({legendItems: {colors: {cds: '#abcdef'}}}, {draw: false});
    expect(cgv.theme.definition.legendItems.colors).toEqual({cds: '#abcdef'});
    expect(cds.swatchColor.rgbaString).toBe(rgba('#abcdef'));
    expect(Themes.classic.legendItems.palette.map(rgba)).toContain(trna.swatchColor.rgbaString);

    cgv.theme.apply({legendItems: {colors: {}}}, {draw: false});
    expect(cgv.theme.definition.legendItems.colors).toEqual({});
    [cds, trna].forEach(item => {
      expect(Themes.classic.legendItems.palette.map(rgba)).toContain(item.swatchColor.rgbaString);
    });
  });

  test('style-only customizations inherit Classic mappings and explicit spreads extend them', () => {
    cgv.theme.apply({legendItems: {fontColor: '#123456'}}, {draw: false});
    expect(cgv.theme.definition.legendItems.colors).toEqual(Themes.classic.legendItems.colors);

    const colors = {...Themes.classic.legendItems.colors, cds: '#abcdef'};
    cgv.theme.apply({legendItems: {colors}}, {draw: false});
    expect(cgv.theme.definition.legendItems.colors).toEqual(colors);
  });

  test('materializes partial presets independently of existing custom colors', () => {
    cgv.backbone.update({color: '#223344'});

    cgv.theme.apply({
      id: 'partial',
      name: 'Partial',
      mode: 'light',
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    expect(cgv.backbone.color.rgbaString).toBe(rgba(Themes.classic.backbone.color));
    expect(cgv.theme.definition.backbone.color).toBe(Themes.classic.backbone.color);
    expect(cgv.theme.definition).toEqual(expect.objectContaining(
      Object.fromEntries([
        'settings',
        'backbone',
        'ruler',
        'dividers',
        'annotation',
        'legend',
        'captions',
        'legendItems',
      ].map((section) => [section, expect.any(Object)])),
    ));

    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba(Themes.classic.backbone.color));
  });

  test('registers and applies an identified custom theme', () => {
    cgv.theme.register('ocean', {
      id: 'ignored-registration-id',
      name: 'Ocean',
      settings: {backgroundColor: '#e0f7ff'},
    });
    cgv.theme.apply('ocean', {draw: false});

    expect(cgv.theme.currentId).toBe('ocean');
    expect(cgv.theme.current.name).toBe('Ocean');
    expect(cgv.theme.themes.ocean.id).toBe('ocean');
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba('#e0f7ff'));
    expect(() => cgv.theme.register('ocean', {})).toThrow(/already registered/);
  });

  test('uses a registered theme ID as its fallback display name', () => {
    cgv.theme.register('plain', {});

    expect(cgv.theme.themes.plain).toEqual(expect.objectContaining({
      id: 'plain',
      name: 'plain',
    }));
  });

  test('uses a direct theme ID as its fallback display name', () => {
    const theme = cgv.theme.apply({
      id: 'plain-direct',
      settings: {backgroundColor: '#f5f5f5'},
    }, {draw: false});

    expect(theme).toEqual(expect.objectContaining({
      id: 'plain-direct',
      name: 'plain-direct',
    }));
    expect(cgv.theme.currentId).toBe('plain-direct');
  });

  test('round-trips an active custom theme, mode, and item overrides', () => {
    cgv.theme.register('ocean', {
      id: 'ignored',
      name: 'Ocean',
      description: 'A custom ocean theme.',
      mode: 'dark',
      settings: {backgroundColor: '#071a2b'},
      legend: {backgroundColor: '#102a43'},
      legendItems: {
        colors: {cds: '#38bdf8'},
        palette: ['#38bdf8', '#2dd4bf'],
      },
    });
    cgv.theme.apply('ocean', {draw: false, mode: 'light'});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    item.update({swatchColor: '#222222'});
    const exported = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    const exportedTheme = exported.cgview.theme;

    document.body.insertAdjacentHTML('beforeend', '<div id="round-trip-map"></div>');
    const loadedViewer = new Viewer('#round-trip-map');
    loadedViewer.io.loadJSON(exported);

    expect(loadedViewer.theme.currentId).toBe('ocean');
    expect(loadedViewer.theme.currentMode).toBe('light');
    expect(loadedViewer.theme.matches(cgv.theme.definition)).toBe(true);
    expect(loadedViewer.theme.toJSON().overrides).toEqual(exportedTheme.overrides);
    expect(loadedViewer.theme.ids).not.toContain('ocean');
    expect(loadedViewer.legend.items('CDS').swatchColor.rgbaString)
      .toBe(item.swatchColor.rgbaString);
    expect(loadedViewer.io.toJSON().cgview.theme).toEqual(exportedTheme);

    loadedViewer.theme.setMode('dark', {draw: false});
    expect(loadedViewer.legend.items('CDS').swatchColor.rgbaString)
      .not.toBe(rgba('#222222'));
    loadedViewer.theme.setMode('light', {draw: false});
    expect(loadedViewer.legend.items('CDS').swatchColor.rgbaString)
      .toBe(rgba('#222222'));
  });

  test('keeps concrete JSON colors authoritative while attaching theme state', () => {
    cgv.theme.apply('classic', {draw: false});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    item.update({swatchColor: '#222222'});
    const exported = cgv.io.toJSON();
    exported.cgview.settings.backgroundColor = rgba('#fff4cc');
    exported.cgview.legend.items[0].swatchColor = rgba('#ff00ff');

    document.body.insertAdjacentHTML('beforeend', '<div id="authoritative-map"></div>');
    const loadedViewer = new Viewer('#authoritative-map');
    loadedViewer.io.loadJSON(exported);

    expect(loadedViewer.settings.backgroundColor.rgbaString).toBe(rgba('#fff4cc'));
    expect(loadedViewer.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#ff00ff'));
    expect(loadedViewer.theme.overrides.legendItems.cds).toEqual({
      color: rgba('#ff00ff'),
      authoredMode: 'light',
    });
    loadedViewer.theme.setMode('dark', {draw: false});
    loadedViewer.theme.setMode('light', {draw: false});
    expect(loadedViewer.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#ff00ff'));
    expect(loadedViewer.settings.backgroundColor.rgbaString).toBe(rgba('#fff4cc'));
  });

  test('loads uniform-box JSON without assigning a theme', () => {
    cgv.io.loadJSON({
      cgview: {
        version: '1.9.0',
        sequence: {length: 1000, baseDisplayMode: 'uniformBoxes'},
      },
    });

    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.currentId).toBeUndefined();
    expect(cgv.theme.currentMode).toBeUndefined();
    expect(cgv.io.toJSON().cgview.theme).toBeUndefined();
    expect(() => cgv.theme.setMode('dark', {draw: false}))
      .toThrow(/No active theme/);
  });

  test('themes legend items and captions added after application', () => {
    cgv.theme.apply({
      captions: {backgroundColor: '#102030', fontColor: '#ffffff'},
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    const item = cgv.legend.addItems({name: 'CDS'})[0];
    const caption = cgv.addCaptions({
      name: 'Added later',
      backgroundColor: 'rgba(1,2,3,0.35)',
    })[0];

    expect(item.swatchColor.rgbaString).toBe(rgba('#abcdef'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('rgba(1,2,3,0.35)'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#ffffff'));


  });

  test('reapplying the preset resets custom colors without a restore lifecycle', () => {
    cgv.theme.apply('modern', {draw: false, mode: 'dark'});
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    item.update({swatchColor: '#ffa500'});
    cgv.backbone.update({color: '#abcdef'});
    expect(cgv.theme.customized).toBe(true);

    cgv.theme.apply('modern', {draw: false});
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.currentMode).toBe('dark');
    expect(cgv.backbone.color.rgbaString).toBe(rgba(themeForMode(Themes.modern, 'dark').backbone.color));
  });

  test('redraws by default and can skip drawing', () => {
    const draw = jest.spyOn(cgv, 'draw').mockImplementation(() => {});

    cgv.theme.apply('modern');
    expect(draw).toHaveBeenCalledTimes(1);

    cgv.theme.apply('vibrant', {draw: false});
    expect(draw).toHaveBeenCalledTimes(1);
  });

  test('rejects unknown theme IDs', () => {
    expect(() => cgv.theme.apply('missing-theme')).toThrow(/Unknown theme ID/);
  });

  test('rejects unknown theme modes', () => {
    expect(() => cgv.theme.apply('modern', {mode: 'paper'})).toThrow(/Unknown theme mode/);
    expect(() => themeForMode({...Themes.modern, mode: 'paper'})).toThrow(/Unknown theme mode/);
  });
});
