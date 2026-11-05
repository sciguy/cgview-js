import Color from '../src/Color';
import Viewer from '../src/Viewer';

const rgba = color => new Color(color).rgbaString;
const dividerTheme = {
  defaultMode: 'light',
  componentDefaults: {
    dividers: {
      track: ['#ff0000', '#94a3b8'],
      slot: ['#0000ff', '#94a3b8']
    }
  }
};
const colors = viewer => [viewer.dividers.track, viewer.dividers.slot].map(divider => divider.color.rgbaString);

describe('Theme divider synchronization', () => {
  let cgv;

  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '<div id="map"></div><div id="loaded-map"></div>';
    cgv = new Viewer('#map');
    cgv.theme.apply(dividerTheme, {draw: false});
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test.each(['update', 'setter', 'direct'])('%s unmirroring applies separate theme colors immediately', method => {
    const notifications = [];
    cgv.on('dividers-update.test', ({dividers, mirrored}) => {
      notifications.push({dividers, mirrored, colors: colors(cgv)});
    });
    const themeUpdate = jest.fn();
    cgv.on('theme-update.test', themeUpdate);
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    expect(colors(cgv)).toEqual([rgba('#0000ff'), rgba('#0000ff')]);

    if (method === 'update') cgv.dividers.track.update({mirror: false});
    if (method === 'setter') cgv.dividers.track.mirror = false;
    if (method === 'direct') cgv.dividers.mirrorDivider();

    expect(notifications).toEqual([{
      dividers: cgv.dividers, mirrored: false, colors: [rgba('#ff0000'), rgba('#0000ff')],
    }]);
    expect(cgv.theme.customized).toBe(false);
    expect(themeUpdate).not.toHaveBeenCalled();
    expect(draw).not.toHaveBeenCalled();

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON())));
    expect(colors(loaded)).toEqual(colors(cgv));
    expect(loaded.theme.customized).toBe(false);
  });

  test.each(['track', 'slot'])('linking from %s retains its color, then unlinking restores the theme pair', name => {
    cgv.dividers.track.update({mirror: false});
    const selected = cgv.dividers[name];
    selected.update({thickness: 3, spacing: 4, visible: false});
    const expected = selected.color.rgbaString;
    const notifications = [];
    cgv.on('dividers-update.test', ({mirrored}) => notifications.push({mirrored, colors: colors(cgv)}));

    selected.update({mirror: true});
    expect(cgv.dividers.track).toBe(selected);
    expect(cgv.dividers.slot).toBe(selected);
    expect(colors(cgv)).toEqual([expected, expected]);
    expect(selected.toJSON()).toMatchObject({thickness: 3, spacing: 4, visible: false});

    cgv.dividers.track.update({mirror: false});
    expect(colors(cgv)).toEqual([rgba('#ff0000'), rgba('#0000ff')]);
    expect(cgv.theme.customized).toBe(false);
    expect(notifications).toEqual([
      {mirrored: true, colors: [expected, expected]},
      {mirrored: false, colors: [rgba('#ff0000'), rgba('#0000ff')]},
    ]);
  });

  test('repeated mirror settings preserve the divider objects and their colors', () => {
    const notification = jest.fn();
    cgv.on('dividers-update.test', notification);
    const shared = cgv.dividers.track;
    shared.update({mirror: true});
    expect(cgv.dividers.track).toBe(shared);
    expect(notification).not.toHaveBeenCalled();

    shared.update({mirror: false});
    const {track, slot} = cgv.dividers;
    track.update({color: '#112233'});
    slot.update({color: '#445566'});
    notification.mockClear();
    track.update({mirror: false});
    cgv.dividers.mirrorDivider();
    expect(cgv.dividers.track).toBe(track);
    expect(cgv.dividers.slot).toBe(slot);
    expect(colors(cgv)).toEqual([rgba('#112233'), rgba('#445566')]);
    expect(notification).not.toHaveBeenCalled();
  });

  test.each(['update', 'direct color edit'])('inherits custom source colors in dark mode after a %s', method => {
    const custom = 'rgba(17,34,51,0.4)';
    if (method === 'update') cgv.dividers.slot.update({color: custom});
    else cgv.dividers.slot.color.setColor(custom);
    cgv.theme.setMode('dark', {draw: false});
    const dark = cgv.dividers.slot.color.rgbaString;
    cgv.dividers.track.update({mirror: false});
    expect(colors(cgv)).toEqual([dark, dark]);
    expect(cgv.theme.overrides.dividers.track.color).toEqual({color: custom, authoredMode: 'light'});
    expect(cgv.theme.overrides.dividers.slot.color).toEqual({color: custom, authoredMode: 'light'});

    const loaded = new Viewer('#loaded-map');
    loaded.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON())));
    loaded.theme.setMode('light', {draw: false});
    expect(colors(loaded)).toEqual([custom, custom]);
  });

  test.each(['track', 'slot'])('linking from a customized %s preserves its source through mode changes', name => {
    cgv.dividers.track.update({mirror: false});
    cgv.dividers.track.update({color: '#112233'});
    cgv.dividers.slot.update({color: '#445566'});
    const expected = cgv.dividers[name].color.rgbaString;
    cgv.dividers[name].update({mirror: true});
    expect(colors(cgv)).toEqual([expected, expected]);
    cgv.theme.setMode('dark', {draw: false});
    cgv.dividers.track.update({mirror: false});
    cgv.theme.setMode('light', {draw: false});
    expect(colors(cgv)).toEqual([expected, expected]);
  });

  test('captures direct color edits before unlinking reapplies the theme', () => {
    cgv.dividers.slot.color.setColor('#112233');
    cgv.dividers.mirrorDivider();
    expect(colors(cgv)).toEqual([rgba('#112233'), rgba('#112233')]);
    expect(cgv.theme.overrides.dividers.track.color).toEqual({color: rgba('#112233'), authoredMode: 'light'});
    expect(cgv.theme.overrides.dividers.slot.color).toEqual({color: rgba('#112233'), authoredMode: 'light'});
  });

  test('splitting in dark mode uses the current theme colors without introducing overrides', () => {
    cgv.theme.setMode('dark', {draw: false});
    const expected = cgv.theme.current.dividers;
    cgv.dividers.track.update({mirror: false});
    expect(colors(cgv)).toEqual([rgba(expected.track.color), rgba(expected.slot.color)]);
    expect(cgv.theme.customized).toBe(false);
    cgv.theme.setMode('light', {draw: false});
    expect(colors(cgv)).toEqual([rgba('#ff0000'), rgba('#0000ff')]);
  });

  test('synchronizes inside a viewer batch without changing style geometry or adding draws', () => {
    const draw = jest.spyOn(cgv.layout, 'drawFull');
    const calculation = jest.spyOn(cgv.layout, '_calculateMaxMapThickness');
    cgv.batchUpdates(() => {
      cgv.dividers.track.update({mirror: false});
      cgv.dividers.track.update({visible: true, thickness: 3});
      cgv.dividers.slot.update({visible: false, thickness: 0.5});
      expect(colors(cgv)).toEqual([rgba('#ff0000'), rgba('#0000ff')]);
      expect(draw).not.toHaveBeenCalled();
    });
    expect(calculation).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(cgv.dividers.track.toJSON()).toMatchObject({visible: true, thickness: 3});
    expect(cgv.dividers.slot.toJSON()).toMatchObject({visible: false, thickness: 0.5});
    expect(cgv.theme.customized).toBe(false);
  });

  test('unassociated maps retain their existing colors when splitting dividers', () => {
    cgv.io.loadJSON({cgview: {
      version: '1.9.0',
      sequence: {length: 1000, baseDisplayMode: 'uniformBoxes'},
      dividers: {slot: {color: '#123456'}},
    }});
    expect(cgv.theme.current).toBeUndefined();
    cgv.dividers.track.update({mirror: false});
    expect(colors(cgv)).toEqual([rgba('#123456'), rgba('#123456')]);
    expect(cgv.theme.current).toBeUndefined();
  });
});
