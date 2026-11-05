import Color from '../src/Color';
import {Themes, themeForMode} from '../src/PluginTheme';
import Viewer from '../src/Viewer';

const copy = value => JSON.parse(JSON.stringify(value));
const savedMap = viewer => copy(viewer.io.toJSON());
const rgba = value => new Color(value).rgbaString;
const definition = () => ({
  id: 'editable', name: 'Editable', description: 'A reusable theme definition.', defaultMode: 'light',
  colors: {foreground: ['#123456', '#abcdef']},
  componentDefaults: {
    annotation: null,
    settings: {borderColor: ['#456789', '#abcdef']},
    dividers: {slot: ['#345678', '#cdefab']},
  },
  palette: {light: ['#126c79', '#a54d85'], dark: ['#66c9dd', '#ef9ecd']},
  primary: 0,
  legendColors: {cds: ['#447799', '#88bbdd']},
  colorOrder: ['Alpha', 'Beta'],
});

describe('Detached theme API values', () => {
  let cgv, loaded;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div><div id="loaded"></div>';
    cgv = new Viewer('#map', {sequence: {length: 2400}, legend: {items: [{name: 'CDS'}]}});
    loaded = new Viewer('#loaded');
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each(['light', 'dark'])('editing a definition copy leaves colors, state, and persistence unchanged in %s', mode => {
    cgv.theme.apply(definition(), {mode, draw: false});
    const original = copy(cgv.theme.definition);
    const before = savedMap(cgv);
    const events = jest.fn();
    cgv.on('theme-update.snapshots', events);
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    cgv.dataHasChanged = false;

    const edited = cgv.theme.definition;
    edited.description = 'Changed description';
    edited.colors.foreground[0] = '#ff0000';
    edited.palette.light.reverse();
    edited.palette.dark[0] = '#00ff00';
    edited.legendColors.cds[1] = '#ff00ff';
    edited.componentDefaults.settings.borderColor[0] = '#000000';
    edited.componentDefaults.dividers.slot[1] = '#ffffff';
    edited.componentDefaults.annotation = ['#112233', '#ddeeff'];
    edited.colorOrder.push('Gamma');
    edited.primary = 1;

    expect(cgv.theme.definition).toEqual(original);
    expect(cgv.theme.definition).not.toBe(edited);
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.dataHasChanged).toBe(false);
    expect(savedMap(cgv)).toEqual(before);
    expect(events).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();
    loaded.io.loadJSON(before);
    for (const appearance of ['dark', 'light']) {
      for (const viewer of [cgv, loaded]) {
        viewer.theme.setMode(appearance, {draw: false});
        const expected = themeForMode(original, appearance);
        expect(viewer.ruler.color.rgbaString).toBe(rgba(expected.ruler.color));
        expect(viewer.legend.items('CDS').swatchColor.rgbaString).toBe(rgba(expected.legendItems.colors.cds));
        expect(viewer.theme.customized).toBe(false);
      }
    }
  });

  test.each(['current', 'apply', 'setMode', 'sameMode', 'toggleMode'])('%s returns a detached resolved profile', method => {
    cgv.theme.apply(definition(), {mode: 'light', draw: false});
    const profile = method === 'current' ? cgv.theme.current
      : method === 'apply' ? cgv.theme.apply(definition(), {mode: 'light', draw: false})
      : method === 'toggleMode' ? cgv.theme.toggleMode({draw: false})
      : cgv.theme.setMode(method === 'sameMode' ? 'light' : 'dark', {draw: false});
    const original = copy(cgv.theme.current);
    const before = savedMap(cgv);
    profile.settings.backgroundColor = '#ff0000';
    profile.dividers.slot.color = '#00ff00';
    profile.legendItems.palette[0] = '#ff00ff';
    profile.legendItems.colors.cds = '#000000';
    profile.legendItems.colorOrder.reverse();
    profile.legendItems.fontColor = '#123456';
    delete profile.annotation;

    expect(cgv.theme.current).toEqual(original);
    expect(cgv.theme.current).not.toBe(profile);
    expect(savedMap(cgv)).toEqual(before);
    expect(cgv.theme.customized).toBe(false);
    const alpha = cgv.legend.addItems({name: 'Alpha'})[0];
    expect(alpha.swatchColor.rgbaString).toBe(rgba(original.legendItems.palette[0]));
    expect(cgv.theme.customized).toBe(false);
  });

  test('registry copies isolate built-in and registered definitions from both viewers', () => {
    cgv.theme.register('editable', definition());
    const original = copy(cgv.theme.themes);
    const builtin = copy(Themes.classic);
    const ids = cgv.theme.ids;
    const edited = cgv.theme.themes;
    edited.classic.palette.light[0] = '#ff0000';
    edited.classic.colors.foreground[0] = '#00ff00';
    edited.editable.componentDefaults.settings.borderColor[0] = '#ff00ff';
    edited.editable.legendColors.cds[1] = '#000000';
    edited.editable.colorOrder.length = 0;
    delete edited.modern;
    edited.newPreset = definition();

    expect(cgv.theme.themes).toEqual(original);
    expect(cgv.theme.ids).toEqual(ids);
    expect(Themes.classic).toEqual(builtin);
    expect(loaded.theme.themes.classic).toEqual(builtin);
    cgv.theme.apply('editable', {draw: false});
    expect(cgv.theme.definition).toEqual(original.editable);
    expect(cgv.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#447799'));
  });

  test('edited definition copies take effect only through apply or register', () => {
    cgv.theme.apply('classic', {mode: 'light', draw: false});
    const edited = cgv.theme.definition;
    edited.colors.foreground = ['#123456', '#abcdef'];
    edited.palette.light[0] = '#234567';
    cgv.theme.register('edited-classic', edited);
    expect(cgv.theme.matches('classic')).toBe(true);
    expect(cgv.ruler.color.rgbaString).not.toBe(rgba('#123456'));
    cgv.theme.apply(edited, {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#123456'));
    expect(cgv.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#234567'));
    edited.colors.foreground[0] = '#ff0000';
    edited.palette.light[0] = '#00ff00';
    cgv.theme.apply('edited-classic', {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#123456'));
    expect(cgv.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#234567'));
    expect(cgv.theme.matches('edited-classic')).toBe(true);
    expect(cgv.theme.customized).toBe(false);
  });

  test('theme-update listeners cannot mutate active or subsequently loaded profiles', () => {
    const onTheme = jest.fn(({theme}) => {
      theme.legendItems.colors.cds = '#ff0000';
      theme.legendItems.palette[0] = '#00ff00';
      theme.ruler.color = '#ff00ff';
    });
    cgv.on('theme-update.snapshots', onTheme);
    const applied = cgv.theme.apply(definition(), {mode: 'light', draw: false});
    expect(applied.legendItems.colors.cds).toBe('#447799');
    expect(cgv.theme.current.legendItems.colors.cds).toBe('#447799');
    expect(cgv.theme.customized).toBe(false);
    cgv.io.loadJSON(savedMap(cgv));
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.theme.current.legendItems.colors.cds).toBe('#88bbdd');
    expect(cgv.legend.items('CDS').swatchColor.rgbaString).toBe(rgba('#88bbdd'));
    expect(cgv.ruler.color.rgbaString).toBe(rgba('#abcdef'));
    expect(cgv.theme.customized).toBe(false);
    expect(onTheme).toHaveBeenCalledTimes(3);
  });

  test.each(['__proto__', 'constructor', 'toString'])('copies registered ID %s as an own property', id => {
    cgv.theme.register(id, definition());
    const edited = cgv.theme.themes;
    expect(Object.prototype.hasOwnProperty.call(edited, id)).toBe(true);
    expect(Object.getPrototypeOf(edited)).toBe(Object.prototype);
    edited[id].palette.light[0] = '#ff0000';
    cgv.theme.apply(id, {draw: false});
    expect(cgv.theme.definition.palette.light[0]).toBe('#126c79');
    expect(cgv.theme.matches(id)).toBe(true);
  });

  test('unthemed getters remain undefined after creation and detachment', () => {
    expect(cgv.theme.definition).toBeUndefined();
    expect(cgv.theme.current).toBeUndefined();
    cgv.theme.apply(definition(), {draw: false});
    const previous = cgv.theme.definition;
    cgv.theme.detach();
    previous.palette.light[0] = '#ff0000';
    expect(cgv.theme.definition).toBeUndefined();
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.toJSON()).toBeUndefined();
  });
});
