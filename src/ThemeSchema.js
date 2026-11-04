// Compact theme schema 1. Tuples exist only at this persistence boundary.
import {color as d3Color} from 'd3';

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
  if (!Array.isArray(value) || value.length !== 2) {
    throw new ThemeDataError(`Theme ${path} requires a light/dark color pair.`);
  }
  return {light: colorAt(value[0], path, nullable), dark: colorAt(value[1], path, nullable)};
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
const indexedPair = (value, palette, path, nullable = false) => {
  if (typeof value !== 'number') return pairAt(value, path, nullable);
  const index = indexAt(value, palette, path);
  return {light: palette.light[index], dark: palette.dark[index]};
};
const sourceTuple = source => [source.color, source.authoredMode];

/**
 * Normalize category names, preserving numbered suffixes and GC skew signs.
 * Does not mutate the input.
 * @param {*} name - Category name.
 * @returns {String} Semantic category key.
 * @example normalizeLegendName(' Repeat_region-2 '); // 'repeat region 2'
 */
export const normalizeLegendName = name => {
  let normalized = `${name ?? ''}`.trim().toLowerCase();
  const direction = normalized.match(/[+-]$/)?.[0] || '';
  if (direction) normalized = normalized.slice(0, -1);
  return normalized.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() + direction;
};

/**
 * Resolve an expanded authoring definition once into complete named profiles.
 * Preserves seed positions, nullable defaults, and input objects.
 * @param {Object} definition - Materialized expanded definition.
 * @param {Function} resolve - Existing appearance resolver.
 * @returns {Object} Expanded definition with complete light/dark colorModes.
 * @private
 */
export const normalizeThemeDefinition = (definition, resolve) => {
  const colorModes = Object.fromEntries(appearances.map(mode => {
    const resolved = resolve(definition, mode);
    const profile = {};
    properties.forEach(([, path]) => {
      const value = read(resolved, path)
        ?? (path.startsWith('dividers.') ? resolved.dividers.color : null);
      write(profile, path, value);
    });
    profile.dividers.color = profile.dividers.track.color;
    profile.legendItems.palette = [...resolved.legendItems.palette];
    profile.legendItems.colors = Object.fromEntries(Object.entries(resolved.legendItems.colors)
      .map(([name, color]) => [normalizeLegendName(name), color]));
    if (resolved.primaryColor !== undefined) profile.primaryColor = resolved.primaryColor;
    return [mode, profile];
  }));
  paletteAt(Object.fromEntries(appearances.map(mode => [mode, colorModes[mode].legendItems.palette])));
  const native = colorModes[definition.mode];
  return {
    ...(definition.id !== undefined && {id: definition.id}),
    ...(definition.name !== undefined && {name: definition.name}),
    ...(definition.description !== undefined && {description: definition.description}),
    mode: definition.mode,
    ...native,
    legendItems: {...native.legendItems,
      ...(definition.legendItems.colorOrder !== undefined && {colorOrder: [...definition.legendItems.colorOrder]}),
    },
    colorModes,
  };
};

/**
 * Encode a normalized expanded definition as a self-contained compact policy.
 * Does not mutate the definition. Equality compares RGB and nullable semantics.
 * @param {Object} definition - Normalized runtime definition.
 * @param {Function} sameColor - RGB equality predicate retaining transparent RGB.
 * @returns {Object} Compact policy without map-specific mode or sources.
 * @private
 */
