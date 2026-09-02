import Color from '../src/Color';
import ThemePlugin, { ThemeManager, Themes, normalizeLegendName } from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const rgba = (color) => new Color(color).rgbaString;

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
    expect(cgv.theme.names).toEqual(Object.keys(Themes));
  });

  test('includes and applies all Genome Artistry themes', () => {
    expect(Object.keys(Themes)).toEqual([
      'classic',
      'light',
      'dark',
      'colorblind',
      ...genomeArtistryThemeNames,
    ]);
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
    genomeArtistryThemeNames.forEach((name) => {
      const theme = Themes[name];
      cgv.theme.apply(name, {draw: false});

      expect(theme.description).toMatch(/Genome Artistry/);
      expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba(theme.settings.backgroundColor));
      expect(theme.legendItems.colors.cds).toBe(theme.legendItems.palette[0]);
      expect(theme.legendItems.colors.cds).not.toBe(theme.backbone.color);
      expect(cds.swatchColor.rgbaString).toBe(rgba(theme.legendItems.colors.cds));
    });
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
      name: 'custom',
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
    expect(cgv.annotation.color.rgbaString).toBe(rgba('#777777'));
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

  test('registers and applies a named custom theme', () => {
    cgv.theme.register('ocean', {
      settings: {backgroundColor: '#e0f7ff'},
    });
    cgv.theme.apply('ocean', {draw: false});

    expect(cgv.theme.currentName).toBe('ocean');
    expect(cgv.settings.backgroundColor.rgbaString).toBe(rgba('#e0f7ff'));
    expect(() => cgv.theme.register('ocean', {})).toThrow(/already registered/);
  });

  test('themes legend items and captions added after application', () => {
    cgv.theme.apply({
      captions: {backgroundColor: '#102030', fontColor: '#ffffff'},
      legendItems: {colors: {cds: '#abcdef'}},
    }, {draw: false});

    const item = cgv.legend.addItems({name: 'CDS'})[0];
    const caption = cgv.addCaptions({name: 'Added later'})[0];

    expect(item.swatchColor.rgbaString).toBe(rgba('#abcdef'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('#102030'));
    expect(caption.fontColor.rgbaString).toBe(rgba('#ffffff'));

    expect(cgv.theme.restore({draw: false})).toBe(true);
    expect(item.swatchColor.rgbaString).toBe(rgba('black'));
    expect(caption.backgroundColor.rgbaString).toBe(rgba('white'));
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

    cgv.theme.apply('dark', {draw: false});
    expect(cgv.theme.restore({draw: false})).toBe(true);

    expect(cgv.settings.backgroundColor.rgbaString).toBe(originalBackground);
    expect(item.swatchColor.rgbaString).toBe(originalSwatch);
    expect(item.fontColor.rgbaString).toBe(originalFont);
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.restore({draw: false})).toBe(false);
  });

  test('redraws by default and can skip drawing', () => {
    const draw = jest.spyOn(cgv, 'draw').mockImplementation(() => {});

    cgv.theme.apply('light');
    expect(draw).toHaveBeenCalledTimes(1);

    cgv.theme.apply('dark', {draw: false});
    expect(draw).toHaveBeenCalledTimes(1);
  });

  test('rejects unknown theme names', () => {
    expect(() => cgv.theme.apply('missing-theme')).toThrow(/Unknown theme/);
  });
});
