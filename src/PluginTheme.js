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
import {
  BASE_COLOR_KEYS,
  BASE_COLOR_VARIANTS,
  DEFAULT_BASE_COLORS,
  copyBaseColors,
  hasBaseColors,
  mergeBaseColors,
} from './BaseColorPalette';

const pluginID = 'pluginTheme';
const themeSchemaVersion = 1;

// Ordered by common usage in Proksee. The order gives each name a stable
// semantic position in every built-in palette.
const commonLegendNames = [
  'cds',
  'trna',
  'rrna',
  'gc content',
  'gc skew+',
  'gc skew-',
  'tmrna',
  'card',
  'ncrna',
  'integration/excision',
  'replication/recombination/repair',
  'transfer',
  'stability/transfer/defense',
  'crispr',
  'phage',
  'ncrna region',
  'orf',
  'repeat region',
  'oric',
  'regulatory',
  'misc feature',
  'rep origin',
  'alien hunter',
  'gene',
  'orit',
  'lysis',
  'terminase',
  'tail protein',
  'integrase',
  'transposase',
  'amr',
];

const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const colorValue = (color) => color?.toString() === 'Color' ? color.rgbaString : color;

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
  'centerLine',
  'sequence',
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

const parsedColor = (value) => d3Color(colorValue(value));

// Keep external palette edits JSON-safe and consistent with legend overrides.
const filterValidBaseColors = (baseColors) => {
  const candidate = copyBaseColors(baseColors);
  return BASE_COLOR_VARIANTS.reduce((filtered, variant) => {
    const palette = candidate[variant];
    if (!palette) {
      return filtered;
    }
    const validPalette = Object.fromEntries(
      Object.entries(palette).filter(([, color]) => parsedColor(color)),
    );
    if (Object.keys(validPalette).length) {
      filtered[variant] = validPalette;
    }
    return filtered;
  }, {});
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
  const {r, g, b, opacity} = color.rgb();
  return `${Math.round(r)},${Math.round(g)},${Math.round(b)},${opacity.toFixed(3)}`;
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
 * whitespace, underscores, hyphens used as separators, and duplicate suffixes
 * such as "CDS-2". A trailing plus or minus sign is retained for GC skew.
 *
 * @param {*} name - Legend name to normalize.
 * @returns {String} Normalized legend name.
 * @example
 * normalizeLegendName(' Repeat_region-2 '); // 'repeat region'
 */
export const normalizeLegendName = (name) => {
  let normalized = `${name ?? ''}`.trim().toLowerCase();
  normalized = normalized.replace(/-\d+$/, '');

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
// deliberately does not collapse duplicate suffixes such as "-2".
const legendItemNameKey = (name) => `${name ?? ''}`.toLowerCase();

const normalizedLegendColors = (overrides = {}) => {
  const colors = {};
  Object.entries(overrides).forEach(([name, color]) => {
    colors[normalizeLegendName(name)] = color;
  });
  return colors;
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
  borderColor = foregroundColor,
  backboneColor,
  backboneAlternateColor,
  palette,
  legendColors = {},
  baseColors = DEFAULT_BASE_COLORS,
}) => ({
  id,
  name,
  description,
  mode,
  settings: {
    backgroundColor,
    borderColor,
  },
  backbone: {
    color: backboneColor,
    colorAlternate: backboneAlternateColor,
  },
  ruler: {color: foregroundColor},
  dividers: {color: mutedColor},
  centerLine: {color: mutedColor},
  sequence: {
    color: foregroundColor,
    baseColors: copyBaseColors(baseColors),
  },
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
      other: mutedColor,
      unknown: mutedColor,
      'unknown function': mutedColor,
      hypothetical: mutedColor,
      'hypothetical protein': mutedColor,
      ...legendColors,
    }),
    colorOrder: [...commonLegendNames],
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
  '#4cc9f0', '#f72585', '#80ed99', '#ffd166', '#b8c0ff',
  '#ff9f1c', '#c77dff', '#72efdd', '#ff758f', '#a7c957',
];

// Okabe-Ito, plus neutral gray for additional categories.
const colorblindPalette = [
  '#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9',
  '#d55e00', '#f0e442', '#000000', '#999999',
];

