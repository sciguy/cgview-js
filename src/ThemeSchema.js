//////////////////////////////////////////////////////////////////////////////
// ThemeSchema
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

// Validate theme definitions and convert between the colors used by the
// viewer and the compact theme data saved in map JSON.

import { color as d3Color } from 'd3';

/** @private */
export class ThemeDataError extends Error {}

const appearances = ['light', 'dark'];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const entries = object => Object.entries(object).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
const read = (object, path) => path.split('.').reduce((value, key) => (
  value && own(value, key) ? value[key] : undefined
), object);
const write = (object, path, value) => {
  const keys = path.split('.');
  const last = keys.pop();
  const parent = keys.reduce((target, key) => {
    if (!own(target, key)) target[key] = Object.create(null);
    return target[key];
  }, object);
  Object.defineProperty(parent, last, {value, enumerable: true, writable: true, configurable: true});
};

// [compact path, expanded property, shared role, nullable]
const properties = [
  ['settings.backgroundColor', 'settings.backgroundColor', 'background'],
  ['settings.borderColor', 'settings.borderColor', null, true],
  ['backbone.color', 'backbone.color', 'backbone'],
  ['backbone.colorAlternate', 'backbone.colorAlternate', 'muted'],
  ['ruler', 'ruler.color', 'foreground'],
  ['annotation', 'annotation.color', 'foreground', true],
  ['dividers.track', 'dividers.track.color', 'muted'],
  ['dividers.slot', 'dividers.slot.color', 'muted'],
  ['legend.backgroundColor', 'legend.backgroundColor', 'panel'],
  ['legend.defaultFontColor', 'legend.defaultFontColor', 'foreground'],
  ['captions.backgroundColor', 'captions.backgroundColor', 'panel'],
  ['captions.fontColor', 'captions.fontColor', 'foreground'],
  ['legendItemFonts', 'legendItems.fontColor', null, true],
];
const roles = {
  background: 'settings.backgroundColor',
  panel: 'captions.backgroundColor',
  foreground: 'captions.fontColor',
  muted: 'dividers.track.color',
  backbone: 'backbone.color',
};

const objectAt = (value, path) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ThemeDataError(`Theme ${path} must be an object.`);
  }
  return value;
};
const colorAt = (value, path, nullable = false) => {
  if (!(nullable && value === null) && (typeof value !== 'string' || !d3Color(value))) {
    throw new ThemeDataError(`Theme ${path} must be a valid color${nullable ? ' or null' : ''}.`);
  }
  return value;
};
const modeAt = (value, path, modes = appearances) => {
  if (!modes.includes(value)) throw new ThemeDataError(`Invalid theme ${path}: '${value}'.`);
  return value;
};
const pairAt = (value, path, nullable = false) => {
  if (nullable && value === null) return {light: null, dark: null};
  if (!Array.isArray(value) || value.length !== 2) {
    throw new ThemeDataError(`Theme ${path} requires a light/dark color pair${nullable ? ' or null' : ''}.`);
  }
  return {light: colorAt(value[0], `${path}[0]`), dark: colorAt(value[1], `${path}[1]`)};
};
const sourceAt = (value, path, nullable = false) => {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new ThemeDataError(`Theme ${path} requires a source color/authored mode tuple.`);
  }
  return {color: colorAt(value[0], path, nullable), authoredMode: modeAt(value[1], path)};
};
const indexAt = (value, palette, path) => {
  if (!Number.isInteger(value) || value < 0
    || appearances.some(mode => value >= palette[mode].length)) {
    throw new ThemeDataError(`Theme ${path} must reference a palette position in both appearances.`);
  }
  return value;
};
const paletteAt = value => {
  objectAt(value, 'palette');
  const palette = Object.fromEntries(appearances.map(mode => {
    if (!Array.isArray(value[mode])) throw new ThemeDataError(`Theme palette.${mode} must be an array.`);
    return [mode, Array.from(value[mode], color => colorAt(color, `palette.${mode}`))];
  }));
  if (palette.light.length !== palette.dark.length) {
    throw new ThemeDataError('Theme light and dark palettes must have equal lengths.');
  }
  return palette;
};
const indexedPair = (value, palette, path) => {
  if (typeof value !== 'number') return pairAt(value, path);
  const index = indexAt(value, palette, path);
  return {light: palette.light[index], dark: palette.dark[index]};
};
const sourceTuple = source => [source.color, source.authoredMode];

/**
 * Parse RGB without losing the channels of fully transparent colors.
 * @private
 */
