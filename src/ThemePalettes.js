// Reviewed light/dark seed palettes. Positions are paired across appearances.
// Named biological colors are materialized separately by createTheme.
// The artistic palettes were adapted from Genome Artistry (MIT), by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
// Colorblind retains the Petroff10 palette: https://github.com/mpetroff/accessible-color-cycles

const themePalettes = {
  classic: {
    light: [
      '#1f78b4', '#33a02c', '#e31a1c', '#e5740c', '#6a3d9a', '#b15928',
      '#739aae', '#74a04f', '#d77a7a', '#c28a3c', '#a38dae', '#969938',
    ],
    dark: [
      '#1f78b4', '#33a02c', '#e31a1c', '#ff7f00', '#8d5dbe', '#b15928',
      '#a6cee3', '#b2df8a', '#fb9a99', '#fdbf6f', '#cab2d6', '#ffff99',
    ],
  },
  modern: {
    light: [
      '#4e79a7', '#cb803b', '#e15759', '#5b9c97', '#59a14f', '#edc948',
      '#b07aa1', '#d37580', '#9c755f', '#7f8c8d',
    ],
    dark: [
      '#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948',
      '#b07aa1', '#ff9da7', '#9c755f', '#7f8c8d',
    ],
  },
  vibrant: {
    light: [
      '#0088ff', '#ed007c', '#00a843', '#c9850d', '#6746ff', '#ed6500',
      '#b620e0', '#009f98', '#eb274c', '#7d9e00',
    ],
    dark: [
      '#0088ff', '#ed007c', '#00a843', '#df9300', '#7452f8', '#ed6500',
      '#b924e3', '#009f98', '#eb274c', '#7d9e00',
    ],
  },
  colorblind: {
    light: [
      '#3f90da', '#ffa90e', '#bd1f01', '#94a4a2', '#832db6', '#a96b59',
      '#e76300', '#b9ac70', '#717581', '#92dadd',
    ],
    dark: [
      '#3f90da', '#ffa90e', '#d33814', '#94a4a2', '#9f48d2', '#a96b59',
      '#e76300', '#b9ac70', '#717581', '#92dadd',
    ],
  },
  arctic: {
    light: [
      '#0d4080', '#387c94', '#1d4ed8', '#07245c', '#1a6fa8', '#3a9fc8',
      '#7e609a', '#96701d',
    ],
    dark: [
      '#75b8ef', '#acdceb', '#789bfa', '#616daf', '#2776b0', '#3a9fc8',
      '#c9b2de', '#e2bc60',
    ],
  },
  aurora: {
    light: [
      '#12856d', '#6d28b7', '#4d762c', '#526b7a', '#2563eb', '#b52b60',
      '#087f8c', '#96701d',
    ],
    dark: [
      '#7ee8c4', '#b49adf', '#a9ce75', '#9fb9c9', '#60a5fa', '#ee8bb0',
      '#22b8c8', '#e2bc60',
    ],
  },
  bioluminescence: {
    light: [
      '#098776', '#9a32a8', '#387c94', '#52607d', '#4d762c', '#2563eb',
      '#96701d', '#7e609a',
    ],
    dark: [
      '#00bfa5', '#db8ce0', '#acdceb', '#a4aec3', '#a9ce75', '#60a5fa',
      '#e2bc60', '#c9b2de',
    ],
  },
  blueprint: {
    light: [
      '#156aab', '#96701d', '#387c94', '#6597b5', '#4998c8', '#1e6699',
      '#7e609a', '#5f7451',
    ],
    dark: [
      '#4d99d8', '#e2bc60', '#acdceb', '#9ed0f0', '#5ba8d9', '#1e6699',
      '#c9b2de', '#a9c391',
    ],
  },
  botanical: {
    light: [
      '#2d7025', '#7e367c', '#6b7626', '#174f12', '#48923a', '#72b357',
      '#526b7a', '#96701d',
    ],
    dark: [
      '#85c86a', '#bc79b7', '#b9ce6a', '#487e3e', '#48923a', '#72b357',
      '#9fb9c9', '#e2bc60',
    ],
  },
  copper: {
    light: [
      '#a85720', '#187d73', '#93642b', '#c7803a', '#b5651d', '#8b4513',
      '#7e367c', '#6b7626',
    ],
    dark: [
      '#e69a5a', '#50b8a8', '#d2b47b', '#cd853f', '#b5651d', '#8b4513',
      '#bc79b7', '#b9ce6a',
    ],
  },
  crystal: {
    light: [
      '#167cae', '#6d28b7', '#087f8c', '#6396b6', '#2288ee', '#1144aa',
      '#96701d', '#5f7451',
    ],
    dark: [
      '#55bbff', '#b49adf', '#22b8c8', '#aaddff', '#2288ee', '#1144aa',
      '#e2bc60', '#a9c391',
    ],
  },
  daylight: {
    light: [
      '#1558a0', '#b64e23', '#087f8c', '#52607d', '#4d762c', '#96701d',
      '#7e367c', '#7e609a',
    ],
    dark: [
      '#75a9e2', '#ef9a68', '#22b8c8', '#a4aec3', '#a9ce75', '#e2bc60',
      '#bc79b7', '#c9b2de',
    ],
  },
  deep_crimson: {
    light: [
      '#ee1166', '#099eb0', '#de6a9d', '#bb0045', '#660030', '#b85c8e',
      '#3d0018',
    ],
    dark: [
      '#ee1166', '#00e5ff', '#ff88bb', '#bb0045', '#660030', '#d979a9',
      '#3d0018',
    ],
  },
  deep_ocean: {
    light: [
      '#087d96', '#bc4c40', '#1d4ed8', '#6997a6', '#099fb9', '#0e7490',
      '#6d28b7', '#856c4f',
    ],
    dark: [
      '#35bed8', '#ed9b8b', '#789bfa', '#bfefff', '#06b6d4', '#0e7490',
      '#b49adf', '#f5e5c5',
    ],
  },
  forest: {
    light: [
      '#216636', '#875580', '#4d762c', '#44a245', '#3a8c3a', '#2d6a2d',
      '#52607d', '#8f2541',
    ],
    dark: [
      '#70b87b', '#b98bb6', '#a9ce75', '#52b052', '#3a8c3a', '#2d6a2d',
      '#a4aec3', '#d8667c',
    ],
  },
  glacier: {
    light: [
      '#145c7a', '#526b7a', '#1d4ed8', '#063d54', '#2a7fa0', '#5da0bd',
      '#7e609a', '#6b7626',
    ],
    dark: [
      '#6fbbcf', '#9fb9c9', '#789bfa', '#4b7690', '#2a7fa0', '#5da0bd',
      '#c9b2de', '#b9ce6a',
    ],
  },
  heatwave: {
    light: [
      '#986c12', '#bc4c40', '#856c4f', '#f16104', '#cc3300', '#880000',
      '#7e367c', '#6b7626',
    ],
    dark: [
      '#f7c43c', '#ed9b8b', '#f5e5c5', '#ff6600', '#cc3300', '#880000',
      '#bc79b7', '#b9ce6a',
    ],
  },
  infrared: {
    light: [
      '#b51ca4', '#4d762c', '#7e367c', '#52607d', '#6d28b7', '#bc4c40',
      '#96701d', '#087f8c',
    ],
    dark: [
      '#e34bc3', '#a9ce75', '#bc79b7', '#a4aec3', '#b49adf', '#ed9b8b',
      '#e2bc60', '#22b8c8',
    ],
  },
  ink: {
    light: [
      '#2a2a6e', '#a85720', '#0276b0', '#646568', '#9a32a8', '#0f766e',
      '#b52b60', '#96701d',
    ],
    dark: [
      '#a4a8df', '#e69a5a', '#7dd3fc', '#b1b4ba', '#db8ce0', '#2dd4bf',
      '#ee8bb0', '#e2bc60',
    ],
  },
  iron_oxide: {
    light: [
      '#ac4b12', '#187d73', '#93642b', '#7a6652', '#9f3320', '#6b7626',
      '#52607d', '#6d28b7',
    ],
    dark: [
      '#c45200', '#50b8a8', '#d2b47b', '#baa994', '#db7560', '#b9ce6a',
      '#a4aec3', '#b49adf',
    ],
  },
  lava_flow: {
    light: [
      '#c35313', '#646568', '#a93626', '#d85c0a', '#96701d', '#a9430d',
      '#0f766e', '#8f2541',
    ],
    dark: [
      '#ff8c3c', '#b1b4ba', '#ed705c', '#ff9a3c', '#e2bc60', '#e86f20',
      '#2dd4bf', '#d8667c',
    ],
  },
  magma_ocean: {
    light: [
      '#b34f28', '#6d28b7', '#96701d', '#c78012', '#c0392b', '#7b2d8b',
      '#7e609a', '#6f6255',
    ],
    dark: [
      '#e7784e', '#b49adf', '#e2bc60', '#f39c12', '#c0392b', '#7b2d8b',
      '#c9b2de', '#b8a58c',
    ],
  },
  neon_cyber: {
    light: [
      '#347a14', '#087f8c', '#6d28b7', '#52607d', '#a85720', '#b52b60',
      '#96701d', '#1d4ed8',
    ],
    dark: [
      '#9bef2e', '#22b8c8', '#b49adf', '#a4aec3', '#e69a5a', '#ee8bb0',
      '#e2bc60', '#789bfa',
    ],
  },
  obsidian: {
    light: [
      '#555773', '#946a1c', '#8a5d99', '#777a88', '#187d73', '#96636f',
      '#6f6255', '#3f6797',
    ],
    dark: [
      '#b0b0cc', '#c6aa6b', '#c596d0', '#778399', '#50b8a8', '#ca9daa',
      '#b8a58c', '#7c9fc8',
    ],
  },
  quantum: {
    light: [
      '#0078b5', '#96701d', '#6d28b7', '#52607d', '#0f766e', '#bc4c40',
      '#b52b60', '#387c94',
    ],
    dark: [
      '#35b8ff', '#e2bc60', '#b49adf', '#a4aec3', '#2dd4bf', '#ed9b8b',
      '#ee8bb0', '#acdceb',
    ],
  },
  radiant_ocean: {
    light: [
      '#1d4ed8', '#b95b0a', '#387c94', '#52607d', '#0f766e', '#b91c1c',
      '#96701d', '#6d28b7',
    ],
    dark: [
      '#2563eb', '#fb923c', '#acdceb', '#a4aec3', '#2dd4bf', '#f87171',
      '#e2bc60', '#b49adf',
    ],
  },
  sepia: {
    light: [
      '#5c2e0a', '#28568d', '#93642b', '#7a6652', '#6b7626', '#a74a22',
      '#7e367c', '#187d73',
    ],
    dark: [
      '#bb8450', '#759acb', '#d2b47b', '#baa994', '#b9ce6a', '#d87743',
      '#bc79b7', '#50b8a8',
    ],
  },
  solar_flare: {
    light: [
      '#987000', '#6d28b7', '#856c4f', '#52607d', '#a85720', '#2563eb',
      '#bc4c40', '#6b7626',
    ],
    dark: [
      '#ffd45a', '#b49adf', '#f5e5c5', '#a4aec3', '#e69a5a', '#60a5fa',
      '#ed9b8b', '#b9ce6a',
    ],
  },
  supernova: {
    light: [
      '#cf3624', '#0276b0', '#856c4f', '#cf7b02', '#aa0066', '#330088',
      '#6d28b7', '#0f766e',
    ],
    dark: [
      '#ff594b', '#7dd3fc', '#f5e5c5', '#ff9900', '#aa0066', '#330088',
      '#b49adf', '#2dd4bf',
    ],
  },
};

export default themePalettes;