// Adapted from the MIT-licensed Genome Artistry color schemes by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
const genomeArtistryThemeSpecs = {
  arctic: {
    label: 'Arctic',
    mode: 'light',
    background: '#f0f4f8',
    noHit: '#e4e8ec',
    highlight: '#d92d20',
    primary: '#0d4080',
    panel: '#dce6f0',
    foreground: '#111111',
    backbone: '#1a6fa8',
    colors: ['#c9e4f7', '#7ec8e3', '#3a9fc8', '#1a6fa8', '#0d4080', '#07245c', '#020f2e'],
  },
  aurora: {
    label: 'Aurora',
    mode: 'dark',
    background: '#020810',
    noHit: '#161c23',
    highlight: '#ff8a00',
    primary: '#7ee8c4',
    panel: '#010608',
    foreground: '#ffffff',
    backbone: '#c084fc',
    colors: ['#0d2e44', '#0d3347', '#005c4a', '#00875e', '#00c47e', '#7ee8c4', '#c084fc', '#f0e6ff'],
  },
  bioluminescence: {
    label: 'Bioluminescence',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    highlight: '#ff3bd4',
    primary: '#00bfa5',
    panel: '#010a10',
    foreground: '#ffffff',
    backbone: '#39e8cc',
    colors: ['#013825', '#024d30', '#00876a', '#00bfa5', '#39e8cc', '#a0ffee', '#e8fff9'],
  },
  blueprint: {
    label: 'Blueprint',
    mode: 'dark',
    background: '#071724',
    noHit: '#1b2a36',
    highlight: '#ff7a00',
    primary: '#2185c5',
    panel: '#040e18',
    foreground: '#ffffff',
    backbone: '#5ba8d9',
    colors: ['#1a4a6e', '#1e6699', '#2185c5', '#5ba8d9', '#9ed0f0', '#dff0fc'],
  },
  botanical: {
    label: 'Botanical',
    mode: 'light',
    background: '#f8faf5',
    noHit: '#eceee9',
    highlight: '#c026d3',
    primary: '#2d7025',
    panel: '#edf3e4',
    foreground: '#111111',
    backbone: '#48923a',
    colors: ['#d4e8be', '#a8d08a', '#72b357', '#48923a', '#2d7025', '#174f12', '#072e06'],
  },
  copper: {
    label: 'Copper',
    mode: 'dark',
    background: '#120a00',
    noHit: '#251e14',
    highlight: '#00d9ff',
    primary: '#e8a96a',
    panel: '#0a0600',
    foreground: '#ffffff',
    backbone: '#cd853f',
    colors: ['#4a2800', '#5c2e00', '#8b4513', '#b5651d', '#cd853f', '#e8a96a', '#ffd7a0'],
  },
  crystal: {
    label: 'Crystal',
    mode: 'dark',
    background: '#010510',
    noHit: '#151923',
    highlight: '#ff7a00',
    primary: '#55bbff',
    panel: '#010408',
    foreground: '#ffffff',
    backbone: '#2288ee',
    colors: ['#0a1a55', '#1144aa', '#2288ee', '#55bbff', '#aaddff', '#ffffff'],
  },
  daylight: {
    label: 'Daylight',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    highlight: '#c2410c',
    primary: '#1558a0',
    panel: '#f0f4f8',
    foreground: '#111111',
    backbone: '#2b7bbf',
    colors: ['#ccdff0', '#99c2e3', '#5ca0d3', '#2b7bbf', '#1558a0', '#0b3a7a', '#041e52'],
  },
  deep_crimson: {
    label: 'Deep Crimson',
    mode: 'dark',
    background: '#050002',
    noHit: '#191416',
    highlight: '#00e5ff',
    primary: '#ee1166',
    panel: '#08000a',
    foreground: '#ffffff',
    backbone: '#bb0045',
    colors: ['#3d0018', '#2a0015', '#660030', '#bb0045', '#ee1166', '#ff88bb'],
  },
  deep_ocean: {
    label: 'Deep Ocean',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    highlight: '#ff5a36',
    primary: '#67e8f9',
    panel: '#010810',
    foreground: '#ffffff',
    backbone: '#06b6d4',
    colors: ['#0c3550', '#0d4f6e', '#0e7490', '#06b6d4', '#67e8f9', '#bfefff', '#f0faff'],
  },
  forest: {
    label: 'Forest',
    mode: 'dark',
    background: '#040a04',
    noHit: '#181e18',
    highlight: '#ff3bd4',
    primary: '#85d485',
    panel: '#020602',
    foreground: '#ffffff',
    backbone: '#52b052',
    colors: ['#122a12', '#1a3d1a', '#2d6a2d', '#3a8c3a', '#52b052', '#85d485', '#c8f0c8'],
  },
  glacier: {
    label: 'Glacier',
    mode: 'light',
    background: '#edf3f6',
    noHit: '#e1e7ea',
    highlight: '#d92d20',
    primary: '#145c7a',
    panel: '#d8e8f0',
    foreground: '#111111',
    backbone: '#2a7fa0',
    colors: ['#c8dce8', '#9dc4d8', '#5da0bd', '#2a7fa0', '#145c7a', '#063d54', '#001e2c'],
  },
  heatwave: {
    label: 'Heatwave',
    mode: 'dark',
    background: '#050000',
    noHit: '#191414',
    highlight: '#00d9ff',
    primary: '#ffcc00',
    panel: '#080000',
    foreground: '#ffffff',
    backbone: '#ff6600',
    colors: ['#3d0a00', '#440000', '#880000', '#cc3300', '#ff6600', '#ffcc00', '#ffffff'],
  },
  infrared: {
    label: 'Infrared',
    mode: 'dark',
    background: '#08000c',
    noHit: '#1c141f',
    highlight: '#7dff3a',
    primary: '#cc00aa',
    panel: '#050008',
    foreground: '#ffffff',
    backbone: '#ff4dc4',
    colors: ['#3d0050', '#6b0070', '#9b0090', '#cc00aa', '#ff4dc4', '#ffccf0'],
  },
  ink: {
    label: 'Ink',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    highlight: '#c2410c',
    primary: '#2a2a6e',
    panel: '#f4f4f8',
    foreground: '#111111',
    backbone: '#484888',
    colors: ['#d8d8e8', '#a8a8cc', '#7070aa', '#484888', '#2a2a6e', '#141450', '#050520'],
  },
  iron_oxide: {
    label: 'Iron Oxide',
    mode: 'dark',
    background: '#0e0800',
    noHit: '#211c14',
    highlight: '#00d9ff',
    primary: '#f5a623',
    panel: '#080500',
    foreground: '#ffffff',
    backbone: '#e87020',
    colors: ['#442200', '#5c2800', '#8b3a00', '#c45200', '#e87020', '#f5a623', '#fde68a'],
  },
  lava_flow: {
    label: 'Lava Flow',
    mode: 'dark',
    background: '#080000',
    noHit: '#1c1414',
    highlight: '#00d9ff',
    primary: '#ff8c00',
    panel: '#050000',
    foreground: '#ffffff',
    backbone: '#ff4500',
    colors: ['#3d0800', '#5c0a00', '#991400', '#cc2200', '#ff4500', '#ff8c00', '#fff176'],
  },
  magma_ocean: {
    label: 'Magma Ocean',
    mode: 'dark',
    background: '#0b0b0f',
    noHit: '#1f1f22',
    highlight: '#00e5ff',
    primary: '#e05c2a',
    panel: '#080810',
    foreground: '#ffffff',
    backbone: '#f39c12',
    colors: ['#2e1050', '#4a1070', '#7b2d8b', '#c0392b', '#e05c2a', '#f39c12', '#f9f871'],
  },
  neon_cyber: {
    label: 'Neon Cyber',
    mode: 'dark',
    background: '#020304',
    noHit: '#161718',
    highlight: '#ff7a00',
    primary: '#39ff14',
    panel: '#010203',
    foreground: '#ffffff',
    backbone: '#00e5ff',
    colors: ['#1a0050', '#4a0080', '#7b00d4', '#00e5ff', '#39ff14', '#ffffff'],
  },
  obsidian: {
    label: 'Obsidian',
    mode: 'dark',
    background: '#08080a',
    noHit: '#1c1c1e',
    highlight: '#ffb000',
    primary: '#b0b0cc',
    panel: '#050507',
    foreground: '#ffffff',
    backbone: '#8080a8',
    colors: ['#222236', '#2a2a3d', '#3d3d5c', '#5c5c80', '#8080a8', '#b0b0cc', '#e8e8f0'],
  },
  quantum: {
    label: 'Quantum',
    mode: 'dark',
    background: '#000510',
    noHit: '#141923',
    highlight: '#ff3bd4',
    primary: '#00aaff',
    panel: '#000408',
    foreground: '#ffffff',
    backbone: '#0044cc',
    colors: ['#002055', '#001166', '#0044cc', '#00aaff', '#ffaa00', '#ffdd44'],
  },
  radiant_ocean: {
    label: 'Radiant Ocean',
    mode: 'dark',
    background: '#03030f',
    noHit: '#171722',
    highlight: '#5cff3b',
    primary: '#ff7700',
    panel: '#02020c',
    foreground: '#ffffff',
    backbone: '#0044cc',
    colors: ['#bb1100', '#ff3300', '#ff7700', '#0044cc', '#0011aa'],
  },
  sepia: {
    label: 'Sepia',
    mode: 'light',
    background: '#f3eadb',
    noHit: '#e7ded0',
    highlight: '#0057b8',
    primary: '#5c2e0a',
    panel: '#e8dbc8',
    foreground: '#111111',
    backbone: '#7a4820',
    colors: ['#d4c4a8', '#b8956a', '#96683a', '#7a4820', '#5c2e0a', '#3d1a00', '#1a0800'],
  },
  solar_flare: {
    label: 'Solar Flare',
    mode: 'dark',
    background: '#060200',
    noHit: '#1a1614',
    highlight: '#00d9ff',
    primary: '#f5b800',
    panel: '#030100',
    foreground: '#ffffff',
    backbone: '#e07800',
    colors: ['#3a1400', '#4a1a00', '#7a2e00', '#b05000', '#e07800', '#f5b800', '#fff176', '#ffffff'],
  },
  supernova: {
    label: 'Supernova',
    mode: 'dark',
    background: '#000000',
    noHit: '#141414',
    highlight: '#00e5ff',
    primary: '#ff3300',
    panel: '#050505',
    foreground: '#ffffff',
    backbone: '#aa0066',
    colors: ['#200066', '#330088', '#aa0066', '#ff3300', '#ff9900', '#ffffff'],
  },
};

