//////////////////////////////////////////////////////////////////////////////
// Plugin: Theme
//////////////////////////////////////////////////////////////////////////////

/**
 * CGView.js – Interactive Circular Genome Viewer
 * Copyright © 2016–2026 Jason R. Grant
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import {color as d3Color, hcl as d3Hcl, lab as d3Lab} from 'd3';

const pluginID = 'pluginTheme';
const themeSchemaVersion = 1;

// Only explicit data-validation failures are recoverable during map loading.
class ThemeDataError extends Error {}

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const colorValue = (color) => color?.toString() === 'Color' ? color.rgbaString : color;

// Discard legacy viewer-only styling without mutating reusable definitions.
const withoutCenterLine = (theme) => {
  if (!hasOwn(theme, 'centerLine')) return theme;
  const {centerLine, ...definition} = theme;
  return definition;
};

const copyThemeValue = (value) => {
  if (value && typeof value.toString === 'function' && value.toString() === 'Color') {
    return value.rgbaString;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => copyThemeValue(entry));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).reduce((copy, [key, entry]) => {
      if (entry !== undefined && typeof entry !== 'function') {
        copy[key] = copyThemeValue(entry);
      }
      return copy;
    }, {});
  }
  return value;
};

const themeSectionNames = [
  'settings',
  'backbone',
  'ruler',
  'dividers',
  'annotation',
  'legend',
  'captions',
  'legendItems',
];

const mergeThemeValues = (base, override) => {
  if (override === undefined) {
    return copyThemeValue(base);
  }
  if (
    base && typeof base === 'object' && !Array.isArray(base)
    && override && typeof override === 'object' && !Array.isArray(override)
  ) {
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);
    return Array.from(keys).reduce((merged, key) => {
      const value = mergeThemeValues(base[key], override[key]);
      if (value !== undefined) {
        merged[key] = value;
      }
      return merged;
    }, {});
  }
  return copyThemeValue(override);
};

const parsedColor = (value) => {
  const input = colorValue(value);
  const color = d3Color(input);
  if (!color || color.opacity > 0) {
    return color;
  }
  // D3 discards RGB at zero alpha. Keep those channels for theme comparisons
  // and for colors that may become visible again after an opacity edit.
  const opaqueInput = String(input).trim().toLowerCase()
    .replace(/^(rgba|hsla)\((.*),[^,]*\)$/, '$1($2,1)')
    .replace(/^#([\da-f]{6})[\da-f]{2}$/, '#$1')
    .replace(/^#([\da-f]{3})[\da-f]$/, '#$1')
    .replace(/^transparent$/, '#000000');
  const opaque = d3Color(opaqueInput);
  if (opaque) opaque.opacity = color.opacity;
  return opaque || color;
};

// Apply a themed RGB value without changing component-level transparency.
const colorWithOpacity = (value, opacity) => {
  const color = parsedColor(value);
  if (!color) {
    return colorValue(value);
  }
  color.opacity = opacity;
  return color.formatRgb();
};

const colorKey = (value) => {
  const color = parsedColor(value);
  if (!color) {
    return `raw:${colorValue(value)}`;
  }
  return color.copy({opacity: 1}).formatRgb();
};

const relativeLuminance = (value) => {
  const color = parsedColor(value);
  if (!color) {
    return undefined;
  }
  const channels = [color.rgb().r, color.rgb().g, color.rgb().b].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * channels[0]) + (0.7152 * channels[1]) + (0.0722 * channels[2]);
};

const contrastRatio = (first, second) => {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  if (firstLuminance === undefined || secondLuminance === undefined) {
    return 1;
  }
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
};

const minimumContrast = (color, backgrounds) => {
  const validBackgrounds = backgrounds.filter((background) => parsedColor(background));
  if (!validBackgrounds.length) {
    return Infinity;
  }
  return Math.min(...validBackgrounds.map((background) => contrastRatio(color, background)));
};

const labColor = (value) => {
  const color = parsedColor(value);
  return color ? d3Lab(color) : undefined;
};

const labDistance = (first, second) => Math.hypot(
  first.l - second.l,
  first.a - second.a,
  first.b - second.b,
);

const uniqueColors = (colors) => {
  const keys = new Set();
  return colors.filter((color) => {
    const key = colorKey(color);
    if (keys.has(key)) {
      return false;
    }
    keys.add(key);
    return true;
  });
};

const generatedLegendCandidates = (palette, backgrounds) => {
  const firstSeed = palette.map((color) => parsedColor(color)).find(Boolean);
  const firstHue = firstSeed ? d3Hcl(firstSeed).h : 0;
  const hueOffset = Number.isFinite(firstHue) ? firstHue : 0;
  const candidates = [];
  const keys = new Set(palette.map((color) => colorKey(color)));
  const lightnesses = [30, 42, 54, 66, 78, 88];
  const chromas = [30, 45, 60, 75];

  for (let hueStep = 0; hueStep < 36; hueStep++) {
    const hue = (hueOffset + (hueStep * 10)) % 360;
    lightnesses.forEach((lightness) => {
      chromas.forEach((chroma) => {
        const rgb = d3Hcl(hue, chroma, lightness).rgb();
        if (!rgb.displayable()) {
          return;
        }
        const color = rgb.formatHex();
        const key = colorKey(color);
        if (keys.has(key) || minimumContrast(color, backgrounds) < 2.5) {
          return;
        }
        keys.add(key);
        candidates.push(color);
      });
    });
  }
  return candidates;
};

/**
 * Expand seed colors into a deterministic categorical palette. Original colors
 * are retained first, then perceptually distant HCL colors with useful
 * background contrast are selected.
 *
 * @param {Array<*>} palette - Seed colors supplied by the theme.
 * @param {Number} count - Required number of distinct colors.
 * @param {Array<*>} backgrounds - Map and legend backgrounds.
 * @returns {Array<*>} Distinct seed and generated colors.
 */
const expandLegendPalette = (palette, count, backgrounds = []) => {
  const targetCount = Math.max(0, Math.floor(count));
  const selected = uniqueColors(palette);
  if (selected.length >= targetCount) {
    return selected.slice(0, targetCount);
  }

  const candidates = generatedLegendCandidates(selected, backgrounds);
  const selectedLabs = selected.map((color) => labColor(color)).filter(Boolean);
  while (selected.length < targetCount && candidates.length) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    candidates.forEach((candidate, index) => {
      const candidateLab = labColor(candidate);
      const distance = selectedLabs.length && candidateLab
        ? Math.min(...selectedLabs.map((color) => labDistance(candidateLab, color)))
        : 200;
      const score = distance + (Math.min(minimumContrast(candidate, backgrounds), 7) * 2);
      if (score > bestScore) {
        bestIndex = index;
        bestScore = score;
      }
    });
    const [candidate] = candidates.splice(bestIndex, 1);
    selected.push(candidate);
    selectedLabs.push(labColor(candidate));
  }

  // The HCL grid covers normal legend sizes. Continue with deterministic
  // golden-angle variants for unusually large legends.
  const keys = new Set(selected.map((color) => colorKey(color)));
  const firstSeed = selected.map((color) => parsedColor(color)).find(Boolean);
  const firstHue = firstSeed ? d3Hcl(firstSeed).h : 0;
  const hueOffset = Number.isFinite(firstHue) ? firstHue : 0;
  let attempt = 0;
  const maximumAttempts = Math.max(1000, targetCount * 200);
  while (selected.length < targetCount && attempt < maximumAttempts) {
    const hue = (hueOffset + (attempt * 137.508)) % 360;
    const lightness = [34, 46, 58, 70, 82][attempt % 5];
    const chroma = [35, 50, 65][Math.floor(attempt / 5) % 3];
    const rgb = d3Hcl(hue, chroma, lightness).rgb();
    attempt += 1;
    if (!rgb.displayable()) {
      continue;
    }
    const color = rgb.formatHex();
    const key = colorKey(color);
    if (keys.has(key) || minimumContrast(color, backgrounds) < 2) {
      continue;
    }
    keys.add(key);
    selected.push(color);
  }
  return selected;
};

/**
 * Normalize a legend name for theme matching. Matching ignores case,
 * surrounding and repeated whitespace, underscores, and hyphens used as
 * separators. Numeric suffixes remain significant, keeping "CDS" and "CDS-2"
 * distinct. A trailing plus or minus sign is retained for GC skew.
 *
 * @param {*} name - Legend name to normalize.
 * @returns {String} Normalized legend name.
 * @example
 * normalizeLegendName(' Repeat_region-2 '); // 'repeat region 2'
 */
export const normalizeLegendName = (name) => {
  let normalized = `${name ?? ''}`.trim().toLowerCase();

  const direction = normalized.match(/[+-]$/)?.[0] || '';
  if (direction) {
    normalized = normalized.slice(0, -1);
  }

  normalized = normalized
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return `${normalized}${direction}`;
};

// Override identity follows CGArray legend lookup: full names are preserved,
// but comparisons are case-insensitive. Unlike semantic theme matching, this
// deliberately preserves whitespace and separators.
const legendItemNameKey = (name) => `${name ?? ''}`.toLowerCase();

const normalizedLegendColors = (overrides = {}) => {
  const colors = {};
  Object.entries(overrides).forEach(([name, color]) => {
    colors[normalizeLegendName(name)] = color;
  });
  return colors;
};

// Blend original primary RGB halfway toward black (light) or white (dark).
// Always start from the source color, never a previously rendered shade.
const primaryBackboneColor = (primaryColor, mode) => {
  const color = parsedColor(primaryColor)?.rgb();
  if (!color) return undefined;
  const target = mode === 'dark' ? 255 : 0;
  ['r', 'g', 'b'].forEach((channel) => {
    color[channel] = Math.round((color[channel] + target) / 2);
  });
  return color.formatHex();
};

const createTheme = ({
  id,
  name,
  description,
  mode,
  backgroundColor,
  panelColor,
  foregroundColor,
  mutedColor,
  backboneAlternateColor,
  palette,
  legendColors = {},
  primaryColor = legendColors.cds ?? palette[0],
}) => ({
  id,
  name,
  description,
  mode,
  primaryColor,
  settings: {
    backgroundColor,
    borderColor: null,
  },
  backbone: {
    color: primaryBackboneColor(primaryColor, mode),
    colorAlternate: backboneAlternateColor,
  },
  ruler: {color: foregroundColor},
  dividers: {color: mutedColor},
  annotation: {color: foregroundColor},
  legend: {
    backgroundColor: panelColor,
    defaultFontColor: foregroundColor,
  },
  captions: {
    backgroundColor: panelColor,
    fontColor: foregroundColor,
  },
  legendItems: {
    colors: normalizedLegendColors({
      cds: primaryColor,
      trna: palette[1],
      rrna: palette[2],
      'gc content': palette[3],
      'gc skew+': palette[4],
      'gc skew-': palette[5],
      ...legendColors,
    }),
    palette,
    // Reset item-specific font colors so the themed legend default is used.
    fontColor: null,
  },
});

