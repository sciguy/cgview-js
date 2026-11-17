import Viewer from '../src/Viewer';
import settleExternalLabels from './helpers/settleExternalLabels';

describe('adaptive label spacing on segmented maps', () => {
  let viewer;
  beforeEach(() => { document.body.innerHTML = '<div id="map"></div>'; });
  afterEach(() => {
    viewer?.stopAnimate();
    viewer?.selection.detach();
    clearTimeout(viewer?.layout._slotTimeoutID);
    viewer?.annotation._externalLabels.destroy();
  });

  function create(format) {
    viewer = new Viewer('#map', {width: 800, height: 600, settings: {format},
      sequence: {contigSettings: {gap: 0.01}, contigs: [{name: 'a', length: 1000}, {name: 'b', length: 1000}]},
      annotation: {labelMethod: 'adaptive', labelPosition: 'outside'}, legend: {visible: false},
      features: [
        {name: 'A local', contig: 'a', start: 920, stop: 940},
        {name: 'A global', start: 950, stop: 970},
        {name: 'B local', contig: 'b', start: 20, stop: 40},
        {name: 'B global', start: 50 + 1000, stop: 70 + 1000},
      ].map(feature => ({...feature, source: 'test', legend: 'Genes'}))});
    viewer.addTracks({dataType: 'feature', dataMethod: 'source', dataKeys: 'test'});
    viewer.layout.updateLayout(true);
    viewer.drawFull();
    return viewer.annotation._externalLabels.renderer;
  }

  test.each(['circular', 'linear'])('%s identifies local and global features and follows gap/spacing updates', async format => {
    let renderer = create(format);
    await settleExternalLabels(viewer);
    const byName = Object.fromEntries(renderer.layout.candidates.map(n => [n.id.name, n.contigId]));
    expect(byName).toEqual({'A local': 1, 'A global': 1, 'B local': 1001, 'B global': 1001});
    expect(renderer.layout.options).toMatchObject({gap: 3, contigSpacing: 9, viewportPadding: 3});

    viewer.annotation.update({labelSpacing: 5});
    viewer.drawFull(); await settleExternalLabels(viewer);
    renderer = viewer.annotation._externalLabels.renderer;
    expect(renderer.layout.options).toMatchObject({gap: 5, contigSpacing: 15, viewportPadding: 5});
    const input = renderer.input;
    const changed = input.candidates.map((n, i) => i === 0 ? {...n, contigId: 1001} : n);
    expect(renderer.geometry._sameInput(changed, input.map, input.options, input)).toBe(false);

    viewer.sequence.contigSettings.update({gap: 0});
    viewer.drawFull(); await settleExternalLabels(viewer);
    expect(renderer.layout.options).toMatchObject({gap: 5, contigSpacing: 5, viewportPadding: 5});
    expect(renderer.layout.candidates.every(n => n.contigId === undefined)).toBe(true);
    viewer.sequence.contigSettings.update({gap: 0.01});
    viewer.annotation.update({labelSpacing: 0});
    viewer.drawFull(); await settleExternalLabels(viewer);
    renderer = viewer.annotation._externalLabels.renderer;
    expect(renderer.layout.options).toMatchObject({gap: 0, contigSpacing: 0, viewportPadding: 0});

    viewer.annotation.update({labelMethod: 'classic', labelSpacing: 5});
    viewer.drawFull();
    expect(viewer.annotation._externalLabels.renderer.layout.options.gap).toBe(5);
    expect(viewer.annotation.toJSON()).not.toHaveProperty('contigSpacing');
  });
});