export const parsedThemeColor = value => {
  const input = value?.toString?.() === 'Color' ? value.rgbaString : value;
  const color = d3Color(input);
  if (!color || color.opacity > 0) return color;
  const opaqueInput = String(input).trim().toLowerCase()
    .replace(/^(rgba|hsla)\((.*),[^,]*\)$/, '$1($2,1)')
    .replace(/^#([\da-f]{6})[\da-f]{2}$/, '#$1')
    .replace(/^#([\da-f]{3})[\da-f]$/, '#$1')
    .replace(/^transparent$/, '#000000');
  const opaque = d3Color(opaqueInput);
  if (opaque) opaque.opacity = color.opacity;
  return opaque || color;
};

const sameColor = (first, second) => first == null || second == null
  ? first === second
  : parsedThemeColor(first)?.copy({opacity: 1}).formatRgb()
    === parsedThemeColor(second)?.copy({opacity: 1}).formatRgb();
const samePair = (first, second) => first.every((color, index) => sameColor(color, second[index]));

/**
 * Blend a primary color equally with the Classic backbone gray for this mode.
 * @param {String|Color} value - Primary color, left unchanged.
 * @param {'light'|'dark'} mode - Map appearance.
 * @returns {String|undefined} Blended RGB hex color, or undefined for invalid input.
 * @private
 */
export const primaryBackboneColor = (value, mode) => {
  const color = parsedThemeColor(value)?.rgb();
  if (!color) return undefined;
  const target = mode === 'dark' ? 200 : 128;
  for (const channel of ['r', 'g', 'b']) color[channel] = Math.round((color[channel] + target) / 2);
  return color.formatHex();
};

const definitionKeys = ['id', 'name', 'description', 'colors',
  'componentDefaults', 'palette', 'primary', 'legendColors', 'colorOrder'];

/**
 * Normalize category names, preserving numbered suffixes and GC skew signs.
 * Does not mutate the input.
 * @param {*} name - Category name.
 * @returns {String} Semantic category key.
 * @example normalizeLegendName(' Repeat_region-2 '); // 'repeat region 2'
 */
export const normalizeLegendName = name => {
  // Expose a trailing sign before treating internal hyphens as separators.
  let normalized = `${name ?? ''}`.toLowerCase().replace(/_/g, ' ').trim();
  const direction = normalized.match(/[+-]$/)?.[0] || '';
  if (direction) normalized = normalized.slice(0, -1);
  return normalized.replace(/[-\s]+/g, ' ').trim() + direction;
};

/**
 * Validate and complete a canonical theme definition without mutating inputs.
 * Partial definitions inherit omitted colors from defaults. An authored shared
 * role replaces inherited component exceptions for that role. A supplied palette
 * or legend-color map starts its own category policy. All authored colors use
 * explicit light/dark pairs; palette references retain their positions. Scalar
 * null selects automatic borders or inherited annotation/item text in both modes.
 * @param {Object} definition - Canonical theme definition, optionally partial.
 * @param {Object} [defaults] - Complete fallback definition, normally Classic.
 * @returns {Object} Complete canonical definition, including display description.
 * @throws {ThemeDataError} For unsupported fields or invalid pairs/indices.
 * @private
 */
export const normalizeThemeDefinition = (definition, defaults) => {
  objectAt(definition, 'definition');
  for (const key of Object.keys(definition)) {
    if (!definitionKeys.includes(key) && !['sequence', 'centerLine'].includes(key)) {
      throw new ThemeDataError(`Unknown theme definition field '${key}'. Use canonical color roles and pairs.`);
    }
  }
  for (const key of ['id', 'name']) {
    if (own(definition, key) && (typeof definition[key] !== 'string' || !definition[key].trim())) {
      throw new ThemeDataError(`Theme ${key} must be a non-empty string.`);
    }
  }
  if (own(definition, 'description') && typeof definition.description !== 'string') {
    throw new ThemeDataError('Theme description must be a string.');
  }
  const authoredColors = objectAt(definition.colors === undefined ? {} : definition.colors, 'colors');
  for (const role of Object.keys(authoredColors)) {
    if (!own(roles, role)) throw new ThemeDataError(`Unknown theme colors.${role}.`);
  }
  const palette = paletteAt(definition.palette === undefined ? defaults?.palette : definition.palette);
  const primary = own(definition, 'primary')
    ? indexedPair(definition.primary, palette, 'primary') : undefined;
  const colors = Object.fromEntries(Object.keys(roles).map(role => {
    const value = role === 'backbone' && primary && !own(authoredColors, role)
      ? appearances.map(mode => primaryBackboneColor(primary[mode], mode))
      : own(authoredColors, role) ? authoredColors[role] : defaults?.colors[role];
    const pair = pairAt(value, `colors.${role}`);
    return [role, appearances.map(mode => pair[mode])];
  }));
  const authoredDefaults = propertyMap(definition.componentDefaults === undefined ? {} : definition.componentDefaults, properties, pairAt, 'componentDefaults');
  const inheritedDefaults = propertyMap(defaults?.componentDefaults ?? {}, properties, pairAt, 'componentDefaults');
  const componentDefaults = {};
  properties.forEach(([compact, path, role]) => {
    const override = read(authoredDefaults, path)
      ?? (!own(authoredColors, role) && read(inheritedDefaults, path));
    if (!override) return;
    const value = appearances.map(mode => override[mode]);
    if (!samePair(value, role ? colors[role] : [null, null])) {
      write(componentDefaults, compact, value[0] === null ? null : value);
    }
  });
  const compressPair = value => {
    const index = palette.light.findIndex((color, i) => samePair(value, [color, palette.dark[i]]));
    return index < 0 ? value : index;
  };
  const named = own(definition, 'legendColors') ? definition.legendColors
    : (own(definition, 'palette') ? {} : defaults?.legendColors) ?? {};
  const legendColors = Object.fromEntries(entries(objectAt(named, 'legendColors')).map(([name, value]) => {
    const pair = indexedPair(value, palette, `legendColors.${name}`);
    return [normalizeLegendName(name), typeof value === 'number' ? value
      : compressPair(appearances.map(mode => pair[mode]))];
  }));
  if (own(definition, 'colorOrder') && (!Array.isArray(definition.colorOrder)
    || Array.from(definition.colorOrder).some(name => typeof name !== 'string'))) {
    throw new ThemeDataError('Theme colorOrder must be an array of names.');
  }
  return {
    ...(definition.id !== undefined && {id: definition.id}),
    ...(definition.name !== undefined && {name: definition.name}),
    ...(definition.description !== undefined && {description: definition.description}),
    colors,
    ...(Object.keys(componentDefaults).length && {componentDefaults}),
    palette,
    ...(primary && {primary: typeof definition.primary === 'number' ? definition.primary
      : compressPair(appearances.map(mode => primary[mode]))}),
    legendColors,
    ...(definition.colorOrder !== undefined && {colorOrder: [...definition.colorOrder]}),
  };
};

/**
 * Copy a canonical definition for map storage, excluding display prose.
 * @private
 */
export const encodeThemeDefinition = definition => {
  const {description, ...policy} = normalizeThemeDefinition(definition);
  return policy;
};

/**
 * Resolve canonical pairs and indices into component RGB values for one appearance.
 * @private
 */
export const resolveThemeDefinition = (definition, appearance = 'light') => {
  modeAt(appearance, 'mode');
  const index = appearances.indexOf(appearance);
  const profile = {};
  properties.forEach(([compact, path, role]) => {
    const override = read(definition.componentDefaults, compact);
    const pair = override === undefined ? definition.colors[role] : override;
    write(profile, path, pair?.[index] ?? null);
  });
  const color = value => typeof value === 'number' ? definition.palette[appearance][value] : value[index];
  profile.dividers.color = profile.dividers.track.color;
  profile.legendItems.palette = [...definition.palette[appearance]];
  profile.legendItems.colors = Object.fromEntries(entries(definition.legendColors).map(([name, value]) => [name, color(value)]));
  if (own(definition, 'colorOrder')) profile.legendItems.colorOrder = [...definition.colorOrder];
  if (own(definition, 'primary')) profile.primaryColor = color(definition.primary);
  return {...Object.fromEntries(['id', 'name', 'description'].filter(key => own(definition, key)).map(key => [key, definition[key]])),
    mode: appearance, ...profile};
};

// Walk only declared property paths. Invalid stale record entries must also be
// rejected before live-record lookup; valid stale entries are pruned by callers.
const propertyMap = (value, descriptors, convert, path) => {
  const result = {};
  const visit = (value, descriptors, path) => Object.entries(objectAt(value, path)).forEach(([key, entry]) => {
    // Independent viewer/sequence settings never participate in theme state.
    if (key === 'sequence' || key === 'centerLine') return;
    const matches = descriptors.filter(([compact]) => compact.split('.')[0] === key);
    if (!matches.length) throw new ThemeDataError(`Unknown theme ${path}.${key}.`);
    const direct = matches.find(([compact]) => compact === key);
    if (direct) {
      write(result, direct[1], convert(entry, `${path}.${key}`, direct[3]));
    } else {
      const nested = matches.map(([compact, expanded, role, nullable]) => [
        compact.slice(key.length + 1), expanded, role, nullable,
      ]);
      visit(entry, nested, `${path}.${key}`);
    }
  });
  visit(value, descriptors, path);
  return result;
};

/**
 * Validate and decode compact map overrides into named runtime source objects.
 * Validates all entries, including references to records that no longer exist.
 * @param {Object} [data={}] - Compact overrides.
 * @returns {Object} Expanded component sources and separate item swatch/font maps.
 * @throws {ThemeDataError} For malformed sections, tuples, names, or indices.
 * @private
 */
export const decodeThemeOverrides = (data = {}) => {
  objectAt(data, 'overrides');
  const ordinary = Object.fromEntries(Object.entries(data)
    .filter(([key]) => !['captions', 'legendItems', 'legendItemFonts'].includes(key)));
  const result = propertyMap(ordinary, properties.filter(([key]) => !key.startsWith('captions.')
    && key !== 'legendItemFonts'), sourceAt, 'overrides');
  for (const section of ['legendItems', 'legendItemFonts', 'captions']) {
    if (!own(data, section)) continue;
    objectAt(data[section], `overrides.${section}`);
    for (const [name, value] of entries(data[section])) {
      if (section === 'captions') {
        if (!/^(0|[1-9]\d*)$/.test(name) || !Number.isSafeInteger(Number(name))) {
          throw new ThemeDataError('Theme caption indices must be nonnegative integers.');
        }
        const converted = propertyMap(value, [
          ['backgroundColor', 'backgroundColor'], ['fontColor', 'fontColor'],
        ], sourceAt, `overrides.captions.${name}`);
        if (Object.keys(converted).length) write(result, `captions.${name}`, converted);
      } else {
        // Full item names may include periods, spaces, and separators.
        if (!own(result, section)) result[section] = Object.create(null);
        result[section][name.toLowerCase()] = sourceAt(value, `overrides.${section}.${name}`, section === 'legendItemFonts');
      }
    }
  }
  return result;
};

/**
 * Encode named runtime overrides, omitting empty sections without mutation.
 * @param {Object} overrides - Expanded sources from the manager.
 * @returns {Object} Compact source tuples.
 * @private
 */
export const encodeThemeOverrides = overrides => {
  const result = {};
  properties.filter(([path]) => !path.startsWith('captions.') && path !== 'legendItemFonts')
    .forEach(([compact, expanded]) => {
      const source = read(overrides, expanded);
      if (source !== undefined) write(result, compact, sourceTuple(source));
    });
  for (const section of ['captions', 'legendItems', 'legendItemFonts']) {
    for (const [name, value] of entries(overrides[section] || {})) {
      if (!own(result, section)) result[section] = Object.create(null);
      result[section][name] = section === 'captions'
        ? Object.fromEntries(entries(value).map(([key, source]) => [key, sourceTuple(source)]))
        : sourceTuple(value);
    }
  }
  return result;
};

/**
 * Decode automatic assignments with explicit palette/source provenance.
 * @param {Object} [data={}] - Compact assignments.
 * @param {Object} palette - Validated light/dark palettes.
 * @returns {Map} Fresh named assignment variants; inputs are unchanged.
 * @private
 */
export const decodeLegendAssignments = (data = {}, palette) => new Map(
  entries(objectAt(data, 'legendAssignments')).map(([name, value]) => [normalizeLegendName(name),
    typeof value === 'number'
      ? {type: 'palette', index: indexAt(value, palette, `legendAssignments.${name}`)}
      : {type: 'source', ...sourceAt(value, `legendAssignments.${name}`)},
  ]),
);

/**
 * Encode automatic assignments without inferring provenance from RGB equality.
 * @param {Map} assignments - Runtime palette/source variants.
 * @returns {Object} Deterministically ordered compact assignments.
 * @private
 */
export const encodeLegendAssignments = assignments => Object.fromEntries(
  entries(Object.fromEntries(assignments)).map(([name, value]) => [name,
    value.type === 'palette' ? value.index : sourceTuple(value),
  ]),
);

/**
 * Decode the sole supported saved theme format, compact schema 1.
 * Returns a canonical definition and never registers a preset or mutates a map.
 * @param {Object} data - Saved cgview.theme metadata.
 * @returns {Object} Canonical definition, selected mode, overrides, assignments.
 * @throws {ThemeDataError} For unsupported schemas or malformed metadata.
 * @private
 */
export const decodeTheme = data => {
  objectAt(data, 'metadata');
  if (data.schemaVersion !== 1) throw new ThemeDataError('Expected compact theme schemaVersion 1.');
  // Resolve earlier compact prerelease saves once at the import boundary.
  // Definitions and new saves have no per-theme default appearance.
  if (own(data, 'defaultMode')) modeAt(data.defaultMode, 'defaultMode');
  const mode = modeAt(data.mode === 'default' ? data.defaultMode : data.mode, 'mode');
  objectAt(data.legendColors, 'legendColors');
  const definition = normalizeThemeDefinition(Object.fromEntries(definitionKeys
    .filter(key => key !== 'description' && own(data, key)).map(key => [key, data[key]])));
  return {definition, mode, overrides: decodeThemeOverrides(data.overrides),
    assignments: decodeLegendAssignments(data.legendAssignments, definition.palette)};
};
