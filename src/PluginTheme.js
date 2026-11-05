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

import {hcl as d3Hcl, lab as d3Lab} from 'd3';
import themePalettes from './ThemePalettes.js';
import {
  ThemeDataError, normalizeLegendName, normalizeThemeDefinition, encodeThemeDefinition,
  resolveThemeDefinition, parsedThemeColor as parsedColor, primaryBackboneColor,
  decodeTheme, decodeThemeOverrides, encodeThemeOverrides, decodeLegendAssignments, encodeLegendAssignments,
} from './ThemeSchema.js';

export {normalizeLegendName} from './ThemeSchema.js';

const pluginID = 'pluginTheme';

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
    return Object.fromEntries(Object.entries(value)
      .filter(([, entry]) => entry !== undefined && typeof entry !== 'function')
      .map(([key, entry]) => [key, copyThemeValue(entry)]));
  }
  return value;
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
  const selected = [...palette];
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

// Override identity follows CGArray legend lookup: full names are preserved,
// but comparisons are case-insensitive. Unlike semantic theme matching, this
// deliberately preserves whitespace and separators.
const legendItemNameKey = (name) => `${name ?? ''}`.toLowerCase();

const normalizedLegendColors = (overrides = {}) => Object.fromEntries(
  Object.entries(overrides).map(([name, color]) => [normalizeLegendName(name), color]),
);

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

// Presets are canonical definitions; component profiles are resolved only for drawing.
const createTheme = ({
  id, name, description, mode, backgroundColor, panelColor, foregroundColor,
  mutedColor, backboneAlternateColor, backboneColors, palettes,
}) => {
  const pair = (value, role) => appearanceModes.map(appearance => (
    appearance === mode ? value : themeModeColors[appearance][role]
  ));
  const colors = {
    background: pair(backgroundColor, 'background'),
    panel: pair(panelColor, 'panel'),
    foreground: pair(foregroundColor, 'foreground'),
    muted: pair(mutedColor, 'muted'),
    backbone: appearanceModes.map(appearance => backboneColors?.[appearance]?.color
      ?? primaryBackboneColor(palettes[appearance][0], appearance)),
  };
  const alternate = appearanceModes.map((appearance, index) => (
    backboneColors?.[appearance]?.colorAlternate
      ?? (appearance === mode ? backboneAlternateColor : colors.muted[index])
  ));
  return {
    id, name, description, defaultMode: mode, colors,
    ...(alternate.some((color, index) => color !== colors.muted[index]) && {
      componentDefaults: {backbone: {colorAlternate: alternate}},
    }),
    palette: palettes,
    primary: 0,
    legendColors: {cds: 0, trna: 1, rrna: 2, 'gc content': 3, 'gc skew+': 4, 'gc skew-': 5, orf: 6},
  };
};

