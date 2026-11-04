// Twelve light/dark seed colors per preset. Positions are paired across appearances.
// Named biological colors are materialized separately by createTheme.
// The artistic palettes were adapted from Genome Artistry (MIT), by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
// Colorblind extends the Petroff10 base with two CGView accents:
// https://github.com/mpetroff/accessible-color-cycles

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
      '#b07aa1', '#d37580', '#9c755f', '#7f8c8d', '#165d61', '#5b4f8a',
    ],
    dark: [
      '#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948',
      '#b07aa1', '#ff9da7', '#9c755f', '#7f8c8d', '#3ad1ea', '#a59fd7',
    ],
  },
  vibrant: {
    light: [
      '#0088ff', '#ed007c', '#00a843', '#c9850d', '#6746ff', '#ed6500',
      '#b620e0', '#009f98', '#eb274c', '#7d9e00', '#a64b12', '#3d5979',
    ],
    dark: [
      '#0088ff', '#ed007c', '#00a843', '#df9300', '#7452f8', '#ed6500',
      '#b924e3', '#009f98', '#eb274c', '#7d9e00', '#d7a94f', '#7b9cbd',
    ],
  },
  colorblind: {
    light: [
      '#3f90da', '#ffa90e', '#bd1f01', '#94a4a2', '#832db6', '#a96b59',
      '#e76300', '#b9ac70', '#717581', '#92dadd', '#24245c', '#b34d8c',
    ],
    dark: [
      '#3f90da', '#ffa90e', '#d33814', '#94a4a2', '#9f48d2', '#a96b59',
      '#e76300', '#b9ac70', '#717581', '#92dadd', '#b4b5f2', '#eea7c6',
    ],
  },
  arctic: {
    light: [
      '#0d4080', '#387c94', '#1d4ed8', '#07245c', '#1a6fa8', '#3a9fc8',
      '#7e609a', '#96701d', '#b24871', '#14785d', '#c15f21', '#252a31',
    ],
    dark: [
      '#75b8ef', '#acdceb', '#789bfa', '#616daf', '#2776b0', '#3a9fc8',
      '#c9b2de', '#e2bc60', '#ed8eae', '#57c89f', '#e89c6a', '#ffffff',
    ],
  },
  aurora: {
    light: [
      '#12856d', '#6d28b7', '#4d762c', '#526b7a', '#2563eb', '#b52b60',
      '#087f8c', '#96701d', '#b85049', '#252a31', '#d27842', '#23406c',
    ],
    dark: [
      '#7ee8c4', '#b49adf', '#a9ce75', '#9fb9c9', '#60a5fa', '#ee8bb0',
      '#22b8c8', '#e2bc60', '#ed9284', '#eeeeee', '#d18746', '#416faa',
    ],
  },
  bioluminescence: {
    light: [
      '#098776', '#9a32a8', '#387c94', '#52607d', '#4d762c', '#2563eb',
      '#96701d', '#7e609a', '#b24871', '#cc733d', '#125335', '#252a31',
    ],
    dark: [
      '#00bfa5', '#db8ce0', '#acdceb', '#a4aec3', '#a9ce75', '#60a5fa',
      '#e2bc60', '#c9b2de', '#ed8eae', '#e89c6a', '#8edbaa', '#ffffff',
    ],
  },
  blueprint: {
    light: [
      '#156aab', '#96701d', '#387c94', '#6597b5', '#4998c8', '#1e6699',
      '#7e609a', '#5f7451', '#b85049', '#219e99', '#d27842', '#252a31',
    ],
    dark: [
      '#4d99d8', '#e2bc60', '#acdceb', '#9ed0f0', '#5ba8d9', '#1e6699',
      '#c9b2de', '#a9c391', '#ed9284', '#43c5ca', '#d18746', '#ffffff',
    ],
  },
  botanical: {
    light: [
      '#2d7025', '#7e367c', '#6b7626', '#174f12', '#48923a', '#72b357',
      '#526b7a', '#96701d', '#3255a4', '#b85049', '#0e7d79', '#80624f',
    ],
    dark: [
      '#85c86a', '#bc79b7', '#b9ce6a', '#487e3e', '#48923a', '#72b357',
      '#9fb9c9', '#e2bc60', '#88a8ed', '#ed9284', '#4acbd0', '#c9ac94',
    ],
  },
  copper: {
    light: [
      '#a85720', '#187d73', '#93642b', '#c7803a', '#b5651d', '#8b4513',
      '#7e367c', '#6b7626', '#3255a4', '#b24871', '#536d86', '#252a31',
    ],
    dark: [
      '#e69a5a', '#50b8a8', '#d2b47b', '#cd853f', '#b5651d', '#8b4513',
      '#bc79b7', '#b9ce6a', '#88a8ed', '#ed8eae', '#9fb6cb', '#eeeeee',
    ],
  },
  crystal: {
    light: [
      '#167cae', '#6d28b7', '#087f8c', '#6396b6', '#2288ee', '#1144aa',
      '#96701d', '#5f7451', '#b24871', '#cc733d', '#0b7e59', '#252a31',
    ],
    dark: [
      '#55bbff', '#b49adf', '#22b8c8', '#aaddff', '#2288ee', '#1144aa',
      '#e2bc60', '#a9c391', '#ed8eae', '#e89c6a', '#57c89f', '#eeeeee',
    ],
  },
  daylight: {
    light: [
      '#1558a0', '#b64e23', '#087f8c', '#52607d', '#4d762c', '#96701d',
      '#7e367c', '#7e609a', '#b24871', '#3f307b', '#80624f', '#252a31',
    ],
    dark: [
      '#75a9e2', '#ef9a68', '#22b8c8', '#a4aec3', '#a9ce75', '#e2bc60',
      '#bc79b7', '#c9b2de', '#ed8eae', '#9c9bf3', '#c9ac94', '#eeeeee',
    ],
  },
  deep_crimson: {
    light: [
      '#ee1166', '#099eb0', '#de6a9d', '#bb0045', '#660030', '#b85c8e',
      '#3d0018', '#92721f', '#43418e', '#536d86', '#ba642f', '#14785d',
    ],
    dark: [
      '#ee1166', '#00e5ff', '#ff88bb', '#bb0045', '#660030', '#d979a9',
      '#3d0018', '#dcbf62', '#9f9de0', '#9fb6cb', '#f4a774', '#57c89f',
    ],
  },
  deep_ocean: {
    light: [
      '#087d96', '#bc4c40', '#1d4ed8', '#6997a6', '#099fb9', '#0e7490',
      '#6d28b7', '#856c4f', '#b24871', '#727b28', '#252a31', '#b46827',
    ],
    dark: [
      '#35bed8', '#ed9b8b', '#789bfa', '#bfefff', '#06b6d4', '#0e7490',
      '#b49adf', '#f5e5c5', '#ed8eae', '#bac66c', '#b6b6b6', '#e8ad6b',
    ],
  },
  forest: {
    light: [
      '#216636', '#875580', '#4d762c', '#44a245', '#3a8c3a', '#2d6a2d',
      '#52607d', '#8f2541', '#92721f', '#3255a4', '#007c83', '#80624f',
    ],
    dark: [
      '#70b87b', '#b98bb6', '#a9ce75', '#52b052', '#3a8c3a', '#2d6a2d',
      '#a4aec3', '#d8667c', '#dcbf62', '#88a8ed', '#4acbd0', '#c9ac94',
    ],
  },
  glacier: {
    light: [
      '#145c7a', '#526b7a', '#1d4ed8', '#063d54', '#2a7fa0', '#5da0bd',
      '#7e609a', '#6b7626', '#b24871', '#b46827', '#14785d', '#11161a',
    ],
    dark: [
      '#6fbbcf', '#9fb9c9', '#789bfa', '#4b7690', '#2a7fa0', '#5da0bd',
      '#c9b2de', '#b9ce6a', '#ed8eae', '#e8ad6b', '#57c89f', '#eeeeee',
    ],
  },
  heatwave: {
    light: [
      '#986c12', '#bc4c40', '#856c4f', '#f16104', '#cc3300', '#880000',
      '#7e367c', '#6b7626', '#3255a4', '#007c83', '#576c87', '#2f3741',
    ],
    dark: [
      '#f7c43c', '#ed9b8b', '#f5e5c5', '#ff6600', '#cc3300', '#880000',
      '#bc79b7', '#b9ce6a', '#88a8ed', '#4acbd0', '#9fb6cb', '#6c7582',
    ],
  },
  infrared: {
    light: [
      '#b51ca4', '#4d762c', '#7e367c', '#52607d', '#6d28b7', '#bc4c40',
      '#96701d', '#087f8c', '#1786bb', '#cc7426', '#14785d', '#252a31',
    ],
    dark: [
      '#e34bc3', '#a9ce75', '#bc79b7', '#a4aec3', '#b49adf', '#ed9b8b',
      '#e2bc60', '#22b8c8', '#72c7fa', '#d18746', '#57c89f', '#eeeeee',
    ],
  },
  ink: {
    light: [
      '#2a2a6e', '#a85720', '#0276b0', '#646568', '#9a32a8', '#0f766e',
      '#b52b60', '#96701d', '#6a7d2b', '#75204a', '#8b6c52', '#6193a4',
    ],
    dark: [
      '#a4a8df', '#e69a5a', '#7dd3fc', '#b1b4ba', '#db8ce0', '#2dd4bf',
      '#ee8bb0', '#e2bc60', '#b1c86f', '#cb4582', '#ccab90', '#b5edec',
    ],
  },
  iron_oxide: {
    light: [
      '#ac4b12', '#187d73', '#93642b', '#7a6652', '#9f3320', '#6b7626',
      '#52607d', '#6d28b7', '#3255a4', '#b24871', '#6698aa', '#252a31',
    ],
    dark: [
      '#c45200', '#50b8a8', '#d2b47b', '#baa994', '#db7560', '#b9ce6a',
      '#a4aec3', '#b49adf', '#74abf7', '#ed8eae', '#aae1e1', '#ffffff',
    ],
  },
  lava_flow: {
    light: [
      '#c35313', '#646568', '#a93626', '#d85c0a', '#96701d', '#a9430d',
      '#0f766e', '#8f2541', '#3255a4', '#7546a0', '#6a7d2b', '#6698aa',
    ],
    dark: [
      '#ff8c3c', '#b1b4ba', '#ed705c', '#ff9a3c', '#e2bc60', '#e86f20',
      '#2dd4bf', '#d8667c', '#88a8ed', '#aa87cc', '#b1c86f', '#a3e2e6',
    ],
  },
  magma_ocean: {
    light: [
      '#b34f28', '#6d28b7', '#96701d', '#c78012', '#c0392b', '#7b2d8b',
      '#7e609a', '#6f6255', '#197ca5', '#14785d', '#b24871', '#252a31',
    ],
    dark: [
      '#e7784e', '#b49adf', '#e2bc60', '#f39c12', '#c0392b', '#7b2d8b',
      '#c9b2de', '#b8a58c', '#73c8eb', '#57c89f', '#ed8eae', '#eeeeee',
    ],
  },
  neon_cyber: {
    light: [
      '#347a14', '#087f8c', '#6d28b7', '#52607d', '#a85720', '#b52b60',
      '#96701d', '#1d4ed8', '#75204a', '#252a31', '#79959f', '#5b8f58',
    ],
    dark: [
      '#9bef2e', '#22b8c8', '#b49adf', '#a4aec3', '#e69a5a', '#ee8bb0',
      '#e2bc60', '#789bfa', '#cb4582', '#eeeeee', '#9edddc', '#99c27f',
    ],
  },
  obsidian: {
    light: [
      '#555773', '#946a1c', '#8a5d99', '#777a88', '#187d73', '#96636f',
      '#6f6255', '#3f6797', '#8f2452', '#727b28', '#054c57', '#43418e',
    ],
    dark: [
      '#b0b0cc', '#c6aa6b', '#c596d0', '#778399', '#50b8a8', '#ca9daa',
      '#b8a58c', '#7c9fc8', '#d36090', '#b1c86f', '#33d7ee', '#9191e7',
    ],
  },
  quantum: {
    light: [
      '#0078b5', '#96701d', '#6d28b7', '#52607d', '#0f766e', '#bc4c40',
      '#b52b60', '#387c94', '#6a7d2b', '#75204a', '#80624f', '#252a31',
    ],
    dark: [
      '#35b8ff', '#e2bc60', '#b49adf', '#a4aec3', '#2dd4bf', '#ed9b8b',
      '#ee8bb0', '#acdceb', '#b1c86f', '#cb4582', '#c6ad92', '#ffffff',
    ],
  },
  radiant_ocean: {
    light: [
      '#1d4ed8', '#b95b0a', '#387c94', '#52607d', '#0f766e', '#b91c1c',
      '#96701d', '#6d28b7', '#b24871', '#6a7d2b', '#80624f', '#252a31',
    ],
    dark: [
      '#2563eb', '#fb923c', '#acdceb', '#a4aec3', '#2dd4bf', '#f87171',
      '#e2bc60', '#b49adf', '#ed8eae', '#b1c86f', '#c9ac94', '#ffffff',
    ],
  },
  sepia: {
    light: [
      '#5c2e0a', '#28568d', '#93642b', '#7a6652', '#6b7626', '#a74a22',
      '#7e367c', '#187d73', '#b24871', '#443580', '#47626c', '#252a31',
    ],
    dark: [
      '#bb8450', '#759acb', '#d2b47b', '#baa994', '#b9ce6a', '#d87743',
      '#bc79b7', '#50b8a8', '#ed8eae', '#b2a4f2', '#a6d4da', '#ffffff',
    ],
  },
  solar_flare: {
    light: [
      '#987000', '#6d28b7', '#856c4f', '#52607d', '#a85720', '#2563eb',
      '#bc4c40', '#6b7626', '#b24871', '#007c83', '#0b7e59', '#262e38',
    ],
    dark: [
      '#ffd45a', '#b49adf', '#f5e5c5', '#a4aec3', '#e69a5a', '#60a5fa',
      '#ed9b8b', '#b9ce6a', '#ed8eae', '#4acbd0', '#57c89f', '#67707d',
    ],
  },
  supernova: {
    light: [
      '#cf3624', '#0276b0', '#856c4f', '#cf7b02', '#aa0066', '#330088',
      '#6d28b7', '#0f766e', '#727b28', '#576d82', '#bf5373', '#323640',
    ],
    dark: [
      '#ff594b', '#7dd3fc', '#f5e5c5', '#ff9900', '#aa0066', '#330088',
      '#b49adf', '#2dd4bf', '#bac66c', '#a2b5c7', '#ed8eae', '#6c7582',
    ],
  },
};

export default themePalettes;
