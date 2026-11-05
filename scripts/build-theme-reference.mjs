#!/usr/bin/env node

import {readFile, writeFile} from 'node:fs/promises';
import {Themes} from '../src/PluginTheme.js';

// Refresh the checked-in tutorial reference from the same definitions as the UI.
// Usage: cgview-run yarn docs:themes (also included in docs:build).
const tutorial = new URL('../docs/tutorials/details-themes.html', import.meta.url);
const exampleFile = new URL('../docs/data/themes/classic-theme.json', import.meta.url);
const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const categories = ['CDS', 'tRNA', 'rRNA', 'GC content', 'GC skew+', 'GC skew-', 'ORF'];

// Keep color pairs and palettes on one line while indenting JSON objects.
const formatJSON = (value, depth = 0) => {
  if (Array.isArray(value)) return JSON.stringify(value);
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  const fields = Object.entries(value).map(([key, entry]) => (
    `${'  '.repeat(depth + 1)}${JSON.stringify(key)}: ${formatJSON(entry, depth + 1)}`
  ));
  return `{\n${fields.join(',\n')}\n${'  '.repeat(depth)}}`;
};

const paletteHTML = (theme, mode, index) => {
  const background = theme.colors.background[index];
  const foreground = theme.colors.foreground[index];
  const swatches = theme.palette[mode].map((color, position) => {
    const category = categories[position] || `Extra ${position - 6}`;
    const label = `${position}: ${category}, ${color}`;
    return `        <li title="${escapeHTML(label)}"><span class="palette-index">${position}</span><span class="palette-chip" style="background:${escapeHTML(color)}" aria-hidden="true"></span><code>${escapeHTML(color)}</code></li>`;
  }).join('\n');
  return `    <div class="theme-reference-appearance" data-mode="${mode}" style="background:${escapeHTML(background)};color:${escapeHTML(foreground)}">
      <div class="palette-label"><strong>${mode === 'light' ? 'Light' : 'Dark'}</strong><span>Background <code>${escapeHTML(background)}</code></span></div>
      <ol class="theme-reference-swatches" start="0" aria-label="${escapeHTML(theme.name)} ${mode} palette">
${swatches}
      </ol>
    </div>`;
};

const reference = Object.values(Themes).map(theme => `  <section class="theme-reference-item" data-theme="${escapeHTML(theme.id)}" aria-labelledby="preset-${escapeHTML(theme.id)}">
    <div class="theme-reference-info">
      <h3 id="preset-${escapeHTML(theme.id)}">${escapeHTML(theme.name)}</h3>
      <p class="theme-reference-meta"><code>${escapeHTML(theme.id)}</code> · Default: <strong>${theme.defaultMode}</strong></p>
      <p>${escapeHTML(theme.description)}</p>
    </div>
    <div class="theme-reference-palettes">
${['light', 'dark'].map((mode, index) => paletteHTML(theme, mode, index)).join('\n')}
    </div>
  </section>`).join('\n');

const replaceSection = (page, name, content) => {
  const start = `<!-- ${name} START -->`;
  const end = `<!-- ${name} END -->`;
  const first = page.indexOf(start);
  const last = page.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw new Error(`Missing ${name} markers in theme tutorial.`);
  return `${page.slice(0, first + start.length)}\n${content}\n${page.slice(last)}`;
};

const example = formatJSON(Themes.classic);
let page = await readFile(tutorial, 'utf8');
page = replaceSection(page, 'THEME_EXAMPLE', `\n\`\`\`json\n${example}\n\`\`\`\n`);
page = replaceSection(page, 'THEME_REFERENCE', `<div class="theme-reference">\n${reference}\n</div>`);
await writeFile(exampleFile, `${example}\n`);
await writeFile(tutorial, page);
console.log(`Updated the tutorial example and ${Object.keys(Themes).length} theme references.`);
