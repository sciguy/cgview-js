import Color from '../src/Color';
import Viewer from '../src/Viewer';

const rgba = (color) => new Color(color).rgbaString;
const savedMap = (viewer) => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const assignments = (viewer) => viewer.theme.toJSON().legendAssignments;

describe('Theme legend assignment cleanup', () => {
  let cgv;
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    jest.spyOn(console, 'log').mockImplementation(() => {});
    cgv = new Viewer('#map');
    cgv.theme.apply({
      palette: {
        light: ['#ff0000', '#0000ff'],
        dark: ['#ff0000', '#7951f6']
      },
      legendColors: {
        fixed: ['#00ff00', '#00ff00']
      }
    }, {draw: false, mode: 'light'});
  });
  afterEach(() => jest.restoreAllMocks());

  test('repeated renames retain only current categories and preserve surviving sources', () => {
    const [item, survivor] = cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    const source = assignments(cgv).beta;
    cgv.theme.setMode('dark', {draw: false});
    const survivorColor = survivor.swatchColor.rgbaString;

    ['Gamma', 'Delta', 'Epsilon', 'Alpha'].forEach((name) => {
      item.update({name});
      expect(Object.keys(assignments(cgv)).sort()).toEqual([name.toLowerCase(), 'beta'].sort());
      expect(assignments(cgv).beta).toEqual(source);
      expect(survivor.swatchColor.rgbaString).toBe(survivorColor);
      expect(cgv.theme.customized).toBe(false);
    });
  });

  test.each(['rename', 'removal'])('shared normalized names survive until the last %s', (operation) => {
    const [first, second] = cgv.legend.addItems([
      {name: 'Novel_item'},
      {name: 'NOVEL-item'},
    ]);
    const source = assignments(cgv)['novel item'];
    const color = second.swatchColor.rgbaString;

    first.update({name: ' novel__item '});
    expect(assignments(cgv)).toEqual({'novel item': source});
    expect(first.swatchColor.rgbaString).toBe(color);

    if (operation === 'rename') {
      first.update({name: 'Changed'});
    } else {
      cgv.legend.removeItems(first);
    }
    expect(assignments(cgv)['novel item']).toEqual(source);
    expect(second.swatchColor.rgbaString).toBe(color);

    if (operation === 'rename') {
      second.update({name: ' Changed '});
      expect(second.swatchColor.rgbaString).toBe(first.swatchColor.rgbaString);
      expect(Object.keys(assignments(cgv))).toEqual(['changed']);
    } else {
      cgv.legend.removeItems(second);
      expect(assignments(cgv)).toBeUndefined();
    }
    expect(cgv.theme.customized).toBe(false);
  });

  test('numbered categories retain separate automatic colors through modes, reloads, and removal', () => {
    const items = cgv.legend.addItems([{name: 'Novel'}, {name: 'Novel'}, {name: 'Novel-2'}]);
    expect(items.map(item => item.name)).toEqual(['Novel', 'Novel-2', 'Novel-2-2']);
    const colors = items.map(item => item.swatchColor.rgbaString);
    const sources = assignments(cgv);
    expect(new Set(colors).size).toBe(3);
    expect(Object.keys(sources).sort()).toEqual(['novel', 'novel 2', 'novel 2 2']);

    cgv.theme.setMode('dark', {draw: false});
    expect(new Set(items.map(item => item.swatchColor.rgbaString)).size).toBe(3);
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(assignments(loaded)).toEqual(sources);
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString)).toEqual(colors);

    loaded.legend.removeItems(loaded.legend.items('Novel-2'));
    expect(assignments(loaded)).toEqual({novel: sources.novel, 'novel 2 2': sources['novel 2 2']});
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString)).toEqual([colors[0], colors[2]]);
    expect(loaded.theme.customized).toBe(false);
  });

  test('loading an external shared CDS color preserves it until a theme is reapplied', () => {
    cgv.theme.apply('classic', {draw: false});
    cgv.legend.addItems([{name: 'CDS'}, {name: 'CDS-2'}]);
    const saved = savedMap(cgv);
    const [cds, secondCds] = saved.cgview.legend.items;
    secondCds.swatchColor = cds.swatchColor;
    delete saved.cgview.theme.legendAssignments;

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString))
      .toEqual([cds.swatchColor, cds.swatchColor]);
    loaded.theme.setMode('dark', {draw: false});
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString))
      .toEqual([cds.swatchColor, cds.swatchColor]);

    loaded.theme.apply('classic', {draw: false});
    expect(loaded.legend.items('CDS-2').swatchColor.rgbaString)
      .not.toBe(loaded.legend.items('CDS').swatchColor.rgbaString);
    expect(loaded.theme.customized).toBe(false);
  });

  test.each(['rename', 'removal'])('%s releases colors without recoloring surviving categories', (operation) => {
    const [item, survivor] = cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    const releasedColor = item.swatchColor.rgbaString;
    const survivorColor = survivor.swatchColor.rgbaString;
    const survivorSource = assignments(cgv).beta;

    if (operation === 'rename') {
      item.update({name: 'Fixed'});
      expect(item.swatchColor.rgbaString).toBe(rgba('#00ff00'));
    } else {
      cgv.legend.removeItems(item);
    }
    expect(assignments(cgv)).toEqual({beta: survivorSource});
    const added = cgv.legend.addItems({name: 'Gamma'})[0];
    expect(added.swatchColor.rgbaString).toBe(releasedColor);
    expect(survivor.swatchColor.rgbaString).toBe(survivorColor);
    expect(assignments(cgv).beta).toEqual(survivorSource);
    expect(cgv.theme.customized).toBe(false);
  });

  test('removal also releases a custom color when no automatic assignment is pruned', () => {
    const custom = cgv.legend.addItems({name: 'Fixed'})[0];
    custom.update({swatchColor: '#ff0000'});
    const survivor = cgv.legend.addItems({name: 'Beta'})[0];
    expect(survivor.swatchColor.rgbaString).toBe(rgba('#0000ff'));

    cgv.legend.removeItems(custom);
    const added = cgv.legend.addItems({name: 'Gamma'})[0];
    expect(added.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(survivor.swatchColor.rgbaString).toBe(rgba('#0000ff'));
    expect(cgv.theme.customized).toBe(false);
  });

  test('a new automatic category can reuse the color released by the same rename', () => {
    const [item, survivor] = cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    const color = item.swatchColor.rgbaString;
    const survivorColor = survivor.swatchColor.rgbaString;

    item.update({name: 'Gamma'});
    expect(item.swatchColor.rgbaString).toBe(color);
    expect(survivor.swatchColor.rgbaString).toBe(survivorColor);
    expect(Object.keys(assignments(cgv))).toEqual(['beta', 'gamma']);
    expect(cgv.theme.customized).toBe(false);
  });

  test('renaming a named category releases its old color without recoloring automatic categories', () => {
    cgv.theme.apply({
      palette: {
        light: ['#ff0000', '#0000ff'],
        dark: ['#ff0000', '#7951f6']
      },
      legendColors: {
        fixed: 0,
        'second fixed': ['#00ff00', '#00ff00']
      }
    }, {draw: false});
    const [fixed, survivor] = cgv.legend.addItems([{name: 'Fixed'}, {name: 'Beta'}]);
    const source = assignments(cgv).beta;
    expect(survivor.swatchColor.rgbaString).toBe(rgba('#0000ff'));

    fixed.update({name: 'Second fixed'});
    const added = cgv.legend.addItems({name: 'Gamma'})[0];
    expect(fixed.swatchColor.rgbaString).toBe(rgba('#00ff00'));
    expect(added.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(assignments(cgv).beta).toEqual(source);
    expect(survivor.swatchColor.rgbaString).toBe(rgba('#0000ff'));
    expect(cgv.theme.customized).toBe(false);
  });

  test('a later named color may coincide with a saved assignment without recoloring it', () => {
    cgv.theme.apply({
      palette: {
        light: ['#ff0000'],
        dark: ['#ff0000']
      },
      legendColors: {
        fixed: 0
      }
    }, {draw: false});
    const automatic = cgv.legend.addItems({name: 'Alpha'})[0];
    const source = assignments(cgv).alpha;
    expect(automatic.swatchColor.rgbaString).toBe(rgba('#ff0000'));

    const fixed = cgv.legend.addItems({name: 'Fixed'})[0];
    expect(fixed.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(automatic.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(assignments(cgv).alpha).toEqual(source);
    const added = cgv.legend.addItems({name: 'Beta'})[0];
    expect(added.swatchColor.rgbaString).not.toBe(rgba('#ff0000'));

    cgv.theme.setMode('dark', {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('Alpha').swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(loaded.legend.items('Fixed').swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(assignments(loaded).alpha).toEqual(source);
    expect(loaded.theme.customized).toBe(false);
  });

  test('only the visible override reserves a named category color', () => {
    cgv.theme.apply({
      palette: {
        light: ['#ff0000', '#0000ff'],
        dark: ['#ff0000', '#7951f6']
      },
      legendColors: {
        fixed: 0
      }
    }, {draw: false});
    const fixed = cgv.legend.addItems({name: 'Fixed'})[0];
    fixed.update({swatchColor: '#0000ff'});
    const automatic = cgv.legend.addItems({name: 'Alpha'})[0];
    expect(automatic.swatchColor.rgbaString).toBe(rgba('#ff0000'));
    expect(fixed.swatchColor.rgbaString).toBe(rgba('#0000ff'));
  });

  test('custom colorOrder remains opt-in and survives saved-map and appearance round trips', () => {
    const definition = {
      palette: {
        light: ['#ff0000', '#0000ff'],
        dark: ['#ff0000', '#7951f6']
      },
      legendColors: {
        fixed: ['#00ff00', '#00ff00']
      },
      colorOrder: ['Second', 'First', 'Fixed']
    };
    cgv.legend.addItems([{name: 'First'}, {name: 'Second'}, {name: 'Fixed'}]);
    cgv.theme.apply(definition, {draw: false});
    const colors = cgv.legend.items().map(item => item.swatchColor.rgbaString);
    expect(colors).toEqual(['#0000ff', '#ff0000', '#00ff00'].map(rgba));

    cgv.theme.setMode('dark', {draw: false});
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.definition.colorOrder).toEqual(definition.colorOrder);
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items().map(item => item.swatchColor.rgbaString)).toEqual(colors);
    expect(loaded.theme.customized).toBe(false);
  });

  test('custom swatch and text sources follow renames through automatic and named colors', () => {
    const item = cgv.legend.addItems({name: 'Alpha'})[0];
    item.update({swatchColor: 'rgba(255,136,0,0.4)', fontColor: '#112233'});
    const overrides = cgv.theme.overrides.legendItems.alpha;
    cgv.theme.setMode('dark', {draw: false});
    const darkSwatch = item.swatchColor.rgbaString;
    const darkFont = item.fontColor.rgbaString;

    ['Gamma', 'Fixed', 'Delta'].forEach((name) => {
      item.update({name});
      expect(cgv.theme.overrides.legendItems).toEqual({[name.toLowerCase()]: overrides});
      expect(Object.keys(assignments(cgv) || {})).toEqual(name === 'Fixed' ? [] : [name.toLowerCase()]);
      expect(item.swatchColor.rgbaString).toBe(darkSwatch);
      expect(item.fontColor.rgbaString).toBe(darkFont);
    });

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.overrides.legendItems).toEqual({delta: overrides});
    loaded.theme.setMode('light', {draw: false});
    expect(loaded.legend.items('Delta').swatchColor.rgbaString).toBe(rgba('rgba(255,136,0,0.4)'));
    expect(loaded.legend.items('Delta').fontColor.rgbaString).toBe(rgba('#112233'));
  });

  test('stale imports stay absent through modes, saving, and reloading while sources survive', () => {
    cgv.legend.addItems({name: 'Alpha'});
    cgv.theme.setMode('dark', {draw: false});
    cgv.legend.addItems({name: 'Beta'});
    const sources = assignments(cgv);
    expect(Number.isInteger(sources.alpha)).toBe(true);
    expect(Number.isInteger(sources.beta)).toBe(true);
    const saved = savedMap(cgv);
    saved.cgview.theme.legendAssignments = {
      ' ALPHA ': sources.alpha,
      beta: sources.beta,
      'Retired_category-2': ['#abcdef', 'light'],
    };

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(assignments(loaded)).toEqual(sources);
    expect(loaded.theme.customized).toBe(false);
    loaded.theme.setMode('light', {draw: false});
    loaded.theme.setMode('dark', {draw: false});
    const cleaned = savedMap(loaded);
    expect(cleaned.cgview.theme.legendAssignments).toEqual(sources);
    expect(cleaned.cgview.legend.items).toEqual(saved.cgview.legend.items);

    loaded.io.loadJSON(cleaned);
    expect(assignments(loaded)).toEqual(sources);
    expect(loaded.theme.customized).toBe(false);
  });

  test('prunes stale imports before allocating missing assignments and reconciling colors', () => {
    cgv.legend.addItems([{name: 'Alpha'}, {name: 'Beta'}]);
    const sources = assignments(cgv);
    const saved = savedMap(cgv);
    saved.cgview.theme.legendAssignments = {retired: sources.alpha, beta: sources.beta};

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(assignments(loaded)).toEqual(sources);
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.theme.overrides.legendItems).toBeUndefined();
    expect(savedMap(loaded).cgview.legend.items).toEqual(saved.cgview.legend.items);
  });

  test('drops all imported assignments when the legend is empty', () => {
    const item = cgv.legend.addItems({name: 'Alpha'})[0];
    const color = item.swatchColor.rgbaString;
    const saved = savedMap(cgv);
    saved.cgview.legend.items = [];

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(saved);
    expect(loaded.theme.toJSON()).not.toHaveProperty('legendAssignments');
    const added = loaded.legend.addItems({name: 'Alpha'})[0];
    expect(added.swatchColor.rgbaString).toBe(color);
  });
});