// Adapted from the MIT-licensed Genome Artistry color schemes by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
const prokseeThemeSpecs = {
  arctic: {
    label: 'Arctic',
    description: 'Ice blue, cyan, cool gray, and frost-violet shadows on pale blue gray.',
    mode: 'light',
    background: '#f0f4f8',
    noHit: '#e4e8ec',
    panel: '#dce6f0',
    foreground: '#111111',
  },
  aurora: {
    label: 'Aurora',
    description: 'Emerald, mint, cyan, violet, and magenta light on midnight blue.',
    mode: 'dark',
    background: '#020810',
    noHit: '#161c23',
    panel: '#010608',
    foreground: '#ffffff',
  },
  bioluminescence: {
    label: 'Bioluminescence',
    description: 'GFP-inspired green, electric cyan, bright blue, and violet highlights on deep navy.',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    panel: '#010a10',
    foreground: '#ffffff',
  },
  blueprint: {
    label: 'Blueprint',
    description: 'Blue drawing inks, cyan, steel, and chalk with amber and green markup on navy.',
    mode: 'dark',
    background: '#071724',
    noHit: '#1b2a36',
    panel: '#040e18',
    foreground: '#ffffff',
  },
  botanical: {
    label: 'Botanical',
    description: 'Leaf, sage, and olive greens with floral plum, rose, coral, pollen gold, and bark.',
    mode: 'light',
    background: '#f8faf5',
    noHit: '#eceee9',
    panel: '#edf3e4',
    foreground: '#111111',
  },
  copper: {
    label: 'Copper',
    description: 'Copper, bronze, and rust with verdigris and seafoam patina on nearly black brown.',
    mode: 'dark',
    background: '#120a00',
    noHit: '#251e14',
    panel: '#0a0600',
    foreground: '#ffffff',
  },
  crystal: {
    label: 'Crystal',
    description: 'Sapphire, amethyst, aquamarine, and pale quartz facets on nearly black navy.',
    mode: 'dark',
    background: '#010510',
    noHit: '#151923',
    panel: '#010408',
    foreground: '#ffffff',
  },
  daylight: {
    label: 'Daylight',
    description: 'Sky blue, sunlight gold, fresh foliage, and soft coral and floral accents on white.',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    panel: '#f0f4f8',
    foreground: '#111111',
  },
  deep_crimson: {
    label: 'Deep Crimson',
    description: 'Crimson, burgundy, wine, rose, and plum on nearly black burgundy.',
    mode: 'dark',
    background: '#050002',
    noHit: '#191416',
    panel: '#08000a',
    foreground: '#ffffff',
  },
  deep_ocean: {
    label: 'Deep Ocean',
    description: 'Deep blue, petrol, teal, and seafoam with a subdued coral accent on deep navy.',
    mode: 'dark',
    background: '#020c14',
    noHit: '#161f27',
    panel: '#010810',
    foreground: '#ffffff',
  },
  forest: {
    label: 'Forest',
    description: 'Pine, fern, moss, bark, and lichen with a muted berry accent on nearly black green.',
    mode: 'dark',
    background: '#040a04',
    noHit: '#181e18',
    panel: '#020602',
    foreground: '#ffffff',
  },
  glacier: {
    label: 'Glacier',
    description: 'Muted ice blue, blue gray, teal crevasses, and slate on pale blue gray.',
    mode: 'light',
    background: '#edf3f6',
    noHit: '#e1e7ea',
    panel: '#d8e8f0',
    foreground: '#111111',
  },
  heatwave: {
    label: 'Heatwave',
    description: 'Hot amber, orange, coral, brick red, and sun-bleached sand on nearly black red.',
    mode: 'dark',
    background: '#050000',
    noHit: '#191414',
    panel: '#080000',
    foreground: '#ffffff',
  },
  infrared: {
    label: 'Infrared',
    description: 'Violet, crimson, magenta, pink, and plum with warm coral on nearly black purple.',
    mode: 'dark',
    background: '#08000c',
    noHit: '#1c141f',
    panel: '#050008',
    foreground: '#ffffff',
  },
  ink: {
    label: 'Ink',
    description: 'Indigo, blue-black, violet ink, and graphite with subdued plum, teal, and sepia accents.',
    mode: 'light',
    background: '#ffffff',
    noHit: '#f2f2f2',
    panel: '#f4f4f8',
    foreground: '#111111',
  },
  iron_oxide: {
    label: 'Iron Oxide',
    description: 'Earthy rust, brick, burnt orange, ochre, and dark iron on nearly black brown.',
    mode: 'dark',
    background: '#0e0800',
    noHit: '#211c14',
    panel: '#080500',
    foreground: '#ffffff',
  },
  lava_flow: {
    label: 'Lava Flow',
    description: 'Molten orange, scarlet, and ember colors with ash and basalt on nearly black red.',
    mode: 'dark',
    background: '#080000',
    noHit: '#1c1414',
    panel: '#050000',
    foreground: '#ffffff',
  },
  magma_ocean: {
    label: 'Magma Ocean',
    description: 'Molten copper, gold, and red with volcanic plum and violet shadows on charcoal.',
    mode: 'dark',
    background: '#0b0b0f',
    noHit: '#1f1f22',
    panel: '#080810',
    foreground: '#ffffff',
  },
  neon_cyber: {
    label: 'Neon Cyber',
    description: 'Acid green, cyan, magenta, electric violet, and fluorescent accents on nearly black.',
    mode: 'dark',
    background: '#020304',
    noHit: '#161718',
    panel: '#010203',
    foreground: '#ffffff',
  },
  obsidian: {
    label: 'Obsidian',
    description: 'Graphite, smoky violet, steel, and subdued mineral glints on dark charcoal.',
    mode: 'dark',
    background: '#08080a',
    noHit: '#1c1c1e',
    panel: '#050507',
    foreground: '#ffffff',
  },
  quantum: {
    label: 'Quantum',
    description: 'Electric blue, violet, cyan, and spectral pink and green accents on nearly black navy.',
    mode: 'dark',
    background: '#000510',
    noHit: '#141923',
    panel: '#000408',
    foreground: '#ffffff',
  },
  radiant_ocean: {
    label: 'Radiant Ocean',
    description: 'Luminous blue, turquoise, and seafoam with sunlit coral and gold on midnight blue.',
    mode: 'dark',
    background: '#03030f',
    noHit: '#171722',
    panel: '#02020c',
    foreground: '#ffffff',
  },
  sepia: {
    label: 'Sepia',
    description: 'Coffee, umber, ochre, parchment, and warm gray on an aged-paper background.',
    mode: 'light',
    background: '#f3eadb',
    noHit: '#e7ded0',
    panel: '#e8dbc8',
    foreground: '#111111',
  },
  solar_flare: {
    label: 'Solar Flare',
    description: 'Solar gold, amber, orange, scarlet, and pale heat highlights on nearly black brown.',
    mode: 'dark',
    background: '#060200',
    noHit: '#1a1614',
    panel: '#030100',
    foreground: '#ffffff',
  },
  supernova: {
    label: 'Supernova',
    description: 'Scarlet, stellar blue, gold, violet, and magenta on black.',
    mode: 'dark',
    background: '#000000',
    noHit: '#141414',
    panel: '#050505',
    foreground: '#ffffff',
  },
};

