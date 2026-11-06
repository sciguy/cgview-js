// Twelve light/dark seed colors per preset. Positions are paired across appearances.
// Named biological colors are materialized separately by createTheme.
// Colorblind extends the Petroff10 base with two CGView accents:
// https://github.com/mpetroff/accessible-color-cycles

// Publication adaptations retain the original light colors and add CGView accents.
// Okabe & Ito: https://jfly.uni-koeln.de/color/
// Paul Tol: https://sronpersonalpages.nl/~pault/
// ColorBrewer Paired and Set3: https://colorbrewer2.org/
// Added colors and dark counterparts are CGView adaptations.

const themePalettes = {
  classic: {
    light: [
      '#7f7fcc', '#000099', '#7fcc9a', '#000000', '#009900', '#990099',
      '#a8d85a', '#e67e22', '#707070', '#b0b901', '#0da2e1', '#f91470',
    ],
    dark: [
      '#aaaaf0', '#6685ff', '#9cddb2', '#c6cbd2', '#4dcc4d', '#d65ad6',
      '#c9ed7a', '#ffad5c', '#8c8c8c', '#d6dd45', '#5ec8f2', '#ff609d',
    ],
  },
  modern: {
    light: [
      '#4e79a7', '#cb803b', '#e15759', '#5b9c97', '#59a14f', '#edc948',
      '#b07aa1', '#d37580', '#9c755f', '#7f8c8d', '#356e74', '#5b4f8a',
    ],
    dark: [
      '#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948',
      '#b07aa1', '#ff9da7', '#9c755f', '#7f8c8d', '#83c3c8', '#a59fd7',
    ],
  },
  vibrant: {
    light: [
      '#0088ff', '#ed007c', '#00a843', '#c9850d', '#6746ff', '#ed6500',
      '#b620e0', '#009f98', '#eb274c', '#7d9e00', '#3d37bf', '#088b70',
    ],
    dark: [
      '#0088ff', '#ed007c', '#00a843', '#df9300', '#7452f8', '#ed6500',
      '#b924e3', '#009f98', '#eb274c', '#7d9e00', '#8c86ff', '#39d8af',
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
  okabe_ito: {
    light: [
      '#0072b2', '#cc79a7', '#56b4e9', '#000000', '#009e73', '#d55e00',
      '#e69f00', '#f0e442', '#5486fa', '#32595a', '#3c4c23', '#ca8d52',
    ],
    dark: [
      '#0072b2', '#cc79a7', '#56b4e9', '#d1d5db', '#009e73', '#d55e00',
      '#e69f00', '#f0e442', '#5486fa', '#4b7272', '#cee0b0', '#e1a366',
    ],
  },
  tol_muted: {
    light: [
      '#332288', '#aa4499', '#cc6677', '#292929', '#44aa99', '#882255',
      '#ddcc77', '#117733', '#88ccee', '#999933', '#d09970', '#7599e8',
    ],
    dark: [
      '#7358c7', '#aa4499', '#cc6677', '#eeeeee', '#44aa99', '#ad4675',
      '#ddcc77', '#167a35', '#88ccee', '#999933', '#ca946b', '#7da1f1',
    ],
  },
  tol_bright: {
    light: [
      '#4477aa', '#aa3377', '#228833', '#292929', '#66ccee', '#ee6677',
      '#ccbb44', '#bbbbbb', '#e39d67', '#658efa', '#0a542c', '#9a4d58',
    ],
    dark: [
      '#4477aa', '#b33c7f', '#228833', '#eeeeee', '#66ccee', '#ee6677',
      '#ccbb44', '#bbbbbb', '#e6a06a', '#658efa', '#a4eab7', '#a0525d',
    ],
  },
  paired: {
    light: [
      '#1f78b4', '#6a3d9a', '#33a02c', '#b15928', '#a6cee3', '#ff7f00',
      '#b2df8a', '#fb9a99', '#e31a1c', '#fdbf6f', '#cab2d6', '#ffff99',
    ],
    dark: [
      '#5ba5e5', '#a06ed1', '#52bb46', '#ce723f', '#a6cee3', '#ff933f',
      '#b2df8a', '#fb9a99', '#ff5c46', '#fdbf6f', '#cab2d6', '#ffff99',
    ],
  },
  soft: {
    light: [
      '#80b1d3', '#bc80bd', '#8dd3c7', '#d9d9d9', '#b3de69', '#fb8072',
      '#fdb462', '#bebada', '#fccde5', '#ccebc5', '#ffffb3', '#ffed6f',
    ],
    dark: [
      '#91c2e5', '#c689c7', '#88cec2', '#a6a6a6', '#afda65', '#ff8778',
      '#f3ab5a', '#b1adcd', '#f9cae2', '#ccebc5', '#f1f1a6', '#d7c74a',
    ],
  },
  rich: {
    light: [
      '#4477bb', '#882288', '#228833', '#444444', '#117788', '#cc4466',
      '#b69007', '#2255aa', '#993366', '#006644', '#bb4488', '#775500',
    ],
    dark: [
      '#83b0f9', '#c65fc3', '#65c46a', '#bebebe', '#5cb1c3', '#ff8da1',
      '#face53', '#688be8', '#d86e9e', '#4c9f79', '#fc80c3', '#b48c3d',
    ],
  },
};

export default themePalettes;
