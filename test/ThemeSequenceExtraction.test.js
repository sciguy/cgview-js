import ProkseeThemes from '../src/themes/ProkseeThemes';
import Color from '../src/Color';
import Viewer from '../src/Viewer';

const categories = [
  ['ORF', undefined, 'ORF', 'green', 'arc'],
  ['gc-content', undefined, 'GC Content', 'black', 'auto'],
  ['gc-skew', '+', 'GC Skew+', 'rgb(0,153,0)', 'auto'],
  ['gc-skew', '-', 'GC Skew-', 'rgb(153,0,153)', 'auto'],
  ['start-codon', undefined, 'Start', 'blue', 'arc'],
  ['stop-codon', undefined, 'Stop', 'red', 'arc'],
  ['unknown', undefined, 'Unknown', 'grey', 'auto'],
];
const snapshot = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const extract = (viewer, entries = categories) => entries.map(([type, sign]) =>
  viewer.sequence.sequenceExtractor.getLegendItem(type, sign));
const colors = viewer => Array.from(viewer.legend.items(), item => item.swatchColor.rgbaString);

describe('Theme colors for sequence-generated legend items', () => {
  let cgv, other;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div><div id="other"></div>';
    cgv = new Viewer('#map', {sequence: {seq: 'ATGGCCGCTTAA'}});
    other = new Viewer('#other', {sequence: {seq: 'ATGGCCGCTTAA'}});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('unthemed maps retain historical colors and decorations', () => {
    const items = extract(cgv);
    items.forEach((item, i) => {
      expect(item.name).toBe(categories[i][2]);
      expect(item.swatchColor.rgbaString).toBe(new Color(categories[i][3]).rgbaString);
      expect(item.decoration).toBe(categories[i][4]);
    });
    expect(cgv.theme.toJSON()).toBeUndefined();
  });

  test.each(['light', 'dark'])('named colors agree when applying a theme before or after extraction in %s', mode => {
    const named = categories.slice(0, 4);
    extract(other, named);
    other.theme.apply(ProkseeThemes.blueprint, {mode, draw: false});
    cgv.theme.apply(ProkseeThemes.blueprint, {mode, draw: false});
    extract(cgv, named);
    expect(colors(cgv)).toEqual(colors(other));
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.toJSON()).toEqual(other.theme.toJSON());

    other.io.loadJSON(snapshot(cgv));
    for (const appearance of ['light', 'dark', mode]) {
      for (const viewer of [cgv, other]) {
        viewer.theme.setMode(appearance, {draw: false});
        for (const item of viewer.legend.items()) {
          const expected = viewer.theme.current.legendItems.colors[item.name.toLowerCase()];
          expect(item.swatchColor.rgbaString).toBe(new Color(expected).rgbaString);
        }
        expect(viewer.theme.customized).toBe(false);
        expect(viewer.theme.toJSON().overrides).toBeUndefined();
      }
      expect(colors(cgv)).toEqual(colors(other));
    }
  });

  test('unnamed generated categories use stable paired assignments without overrides', () => {
    cgv.theme.apply(ProkseeThemes.blueprint, {mode: 'light', draw: false});
    extract(cgv, categories.slice(4));
    const assignments = cgv.theme.toJSON().legendAssignments;
    expect(Object.keys(assignments).sort()).toEqual(['start', 'stop', 'unknown']);
    other.io.loadJSON(snapshot(cgv));
    for (const viewer of [cgv, other]) {
      for (const mode of ['dark', 'light']) {
        viewer.theme.setMode(mode, {draw: false});
        for (const item of viewer.legend.items()) {
          const index = assignments[item.name.toLowerCase()];
          expect(Number.isInteger(index)).toBe(true);
          expect(item.swatchColor.rgbaString).toBe(new Color(viewer.theme.current.legendItems.palette[index]).rgbaString);
        }
        expect(viewer.theme.toJSON().legendAssignments).toEqual(assignments);
        expect(viewer.theme.customized).toBe(false);
      }
    }
  });

  test.each([0, 0.35])('GC content retains background opacity %s across theme application, modes, and reload', opacity => {
    for (const viewer of [cgv, other]) viewer.settings.update({backgroundColor: `rgba(255,255,255,${opacity})`});
    extract(other, [categories[1]]);
    other.theme.apply(ProkseeThemes.blueprint, {mode: 'dark', draw: false});
    cgv.theme.apply(ProkseeThemes.blueprint, {mode: 'dark', draw: false});
    extract(cgv, [categories[1]]);
    expect(colors(cgv)).toEqual(colors(other));
    other.io.loadJSON(snapshot(cgv));
    for (const viewer of [cgv, other]) {
      for (const mode of ['light', 'dark']) {
        viewer.theme.setMode(mode, {draw: false});
        expect(viewer.legend.items('GC Content').swatchColor.opacity).toBe(opacity);
        expect(viewer.theme.customized).toBe(false);
      }
    }
  });

  test('existing user colors, opacity, and decorations remain untouched', () => {
    cgv.theme.apply(ProkseeThemes.blueprint, {mode: 'dark', draw: false});
    const existing = cgv.legend.addItems(categories.map(([, , name]) => ({
      name: name.toLowerCase(), swatchColor: 'rgba(31,150,190,0.4)', decoration: 'arrow',
    })));
    const before = snapshot(cgv);
    expect(extract(cgv)).toEqual(Array.from(existing));
    expect(colors(cgv)).toEqual(existing.map(() => 'rgba(31,150,190,0.4)'));
    expect(cgv.theme.toJSON()).toEqual(before.cgview.theme);
    expect(cgv.legend.toJSON()).toEqual(before.cgview.legend);
  });

  test('an empty palette keeps generated fallbacks unless a named rule supplies a color', () => {
    cgv.theme.apply({
      palette: {light: [], dark: []}, legendColors: {'gc skew+': ['#123456', '#abcdef']},
    }, {draw: false});
    extract(cgv);
    expect(cgv.legend.items('ORF').swatchColor.rgbaString).toBe(new Color('green').rgbaString);
    expect(cgv.legend.items('Start').swatchColor.rgbaString).toBe(new Color('blue').rgbaString);
    expect(cgv.legend.items('GC Skew+').swatchColor.rgbaString).toBe(new Color('#123456').rgbaString);
    expect(cgv.theme.customized).toBe(false);
    other.io.loadJSON(snapshot(cgv));
    for (const viewer of [cgv, other]) {
      viewer.theme.setMode('dark', {draw: false});
      expect(viewer.legend.items('GC Skew+').swatchColor.rgbaString).toBe(new Color('#abcdef').rgbaString);
      expect(viewer.legend.items('ORF').swatchColor.rgbaString).toBe(new Color('green').rgbaString);
      expect(viewer.theme.customized).toBe(false);
      expect(JSON.stringify(snapshot(viewer))).not.toContain('_defaultSwatchColor');
    }
  });
});
