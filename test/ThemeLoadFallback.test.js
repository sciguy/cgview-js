import Viewer from '../src/Viewer';

const savedMap = viewer => JSON.parse(JSON.stringify(viewer.io.toJSON()));
const mapContent = viewer => {
  const {theme, created, updated, ...content} = savedMap(viewer).cgview;
  return content;
};

describe('Theme load fallback', () => {
  let cgv;
  let saved;
  let expected;
  let warning;
  let themeUpdate;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    document.body.innerHTML = '<div id="source"></div><div id="map"></div>';
    const source = new Viewer('#source', {sequence: {length: 2400}});
    source.legend.addItems([{name: 'CDS'}, {name: 'Novel category'}]);
    source.theme.apply({
      id: 'saved-theme',
      componentDefaults: {
        ruler: ['#345678', '#f3f4f6']
      }
    }, {draw: false});
    source.settings.update({backgroundColor: 'rgba(250,240,230,0.7)'});
    source.backbone.update({color: 'rgba(17,34,51,0)'});
    source.annotation.update({color: '#456789'});
    source.addCaptions({name: 'Saved caption', backgroundColor: 'rgba(10,20,30,0.2)'});
    source.legend.items('CDS').update({swatchColor: 'rgba(90,80,70,0.4)', fontColor: 'rgba(50,40,30,0.3)'});
    source.addFeatures({name: 'Saved feature', start: 10, stop: 100, legend: 'CDS'});
    source.addTracks({name: 'Features', dataMethod: 'source', dataKeys: ['']});
    saved = savedMap(source);
    expected = mapContent(source);
    cgv = new Viewer('#map');
    warning = jest.fn();
    themeUpdate = jest.fn();
    cgv.on('theme-load-warning.test', warning);
    cgv.on('theme-update.test', themeUpdate);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test.each([
    ['unsupported schema', theme => { theme.schemaVersion = 2; }],
    ['missing schema', theme => { delete theme.schemaVersion; }],
    ['missing roles', theme => { delete theme.colors; }],
    ['experimental shape', theme => {
      for (const key of Object.keys(theme)) delete theme[key];
      Object.assign(theme, {schemaVersion: 1, appliedMode: 'light', definition: {id: 'classic'}});
    }],
    ['invalid ID', theme => { theme.id = ''; }],
    ['invalid native mode', theme => { theme.defaultMode = 'default'; }],
    ['invalid primary', theme => { theme.primary = '0'; }],
    ['invalid selected mode', theme => { theme.mode = 'paper'; }],
    ['null defaults', theme => { theme.componentDefaults = null; }],
    ['annotation null pair', theme => { theme.componentDefaults.annotation = [null, null]; }],
    ['mixed annotation pair', theme => { theme.componentDefaults.annotation = [null, '#fff']; }],
    ['mixed border pair', theme => { theme.componentDefaults.settings = {borderColor: ['#123456', null]}; }],
    ['font null pair', theme => { theme.componentDefaults.legendItemFonts = [null, null]; }],
    ['invalid component color', theme => { theme.componentDefaults = {ruler: ['bad-color', '#fff']}; }],
    ['invalid color object', theme => { theme.colors.foreground = [{toString: 1}, '#fff']; }],
    ['missing role', theme => { delete theme.colors.panel; }],
    ['short pair', theme => { theme.colors.panel = ['#fff']; }],
    ['long pair', theme => { theme.colors.panel = ['#fff', '#111', '#222']; }],
    ['source in pair position', theme => { theme.colors.panel = ['#fff', 'light']; }],
    ['null required role', theme => { theme.colors.panel = [null, '#111']; }],
    ['null named colors', theme => { theme.legendColors = null; }],
    ['null named swatch', theme => { theme.legendColors.cds = null; }],
    ['named null pair', theme => { theme.legendColors.cds = [null, null]; }],
    ['mixed named pair', theme => { theme.legendColors.cds = ['#123456', null]; }],
    ['invalid named color', theme => { theme.legendColors.cds = ['bad-color', '#fff']; }],
    ['invalid palette', theme => { theme.palette = ['red']; }],
    ['invalid palette color', theme => { theme.palette.light = ['bad-color']; }],
    ['missing appearance', theme => { delete theme.palette.dark; }],
    ['unequal palettes', theme => { theme.palette.dark.pop(); }],
    ['negative index', theme => { theme.legendColors.cds = -1; }],
    ['fractional index', theme => { theme.legendColors.cds = 0.5; }],
    ['numeric string index', theme => { theme.legendColors.cds = '0'; }],
    ['boolean index', theme => { theme.legendColors.cds = false; }],
    ['out of range index', theme => { theme.primary = theme.palette.light.length; }],
    ['invalid color order', theme => { theme.colorOrder = [42]; }],
    ['invalid override section', theme => { theme.overrides.settings = []; }],
    ['invalid authored mode', theme => { theme.overrides.ruler = ['#123456', 'default']; }],
    ['pair in source position', theme => { theme.overrides.ruler = ['#123456', '#abcdef']; }],
    ['short source', theme => { theme.overrides.ruler = ['#123456']; }],
    ['long source', theme => { theme.overrides.ruler = ['#123456', 'light', 0]; }],
    ['source object', theme => { theme.overrides.ruler = {color: '#fff', authoredMode: 'light'}; }],
    ['invalid override color object', theme => { theme.overrides.ruler = [{toString: 1}, 'light']; }],
    ['null swatch', theme => { theme.overrides.legendItems = {cds: [null, 'light']}; }],
    ['nested swatch', theme => { theme.overrides.legendItems = {cds: {swatchColor: ['#fff', 'light']}}; }],
    ['invalid stale font', theme => { theme.overrides.legendItemFonts = {retired: ['bad', 'dark']}; }],
    ['invalid caption index', theme => { theme.overrides.captions = {'01': {fontColor: ['#fff', 'light']}}; }],
    ['invalid stale caption', theme => { theme.overrides.captions = {99: {fontColor: ['bad', 'dark']}}; }],
    ['invalid assignments', theme => { theme.legendAssignments = []; }],
    ['invalid assignment source', theme => { theme.legendAssignments.invalid = ['bad-color', 'light']; }],
    ['null assignment', theme => { theme.legendAssignments.invalid = [null, 'light']; }],
    ['invalid assignment index', theme => { theme.legendAssignments.invalid = theme.palette.dark.length; }],
  ])('opens an unthemed map with saved colors for %s', (name, corrupt) => {
    corrupt(saved.cgview.theme);
    expect(() => cgv.io.loadJSON(saved)).not.toThrow();
    expect(cgv.loading).toBe(false);
    expect(cgv.dataHasChanged).toBe(false);
    expect(mapContent(cgv)).toEqual(expected);
    expect(cgv.theme.current).toBeUndefined();
    expect(cgv.theme.definition).toBeUndefined();
    expect(cgv.theme.currentId).toBeUndefined();
    expect(cgv.theme.currentMode).toBeUndefined();
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides).toEqual({});
    expect(cgv.theme.ids).not.toContain('saved-theme');
    expect(savedMap(cgv).cgview).not.toHaveProperty('theme');
    expect(themeUpdate).toHaveBeenCalledTimes(1);
    expect(themeUpdate).toHaveBeenCalledWith({
      theme: undefined, id: undefined, mode: undefined, loaded: true,
    });
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning.mock.calls[0][0]).toEqual({
      message: 'Map opened, but its theme could not be restored.',
      error: expect.any(Error),
    });
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  test.each([null, [], 'classic'])('treats %j theme metadata as recoverable', theme => {
    saved.cgview.theme = theme;
    expect(() => cgv.io.loadJSON(saved)).not.toThrow();
    expect(mapContent(cgv)).toEqual(expected);
    expect(cgv.theme.current).toBeUndefined();
    expect(warning).toHaveBeenCalledTimes(1);
  });

  test('supports editing, saving, applying a theme, and loading again after fallback', () => {
    const broken = JSON.parse(JSON.stringify(saved));
    broken.cgview.theme.legendAssignments.invalid = ['bad-color', 'light'];
    cgv.io.loadJSON(broken);
    const recovered = savedMap(cgv);
    cgv.io.loadJSON(recovered);
    expect(mapContent(cgv)).toEqual(expected);
    expect(cgv.theme.current).toBeUndefined();
    cgv.ruler.update({color: '#112233'});
    expect(cgv.theme.customized).toBe(false);

    cgv.theme.apply('modern', {draw: false});
    cgv.ruler.update({color: '#222222'});
    expect(cgv.theme.customized).toBe(true);
    cgv.theme.setMode('dark', {draw: false});
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.ruler.color.rgbaString).toBe('rgba(34,34,34,1)');
    cgv.io.loadJSON(saved);
    expect(cgv.theme.currentId).toBe('saved-theme');
    expect(mapContent(cgv)).toEqual(expected);
    expect(warning).toHaveBeenCalledTimes(1);
  });

  test('valid themes and maps without metadata load without warnings', () => {
    cgv.io.loadJSON(saved);
    expect(cgv.theme.currentId).toBe('saved-theme');
    delete saved.cgview.theme;
    cgv.io.loadJSON(saved);
    expect(cgv.theme.current).toBeUndefined();
    expect(mapContent(cgv)).toEqual(expected);
    expect(warning).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  test('propagates unexpected theme errors and clears loading state', () => {
    const error = new Error('Unexpected theme failure');
    jest.spyOn(cgv.theme, '_reconcileColors').mockImplementationOnce(() => { throw error; });
    expect(() => cgv.io.loadJSON(saved)).toThrow(error);
    expect(cgv.loading).toBe(false);
    expect(warning).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
    cgv.io.loadJSON(saved);
    expect(cgv.theme.currentId).toBe('saved-theme');
  });
});
