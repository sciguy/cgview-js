import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {decodeTheme} from '../src/ThemeSchema.js';

// Verify the real theme controls against rebuilt docs bundles.
// Usage: cgview-run node scripts/smoke-themes.mjs
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = path.join(root, 'docs');
const artifacts = path.join(root, '.agents', 'theme-registry-smoke');
for (const name of ['cgview.esm.js', 'cgview.standalone.esm.js']) {
  const map = JSON.parse(await readFile(path.join(docs, 'dist', `${name}.map`), 'utf8'));
  assert.equal(map.sources.some(source => source.endsWith('/themes/ProkseeThemes.js')), false);
}
const packMap = JSON.parse(await readFile(path.join(docs, 'dist/cgview.proksee-themes.esm.js.map'), 'utf8'));
assert.equal(packMap.sources.length, 1);
assert.ok(packMap.sources[0].endsWith('/themes/ProkseeThemes.js'));
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml'};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.resolve(docs, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    if (!file.startsWith(`${docs}${path.sep}`)) {
      response.writeHead(403).end();
      return;
    }
    response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});

let browser;
try {
  browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://stats.stothardresearch.ca/**', route => route.fulfill({status: 204}));
  await page.goto(`http://127.0.0.1:${server.address().port}/test/`);
  await page.waitForFunction(() => window.cgv?.tracks().length > 0 && !cgv.loading);
  await page.locator('#option-show-themes').check();
  const mapButton = page.locator('#map-theme-button');
  const modernButton = page.locator('[data-theme-id="modern"]');

  assert.deepEqual(await page.locator('[name="theme-mode"]').evaluateAll(inputs => inputs.map(input => input.value)), ['light', 'dark']);
  await page.locator('[data-theme-id="soft"]').click();
  assert.equal(await page.evaluate(() => cgv.theme.currentMode), 'light');
  const presetIds = await page.evaluate(() => Object.keys(CGView.Themes));
  assert.deepEqual(presetIds, ['classic', 'modern', 'vibrant', 'colorblind', 'soft', 'nature']);
  assert.deepEqual(await page.evaluate(ids => ids.map(id =>
    document.querySelector(`[data-theme-id="${id}"] .theme-name`).textContent), presetIds),
  ['Classic', 'Modern', 'Vibrant', 'Colorblind', 'Soft', 'Nature']);
  assert.deepEqual(await page.evaluate(() => cgv.theme.ids), presetIds);
  const nature = await page.evaluate(() => CGView.Themes.nature);
  assert.equal(nature.name, 'Nature');
  assert.equal(nature.legendColors['gc skew+'], 4);
  assert.deepEqual(nature.palette.light.slice(4, 8), ['#3d892e', '#c23637', '#e8c047', '#018f99']);
  assert.deepEqual(nature.palette.dark.slice(4, 8), ['#57aa3e', '#d95d5b', '#e8c047', '#42b4b5']);
  assert.equal(await page.locator('[data-theme-id="blueprint"]').count(), 0);
  await mkdir(artifacts, {recursive: true});
  for (const mode of ['dark', 'light']) {
    await page.locator(`[name="theme-mode"][value="${mode}"]`).check();
    // Bootstrap animates button backgrounds; compare after the transition settles.
    await page.waitForFunction(mode => Object.entries(CGView.Themes).every(([id, definition]) => {
      const button = document.querySelector(`[data-theme-id="${id}"]`);
      const actual = new CGView.Color(getComputedStyle(button).backgroundColor).rgbString;
      const expected = new CGView.Color(CGView.themeForMode(definition, mode).settings.backgroundColor).rgbString;
      return actual === expected;
    }), mode);
    for (const id of presetIds) {
      await page.locator(`[data-theme-id="${id}"]`).click();
      assert.equal(await page.evaluate(({id, mode}) => {
        const expected = CGView.themeForMode(CGView.Themes[id], mode);
        const saved = cgv.theme.toJSON();
        const swatches = () => cgv.legend.items().map(item => item.swatchColor.rgbaString);
        const before = swatches();
        cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON())));
        const background = new CGView.Color(expected.settings.backgroundColor).rgbString;
        const button = document.querySelector(`[data-theme-id="${id}"]`);
        return cgv.theme.currentMode === mode && saved.mode === mode
          && !('defaultMode' in saved) && !('defaultMode' in cgv.theme.definition)
          && !('description' in saved) && cgv.theme.matches(id)
          && JSON.stringify(cgv.theme.toJSON()) === JSON.stringify(saved)
          && JSON.stringify(swatches()) === JSON.stringify(before)
          && cgv.settings.backgroundColor.rgbString === background
          && new CGView.Color(getComputedStyle(button).backgroundColor).rgbString === background;
      }, {id, mode}), true, `${id} preserves ${mode} selection, colors, and opacity after reload`);
    }
    await page.waitForFunction(() => cgv.tracks()
      .filter(track => track.dataMethod === 'sequence').every(track => track.loadProgress === 100));
    await page.evaluate(() => cgv.drawFull());
    assert.equal(await page.locator('#theme-buttons').evaluate(element => element.scrollHeight <= element.clientHeight), true);
    await page.screenshot({path: path.join(artifacts, `builtin-themes-${mode}.png`)});
  }
  console.log('PASS six built-in themes, including Nature with green GC skew+, button backgrounds, and save/reload in both modes');

  const beforePack = await page.evaluate(() => ({ids: cgv.theme.ids, state: cgv.theme.toJSON()}));
  await page.addScriptTag({url: `http://127.0.0.1:${server.address().port}/dist/cgview.proksee-themes.min.js`});
  const optionalPack = await page.evaluate(async () => {
    const {default: themes} = await import('../dist/cgview.proksee-themes.esm.js');
    const sameFormats = JSON.stringify(themes) === JSON.stringify(window.CGViewProkseeThemes);
    const ids = Object.keys(themes);
    for (const id of ['pack-source', 'pack-loaded']) {
      const element = document.createElement('div');
      element.id = id;
      element.hidden = true;
      document.body.append(element);
    }
    const source = new CGView.Viewer('#pack-source', {sequence: {length: 2400}, legend: {items: [{name: 'CDS'}, {name: 'Custom'}]}});
    const loaded = new CGView.Viewer('#pack-loaded');
    const warnings = [];
    loaded.on('theme-load-warning.pack-smoke', event => warnings.push(event.message));
    const mapContent = viewer => {
      const {created, updated, ...content} = JSON.parse(JSON.stringify(viewer.io.toJSON())).cgview;
      return JSON.stringify(content);
    };
    for (const [id, definition] of Object.entries(themes)) source.theme.register(id, definition);
    let preserved = true;
    for (const id of ids) {
      source.theme.apply(id, {mode: 'dark', draw: false});
      source.legend.items('Custom').update({swatchColor: 'rgba(170,80,190,0.3)'});
      const saved = JSON.parse(JSON.stringify(source.io.toJSON()));
      loaded.io.loadJSON(saved);
      preserved &&= !Object.hasOwn(saved.cgview.theme, 'description')
        && !loaded.theme.ids.includes(id) && loaded.theme.matches(themes[id]);
      for (const mode of ['light', 'dark']) {
        source.theme.setMode(mode, {draw: false});
        loaded.theme.setMode(mode, {draw: false});
        preserved &&= mapContent(source) === mapContent(loaded);
      }
    }
    return {sameFormats, count: ids.length, warnings, preserved,
      ids: cgv.theme.ids, state: cgv.theme.toJSON(), loadedRegistry: loaded.theme.ids};
  });
  assert.equal(optionalPack.sameFormats, true);
  assert.equal(optionalPack.count, 30);
  assert.equal(optionalPack.preserved, true);
  assert.deepEqual(optionalPack.warnings, []);
  assert.deepEqual(optionalPack.ids, beforePack.ids);
  assert.deepEqual(optionalPack.loadedRegistry, presetIds);
  assert.deepEqual(optionalPack.state, beforePack.state);
  console.log('PASS optional ESM/browser packs match, contain only definitions, and preserve all 30 map themes without registering them on load');

  await modernButton.click();
  await page.evaluate(() => cgv.ruler.update({color: '#abcdef'}));
  await page.locator('[name="theme-mode"][value="dark"]').check();
  await page.evaluate(() => cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON()))));
  assert.equal(await mapButton.isVisible(), false);
  assert.equal(await modernButton.getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('#theme-status').textContent(), /Modern.*Dark.*Modified/);
  console.log('PASS matching preset stays selected across custom colors, mode changes, and reload');

  // Produce ordinary saved maps using the public API, including colliding IDs.
  await page.evaluate(() => {
    const element = document.createElement('div');
    element.id = 'theme-fixture-source';
    element.hidden = true;
    document.body.append(element);
    const source = new CGView.Viewer('#theme-fixture-source', {
      sequence: {length: 2400}, legend: {items: [{name: 'CDS'}]},
    });
    const save = definition => {
      source.theme.apply(definition, {draw: false, mode: 'light'});
      return JSON.parse(JSON.stringify(source.io.toJSON()));
    };
    window.themeFixtures = {
      modern: save({...CGView.Themes.modern, name: 'Archived Modern', componentDefaults: {ruler: ['#2468ac', '#f3f4f6']}}),
      first: save({id: 'ocean', name: 'First Ocean', componentDefaults: {ruler: ['#123456', '#f3f4f6']}}),
      second: save({id: 'ocean', name: 'Second Ocean', componentDefaults: {ruler: ['#654321', '#f3f4f6']}}),
      anonymous: save({componentDefaults: {ruler: ['#2468ac', '#f3f4f6']}}),
      custom: save({id: 'custom', name: 'Imported Custom', componentDefaults: {ruler: ['#123456', '#f3f4f6']}}),
    };
    cgv.io.loadJSON(themeFixtures.modern);
  });
  assert.equal(await mapButton.isVisible(), true);
  assert.equal(await mapButton.getAttribute('aria-pressed'), 'true');
  assert.equal(await mapButton.locator('.theme-name').textContent(), 'Archived Modern');
  assert.equal(await mapButton.locator('.theme-origin').textContent(), 'Map theme');
  assert.equal(await modernButton.getAttribute('aria-pressed'), 'false');
  assert.equal(await mapButton.locator('.theme-swatch-base .theme-swatch').nth(1).evaluate(node => node.style.backgroundColor),
    'rgb(36, 104, 172)');
  assert.match(await page.locator('#theme-status').textContent(), /Archived Modern/);

  await page.evaluate(() => cgv.ruler.update({color: 'rgba(200,100,50,0.4)'}));
  await page.locator('[name="theme-mode"][value="dark"]').check();
  assert.equal(await mapButton.isVisible(), true);
  await page.locator('[name="theme-mode"][value="light"]').check();
  assert.equal(await page.evaluate(() => cgv.ruler.color.rgbaString), 'rgba(200,100,50,0.4)');
  await mapButton.click();
  assert.deepEqual(await page.evaluate(() => ({
    ruler: cgv.ruler.color.rgbaString, customized: cgv.theme.customized,
    mode: cgv.theme.currentMode, registeredName: cgv.theme.themes.modern.name,
  })), {ruler: 'rgba(36,104,172,0.4)', customized: false, mode: 'light', registeredName: 'Modern'});
  assert.equal(await mapButton.isVisible(), true);
  await mkdir(artifacts, {recursive: true});
  await page.locator('.section-themes').screenshot({path: path.join(artifacts, 'map-theme.png')});

  await modernButton.click();
  assert.equal(await mapButton.isVisible(), false);
  assert.equal(await modernButton.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => cgv.theme.matches('modern')), true);
  console.log('PASS colliding built-in ID: actual name and preview, map reset, mode round trip, explicit preset selection');

  for (const [fixture, name] of [['first', 'First Ocean'], ['second', 'Second Ocean'], ['anonymous', 'Custom'], ['custom', 'Imported Custom']]) {
    await page.evaluate(fixture => cgv.io.loadJSON(themeFixtures[fixture]), fixture);
    assert.equal(await mapButton.isVisible(), true);
    assert.equal(await mapButton.locator('.theme-name').textContent(), name);
    assert.equal(await page.locator('#theme-buttons .active').count(), 1);
    assert.equal(await page.evaluate(() => cgv.theme.ids.includes('ocean')), false);
    assert.equal(await page.locator('[data-theme-id="custom"]').getAttribute('aria-pressed'), 'false');
    await page.evaluate(() => cgv.ruler.update({color: '#abcdef'}));
    await mapButton.click();
    assert.equal(await page.evaluate(fixture => cgv.ruler.color.rgbaString
      === new CGView.Color(themeFixtures[fixture].cgview.ruler.color).rgbaString, fixture), true);
    await page.evaluate(() => cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON()))));
    assert.equal(await mapButton.locator('.theme-name').textContent(), name);
  }
  console.log('PASS successive custom maps sharing an ID, anonymous theme, custom-button collision, and reload');

  await page.locator('[data-theme-id="custom"]').click();
  assert.equal(await mapButton.isVisible(), false);
  assert.equal(await page.locator('[data-theme-id="custom"]').getAttribute('aria-pressed'), 'true');
  for (const action of ['detach', 'unthemed', 'invalid']) {
    await page.evaluate(action => {
      cgv.io.loadJSON(themeFixtures.first);
      if (action === 'detach') cgv.theme.detach();
      if (action === 'unthemed') cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {length: 1000}}});
      if (action === 'invalid') {
        const broken = structuredClone(themeFixtures.first);
        broken.cgview.theme.schemaVersion = 2;
        cgv.io.loadJSON(broken);
      }
    }, action);
    assert.equal(await mapButton.isVisible(), false);
    assert.equal(await page.locator('#theme-buttons .active').count(), 0);
    assert.equal(await page.locator('#theme-status').textContent(), 'No theme applied');
  }

  await page.evaluate(() => {
    cgv.io.loadJSON({cgview: {
      version: '1.9.0', sequence: {length: 2400},
      legend: {items: [{name: 'Automatic'}, {name: 'Manual'}]},
      features: [
        {name: 'Automatic feature', start: 100, stop: 600, legend: 'Automatic', source: 'background-smoke'},
        {name: 'Manual feature', start: 900, stop: 1600, legend: 'Manual', source: 'background-smoke'},
      ],
      tracks: [{name: 'Features', dataMethod: 'source', dataKeys: ['background-smoke']}],
    }});
    cgv.theme.apply({id: 'paper', name: 'Paper',
      legendColors: {manual: ['#336699', '#6699cc']}, colorOrder: [],
      palette: {light: ['#222222'], dark: ['#727272']},
    }, {mode: 'light', legendAssignments: {automatic: ['#222222', 'light']}});
    cgv.legend.items('Automatic').swatchColor.opacity = 0.4;
    window.backgroundSmoke = {sources: cgv.theme.toJSON().legendAssignments};
  });
  await page.locator('[name="theme-mode"][value="dark"]').check();
  const beforeBackground = await page.evaluate(() => cgv.legend.items('Automatic').swatchColor.rgbaString);
  const refreshed = await page.evaluate(() => {
    cgv.legend.items('Manual').update({swatchColor: 'rgba(0,255,170,0.6)'});
    cgv.settings.update({backgroundColor: '#555555'});
    cgv.legend.update({backgroundColor: '#555555'});
    cgv.drawFull();
    backgroundSmoke.saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    return {
      automatic: cgv.legend.items('Automatic').swatchColor.rgbaString,
      manual: cgv.legend.items('Manual').swatchColor.rgbaString,
      sourcesUnchanged: JSON.stringify(cgv.theme.toJSON().legendAssignments) === JSON.stringify(backgroundSmoke.sources),
      overrideNames: Object.keys(cgv.theme.overrides.legendItems),
    };
  });
  assert.notEqual(refreshed.automatic, beforeBackground);
  assert.equal(refreshed.manual, 'rgba(0,255,170,0.6)');
  assert.equal(refreshed.sourcesUnchanged, true);
  assert.deepEqual(refreshed.overrideNames, ['manual']);
  await page.waitForTimeout(100);
  const beforeReload = await page.locator('#my-viewer canvas').evaluateAll(canvases => canvases.map(canvas => canvas.toDataURL()));
  await page.evaluate(() => {
    cgv.io.loadJSON(backgroundSmoke.saved);
    cgv.drawFull();
  });
  await page.waitForTimeout(100);
  const afterReload = await page.locator('#my-viewer canvas').evaluateAll(canvases => canvases.map(canvas => canvas.toDataURL()));
  assert.ok(beforeReload.length > 0);
  assert.deepEqual(afterReload, beforeReload);
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.locator('[name="theme-mode"][value="light"]').check();
    assert.equal(await page.evaluate(() => cgv.legend.items('Automatic').swatchColor.rgbaString), 'rgba(34,34,34,0.4)');
    await page.locator('[name="theme-mode"][value="dark"]').check();
    assert.equal(await page.evaluate(() => cgv.legend.items('Automatic').swatchColor.rgbaString), refreshed.automatic);
    assert.equal(await page.evaluate(() => cgv.legend.items('Manual').swatchColor.rgbaString), refreshed.manual);
  }
  assert.deepEqual(await page.evaluate(() => cgv.theme.toJSON().overrides),
    await page.evaluate(() => backgroundSmoke.saved.cgview.theme.overrides));
  console.log(`PASS custom backgrounds: immediate derived-color refresh, sources and opacity retained, ${beforeReload.length} identical canvas layers after reload, and repeated mode cycles`);

  await page.locator('[data-theme-id="soft"]').click();
  const builtinLegend = await page.evaluate(() => cgv.theme.toJSON());
  assert.equal(Object.hasOwn(builtinLegend, 'colorOrder'), false);
  assert.deepEqual(Object.keys(builtinLegend.legendColors).sort(), ['cds', 'trna', 'rrna', 'gc content', 'gc skew+', 'gc skew-', 'orf'].sort());
  assert.equal(builtinLegend.legendColors.orf, 6);
  assert.equal(await page.evaluate(() => {
    const orf = cgv.legend.addItems({name: 'ORF'})[0];
    return orf.swatchColor.rgbString === new CGView.Color(cgv.theme.current.legendItems.palette[6]).rgbString
      && !Object.hasOwn(cgv.theme.toJSON().legendAssignments || {}, 'orf');
  }), true);
  const customPalette = ['#114477', '#aa2255', '#338866'];
  const paletteState = await page.evaluate((palette) => {
    cgv.io.loadJSON({cgview: {
      version: '1.9.0', sequence: {length: 2400},
      legend: {items: ['CDS', 'tRNA', 'rRNA'].map(name => ({name}))},
      features: [{name: 'Coding sequence', start: 100, stop: 1200, legend: 'CDS', source: 'palette-smoke'}],
      tracks: [{name: 'Features', dataMethod: 'source', dataKeys: ['palette-smoke']}],
    }});
    cgv.theme.apply({id: 'palette-only', name: 'Palette only', palette: {light: palette, dark: palette}}, {mode: 'light'});
    return {
      colors: cgv.legend.items().map(item => item.swatchColor.rgbaString),
      named: cgv.theme.definition.legendColors,
      feature: cgv.features()[0].color.rgbaString,
    };
  }, customPalette);
  assert.deepEqual(paletteState.named, {});
  assert.deepEqual(new Set(paletteState.colors), new Set(['rgba(17,68,119,1)', 'rgba(170,34,85,1)', 'rgba(51,136,102,1)']));
  assert.equal(paletteState.feature, paletteState.colors[0]);
  assert.equal(await mapButton.isVisible(), true);
  const previewLabels = await mapButton.locator('.theme-swatch-palette .theme-swatch').evaluateAll(swatches => swatches.map(swatch => swatch.title));
  assert.equal(previewLabels.length, customPalette.length);
  assert.ok(previewLabels.every(label => label.startsWith('Palette:')));
  await page.locator('[name="theme-mode"][value="dark"]').check();
  await page.evaluate(() => cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON()))));
  await page.locator('[name="theme-mode"][value="light"]').check();
  assert.deepEqual(await page.evaluate(() => cgv.legend.items().map(item => item.swatchColor.rgbaString)), paletteState.colors);
  assert.equal(await page.evaluate(() => cgv.theme.customized), false);
  console.log('PASS explicit built-in core colors and palette-only custom colors, feature inheritance, accurate preview labels, mode changes, and reload');


  const compactExample = JSON.parse(await readFile(path.join(root, 'test/fixtures/compact-theme.json'), 'utf8'));
  const exampleDefinition = decodeTheme(compactExample).definition;
  const compactResult = await page.evaluate(({compact, definition}) => {
    cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {length: 2400},
      legend: {items: ['CDS', 'Transport', 'New category'].map(name => ({name}))},
      captions: [{name: 'Compact theme'}],
      features: [
        {name: 'CDS', start: 100, stop: 500, legend: 'CDS'},
        {name: 'Transport', start: 700, stop: 1200, legend: 'Transport'},
        {name: 'New category', start: 1500, stop: 2200, legend: 'New category'},
      ],
      tracks: [{name: 'Features', dataMethod: 'source', dataKeys: ['']}],
    }});
    cgv.theme.apply(definition, {mode: 'dark', overrides: compact.overrides,
      legendAssignments: compact.legendAssignments});
    cgv.legend.items('Transport').update({fontColorOpacity: 0.3});
    cgv.legend.items('New category').update({fontColorOpacity: 0});
    window.compactSmoke = {saved: JSON.parse(JSON.stringify(cgv.io.toJSON()))};
    cgv.drawFull();
    return {theme: cgv.theme.toJSON(), inherited: cgv.legend.items().map(item => item.usingDefaultFontColor)};
  }, {compact: compactExample, definition: exampleDefinition});
  assert.deepEqual(compactResult.theme, compactExample);
  assert.deepEqual(compactResult.inherited, [false, true, true]);
  await page.waitForTimeout(100);
  const compactPixels = await page.locator('#my-viewer canvas').evaluateAll(canvases => canvases.map(canvas => canvas.toDataURL()));
  await page.evaluate(() => { cgv.io.loadJSON(compactSmoke.saved); cgv.drawFull(); });
  await page.waitForTimeout(100);
  assert.deepEqual(await page.locator('#my-viewer canvas').evaluateAll(canvases => canvases.map(canvas => canvas.toDataURL())), compactPixels);
  const expanded = await page.evaluate(() => {
    cgv.legend.addItems(Array.from({length: 12}, (_, i) => ({name: 'Extra ' + i})));
    const assignments = cgv.theme.toJSON().legendAssignments;
    const generated = Object.entries(assignments).filter(([name, value]) => name.startsWith('extra') && Array.isArray(value));
    const generatedColors = Object.fromEntries(generated.map(([name]) => [name, cgv.legend.items(name).swatchColor.rgbString]));
    cgv.theme.setMode('light');
    cgv.settings.update({backgroundColor: '#eeeeee'});
    cgv.legend.update({backgroundColor: '#dddddd'});
    cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON())));
    cgv.theme.setMode('dark');
    const exactGenerated = generated.every(([name]) => cgv.legend.items(name).swatchColor.rgbString === generatedColors[name]);
    const sourcesUnchanged = JSON.stringify(cgv.theme.toJSON().legendAssignments) === JSON.stringify(assignments);
    cgv.theme.setMode('light');
    cgv.theme.setMode('dark');
    return {generatedCount: generated.length, exactGenerated, sourcesUnchanged,
      inherited: cgv.legend.items().slice(0, 3).map(item => item.usingDefaultFontColor),
      opacity: cgv.legend.items().slice(0, 3).map(item => item.fontColor.opacity),
      fontNames: Object.keys(cgv.theme.toJSON().overrides.legendItemFonts),
      font: cgv.legend.items('CDS').fontColor.rgbString,
    };
  });
  assert.ok(expanded.generatedCount > 0);
  assert.equal(expanded.exactGenerated, true);
  assert.equal(expanded.sourcesUnchanged, true);
  assert.deepEqual(expanded.inherited, [false, true, true]);
  assert.deepEqual(expanded.opacity, [1, 0.3, 0]);
  assert.deepEqual(expanded.fontNames, ['cds']);
  assert.equal(expanded.font, 'rgb(238,238,238)');
  console.log('PASS compact component defaults, inherited and explicit fonts, opacity, palette exhaustion, background edits, and identical canvas layers on load');

  await page.evaluate(() => {
    cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {seq: `ATG${'GCC'.repeat(200)}TAA${'ACGT'.repeat(300)}`}}});
    cgv.theme.apply('soft', {mode: 'dark'});
    cgv.addTracks(['orfs', 'gc-content', 'gc-skew', 'start-stop-codons'].map(type => ({
      name: type, dataMethod: 'sequence', dataKeys: [type],
    })));
  });
  const waitForExtraction = () => page.waitForFunction(() => cgv.tracks().every(track =>
    track.loadProgress === 100 && track.itemCount > 0));
  await waitForExtraction();
  const generatedState = await page.evaluate(() => {
    const saved = JSON.parse(JSON.stringify(cgv.io.toJSON()));
    const result = {customized: cgv.theme.customized, state: saved.cgview.theme,
      names: Array.from(cgv.legend.items(), item => item.name).sort()};
    cgv.io.loadJSON(saved);
    return result;
  });
  assert.deepEqual(generatedState.names, ['GC Content', 'GC Skew+', 'GC Skew-', 'ORF', 'Start', 'Stop']);
  assert.equal(generatedState.customized, false);
  assert.equal(generatedState.state.overrides, undefined);
  await waitForExtraction();
  const generatedModes = await page.evaluate(() => ['light', 'dark'].map(mode => {
    cgv.theme.setMode(mode);
    const state = cgv.theme.toJSON();
    const profile = cgv.theme.current.legendItems;
    return {customized: cgv.theme.customized, assignments: state.legendAssignments,
      items: Array.from(cgv.legend.items(), item => {
        const key = item.name.toLowerCase();
        const expected = profile.colors[key] ?? profile.palette[state.legendAssignments[key]];
        return {name: item.name, actual: item.swatchColor.rgbaString, expected: new CGView.Color(expected).rgbaString};
      })};
  }));
  for (const result of generatedModes) {
    assert.equal(result.customized, false);
    assert.deepEqual(result.assignments, generatedState.state.legendAssignments);
    result.items.forEach(item => assert.equal(item.actual, item.expected, item.name));
  }
  console.log('PASS real ORF, GC content/skew, and codon workers follow theme colors through save/reload and mode switching without custom overrides');

  const ordinary = JSON.parse(await readFile(path.join(docs, 'test/maps/version_linear.1.6.json'), 'utf8'));
  const ordinaryResult = await page.evaluate(map => {
    cgv.io.loadJSON(map);
    const first = cgv.io.toJSON();
    cgv.io.loadJSON(JSON.parse(JSON.stringify(first)));
    const second = cgv.io.toJSON();
    const {created: a, updated: b, ...firstContent} = first.cgview;
    const {created: c, updated: d, ...secondContent} = second.cgview;
    return {unthemed: !cgv.theme.current && !second.cgview.theme,
      stable: JSON.stringify(firstContent) === JSON.stringify(secondContent)};
  }, ordinary);
  assert.deepEqual(ordinaryResult, {unthemed: true, stable: true});
  console.log('PASS ordinary released map conversion and unthemed round trip');

  const downloadedTheme = JSON.parse(await readFile(path.join(docs, 'data/themes/classic-theme.json'), 'utf8'));
  assert.deepEqual(downloadedTheme, await page.evaluate(() => CGView.Themes.classic));
  const documentedState = await page.evaluate(definition => {
    cgv.theme.apply(definition, {mode: 'light'});
    const matchesClassic = cgv.theme.matches('classic');
    cgv.theme.register('my-classic', definition);
    cgv.theme.apply('my-classic');
    const description = cgv.theme.definition.description;
    for (const mode of ['dark', 'light']) {
      cgv.theme.setMode(mode);
      cgv.io.loadJSON(JSON.parse(JSON.stringify(cgv.io.toJSON())));
    }
    return {description, saved: cgv.theme.toJSON(), matchesClassic, matches: cgv.theme.matches('my-classic')};
  }, downloadedTheme);
  assert.equal(documentedState.description, downloadedTheme.description);
  assert.equal(documentedState.matchesClassic, true);
  assert.equal(documentedState.matches, true);
  assert.equal(Object.hasOwn(documentedState.saved, 'description'), false);
  await page.goto(`http://127.0.0.1:${server.address().port}/tutorials/details-themes.html`);
  await page.locator('#themeable-elements').waitFor();
  const documentedTheme = JSON.parse(await page.locator('#markdown-out code.language-json').first().textContent());
  assert.deepEqual(documentedTheme, downloadedTheme);
  assert.equal(Object.hasOwn(documentedTheme, 'colorOrder'), false);
  console.log('PASS rendered and downloadable Classic example matches the built-in definition, applies, and survives mode changes and reload');
  assert.deepEqual(await page.locator('#markdown-out .theme-reference-item')
    .evaluateAll(items => items.map(item => item.dataset.theme)), presetIds);
  for (const mode of ['light', 'dark']) {
    const swatches = page.locator(`#markdown-out [data-theme="nature"] [data-mode="${mode}"] .theme-reference-swatches code`);
    assert.deepEqual(await swatches.allTextContents(), nature.palette[mode]);
  }
  console.log('PASS tutorial reference lists all six built-ins and the reviewed Nature palettes in both modes');
  assert.deepEqual(errors, []);
  console.log(`PASS detachment, unthemed and invalid-theme loads; no page errors; Chromium ${browser.version()}`);
  console.log(`Screenshot: ${path.join(artifacts, 'map-theme.png')}`);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
