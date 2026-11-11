import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir, readFile, realpath, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '@playwright/test';
import {rollup} from 'rollup';
import json from '@rollup/plugin-json';

// Usage: cgview-run node scripts/smoke-segmented.mjs [baseline-ref] [published-docs-directory]
// Build with cgview-run yarn gh-pages first.
// Checks real pixels, pointer interaction, navigation, SVG and scaled PNG output.
// Baseline source and all artifacts stay under the ignored .agents directory.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = path.join(root, '.agents/segmented-smoke');
const baseline = path.join(artifacts, 'baseline');
const ref = process.argv[2] || 'v1.9';
await mkdir(baseline, {recursive: true});
const files = execFileSync('git', ['ls-tree', '-r', '--name-only', ref, 'src', 'package.json'], {cwd: root, encoding: 'utf8'}).trim().split('\n');
for (const file of files) {
  await mkdir(path.dirname(path.join(baseline, file)), {recursive: true});
  let contents = execFileSync('git', ['show', `${ref}:${file}`], {cwd: root});
  if (file === 'package.json') {
    // Avoid a Jest package-name collision with this ignored reference fixture.
    contents = JSON.stringify({...JSON.parse(contents), name: 'cgview-segmented-reference'});
  }
  await writeFile(path.join(baseline, file), contents);
}
const build = await rollup({input: path.join(baseline, 'src/index.js'), plugins: [json()], external: ['d3'],
  onwarn: warning => { if (warning.code !== 'CIRCULAR_DEPENDENCY') { throw new Error(warning.message); } }});
const generated = await build.generate({format: 'iife', name: 'BaselineCGView', globals: {d3: 'd3'}});
await build.close();

