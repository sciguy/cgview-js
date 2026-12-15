import Viewer from '../src/Viewer';

describe('LegendItem', () => {

  beforeAll(() => {
    // Set up document body to have a div for the map
    document.body.innerHTML = '<div id="map"></div>';
  });

  beforeEach(() => {
    cgv = new Viewer('#map');
    // Turn off console.log
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  describe('name', () => {

    test('adding duplicate name will increment name', () => {
      cgv.legend.addItems([{name: 'CDS'}, {name: 'bob'}, {name: 'CDS'}]);
      const names = cgv.legend.items().map( i => i.name);
      expect(names).toEqual(['CDS', 'bob', 'CDS-2']);
    });

    test('treats names as case-insensitive when creating a unique name', () => {
      cgv.legend.addItems([{name: 'CDS'}, {name: 'cds'}, {name: 'CDS-2'}]);
      const names = cgv.legend.items().map((item) => item.name);

      expect(names).toEqual(['CDS', 'cds-2', 'CDS-2-2']);
    });

    test('updating with a duplicate name will increment name', () => {
      cgv.legend.addItems([{name: 'CDS'}, {name: 'bob'}]);
      // const names = cgv.legend.items().map( i => i.name);
      const item = cgv.legend.items().last;
      expect(item.name).toBe('bob');
      item.update({name: 'CDS'});
      expect(item.name).toBe('CDS-2');
    });

  });

  describe('font color', () => {

    test('editing inherited opacity detaches only the edited item from the full default color', () => {
      cgv.legend.update({defaultFontColor: 'rgba(10,20,30,0.8)'});
      const [item, sibling] = cgv.legend.addItems([{name: 'CDS'}, {name: 'tRNA'}]);
      expect(item.fontColor.rgbaString).toBe('rgba(10,20,30,0.8)');
      expect(sibling.fontColor.rgbaString).toBe('rgba(10,20,30,0.8)');

      item.fontColor.opacity = 0.3;
      expect(item.usingDefaultFontColor).toBe(false);
      expect(cgv.legend.defaultFontColor.opacity).toBe(0.8);
      expect(sibling.usingDefaultFontColor).toBe(true);
      expect(sibling.fontColor.opacity).toBe(0.8);

      cgv.legend.defaultFontColor.opacity = 0.6;
      expect(sibling.fontColor.opacity).toBe(0.6);
      cgv.legend.update({defaultFontColor: 'rgba(40,50,60,0.5)'});
      expect(sibling.fontColor.rgbaString).toBe('rgba(40,50,60,0.5)');
      expect(item.fontColor.rgbaString).toBe('rgba(10,20,30,0.3)');
    });

    test('clearing an explicit font color restores inheritance of both RGB and opacity', () => {
      const item = cgv.legend.addItems({name: 'CDS'})[0];
      expect(item).not.toHaveProperty('fontColorOpacity');
      item.update({fontColor: 'rgba(0,0,0,0.4)'});
      expect(item.usingDefaultFontColor).toBe(false);

      item.update({fontColor: undefined});
      expect(item.usingDefaultFontColor).toBe(true);
      expect(item.fontColor.rgbaString).toBe(cgv.legend.defaultFontColor.rgbaString);
      cgv.legend.defaultFontColor.opacity = 0.2;
      expect(item.fontColor.opacity).toBe(0.2);
    });

    test('assigning one Color to multiple items does not link their opacity', () => {
      const [first, second] = cgv.legend.addItems([{name: 'A'}, {name: 'B'}]);
      cgv.legend.updateItems([first, second], {fontColor: cgv.legend.defaultFontColor});
      first.fontColor.opacity = 0.5;

      expect(first.fontColor.opacity).toBe(0.5);
      expect(second.fontColor.opacity).toBe(1);
      expect(cgv.legend.defaultFontColor.opacity).toBe(1);
    });

    test.each([false, true])('round-trips explicit and inherited colors with includeDefaults=%s', includeDefaults => {
      const item = cgv.legend.addItems([{name: 'CDS'}, {name: 'tRNA'}])[0];
      item.fontColor.opacity = 0;
      const saved = cgv.io.toJSON({includeDefaults});
      const [explicit, inherited] = saved.cgview.legend.items;
      expect(explicit.fontColor).toBe('rgba(0,0,0,0)');
      expect(inherited).not.toHaveProperty('fontColor');
      expect(explicit).not.toHaveProperty('fontColorOpacity');
      expect(inherited).not.toHaveProperty('fontColorOpacity');

      cgv.io.loadJSON(JSON.stringify(saved));
      cgv.legend.update({defaultFontColor: 'rgba(40,50,60,0.5)'});
      expect(cgv.legend.items('CDS').fontColor.rgbaString).toBe('rgba(0,0,0,0)');
      expect(cgv.legend.items('tRNA').fontColor.rgbaString).toBe('rgba(40,50,60,0.5)');
    });

  });

  describe('decoration', () => {

    test('inherits and omits the legend default from JSON', () => {
      const item = cgv.legend.addItems({name: 'CDS'})[0];

      expect(item.decoration).toBe('auto');
      expect(item.usingDefaultDecoration).toBe(true);
      expect(item.toJSON()).not.toHaveProperty('decoration');
      expect(item.toJSON({includeDefaults: true}).decoration).toBe('auto');
    });

    test('accepts and serializes auto', () => {
      const item = cgv.legend.addItems({name: 'CDS', decoration: 'arc'})[0];

      item.update({decoration: 'auto'});

      expect(item.decoration).toBe('auto');
      expect(item.toJSON().decoration).toBe('auto');
    });

    test('can clear an explicit decoration to restore inheritance', () => {
      const item = cgv.legend.addItems({name: 'CDS', decoration: 'arc'})[0];

      item.update({decoration: undefined});

      expect(item.decoration).toBe('auto');
      expect(item.usingDefaultDecoration).toBe(true);
      expect(item.toJSON()).not.toHaveProperty('decoration');
    });

  });

});
