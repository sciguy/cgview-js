import Color from '../src/Color';
import CGRange from '../src/CGRange';
import {DEFAULT_BASE_COLORS} from '../src/BaseColorPalette';
import Viewer from '../src/Viewer';

const rgba = (color) => new Color(color).rgbaString;

describe('Sequence base coloring', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div><div id="second-map"></div>';
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('uses sequence.color for backward-compatible single-color rendering', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ATGCN', color: 'navy'},
    });

    expect(cgv.sequence.baseColorMode).toBe('single');
    expect(cgv.sequence._colorForBase('A', 1)).toBe(rgba('navy'));
    expect(cgv.sequence._colorForBase('N', 5)).toBe(rgba('navy'));
    expect(cgv.sequence.toJSON()).not.toHaveProperty('baseColorMode');
    expect(cgv.sequence.toJSON({includeDefaults: true})).not.toHaveProperty('baseColorMode');
  });

  test('uses semantic theme colors for canonical, RNA, and ambiguous bases', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'ACGTUN-', baseColorMode: 'byBase'},
    });

    // The default gray backbone uses the brighter dark-background palette.
    expect(cgv.sequence._colorForBase('A', 1)).toBe(DEFAULT_BASE_COLORS.onDark.A);
    expect(cgv.sequence._colorForBase('C', 2)).toBe(DEFAULT_BASE_COLORS.onDark.C);
    expect(cgv.sequence._colorForBase('G', 3)).toBe(DEFAULT_BASE_COLORS.onDark.G);
    expect(cgv.sequence._colorForBase('T', 4)).toBe(DEFAULT_BASE_COLORS.onDark.T);
    expect(cgv.sequence._colorForBase('U', 5)).toBe(DEFAULT_BASE_COLORS.onDark.T);
    expect(cgv.sequence._colorForBase('N', 6)).toBe(DEFAULT_BASE_COLORS.onDark.ambiguous);
    expect(cgv.sequence._colorForBase('-', 7)).toBe(DEFAULT_BASE_COLORS.onDark.ambiguous);
  });

  test('selects light and dark palettes independently for contigs in one map', () => {
    const cgv = new Viewer('#map', {
      sequence: {
        baseColorMode: 'byBase',
        contigs: [
          {name: 'Light', seq: 'A', color: 'white'},
          {name: 'Dark', seq: 'C', color: 'black'},
        ],
      },
    });

    expect(cgv.sequence._baseColorVariantForBp(1)).toBe('onLight');
    expect(cgv.sequence._baseColorVariantForBp(2)).toBe('onDark');
    expect(cgv.sequence._colorForBase('A', 1)).toBe(DEFAULT_BASE_COLORS.onLight.A);
    expect(cgv.sequence._colorForBase('C', 2)).toBe(DEFAULT_BASE_COLORS.onDark.C);
  });

  test('classifies translucent backbones after compositing over the map background', () => {
    const cgv = new Viewer('#map', {
      settings: {backgroundColor: 'white'},
      backbone: {color: 'rgba(0,0,0,0.2)'},
      sequence: {seq: 'A', baseColorMode: 'byBase'},
    });

    // 20% black over white renders as a light gray, rather than raw black.
    expect(cgv.sequence._baseColorVariantForBp(1)).toBe('onLight');
    expect(cgv.sequence._colorForBase('A', 1)).toBe(DEFAULT_BASE_COLORS.onLight.A);

    cgv.settings.update({backgroundColor: 'black'});
    cgv.backbone.update({color: 'rgba(255,255,255,0.2)'});

    // 20% white over black renders as a dark gray, rather than raw white.
    expect(cgv.sequence._baseColorVariantForBp(1)).toBe('onDark');
    expect(cgv.sequence._colorForBase('A', 1)).toBe(DEFAULT_BASE_COLORS.onDark.A);
  });

  test('theme changes update sequence colors and palettes without changing the mode', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'A', baseColorMode: 'byBase'},
    });
    const customBaseColors = {
      onLight: {...DEFAULT_BASE_COLORS.onLight, A: '#006400'},
      onDark: {...DEFAULT_BASE_COLORS.onDark, A: '#98fb98'},
    };

    cgv.theme.apply({
      id: 'custom-bases',
      name: 'Custom Bases',
      mode: 'light',
      sequence: {
        color: '#123456',
        baseColorMode: 'single',
        baseColors: customBaseColors,
      },
    }, {draw: false});

    expect(cgv.sequence.color.rgbaString).toBe(rgba('#123456'));
    expect(cgv.sequence.baseColors).toEqual(customBaseColors);
    expect(cgv.sequence.baseColorMode).toBe('byBase');

    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.sequence.baseColors).toEqual(customBaseColors);
    expect(cgv.sequence.baseColorMode).toBe('byBase');

    cgv.sequence.update({baseColorMode: 'single'});
    cgv.theme.apply('vibrant', {draw: false});
    expect(cgv.sequence.baseColorMode).toBe('single');
  });

  test('stores palette edits in the existing theme override state', () => {
    const cgv = new Viewer('#map', {
      sequence: {seq: 'A', baseColorMode: 'byBase'},
    });

    cgv.sequence.update({baseColors: {onLight: {A: '#ff8800'}}});

    expect(cgv.theme.customized).toBe(true);
    expect(cgv.theme.overrides.sequence.baseColors).toEqual({
      onLight: {A: '#ff8800'},
    });
    expect(cgv.sequence.baseColors.onLight.A).toBe('#ff8800');
    expect(cgv.sequence.baseColors.onDark.A).toBe(DEFAULT_BASE_COLORS.onDark.A);

    cgv.theme.setMode('dark', {draw: false});
    expect(cgv.sequence.baseColors.onLight.A).toBe('#ff8800');
    expect(cgv.theme.overrides.sequence.baseColors.onLight.A).toBe('#ff8800');

    cgv.theme.apply('modern', {draw: false});
    expect(cgv.theme.customized).toBe(false);
    expect(cgv.theme.overrides).not.toHaveProperty('sequence');
    expect(cgv.sequence.baseColors.onLight.A).toBe(DEFAULT_BASE_COLORS.onLight.A);
  });

  test('loads legacy sequence JSON as single color and ignores colorBases', () => {
    const cgv = new Viewer('#map');

    cgv.io.loadJSON({
      cgview: {
        version: '1.9.0',
        sequence: {seq: 'ATGC', color: 'navy', colorBases: true},
      },
    });

    expect(cgv.sequence.baseColorMode).toBe('single');
    expect(cgv.sequence._colorForBase('A', 1)).toBe(rgba('navy'));
    expect(cgv.io.toJSON().cgview.sequence).not.toHaveProperty('baseColorMode');
    expect(cgv.io.toJSON().cgview.sequence).not.toHaveProperty('colorBases');
  });

  test('round trips by-base mode, theme palettes, and palette overrides', () => {
    const firstViewer = new Viewer('#map', {
      sequence: {seq: 'AC', baseColorMode: 'byBase'},
    });
    firstViewer.theme.apply({
      id: 'round-trip-bases',
      name: 'Round Trip Bases',
      mode: 'light',
      sequence: {
        color: '#112233',
        baseColors: {
          onLight: {...DEFAULT_BASE_COLORS.onLight, C: '#654321'},
          onDark: {...DEFAULT_BASE_COLORS.onDark, C: '#fedcba'},
        },
      },
    }, {draw: false});
    firstViewer.sequence.update({baseColors: {onDark: {A: '#abcdef'}}});

    const exported = firstViewer.io.toJSON();
    expect(exported.cgview.sequence.baseColorMode).toBe('byBase');
    expect(exported.cgview.theme.definition.sequence.baseColors.onLight.C).toBe('#654321');
    expect(exported.cgview.theme.overrides.sequence.baseColors.onDark.A).toBe('#abcdef');

    const secondViewer = new Viewer('#second-map');
    secondViewer.io.loadJSON(exported);

    expect(secondViewer.sequence.baseColorMode).toBe('byBase');
    expect(secondViewer.sequence.color.rgbaString).toBe(rgba('#112233'));
    expect(secondViewer.sequence.baseColors).toEqual(firstViewer.sequence.baseColors);
    expect(secondViewer.theme.overrides).toEqual(firstViewer.theme.overrides);
    expect(secondViewer.io.toJSON().cgview.theme).toEqual(exported.cgview.theme);
  });

  test.each(['horizontal', 'curved'])('fills boxes on both strands across the origin with %s bases', (orientation) => {
    const cgv = new Viewer('#map', {
      sequence: {
        baseColorMode: 'byBase',
        baseTextOrientation: orientation,
        contigs: [
          {name: 'Light', seq: 'AC', color: 'white'},
          {name: 'Dark', seq: 'GU', color: 'black'},
        ],
      },
    });
    jest.spyOn(cgv.backbone, 'pixelsPerBp').mockReturnValue(20);
    jest.spyOn(cgv.backbone, 'visibleRange', 'get')
      .mockReturnValue(new CGRange(cgv.sequence.mapContig, 4, 2));
    const ctx = cgv.canvas.context('map');
    const rendered = [];
    let fill;
    let currentBase;
    const drawBase = cgv.sequence._drawBase;
    jest.spyOn(cgv.sequence, '_drawBase').mockImplementation(function(...args) {
      currentBase = args[1];
      return drawBase.apply(this, args);
    });
    jest.spyOn(ctx, 'fill').mockImplementation(() => { fill = rgba(ctx.fillStyle); });
    jest.spyOn(ctx, 'fillText').mockImplementation((base) => {
      rendered.push({base, fill, text: rgba(ctx.fillStyle)});
    });
    jest.spyOn(ctx, 'drawImage').mockImplementation((image) => {
      const glyphContext = image.getContext('2d');
      rendered.push({base: currentBase, fill, text: rgba(glyphContext.fillStyle)});
    });

    cgv.sequence.draw();

    expect(rendered).toEqual([
      {base: 'U', fill: rgba(DEFAULT_BASE_COLORS.onDark.T), text: rgba('black')},
      {base: 'A', fill: rgba(DEFAULT_BASE_COLORS.onDark.A), text: rgba('black')},
      {base: 'A', fill: rgba(DEFAULT_BASE_COLORS.onLight.A), text: rgba('white')},
      {base: 'T', fill: rgba(DEFAULT_BASE_COLORS.onLight.T), text: rgba('white')},
      {base: 'C', fill: rgba(DEFAULT_BASE_COLORS.onLight.C), text: rgba('white')},
      {base: 'G', fill: rgba(DEFAULT_BASE_COLORS.onLight.G), text: rgba('white')},
    ]);

    cgv.sequence.update({baseColorMode: 'single', color: 'navy'});
    rendered.length = 0;
    cgv.sequence.draw();
    expect(rendered).toHaveLength(6);
    expect(rendered.every(({text, fill}) => text === rgba('navy') && fill === rgba('#e5e7eb'))).toBe(true);
  });

  test('chooses text contrast from custom fills and refreshes cached palette styles', () => {
    const cgv = new Viewer('#map', {sequence: {seq: 'ATGN', baseColorMode: 'byBase',
      baseColors: {onDark: {A: 'black', T: 'white', ambiguous: '#000080'}},
    }});
    const sequence = cgv.sequence;
    expect(sequence._baseCellStyleForBase('A', 1).text).toBe(rgba('white'));
    expect(sequence._baseCellStyleForBase('U', 2).text).toBe(rgba('black'));
    expect(sequence._baseCellStyleForBase('N', 4).text).toBe(rgba('white'));
    const cached = sequence._baseCellStyleForBase('A', 1);
    expect(sequence._baseCellStyleForBase('A', 1)).toBe(cached);
    sequence.update({baseColors: {onDark: {A: 'white'}}});
    expect(sequence._baseCellStyleForBase('A', 1).text).toBe(rgba('black'));
    expect(sequence._baseCellStyleForBase('A', 1)).not.toBe(cached);
  });

  test('chooses contrasting letters after compositing translucent fills over each contig', () => {
    const fill = 'rgba(0,0,0,0.1)';
    const cgv = new Viewer('#map', {sequence: {baseColorMode: 'byBase',
      contigs: [{seq: 'A', color: 'white'}, {seq: 'A', color: 'black'}],
      baseColors: {onLight: {A: fill}, onDark: {A: fill}},
    }});
    const sequence = cgv.sequence;
    expect(sequence._baseCellStyleForBase('A', 1)).toEqual({fill: rgba(fill), text: rgba('black')});
    expect(sequence._baseCellStyleForBase('A', 2)).toEqual({fill: rgba(fill), text: rgba('white')});
  });
});
