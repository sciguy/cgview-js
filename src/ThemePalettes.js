//////////////////////////////////////////////////////////////////////////////
// ThemePalettes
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

// Twelve light/dark seed colors per preset. Positions are paired across appearances.
// Named biological colors are materialized separately by createTheme.
// Colorblind extends the Petroff10 base with two CGView accents:
// https://github.com/mpetroff/accessible-color-cycles

// Soft adapts ColorBrewer Set3: https://colorbrewer2.org/
// Dark counterparts are CGView adaptations.
// Nature uses approximate samples from the Nature Reviews artwork guide.
// https://www.nature.com/documents/natrev-artworkguide.pdf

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
  nature: {
    light: [
      '#0067a9', '#9e4589', '#e96302', '#647086', '#3d892e', '#c23637',
      '#e8c047', '#018f99', '#92c4e9', '#885f4d', '#909a15', '#cda0cb',
    ],
    dark: [
      '#4d8fcb', '#b271ab', '#f48f3d', '#8e99ab', '#57aa3e', '#d95d5b',
      '#e8c047', '#42b4b5', '#c1e4fa', '#b78e72', '#c2bf02', '#e8d0e6',
    ],
  },
};

export default themePalettes;
