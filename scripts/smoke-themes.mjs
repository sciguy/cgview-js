import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';

// Verify the real theme controls against rebuilt docs bundles.
// Usage: cgview-run node scripts/smoke-themes.mjs
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const docs = path.join(root, 'docs');
const artifacts = path.join(root, '.agents', 'theme-registry-smoke');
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
      modern: save({...CGView.Themes.modern, name: 'Archived Modern', ruler: {color: '#2468ac'}}),
      first: save({id: 'ocean', name: 'First Ocean', ruler: {color: '#123456'}}),
      second: save({id: 'ocean', name: 'Second Ocean', ruler: {color: '#654321'}}),
      anonymous: save({ruler: {color: '#2468ac'}}),
      custom: save({id: 'custom', name: 'Imported Custom', ruler: {color: '#123456'}}),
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
      === new CGView.Color(themeFixtures[fixture].cgview.theme.definition.ruler.color).rgbaString, fixture), true);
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
    cgv.theme.apply({id: 'paper', name: 'Paper', mode: 'light', legendItems: {
      colors: {manual: '#336699'}, colorOrder: [], palette: ['#222222'],
    }}, {mode: 'light'});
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
  assert.deepEqual(await page.evaluate(() => cgv.theme.overrides),
    await page.evaluate(() => backgroundSmoke.saved.cgview.theme.overrides));
  console.log(`PASS custom backgrounds: immediate derived-color refresh, sources and opacity retained, ${beforeReload.length} identical canvas layers after reload, and repeated mode cycles`);

  await page.locator('[data-theme-id="blueprint"]').click();
  const builtinLegend = await page.evaluate(() => cgv.theme.toJSON().definition.legendItems);
  assert.equal(Object.hasOwn(builtinLegend, 'colorOrder'), false);
  assert.deepEqual(Object.keys(builtinLegend.colors), ['cds', 'trna', 'rrna', 'gc content', 'gc skew+', 'gc skew-']);
  const customPalette = ['#114477', '#aa2255', '#338866'];
  const paletteState = await page.evaluate((palette) => {
    cgv.io.loadJSON({cgview: {
      version: '1.9.0', sequence: {length: 2400},
      legend: {items: ['CDS', 'tRNA', 'rRNA'].map(name => ({name}))},
      features: [{name: 'Coding sequence', start: 100, stop: 1200, legend: 'CDS', source: 'palette-smoke'}],
      tracks: [{name: 'Features', dataMethod: 'source', dataKeys: ['palette-smoke']}],
    }});
    cgv.theme.apply({id: 'palette-only', name: 'Palette only', legendItems: {palette}}, {mode: 'light'});
    return {
      colors: cgv.legend.items().map(item => item.swatchColor.rgbaString),
      named: cgv.theme.definition.legendItems.colors,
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

  await page.goto(`http://127.0.0.1:${server.address().port}/tutorials/details-themes.html`);
  await page.locator('#themeable-elements').waitFor();
  const documentedTheme = JSON.parse(await page.locator('#markdown-out code.language-json').first().textContent());
  const downloadedTheme = JSON.parse(await readFile(path.join(docs, 'data/themes/ocean-theme.json'), 'utf8'));
  assert.deepEqual(documentedTheme, downloadedTheme);
  assert.equal(Object.hasOwn(documentedTheme.legendItems, 'colorOrder'), false);
  console.log('PASS rendered theme inventory and downloadable JSON example agree');
  assert.deepEqual(errors, []);
  console.log(`PASS detachment, unthemed and invalid-theme loads; no page errors; Chromium ${browser.version()}`);
  console.log(`Screenshot: ${path.join(artifacts, 'map-theme.png')}`);
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
