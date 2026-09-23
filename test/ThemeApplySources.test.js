import Viewer from '../src/Viewer';

describe('Applying themes with authored color sources', () => {
  let cgv;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    document.body.innerHTML = '<div id="map"></div>';
    cgv = new Viewer('#map', {legend: {items: [
      {name: 'CDS', swatchColor: 'rgba(1,2,3,0.4)'},
      {name: 'CDS-2', swatchColor: 'rgba(4,5,6,0.7)'},
      {name: 'Automatic'},
    ]}});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test('restores overrides and assignments before resolving colors in the requested mode', () => {
    const definition = {id: 'test', mode: 'light', legendItems: {
      colors: {cds: '#3366cc', 'cds-2': '#3366cc'}, palette: ['#227733'], colorOrder: [],
    }};
    const overrides = {
      backbone: {color: {color: '#aa3366', authoredMode: 'light'}},
      legend: {backgroundColor: {color: '#555555', authoredMode: 'dark'}},
      legendItems: {'cds-2': {color: '#cc3399', authoredMode: 'light'}},
    };
    const legendAssignments = {automatic: {color: '#114488', authoredMode: 'light'}};
    const before = JSON.stringify({definition, overrides, legendAssignments});
    cgv.theme.apply(definition, {mode: 'dark', overrides, legendAssignments, draw: false});
    const dark = cgv.legend.items().map(item => item.swatchColor.rgbaString);
    expect(cgv.theme.overrides.backbone).toEqual(overrides.backbone);
    expect(cgv.theme.overrides.legendItems).toEqual(overrides.legendItems);
    expect(cgv.theme.toJSON().legendAssignments).toEqual(legendAssignments);
    expect(cgv.legend.items('CDS-2').swatchColor.opacity).toBe(0.7);
    expect(cgv.legend.items('CDS').swatchColor.opacity).toBe(0.4);
    cgv.theme.setMode('light', {draw: false});
    expect(cgv.legend.items('CDS-2').swatchColor.rgbString).toBe('rgb(204,51,153)');
    expect(cgv.legend.items('Automatic').swatchColor.rgbString).toBe('rgb(17,68,136)');
    expect(cgv.backbone.color.rgbString).toBe('rgb(170,51,102)');
    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.legend.items().map(item => item.swatchColor.rgbaString)).toEqual(dark);
    expect(JSON.stringify({definition, overrides, legendAssignments})).toBe(before);
  });

  test('invalid source data leaves the previous theme, colors, and dirty state unchanged', () => {
    cgv.theme.apply('modern', {mode: 'light', draw: false});
    cgv.update({dataHasChanged: false});
    const before = JSON.stringify(cgv.io.toJSON().cgview);
    for (const options of [
      {overrides: {backbone: {color: {color: 'bad', authoredMode: 'light'}}}},
      {legendAssignments: {automatic: {color: '#fff', authoredMode: 'default'}}},
      {legendAssignments: null}, {overrides: []}, {mode: 'invalid'},
    ]) {
      expect(() => cgv.theme.apply('classic', options)).toThrow();
      expect(JSON.stringify(cgv.io.toJSON().cgview)).toBe(before);
      expect(cgv.dataHasChanged).toBe(false);
    }
    expect(() => cgv.theme.apply({settings: {backgroundColor: 'bad'}})).toThrow();
    expect(JSON.stringify(cgv.io.toJSON().cgview)).toBe(before);
  });
});