const classicPalette = [
  '#1f78b4', '#33a02c', '#e31a1c', '#ff7f00', '#6a3d9a', '#b15928',
  '#a6cee3', '#b2df8a', '#fb9a99', '#fdbf6f', '#cab2d6', '#ffff99',
];

const modernPalette = [
  '#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f',
  '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#7f8c8d',
];

const vibrantPalette = [
  '#0088ff', '#ed007c', '#00a843', '#df9300', '#6746ff',
  '#ed6500', '#b620e0', '#009f98', '#eb274c', '#7d9e00',
];

// Petroff10: https://github.com/mpetroff/accessible-color-cycles
const colorblindPalette = [
  '#3f90da', '#ffa90e', '#bd1f01', '#94a4a2', '#832db6',
  '#a96b59', '#e76300', '#b9ac70', '#717581', '#92dadd',
];

// Adapted from the MIT-licensed Genome Artistry color schemes by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
const prokseeThemeSpecs = {
  arctic: {
    label: 'Arctic',
    description: 'Icy blues from pale sky to deep navy, with red accents on a cool blue gray background.',
    mode: 'light',
    background: '#f0f4f8',
    noHit: '#e4e8ec',
    highlight: '#d92d20',
    primary: '#0d4080',
    panel: '#dce6f0',
    foreground: '#111111',
    colors: ['#c9e4f7', '#7ec8e3', '#3a9fc8', '#1a6fa8', '#0d4080', '#07245c', '#020f2e'],
  },
  aurora: {
    label: 'Aurora',
    description: 'Emerald and mint greens with lavender and orange accents on a midnight blue background.',
    mode: 'dark',
    background: '#020810',
    noHit: '#161c23',
    highlight: '#ff8a00',
    primary: '#7ee8c4',
    panel: '#010608',
    foreground: '#ffffff',
    colors: ['#0d2e44', '#0d3347', '#005c4a', '#00875e', '#00c47e', '#7ee8c4', '#c084fc', '#f0e6ff'],
  },
  bioluminescence: {
    label: 'Bioluminescence',
    description: 'Glowing teal, turquoise, and pale mint with magenta accents on a deep navy background.',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    highlight: '#ff3bd4',
    primary: '#00bfa5',
    panel: '#010a10',
    foreground: '#ffffff',
    colors: ['#013825', '#024d30', '#00876a', '#00bfa5', '#39e8cc', '#a0ffee', '#e8fff9'],
  },
  blueprint: {
    label: 'Blueprint',
    description: 'Steel and sky blues fading to icy white, with orange accents on a dark navy background.',
    mode: 'dark',
    background: '#071724',
    noHit: '#1b2a36',
    highlight: '#ff7a00',
    primary: '#2185c5',
    panel: '#040e18',
    foreground: '#ffffff',
    colors: ['#1a4a6e', '#1e6699', '#2185c5', '#5ba8d9', '#9ed0f0', '#dff0fc'],
  },
  botanical: {
    label: 'Botanical',
    description: 'Leafy greens from pale sage to deep forest, with magenta accents on a greenish white background.',
    mode: 'light',
    background: '#f8faf5',
    noHit: '#eceee9',
    highlight: '#c026d3',
    primary: '#2d7025',
    panel: '#edf3e4',
    foreground: '#111111',
    colors: ['#d4e8be', '#a8d08a', '#72b357', '#48923a', '#2d7025', '#174f12', '#072e06'],
  },
  copper: {
    label: 'Copper',
    description: 'Warm browns, copper, and peach with cyan accents on a nearly black brown background.',
    mode: 'dark',
    background: '#120a00',
    noHit: '#251e14',
    highlight: '#00d9ff',
    primary: '#e8a96a',
    panel: '#0a0600',
    foreground: '#ffffff',
    colors: ['#4a2800', '#5c2e00', '#8b4513', '#b5651d', '#cd853f', '#e8a96a', '#ffd7a0'],
  },
  crystal: {
    label: 'Crystal',
    description: 'Sapphire and sky blues brightening to white, with orange accents on a nearly black navy background.',
    mode: 'dark',
    background: '#010510',
    noHit: '#151923',
    highlight: '#ff7a00',
    primary: '#55bbff',
    panel: '#010408',
    foreground: '#ffffff',
    colors: ['#0a1a55', '#1144aa', '#2288ee', '#55bbff', '#aaddff', '#ffffff'],
  },
  daylight: {
    label: 'Daylight',
    description: 'Powder blue through deep navy with burnt orange accents on a clean white background.',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    highlight: '#c2410c',
    primary: '#1558a0',
    panel: '#f0f4f8',
    foreground: '#111111',
    colors: ['#ccdff0', '#99c2e3', '#5ca0d3', '#2b7bbf', '#1558a0', '#0b3a7a', '#041e52'],
  },
  deep_crimson: {
    label: 'Deep Crimson',
    description: 'Rich burgundy, crimson, and bright pink with cyan accents on a nearly black burgundy background.',
    mode: 'dark',
    background: '#050002',
    noHit: '#191416',
    highlight: '#00e5ff',
    primary: '#ee1166',
    panel: '#08000a',
    foreground: '#ffffff',
    colors: ['#3d0018', '#2a0015', '#660030', '#bb0045', '#ee1166', '#ff88bb'],
  },
  deep_ocean: {
    label: 'Deep Ocean',
    description: 'Deep teal, vivid cyan, and icy blue with coral orange accents on a deep navy background.',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    highlight: '#ff5a36',
    primary: '#67e8f9',
    panel: '#010810',
    foreground: '#ffffff',
    colors: ['#0c3550', '#0d4f6e', '#0e7490', '#06b6d4', '#67e8f9', '#bfefff', '#f0faff'],
  },
  forest: {
    label: 'Forest',
    description: 'Deep woodland greens through pale mint, with magenta accents on a nearly black green background.',
    mode: 'dark',
    background: '#040a04',
    noHit: '#181e18',
    highlight: '#ff3bd4',
    primary: '#85d485',
    panel: '#020602',
    foreground: '#ffffff',
    colors: ['#122a12', '#1a3d1a', '#2d6a2d', '#3a8c3a', '#52b052', '#85d485', '#c8f0c8'],
  },
  glacier: {
    label: 'Glacier',
    description: 'Muted blue grays and deep teal with red accents on a pale blue gray background.',
    mode: 'light',
    background: '#edf3f6',
    noHit: '#e1e7ea',
    highlight: '#d92d20',
    primary: '#145c7a',
    panel: '#d8e8f0',
    foreground: '#111111',
    colors: ['#c8dce8', '#9dc4d8', '#5da0bd', '#2a7fa0', '#145c7a', '#063d54', '#001e2c'],
  },
  heatwave: {
    label: 'Heatwave',
    description: 'Dark reds, fiery orange, golden yellow, and white with cyan accents on a nearly black red background.',
    mode: 'dark',
    background: '#050000',
    noHit: '#191414',
    highlight: '#00d9ff',
    primary: '#ffcc00',
    panel: '#080000',
    foreground: '#ffffff',
    colors: ['#3d0a00', '#440000', '#880000', '#cc3300', '#ff6600', '#ffcc00', '#ffffff'],
  },
  infrared: {
    label: 'Infrared',
    description: 'Deep purple, vivid magenta, and pale pink with lime green accents on a nearly black purple background.',
    mode: 'dark',
    background: '#08000c',
    noHit: '#1c141f',
    highlight: '#7dff3a',
    primary: '#cc00aa',
    panel: '#050008',
    foreground: '#ffffff',
    colors: ['#3d0050', '#6b0070', '#9b0090', '#cc00aa', '#ff4dc4', '#ffccf0'],
  },
  ink: {
    label: 'Ink',
    description: 'Lavender grays and deep indigo with burnt orange accents on a white background.',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    highlight: '#c2410c',
    primary: '#2a2a6e',
    panel: '#f4f4f8',
    foreground: '#111111',
    colors: ['#d8d8e8', '#a8a8cc', '#7070aa', '#484888', '#2a2a6e', '#141450', '#050520'],
  },
  iron_oxide: {
    label: 'Iron Oxide',
    description: 'Rust browns, burnt orange, amber, and pale gold with cyan accents on a nearly black brown background.',
    mode: 'dark',
    background: '#0e0800',
    noHit: '#211c14',
    highlight: '#00d9ff',
    primary: '#f5a623',
    panel: '#080500',
    foreground: '#ffffff',
    colors: ['#442200', '#5c2800', '#8b3a00', '#c45200', '#e87020', '#f5a623', '#fde68a'],
  },
  lava_flow: {
    label: 'Lava Flow',
    description: 'Dark reds, molten orange, and lemon yellow with cyan accents on a nearly black red background.',
    mode: 'dark',
    background: '#080000',
    noHit: '#1c1414',
    highlight: '#00d9ff',
    primary: '#ff8c00',
    panel: '#050000',
    foreground: '#ffffff',
    colors: ['#3d0800', '#5c0a00', '#991400', '#cc2200', '#ff4500', '#ff8c00', '#fff176'],
  },
  magma_ocean: {
    label: 'Magma Ocean',
    description: 'Deep purple, crimson, orange, and bright yellow with cyan accents on a charcoal background.',
    mode: 'dark',
    background: '#0b0b0f',
    noHit: '#1f1f22',
    highlight: '#00e5ff',
    primary: '#e05c2a',
    panel: '#080810',
    foreground: '#ffffff',
    colors: ['#2e1050', '#4a1070', '#7b2d8b', '#c0392b', '#e05c2a', '#f39c12', '#f9f871'],
  },
  neon_cyber: {
    label: 'Neon Cyber',
    description: 'Electric purple, cyan, neon green, and white with orange accents on a nearly black background.',
    mode: 'dark',
    background: '#020304',
    noHit: '#161718',
    highlight: '#ff7a00',
    primary: '#39ff14',
    panel: '#010203',
    foreground: '#ffffff',
    colors: ['#1a0050', '#4a0080', '#7b00d4', '#00e5ff', '#39ff14', '#ffffff'],
  },
  obsidian: {
    label: 'Obsidian',
    description: 'Muted slate violet, lavender gray, and silver with amber accents on a dark charcoal background.',
    mode: 'dark',
    background: '#08080a',
    noHit: '#1c1c1e',
    highlight: '#ffb000',
    primary: '#b0b0cc',
    panel: '#050507',
    foreground: '#ffffff',
    colors: ['#222236', '#2a2a3d', '#3d3d5c', '#5c5c80', '#8080a8', '#b0b0cc', '#e8e8f0'],
  },
  quantum: {
    label: 'Quantum',
    description: 'Midnight and electric blues paired with amber and yellow, plus magenta accents on a nearly black navy background.',
    mode: 'dark',
    background: '#000510',
    noHit: '#141923',
    highlight: '#ff3bd4',
    primary: '#00aaff',
    panel: '#000408',
    foreground: '#ffffff',
    colors: ['#002055', '#001166', '#0044cc', '#00aaff', '#ffaa00', '#ffdd44'],
  },
  radiant_ocean: {
    label: 'Radiant Ocean',
    description: 'Vivid reds and oranges paired with royal and deep blues, plus lime green accents on a midnight blue background.',
    mode: 'dark',
    background: '#03030f',
    noHit: '#171722',
    highlight: '#5cff3b',
    primary: '#ff7700',
    panel: '#02020c',
    foreground: '#ffffff',
    colors: ['#bb1100', '#ff3300', '#ff7700', '#0044cc', '#0011aa'],
  },
  sepia: {
    label: 'Sepia',
    description: 'Tan, warm brown, and dark chocolate with blue accents on a parchment background.',
    mode: 'light',
    background: '#f3eadb',
    noHit: '#e7ded0',
    highlight: '#0057b8',
    primary: '#5c2e0a',
    panel: '#e8dbc8',
    foreground: '#111111',
    colors: ['#d4c4a8', '#b8956a', '#96683a', '#7a4820', '#5c2e0a', '#3d1a00', '#1a0800'],
  },
  solar_flare: {
    label: 'Solar Flare',
    description: 'Deep browns, glowing orange, golden yellow, and white with cyan accents on a nearly black brown background.',
    mode: 'dark',
    background: '#060200',
    noHit: '#1a1614',
    highlight: '#00d9ff',
    primary: '#f5b800',
    panel: '#030100',
    foreground: '#ffffff',
    colors: ['#3a1400', '#4a1a00', '#7a2e00', '#b05000', '#e07800', '#f5b800', '#fff176', '#ffffff'],
  },
  supernova: {
    label: 'Supernova',
    description: 'Deep violet, magenta, fiery red, orange, and white with cyan accents on a black background.',
    mode: 'dark',
    background: '#000000',
    noHit: '#141414',
    highlight: '#00e5ff',
    primary: '#ff3300',
    panel: '#050505',
    foreground: '#ffffff',
    colors: ['#200066', '#330088', '#aa0066', '#ff3300', '#ff9900', '#ffffff'],
  },
};

