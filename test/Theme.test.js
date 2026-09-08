import Color from '../src/Color';
import {BASE_COLOR_KEYS, BASE_COLOR_VARIANTS} from '../src/BaseColorPalette';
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

const genomeArtistryThemeNames = [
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

  test('is installed as a standard per-viewer plugin', () => {
    expect(cgv.plugins.includes(ThemePlugin.id)).toBe(true);
    expect(cgv.theme).toBeInstanceOf(ThemeManager);
    expect(cgv.theme.ids).toEqual(Object.keys(Themes));
    expect(cgv.theme.current).toBe(Themes.classic);
    expect(cgv.theme.definition).toBe(Themes.classic);
    expect(cgv.theme.currentId).toBe('classic');
    expect(cgv.theme.currentMode).toBe('native');
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.canRestore).toBe(false);
  });

  test('serializes Classic as the base theme for a new map', () => {
    expect(cgv.io.toJSON().cgview.theme).toEqual({
      schemaVersion: 1,
      appliedMode: 'native',
      definition: Themes.classic,
      overrides: {legendItems: {}},
    });
  });

  test('does not serialize registered themes that are not active', () => {
    cgv.theme.register('unused', {
      name: 'Unused',
      mode: 'light',
      settings: {backgroundColor: '#ffffff'},
    });

    const themeJSON = cgv.io.toJSON().cgview.theme;
    expect(themeJSON.definition.id).toBe('classic');
    expect(JSON.stringify(themeJSON)).not.toContain('Unused');
  });

  test('includes and applies all Genome Artistry themes', () => {
    expect(Object.keys(Themes)).toEqual([
      'classic',
      'modern',
      'vibrant',
      'colorblind',
      ...genomeArtistryThemeNames,
    ]);
    Object.entries(Themes).forEach(([id, theme]) => {
      expect(theme.id).toBe(id);
      expect(theme.name).toEqual(expect.any(String));
      expect(theme.name).not.toHaveLength(0);
      expect(theme.description).toEqual(expect.any(String));
      expect(theme.description).not.toHaveLength(0);
      expect(['light', 'dark']).toContain(theme.mode);
      BASE_COLOR_VARIANTS.forEach((variant) => {
        expect(Object.keys(theme.sequence.baseColors[variant])).toEqual(BASE_COLOR_KEYS);
        Object.values(theme.sequence.baseColors[variant]).forEach((color) => {
          expect(color).toMatch(/^#[0-9a-f]{6}$/i);
        });
      });
    });
    expect(Themes.deep_ocean.name).toBe('Deep Ocean');
    expect(Themes.magma_ocean.legendItems.palette).toEqual([
      '#e05c2a',
      '#00e5ff',
      '#f9f871',
      '#f39c12',
      '#c0392b',
      '#7b2d8b',
      '#4a1070',
      '#2e1050',
    ]);

    const cds = cgv.legend.addItems({name: 'CDS'})[0];
    genomeArtistryThemeNames.forEach((id) => {
      const theme = Themes[id];
      cgv.theme.apply(id, {draw: false});

      expect(theme.description).toMatch(/Genome Artistry/);
      expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba(theme.settings.backgroundColor));
      expect(theme.legendItems.colors.cds).toBe(theme.legendItems.palette[0]);
      expect(theme.legendItems.colors.cds).not.toBe(theme.backbone.color);
      expect(cds.swatchColor.rgbaString).toBe(rgba(theme.legendItems.colors.cds));
    });
  });

  test('adapts Genome Artistry themes to opposite light and dark modes', () => {
    const modes = ['light', 'dark'];

    genomeArtistryThemeNames.forEach((id) => {
      const source = Themes[id];
      modes.forEach((mode) => {
        const theme = themeForMode(source, mode);
        const backgrounds = [theme.settings.backgroundColor, theme.legend.backgroundColor];

        expect(theme.id).toBe(id);
        expect(theme.name).toBe(source.name);
        expect(theme.mode).toBe(mode);
        expect(themeForMode(source, 'native')).toBe(source);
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

  test('tracks and reports the applied mode without changing native behavior', () => {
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
      restored: false,
    }));

    const nativeAurora = cgv.theme.apply('aurora', {draw: false});
    expect(nativeAurora).toBe(Themes.aurora);
    expect(nativeAurora.mode).toBe('dark');
    expect(cgv.theme.currentMode).toBe('native');
  });

  test('changes mode from the base definition without clearing item overrides', () => {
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

  test('uses the latest dark-mode edit as the semantic source color', () => {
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
    [' cds-2 ', 'cds'],
    ['Repeat_region', 'repeat region'],
    ['repeat-region', 'repeat region'],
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
      centerLine: {color: '#555555'},
      sequence: {color: '#666666'},
      annotation: {color: '#777777'},
      legend: {backgroundColor: '#888888', defaultFontColor: '#999999'},
      captions: {backgroundColor: '#aaaaaa', fontColor: '#bbbbbb'},
      legendItems: {
        colors: {
          cds: '#123456',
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
    expect(cgv.centerLine.color.rgbaString).toBe(rgba('#555555'));
    expect(cgv.sequence.color.rgbaString).toBe(rgba('#666666'));
    expect(cgv.annotation.color).toBeUndefined();
    expect(cgv.legend.backgroundColor.rgbaString).toBe(rgba('#888888'));
    expect(cgv.legend.defaultFontColor.rgbaString).toBe(rgba('#999999'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('#aaaaaa'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#bbbbbb'));
    expect(cds.swatchColor.rgbaString).toBe(rgba('#123456'));
    expect(duplicateCds.swatchColor.rgbaString).toBe(rgba('#123456'));
    expect(repeat.swatchColor.rgbaString).toBe(rgba('#654321'));
    expect(unmatched.swatchColor.rgbaString).toBe(rgba(palette[0]));
    expect(cds.usingDefaultFontColor).toBe(true);

    const json = cgv.io.toJSON().cgview;
    expect(json.settings.backgroundColor).toBe(rgba('#101820'));
    expect(json.legend.items.find((item) => item.name === 'CDS').swatchColor)
      .toBe(rgba('#123456'));
  });

  test('themes and restores an explicit annotation color', () => {
    cgv.annotation.update({color: '#123456'});

    cgv.theme.apply('vibrant', {draw: false});
    expect(cgv.annotation.color.rgbaString).toBe(rgba(Themes.vibrant.annotation.color));

    expect(cgv.theme.restore({draw: false})).toBe(true);
    expect(cgv.annotation.color.rgbaString).toBe(rgba('#123456'));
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

    expect(cgv.theme.restore({draw: false})).toBe(true);
    expect(cgv.legend.backgroundColor.rgbaString)
      .toBe(rgba('rgba(1,2,3,0.75)'));
    expect(firstCaption.backgroundColor.rgbaString)
      .toBe(rgba('rgba(4,5,6,0.4)'));
    expect(secondCaption.backgroundColor.rgbaString)
      .toBe(rgba('rgba(7,8,9,0.65)'));
  });

  test('uses a stable fallback palette for equivalent unmatched names', () => {
    const [first, second] = cgv.legend.addItems([
      {name: 'Novel_item'},
      {name: 'Novel-item-2'},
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

  test('does not reserve seed colors for absent common names', () => {
    const item = cgv.legend.addItems({name: 'Unlisted category'})[0];

    cgv.theme.apply('blueprint', {draw: false});

    expect(Themes.blueprint.legendItems.palette.map((color) => rgba(color)))
      .toContain(item.swatchColor.rgbaString);
  });

  test('reserves explicit semantic colors and exhausts the remaining seed colors', () => {
    const amr = cgv.legend.addItems({name: 'AMR'})[0];
    const fallbackItems = cgv.legend.addItems(
      Array.from({length: Themes.blueprint.legendItems.palette.length}, (_, index) => ({
        name: `Unlisted category ${index + 1}`,
      })),
    );

    cgv.theme.apply('blueprint', {draw: false});

    const fallbackColors = fallbackItems.map((item) => item.swatchColor.rgbaString);
    const cdsColor = rgba(Themes.blueprint.legendItems.colors.cds);
    Themes.blueprint.legendItems.palette.slice(1).forEach((color) => {
      expect(fallbackColors).toContain(rgba(color));
    });
    expect(fallbackColors).not.toContain(cdsColor);
    expect(new Set(fallbackColors).size).toBe(fallbackItems.length);
    expect(fallbackColors).not.toContain(amr.swatchColor.rgbaString);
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

  test('gives common legend names unique stable positions beyond the seed palette', () => {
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
    expect(assignedColors.slice(0, Themes.blueprint.legendItems.palette.length))
      .toEqual(Themes.blueprint.legendItems.palette.map((color) => rgba(color)));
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

  test('keeps case-insensitive full-name overrides separate from semantic matching', () => {
    const [cds, secondCds] = cgv.legend.addItems([
      {name: 'CDS'},
      {name: 'CDS-2'},
    ]);

    expect(cds.swatchColor.rgbaString).toBe(rgba(Themes.classic.legendItems.colors.cds));
    expect(secondCds.swatchColor.rgbaString)
      .toBe(rgba(Themes.classic.legendItems.colors.cds));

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
    const item = cgv.legend.addItems({name: 'CDS'})[0];
    expect(cgv.theme.customized).toBe(false);

    cgv.theme.setMode('dark', {draw: false});
    expect(item.swatchColor.rgbaString)
      .toBe(rgba(themeForMode(Themes.classic, 'dark').legendItems.colors.cds));
    expect(cgv.theme.overrides.legendItems).toEqual({});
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

  test('leaves omitted custom theme sections unchanged', () => {
    const originalBackbone = cgv.backbone.color.rgbaString;
    const item = cgv.legend.addItems({name: 'CDS', swatchColor: '#000000'})[0];

    cgv.theme.apply({
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    expect(item.swatchColor.rgbaString).toBe(rgba('#abcdef'));
    expect(cgv.backbone.color.rgbaString).toBe(originalBackbone);
  });

  test('materializes optional custom sections for stable future mode changes', () => {
    cgv.backbone.update({color: '#223344'});

    cgv.theme.apply({
      id: 'partial',
      name: 'Partial',
      mode: 'light',
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    expect(cgv.backbone.color.rgbaString).toBe(rgba('#223344'));
    expect(cgv.theme.definition.backbone.color).toBe(rgba('#223344'));
    expect(cgv.theme.definition).toEqual(expect.objectContaining(
      Object.fromEntries([
        'settings',
        'backbone',
        'ruler',
        'dividers',
        'centerLine',
        'sequence',
        'annotation',
        'legend',
        'captions',
        'legendItems',
      ].map((section) => [section, expect.any(Object)])),
    ));

    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.backbone.color.rgbaString).not.toBe(rgba('#223344'));
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.backbone.color.rgbaString).toBe(rgba('#223344'));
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
    expect(loadedViewer.theme.definition).toEqual(exportedTheme.definition);
    expect(loadedViewer.theme.overrides).toEqual(exportedTheme.overrides);
    expect(loadedViewer.theme.ids).toContain('ocean');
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
      color: rgba('#222222'),
      authoredMode: 'light',
    });
  });

  test('loads legacy JSON without assigning a theme', () => {
    cgv.io.loadJSON({
      cgview: {
        version: '1.9.0',
        sequence: {length: 1000},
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
    expect(caption.backgroundColor.rgbaString).toBe(rgba('rgba(16,32,48,0.35)'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#ffffff'));

    expect(cgv.theme.restore({draw: false})).toBe(true);
    expect(item.swatchColor.rgbaString).toBe(rgba('black'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('rgba(1,2,3,0.35)'));
  });

  test('restores colors captured before the first theme application', () => {
    const item = cgv.legend.addItems({
      name: 'CDS',
      swatchColor: '#123123',
      fontColor: '#456456',
    })[0];
    const originalBackground = cgv.settings.backgroundColor.rgbaString;
    const originalSwatch = item.swatchColor.rgbaString;
    const originalFont = item.fontColor.rgbaString;

    cgv.theme.apply('vibrant', {draw: false});
    expect(cgv.theme.restore({draw: false})).toBe(true);

    expect(cgv.settings.backgroundColor.rgbaString).toBe(originalBackground);
    expect(item.swatchColor.rgbaString).toBe(originalSwatch);
    expect(item.fontColor.rgbaString).toBe(originalFont);
    expect(cgv.theme.current).toBe(Themes.classic);
    expect(cgv.theme.currentId).toBe('classic');
    expect(cgv.theme.currentMode).toBe('native');
    expect(cgv.theme.overrides.legendItems.cds).toEqual({
      color: originalSwatch,
      authoredMode: 'light',
    });
    expect(cgv.theme.restore({draw: false})).toBe(false);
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