const docs = await realpath(process.argv[3] || path.join(root, 'docs'));
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json'};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname === '/empty') {
      response.setHeader('Content-Type', 'text/html');
      response.end('<!doctype html><html><head><link rel="icon" href="data:,"></head><body style="margin:0"><div id="map"></div><div id="baseline"></div></body></html>');
      return;
    }
    const file = path.resolve(docs, `.${pathname}`);
    if (!file.startsWith(`${docs}${path.sep}`)) { response.writeHead(403).end(); return; }
    response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    response.end(await readFile(file));
  } catch { response.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
const results = {baseline: ref, baselineCommit: execFileSync('git', ['rev-parse', ref], {cwd: root, encoding: 'utf8'}).trim(),
  pixelComparisons: [], exports: {}};
try {
  browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1000, height: 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/empty`);
  await page.addScriptTag({url: `${origin}/scripts/d3.min.js`});
  await page.addScriptTag({url: `${origin}/dist/cgview.standalone.min.js`});
  await page.addScriptTag({content: generated.output[0].code});
  await page.evaluate(() => {
    const sequence = {contigs: [{name: 'Chromosome', length: 18000}, {name: 'Replicon', length: 10000}, {name: 'Plasmid', length: 6000}]};
    const features = [];
    for (let start = 300; start < 33500; start += 1200) {
      features.push({start, stop: start + 650, strand: features.length % 2 ? 1 : -1, name: `Gene ${features.length + 1}`, source: 'genes', legend: 'Genes'});
    }
    features.push({start: 17700, stop: 18500, name: 'Across contig boundary', source: 'genes', legend: 'Boundary feature'});
    features.push({start: 33400, stop: 150, name: 'Across origin', source: 'genes', legend: 'Boundary feature'});
    window.fixture = {
      sequence, features,
      legend: {items: [{name: 'Genes', swatchColor: '#246d82', decoration: 'arrow'},
        {name: 'Boundary feature', swatchColor: '#c05637', decoration: 'arrow'},
        {name: 'Positive', swatchColor: '#65854f'}, {name: 'Negative', swatchColor: '#a7658e'}]},
      plots: [{source: 'scores', positions: Array.from({length: 170}, (_, i) => i * 200 + 1),
        scores: Array.from({length: 170}, (_, i) => Math.sin(i / 5)), baseline: 0, axisMin: -1, axisMax: 1,
        legendPositive: 'Positive', legendNegative: 'Negative'}],
      tracks: [{name: 'Genes', dataType: 'feature', dataMethod: 'source', dataKeys: 'genes', separateFeaturesBy: 'strand'},
        {name: 'Signal', position: 'inside', dataType: 'plot', dataMethod: 'source', dataKeys: 'scores'}],
      annotation: {labelMethod: 'classic', labelPosition: 'outside'},
      captions: [{name: 'Segmented circular map\n34,000 biological bases', position: 'middle-center'}],
    };
    window.cgv = new CGView.Viewer('#map', {width: 900, height: 800});
    window.original = new BaselineCGView.Viewer('#baseline', {width: 900, height: 800});
    cgv.io.loadJSON({cgview: {version: '1.9.0', ...fixture}});
    original.io.loadJSON({cgview: {version: '1.9.0', ...fixture}});
  });
  await page.waitForFunction(() => cgv.layout._slotTimeoutID === undefined && original.layout._slotTimeoutID === undefined);
  assert.equal(await page.evaluate(() => cgv.tracks().length), 2);
  assert.ok(await page.evaluate(() => cgv.features().length > 25 && cgv.plots().length === 1));
  assert.ok(await page.evaluate(() => cgv.slots().every(slot => Number.isFinite(slot.centerOffset) && slot.thickness > 0)));

  for (const format of ['circular', 'linear']) {
    for (const [zoom, gap] of [[1, undefined], [1, 0], [5, undefined], [5, 0]]) {
      const comparison = await page.evaluate(async ({format, gap, zoom}) => {
        cgv.format = format;
        original.format = format;
        if (gap !== undefined) { cgv.sequence.contigSettings.update({gap}); }
        await Promise.all([cgv, original].map(viewer => new Promise(resolve => {
          viewer.zoomTo(zoom === 1 ? 0 : 12500, zoom, {duration: 0, callback: resolve});
        })));
        cgv.layout.drawExport();
        original.layout.drawExport();
        cgv.refreshCanvasLayer();
        original.refreshCanvasLayer();
        const differences = {};
        for (const layer of ['background', 'map', 'labels', 'foreground', 'canvas']) {
          const a = cgv.canvas.context(layer).getImageData(0, 0, 900, 800).data;
          const b = original.canvas.context(layer).getImageData(0, 0, 900, 800).data;
          differences[layer] = a.reduce((count, value, index) => count + Number(value !== b[index]), 0);
        }
        return {format, zoom, gap: gap ?? 'omitted', differences};
      }, {format, gap, zoom});
      assert.equal(Object.values(comparison.differences).reduce((a, b) => a + b, 0), 0, JSON.stringify(comparison));
      results.pixelComparisons.push(comparison);
    }
  }

  await page.evaluate(() => new Promise(resolve => {
    cgv.format = 'circular';
    cgv.zoomTo(0, 1, {duration: 0, callback: resolve});
  }));
  results.gaps = await page.evaluate(() => {
    cgv.format = 'circular';
    cgv.sequence.contigSettings.update({gap: 1 / 6});
    cgv.layout.drawExport();
    cgv.refreshCanvasLayer();
    window.gapSamples = () => {
      const points = [];
      for (const segment of cgv.layout.circularMap.segments) {
        for (const fraction of [0.25, 0.5, 0.75]) {
          const angle = segment.stopAngle + cgv.layout.circularMap.gap * fraction;
          for (let radius = cgv.layout.centerInsideOffset + 3; radius < cgv.layout.centerOutsideOffset - 3; radius += 3) {
            points.push(cgv.layout.delegate.pointForAngle(angle, radius));
          }
        }
      }
      return points;
    };
    const ctx = cgv.canvas.context('map');
    const painted = gapSamples().filter(({x, y}) => ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] > 0).length;
    const plotSlot = cgv.tracks('Signal').slots(1);
    const sample = cgv.canvas.pointForBp(2501, plotSlot.centerOffset + plotSlot.thickness * 0.1);
    const plotAlpha = ctx.getImageData(Math.round(sample.x), Math.round(sample.y), 1, 1).data[3];
    const angle = cgv.layout.circularMap.segments[0].stopAngle + cgv.layout.circularMap.gap / 2;
    window.gapAngle = angle;
    const point = cgv.layout.delegate.pointForAngle(angle);
    cgv.on('mousemove.smoke', event => { window.pointer = {inGap: event.inGap, bp: event.bp, elementType: event.elementType}; });
    return {painted, plotAlpha, sampleCount: gapSamples().length, point, biologicalLength: cgv.sequence.length,
      tracks: cgv.tracks().map(track => ({name: track.name, type: track.type, plot: Boolean(track.plot),
        slots: track.slots().map(slot => ({radius: slot.centerOffset, thickness: slot.thickness, plot: Boolean(slot.hasPlot)}))}))};
  });
  assert.equal(results.gaps.painted, 0, 'no map-layer pixels in gap interiors');
  assert.ok(results.gaps.plotAlpha > 0, 'plot data is painted on its sequence span');
  assert.ok(results.gaps.sampleCount > 100);
  assert.equal(results.gaps.biologicalLength, 34000);
  await page.locator('#map').screenshot({path: path.join(artifacts, 'segmented.png')});
  await page.mouse.move(results.gaps.point.x, results.gaps.point.y);
  assert.equal((await page.evaluate(() => pointer)).inGap, true);
  assert.equal((await page.evaluate(() => pointer)).bp, undefined);
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(300);
  const anchor = await page.evaluate(() => cgv.layout.delegate.pointForAngle(gapAngle));
  assert.ok(Math.hypot(anchor.x - results.gaps.point.x, anchor.y - results.gaps.point.y) < 1, 'wheel anchor remains in gap');
  // Use integer viewport coordinates so Chromium's mouse rounding does not
  // introduce an extra pixel of motion into the drag assertion.
  const dragStart = {x: Math.round(anchor.x), y: Math.round(anchor.y)};
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragStart.x + 30, dragStart.y + 20, {steps: 4});
  await page.mouse.up();
  const moved = await page.evaluate(() => cgv.layout.delegate.pointForAngle(gapAngle));
  assert.ok(Math.hypot(moved.x - anchor.x - 30, moved.y - anchor.y - 20) < 1,
    `drag pans smoothly through gaps: ${JSON.stringify({anchor, moved})}`);
  await page.evaluate(() => new Promise(resolve => cgv.moveTo(17700, 18300, {duration: 0, callback: resolve})));
  const centered = await page.evaluate(() => {
    cgv.layout.drawExport();
    return {finite: [...cgv.scale.x.domain(), ...cgv.scale.y.domain()].every(Number.isFinite),
      bp: cgv.canvas.bpForCanvasCenter({gap: 'none'})};
  });
  assert.equal(centered.finite, true);
  assert.equal(centered.bp, undefined, 'range spanning a gap is centered in display space');
  await page.locator('#map').screenshot({path: path.join(artifacts, 'boundary-zoom.png')});
  await page.evaluate(() => new Promise(resolve => {
    cgv.on('zoom-end.smoke', resolve);
    cgv.reset(0);
  }));
  await page.waitForTimeout(100);

  async function checkExports(prefix, target, contigLines = false, contigLabels = false) {
    const svg = await page.evaluate(() => { cgv.annotation.visible = false; return cgv.io.getSVG(); });
    assert.ok(svg.startsWith('<svg') || svg.includes('<svg'));
    assert.ok(!/NaN|Infinity/.test(svg));
    if (contigLines) {
      const style = await page.evaluate(svg => {
        const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const color = cgv.sequence.contigSettings.edgeColor.rgbString;
        const edges = cgv.layout.segmentedMap.segments.length * 2;
        const line = Array.from(document.querySelectorAll('path')).find(node =>
          node.getAttribute('stroke') === color &&
          (node.getAttribute('d')?.match(/\bM\b/g) || []).length === edges);
        return line && {color: line.getAttribute('stroke'),
          thickness: Number(line.getAttribute('stroke-width') || 1),
          opacity: Number(line.getAttribute('stroke-opacity') || 1)};
      }, svg);
      assert.deepEqual(style, target.style, 'SVG retains the resolved edge color, opacity, and thickness');
    }
    await writeFile(path.join(artifacts, `${prefix}.svg`), svg);
    target.svg = await page.evaluate(async ({svg, contigLines, contigLabels}) => {
      const image = new Image();
      const url = URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 900; canvas.height = 800;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      URL.revokeObjectURL(url);
      return {painted: gapSamples().filter(({x, y}) => {
        const rgba = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
        return rgba[0] < 250 || rgba[1] < 250 || rgba[2] < 250;
      }).length, lines: contigLines ? paintedContigLineSamples(ctx) : undefined,
      labels: contigLabels ? contigLabelPixels(ctx) : undefined};
    }, {svg, contigLines, contigLabels});
    assert.equal(target.svg.painted, 0, 'SVG leaves the same empty gaps');
    if (contigLines) { assert.equal(target.svg.lines, target.sampleCount, 'SVG retains every boundary line'); }
    if (contigLabels) {
      for (const label of target.svg.labels) { assert.ok(label.pixels > 10, `SVG paints ${label.text}`); }
      const exported = await page.evaluate(svg => {
        const {family, size, italic, bold} = cgv.sequence.contigSettings.labelFont;
        const nodes = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('text');
        const labels = Array.from(nodes).filter(node => node.getAttribute('font-family') === family &&
          node.getAttribute('font-size') === `${size}px` &&
          node.getAttribute('font-style') === (italic ? 'italic' : 'normal') &&
          node.getAttribute('font-weight') === (bold ? 'bold' : 'normal'));
        const rotatedCorrectly = cgv.layout._contigLabelRenderer.plans().every(({text, point, rotation}) => {
          if (rotation === undefined) { return true; } // Curved text is exported glyph by glyph.
          return labels.some(node => {
            if (node.textContent !== text) { return false; }
            const m = node.transform.baseVal.consolidate()?.matrix;
            const x = Number(node.getAttribute('x')), y = Number(node.getAttribute('y'));
            return m && Math.abs(m.a - Math.cos(rotation)) < 1e-5 && Math.abs(m.b - Math.sin(rotation)) < 1e-5 &&
              Math.abs(m.a * x + m.c * y + m.e - point.x) < 1e-3 &&
              Math.abs(m.b * x + m.d * y + m.f - point.y) < 1e-3;
          });
        });
        return {text: labels.map(node => node.textContent).join(''), rotatedCorrectly};
      }, svg);
      for (const name of target.names) { assert.ok(exported.text.includes(name), `SVG draws ${name} in the configured font`); }
      assert.ok(exported.rotatedCorrectly, 'SVG preserves each straight label’s rotation');
    }
    const png = await page.evaluate(({contigLines, contigLabels}) => new Promise(resolve => {
      const download = cgv.io.download;
      cgv.io.download = async blob => {
        cgv.io.download = download;
        const bitmap = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        const painted = gapSamples().filter(({x, y}) => {
          const rgba = ctx.getImageData(Math.round(x * 2), Math.round(y * 2), 1, 1).data;
          return rgba[0] < 250 || rgba[1] < 250 || rgba[2] < 250;
        }).length;
        const reader = new FileReader();
        const lines = contigLines ? paintedContigLineSamples(ctx, 2) : undefined;
        const labels = contigLabels ? contigLabelPixels(ctx, 2) : undefined;
        reader.onload = () => resolve({width: bitmap.width, height: bitmap.height, painted, lines, labels, data: reader.result.split(',')[1]});
        reader.readAsDataURL(blob);
      };
      cgv.io.downloadImage(1800, 1600);
    }), {contigLines, contigLabels});
    assert.equal(png.painted, 0, 'scaled PNG leaves the same empty gaps');
    if (contigLines) { assert.equal(png.lines, target.sampleCount, 'scaled PNG retains every boundary line'); }
    if (contigLabels) {
      for (const label of png.labels) { assert.ok(label.pixels > 40, `scaled PNG paints ${label.text}`); }
    }
    await writeFile(path.join(artifacts, `${prefix}-2x.png`), Buffer.from(png.data, 'base64'));
    target.png = {width: png.width, height: png.height, painted: png.painted, lines: png.lines, labels: png.labels};
  }
  await checkExports('segmented', results.exports);
  results.exports.adaptiveLabels = await page.evaluate(() => {
    cgv.annotation.update({visible: true, labelMethod: 'adaptive', labelDensity: 0.5});
    const svg = cgv.io.getSVG();
    return {finite: !/NaN|Infinity/.test(svg), hasFeatureLabel: svg.includes('Across origin')};
  });
  assert.equal(results.exports.adaptiveLabels.finite, true);
  assert.equal(results.exports.adaptiveLabels.hasFeatureLabel, true);
  assert.deepEqual(errors, []);
  // Exercise the same biological fixture and shared ratio in the linear layout.
  await page.evaluate(() => {
    cgv.io.loadJSON({cgview: {version: '1.9.0', ...fixture,
      sequence: {...fixture.sequence, contigSettings: {gap: 0.4}}, settings: {format: 'linear'},
      captions: [], annotation: {visible: false}}});
  });
  await page.waitForFunction(() => cgv.layout._slotTimeoutID === undefined);
  await page.evaluate(() => new Promise(resolve => cgv.zoomTo(0, 1, {duration: 0, callback: resolve})));
  results.linear = await page.evaluate(() => {
    window.gapSamples = () => {
      const map = cgv.layout.segmentedMap;
      const points = [];
      for (const segment of map.segments.slice(0, -1)) {
        for (const fraction of [0.25, 0.5, 0.75]) {
          const position = segment.stopPosition + map.gapSize * fraction;
          for (let offset = cgv.layout.centerInsideOffset + 3; offset < cgv.layout.centerOutsideOffset - 3; offset += 3) {
            points.push(cgv.layout.delegate.pointForDisplayPosition(position, offset));
          }
        }
      }
      return points;
    };
    const painted = {};
    for (const renderer of ['contour', 'legacy']) {
      cgv.settings.update({plotRenderer: renderer});
      cgv.layout.drawExport();
      const ctx = cgv.canvas.context('map');
      painted[renderer] = gapSamples().filter(({x, y}) => ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] > 0).length;
    }
    cgv.settings.update({plotRenderer: 'contour'});
    cgv.layout.drawExport();
    cgv.refreshCanvasLayer();
    window.gapPosition = cgv.layout.segmentedMap.segments[0].stopPosition + cgv.layout.segmentedMap.gapSize / 2;
    const plotSlot = cgv.tracks('Signal').slots(1);
    const sample = cgv.canvas.pointForBp(2501, plotSlot.centerOffset + plotSlot.thickness * 0.1);
    const plotAlpha = cgv.canvas.context('map').getImageData(Math.round(sample.x), Math.round(sample.y), 1, 1).data[3];
    return {painted, plotAlpha, sampleCount: gapSamples().length, biologicalLength: cgv.sequence.length,
      ratio: cgv.sequence.contigSettings.gap, fraction: cgv.layout.segmentedMap.gapFraction,
      bpEquivalent: cgv.layout.segmentedMap.gapBp, point: cgv.layout.delegate.pointForDisplayPosition(gapPosition)};
  });
  assert.deepEqual(results.linear.painted, {contour: 0, legacy: 0});
  assert.ok(results.linear.plotAlpha > 0);
  assert.ok(results.linear.sampleCount > 50);
  assert.equal(results.linear.biologicalLength, 34000);
  assert.equal(results.linear.ratio, 0.4);
  assert.equal(results.linear.fraction, 0.2);
  assert.equal(results.linear.bpEquivalent, 4250);
  await page.locator('#map').screenshot({path: path.join(artifacts, 'segmented-linear.png')});
  await page.mouse.move(results.linear.point.x, results.linear.point.y);
  assert.equal((await page.evaluate(() => pointer)).inGap, true);
  assert.equal((await page.evaluate(() => pointer)).bp, undefined);
  await page.mouse.wheel(0, -180);
  await page.waitForTimeout(300);
  const linearAnchor = await page.evaluate(() => cgv.layout.delegate.pointForDisplayPosition(gapPosition));
  assert.ok(Math.hypot(linearAnchor.x - results.linear.point.x, linearAnchor.y - results.linear.point.y) < 1);
  await page.mouse.move(Math.round(linearAnchor.x), Math.round(linearAnchor.y));
  await page.mouse.down();
  await page.mouse.move(Math.round(linearAnchor.x) + 30, Math.round(linearAnchor.y) + 20, {steps: 4});
  await page.mouse.up();
  const linearMoved = await page.evaluate(() => cgv.layout.delegate.pointForDisplayPosition(gapPosition));
  assert.ok(Math.hypot(linearMoved.x - linearAnchor.x - 30, linearMoved.y - linearAnchor.y - 20) < 1);
  await page.evaluate(() => new Promise(resolve => cgv.moveTo(17700, 18300, {duration: 0, callback: resolve})));
  assert.equal(await page.evaluate(() => cgv.canvas.bpForCanvasCenter({gap: 'none'})), undefined);
  await page.locator('#map').screenshot({path: path.join(artifacts, 'linear-boundary-zoom.png')});
  await page.evaluate(() => new Promise(resolve => cgv.zoomTo(0, 1, {duration: 0, callback: resolve})));
  results.linear.exports = {};
  await checkExports('segmented-linear', results.linear.exports);
  assert.deepEqual(errors, []);

  await page.evaluate(() => {
    // Sample three points along every boundary, including the two outer linear ends.
    window.contigLineSamples = () => cgv.layout.segmentedMap.segments.flatMap(segment =>
      [segment.start - 0.5, segment.stop + 0.5].flatMap(bp => [0.22, 0.5, 0.78].map(fraction =>
        cgv.canvas.pointForBp(bp, cgv.layout.centerInsideOffset + fraction *
          (cgv.layout.centerOutsideOffset - cgv.layout.centerInsideOffset), segment))));
    window.paintedContigLineSamples = (ctx, scale = 1) => contigLineSamples().filter(point => {
      const x = Math.max(0, Math.min(ctx.canvas.width - 1, Math.round(point.x * scale)));
      const y = Math.max(0, Math.min(ctx.canvas.height - 1, Math.round(point.y * scale)));
      const pixels = ctx.getImageData(x - 2, y - 2, 5, 5).data;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 80 && pixels[i] > pixels[i + 1] * 1.3 &&
            pixels[i + 2] > pixels[i + 1] * 1.1 && pixels[i + 1] < 180 && pixels[i + 3] > 25) { return true; }
      }
      return false;
    }).length;
  });
  results.contigLines = {};
  for (const format of ['circular', 'linear']) {
    await page.evaluate(format => new Promise(resolve => {
      cgv.settings.update({format, showTrackLabels: false});
      cgv.ruler.visible = false;
      cgv.dividers.track.update({color: '#e11387', thickness: 4});
      cgv.sequence.contigSettings.update({gap: 0.4, showEdges: false, edgeColor: null, edgeThickness: null});
      cgv.zoomTo(0, 1, {duration: 0, callback: resolve});
    }), format);
    const off = await page.evaluate(() => {
      cgv.layout.drawExport();
      return paintedContigLineSamples(cgv.canvas.context('foreground'));
    });
    assert.equal(off, 0, 'boundary lines are absent while disabled');
    await page.evaluate(() => cgv.sequence.contigSettings.update({showEdges: true}));
    await page.waitForFunction(() => !cgv.layout.fullDrawInProgress);
    const target = await page.evaluate(() => ({sampleCount: contigLineSamples().length,
      painted: paintedContigLineSamples(cgv.canvas.context('foreground')),
      style: {color: cgv.sequence.contigSettings.edgeColor.rgbString, thickness: cgv.sequence.contigSettings.edgeThickness,
        opacity: cgv.sequence.contigSettings.edgeColor.opacity}}));
    assert.equal(target.sampleCount, 18);
    assert.equal(target.painted, target.sampleCount, 'all boundary lines survive full slot rendering');
    // Gap sampling remains layout-specific, as it was for the earlier export checks.
    await page.evaluate(() => {
      window.gapSamples = () => {
        const mapping = cgv.layout.segmentedMap;
        const geometry = mapping.geometry || mapping;
        return geometry.segments.slice(0, geometry.gapCount).map(segment => {
          const position = segment.stopPosition + geometry.gapSize / 2;
          return cgv.layout.delegate.pointForDisplayPosition(cgv.format === 'circular' ?
            mapping.origin + position * 2 * Math.PI : position);
        }).filter(({x, y}) => Math.round(x) >= 0 && Math.round(x) < cgv.width &&
          Math.round(y) >= 0 && Math.round(y) < cgv.height);
      };
    });
    await checkExports(`contig-lines-${format}`, target, true);
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-lines-${format}.png`)});
    results.contigLines[format] = target;
    const explicit = await page.evaluate(() => {
      cgv.sequence.contigSettings.update({edgeColor: 'rgba(225,19,135,0.75)', edgeThickness: 6});
      cgv.dividers.track.update({color: '#246d82', thickness: 2});
      cgv.layout.drawExport();
      return {sampleCount: contigLineSamples().length,
        painted: paintedContigLineSamples(cgv.canvas.context('foreground')),
        style: {color: cgv.sequence.contigSettings.edgeColor.rgbString, thickness: cgv.sequence.contigSettings.edgeThickness,
          opacity: cgv.sequence.contigSettings.edgeColor.opacity}};
    });
    assert.equal(explicit.painted, explicit.sampleCount, 'explicit edge color overrides the changed divider');
    await checkExports(`contig-edge-styles-${format}`, explicit, true);
    results.contigLines[format].explicit = explicit;
  }

  await page.evaluate(() => {
    window.contigLabelPixels = (ctx, scale = 1) => contigLabelBounds.map(({text, bounds}) => {
      const x = Math.floor(bounds.x * scale), y = Math.floor(bounds.y * scale);
      const width = Math.ceil((bounds.x + bounds.width) * scale) - x;
      const height = Math.ceil((bounds.y + bounds.height) * scale) - y;
      const rgba = ctx.getImageData(x, y, width, height).data;
      let pixels = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i] < 150 && rgba[i + 1] < 150 && rgba[i + 2] < 150 && rgba[i + 3] > 64) { pixels++; }
      }
      return {text, pixels};
    });
    window.captureContigLabels = () => {
      cgv.layout.drawExport();
      cgv.refreshCanvasLayer();
      const plans = cgv.layout._contigLabelRenderer.plans();
      window.contigLabelBounds = plans.map(({text, bounds}) => ({text, bounds}));
      return {names: plans.map(plan => plan.text), canvas: contigLabelPixels(cgv.canvas.context('foreground'))};
    };
  });
  results.contigLabels = {};
  for (const format of ['circular', 'linear']) {
    await page.evaluate(format => cgv.io.loadJSON({cgview: {version: '1.9.0', ...fixture,
      captions: [], annotation: {visible: false},
      settings: {format},
      sequence: {contigSettings: {gap: 0.2, showEdges: true, labelFont: 'serif,italic,15'},
        contigs: [...fixture.sequence.contigs, {name: 'Too small to label', length: 1}]},
    }}), format);
    await page.waitForFunction(() => !cgv.layout.fullDrawInProgress);
    const target = await page.evaluate(() => {
      cgv.layout.drawExport();
      window.contigLabelsOffPixels = cgv.canvas.context('foreground').getImageData(0, 0, cgv.width, cgv.height).data;
      cgv.sequence.contigSettings.update({showLabels: true});
      return captureContigLabels();
    });
    assert.deepEqual(target.names, ['Chromosome', 'Replicon', 'Plasmid']);
    for (const label of target.canvas) { assert.ok(label.pixels > 10, `Canvas paints ${label.text}`); }
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-labels-${format}.png`)});
    const disabled = await page.evaluate(() => {
      cgv.sequence.contigSettings.update({showLabels: false});
      cgv.layout.drawExport();
      const pixels = cgv.canvas.context('foreground').getImageData(0, 0, cgv.width, cgv.height).data;
      return pixels.reduce((count, value, index) => count + (value !== contigLabelsOffPixels[index] ? 1 : 0), 0);
    });
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-labels-${format}-off.png`)});
    assert.equal(disabled, 0, 'disabling names restores the complete foreground pixel for pixel');
    await page.evaluate(() => cgv.sequence.contigSettings.update({showLabels: true}));
    await page.waitForFunction(() => !cgv.layout.fullDrawInProgress);
    await checkExports(`contig-labels-${format}`, target, false, true);
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-labels-${format}.png`)});
    target.positions = {};
    for (const labelPosition of ['inside', 'outside', 'both']) {
      const variants = target.positions[labelPosition] = {};
      const orientations = labelPosition === 'inside' ? ['radial', 'horizontal'] : ['curved', 'radial', 'horizontal'];
      for (const labelOrientation of orientations) {
        const variant = await page.evaluate(settings => {
          cgv.sequence.contigSettings.update(settings);
          return captureContigLabels();
        }, {labelPosition, labelOrientation});
        assert.deepEqual(variant.names, labelPosition === 'both' ? [...target.names, ...target.names] : target.names);
        for (const label of variant.canvas) { assert.ok(label.pixels > 10, `Canvas paints ${label.text}`); }
        await checkExports(`contig-labels-${format}-${labelPosition}-${labelOrientation}`, variant, false, true);
        variants[labelOrientation] = variant;
      }
    }
    const panned = await page.evaluate(async () => {
      cgv.sequence.contigSettings.update({labelPosition: 'both', labelOrientation: 'horizontal'});
      await new Promise(resolve => cgv.zoomTo(750, 30, {duration: 0, callback: resolve}));
      const result = captureContigLabels();
      result.anchors = cgv.layout._contigLabelRenderer.plans().map(plan => plan.bp);
      return result;
    });
    assert.deepEqual(panned.names, ['Chromosome', 'Chromosome']);
    assert.ok(panned.anchors.every(bp => bp >= 1 && bp < 4500), 'both names follow the upstream view');
    assert.ok(panned.canvas.every(label => label.pixels > 10), 'Canvas paints both moved names');
    await checkExports(`contig-labels-${format}-panned`, panned, false, true);
    target.panned = panned;
    const noGaps = await page.evaluate(async () => {
      await new Promise(resolve => cgv.zoomTo(0, 1, {duration: 0, callback: resolve}));
      cgv.sequence.contigSettings.update({gap: 0, labelOrientation: 'curved', labelPosition: 'inside'});
      cgv.layout.drawExport();
      return cgv.layout._contigLabelRenderer.plans().map(plan => plan.text);
    });
    assert.deepEqual(noGaps, target.names, 'labels also fit with gaps turned off');
    for (const labelMethod of ['classic', 'adaptive']) {
      await page.evaluate(labelMethod => {
        cgv.sequence.contigSettings.update({gap: 0.2, labelPosition: 'outside', labelOrientation: 'horizontal'});
        cgv.annotation.update({visible: true, labelMethod, labelPosition: 'outside', labelDensity: 1});
        cgv.drawFull();
      }, labelMethod);
      await page.waitForFunction(() => !cgv.layout.fullDrawInProgress && cgv.annotation._externalLabels.frames.size === 0);
      const audit = await page.evaluate(() => {
        const names = cgv.layout._contigLabelRenderer.plans();
        const features = cgv.annotation.externalLabelPlacements;
        const clearance = features.every(({rect: r}) => names.every(({bounds: b}) =>
          Math.max(r.x - b.x - b.width, b.x - r.x - r.width, r.y - b.y - b.height, b.y - r.y - r.height)
            >= cgv.annotation.labelSpacing - 1e-6));
        const svg = new DOMParser().parseFromString(cgv.io.getSVG(), 'image/svg+xml');
        const text = Array.from(svg.querySelectorAll('text'), node => node.textContent);
        const lastGene = text.reduce((last, value, i) => value.startsWith('Gene ') ? i : last, -1);
        return {count: features.length, clearance, names: names.map(plan => plan.text),
          foreground: lastGene >= 0 && names.every(plan => text.indexOf(plan.text) > lastGene)};
      });
      assert.deepEqual(audit.names, target.names);
      assert.ok(audit.count > 0 && audit.clearance && audit.foreground,
        `${format} ${labelMethod} reserves contig text on Canvas and paints names above features in SVG`);
    }
    results.contigLabels[format] = target;
  }

  results.contigRuler = {};
  for (const format of ['circular', 'linear']) {
    await page.evaluate(format => cgv.io.loadJSON({cgview: {version: '1.9.0', ...fixture,
      captions: [], annotation: {visible: false}, settings: {format},
      ruler: {coordinateSystem: 'contig', labelPosition: 'both', labelOrientation: 'horizontal'},
      sequence: {contigSettings: {gap: 0.3, showLabels: true}, contigs: [
        {name: 'Chromosome', length: 18003}, {name: 'Replicon', length: 10007}, {name: 'Plasmid', length: 5990},
      ]},
    }}), format);
    await page.waitForFunction(() => !cgv.layout.fullDrawInProgress);
    const target = await page.evaluate(() => {
      const labels = [];
      const drawLabel = cgv.ruler.drawLabel;
      cgv.ruler.drawLabel = function(bp, label, ...args) {
        labels.push({bp, label});
        return drawLabel.call(this, bp, label, ...args);
      };
      try { cgv.layout.drawExport(); } finally { cgv.ruler.drawLabel = drawLabel; }
      cgv.refreshCanvasLayer();
      return {labels, majorTicks: cgv.ruler.majorTicks,
        contigNames: cgv.layout._contigLabelRenderer.plans().map(plan => plan.text)};
    });
    assert.ok(target.majorTicks.includes(23003), 'tick grid restarts at the second contig');
    assert.ok(target.labels.some(tick => tick.bp === 23003 && tick.label === '5k'), 'second contig shows 5 kbp at map bp 23003');
    assert.ok(!target.labels.some(tick => /^(20|25|30)k$/.test(tick.label)), 'no cumulative map labels');
    assert.deepEqual(target.contigNames, ['Chromosome', 'Replicon', 'Plasmid']);
    const svg = await page.evaluate(() => cgv.io.getSVG());
    const text = await page.evaluate(svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml')
      .querySelectorAll('text[stroke="none"]')).map(node => node.textContent), svg);
    assert.equal(text.filter(label => label === '5 kbp').length, 6, 'SVG has a 5 kbp label on both sides of each contig');
    assert.ok(!/NaN|Infinity/.test(svg));
    await writeFile(path.join(artifacts, `contig-ruler-${format}.svg`), svg);
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-ruler-${format}.png`)});
    // Compare a rendered export with and without the ruler to verify PNG text/ticks.
    target.png = await page.evaluate(async () => {
      const render = visible => new Promise(resolve => {
        cgv.ruler.visible = visible;
        const download = cgv.io.download;
        cgv.io.download = async blob => {
          cgv.io.download = download;
          const bitmap = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bitmap.width; canvas.height = bitmap.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(bitmap, 0, 0);
          bitmap.close();
          resolve(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
        };
        cgv.io.downloadImage(1800, 1600);
      });
      cgv.sequence.contigSettings.showLabels = false;
      const on = await render(true), off = await render(false);
      cgv.ruler.visible = true;
      cgv.sequence.contigSettings.showLabels = true;
      return {changedPixels: on.reduce((count, value, i) => count + Number(value !== off[i]), 0)};
    });
    assert.ok(target.png.changedPixels > 100, 'PNG includes the contig ruler');
    await page.evaluate(() => {
      cgv.ruler.update({labelOrientation: 'curved'});
      cgv.layout.drawExport();
      cgv.refreshCanvasLayer();
    });
    await page.locator('#map').screenshot({path: path.join(artifacts, `contig-ruler-${format}-curved.png`)});
    results.contigRuler[format] = target;
  }

  // Verify settled live and exported Adaptive text at every density endpoint.
  results.adaptiveContigSpacing = [];
  for (const format of ['circular', 'linear']) {
    await page.evaluate(format => {
      const contigs = Array.from({length: 8}, (_, i) => ({name: `C${i + 1}`, length: 10000}));
      const features = contigs.flatMap(contig => Array.from({length: 22}, (_, i) => ({
        name: `${contig.name} gene ${i + 1}`, contig: contig.name, start: 100 + i * 460, stop: 200 + i * 460,
        source: 'genes', legend: 'Genes'})));
      cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {contigs, contigSettings: {gap: 0.01, showEdges: true, showLabels: true}},
        settings: {format},
        features, tracks: [{dataType: 'feature', dataMethod: 'source', dataKeys: 'genes'}],
        legend: {visible: false}, ruler: {coordinateSystem: 'contig'},
        annotation: {labelMethod: 'adaptive', labelPosition: 'outside', labelSpacing: 3}}});
    }, format);
    for (const density of [0, 0.5, 1]) {
      await page.evaluate(density => { cgv.annotation.update({labelDensity: density}); cgv.drawFull(); }, density);
      await page.waitForFunction(() => !cgv.layout.fullDrawInProgress &&
        cgv.annotation._externalLabels.renderer.stats.phase === 'ready' && cgv.annotation._externalLabels.frames.size === 0);
      const target = await page.evaluate(() => {
        const check = placements => {
          let within = Infinity, between = Infinity;
          for (let i = 0; i < placements.length; i++) {
            for (const other of placements.slice(i + 1)) {
              const node = placements[i], a = node.rect, b = other.rect;
              const same = node.label.feature.contig === other.label.feature.contig;
              const clearance = Math.max(b.x - a.x - a.width, a.x - b.x - b.width,
                b.y - a.y - a.height, a.y - b.y - b.height);
              if (clearance < (same ? 3 : 9) - 1e-6) {
                throw new Error(`Labels too close: ${node.label.name}, ${other.label.name}: ${clearance}`);
              }
              if (same) { within = Math.min(within, clearance); } else { between = Math.min(between, clearance); }
            }
          }
          return {count: placements.length, contigs: new Set(placements.map(p => p.label.feature.contig)).size, within, between};
        };
        const live = check(cgv.annotation.externalLabelPlacements);
        const prototype = Object.getPrototypeOf(cgv.annotation._externalLabels.renderer), paint = prototype._paint;
        let exported;
        prototype._paint = function(frame, placements, ...args) {
          if (frame.exporting) { exported = placements; }
          return paint.call(this, frame, placements, ...args);
        };
        try {
          const svg = cgv.io.getSVG();
          return {live, exported: check(exported), svg};
        } finally { prototype._paint = paint; }
      });
      await writeFile(path.join(artifacts, `contig-label-spacing-${format}-${density}.svg`), target.svg);
      await page.locator('#map').screenshot({path: path.join(artifacts, `contig-label-spacing-${format}-${density}.png`)});
      assert.ok(target.live.count > 10 && target.exported.count > 10,
        `${format}, density ${density}: ${JSON.stringify({live: target.live, exported: target.exported})}`);
      assert.ok(target.live.contigs >= 4 && target.exported.contigs >= 4);
      assert.ok(Number.isFinite(target.live.between) && Number.isFinite(target.exported.between));
      assert.ok(!/NaN|Infinity/.test(target.svg));
      assert.ok(target.svg.includes('gene '));
      results.adaptiveContigSpacing.push({format, density, live: target.live, exported: target.exported});
    }
  }

  await page.route('https://stats.stothardresearch.ca/**', route => route.fulfill({status: 204}));
  await page.goto(`${origin}/examples/example-contigs.html`);
  await page.waitForFunction(() => window.cgv?.contigs().length > 1 && cgv.sequence.contigSettings.gap === 0.1);
  await page.locator('#markdown-out #contig-gap').fill('0.2');
  await page.locator('#markdown-out #contig-gap').dispatchEvent('change');
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.gap), 0.2);
  await page.locator('#markdown-out #segmented-enabled').uncheck();
  assert.equal(await page.evaluate(() => cgv.layout.circularMap === undefined), true);
  assert.deepEqual(errors, []);
  results.exampleControls = 'passed';
  await page.setViewportSize({width: 1440, height: 1000});
  await page.goto(`${origin}/test/index.html`);
  await page.waitForFunction(() => window.cgv?.tracks().length > 0 && !cgv.loading);
  const checkbox = page.locator('#option-show-segmented-map');
  const panel = page.locator('#segmented-map');
  const number = page.locator('#segmented-map-gap');
  assert.equal(await panel.isVisible(), false);
  await checkbox.check();
  assert.equal(await panel.isVisible(), true);
  const contigLines = page.locator('#segmented-map-contig-lines');
  const contigLabels = page.locator('#segmented-map-contig-labels');
  const fontSize = panel.getByLabel('Contig label font size (px)');
  const labelOrientation = panel.getByLabel('Contig label orientation');
  const labelPosition = panel.getByLabel('Contig label position');
  assert.equal(await contigLines.isChecked(), false);
  assert.equal(await contigLabels.isChecked(), false);
  await page.evaluate(() => cgv.io.loadJSON({cgview: {version: '1.9.0',
    sequence: {contigSettings: {gap: 0.4}, contigs: [{name: 'A', length: 18000}, {name: 'B', length: 10000}, {name: 'C', length: 6000}]}}}));
  await page.waitForFunction(() => document.getElementById('segmented-map-effective').value === '24');
  assert.equal(await number.inputValue(), '0.4');
  assert.equal(await page.locator('#segmented-map-fraction').textContent(), '20');
  assert.equal(await page.locator('#segmented-map-bp').textContent(), '2833.33');
  await contigLines.check();
  assert.equal(await page.evaluate(() => cgv.io.toJSON().cgview.sequence.contigSettings.showEdges), true);
  await contigLabels.check();
  assert.equal(await page.evaluate(() => cgv.io.toJSON().cgview.sequence.contigSettings.showLabels), true);
  assert.equal(await fontSize.inputValue(), '12');
  assert.equal(await labelOrientation.inputValue(), 'curved');
  assert.equal(await labelPosition.inputValue(), 'inside');
  assert.equal(await panel.getByLabel('Edge color', {exact: true}).count(), 0);
  const edgeThickness = page.locator('#segmented-map-edge-thickness');
  assert.equal(await edgeThickness.inputValue(), '');
  await edgeThickness.fill('0');
  await page.evaluate(() => {
    cgv.sequence.contigSettings.update({showLabels: true});
    return new Promise(resolve => requestAnimationFrame(resolve));
  });
  await edgeThickness.press('Tab');
  assert.deepEqual(await page.evaluate(() => cgv.io.toJSON().cgview.sequence.contigSettings),
    {gap: 0.4, showEdges: true, edgeThickness: 0, showLabels: true});
  await page.evaluate(() => {
    cgv.sequence.contigSettings.update({edgeColor: '#abcdef', edgeThickness: 2.5, labelFont: 'Times New Roman,italic,15'});
    cgv.io.loadJSON(cgv.io.toJSON());
  });
  await page.waitForFunction(() => document.getElementById('segmented-map-edge-thickness').value === '2.5');
  assert.equal(await fontSize.inputValue(), '15');
  await labelOrientation.selectOption('horizontal');
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.labelOrientation), 'horizontal');
  await labelOrientation.selectOption('radial');
  await labelPosition.selectOption('outside');
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.labelPosition), 'outside');
  await labelPosition.selectOption('both');
  await fontSize.fill('18.5');
  await fontSize.press('Tab');
  await edgeThickness.fill('');
  await edgeThickness.press('Tab');
  assert.deepEqual(await page.evaluate(() => cgv.sequence.contigSettings.toJSON()),
    {gap: 0.4, showEdges: true, edgeColor: 'rgba(171,205,239,1)', showLabels: true,
      labelFont: 'Times New Roman,italic,18.5', labelOrientation: 'radial', labelPosition: 'both'});
  await page.screenshot({path: path.join(artifacts, 'options-circular.png')});
  await page.evaluate(() => cgv.settings.update({format: 'linear'}));
  await page.waitForFunction(() => document.getElementById('segmented-map-angle-readout').hidden);
  assert.equal(await fontSize.inputValue(), '18.5');
  assert.equal(await labelOrientation.inputValue(), 'radial');
  assert.equal(await labelPosition.inputValue(), 'both');
  assert.equal(await number.inputValue(), '0.4');
  assert.equal(await page.locator('#segmented-map-bp').textContent(), '4250');
  assert.equal(await contigLines.isChecked(), true);
  assert.equal(await contigLabels.isChecked(), true);
  await page.locator('#segmented-map-slider').evaluate(el => {
    el.value = '0.2'; el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
  });
  await page.waitForFunction(() => cgv.sequence.contigSettings.gap === 0.2 && document.getElementById('segmented-map-gap').value === '0.2');
  assert.equal(await page.locator('#segmented-map-bp').textContent(), '1888.89');
  await checkbox.uncheck();
  assert.equal(await panel.isVisible(), false);
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.gap), 0.2);
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.showEdges), true);
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.showLabels), true);
  await checkbox.check();
  await page.evaluate(() => cgv.io.loadJSON(cgv.io.toJSON()));
  await page.waitForFunction(() => document.getElementById('segmented-map-contig-lines').checked);
  assert.equal(await contigLabels.isChecked(), true);
  await page.screenshot({path: path.join(artifacts, 'options-linear.png')});
  for (const invalid of ['-1', '1.01', '']) {
    await number.fill(invalid);
    await number.dispatchEvent('change');
    assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.gap), 0.2);
    await number.press('Tab');
  }
  await number.fill('1');
  await number.press('Tab');
  await page.waitForFunction(() => document.getElementById('segmented-map-fraction').value === '50');
  assert.equal(await page.locator('#segmented-map-bp').textContent(), '17000');
  await number.fill('0');
  await number.press('Tab');
  await page.waitForFunction(() => !cgv.layout.segmentedMap && document.getElementById('segmented-map-bp').value === '0');
  assert.equal(await contigLabels.isChecked(), true);
  await contigLabels.uncheck();
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.showLabels), false);
  await page.evaluate(() => cgv.sequence.contigSettings.update({showLabels: true}));
  await page.waitForFunction(() => document.getElementById('segmented-map-contig-labels').checked);
  assert.equal(await contigLines.isChecked(), true);
  await contigLines.uncheck();
  assert.equal(await page.evaluate(() => cgv.sequence.contigSettings.showEdges), false);
  await page.evaluate(() => cgv.sequence.contigSettings.update({showEdges: true}));
  await page.waitForFunction(() => document.getElementById('segmented-map-contig-lines').checked);
  await page.evaluate(() => cgv.io.loadJSON({cgview: {version: '1.9.0', settings: {format: 'linear'},
    sequence: {contigSettings: {gap: 1}, length: 1000}}}));
  await page.waitForFunction(() => document.getElementById('segmented-map-gap').value === '1');
  assert.equal(await contigLines.isChecked(), false, 'loading JSON without the setting resets the checkbox');
  assert.equal(await contigLabels.isChecked(), false, 'loading JSON without contig labels resets the checkbox');
  assert.equal(await fontSize.inputValue(), '12', 'loading JSON without a contig name font restores the default');
  assert.equal(await labelOrientation.inputValue(), 'curved');
  assert.equal(await labelPosition.inputValue(), 'inside');
  assert.equal(await page.locator('#segmented-map-fraction').textContent(), '0');
  assert.match(await page.locator('#segmented-map-status').textContent(), /single-contig/);
  await page.evaluate(() => cgv.settings.update({format: 'circular'}));
  await page.waitForFunction(() => document.getElementById('segmented-map-effective').value === '180');
  assert.equal(await page.locator('#segmented-map-bp').textContent(), '1000');
  await page.locator('#option-show-ruler').check();
  const mapCoordinates = page.locator('input[name="ruler-coordinate-system"][value="map"]');
  const contigCoordinates = page.locator('input[name="ruler-coordinate-system"][value="contig"]');
  assert.equal(await mapCoordinates.isChecked(), true);
  await contigCoordinates.check();
  assert.equal(await page.evaluate(() => cgv.io.toJSON().cgview.ruler.coordinateSystem), 'contig');
  await page.evaluate(() => cgv.ruler.update({coordinateSystem: 'map'}));
  await page.waitForFunction(() => document.querySelector('input[name="ruler-coordinate-system"][value="map"]').checked);
  await page.evaluate(() => {
    cgv.ruler.update({coordinateSystem: 'contig'});
    cgv.io.loadJSON(cgv.io.toJSON());
  });
  await page.waitForFunction(() => document.querySelector('input[name="ruler-coordinate-system"][value="contig"]').checked);
  await page.evaluate(() => cgv.io.loadJSON({cgview: {version: '1.9.0', sequence: {length: 1000}}}));
  await page.waitForFunction(() => document.querySelector('input[name="ruler-coordinate-system"][value="map"]').checked);
  results.rulerControls = 'passed';
  results.optionsControls = 'passed';
  assert.deepEqual(errors, []);
  await writeFile(path.join(artifacts, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  if (browser) { await browser.close(); }
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