const prokseeThemes = Object.entries(prokseeThemeSpecs)
  .reduce((themes, [id, scheme]) => {
    // The source ramps run from low to high identity. For categorical
    // legend items, put the defining color first, then retain the complementary
    // highlight and reversed ramp. Core category colors are explicit in the
    // resulting theme; other categories use available colors from this palette.
    const palette = [
      scheme.primary,
      scheme.highlight,
      ...scheme.colors.slice().reverse().filter((color) => color !== scheme.primary),
    ];
    themes[id] = createTheme({
      id,
      name: scheme.label,
      description: scheme.description,
      mode: scheme.mode,
      backgroundColor: scheme.background,
      panelColor: scheme.panel,
      foregroundColor: scheme.foreground,
      mutedColor: scheme.noHit,
      primaryColor: scheme.primary,
      backboneAlternateColor: scheme.noHit,
      palette,
    });
    return themes;
  }, {});

/**
 * Built-in themes. These are ordinary theme objects and can be spread into a
 * custom theme when only a few values need to change.
 *
 * @type {Object<String, Object>}
 */
export const Themes = {
  classic: createTheme({
    id: 'classic',
    name: 'Classic',
    description: 'Traditional CGView colors on a white background.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#ffffff',
    foregroundColor: '#000000',
    mutedColor: '#808080',
    backboneAlternateColor: '#c8c8c8',
    palette: classicPalette,
    legendColors: {
      cds: '#000099',
      trna: '#990099',
      rrna: '#009935',
      'gc content': '#555555',
      'gc skew+': '#009900',
      'gc skew-': '#990099',
    },
  }),
  modern: createTheme({
    id: 'modern',
    name: 'Modern',
    description: 'A modern neutral map with a balanced categorical palette.',
    mode: 'light',
    backgroundColor: '#f8fafc',
    panelColor: '#ffffff',
    foregroundColor: '#172033',
    mutedColor: '#94a3b8',
    backboneAlternateColor: '#cbd5e1',
    palette: modernPalette,
  }),
  vibrant: createTheme({
    id: 'vibrant',
    name: 'Vibrant',
    description: 'Saturated blue, pink, green, amber, and violet feature colors on white.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#ffffff',
    foregroundColor: '#172033',
    mutedColor: '#6b7280',
    backboneAlternateColor: '#cbd5e1',
    palette: vibrantPalette,
  }),
  colorblind: createTheme({
    id: 'colorblind',
    name: 'Colorblind',
    description: 'Blue, amber, red, and purple with warm browns, cool grays, and pale cyan on white.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#f7f7f7',
    foregroundColor: '#000000',
    mutedColor: '#777777',
    backboneAlternateColor: '#bbbbbb',
    palette: colorblindPalette,
  }),
  ...prokseeThemes,
};

const appearanceModes = ['light', 'dark'];
const themeModes = ['default', ...appearanceModes];

const themeModeColors = {
  light: {
    background: '#ffffff',
    panel: '#f8fafc',
    foreground: '#172033',
    muted: '#64748b',
  },
  dark: {
    background: '#111827',
    panel: '#1f2937',
    foreground: '#f3f4f6',
    muted: '#94a3b8',
  },
};

const defaultThemeMode = (theme) => {
  if (theme.mode !== undefined) {
    if (!appearanceModes.includes(theme.mode)) {
      throw new ThemeDataError(`Unknown theme mode '${theme.mode}'. Available modes: ${appearanceModes.join(', ')}.`);
    }
    return theme.mode;
  }
  const background = theme.settings?.backgroundColor;
  if (!parsedColor(background)) {
    return undefined;
  }
  return contrastRatio(background, '#111111') >= contrastRatio(background, '#ffffff')
    ? 'light'
    : 'dark';
};

const displayableHclColor = (source, lightness) => {
  const hcl = d3Hcl(source);
  const hue = Number.isFinite(hcl.h) ? hcl.h : 0;
  const chroma = Number.isFinite(hcl.c) ? hcl.c : 0;

  for (let scale = 1; scale >= 0; scale -= 0.05) {
    const candidate = d3Hcl(hue, chroma * scale, lightness).rgb();
    if (candidate.displayable()) {
      return candidate.formatHex();
    }
  }
  return d3Hcl(0, 0, lightness).rgb().formatHex();
};

const colorForThemeMode = (value, mode, backgrounds, targetContrast = 3) => {
  const color = parsedColor(value);
  if (!color || minimumContrast(color, backgrounds) >= targetContrast) {
    return colorValue(value);
  }

  const withSourceOpacity = (adjustedColor) => (
    color.opacity === 1 ? adjustedColor : colorWithOpacity(adjustedColor, color.opacity)
  );

  const original = d3Hcl(color);
  const startingLightness = Number.isFinite(original.l) ? original.l : d3Lab(color).l;
  const direction = mode === 'light' ? -1 : 1;

  for (let step = 1; step <= 100; step++) {
    const lightness = Math.max(0, Math.min(100, startingLightness + (direction * step)));
    const candidate = displayableHclColor(color, lightness);
    if (minimumContrast(candidate, backgrounds) >= targetContrast) {
      return withSourceOpacity(candidate);
    }
    if (lightness === 0 || lightness === 100) {
      break;
    }
  }
  return withSourceOpacity(mode === 'light' ? '#000000' : '#ffffff');
};

/**
 * Return a theme adapted to a light or dark mode while preserving its
 * categorical hues. A `default` request, or a request matching the theme's
 * declared mode, preserves its source colors. Legacy center-line settings are
 * omitted from returned definitions; the input is not mutated. Themes without
 * mode metadata fall back to inference from their background color.
 * Backbone colors matching the primary blend are rederived from `primaryColor`;
 * explicit different colors retain normal contrast adaptation. Null or omitted
 * border colors retain automatic coloring from each element's fill.
 *
 * @param {Object} theme - Theme definition to adapt.
 * @param {'default'|'light'|'dark'} [mode='default'] - Requested mode.
 * @returns {Object} Original theme or a copy with legacy fields removed or colors adjusted.
 * @throws {Error} If the theme or mode value is invalid.
 * @example
 * const lightAurora = themeForMode(Themes.aurora, 'light');
 */
export const themeForMode = (theme, mode = 'default') => {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    throw new ThemeDataError('Theme must be an object.');
  }
  if (!themeModes.includes(mode)) {
    throw new ThemeDataError(`Unknown theme mode '${mode}'. Available modes: ${themeModes.join(', ')}.`);
  }
  theme = withoutCenterLine(theme);
  if (theme.primaryColor !== undefined && !parsedColor(theme.primaryColor)) {
    throw new ThemeDataError('Theme primaryColor must be a valid color.');
  }
  const sourceMode = defaultThemeMode(theme);
  if (mode === 'default' || sourceMode === mode) {
    return theme;
  }

  const modeColors = themeModeColors[mode];
  const backgrounds = [modeColors.background, modeColors.panel];
  const sourceMuted = theme.dividers?.color;
  const categoricalColor = (color) => colorForThemeMode(color, mode, backgrounds);
  const semanticColor = (color) => (
    sourceMuted !== undefined && colorKey(color) === colorKey(sourceMuted)
      ? modeColors.muted
      : categoricalColor(color)
  );
  const backboneSource = theme.backbone?.color
    ?? theme.settings?.borderColor
    ?? modeColors.muted;
  const sourceBlend = primaryBackboneColor(theme.primaryColor, sourceMode);
  // Copied presets may override the concrete backbone color.
  const backboneColor = (
    sourceBlend && colorKey(backboneSource) === colorKey(sourceBlend)
      ? primaryBackboneColor(theme.primaryColor, mode)
      : categoricalColor(backboneSource)
  );
  const dividers = {
    ...(theme.dividers || {}),
    color: modeColors.muted,
    ...(theme.dividers?.track && {
      track: {...theme.dividers.track, color: modeColors.muted},
    }),
    ...(theme.dividers?.slot && {
      slot: {...theme.dividers.slot, color: modeColors.muted},
    }),
  };
  const legendItems = theme.legendItems && {
    ...theme.legendItems,
    colors: Object.fromEntries(
      Object.entries(theme.legendItems.colors || {})
        .map(([name, color]) => [name, semanticColor(color)]),
    ),
    palette: uniqueColors(
      (Array.isArray(theme.legendItems.palette) ? theme.legendItems.palette : [])
        .map((color) => categoricalColor(color)),
    ),
  };

  if (legendItems && hasOwn(legendItems, 'fontColor') && legendItems.fontColor !== null) {
    legendItems.fontColor = modeColors.foreground;
  }

  return {
    ...theme,
    mode,
    settings: {
      ...(theme.settings || {}),
      backgroundColor: modeColors.background,
      borderColor: theme.settings?.borderColor == null ? null : categoricalColor(theme.settings.borderColor),
    },
    backbone: {
      ...(theme.backbone || {}),
      color: backboneColor,
      colorAlternate: modeColors.muted,
    },
    ruler: {...(theme.ruler || {}), color: modeColors.foreground},
    dividers,
    annotation: {...(theme.annotation || {}), color: modeColors.foreground},
    legend: {
      ...(theme.legend || {}),
      backgroundColor: modeColors.panel,
      defaultFontColor: modeColors.foreground,
    },
    captions: {
      ...(theme.captions || {}),
      backgroundColor: modeColors.panel,
      fontColor: modeColors.foreground,
    },
    ...(legendItems && {legendItems}),
  };
};