const prokseeThemes = Object.entries(prokseeThemeSpecs)
  .reduce((themes, [id, scheme]) => {
    themes[id] = createTheme({
      id,
      name: scheme.label,
      description: scheme.description,
      mode: scheme.mode,
      backgroundColor: scheme.background,
      panelColor: scheme.panel,
      foregroundColor: scheme.foreground,
      mutedColor: scheme.noHit,
      backboneAlternateColor: scheme.noHit,
      palettes: themePalettes[id],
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
    description: 'Traditional feature colors with deep blue tRNA and lime green ORF.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#ffffff',
    foregroundColor: '#000000',
    mutedColor: '#808080',
    backboneColors: {
      light: {color: '#808080', colorAlternate: '#c8c8c8'},
      dark: {color: '#c8c8c8', colorAlternate: '#808080'},
    },
    palettes: themePalettes.classic,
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
    palettes: themePalettes.modern,
  }),
  vibrant: createTheme({
    id: 'vibrant',
    name: 'Vibrant',
    description: 'Saturated blue, pink, green, amber, and violet with indigo and mint accents on white.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#ffffff',
    foregroundColor: '#172033',
    mutedColor: '#6b7280',
    backboneAlternateColor: '#cbd5e1',
    palettes: themePalettes.vibrant,
  }),
  colorblind: createTheme({
    id: 'colorblind',
    name: 'Colorblind',
    description: 'Petroff10-based colors extended with navy/lavender and rose/pink accents.',
    mode: 'light',
    backgroundColor: '#ffffff',
    panelColor: '#f7f7f7',
    foregroundColor: '#000000',
    mutedColor: '#777777',
    backboneAlternateColor: '#bbbbbb',
    palettes: themePalettes.colorblind,
  }),
  ...prokseeThemes,
};

const defaultThemeMode = (theme) => {
  if (theme.defaultMode !== undefined) return theme.defaultMode;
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
 * Resolve a canonical theme definition into component colors for one appearance.
 * Omitted definition fields inherit Classic; authored pairs remain exact.
 * Returns a drawing/preview profile without mutating the reusable definition.
 * @param {Object} theme - Canonical definition with shared roles and paired palettes.
 * @param {'default'|'light'|'dark'} [mode='default'] - Requested appearance.
 * @returns {Object} Resolved component colors, named legend colors, and palette.
 * @throws {ThemeDataError} For invalid definitions or modes.
 * @example
 * const lightAurora = themeForMode(Themes.aurora, 'light');
 */
export const themeForMode = (theme, mode = 'default') => (
  resolveThemeDefinition(normalizeThemeDefinition(copyThemeValue(theme), Themes.classic), mode)
);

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
const sameThemeValue = (first, second, compareColors = false) => {
  if (first === second) return true;
  if (compareColors && typeof first === 'string' && typeof second === 'string') return sameColor(first, second);
  if (!first || !second || typeof first !== 'object' || typeof second !== 'object'
    || Array.isArray(first) !== Array.isArray(second)) return false;
  if (Array.isArray(first) && first.length !== second.length) return false;
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length
    && keys.every(key => hasOwn(second, key) && sameThemeValue(first[key], second[key], compareColors));
};

/**
 * Per-viewer theme API installed as `cgv.theme` by the standard ThemePlugin.
 * Applying a theme updates the map's actual color properties and redraws by
 * default, so themed colors are included in JSON, SVG, and image exports.
 *
 * Built-in themes include `classic`, `modern`, `vibrant`, and `colorblind`, plus
 * 25 additional themes, all with 12 paired light/dark seed colors, from the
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
 * The `definition`, `current`, and `themes` getters return detached deep copies.
 * Edit a definition copy and pass it to `apply()` or `register()` to use changes.
 * Resolved profiles returned by apply/mode methods and theme-update events are
 * also detached; editing them does not change the manager or map.
 * Definitions use the same canonical color policy as compact saved map themes:
 * `defaultMode`, shared `colors`, sparse `componentDefaults`, paired `palette`,
 * optional `primary`, named `legendColors`, and optional `colorOrder`.
 * Optional `id`, `name`, and `description` support theme pickers. Description
 * prose stays on definitions and is omitted only from saved map JSON.
 * Every authored color is an explicit [lightColor, darkColor] pair. Primary and
 * named colors may instead reference a zero-based position in both palettes.
 * Annotation, border, and legend-item text defaults also accept scalar null for
 * inherited or automatic colors in both modes. Pairs never contain null, and
 * named legend swatches cannot be null; omit a category to use palette allocation.
 * Omitted roles inherit Classic. An authored role replaces inherited exceptions
 * for its components; explicit componentDefaults take precedence over the role.
 * A supplied palette or named-color map starts its own legend color policy.
 * Use themeForMode() to resolve a definition into component colors for previews.
 * The returned profile is for drawing, not a reusable definition.
 * `annotation.color` is applied only when the map already has an explicit
 * annotation color. Undefined annotation colors continue following features.
 * Theme colors supply RGB only; alpha remains on the map's color properties.
 * Opacity-only edits do not customize the theme. Legend text can inherit RGB
 * while retaining individual `fontColorOpacity`.
 * Automatic seed assignments follow palette positions across appearances.
 * Generated legend colors and custom foreground colors retain their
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
 * Compact schema 1 stores shared `colors`, sparse `componentDefaults`, paired
 * `palette.light`/`palette.dark` seeds, and named `legendColors`. Defaults use
 * [lightColor, darkColor] pairs or palette indices for named colors and primary.
 * Nullable component defaults use scalar null, never null-containing pairs.
 * `mode` preserves the selected default/light/dark mode; `defaultMode` records
 * the theme's native light/dark appearance. Identity is optional and independent
 * of the preset registry. Descriptions are not saved; color policy is shared with reusable definitions.
 * Map `overrides` use [sourceColor, authoredMode] tuples. Single-color ruler,
 * annotation, and divider entries are direct tuples. `legendItems` contains
 * only swatch sources; `legendItemFonts` holds explicit item text sources.
 * Inheriting items do not duplicate the legend default-font source.
 * `legendAssignments` preserves automatic palette indices or generated source
 * tuples independently of custom colors. Caption overrides use final saved
 * caption positions. Empty optional source sections are omitted.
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
 * `legendColors` supplies authoritative named pairs or palette indices, and
 * `palette` supplies seed colors for other categories. Built-in
 * themes name seven core categories: CDS, tRNA, rRNA, ORF, GC content, and GC skew+/-.
 * Available seeds are assigned without replacement and expanded with contrasting
 * HCL colors when necessary. Only present categories reserve named colors.
 * Existing automatic assignments stay stable, even if a later named or custom
 * color coincides with them. Custom themes may opt into preferred palette
 * positions using `colorOrder`; built-ins do not include this list.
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
 * // Apply a partial canonical definition.
 * cgv.theme.apply({
 *   id: 'ocean', name: 'Ocean', defaultMode: 'light',
 *   description: 'Teal and amber on cool backgrounds.',
 *   colors: {background: ['#eef8ff', '#111827']},
 *   palette: {light: ['#005f73', '#9b6500'], dark: ['#58b5c7', '#e6b858']},
 *   legendColors: {cds: 0, trna: 1}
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

  /** @returns {Object<String, Object>} Detached deep copy of registered definitions. Use register() to change a preset. */
  get themes() {
    return copyThemeValue(this._themes);
  }

  /** @returns {Object|undefined} Detached deep copy of resolved component colors for the current appearance. */
  get current() {
    return copyThemeValue(this._currentTheme);
  }

  /** @returns {Object|undefined} Detached deep copy of the canonical base definition with display metadata. Edit and apply the copy to change the active theme. */
  get definition() {
    return copyThemeValue(this._currentDefinition);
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

  /**
   * Named runtime sources: components retain property names; legendItems and
   * legendItemFonts separately map full lowercase names to {color, authoredMode}.
   * Empty sections are omitted. Use toJSON().overrides for compact apply inputs.
   * @returns {Object} Copy of the active map's runtime color overrides.
   */
  get overrides() {
    this._syncColorEdits();
    return this._serializeOverrides();
  }

  /**
   * Compare the active base definition with a registered preset or theme object.
   * Resolves omitted colors using the same defaults as apply() and ignores
   * object key order. The selected appearance mode and map-specific overrides
   * do not affect the comparison. Descriptions are display-only. Palette order,
   * identity, native mode, and explicit colorOrder remain significant.
   * Does not change the viewer or registry.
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
    const definition = this._normalizedDefinition(this._resolveTheme(themeOrId));
    const {id, name, defaultMode, colorOrder, ...colors} = encodeThemeDefinition(this._currentDefinition);
    const {id: otherId, name: otherName, defaultMode: otherMode, colorOrder: otherOrder, ...otherColors}
      = encodeThemeDefinition(definition);
    return sameThemeValue({id, name, defaultMode, colorOrder},
      {id: otherId, name: otherName, defaultMode: otherMode, colorOrder: otherOrder})
      && sameThemeValue(colors, otherColors, true);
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
   *   defaultMode: 'light',
   *   colors: {background: ['#eef8ff', '#111827']}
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
    this._themes[themeId] = this._normalizedDefinition({...theme, id: themeId, name: displayName});
    return this;
  }

  /**
   * Apply a registered theme ID or a custom theme object and redraw the map.
   * Accepts canonical definitions with shared `colors`, sparse `componentDefaults`,
   * paired `palette`, `legendColors`, optional `primary`, and optional `colorOrder`.
   * Authored colors use explicit [light, dark] pairs with two actual colors.
   * Nullable component defaults accept scalar null for both appearances.
   * Named colors and primary
   * may reference a palette position. Omitted roles inherit Classic; a supplied
   * palette or named-color map starts a separate category policy. Definitions are
   * completed independently of the map's editing history. Description stays on
   * the reusable definition and is omitted from map JSON.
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
   *   theme's defaultMode.
   * @param {Object} [options.overrides] - [sourceColor, authoredMode] tuples in the format
   *   returned by toJSON(). Captions use destination indices and legend swatches
   *   and item fonts use separate full, lowercase name maps. Replaces existing
   *   overrides. Invalid sources leave colors, state, and dirty status unchanged.
   * @param {Object} [options.legendAssignments] - Palette indices or generated
   *   [sourceColor, authoredMode] tuples keyed
   *   by normalized legend name, as returned by toJSON(). Unmatched names are ignored.
   * @returns {Object} Detached resolved component profile; the reusable definition is available as definition.
   * @example
   * cgv.theme.apply({
   *   id: 'ocean', name: 'Ocean', defaultMode: 'light',
   *   colors: {background: ['#eef8ff', '#111827']},
   *   palette: {light: ['#005f73', '#9b6500'], dark: ['#58b5c7', '#e6b858']},
   *   legendColors: {cds: 0, trna: 1}
   * });
   */
  apply(themeOrId, {draw = true, mode = this._currentMode || 'default', overrides, legendAssignments = {}} = {}) {
    const requestedTheme = this._resolveTheme(themeOrId);
    const definition = this._normalizedDefinition(requestedTheme);
    const theme = themeForMode(definition, mode);
    // Validate every supplied source before replacing the active design.
    const restoredOverrides = this._overrideRecords(decodeThemeOverrides(overrides), theme);
    const restoredAssignments = decodeLegendAssignments(legendAssignments, definition.palette);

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
    return copyThemeValue(theme);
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
   * @returns {Object} Detached resolved component profile for the active theme.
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
      return this.current;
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
    return copyThemeValue(theme);
  }

  /**
   * Toggle the active theme between light and dark, preserving its original
   * definition, custom color sources, and map opacity. From default mode,
   * switches to the opposite of the theme's declared or inferred appearance.
   * Emits theme-update and redraws unless drawing is disabled.
   *
   * @param {Object} [options] - Mode options.
   * @param {Boolean} [options.draw=true] - Redraw after updating colors.
   * @returns {Object} Detached resolved component profile for the active theme.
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
    const overrides = encodeThemeOverrides(this._serializeOverrides());
    return {
      schemaVersion: 1,
      mode: this._currentMode,
      ...encodeThemeDefinition(this._currentDefinition),
      ...(Object.keys(overrides).length && {overrides}),
      ...(this._legendAssignments.size && {
        legendAssignments: encodeLegendAssignments(this._legendAssignments),
      }),
    };
  }

  _notifyTheme(extra = {}) {
    this.viewer.trigger('theme-update', {
      theme: this.current,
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
    const {definition, mode, overrides, assignments} = decodeTheme(data);
    const theme = themeForMode(definition, mode);
    this._currentDefinition = definition;
    this._currentTheme = theme;
    this._currentId = definition.id;
    this._currentMode = mode;
    // Loaded records already have independent sources. Initialize them before
    // restoring overrides so divider-copy inheritance only applies to edits.
    this._colorEntries().forEach(({record}) => this._stateFor(record));
    this._overrideRecords(overrides).forEach(({record, key, source}) => {
      this._stateFor(record).overrides[key] = source;
    });
    this._resetLegendColorState();
    this._legendAssignments = assignments;
    this._pruneLegendAssignments();
    this._rememberLegendItemNames();
    this._reconcileColors();
    this._rememberColors();

    this._notifyTheme({loaded: true});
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
    // A manual automatic-category swatch keeps its own source, even if it
    // equals that category's seed. Only an automatic assignment owns a partner.
    const namedColors = this._currentTheme.legendItems.colors;
    const name = normalizeLegendName(record.name);
    const manualAutomaticSwatch = target.path[0] === 'legendItems' && key === 'swatchColor'
      && !hasOwn(namedColors, name);
    if (!manualAutomaticSwatch && this._sameRecordColor(color, base, record, key)) {
      delete state.overrides[key];
      this._restoreFontInheritance(record, key, base);
    } else {
      state.overrides[key] = {color, authoredMode: this._currentAppearanceMode()};
    }
  }

  _sameRecordColor(first, second, record, key) {
    if (key === 'fontColor' && record.toString() === 'LegendItem') {
      if (this._currentTheme.legendItems.fontColor !== null && (first === null || second === null)) {
        return first === second;
      }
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
    if (source.type === 'palette') return this._currentTheme.legendItems.palette[source.index];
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
      // An empty palette leaves unnamed map colors alone.
      if (key === 'swatchColor' && value === undefined) return this._recordColor(record, key);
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
        const inheritanceChanged = record.toString() === 'LegendItem' && key === 'fontColor'
          && (actual === null) !== (expected === null);
        if (inheritanceChanged) {
          const state = this._stateFor(record);
          if (actual === null && this._baseRecordColor(entry, key) === null) {
            delete state.overrides[key];
          } else {
            state.overrides[key] = {color: actual, authoredMode: this._currentAppearanceMode()};
          }
        } else if (!this._sameRecordColor(actual, expected, record, key)) {
          this._setColorOverride(record, key, actual, entry);
        } else if (!source) {
          this._restoreFontInheritance(record, key, expected);
        }
      });
    });
  }

  _serializeOverrides() {
    const serialized = {};
    this._colorEntries().forEach(({record, path}) => {
      const values = this._colorState.get(record)?.overrides || {};
      Object.entries(values).forEach(([key, source]) => {
        const targetPath = path[0] === 'legendItems'
          ? [key === 'fontColor' ? 'legendItemFonts' : 'legendItems', path[1]]
          : [...path, key];
        const last = targetPath.pop();
        const target = targetPath.reduce((object, part) => {
          if (!hasOwn(object, part)) object[part] = Object.create(null);
          return object[part];
        }, serialized);
        target[last] = {...source};
      });
    });
    return serialized;
  }

  _overrideRecords(overrides, theme = this._currentTheme) {
    const restored = [];
    this._colorEntries().forEach(({record, path, keys}) => {
      keys.forEach(key => {
        const sourcePath = path[0] === 'legendItems'
          ? [key === 'fontColor' ? 'legendItemFonts' : 'legendItems', path[1]]
          : [...path, key];
        const source = sourcePath.reduce((object, part) => (
          object && hasOwn(object, part) ? object[part] : undefined
        ), overrides);
        const redundantInheritance = path[0] === 'legendItems' && key === 'fontColor'
          && source?.color === null && theme.legendItems.fontColor === null;
        if (source !== undefined && !redundantInheritance) restored.push({record, key, source});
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

  _normalizedDefinition(theme) {
    return normalizeThemeDefinition(copyThemeValue(theme), Themes.classic);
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
    const palette = [...themeSection.palette];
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
      // Distinguish equal RGB in one appearance by the full paired policy.
      seedKeys: palette.map((color, index) => appearanceModes.map(mode =>
        colorKey(this._currentDefinition.palette[mode][index])).join('|')),
      usedSeeds: new Set(),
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
      if (!this._legendCandidateAvailable(candidate, state.colorOrderIndices.get(name))) {
        collisionNames.push(name);
        return;
      }
      this._rememberLegendAssignment(name, candidate, state.colorOrderIndices.get(name));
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
      const availableCount = new Set(candidates.flatMap((color, index) => (
        this._legendCandidateAvailable(color, index) ? [state.seedKeys[index] ?? colorKey(color)] : []
      ))).size;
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
      const unusedSeedRemains = state.palette.some((color, index) => this._legendCandidateAvailable(color, index));
      const searchLength = unusedSeedRemains
        ? Math.min(state.palette.length, candidates.length)
        : candidates.length;
      const startIndex = sequential || !searchLength
        ? 0
        : stableHash(name) % searchLength;
      let assignedColor;
      let assignedIndex;
      for (let offset = 0; offset < searchLength; offset++) {
        const candidateIndex = (startIndex + offset) % searchLength;
        const candidate = candidates[candidateIndex];
        if (this._legendCandidateAvailable(candidate, candidateIndex)) {
          assignedColor = candidate;
          assignedIndex = candidateIndex;
          break;
        }
      }
      if (assignedColor !== undefined) {
        this._rememberLegendAssignment(name, assignedColor, assignedIndex);
      }
    });
  }

  _rememberLegendAssignment(name, color, candidateIndex) {
    this._legendColorState.assignments.set(name, color);
    const seed = candidateIndex < this._legendColorState.palette.length;
    this._legendAssignments.set(name, seed
      ? {type: 'palette', index: candidateIndex}
      : {type: 'source', color, authoredMode: this._currentAppearanceMode()});
    this._reserveLegendColor(color, seed ? this._legendColorState.seedKeys[candidateIndex] : undefined);
  }

  _legendCandidateAvailable(color, index) {
    const state = this._legendColorState;
    return color !== undefined && (index < state.palette.length
      ? !state.usedSeeds.has(state.seedKeys[index]) : !state.usedColors.has(colorKey(color)));
  }

  _reserveLegendColor(color, seedKey) {
    const state = this._legendColorState;
    state.usedColors.add(colorKey(color));
    state.palette.forEach((seed, index) => {
      if (seedKey !== undefined ? state.seedKeys[index] === seedKey : sameColor(seed, color)) {
        state.usedSeeds.add(state.seedKeys[index]);
      }
    });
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
    state.usedColors = new Set();
    state.usedSeeds = new Set();
    state.assignments.forEach((color, name) => {
      const assignment = this._legendAssignments.get(name);
      this._reserveLegendColor(color, assignment.type === 'palette' ? state.seedKeys[assignment.index] : undefined);
    });
    this.viewer.legend.items().forEach((item) => {
      const source = this._colorState.get(item)?.overrides.swatchColor;
      const name = normalizeLegendName(item.name);
      let color;
      let seedKey;
      if (source) {
        color = this._resolveColorSource(source, item);
      } else if (hasOwn(state.colors, name)) {
        color = state.colors[name];
        const value = this._currentDefinition.legendColors[name];
        const pair = typeof value === 'number'
          ? appearanceModes.map(mode => this._currentDefinition.palette[mode][value]) : value;
        const key = pair.map(colorKey).join('|');
        if (state.seedKeys.includes(key)) seedKey = key;
      }
      if (color !== undefined && color !== null) {
        this._reserveLegendColor(color, seedKey);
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
      if (swatchColor !== undefined && !hasOwn(overrides, 'swatchColor')) {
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
