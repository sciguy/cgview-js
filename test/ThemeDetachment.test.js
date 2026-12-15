import Color from '../src/Color';
import Viewer from '../src/Viewer';

const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const inverted = color => new Color(color).invert().rgbaString;

// Compare all persisted map settings, excluding theme state and timestamps.
const mapData = viewer => {
  const {theme, created, updated, ...map} = savedMap(viewer).cgview;
  return map;
};

describe('Theme detachment', () => {
  let cgv;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    cgv = new Viewer('#map', {
      annotation: {color: '#123456'},
      sequence: {seq: 'ACGT'.repeat(10), color: 'rgba(17,34,51,0.4)'},
    });
    cgv.legend.addItems([{name: 'CDS'}, {name: 'tRNA'}, {name: 'Alpha'}]);
    cgv.addCaptions({name: 'Title'});
    cgv.dividers.track.update({mirror: false});
    cgv.theme.apply('modern', {draw: false, mode: 'light'});
    cgv.ruler.update({color: 'rgba(34,51,68,0.5)'});
    cgv.captions()[0].update({backgroundColor: 'rgba(17,34,51,0.2)'});
    cgv.legend.items('CDS').update({swatchColor: 'rgba(68,85,102,0.3)'});
    cgv.legend.items('CDS').fontColor.opacity = 0.4;
    cgv.legend.items('tRNA').update({fontColor: 'rgba(85,102,119,0.6)'});
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('detaches without changing the current appearance and notifies controls once', () => {
    cgv.theme.setMode('dark', {draw: false});
    const before = mapData(cgv);
    const centerLine = cgv.centerLine.toJSON();
    const onTheme = jest.fn();
    cgv.on('theme-update.detachment-test', onTheme);
    cgv.update({dataHasChanged: false});

    expect(cgv.theme.detach()).toBe(cgv.theme);
    expect(mapData(cgv)).toEqual(before);
    expect(cgv.centerLine.toJSON()).toEqual(centerLine);
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.definition).toBeUndefined();
    expect(cgv.theme.currentId).toBeUndefined();
    expect(cgv.theme.currentMode).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides).toEqual({});
    expect(savedMap(cgv).cgview).not.toHaveProperty('theme');
    expect(cgv.dataHasChanged).toBe(true);
    expect(onTheme).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenCalledWith({theme: undefined, id: undefined, mode: undefined});

    cgv.update({dataHasChanged: false});
    cgv.theme.detach();
    expect(onTheme).toHaveBeenCalledTimes(1);
    expect(cgv.dataHasChanged).toBe(false);

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.current).toBeUndefined();
    expect(mapData(loaded)).toEqual(before);
    expect(loaded.legend.items('CDS').usingDefaultFontColor).toBe(false);
    expect(loaded.legend.items('CDS').fontColor.opacity).toBe(0.4);
    expect(loaded.legend.items('Alpha').usingDefaultFontColor).toBe(true);
  });

  test.each([
    ['invertColors', undefined],
    ['invertColors', {excludeLegends: true}],
    ['invertAllColors', undefined],
    ['invertMapColors', undefined],
  ])('%s(%j) detaches before editing colors and remains unthemed after a round trip', (method, options) => {
    const before = mapData(cgv);
    const centerLine = cgv.centerLine.toJSON();
    const onTheme = jest.fn();
    cgv.on('theme-update.inversion-test', onTheme);
    cgv.on('settings-update.inversion-test', () => {
      expect(cgv.theme.current).toBeUndefined();
    });

    cgv[method](options);
    const after = mapData(cgv);
    expect(after.settings.backgroundColor).toBe(inverted(before.settings.backgroundColor));
    expect(after.ruler.color).toBe(inverted(before.ruler.color));
    expect(after.sequence.color).toBe(inverted(before.sequence.color));
    expect(after.sequence.baseColors).toEqual(before.sequence.baseColors);
    const excludeLegends = method === 'invertMapColors' || options?.excludeLegends;
    expect(after.legend.items[0].swatchColor).toBe(excludeLegends
      ? before.legend.items[0].swatchColor : inverted(before.legend.items[0].swatchColor));
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides).toEqual({});
    expect(onTheme).toHaveBeenCalledTimes(1);
    expect(savedMap(cgv).cgview).not.toHaveProperty('theme');

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(mapData(loaded)).toEqual(after);
    expect(loaded.theme.current).toBeUndefined();
    loaded[method](options);
    expect(mapData(loaded)).toEqual(before);
    expect(savedMap(loaded).cgview).not.toHaveProperty('theme');

    cgv[method](options);
    expect(mapData(cgv)).toEqual(before);
    expect(cgv.centerLine.toJSON()).toEqual(centerLine);
    expect(cgv.theme.current).toBeUndefined();
    expect(onTheme).toHaveBeenCalledTimes(1);
  });

  test('edits and new records stay unthemed until another preset is selected', () => {
    cgv.theme.detach();
    cgv.sequence.update({color: '#aabbcc', baseColors: {onDark: {A: '#abcdef'}}});
    cgv.ruler.update({color: '#112233'});
    cgv.legend.addItems({name: 'Beta'});
    cgv.addCaptions({name: 'New caption'});
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    const sequence = cgv.sequence.toJSON();
    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(savedMap(cgv));
    expect(loaded.theme.current).toBeUndefined();
    expect(loaded.sequence.toJSON()).toEqual(sequence);
    expect(() => loaded.theme.setMode('dark', {draw: false})).toThrow(/No active theme/);

    loaded.theme.apply('vibrant', {draw: false, mode: 'dark'});
    expect(loaded.theme.currentId).toBe('vibrant');
    expect(loaded.theme.currentMode).toBe('dark');
    expect(loaded.theme.customized).toBe(false);
    expect(loaded.sequence.toJSON()).toEqual(sequence);
  });
});