const stableHash = (name) => {
  let hash = 2166136261;
  for (let index = 0; index < name.length; index++) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const componentColorKeys = {
  settings: ['backgroundColor', 'borderColor'],
  backbone: ['color', 'colorAlternate'],
  ruler: ['color'],
  'dividers.track': ['color'],
  'dividers.slot': ['color'],
  annotation: ['color'],
  legend: ['backgroundColor', 'defaultFontColor'],
};

const sameColor = (first, second) => (
  first === second || (first != null && second != null && colorKey(first) === colorKey(second))
);

// JSON theme objects are unordered; palette and colorOrder arrays are ordered.
const sameThemeValue = (first, second) => {
  if (first === second) return true;
  if (!first || !second || typeof first !== 'object' || typeof second !== 'object'
    || Array.isArray(first) !== Array.isArray(second)) return false;
  if (Array.isArray(first) && first.length !== second.length) return false;
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length
    && keys.every(key => hasOwn(second, key) && sameThemeValue(first[key], second[key]));
};

/**
 * Per-viewer theme API installed as `cgv.theme` by the standard ThemePlugin.
 * Applying a theme updates the map's actual color properties and redraws by
 * default, so themed colors are included in JSON, SVG, and image exports.
 *
 * Built-in themes include `classic`, `modern`, `vibrant`, and `colorblind`, plus
 * 25 additional themes from the
 * Proksee Theme set:
 * `arctic`, `aurora`, `bioluminescence`, `blueprint`, `botanical`, `copper`,
 * `crystal`, `daylight`,
 * `deep_crimson`, `deep_ocean`, `forest`, `glacier`, `heatwave`, `infrared`,
 * `ink`, `iron_oxide`, `lava_flow`, `magma_ocean`, `neon_cyber`, `obsidian`,
 * `quantum`, `radiant_ocean`, `sepia`, `solar_flare`, and `supernova`.
 * Definitions are exported as {@link Themes}, which makes them convenient
 * bases for custom themes. New viewers start without a theme and omit theme
 * metadata when saved. Apply a preset explicitly to enable theme colors and
 * appearance modes. Applying a preset replaces custom RGB values; changing
 * light/dark mode preserves their sources. Both operations preserve each map
 * color's opacity.
 * Reapply `cgv.theme.definition` to reset the map's custom RGB values using its
 * own base theme. Applying a registered ID instead selects that preset.
 * Each definition has a stable `id` used for lookup, a human-readable `name`
 * used for display, and a `mode` describing its default light or dark
 * appearance. Built-in theme keys match their IDs.
 *
 * Omitted component colors inherit Classic, adapted to the definition's declared
 * mode. A custom palette or named-color map replaces its named legend defaults.
 * Supported color sections are `settings`,
 * `backbone`, `ruler`, `dividers`, `annotation`,
 * `legend`, `captions`, and `legendItems`.
 * `annotation.color` is applied only when the map already has an explicit
 * annotation color. An undefined annotation color remains undefined so labels
 * continue to use their feature colors.
 * Theme colors supply RGB only; any alpha in a theme color is ignored.
 * Opacity-only map edits do not customize the theme. Legend text can inherit
 * its default RGB while retaining individual `fontColorOpacity`.
 * Automatic legend assignments and custom foreground colors retain their
 * original color and authored appearance. Their derived shades use the final
 * backgrounds, including custom backgrounds, and refresh when those change.
 * Refreshing a derived shade preserves its source and the map color's opacity;
 * colors in their authored appearance remain exact.
 * `sequence.color` and `sequence.baseColors` are independent sequence settings,
 * unaffected by theme application, mode changes, or customization tracking.
 * Center-line settings are also independent of themes. Legacy `centerLine`
 * sections are ignored and omitted from resolved and saved definitions.
 * Detaching a theme preserves the current appearance and clears theme state.
 * Viewer color inversion detaches the active theme before changing colors.
 *
 * ### JSON Persistence
 * Active theme state is saved in the map's top-level `theme` section.
 * `definition` embeds the original theme, `appliedMode` records the selected
 * default (theme default), light, or dark mode, and `overrides` stores internal
 * bookkeeping for map-specific changes. Each edited color has one source
 * color and authored mode; editing in either mode replaces that source.
 * `legendAssignments` preserves automatic category colors independently of
 * custom colors. Caption overrides use positions in the saved captions array.
 * Rendered component colors remain in their normal JSON sections and are
 * authoritative when loading. RGB differences from saved theme state are
 * retained as custom colors; saved source alpha does not override map opacity.
 * Sequence palettes are saved in `sequence.baseColors`. Maps without a
 * `theme` section remain unassociated and retain their colors.
 * Loading a theme does not register it or replace existing presets. The active
 * definition can differ from a registered preset with the same ID. Use
 * {@link ThemeManager#matches|matches()} to select a matching preset in a UI;
 * otherwise display the map's own definition as a separate current option.
 * Invalid or unsupported theme metadata also leaves the map unthemed, with its
 * saved colors and opacity intact. A console warning and `theme-load-warning`
 * event report the failure; the event includes a user-facing `message` and the
 * original validation `error`. Saving that map omits the discarded metadata.
 * Center-line settings and color edits stay with the viewer and are not saved
 * or restored with map JSON.
 *
 * Semantic legend names are matched case-insensitively after normalizing
 * whitespace and separators. Numeric suffixes remain significant, so `CDS`
 * and `CDS-2` receive separate named or automatic colors. Map-specific overrides
 * use the full case-insensitive item name, preserving whitespace and separators
 * while treating `CDS` and `cds` as the same item identity.
 * `legendItems.colors` supplies authoritative named colors, and
 * `legendItems.palette` supplies seed colors for other categories. Built-in
 * themes name six core categories: CDS, tRNA, rRNA, GC content, and GC skew+/-.
 * Available seeds are assigned without replacement and expanded with contrasting
 * HCL colors when necessary. Only present categories reserve named colors.
 * Existing automatic assignments stay stable, even if a later named or custom
 * color coincides with them. Custom themes may opt into preferred palette
 * positions using `legendItems.colorOrder`; built-ins do not include this list.
 *
 * @example
 * // Apply a built-in theme.
 * cgv.theme.apply('vibrant');
 *
 * // Adapt a theme to a publication-friendly light mode.
 * cgv.theme.apply('aurora', {mode: 'light'});
 * cgv.theme.setMode('dark');
 *
 * // Reset custom colors by applying the preset again.
 * cgv.theme.apply('aurora');
 *
 * @example
 * // Apply a custom theme directly.
 * cgv.theme.apply({
 *   id: 'ocean',
 *   name: 'Ocean',
 *   mode: 'light',
 *   settings: {
 *     backgroundColor: '#eef8ff',
 *     borderColor: '#003049'
 *   },
 *   legend: {
 *     backgroundColor: '#ffffff',
 *     defaultFontColor: '#003049'
 *   },
 *   legendItems: {
 *     colors: {
 *       cds: '#005f73',
 *       trna: '#ee9b00',
 *       'gc skew+': '#0a9396',
 *       'gc skew-': '#ca6702'
 *     },
 *     palette: ['#94d2bd', '#e9d8a6', '#bb3e03']
 *   }
 * });
 *
 * @example
 * // Register a custom theme and later apply it by ID.
 * cgv.theme.register('ocean', myOceanTheme);
 * cgv.theme.apply('ocean');
 */
export class ThemeManager {

  /**
   * Create a theme manager for a Viewer.
   * @param {Viewer} viewer - Viewer whose colors will be managed.
   */
  constructor(viewer) {
    this.viewer = viewer;
    this._themes = Object.assign(Object.create(null), Themes);
    this._currentDefinition = undefined;
    this._currentTheme = undefined;
    this._currentId = undefined;
    this._currentMode = undefined;
    this._legendColorState = undefined;
    this._legendItemNames = new Map();
    this._colorState = new Map();
    this._legendAssignments = new Map();
    this._suppressOverrideTracking = 0;

    viewer.on(`cgv-json-load.${pluginID}`, () => {
      this._clearCurrentTheme();
    });
    viewer.on(`cgv-json-loaded.${pluginID}`, (data) => {
      this._loadTheme(data?.theme);
    });
    viewer.on(`legendItems-add.${pluginID}`, (items) => {
      this._handleLegendItemsAdded(items);
    });
    viewer.on(`legendItems-update.${pluginID}`, (event) => {
      this._handleLegendItemsUpdated(event);
    });
    viewer.on(`legendItems-remove.${pluginID}`, (items) => {
      this._handleLegendItemsRemoved(items);
    });
    viewer.on(`captions-add.${pluginID}`, (captions) => {
      this._handleCaptionsAdded(captions);
    });
    viewer.on(`dividers-update.${pluginID}`, ({mirrored}) => {
      if (!this._currentTheme?.dividers || this.viewer.loading || this._suppressOverrideTracking) {
        return;
      }
      // Capture edits and inherit the shared source before applying theme colors.
      const modified = this._syncColorEdits();
      // Linking retains the selected divider's color. Only separating dividers
      // needs their distinct theme colors, followed by any custom overrides.
      if (!mirrored) {
        this._withInternalUpdates(() => {
          this._applyDividers(this._currentTheme.dividers);
          this._applyColorOverrides([viewer.dividers.track, viewer.dividers.slot]);
          this._rememberColors();
        });
      }
      if (modified) this._notifyTheme({modified: true});
    });
    viewer.on(`captions-remove.${pluginID}`, () => {
      this._syncColorEdits();
      this._notifyTheme({modified: true});
    });
    const colorEvents = [
      'settings-update', 'backbone-update', 'ruler-update', 'divider-update',
      'annotation-update', 'legend-update', 'captions-update',
    ];
    colorEvents.forEach((event) => viewer.on(`${event}.${pluginID}`, () => {
      if (this._syncColorEdits()) {
        this._notifyTheme({modified: true});
      }
    }));
  }

  /** @returns {Array<String>} IDs of registered presets; loading a map does not add IDs. */
  get ids() {
    return Object.keys(this._themes);
  }

  /** @returns {Object<String, Object>} Shallow copy of registered themes. */
  get themes() {
    return {...this._themes};
  }

  /** @returns {Object|undefined} Currently applied theme. */
  get current() {
    return this._currentTheme;
  }

  /** @returns {Object|undefined} Active map's base definition, independent of registered presets. */
  get definition() {
    return this._currentDefinition;
  }

  /** @returns {String|undefined} ID of the currently applied theme. */
  get currentId() {
    return this._currentId;
  }

  /** @returns {'default'|'light'|'dark'|undefined} Mode used by the current theme. */
  get currentMode() {
    return this._currentMode;
  }

  /** @returns {Boolean} Whether the active map has theme-specific overrides. */
  get customized() {
    this._syncColorEdits();
    return Array.from(this._colorState.values()).some(({overrides}) => Object.keys(overrides).length);
  }

  /** @returns {Object} Copy of the active map's persistent theme overrides. */
  get overrides() {
    this._syncColorEdits();
    return this._serializeOverrides();
  }

  /**
   * Compare the active base definition with a registered preset or theme object.
   * Resolves omitted colors using the same defaults as apply() and ignores
   * object key order. The selected appearance mode and map-specific overrides
   * do not affect the comparison. Does not change the viewer or registry.
   *
   * @param {String|Object} themeOrId - Registered ID or custom definition.
   * @returns {Boolean} Whether the base definitions match; false for an unknown
   *   ID or when the map has no active theme.
   * @example
   * // An embedded Modern definition may differ from the registered preset.
   * const selectModernPreset = cgv.theme.matches('modern');
   */
  matches(themeOrId) {
    if (!this._currentDefinition
      || (typeof themeOrId === 'string' && !hasOwn(this._themes, themeOrId))) {
      return false;
    }
    const definition = this._materializeThemeDefinition(this._resolveTheme(themeOrId));
    return sameThemeValue(copyThemeValue(this._currentDefinition), copyThemeValue(definition));
  }

  /**
   * Register a custom theme for later use by ID.
   *
   * @param {String} id - Unique stable theme ID.
   * @param {Object} theme - Theme definition.
   * @param {Object} [options] - Registration options.
   * @param {Boolean} [options.overwrite=false] - Replace an existing theme.
   * @returns {ThemeManager} This manager for chaining.
   * @example
   * cgv.theme.register('ocean', {
   *   name: 'Ocean',
   *   mode: 'light',
   *   settings: {backgroundColor: '#eef8ff'}
   * });
   * cgv.theme.apply('ocean');
   */
  register(id, theme, {overwrite = false} = {}) {
    if (typeof id !== 'string' || !id.trim()) {
      throw new Error('Theme ID must be a non-empty string.');
    }
    if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
      throw new Error('Theme definition must be an object.');
    }
    const themeId = id.trim();
    if (hasOwn(this._themes, themeId) && !overwrite) {
      throw new Error(`Theme ID '${themeId}' is already registered.`);
    }
    const displayName = typeof theme.name === 'string' && theme.name.trim()
      ? theme.name.trim()
      : themeId;
    this._themes[themeId] = {...withoutCenterLine(theme), id: themeId, name: displayName};
    return this;
  }

  /**
   * Apply a registered theme ID or a custom theme object and redraw the map.
   * Theme sections are optional. Supported sections are settings, backbone,
   * ruler, dividers, annotation, legend, captions, and
   * legendItems. `legendItems.colors` maps normalized names to authoritative
   * colors, and `legendItems.palette` supplies seeds for deterministic automatic
   * colors. Custom themes may optionally use `legendItems.colorOrder` for
   * preferred palette positions. Omitted component colors inherit Classic,
   * adapted to the declared mode. Supplying a palette or named-color map starts
   * a separate legend color policy without inheriting Classic's named colors.
   * Partial presets are independent of the map's editing history.
   * Applying a theme replaces the base definition and clears
   * current RGB overrides while preserving map opacity. Use {@link ThemeManager#setMode|setMode()} to change
   * modes while preserving overrides.
   * Reapply `cgv.theme.definition` to reset the active map's custom colors;
   * applying its ID selects the registered preset, which may differ or be absent.
   *
   * @param {String|Object} themeOrId - Registered ID or custom definition.
   * @param {Object} [options] - Application options.
   * @param {Boolean} [options.draw=true] - Redraw after updating colors.
   * @param {'default'|'light'|'dark'} [options.mode] - Appearance mode; defaults
   *   to the selected mode, or default when no theme is active. Default uses the
   *   theme's declared or inferred mode.
   * @param {Object} [options.overrides] - Authored color sources in the format
   *   returned by toJSON(). Captions use destination indices and legend swatches
   *   use full, lowercase names. Replaces existing overrides.
   * @param {Object} [options.legendAssignments] - Automatic color sources keyed
   *   by normalized legend name, as returned by toJSON(). Unmatched names are ignored.
   * @returns {Object} Applied theme definition.
   * @example
   * cgv.theme.apply({
   *   id: 'ocean',
   *   name: 'Ocean',
   *   mode: 'light',
   *   settings: {backgroundColor: '#eef8ff'},
   *   legendItems: {
   *     colors: {cds: '#005f73', trna: '#ee9b00'},
   *     palette: ['#0a9396', '#ca6702']
   *   }
   * });
   */
  apply(themeOrId, {draw = true, mode = this._currentMode || 'default', overrides, legendAssignments = {}} = {}) {
    const requestedTheme = this._resolveTheme(themeOrId);
    this._validateThemeDefinition(requestedTheme);
    const definition = this._materializeThemeDefinition(requestedTheme);
    const theme = themeForMode(definition, mode);
    // Validate every supplied source before replacing the active design.
    const restoredOverrides = this._validatedOverrides(overrides);
    const restoredAssignments = this._validatedLegendAssignments(legendAssignments);

    this._currentDefinition = definition;
    this._currentTheme = theme;
    this._currentId = typeof themeOrId === 'string' ? themeOrId : definition.id;
    this._currentMode = mode;
    this._colorState = new Map();
    restoredOverrides.forEach(({record, key, source}) => {
      this._stateFor(record).overrides[key] = source;
    });
    this._legendAssignments = restoredAssignments;
    this._pruneLegendAssignments();
    this._resetLegendColorState();
    this.viewer.batchUpdates(() => {
      this._withInternalUpdates(() => {
        this._applyTheme(theme);
        this._rememberColors();
      });
      this._rememberLegendItemNames();
      this._notifyTheme();
    }, {draw});
    return theme;
  }

  /**
   * Remove the active theme while preserving all current colors and opacity.
   * Clears theme overrides and automatic assignments, emits theme-update, and
   * leaves the map unthemed when saved. Does not redraw or restore a preset.
   * Calling this on an unthemed map has no effect.
   *
   * @returns {ThemeManager} This manager for chaining.
   * @example
   * cgv.theme.detach();
   */
  detach() {
    if (this._currentDefinition) {
      this._clearCurrentTheme();
      this._notifyTheme();
    }
    return this;
  }

  /**
   * Change the active theme's appearance mode without replacing its original
   * definition or clearing map-specific overrides.
   *
   * @param {'default'|'light'|'dark'} mode - Appearance mode to apply.
   * @param {Object} [options] - Mode options.
   * @param {Boolean} [options.draw=true] - Redraw after updating colors.
   * @returns {Object} Mode-resolved active theme.
   * @throws {Error} If no theme is active or the mode is invalid.
   * @example
   * cgv.theme.setMode('dark');
   */
  setMode(mode, {draw = true} = {}) {
    if (!this._currentDefinition) {
      throw new Error('No active theme is available for a mode change.');
    }
    const theme = themeForMode(this._currentDefinition, mode);
    const modified = this._syncColorEdits();
    if (mode === this._currentMode) {
      if (modified) this._notifyTheme({modified: true});
      if (draw) this.viewer.draw();
      return this._currentTheme;
    }
    this._currentTheme = theme;
    this._currentMode = mode;
    this._resetLegendColorState();
    this.viewer.batchUpdates(() => {
      this._withInternalUpdates(() => {
        this._applyTheme(theme);
        this._rememberColors();
      });
      this._rememberLegendItemNames();
      this._notifyTheme();
    }, {draw});
    return theme;
  }

  /**
   * Toggle the active theme between light and dark, preserving its original
   * definition, custom color sources, and map opacity. From default mode,
   * switches to the opposite of the theme's declared or inferred appearance.
   * Emits theme-update and redraws unless drawing is disabled.
   *
   * @param {Object} [options] - Mode options.
   * @param {Boolean} [options.draw=true] - Redraw after updating colors.
   * @returns {Object} Mode-resolved active theme.
   * @throws {Error} If no theme is active.
   * @example
   * cgv.theme.toggleMode();
   */
  toggleMode({draw = true} = {}) {
    const mode = this._currentAppearanceMode() === 'dark' ? 'light' : 'dark';
    return this.setMode(mode, {draw});
  }

  /**
   * Return JSON-safe metadata for the active theme and map overrides.
   * Concrete rendered colors remain serialized by their owning components.
   *
   * @returns {Object|undefined} Theme metadata, or undefined for an
   *   unthemed map.
   */
  toJSON() {
    if (!this._currentDefinition) {
      return undefined;
    }
    this._syncColorEdits();
    return {
      schemaVersion: themeSchemaVersion,
      appliedMode: this._currentMode,
      definition: copyThemeValue(this._currentDefinition),
      overrides: this._serializeOverrides(),
      ...(this._legendAssignments.size && {
        legendAssignments: Object.fromEntries(Array.from(this._legendAssignments)
          .sort(([first], [second]) => first.localeCompare(second))
          .map(([name, source]) => [name, {...source}])),
      }),
    };
  }

  _notifyTheme(extra = {}) {
    this.viewer.trigger('theme-update', {
      theme: this._currentTheme,
      id: this._currentId,
      mode: this._currentMode,
      ...extra,
    });
  }

  /** Remove event handlers owned by the manager. */
  destroy() {
    this.viewer.off(`.${pluginID}`);
  }

  _clearCurrentTheme() {
    this._currentDefinition = undefined;
    this._currentTheme = undefined;
    this._currentId = undefined;
    this._currentMode = undefined;
    this._colorState = new Map();
    this._legendAssignments = new Map();
    this._legendItemNames.clear();
    this._resetLegendColorState();
  }

  _loadTheme(data) {
    if (data === undefined) {
      return;
    }
    try {
      this._attachTheme(data);
    } catch (error) {
      if (!(error instanceof ThemeDataError)) {
        throw error;
      }
      // Validation may have restored some sources, but never concrete colors.
      this._clearCurrentTheme();
      const message = 'Map opened, but its theme could not be restored.';
      console.warn(`[CGView] ${message}`, error);
      this._notifyTheme({loaded: true});
      this.viewer.trigger('theme-load-warning', {message, error});
    }
  }

  _attachTheme(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ThemeDataError('Theme metadata must be an object.');
    }
    if (data.schemaVersion !== themeSchemaVersion) {
      throw new ThemeDataError(
        `Unknown theme schema version '${data.schemaVersion}'. Expected ${themeSchemaVersion}.`,
      );
    }
    if (!data.definition || typeof data.definition !== 'object' || Array.isArray(data.definition)) {
      throw new ThemeDataError('Theme metadata must include a definition object.');
    }

    const requestedDefinition = copyThemeValue(data.definition);
    this._validateThemeDefinition(requestedDefinition);
    const definition = this._materializeThemeDefinition(this._resolveTheme(requestedDefinition));
    const mode = data.appliedMode ?? 'default';
    const theme = themeForMode(definition, mode);
    this._currentDefinition = definition;
    this._currentTheme = theme;
    this._currentId = definition.id;
    this._currentMode = mode;
    this._deserializeOverrides(data.overrides);
    this._resetLegendColorState();
    this._loadLegendAssignments(data.legendAssignments);
    this._pruneLegendAssignments();
    this._rememberLegendItemNames();
    this._reconcileColors();
    this._rememberColors();

    this._notifyTheme({loaded: true});
  }

  // Validate saved colors before mode conversion and reconciliation can use them.
  // Unknown properties and independent color settings remain ignored.
  _validateThemeDefinition(definition) {
    const validateColor = (value, path, nullable = false) => {
      if (!(nullable && value === null) && (typeof value !== 'string' || !parsedColor(value))) {
        throw new ThemeDataError(`Theme ${path} must be a valid color${nullable ? ' or null' : ''}.`);
      }
    };
    if (definition.primaryColor !== undefined) {
      validateColor(definition.primaryColor, 'primaryColor');
    }
    const sections = {
      ...componentColorKeys,
      dividers: ['color'],
      captions: ['backgroundColor', 'fontColor'],
      legendItems: ['fontColor'],
    };
    Object.entries(sections).forEach(([path, keys]) => {
      const section = path.split('.').reduce((value, key) => value?.[key], definition);
      if (section === undefined) {
        return;
      }
      if (!section || typeof section !== 'object' || Array.isArray(section)) {
        throw new ThemeDataError(`Theme ${path} must be an object.`);
      }
      keys.forEach((key) => {
        if (section[key] !== undefined) {
          const nullable = path === 'annotation' || (path === 'legendItems' && key === 'fontColor')
            || (path === 'settings' && key === 'borderColor');
          validateColor(section[key], `${path}.${key}`, nullable);
        }
      });
    });
    const {colors, palette, colorOrder} = definition.legendItems || {};
    if (colors !== undefined) {
      if (!colors || typeof colors !== 'object' || Array.isArray(colors)) {
        throw new ThemeDataError('Theme legendItems.colors must be an object.');
      }
      Object.entries(colors).forEach(([name, value]) => {
        validateColor(value, `legendItems.colors.${name}`, true);
      });
    }
    if (palette !== undefined) {
      if (!Array.isArray(palette)) {
        throw new ThemeDataError('Theme legendItems.palette must be an array.');
      }
      palette.forEach((value, index) => validateColor(value, `legendItems.palette.${index}`));
    }
    if (colorOrder !== undefined && (!Array.isArray(colorOrder)
      || colorOrder.some(name => typeof name !== 'string'))) {
      throw new ThemeDataError('Theme legendItems.colorOrder must be an array of names.');
    }
  }

  // Records are identified by object during editing. JSON uses their current
  // collection position (captions) or unique full name (legend items).
  _colorEntries() {
    const entries = Object.entries(componentColorKeys).map(([name, keys]) => {
      const path = name.split('.');
      return {path, keys, record: path.reduce((value, key) => value[key], this.viewer)};
    });
    this.viewer.captions().forEach((record, index) => {
      entries.push({record, path: ['captions', String(index)], keys: ['backgroundColor', 'fontColor']});
    });
    this.viewer.legend.items().forEach((record) => {
      entries.push({record, path: ['legendItems', legendItemNameKey(record.name)], keys: ['swatchColor', 'fontColor']});
    });
    return entries;
  }

  _recordColor(record, key) {
    if (key === 'fontColor' && record.usingDefaultFontColor) {
      return null;
    }
    return colorValue(record[key]) ?? null;
  }

  _stateFor(record) {
    if (!this._colorState.has(record)) {
      // Unmirroring dividers creates a copy. Carry its source colors forward
      // before comparing subsequent edits with the copied appearance.
      const otherDivider = record === this.viewer.dividers.track
        ? this.viewer.dividers.slot : this.viewer.dividers.track;
      const inherited = record.toString() === 'Divider'
        ? this._colorState.get(otherDivider) : undefined;
      this._colorState.set(record, {
        rendered: {...inherited?.rendered},
        overrides: {...inherited?.overrides},
      });
    }
    return this._colorState.get(record);
  }

  _setColorOverride(record, key, color, entry) {
    const state = this._stateFor(record);
    const target = entry || this._colorEntries().find((candidate) => candidate.record === record);
    const base = this._baseRecordColor(target, key);
    if (this._sameRecordColor(color, base, record, key)) {
      delete state.overrides[key];
      this._restoreFontInheritance(record, key, base);
    } else {
      state.overrides[key] = {color, authoredMode: this._currentAppearanceMode()};
    }
  }

  _sameRecordColor(first, second, record, key) {
    if (key === 'fontColor' && record.toString() === 'LegendItem') {
      const inherited = colorValue(record.legend.defaultFontColor);
      first = first ?? inherited;
      second = second ?? inherited;
    }
    return sameColor(first, second);
  }

  _restoreFontInheritance(record, key, base) {
    if (key === 'fontColor' && record.toString() === 'LegendItem'
      && base === null && !record.usingDefaultFontColor) {
      this._withInternalUpdates(() => record.update(this._colorAttributes(record, {fontColor: null})));
    }
  }

  _rememberColors() {
    const records = new Set();
    this._colorEntries().forEach(({record, keys}) => {
      records.add(record);
      const state = this._stateFor(record);
      keys.forEach((key) => { state.rendered[key] = this._recordColor(record, key); });
    });
    this._colorState.forEach((state, record) => {
      if (!records.has(record)) {
        this._colorState.delete(record);
      }
    });
  }

  // Comparing with the last rendered values also catches direct property and
  // Color object edits, without changing the public setters of every component.
  _syncColorEdits() {
    if (!this._currentTheme || this._suppressOverrideTracking || this.viewer.loading) {
      return false;
    }
    let changed = false;
    const changedBackgrounds = new Set();
    this._colorEntries().forEach((entry) => {
      const {record, keys, path} = entry;
      let state = this._colorState.get(record);
      if (!state && !['captions', 'legendItems'].includes(path[0])) {
        state = this._stateFor(record);
        keys.forEach((key) => {
          if (!hasOwn(state.rendered, key)) {
            state.rendered[key] = this._baseRecordColor(entry, key);
          }
        });
      }
      if (!state) {
        return;
      }
      keys.forEach((key) => {
        const value = this._recordColor(record, key);
        if (hasOwn(state.rendered, key) && !sameColor(value, state.rendered[key])) {
          this._setColorOverride(record, key, value, entry);
          state.rendered[key] = this._recordColor(record, key);
          if (key === 'backgroundColor') changedBackgrounds.add(record);
          changed = true;
        }
      });
    });
    // Capture every user edit before updating dependent colors. In particular,
    // simultaneous background and foreground edits must retain the new source.
    if (changedBackgrounds.size) {
      this.viewer.batchUpdates(() => {
        this._withInternalUpdates(() => this._refreshDerivedColors(changedBackgrounds));
      }, {draw: false});
    }
    this._rememberColors();
    return changed;
  }

  _refreshDerivedColors(changedBackgrounds) {
    const mapChanged = changedBackgrounds.has(this.viewer.settings);
    const legendChanged = changedBackgrounds.has(this.viewer.legend);
    if (mapChanged || legendChanged) {
      this._resetLegendColorState();
      this._prepareLegendAssignments(this._currentTheme.legendItems);
    }
    const mode = this._currentAppearanceMode();
    this._colorEntries().forEach(({record, keys, path}) => {
      const affected = mapChanged || changedBackgrounds.has(record)
        || (legendChanged && path[0] === 'legendItems');
      if (!affected) return;
      const overrides = this._colorState.get(record)?.overrides || {};
      keys.forEach((key) => {
        if (key === 'backgroundColor') return;
        const override = overrides[key];
        const source = override || (path[0] === 'legendItems' && key === 'swatchColor'
          && this._legendAssignments.get(normalizeLegendName(record.name)));
        // The authored appearance stays exact. Only derived shades depend on
        // changing backgrounds, and refreshing them never replaces the source.
        if (!source || source.color === null || source.authoredMode === mode) return;
        const value = override
          ? this._resolveColorSource(source, record, key) : this._legendColor(record.name);
        if (!this._sameRecordColor(this._recordColor(record, key), value, record, key)) {
          record.update(this._colorAttributes(record, {[key]: value}));
        }
      });
    });
  }

  _resolveColorSource(source, record, key = 'swatchColor') {
    const mode = this._currentAppearanceMode();
    if (source.color === null || source.authoredMode === mode) {
      return source.color;
    }
    if (key === 'backgroundColor') {
      const background = record === this.viewer.settings
        ? themeModeColors[mode].background : themeModeColors[mode].panel;
      return colorWithOpacity(background, parsedColor(source.color).opacity);
    }
    const backgrounds = [colorValue(this.viewer.settings.backgroundColor)];
    if (record?.toString() === 'Caption') {
      backgrounds.push(colorValue(record.backgroundColor));
    } else if (record === this.viewer.legend || record?.toString() === 'LegendItem' || !record) {
      backgrounds.push(colorValue(this.viewer.legend.backgroundColor));
    }
    return colorForThemeMode(source.color, mode, backgrounds);
  }

  _applyColorOverrides(records) {
    const selected = records && new Set(records);
    const visited = new Set();
    this._colorEntries().forEach(({record, keys}) => {
      if (visited.has(record) || (selected && !selected.has(record))) {
        return;
      }
      visited.add(record);
      const overrides = this._colorState.get(record)?.overrides || {};
      // Apply the background first, so foreground contrast uses the new panel.
      keys.forEach((key) => {
        if (hasOwn(overrides, key)) {
          const value = this._resolveColorSource(overrides[key], record, key);
          record.update(this._colorAttributes(record, {[key]: value}));
        }
      });
    });
  }

  _baseRecordColor({record, path}, key) {
    let value;
    if (path[0] === 'legendItems') {
      value = key === 'swatchColor'
        ? this._legendColor(record.name) : this._currentTheme.legendItems?.fontColor;
    } else if (path[0] === 'captions') {
      value = this._currentTheme.captions?.[key];
    } else if (path[0] === 'dividers') {
      const dividers = this._currentTheme.dividers;
      value = this.viewer.dividers.dividersMirrored
        ? (dividers?.slot?.[key] ?? dividers?.color ?? dividers?.track?.[key])
        : (dividers?.[path[1]]?.[key] ?? dividers?.[key]);
    } else {
      value = this._currentTheme[path[0]]?.[key];
    }
    if (record === this.viewer.annotation && record.color === undefined) {
      return null;
    }
    return colorValue(value) ?? null;
  }

  _reconcileColors() {
    this._prepareLegendAssignments(this._currentTheme.legendItems);
    this._colorEntries().forEach((entry) => {
      const {record, keys} = entry;
      keys.forEach((key) => {
        const source = this._colorState.get(record)?.overrides[key];
        const expected = source
          ? this._resolveColorSource(source, record, key) : this._baseRecordColor(entry, key);
        const actual = this._recordColor(record, key);
        if (!this._sameRecordColor(actual, expected, record, key)) {
          this._setColorOverride(record, key, actual, entry);
        } else if (!source) {
          this._restoreFontInheritance(record, key, expected);
        }
      });
    });
  }

  _serializeOverrides() {
    const serialized = {legendItems: Object.create(null)};
    this._colorEntries().forEach(({record, path}) => {
      const values = this._colorState.get(record)?.overrides || {};
      if (!Object.keys(values).length) {
        return;
      }
      const target = path.reduce((object, key) => {
        if (!hasOwn(object, key)) {
          object[key] = Object.create(null);
        }
        return object[key];
      }, serialized);
      Object.entries(values).forEach(([key, value]) => {
        if (path[0] === 'legendItems' && key === 'swatchColor') {
          // Retain the original legend swatch schema for existing map files.
          Object.assign(target, value);
        } else {
          target[key] = {...value};
        }
      });
    });
    return serialized;
  }

  _validatedColorSource(source, {nullable = false} = {}) {
    if (!source || typeof source !== 'object' || Array.isArray(source)
      || (!(nullable && source.color === null)
        && (typeof source.color !== 'string' || !parsedColor(source.color)))
      || !appearanceModes.includes(source.authoredMode)) {
      throw new ThemeDataError('Theme color sources require a valid color and light or dark authoredMode.');
    }
    return {color: colorValue(source.color), authoredMode: source.authoredMode};
  }

  _deserializeOverrides(overrides = {}) {
    this._validatedOverrides(overrides).forEach(({record, key, source}) => {
      this._stateFor(record).overrides[key] = source;
    });
  }

  _validatedOverrides(overrides = {}) {
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new ThemeDataError('Theme overrides must be an object.');
    }
    const restored = [];
    this._colorEntries().forEach(({record, path, keys}) => {
      const values = path.reduce((object, key) => {
        if (object === undefined) {
          return undefined;
        }
        if (!object || typeof object !== 'object' || Array.isArray(object)) {
          throw new ThemeDataError('Theme color overrides must be objects.');
        }
        return hasOwn(object, key) ? object[key] : undefined;
      }, overrides);
      if (values === undefined) {
        return;
      }
      if (!values || typeof values !== 'object' || Array.isArray(values)) {
        throw new ThemeDataError('Theme color overrides must be objects.');
      }
      keys.forEach((key) => {
        const source = path[0] === 'legendItems' && key === 'swatchColor'
          ? (hasOwn(values, 'color') ? values : undefined) : values[key];
        if (source !== undefined) {
          const nullable = (record === this.viewer.annotation && key === 'color')
            || (path[0] === 'legendItems' && key === 'fontColor')
            || (path[0] === 'settings' && key === 'borderColor');
          restored.push({record, key, source: this._validatedColorSource(source, {nullable})});
        }
      });
    });
    return restored;
  }

  _withInternalUpdates(callback) {
    this._suppressOverrideTracking += 1;
    try {
      return callback();
    } finally {
      this._suppressOverrideTracking -= 1;
    }
  }

  _currentAppearanceMode() {
    if (appearanceModes.includes(this._currentMode)) {
      return this._currentMode;
    }
    const definitionMode = this._currentDefinition && defaultThemeMode(this._currentDefinition);
    if (definitionMode) {
      return definitionMode;
    }
    return defaultThemeMode({
      settings: {backgroundColor: colorValue(this.viewer.settings.backgroundColor)},
    }) || 'light';
  }

  _rememberLegendItemNames(items = this.viewer.legend.items()) {
    Array.from(items || []).forEach((item) => {
      this._legendItemNames.set(item.cgvID, legendItemNameKey(item.name));
    });
  }

  _handleLegendItemsAdded(items) {
    if (!this._currentTheme || this.viewer.loading) {
      return;
    }
    this._syncColorEdits();
    this._rememberLegendItemNames(items);
    items.forEach((item) => {
      if (item._swatchColorExplicit) {
        this._setColorOverride(item, 'swatchColor', colorValue(item.swatchColor));
      }
      if (!item.usingDefaultFontColor) {
        this._setColorOverride(item, 'fontColor', colorValue(item.fontColor));
      }
    });
    this._withInternalUpdates(() => {
      this._applyLegendItems(this._currentTheme.legendItems, items);
      this._applyColorOverrides(items);
      this._rememberColors();
    });
  }

  _handleLegendItemsUpdated(event) {
    if (this._suppressOverrideTracking || !this._currentTheme || this.viewer.loading) {
      return;
    }
    const changed = this._syncColorEdits();
    const renamed = Array.from(event?.items || []).filter((item) => (
      this._legendItemNames.get(item.cgvID) !== legendItemNameKey(item.name)
    ));
    this._rememberLegendItemNames(event?.items);
    if (renamed.length) {
      this._pruneLegendAssignments();
      this._withInternalUpdates(() => {
        this._applyLegendItems(this._currentTheme.legendItems, renamed);
        this._applyColorOverrides(renamed);
        this._rememberColors();
      });
    }
    if (changed || renamed.length) {
      this._notifyTheme({modified: true});
    }
  }

  _handleLegendItemsRemoved(items) {
    Array.from(items || []).forEach((item) => {
      this._colorState.delete(item);
      this._legendItemNames.delete(item.cgvID);
    });
    this._pruneLegendAssignments();
    // Removed custom colors must also stop reserving palette entries.
    this._resetLegendColorState();
  }

  _handleCaptionsAdded(captions) {
    if (!this._currentTheme || this.viewer.loading) {
      return;
    }
    this._syncColorEdits();
    captions.forEach((caption) => {
      caption._explicitColors.forEach((key) => {
        this._setColorOverride(caption, key, colorValue(caption[key]));
      });
    });
    this._withInternalUpdates(() => {
      this._applyCaptions(this._currentTheme.captions, captions);
      this._applyColorOverrides(captions);
      this._rememberColors();
    });
  }

  _materializeThemeDefinition(theme) {
    theme = withoutCenterLine(theme);
    // All sequence settings are independent of themes.
    if (hasOwn(theme, 'sequence')) {
      const {sequence, ...definition} = theme;
      theme = definition;
    }
    const complete = appearanceModes.includes(theme.mode)
      && themeSectionNames.every((section) => hasOwn(theme, section))
      && Object.entries(componentColorKeys).every(([name, keys]) => {
        const path = name.split('.');
        const section = path.reduce((value, key) => value?.[key], theme);
        return keys.every((key) => hasOwn(section || {}, key)
          || (path[0] === 'dividers' && hasOwn(theme.dividers || {}, key)));
      })
      && ['backgroundColor', 'fontColor'].every((key) => hasOwn(theme.captions || {}, key))
      && ['colors', 'palette', 'fontColor'].every((key) => hasOwn(theme.legendItems || {}, key));
    if (complete) {
      return theme;
    }
    const mode = defaultThemeMode(theme) || 'light';
    const base = themeForMode(Themes.classic, mode);
    const sections = Object.fromEntries(themeSectionNames.map((section) => [section, base[section]]));
    // A custom color policy must not silently retain Classic's named categories.
    // To extend those mappings, callers can explicitly spread a preset's colors.
    if (theme.legendItems?.palette !== undefined || theme.legendItems?.colors !== undefined) {
      sections.legendItems = {...base.legendItems, colors: {}};
    }
    const primaryBlend = primaryBackboneColor(theme.primaryColor, mode);
    if (primaryBlend) {
      sections.backbone = {...sections.backbone, color: primaryBlend};
    }
    return {...mergeThemeValues(sections, theme), mode};
  }

  _resolveTheme(themeOrId) {
    if (typeof themeOrId === 'string') {
      const theme = hasOwn(this._themes, themeOrId) && this._themes[themeOrId];
      if (!theme || typeof theme !== 'object') {
        throw new Error(`Unknown theme ID '${themeOrId}'. Available IDs: ${this.ids.join(', ')}.`);
      }
      return theme;
    }
    if (!themeOrId || typeof themeOrId !== 'object' || Array.isArray(themeOrId)) {
      throw new Error('Theme must be a registered ID or a theme object.');
    }
    const hasId = hasOwn(themeOrId, 'id');
    if (hasId && (typeof themeOrId.id !== 'string' || !themeOrId.id.trim())) {
      throw new ThemeDataError('Theme ID must be a non-empty string.');
    }
    const id = hasId ? themeOrId.id.trim() : undefined;
    const hasName = typeof themeOrId.name === 'string' && Boolean(themeOrId.name.trim());
    const name = hasName ? themeOrId.name.trim() : id;
    const idChanged = hasId && id !== themeOrId.id;
    const nameChanged = (hasName || id !== undefined) && name !== themeOrId.name;
    if (idChanged || nameChanged) {
      return {...themeOrId, ...(hasId && {id}), ...(name !== undefined && {name})};
    }
    return themeOrId;
  }

  _applyTheme(theme) {
    this._applyComponent(this.viewer.settings, theme.settings, ['backgroundColor', 'borderColor']);
    this._applyComponent(this.viewer.backbone, theme.backbone, ['color', 'colorAlternate']);
    this._applyComponent(this.viewer.ruler, theme.ruler, ['color']);
    this._applyDividers(theme.dividers);
    this._applyAnnotation(theme.annotation);
    this._applyLegend(theme.legend);
    this._applyCaptions(theme.captions);
    // Establish custom backgrounds before resolving automatic legend colors.
    // Foreground overrides also resolve after their own backgrounds are final.
    this._applyColorOverrides();
    this._applyLegendItems(theme.legendItems);
  }

  // Theme definitions and saved sources supply RGB. The owning record supplies
  // opacity, including when a legend item's RGB returns to the default font.
  _colorAttributes(record, values) {
    const attributes = {};
    Object.entries(values).forEach(([key, value]) => {
      const opacity = record[key]?.opacity ?? 1;
      if (key === 'fontColor' && record.toString() === 'LegendItem' && value == null) {
        attributes.fontColor = undefined;
        attributes.fontColorOpacity = opacity === record.legend.defaultFontColor.opacity
          ? undefined : opacity;
      } else {
        attributes[key] = value == null ? undefined : colorWithOpacity(value, opacity);
      }
    });
    return attributes;
  }

  _applyComponent(component, themeSection, keys, nullableKeys = []) {
    if (!component || !themeSection || typeof themeSection !== 'object') {
      return;
    }
    const attributes = {};
    keys.forEach((key) => {
      if (hasOwn(themeSection, key)) {
        attributes[key] = themeSection[key] === null && nullableKeys.includes(key)
          ? undefined
          : themeSection[key];
      }
    });
    if (Object.keys(attributes).length) {
      component.update(this._colorAttributes(component, attributes));
    }
  }

  _applyAnnotation(themeSection) {
    if (this.viewer.annotation?.color === undefined) {
      return;
    }
    this._applyComponent(this.viewer.annotation, themeSection, ['color'], ['color']);
  }

  _applyLegend(themeSection) {
    this._applyComponent(this.viewer.legend, themeSection, ['backgroundColor', 'defaultFontColor']);
  }

  _applyDividers(themeSection) {
    if (!themeSection || typeof themeSection !== 'object') {
      return;
    }
    const baseColor = themeSection.color;
    const trackColor = themeSection.track?.color ?? baseColor;
    const slotColor = themeSection.slot?.color ?? baseColor;
    const {track, slot} = this.viewer.dividers;

    if (track === slot) {
      const color = slotColor ?? trackColor;
      if (color !== undefined) {
        track.update(this._colorAttributes(track, {color}));
      }
      return;
    }
    if (trackColor !== undefined) {
      track.update(this._colorAttributes(track, {color: trackColor}));
    }
    if (slotColor !== undefined) {
      slot.update(this._colorAttributes(slot, {color: slotColor}));
    }
  }

  _applyCaptions(themeSection, captions = this.viewer.captions()) {
    if (!themeSection || typeof themeSection !== 'object' || !captions?.length) {
      return;
    }
    const hasBackgroundColor = hasOwn(themeSection, 'backgroundColor');
    const hasFontColor = hasOwn(themeSection, 'fontColor');
    if (!hasBackgroundColor && !hasFontColor) {
      return;
    }
    const updates = {};
    captions.forEach((caption) => {
      updates[caption.cgvID] = this._colorAttributes(caption, {
        ...(hasBackgroundColor && {backgroundColor: themeSection.backgroundColor}),
        ...(hasFontColor && {fontColor: themeSection.fontColor}),
      });
    });
    this.viewer.updateCaptions(updates);
  }

  _resetLegendColorState() {
    this._legendColorState = undefined;
  }

  // Keep shared categories and release unused colors before the next allocation.
  _pruneLegendAssignments() {
    const names = new Set(this.viewer.legend.items().map((item) => normalizeLegendName(item.name)));
    let pruned = false;
    for (const name of this._legendAssignments.keys()) {
      if (!names.has(name)) {
        this._legendAssignments.delete(name);
        pruned = true;
      }
    }
    if (pruned) {
      this._resetLegendColorState();
    }
  }

  _createLegendColorState(themeSection) {
    const colors = normalizedLegendColors(themeSection.colors);
    const backgrounds = [
      colorValue(this.viewer.settings.backgroundColor),
      colorValue(this.viewer.legend.backgroundColor),
    ];
    const mode = this._currentAppearanceMode();
    const derived = mode !== defaultThemeMode(this._currentDefinition);
    // Adapt original seeds once, using the same backgrounds as saved sources.
    const sourcePalette = derived ? this._currentDefinition.legendItems?.palette : themeSection.palette;
    const seeds = Array.isArray(sourcePalette) ? sourcePalette : [];
    const palette = uniqueColors(derived
      ? seeds.map(color => colorForThemeMode(color, mode, backgrounds)) : seeds);
    const state = {
      themeSection,
      colors,
      palette,
      backgrounds,
      colorOrder: [],
      colorOrderIndices: new Map(),
      candidates: [],
      assignments: new Map(),
      usedColors: new Set(),
    };
    this._legendAssignments.forEach((source, name) => {
      const color = this._resolveColorSource(source);
      state.assignments.set(name, color);
      state.usedColors.add(colorKey(color));
    });
    this._legendColorState = state;

    state.colorOrder = Array.from(new Set(
      (Array.isArray(themeSection.colorOrder) ? themeSection.colorOrder : [])
        .map((name) => normalizeLegendName(name)),
    ));
    state.colorOrder.forEach((name, index) => {
      state.colorOrderIndices.set(name, index);
    });
    return state;
  }

  _assignOrderedLegendNames(names) {
    const state = this._legendColorState;
    if (!state?.palette.length) {
      return;
    }
    const pendingNames = Array.from(new Set(names))
      .filter((name) => (
        state.colorOrderIndices.has(name)
        && !hasOwn(state.colors, name)
        && !state.assignments.has(name)
      ))
      .sort((first, second) => (
        state.colorOrderIndices.get(first) - state.colorOrderIndices.get(second)
      ));
    if (!pendingNames.length) {
      return;
    }

    const highestIndex = Math.max(...pendingNames.map((name) => state.colorOrderIndices.get(name)));
    const orderedCandidates = expandLegendPalette(
      state.palette,
      highestIndex + 1,
      state.backgrounds,
    );
    if (orderedCandidates.length > state.candidates.length) {
      state.candidates = orderedCandidates;
    }
    const collisionNames = [];
    pendingNames.forEach((name) => {
      const candidate = orderedCandidates[state.colorOrderIndices.get(name)];
      if (candidate === undefined || state.usedColors.has(colorKey(candidate))) {
        collisionNames.push(name);
        return;
      }
      this._rememberLegendAssignment(name, candidate);
      state.usedColors.add(colorKey(candidate));
    });
    this._assignLegendNames(collisionNames, {sequential: true});
  }

  _ensureLegendCandidates(additionalCount) {
    const state = this._legendColorState;
    if (!state?.palette.length || additionalCount <= 0) {
      return state?.candidates || [];
    }

    let targetCount = Math.max(
      state.palette.length,
      state.candidates.length,
      state.usedColors.size + additionalCount,
    );
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidates = expandLegendPalette(state.palette, targetCount, state.backgrounds);
      const availableCount = candidates.reduce((count, color) => (
        state.usedColors.has(colorKey(color)) ? count : count + 1
      ), 0);
      state.candidates = candidates;
      if (availableCount >= additionalCount) {
        break;
      }
      targetCount += Math.max(additionalCount - availableCount, Math.ceil(targetCount / 2), 8);
    }
    return state.candidates;
  }

  _assignLegendNames(names, {sequential = false} = {}) {
    const state = this._legendColorState;
    if (!state?.palette.length) {
      return;
    }
    const pendingNames = Array.from(new Set(names))
      .filter((name) => !hasOwn(state.colors, name) && !state.assignments.has(name));
    if (!pendingNames.length) {
      return;
    }

    const candidates = this._ensureLegendCandidates(pendingNames.length);
    pendingNames.forEach((name) => {
      const unusedSeedRemains = state.palette.some((color) => !state.usedColors.has(colorKey(color)));
      const searchLength = unusedSeedRemains
        ? Math.min(state.palette.length, candidates.length)
        : candidates.length;
      const startIndex = sequential || !searchLength
        ? 0
        : stableHash(name) % searchLength;
      let assignedColor;
      for (let offset = 0; offset < searchLength; offset++) {
        const candidate = candidates[(startIndex + offset) % searchLength];
        if (!state.usedColors.has(colorKey(candidate))) {
          assignedColor = candidate;
          break;
        }
      }
      if (assignedColor !== undefined) {
        this._rememberLegendAssignment(name, assignedColor);
        state.usedColors.add(colorKey(assignedColor));
      }
    });
  }

  _loadLegendAssignments(assignments) {
    if (assignments !== undefined) {
      this._validatedLegendAssignments(assignments).forEach((source, name) => {
        this._legendAssignments.set(name, source);
      });
      return;
    }
    // Older files saved only concrete colors. Adopt automatic colors in their
    // saved appearance instead of reallocating them in a different order.
    const colors = normalizedLegendColors(this._currentTheme.legendItems?.colors);
    this.viewer.legend.items().forEach((item) => {
      const name = normalizeLegendName(item.name);
      if (!hasOwn(colors, name) && !this._colorState.get(item)?.overrides.swatchColor) {
        this._legendAssignments.set(name, {
          color: colorValue(item.swatchColor),
          authoredMode: this._currentAppearanceMode(),
        });
      }
    });
  }

  _validatedLegendAssignments(assignments) {
    if (!assignments || typeof assignments !== 'object' || Array.isArray(assignments)) {
      throw new ThemeDataError('Theme legendAssignments must be an object.');
    }
    return new Map(Object.entries(assignments).map(([name, source]) => [
      normalizeLegendName(name), this._validatedColorSource(source),
    ]));
  }

  _rememberLegendAssignment(name, color) {
    this._legendColorState.assignments.set(name, color);
    this._legendAssignments.set(name, {color, authoredMode: this._currentAppearanceMode()});
  }

  _legendColor(name) {
    // A theme applied to an empty legend has no color state until its first item.
    const state = this._legendColorState || this._createLegendColorState(this._currentTheme.legendItems);
    const normalized = normalizeLegendName(name);
    return hasOwn(state.colors, normalized) ? state.colors[normalized] : state.assignments.get(normalized);
  }

  _prepareLegendAssignments(themeSection, items = this.viewer.legend.items()) {
    if (!themeSection || typeof themeSection !== 'object') {
      return;
    }
    const hasCurrentState = this._legendColorState?.themeSection === themeSection;
    const state = hasCurrentState
      ? this._legendColorState
      : this._createLegendColorState(themeSection);
    // Rebuild reservations from current categories so absent or renamed named
    // categories do not consume palette seeds. Saved assignments stay stable,
    // including when a later explicit color happens to duplicate one of them.
    state.usedColors = new Set(Array.from(state.assignments.values(), colorKey));
    this.viewer.legend.items().forEach((item) => {
      const source = this._colorState.get(item)?.overrides.swatchColor;
      const name = normalizeLegendName(item.name);
      let color;
      if (source) {
        color = this._resolveColorSource(source, item);
      } else if (hasOwn(state.colors, name)) {
        color = state.colors[name] ?? colorValue(item.swatchColor);
      }
      if (color !== undefined && color !== null) {
        state.usedColors.add(colorKey(color));
      }
    });
    const assignmentItems = hasCurrentState ? items : this.viewer.legend.items();
    const itemNames = Array.from(new Set(
      assignmentItems.map((item) => normalizeLegendName(item.name)),
    ));
    this._assignOrderedLegendNames(itemNames);
    const namesToAssign = itemNames
      .filter((name) => !hasOwn(state.colors, name) && !state.assignments.has(name))
      .sort();
    this._assignLegendNames(namesToAssign);

  }

  _applyLegendItems(themeSection, items = this.viewer.legend.items()) {
    if (!themeSection || typeof themeSection !== 'object' || !items?.length) {
      return;
    }
    this._prepareLegendAssignments(themeSection, items);
    items.forEach((item) => {
      const attributes = {};
      const overrides = this._colorState.get(item)?.overrides || {};
      const swatchColor = this._legendColor(item.name);
      if (swatchColor !== undefined && swatchColor !== null && !hasOwn(overrides, 'swatchColor')) {
        attributes.swatchColor = swatchColor;
      }
      if (hasOwn(themeSection, 'fontColor') && !hasOwn(overrides, 'fontColor')) {
        attributes.fontColor = themeSection.fontColor === null
          ? undefined
          : themeSection.fontColor;
      }
      if (Object.keys(attributes).length) {
        item.update(this._colorAttributes(item, attributes));
      }
    });
  }


}

/**
 * Standard plugin that installs a ThemeManager as `cgv.theme`.
 */
const ThemePlugin = {
  name: 'Theme',
  id: pluginID,
  version: '0.2.0',
  type: 'General',

  install(cgv) {
    cgv.theme = new ThemeManager(cgv);
  },

  uninstall(cgv) {
    cgv.theme?.destroy();
    delete cgv.theme;
  },
};

export default ThemePlugin;