export const encodeThemeDefinition = (definition, sameColor) => {
  const modes = definition.colorModes;
  const pair = path => appearances.map(mode => read(modes[mode], path));
  const equal = (a, b) => a.every((color, i) => sameColor(color, b[i]));
  const colors = Object.fromEntries(Object.entries(roles).map(([role, path]) => [role, pair(path)]));
  const componentDefaults = {};
  properties.forEach(([compact, path, role]) => {
    const value = pair(path);
    if (!equal(value, role ? colors[role] : [null, null])) write(componentDefaults, compact, value);
  });
  const palette = Object.fromEntries(appearances.map(mode => [mode, [...modes[mode].legendItems.palette]]));
  const compressPair = value => {
    const index = palette.light.findIndex((color, i) => equal(value, [color, palette.dark[i]]));
    return index < 0 ? value : index;
  };
  const legendColors = Object.fromEntries(entries(modes.light.legendItems.colors)
    .map(([name]) => [name, compressPair(appearances.map(mode => modes[mode].legendItems.colors[name]))]));
  return {
    ...(definition.id !== undefined && {id: definition.id}),
    ...(definition.name !== undefined && {name: definition.name}),
    defaultMode: definition.mode,
    colors,
    ...(Object.keys(componentDefaults).length && {componentDefaults}),
    palette,
    ...(definition.primaryColor !== undefined && {primary: compressPair(pair('primaryColor'))}),
    legendColors,
    ...(definition.legendItems.colorOrder !== undefined && {colorOrder: [...definition.legendItems.colorOrder]}),
  };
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
 * Returns named runtime data and never registers a preset or mutates a map.
 * @param {Object} data - Saved cgview.theme metadata.
 * @returns {Object} Expanded definition, selected mode, overrides, assignments.
 * @throws {ThemeDataError} For unsupported schemas or malformed metadata.
 * @private
 */
export const decodeTheme = data => {
  objectAt(data, 'metadata');
  if (data.schemaVersion !== 1) throw new ThemeDataError('Expected compact theme schemaVersion 1.');
  const mode = modeAt(data.mode, 'mode', ['default', ...appearances]);
  const defaultMode = modeAt(data.defaultMode, 'defaultMode');
  for (const key of ['id', 'name']) {
    if (own(data, key) && (typeof data[key] !== 'string' || !data[key].trim())) {
      throw new ThemeDataError(`Theme ${key} must be a non-empty string.`);
    }
  }
  const palette = paletteAt(data.palette);
  objectAt(data.colors, 'colors');
  const colors = Object.fromEntries(Object.keys(roles).map(role => [role, pairAt(data.colors[role], `colors.${role}`)]));
  const defaults = propertyMap(data.componentDefaults === undefined ? {} : data.componentDefaults,
    properties, pairAt, 'componentDefaults');
  const named = Object.fromEntries(entries(objectAt(data.legendColors, 'legendColors'))
    .map(([name, value]) => [normalizeLegendName(name), indexedPair(value, palette, `legendColors.${name}`, true)]));
  const primary = own(data, 'primary') && indexedPair(data.primary, palette, 'primary');
  if (own(data, 'colorOrder') && (!Array.isArray(data.colorOrder)
    || Array.from(data.colorOrder).some(name => typeof name !== 'string'))) {
    throw new ThemeDataError('Theme colorOrder must be an array of names.');
  }
  const colorModes = Object.fromEntries(appearances.map(appearance => {
    const profile = {};
    properties.forEach(([, path, role]) => {
      write(profile, path, (read(defaults, path) || colors[role])?.[appearance] ?? null);
    });
    profile.dividers.color = profile.dividers.track.color;
    profile.legendItems.palette = palette[appearance];
    profile.legendItems.colors = Object.fromEntries(entries(named).map(([name, pair]) => [name, pair[appearance]]));
    if (primary) profile.primaryColor = primary[appearance];
    return [appearance, profile];
  }));
  const native = colorModes[defaultMode];
  const definition = {
    ...(own(data, 'id') && {id: data.id}),
    ...(own(data, 'name') && {name: data.name}),
    mode: defaultMode,
    ...native,
    legendItems: {...native.legendItems, ...(own(data, 'colorOrder') && {colorOrder: [...data.colorOrder]})},
    colorModes,
  };
  return {definition, mode, overrides: decodeThemeOverrides(data.overrides),
    assignments: decodeLegendAssignments(data.legendAssignments, palette)};
};