const genomeArtistryThemes = Object.entries(genomeArtistryThemeSpecs)
  .reduce((themes, [id, scheme]) => {
    // Genome Artistry ramps run from low to high identity. For categorical
    // legend items, reserve a curated defining color for CDS, then retain the
    // complementary highlight and high-contrast ramp for the remaining names.
    const palette = [
      scheme.primary,
      scheme.highlight,
      ...scheme.colors.slice().reverse().filter((color) => color !== scheme.primary),
    ];
    themes[id] = createTheme({
      id,
      name: scheme.label,
      description: `Inspired by Genome Artistry's ${scheme.label} color scheme.`,
      mode: scheme.mode,
      backgroundColor: scheme.background,
      panelColor: scheme.panel,
      foregroundColor: scheme.foreground,
      mutedColor: scheme.noHit,
      borderColor: scheme.backbone,
      backboneColor: scheme.backbone,
      backboneAlternateColor: scheme.noHit,
      palette,
      legendColors: {cds: scheme.primary},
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
    backboneColor: '#808080',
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
    backboneColor: '#64748b',
    backboneAlternateColor: '#cbd5e1',
    palette: modernPalette,
  }),
  vibrant: createTheme({
    id: 'vibrant',
    name: 'Vibrant',
    description: 'A vibrant map with bright, high-contrast feature colors.',
    mode: 'dark',
    backgroundColor: '#111827',
    panelColor: '#1f2937',
    foregroundColor: '#f3f4f6',
    mutedColor: '#6b7280',
    backboneColor: '#9ca3af',
    backboneAlternateColor: '#4b5563',
    palette: vibrantPalette,
  }),
  colorblind: createTheme({
    id: 'colorblind',
    name: 'Colorblind',
    description: 'A light map using the colorblind-friendly Okabe-Ito palette.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#f7f7f7',
    foregroundColor: '#000000',
    mutedColor: '#777777',
    backboneColor: '#666666',
    backboneAlternateColor: '#bbbbbb',
    palette: colorblindPalette,
  }),
  ...genomeArtistryThemes,
};

const appearanceModes = ['light', 'dark'];
const themeModes = ['native', ...appearanceModes];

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

const nativeThemeMode = (theme) => {
  if (theme.mode !== undefined) {
    if (!appearanceModes.includes(theme.mode)) {
      throw new Error(`Unknown theme mode '${theme.mode}'. Available modes: ${appearanceModes.join(', ')}.`);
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
 * categorical hues. A native request, or a request matching the theme's
 * declared mode, returns the original theme without mutation. Themes without
 * mode metadata fall back to inference from their background color.
 *
 * @param {Object} theme - Theme definition to adapt.
 * @param {'native'|'light'|'dark'} [mode='native'] - Requested mode.
 * @returns {Object} Original theme or a mode-adjusted copy.
 * @throws {Error} If the theme or mode value is invalid.
 * @example
 * const lightAurora = themeForMode(Themes.aurora, 'light');
 */
export const themeForMode = (theme, mode = 'native') => {
  if (!theme || typeof theme !== 'object' || Array.isArray(theme)) {
    throw new Error('Theme must be an object.');
  }
  if (!themeModes.includes(mode)) {
    throw new Error(`Unknown theme mode '${mode}'. Available modes: ${themeModes.join(', ')}.`);
  }
  const sourceMode = nativeThemeMode(theme);
  if (mode === 'native' || sourceMode === mode) {
    return theme;
  }

  const modeColors = themeModeColors[mode];
  const backgrounds = [modeColors.background, modeColors.panel];
  const nativeMuted = theme.dividers?.color ?? theme.centerLine?.color;
  const categoricalColor = (color) => colorForThemeMode(color, mode, backgrounds);
  const semanticColor = (color) => (
    nativeMuted !== undefined && colorKey(color) === colorKey(nativeMuted)
      ? modeColors.muted
      : categoricalColor(color)
  );
  const backboneSource = theme.backbone?.color
    ?? theme.settings?.borderColor
    ?? modeColors.muted;
  const borderSource = theme.settings?.borderColor ?? backboneSource;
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
      borderColor: categoricalColor(borderSource),
    },
    backbone: {
      ...(theme.backbone || {}),
      color: categoricalColor(backboneSource),
      colorAlternate: modeColors.muted,
    },
    ruler: {...(theme.ruler || {}), color: modeColors.foreground},
    dividers,
    centerLine: {...(theme.centerLine || {}), color: modeColors.muted},
    sequence: {...(theme.sequence || {}), color: modeColors.foreground},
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

const colorAttributes = (record, keys) => keys.reduce((attributes, key) => {
  attributes[key] = colorValue(record[key]);
  return attributes;
}, {});

/**
 * Per-viewer theme API installed as `cgv.theme` by the standard ThemePlugin.
 * Applying a theme updates the map's actual color properties and redraws by
 * default, so themed colors are included in JSON, SVG, and image exports.
 *
 * Built-in themes include `classic`, `modern`, `vibrant`, and `colorblind`, plus
 * 25 themes adapted from
 * [Genome Artistry](https://github.com/paulstothard/genome-artistry):
 * `arctic`, `aurora`, `bioluminescence`, `blueprint`, `botanical`, `copper`,
 * `crystal`, `daylight`,
 * `deep_crimson`, `deep_ocean`, `forest`, `glacier`, `heatwave`, `infrared`,
 * `ink`, `iron_oxide`, `lava_flow`, `magma_ocean`, `neon_cyber`, `obsidian`,
 * `quantum`, `radiant_ocean`, `sepia`, `solar_flare`, and `supernova`.
 * Definitions are exported as {@link Themes}, which makes them convenient
 * bases for custom themes. New viewers begin with `classic` as their base
 * theme. The original colors and prior theme state are captured before the
 * first replacement theme is applied and can be restored with
 * {@link ThemeManager#restore|restore()}.
 * Each definition has a stable `id` used for lookup, a human-readable `name`
 * used for display, and a `mode` describing its native light or dark
 * appearance. Built-in theme keys match their IDs.
 *
 * Every theme section is optional. Supported color sections are `settings`,
 * `backbone`, `ruler`, `dividers`, `centerLine`, `sequence`, `annotation`,
 * `legend`, `captions`, and `legendItems`.
 * `annotation.color` is applied only when the map already has an explicit
 * annotation color. An undefined annotation color remains undefined so labels
 * continue to use their feature colors.
 * Legend and caption background colors retain their existing opacity when
 * their themed RGB values are applied.
 * `sequence.baseColors` contains complete `onLight` and `onDark` palettes for
 * A, C, G, T/U, and ambiguous characters. The rendered backbone beneath each
 * contig selects the palette independently. Map-specific palette edits are
 * retained in the same override state used for legend item colors.
 *
 * ### JSON Persistence
 * Active theme state is saved in the map's top-level `theme` section.
 * `definition` embeds the native theme, `appliedMode` records the selected
 * native, light, or dark mode, and `overrides` stores map-specific changes.
 * Sequence palette changes are stored under
 * `theme.overrides.sequence.baseColors`. Rendered component colors remain in
 * their normal JSON sections and are authoritative when loading. Legacy maps
 * without a `theme` section remain unassociated with a theme unless they opt
 * into theme-dependent behavior.
 *
 * Semantic legend names are matched case-insensitively after normalizing
 * separators and duplicate suffixes, so a `cds` theme entry also matches names
 * such as `CDS-2`. Map-specific overrides instead use the full
 * case-insensitive item name, allowing `CDS` and `CDS-2` to diverge while
 * treating `CDS` and `cds` as the same item identity.
 * `legendItems.colors` supplies authoritative named colors,
 * `legendItems.colorOrder` reserves stable palette positions, and
 * `legendItems.palette` supplies seed colors. Seed colors are assigned without
 * replacement and expanded with contrasting HCL colors when necessary.
 *
 * @example
 * // Apply a built-in theme.
 * cgv.theme.apply('vibrant');
 *
 * // Adapt a theme to a publication-friendly light mode.
 * cgv.theme.apply('aurora', {mode: 'light'});
 * cgv.theme.setMode('dark');
 *
 * // Return to the colors from before the first theme was applied.
 * cgv.theme.restore();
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
 *   sequence: {
 *     color: '#003049',
 *     baseColors: {
 *       onLight: {A: '#15803d', C: '#a16207', G: '#1d4ed8', T: '#b91c1c', ambiguous: '#475569'},
 *       onDark: {A: '#4ade80', C: '#fbbf24', G: '#60a5fa', T: '#f87171', ambiguous: '#cbd5e1'}
 *     }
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
    this._original = undefined;
    this._legendColorState = undefined;
    this._legendItemNames = new Map();
    this._overrides = this._emptyOverrides();
    this._suppressOverrideTracking = 0;
    this._themeHasPainted = false;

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
    viewer.on(`sequence-update.${pluginID}`, (event) => {
      this._handleSequenceUpdated(event);
    });
    viewer.on(`captions-add.${pluginID}`, (captions) => {
      if (this._themeHasPainted && this._currentTheme?.captions) {
        this._captureAddedCaptions(captions);
        this._withInternalUpdates(() => {
          this._applyCaptions(this._currentTheme.captions, captions);
        });
      }
    });

    this._associateDefaultTheme();
  }

  /** @returns {Array<String>} IDs of available registered themes. */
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

  /** @returns {Object|undefined} Native definition of the active theme. */
  get definition() {
    return this._currentDefinition;
  }

  /** @returns {String|undefined} ID of the currently applied theme. */
  get currentId() {
    return this._currentId;
  }

  /** @returns {'native'|'light'|'dark'|undefined} Mode used by the current theme. */
  get currentMode() {
    return this._currentMode;
  }

  /** @returns {Boolean} Whether the active map has theme-specific overrides. */
  get customized() {
    return Object.keys(this._overrides.legendItems).length > 0
      || hasBaseColors(this._overrides.sequence.baseColors);
  }

  /** @returns {Boolean} Whether colors captured before theme application can be restored. */
  get canRestore() {
    return Boolean(this._original);
  }

  /** @returns {Object} Copy of the active map's theme overrides. */
  get overrides() {
    return this._serializeOverrides();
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
    this._themes[themeId] = {...theme, id: themeId, name: displayName};
    return this;
  }

  /**
   * Apply a registered theme ID or a custom theme object and redraw the map.
   * Theme sections are optional. Supported sections are settings, backbone,
   * ruler, dividers, centerLine, sequence, annotation, legend, captions, and
   * legendItems. `legendItems.colors` maps normalized names to authoritative
   * colors, `legendItems.colorOrder` reserves stable positions, and
   * `legendItems.palette` supplies seeds for deterministic, non-repeating
   * generated colors. Missing custom sections are captured from the current
   * appearance so the persisted base definition remains stable across later
   * mode changes. Applying a theme replaces the base definition and clears
   * current overrides. Use {@link ThemeManager#setMode|setMode()} to change
   * modes while preserving overrides.
   *
   * @param {String|Object} themeOrId - Registered ID or custom definition.
   * @param {Object} [options] - Application options.
   * @param {Boolean} [options.draw=true] - Redraw after updating colors.
   * @param {'native'|'light'|'dark'} [options.mode='native'] - Appearance mode;
   *   native uses the theme's declared or inferred mode.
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
  apply(themeOrId, {draw = true, mode = 'native'} = {}) {
    const requestedTheme = this._resolveTheme(themeOrId);
    const definition = this._materializeThemeDefinition(requestedTheme);
    const theme = themeForMode(definition, mode);
    const requestedThemeForMode = themeForMode(requestedTheme, mode);
    const applicationTheme = requestedThemeForMode === requestedTheme
      ? requestedTheme
      : theme;
    if (!this._original) {
      this.capture();
    }

    this._currentDefinition = definition;
    this._currentTheme = theme;
    this._currentId = typeof themeOrId === 'string' ? themeOrId : definition.id;
    this._currentMode = mode;
    this._overrides = this._emptyOverrides();
    this._themeHasPainted = true;
    this._resetLegendColorState();
    this._withInternalUpdates(() => this._applyTheme(applicationTheme));
    this._rememberLegendItemNames();
    this.viewer.trigger('theme-update', {
      theme,
      id: this._currentId,
      mode,
      restored: false,
    });
    if (draw) {
      this.viewer.draw();
    }
    return theme;
  }

  /**
   * Change the active theme's appearance mode without replacing its native
   * definition or clearing map-specific overrides.
   *
   * @param {'native'|'light'|'dark'} mode - Appearance mode to apply.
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
    this._currentTheme = theme;
    this._currentMode = mode;
    this._themeHasPainted = true;
    this._resetLegendColorState();
    this._withInternalUpdates(() => this._applyTheme(theme));
    this._rememberLegendItemNames();
    this.viewer.trigger('theme-update', {
      theme,
      id: this._currentId,
      mode,
      restored: false,
    });
    if (draw) {
      this.viewer.draw();
    }
    return theme;
  }

  /**
   * Return JSON-safe metadata for the active theme and map overrides.
   * Concrete rendered colors remain serialized by their owning components.
   *
   * @returns {Object|undefined} Theme metadata, or undefined for an
   *   unassociated legacy map.
   */
  toJSON() {
    if (!this._currentDefinition) {
      return undefined;
    }
    return {
      schemaVersion: themeSchemaVersion,
      appliedMode: this._currentMode,
      definition: copyThemeValue(this._currentDefinition),
      overrides: this._serializeOverrides(),
    };
  }

  _serializeOverrides() {
    const legendItems = Object.fromEntries(
      Object.entries(this._overrides.legendItems)
        .sort(([first], [second]) => first.localeCompare(second))
        .map(([name, override]) => [name, copyThemeValue(override)]),
    );
    const overrides = {legendItems};
    if (hasBaseColors(this._overrides.sequence.baseColors)) {
      overrides.sequence = {
        baseColors: copyBaseColors(this._overrides.sequence.baseColors),
      };
    }
    return overrides;
  }

  /**
   * Capture the current colors as the restore point.
   * @returns {ThemeManager} This manager for chaining.
   */
  capture() {
    this._original = {
      colors: this._captureColors(),
      theme: this._captureThemeState(),
    };
    return this;
  }

  /**
   * Restore colors captured before the first theme was applied.
   * @param {Object} [options] - Restore options.
   * @param {Boolean} [options.draw=true] - Redraw after restoring colors.
   * @returns {Boolean} Whether a restore point was available.
   */
  restore({draw = true} = {}) {
    if (!this._original) {
      return false;
    }

    const original = this._original;
    this._withInternalUpdates(() => this._applySnapshot(original.colors));
    this._restoreThemeState(original.theme);
    this._original = undefined;
    this._resetLegendColorState();
    this._rememberLegendItemNames();
    this.viewer.trigger('theme-update', {
      theme: this._currentTheme,
      id: this._currentId,
      mode: this._currentMode,
      restored: true,
    });
    if (draw) {
      this.viewer.draw();
    }
    return true;
  }

  /** Remove event handlers owned by the manager. */
  destroy() {
    this.viewer.off(`.${pluginID}`);
  }

  _emptyOverrides() {
    return {
      legendItems: Object.create(null),
      sequence: {baseColors: {}},
    };
  }

  _clearCurrentTheme() {
    this._currentDefinition = undefined;
    this._currentTheme = undefined;
    this._currentId = undefined;
    this._currentMode = undefined;
    this._original = undefined;
    this._overrides = this._emptyOverrides();
    this._themeHasPainted = false;
    this._legendItemNames.clear();
    this._resetLegendColorState();
  }

  _associateDefaultTheme() {
    this._currentDefinition = Themes.classic;
    this._currentTheme = Themes.classic;
    this._currentId = Themes.classic.id;
    this._currentMode = 'native';
    this._themeHasPainted = false;
    this._rememberLegendItemNames();

    this.viewer.legend.items().forEach((item) => {
      if (item._swatchColorExplicit) {
        this._setLegendItemOverride(item.name, item.swatchColor);
      }
    });
    if (this.viewer.sequence._initialBaseColors) {
      this._setSequenceBaseColorOverrides(this.viewer.sequence._initialBaseColors);
      this.viewer.sequence._initialBaseColors = undefined;
    }
    this._withInternalUpdates(() => {
      this._applySequenceBaseColors(this._currentTheme.sequence);
      this._applyLegendItems(this._currentTheme.legendItems);
    });
  }

  _captureThemeState() {
    if (!this._currentDefinition) {
      return undefined;
    }
    return {
      definition: this._currentDefinition,
      id: this._currentId,
      mode: this._currentMode,
      overrides: copyThemeValue(this._overrides),
      themeHasPainted: this._themeHasPainted,
    };
  }

  _restoreThemeState(state) {
    if (!state) {
      this._currentDefinition = undefined;
      this._currentTheme = undefined;
      this._currentId = undefined;
      this._currentMode = undefined;
      this._overrides = this._emptyOverrides();
      this._themeHasPainted = false;
      return;
    }
    this._currentDefinition = state.definition;
    this._currentTheme = themeForMode(state.definition, state.mode);
    this._currentId = state.id;
    this._currentMode = state.mode;
    this._overrides = this._deserializeOverrides(state.overrides);
    this._themeHasPainted = state.themeHasPainted;
  }

  _loadTheme(data) {
    if (data === undefined) {
      if (
        this.viewer.sequence.baseColorMode === 'byBase'
        || this.viewer.sequence._initialBaseColors
      ) {
        this._associateDefaultTheme();
      }
      return;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Theme metadata must be an object.');
    }
    if (data.schemaVersion !== themeSchemaVersion) {
      throw new Error(
        `Unknown theme schema version '${data.schemaVersion}'. Expected ${themeSchemaVersion}.`,
      );
    }
    if (!data.definition || typeof data.definition !== 'object' || Array.isArray(data.definition)) {
      throw new Error('Theme metadata must include a definition object.');
    }

    const requestedDefinition = this._resolveTheme(copyThemeValue(data.definition));
    const definition = this._materializeThemeDefinition(requestedDefinition);
    const mode = data.appliedMode ?? 'native';
    const theme = themeForMode(definition, mode);
    this._currentDefinition = definition;
    this._currentTheme = theme;
    this._currentId = definition.id;
    this._currentMode = mode;
    this._overrides = this._deserializeOverrides(data.overrides);
    this.viewer.sequence._initialBaseColors = undefined;
    this._themeHasPainted = true;
    this._original = undefined;
    this._resetLegendColorState();
    this._rememberLegendItemNames();
    this._withInternalUpdates(() => {
      this._applySequenceBaseColors(theme.sequence);
    });

    if (this._currentId && !hasOwn(this._themes, this._currentId)) {
      this._themes[this._currentId] = definition;
    }
    this.viewer.trigger('theme-update', {
      theme,
      id: this._currentId,
      mode,
      restored: false,
      loaded: true,
    });
  }

  _deserializeOverrides(overrides) {
    const deserialized = this._emptyOverrides();
    if (overrides === undefined) {
      return deserialized;
    }
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new Error('Theme overrides must be an object.');
    }
    const legendItems = overrides.legendItems;
    if (legendItems !== undefined) {
      if (!legendItems || typeof legendItems !== 'object' || Array.isArray(legendItems)) {
        throw new Error('Theme legend item overrides must be an object.');
      }
      Object.entries(legendItems).forEach(([name, override]) => {
        if (!override || typeof override !== 'object' || Array.isArray(override)) {
          throw new Error(`Theme override for legend item '${name}' must be an object.`);
        }
        if (!parsedColor(override.color)) {
          throw new Error(`Theme override for legend item '${name}' has an invalid color.`);
        }
        if (!appearanceModes.includes(override.authoredMode)) {
          throw new Error(
            `Theme override for legend item '${name}' must have a light or dark authoredMode.`,
          );
        }
        deserialized.legendItems[legendItemNameKey(name)] = {
          color: colorValue(override.color),
          authoredMode: override.authoredMode,
        };
      });
    }

    const sequence = overrides.sequence;
    if (sequence !== undefined) {
      if (!sequence || typeof sequence !== 'object' || Array.isArray(sequence)) {
        throw new Error('Theme sequence overrides must be an object.');
      }
      const baseColors = sequence.baseColors;
      if (baseColors !== undefined) {
        if (!baseColors || typeof baseColors !== 'object' || Array.isArray(baseColors)) {
          throw new Error('Theme sequence baseColors overrides must be an object.');
        }
        Object.entries(baseColors).forEach(([variant, palette]) => {
          if (!BASE_COLOR_VARIANTS.includes(variant)) {
            throw new Error(`Unknown sequence baseColors palette '${variant}'.`);
          }
          if (!palette || typeof palette !== 'object' || Array.isArray(palette)) {
            throw new Error(`Theme sequence baseColors '${variant}' must be an object.`);
          }
          Object.entries(palette).forEach(([base, color]) => {
            if (!BASE_COLOR_KEYS.includes(base)) {
              throw new Error(`Unknown sequence base color '${base}'.`);
            }
            if (!parsedColor(color)) {
              throw new Error(`Theme sequence base color '${variant}.${base}' is invalid.`);
            }
          });
        });
        deserialized.sequence.baseColors = copyBaseColors(baseColors);
      }
    }
    return deserialized;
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
    const definitionMode = this._currentDefinition && nativeThemeMode(this._currentDefinition);
    if (definitionMode) {
      return definitionMode;
    }
    return nativeThemeMode({
      settings: {backgroundColor: colorValue(this.viewer.settings.backgroundColor)},
    }) || 'light';
  }

  _rememberLegendItemNames(items = this.viewer.legend.items()) {
    Array.from(items || []).forEach((item) => {
      this._legendItemNames.set(item.cgvID, legendItemNameKey(item.name));
    });
  }

  _legendItemEventAttributes(event, item) {
    if (event?.updates && hasOwn(event.updates, item.cgvID)) {
      return event.updates[item.cgvID] || {};
    }
    return event?.attributes || {};
  }

  _handleSequenceUpdated(event) {
    if (this._suppressOverrideTracking || this.viewer.loading) {
      return;
    }
    const attributes = event?.attributes || {};
    if (
      !this._currentTheme
      && (
        attributes.baseColorMode === 'byBase'
        || hasOwn(attributes, 'baseColors')
      )
    ) {
      this._associateDefaultTheme();
    }
    if (!this._currentTheme || !hasOwn(attributes, 'baseColors')) {
      return;
    }
    this._setSequenceBaseColorOverrides(attributes.baseColors);
    this._withInternalUpdates(() => {
      this._applySequenceBaseColors(this._currentTheme.sequence);
    });
  }

  _setSequenceBaseColorOverrides(baseColors) {
    const overrides = filterValidBaseColors(baseColors);
    if (!hasBaseColors(overrides)) {
      return;
    }
    this._overrides.sequence.baseColors = mergeBaseColors(
      this._overrides.sequence.baseColors,
      overrides,
    );
  }

  _handleLegendItemsAdded(items) {
    if (!this._currentTheme) {
      return;
    }
    this._captureAddedLegendItems(items);
    this._rememberLegendItemNames(items);
    Array.from(items || []).forEach((item) => {
      if (item._swatchColorExplicit) {
        this._setLegendItemOverride(item.name, item.swatchColor);
      }
    });
    if (this._currentTheme.legendItems) {
      this._withInternalUpdates(() => {
        this._applyLegendItems(this._currentTheme.legendItems, items);
      });
    }
  }

  _handleLegendItemsUpdated(event) {
    if (this._suppressOverrideTracking || !this._currentTheme) {
      return;
    }
    const itemsToRetheme = [];
    Array.from(event?.items || []).forEach((item) => {
      const attributes = this._legendItemEventAttributes(event, item);
      const previousName = this._legendItemNames.get(item.cgvID)
        ?? legendItemNameKey(item.name);
      const currentName = legendItemNameKey(item.name);
      const nameChanged = hasOwn(attributes, 'name');
      const colorChanged = hasOwn(attributes, 'swatchColor');

      if (nameChanged && previousName !== currentName) {
        const existingOverride = this._overrides.legendItems[previousName];
        if (existingOverride) {
          delete this._overrides.legendItems[previousName];
          this._overrides.legendItems[currentName] = existingOverride;
        }
      }
      this._legendItemNames.set(item.cgvID, currentName);

      if (colorChanged) {
        this._setLegendItemOverride(item.name, item.swatchColor);
      } else if (nameChanged) {
        itemsToRetheme.push(item);
      }
    });

    if (itemsToRetheme.length && this._currentTheme.legendItems) {
      this._withInternalUpdates(() => {
        this._applyLegendItems(this._currentTheme.legendItems, itemsToRetheme);
      });
    }
  }

  _handleLegendItemsRemoved(items) {
    Array.from(items || []).forEach((item) => {
      const name = this._legendItemNames.get(item.cgvID) ?? legendItemNameKey(item.name);
      delete this._overrides.legendItems[name];
      this._legendItemNames.delete(item.cgvID);
    });
  }

  _setLegendItemOverride(name, color) {
    const value = colorValue(color);
    if (!parsedColor(value)) {
      return;
    }
    this._overrides.legendItems[legendItemNameKey(name)] = {
      color: value,
      authoredMode: this._currentAppearanceMode(),
    };
    if (this._legendColorState) {
      this._legendColorState.usedColors.add(colorKey(value));
    }
  }

  _resolvedLegendItemOverride(name) {
    const override = this._overrides.legendItems[legendItemNameKey(name)];
    if (!override) {
      return undefined;
    }
    const targetMode = this._currentAppearanceMode();
    if (targetMode === override.authoredMode) {
      return override.color;
    }
    const backgrounds = [
      this._currentTheme?.settings?.backgroundColor
        ?? colorValue(this.viewer.settings.backgroundColor),
      this._currentTheme?.legend?.backgroundColor
        ?? colorValue(this.viewer.legend.backgroundColor),
    ];
    return colorForThemeMode(override.color, targetMode, backgrounds);
  }

  _themeDefinitionFromViewer() {
    const firstCaption = this.viewer.captions()[0];
    const currentLegendItems = this._currentTheme?.legendItems;
    const legendPalette = uniqueColors(
      Array.from(this.viewer.legend.items(), (item) => colorValue(item.swatchColor)),
    );
    return {
      mode: this._currentAppearanceMode(),
      settings: colorAttributes(this.viewer.settings, ['backgroundColor', 'borderColor']),
      backbone: colorAttributes(this.viewer.backbone, ['color', 'colorAlternate']),
      ruler: colorAttributes(this.viewer.ruler, ['color']),
      dividers: {
        track: colorAttributes(this.viewer.dividers.track, ['color']),
        slot: colorAttributes(this.viewer.dividers.slot, ['color']),
      },
      centerLine: colorAttributes(this.viewer.centerLine, ['color']),
      sequence: {
        ...colorAttributes(this.viewer.sequence, ['color']),
        baseColors: copyBaseColors(this.viewer.sequence.baseColors),
      },
      annotation: colorAttributes(this.viewer.annotation, ['color']),
      legend: colorAttributes(this.viewer.legend, ['backgroundColor', 'defaultFontColor']),
      captions: firstCaption
        ? colorAttributes(firstCaption, ['backgroundColor', 'fontColor'])
        : copyThemeValue(this._currentTheme?.captions || {
          backgroundColor: colorValue(this.viewer.legend.backgroundColor),
          fontColor: colorValue(this.viewer.legend.defaultFontColor),
        }),
      legendItems: currentLegendItems
        ? copyThemeValue(currentLegendItems)
        : {
          colors: {},
          colorOrder: [],
          palette: legendPalette,
          fontColor: null,
        },
    };
  }

  _materializeThemeDefinition(theme) {
    const complete = appearanceModes.includes(theme.mode)
      && themeSectionNames.every((section) => hasOwn(theme, section))
      && BASE_COLOR_VARIANTS.every((variant) => (
        BASE_COLOR_KEYS.every((base) => theme.sequence?.baseColors?.[variant]?.[base] !== undefined)
      ));
    if (complete) {
      return theme;
    }

    const mode = nativeThemeMode(theme) ?? this._currentAppearanceMode();
    const viewerDefinition = this._themeDefinitionFromViewer();
    const baseDefinition = viewerDefinition.mode === mode
      ? viewerDefinition
      : themeForMode(viewerDefinition, mode);
    const baseSections = Object.fromEntries(
      themeSectionNames.map((section) => [section, baseDefinition[section]]),
    );
    const definition = mergeThemeValues(baseSections, theme);
    definition.mode = mode;
    return definition;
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
      throw new Error('Theme ID must be a non-empty string.');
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
    this._applyComponent(this.viewer.centerLine, theme.centerLine, ['color']);
    this._applySequence(theme.sequence);
    this._applyAnnotation(theme.annotation);
    this._applyLegend(theme.legend);
    this._applyCaptions(theme.captions);
    this._applyLegendItems(theme.legendItems);
  }

  _applySequence(themeSection) {
    this._applyComponent(this.viewer.sequence, themeSection, ['color']);
    this._applySequenceBaseColors(themeSection);
  }

  _applySequenceBaseColors(themeSection) {
    const themeBaseColors = mergeBaseColors(
      DEFAULT_BASE_COLORS,
      themeSection?.baseColors || {},
    );
    const baseColors = mergeBaseColors(
      themeBaseColors,
      this._overrides.sequence.baseColors,
    );
    this._applyComponent(this.viewer.sequence, {baseColors}, ['baseColors']);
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
      component.update(attributes);
    }
  }

  _applyAnnotation(themeSection) {
    if (this.viewer.annotation?.color === undefined) {
      return;
    }
    this._applyComponent(this.viewer.annotation, themeSection, ['color'], ['color']);
  }

  _applyLegend(themeSection) {
    if (!themeSection || typeof themeSection !== 'object') {
      return;
    }
    const attributes = {};
    if (hasOwn(themeSection, 'backgroundColor')) {
      attributes.backgroundColor = colorWithOpacity(
        themeSection.backgroundColor,
        this.viewer.legend.backgroundColor.opacity,
      );
    }
    if (hasOwn(themeSection, 'defaultFontColor')) {
      attributes.defaultFontColor = themeSection.defaultFontColor;
    }
    if (Object.keys(attributes).length) {
      this.viewer.legend.update(attributes);
    }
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
        track.update({color});
      }
      return;
    }
    if (trackColor !== undefined) {
      track.update({color: trackColor});
    }
    if (slotColor !== undefined) {
      slot.update({color: slotColor});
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
      updates[caption.cgvID] = {
        ...(hasBackgroundColor && {
          backgroundColor: colorWithOpacity(
            themeSection.backgroundColor,
            caption.backgroundColor.opacity,
          ),
        }),
        ...(hasFontColor && {fontColor: themeSection.fontColor}),
      };
    });
    this.viewer.updateCaptions(updates);
  }

  _resetLegendColorState() {
    this._legendColorState = undefined;
  }

  _createLegendColorState(themeSection) {
    const colors = normalizedLegendColors(themeSection.colors);
    const palette = uniqueColors(Array.isArray(themeSection.palette) ? themeSection.palette : []);
    const backgrounds = [
      colorValue(this.viewer.settings.backgroundColor),
      colorValue(this.viewer.legend.backgroundColor),
    ];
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
    Object.values(colors).forEach((color) => {
      if (color !== undefined && color !== null) {
        state.usedColors.add(colorKey(color));
      }
    });
    Object.keys(this._overrides.legendItems).forEach((name) => {
      const color = this._resolvedLegendItemOverride(name);
      if (color !== undefined && color !== null) {
        state.usedColors.add(colorKey(color));
      }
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
      state.assignments.set(name, candidate);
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
        state.assignments.set(name, assignedColor);
        state.usedColors.add(colorKey(assignedColor));
      }
    });
  }

  _applyLegendItems(themeSection, items = this.viewer.legend.items()) {
    if (!themeSection || typeof themeSection !== 'object' || !items?.length) {
      return;
    }

    const hasCurrentState = this._legendColorState?.themeSection === themeSection;
    const state = hasCurrentState
      ? this._legendColorState
      : this._createLegendColorState(themeSection);
    const assignmentItems = hasCurrentState ? items : this.viewer.legend.items();
    const itemNames = Array.from(new Set(
      assignmentItems.map((item) => normalizeLegendName(item.name)),
    ));
    this._assignOrderedLegendNames(itemNames);
    const namesToAssign = itemNames
      .filter((name) => !hasOwn(state.colors, name) && !state.assignments.has(name))
      .sort();
    this._assignLegendNames(namesToAssign);

    items.forEach((item) => {
      const attributes = {};
      const normalizedName = normalizeLegendName(item.name);
      const overrideColor = this._resolvedLegendItemOverride(item.name);
      const swatchColor = overrideColor ?? (
        hasOwn(state.colors, normalizedName)
          ? state.colors[normalizedName]
          : state.assignments.get(normalizedName)
      );
      if (swatchColor !== undefined && swatchColor !== null) {
        attributes.swatchColor = swatchColor;
      }
      if (hasOwn(themeSection, 'fontColor')) {
        attributes.fontColor = themeSection.fontColor === null
          ? undefined
          : themeSection.fontColor;
      }
      if (Object.keys(attributes).length) {
        item.update(attributes);
      }
    });
  }

  _captureColors() {
    return {
      settings: colorAttributes(this.viewer.settings, ['backgroundColor', 'borderColor']),
      backbone: colorAttributes(this.viewer.backbone, ['color', 'colorAlternate']),
      ruler: colorAttributes(this.viewer.ruler, ['color']),
      dividers: {
        track: colorAttributes(this.viewer.dividers.track, ['color']),
        slot: colorAttributes(this.viewer.dividers.slot, ['color']),
      },
      centerLine: colorAttributes(this.viewer.centerLine, ['color']),
      sequence: {
        ...colorAttributes(this.viewer.sequence, ['color']),
        baseColors: copyBaseColors(this.viewer.sequence.baseColors),
      },
      annotation: colorAttributes(this.viewer.annotation, ['color']),
      legend: colorAttributes(this.viewer.legend, ['backgroundColor', 'defaultFontColor']),
      captions: Array.from(this.viewer.captions(), (caption) => ({
        cgvID: caption.cgvID,
        ...colorAttributes(caption, ['backgroundColor', 'fontColor']),
      })),
      legendItems: Array.from(this.viewer.legend.items(), (item) => ({
        cgvID: item.cgvID,
        swatchColor: colorValue(item.swatchColor),
        fontColor: item.usingDefaultFontColor ? undefined : colorValue(item.fontColor),
      })),
    };
  }

  _captureAddedCaptions(captions) {
    if (!this._original) {
      return;
    }
    const originalCaptions = this._original.colors.captions;
    captions.forEach((caption) => {
      if (originalCaptions.some((entry) => entry.cgvID === caption.cgvID)) {
        return;
      }
      originalCaptions.push({
        cgvID: caption.cgvID,
        ...colorAttributes(caption, ['backgroundColor', 'fontColor']),
      });
    });
  }

  _captureAddedLegendItems(items) {
    if (!this._original) {
      return;
    }
    const originalLegendItems = this._original.colors.legendItems;
    items.forEach((item) => {
      if (originalLegendItems.some((entry) => entry.cgvID === item.cgvID)) {
        return;
      }
      originalLegendItems.push({
        cgvID: item.cgvID,
        swatchColor: colorValue(item.swatchColor),
        fontColor: item.usingDefaultFontColor ? undefined : colorValue(item.fontColor),
      });
    });
  }

  _applySnapshot(snapshot) {
    this._applyComponent(this.viewer.settings, snapshot.settings, ['backgroundColor', 'borderColor']);
    this._applyComponent(this.viewer.backbone, snapshot.backbone, ['color', 'colorAlternate']);
    this._applyComponent(this.viewer.ruler, snapshot.ruler, ['color']);
    this._applyDividers(snapshot.dividers);
    this._applyComponent(this.viewer.centerLine, snapshot.centerLine, ['color']);
    this._applyComponent(this.viewer.sequence, snapshot.sequence, ['color', 'baseColors']);
    this._applyComponent(this.viewer.annotation, snapshot.annotation, ['color']);
    this._applyComponent(this.viewer.legend, snapshot.legend, ['backgroundColor', 'defaultFontColor']);

    snapshot.captions.forEach(({cgvID, ...attributes}) => {
      const caption = this.viewer.objects(cgvID);
      if (caption?.toString() === 'Caption') {
        caption.update(attributes);
      }
    });
    snapshot.legendItems.forEach(({cgvID, ...attributes}) => {
      const item = this.viewer.objects(cgvID);
      if (item?.toString() === 'LegendItem') {
        item.update(attributes);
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
