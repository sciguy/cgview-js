//////////////////////////////////////////////////////////////////////////////
// ProkseeThemes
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

// Optional Proksee theme definitions. Import this pack separately and register
// the desired definitions with cgv.theme.register(id, definition).
// Importing the pack does not register themes or change any viewer.
// Artistic themes adapted from the MIT-licensed Genome Artistry schemes by Paul Stothard:
// https://github.com/paulstothard/genome-artistry
// Additional palettes adapt Okabe & Ito, Paul Tol, and ColorBrewer:
// https://jfly.uni-koeln.de/color/
// https://sronpersonalpages.nl/~pault/
// https://colorbrewer2.org/
// Backbones are explicit to preserve the reviewed appearances independently.

export default {
  "arctic": {
    "id": "arctic",
    "name": "Arctic",
    "description": "Ice blue, cyan, cool gray, and frost-violet shadows on pale blue gray.",
    "colors": {
      "background": ["#f0f4f8","#111827"],
      "panel": ["#dce6f0","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#e4e8ec","#94a3b8"],
      "backbone": ["#515e78","#93a7c6"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#e4e8ec","#647086"]
      }
    },
    "palette": {
      "light": ["#223c70","#4f8696","#2857b9","#174f59","#1b77b7","#106581","#716592","#546675","#128c92","#3e3a8d","#7f838d","#383d46"],
      "dark": ["#5e86c4","#b4e5ed","#759bfa","#648f9c","#5bb8ef","#6ed7ed","#bbb0df","#a4b9c6","#30afb6","#9381d4","#e8ebf6","#6f737d"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "aurora": {
    "id": "aurora",
    "name": "Aurora",
    "description": "Emerald, mint, cyan, violet, and magenta light on midnight blue.",
    "colors": {
      "background": ["#ffffff","#020810"],
      "panel": ["#f8fafc","#010608"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#161c23"],
      "backbone": ["#518675","#81d2b6"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#218b69","#753aaf","#6b8c0b","#174f59","#2857b9","#bd3d92","#008692","#287f3d","#8b699e","#2c7063","#9f048a","#3e3a8d"],
      "dark": ["#3adca3","#b983e0","#b4e33c","#648f9c","#759bfa","#f183c9","#28cddd","#5ada7b","#d4b5e6","#88d9bd","#df58c6","#7d7acc"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "bioluminescence": {
    "id": "bioluminescence",
    "name": "Bioluminescence",
    "description": "GFP-inspired green, electric cyan, bright blue, and violet highlights on deep navy.",
    "colors": {
      "background": ["#ffffff","#020c14"],
      "panel": ["#f8fafc","#010a10"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#161f27"],
      "backbone": ["#528e46","#81e46e"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#239b0c","#6138ca","#548b9b","#223c70","#6b8c0b","#2857b9","#2e9ca2","#8b699e","#128045","#106581","#00623f","#438b71"],
      "dark": ["#39ff14","#b58cff","#c4faff","#3da5ff","#c4ff38","#8c9fff","#00edff","#edb4ff","#35ff91","#4cceff","#00d96f","#9affdc"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "blueprint": {
    "id": "blueprint",
    "name": "Blueprint",
    "description": "Blue drawing inks, cyan, steel, and chalk with amber and green markup on navy.",
    "colors": {
      "background": ["#ffffff","#071724"],
      "panel": ["#f8fafc","#040e18"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1b2a36"],
      "backbone": ["#4e7c9c","#92c0dc"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#1b77b7","#338548","#548b9b","#546675","#2857b9","#bc7419","#3e3a8d","#2a4057","#016b70","#003338","#878d9a","#77717d"],
      "dark": ["#5bb8ef","#73ca83","#b4e5ed","#a4b9c6","#759bfa","#f6a62b","#9381d4","#7991ad","#28cddd","#477c87","#e8ebf6","#cac5cf"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "botanical": {
    "id": "botanical",
    "name": "Botanical",
    "description": "Leaf, sage, and olive greens with floral plum, rose, coral, pollen gold, and bark.",
    "colors": {
      "background": ["#f8faf5","#111827"],
      "panel": ["#edf3e4","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#eceee9","#94a3b8"],
      "backbone": ["#4a7664","#8dc1a3"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#eceee9","#647086"]
      }
    },
    "palette": {
      "light": ["#146c48","#70395e","#76742f","#2a4f25","#4b7f32","#637e66","#b64e7c","#a17e13","#388c7b","#b95e55","#4a4e17","#5d4c3b"],
      "dark": ["#51b97e","#b57c9f","#b7b76a","#6b9860","#8cc65c","#b6cfac","#ed93b5","#e0c74a","#88d9bd","#f3a28f","#828d3f","#a4957c"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "copper": {
    "id": "copper",
    "name": "Copper",
    "description": "Copper, bronze, and rust with verdigris and seafoam patina on nearly black brown.",
    "colors": {
      "background": ["#ffffff","#120a00"],
      "panel": ["#f8fafc","#0a0600"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#251e14"],
      "backbone": ["#967156","#d0b096"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#ab612c","#0c716f","#80602e","#c2791f","#864326","#674733","#9a5d53","#977927","#438b71","#b5815e","#506e63","#383335"],
      "dark": ["#d89863","#3ab5ad","#b2a06b","#f6a62b","#c87337","#9b7a5c","#cc8a76","#baa44a","#88d9bd","#eec292","#89b29e","#858083"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "crystal": {
    "id": "crystal",
    "name": "Crystal",
    "description": "Sapphire, amethyst, aquamarine, and pale quartz facets on nearly black navy.",
    "colors": {
      "background": ["#ffffff","#010510"],
      "panel": ["#f8fafc","#010408"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#151923"],
      "backbone": ["#4e7c9c","#92c0dc"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#1b77b7","#6138ca","#008692","#5f899a","#2857b9","#3e3a8d","#8b699e","#32816c","#bd3d92","#5d6ba7","#14605f","#85818c"],
      "dark": ["#5bb8ef","#a47bff","#28cddd","#b4e5ed","#759bfa","#9381d4","#d4b5e6","#88d9bd","#f183c9","#a9bbf0","#33b0a8","#f0edf6"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "daylight": {
    "id": "daylight",
    "name": "Daylight",
    "description": "Sky blue, sunlight gold, fresh foliage, and soft coral and floral accents on white.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#f0f4f8","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#f2f2f2","#94a3b8"],
      "backbone": ["#4e7c9c","#92c0dc"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#f2f2f2","#647086"]
      }
    },
    "palette": {
      "light": ["#1b77b7","#b95e55","#008692","#627b8b","#4b7f32","#a16d18","#8c5a76","#8b699e","#b64e7c","#5d6ba7","#948059","#637e66"],
      "dark": ["#5bb8ef","#f3a28f","#28cddd","#aac5d3","#8cc65c","#e7b648","#d0a1ba","#dabaec","#ed93b5","#a9bbf0","#d6c69e","#bbd5b1"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "deep_crimson": {
    "id": "deep_crimson",
    "name": "Deep Crimson",
    "description": "Crimson, burgundy, wine, rose, and plum on nearly black burgundy.",
    "colors": {
      "background": ["#ffffff","#050002"],
      "panel": ["#f8fafc","#08000a"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#191416"],
      "backbone": ["#915061","#d28897"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#a21f42","#752039","#b64e7c","#8f3e35","#6e3c3a","#8c5a76","#4e2a54","#ab1260","#c42b3c","#732f57","#a66a62","#a8838b"],
      "dark": ["#dc4765","#b85068","#ed93b5","#be6b5c","#a76e70","#d0a1ba","#956da4","#df6496","#f6325a","#b26e91","#d6a49b","#eccad1"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "deep_ocean": {
    "id": "deep_ocean",
    "name": "Deep Ocean",
    "description": "Deep blue, petrol, teal, and seafoam with a subdued coral accent on deep navy.",
    "colors": {
      "background": ["#ffffff","#020c14"],
      "panel": ["#f8fafc","#010810"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#161f27"],
      "backbone": ["#467978","#81bfbb"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#0c716f","#b95e55","#2857b9","#548b9b","#2e9ca2","#254e64","#3e3a8d","#596b7a","#223c70","#146c48","#8192aa","#538f78"],
      "dark": ["#3ab5ad","#f3a28f","#759bfa","#b4e5ed","#33d3e3","#5d9db2","#9381d4","#a4b9c6","#5e86c4","#51b97e","#78859b","#88d9bd"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "forest": {
    "id": "forest",
    "name": "Forest",
    "description": "Pine, fern, moss, bark, and lichen with a muted berry accent on nearly black green.",
    "colors": {
      "background": ["#ffffff","#040a04"],
      "panel": ["#f8fafc","#020602"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#181e18"],
      "backbone": ["#4a7664","#8dc1a3"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#146c48","#70395e","#58632b","#238b4f","#4b7f32","#2a4f25","#506e63","#824b3c","#877c38","#749477","#58402d","#388c7b"],
      "dark": ["#51b97e","#b57c9f","#929d4e","#43db86","#8cc65c","#6b9860","#8eb7a3","#be8972","#cac073","#c5d9b4","#8a7256","#8edfc2"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "glacier": {
    "id": "glacier",
    "name": "Glacier",
    "description": "Muted ice blue, blue gray, teal crevasses, and slate on pale blue gray.",
    "colors": {
      "background": ["#edf3f6","#111827"],
      "panel": ["#d8e8f0","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#e1e7ea","#94a3b8"],
      "backbone": ["#536772","#93b3bd"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#e1e7ea","#647086"]
      }
    },
    "palette": {
      "light": ["#254e64","#627b8b","#494398","#003338","#296d7c","#4d8ba2","#716592","#506e63","#4d6683","#128c92","#4e515b","#2d2f48"],
      "dark": ["#5d9db2","#aac5d3","#8884d7","#557a82","#a3e1ee","#d0fbff","#bbb0df","#8eb7a3","#8c9ab0","#28cddd","#dde0e9","#757292"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "heatwave": {
    "id": "heatwave",
    "name": "Heatwave",
    "description": "Hot amber, orange, coral, brick red, and sun-bleached sand on nearly black red.",
    "colors": {
      "background": ["#ffffff","#050000"],
      "panel": ["#f8fafc","#080000"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#191414"],
      "backbone": ["#91774c","#d8bf88"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#a16d18","#b95e55","#948059","#cf591a","#b43721","#752039","#a72e64","#84722a","#d07a2d","#84342c","#a06d66","#383335"],
      "dark": ["#e7b648","#f3a28f","#d6c69e","#ff873e","#eb593b","#b85068","#df6496","#b8a457","#f0a124","#be6b5c","#d1a69e","#858083"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "infrared": {
    "id": "infrared",
    "name": "Infrared",
    "description": "Violet, crimson, magenta, pink, and plum with warm coral on nearly black purple.",
    "colors": {
      "background": ["#ffffff","#08000c"],
      "panel": ["#f8fafc","#050008"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1c141f"],
      "backbone": ["#98528d","#d490c7"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#b0249a","#a21f42","#6138ca","#70395e","#c42b3c","#452753","#b64e7c","#901251","#752039","#8b699e","#b95e55","#52536b"],
      "dark": ["#df58c6","#dc4765","#a47bff","#b57c9f","#f6325a","#90689f","#ed93b5","#df6496","#b85068","#d4b5e6","#f3a28f","#9192af"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "ink": {
    "id": "ink",
    "name": "Ink",
    "description": "Indigo, blue-black, violet ink, and graphite with subdued plum, teal, and sepia accents.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#f4f4f8","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#f2f2f2","#94a3b8"],
      "backbone": ["#65628c","#a8a6d0"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#f2f2f2","#647086"]
      }
    },
    "palette": {
      "light": ["#494398","#65472b","#3761c4","#363d48","#753aaf","#1d545e","#70395e","#5b5c78","#223c70","#825963","#7a7980","#5e819b"],
      "dark": ["#8884d7","#ab855a","#649efb","#8b929e","#b983e0","#568b97","#b57c9f","#b0b2d4","#5e86c4","#bd98a2","#d8d1dc","#c1defb"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "iron_oxide": {
    "id": "iron_oxide",
    "name": "Iron Oxide",
    "description": "Earthy rust, brick, burnt orange, ochre, and dark iron on nearly black brown.",
    "colors": {
      "background": ["#ffffff","#0e0800"],
      "panel": ["#f8fafc","#080500"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#211c14"],
      "backbone": ["#8d6852","#cba082"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#995024","#8f3e35","#80602e","#78685b","#ba3d25","#977927","#363d48","#6e3c3a","#b66c20","#99855e","#9b654f","#43322c"],
      "dark": ["#ce783c","#be6b5c","#b2a06b","#b6a797","#eb593b","#baa44a","#8b929e","#a76e70","#de9d68","#dccca3","#bb8b6f","#887670"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "lava_flow": {
    "id": "lava_flow",
    "name": "Lava Flow",
    "description": "Molten orange, scarlet, and ember colors with ash and basalt on nearly black red.",
    "colors": {
      "background": ["#ffffff","#080000"],
      "panel": ["#f8fafc","#050000"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1c1414"],
      "backbone": ["#a86d4d","#e4a883"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#cf591a","#545259","#c42b3c","#bc7419","#8e6702","#995024","#752039","#8f3e35","#bd2811","#c5685f","#2f2b2d","#674733"],
      "dark": ["#ff873e","#a6a0ad","#f04d64","#f6a62b","#f3c153","#ce783c","#b85068","#be6b5c","#dd540e","#f3a28f","#7c7679","#9b7a5c"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "magma_ocean": {
    "id": "magma_ocean",
    "name": "Magma Ocean",
    "description": "Molten copper, gold, and red with volcanic plum and violet shadows on charcoal.",
    "colors": {
      "background": ["#ffffff","#0b0b0f"],
      "panel": ["#f8fafc","#080810"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1f1f22"],
      "backbone": ["#967156","#d0b096"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#ab612c","#753aaf","#9a7112","#c87e25","#ba3d25","#4e2a54","#783d5e","#78685b","#d55e1f","#752039","#b95e55","#383335"],
      "dark": ["#d89863","#b983e0","#e7b648","#f0a124","#eb593b","#956da4","#bb81a4","#b6a797","#ff873e","#b85068","#f3a28f","#858083"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "neon_cyber": {
    "id": "neon_cyber",
    "name": "Neon Cyber",
    "description": "Acid green, cyan, magenta, electric violet, and fluorescent accents on nearly black.",
    "colors": {
      "background": ["#ffffff","#020304"],
      "panel": ["#f8fafc","#010203"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#161718"],
      "backbone": ["#768646","#bed682"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#6b8c0b","#008692","#6138ca","#223c70","#cf591a","#bd3d92","#a17e13","#2857b9","#9f048a","#128045","#5f899a","#0e8b70"],
      "dark": ["#b4e33c","#28cddd","#a47bff","#5e86c4","#ff873e","#f183c9","#e0c74a","#759bfa","#df58c6","#43db86","#b4e5ed","#1bddae"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "obsidian": {
    "id": "obsidian",
    "name": "Obsidian",
    "description": "Graphite, smoky violet, steel, and subdued mineral glints on dark charcoal.",
    "colors": {
      "background": ["#ffffff","#08080a"],
      "panel": ["#f8fafc","#050507"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1c1c1e"],
      "backbone": ["#696a76","#adadbc"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#52536b","#776d49","#876b85","#2e343d","#506e63","#81525a","#63554b","#5e7b92","#4e2a54","#85848a","#174f59","#646a76"],
      "dark": ["#9192af","#afa473","#c8a7c7","#6c747d","#8eb7a3","#b68c94","#b6a797","#a0bdd8","#956da4","#d3cbd8","#5d909f","#eaf2fd"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "quantum": {
    "id": "quantum",
    "name": "Quantum",
    "description": "Electric blue, violet, cyan, and spectral pink and green accents on nearly black navy.",
    "colors": {
      "background": ["#ffffff","#000510"],
      "panel": ["#f8fafc","#000408"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#141923"],
      "backbone": ["#4e7c9c","#92c0dc"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#1b77b7","#6138ca","#494398","#526b83","#008692","#b0249a","#cf4ea2","#6794a2","#6b8c0b","#3761c4","#32816c","#6669a6"],
      "dark": ["#5bb8ef","#a47bff","#8884d7","#91a6bf","#28cddd","#df58c6","#f183c9","#b4e5ed","#b4e33c","#649efb","#88d9bd","#b0b9ef"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "radiant_ocean": {
    "id": "radiant_ocean",
    "name": "Radiant Ocean",
    "description": "Luminous blue, turquoise, and seafoam with sunlit coral and gold on midnight blue.",
    "colors": {
      "background": ["#ffffff","#03030f"],
      "panel": ["#f8fafc","#02020c"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#171722"],
      "backbone": ["#546c9d","#9fb2e1"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#2857b9","#b95e55","#548b9b","#546675","#016b70","#146c48","#a16d18","#3e3a8d","#067696","#388c7b","#2e9c9f","#6669a6"],
      "dark": ["#759bfa","#f3a28f","#b4e5ed","#a4b9c6","#28cddd","#51b97e","#e7b648","#9381d4","#6fb8c3","#88d9bd","#33b0a8","#b0b9ef"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "sepia": {
    "id": "sepia",
    "name": "Sepia",
    "description": "Coffee, umber, ochre, parchment, and warm gray on an aged-paper background.",
    "colors": {
      "background": ["#f3eadb","#111827"],
      "panel": ["#e8dbc8","#1f2937"],
      "foreground": ["#111111","#f3f4f6"],
      "muted": ["#e7ded0","#94a3b8"],
      "backbone": ["#736456","#baa791"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#e7ded0","#647086"]
      }
    },
    "palette": {
      "light": ["#65472b","#473733","#8b6a37","#78685b","#907c26","#995024","#733937","#2e200c","#a26a4f","#4f1c06","#8b7c54","#1a1618"],
      "dark": ["#ab855a","#8d7b75","#b8ad75","#b6a797","#baa44a","#ce783c","#ad6b69","#daccac","#e1af85","#c69485","#fbefbd","#9f9a9e"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "solar_flare": {
    "id": "solar_flare",
    "name": "Solar Flare",
    "description": "Solar gold, amber, orange, scarlet, and pale heat highlights on nearly black brown.",
    "colors": {
      "background": ["#ffffff","#060200"],
      "panel": ["#f8fafc","#030100"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#1a1614"],
      "backbone": ["#91774c","#d8bf88"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#a16d18","#c9440e","#948059","#545259","#b05d33","#c42b3c","#b95e55","#98820f","#d07a2d","#84342c","#7e531c","#85818c"],
      "dark": ["#e7b648","#f66a26","#d6c69e","#a6a0ad","#d89863","#f04d64","#f3a28f","#dbd050","#f0a124","#be6b5c","#c18528","#f0edf6"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "supernova": {
    "id": "supernova",
    "name": "Supernova",
    "description": "Scarlet, stellar blue, gold, violet, and magenta on black.",
    "colors": {
      "background": ["#ffffff","#000000"],
      "panel": ["#f8fafc","#050505"],
      "foreground": ["#172033","#ffffff"],
      "muted": ["#64748b","#141414"],
      "backbone": ["#a2565e","#dc8b96"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#c42b3c","#428fa8","#948059","#bc7419","#b0249a","#494398","#6138ca","#0e7075","#8e6702","#3761c4","#cf4ea2","#85818c"],
      "dark": ["#f04d64","#7ed5e8","#d6c69e","#f6a62b","#df58c6","#8884d7","#a47bff","#1dc8d0","#f3c153","#649efb","#f183c9","#f0edf6"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "okabe_ito": {
    "id": "okabe_ito",
    "name": "Balanced",
    "description": "Okabe–Ito colors extended with cornflower blue, slate teal, olive, and caramel.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#ffffff","#1f2937"],
      "foreground": ["#172033","#f3f4f6"],
      "muted": ["#6b7280","#94a3b8"],
      "backbone": ["#407999","#649dbd"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#0072b2","#cc79a7","#56b4e9","#000000","#009e73","#d55e00","#e69f00","#f0e442","#5486fa","#32595a","#3c4c23","#ca8d52"],
      "dark": ["#0072b2","#cc79a7","#56b4e9","#d1d5db","#009e73","#d55e00","#e69f00","#f0e442","#5486fa","#4b7272","#cee0b0","#e1a366"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "tol_muted": {
    "id": "tol_muted",
    "name": "Muted",
    "description": "Paul Tol's Muted colors extended with charcoal, apricot, and soft blue.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#ffffff","#1f2937"],
      "foreground": ["#172033","#f3f4f6"],
      "muted": ["#6b7280","#94a3b8"],
      "backbone": ["#5a5184","#9e90c8"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#332288","#aa4499","#cc6677","#292929","#44aa99","#882255","#ddcc77","#117733","#88ccee","#999933","#d09970","#7599e8"],
      "dark": ["#7358c7","#aa4499","#cc6677","#eeeeee","#44aa99","#ad4675","#ddcc77","#167a35","#88ccee","#999933","#ca946b","#7da1f1"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "tol_bright": {
    "id": "tol_bright",
    "name": "Bright",
    "description": "Paul Tol's Bright colors extended with charcoal, apricot orange, cornflower blue, forest/mint, and dusty burgundy.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#ffffff","#1f2937"],
      "foreground": ["#172033","#f3f4f6"],
      "muted": ["#6b7280","#94a3b8"],
      "backbone": ["#627c95","#86a0b9"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#4477aa","#aa3377","#228833","#292929","#66ccee","#ee6677","#ccbb44","#bbbbbb","#e39d67","#658efa","#0a542c","#9a4d58"],
      "dark": ["#4477aa","#b33c7f","#228833","#eeeeee","#66ccee","#ee6677","#ccbb44","#bbbbbb","#e6a06a","#658efa","#a4eab7","#a0525d"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "paired": {
    "id": "paired",
    "name": "Paired",
    "description": "Lighter and stronger shades of related colors within each palette, adapted from ColorBrewer Paired.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#ffffff","#1f2937"],
      "foreground": ["#172033","#f3f4f6"],
      "muted": ["#6b7280","#94a3b8"],
      "backbone": ["#507c9a","#92b7d7"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#1f78b4","#6a3d9a","#33a02c","#b15928","#a6cee3","#ff7f00","#b2df8a","#fb9a99","#e31a1c","#fdbf6f","#cab2d6","#ffff99"],
      "dark": ["#5ba5e5","#a06ed1","#52bb46","#ce723f","#a6cee3","#ff933f","#b2df8a","#fb9a99","#ff5c46","#fdbf6f","#cab2d6","#ffff99"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  },
  "rich": {
    "id": "rich",
    "name": "Rich",
    "description": "Deep colors based on Paul Tol's Dark palette, extended with an ochre/gold accent.",
    "colors": {
      "background": ["#ffffff","#111827"],
      "panel": ["#ffffff","#1f2937"],
      "foreground": ["#172033","#f3f4f6"],
      "muted": ["#6b7280","#94a3b8"],
      "backbone": ["#627c9e","#a6bce1"]
    },
    "componentDefaults": {
      "backbone": {
        "colorAlternate": ["#cbd5e1","#647086"]
      }
    },
    "palette": {
      "light": ["#4477bb","#882288","#228833","#444444","#117788","#cc4466","#b69007","#2255aa","#993366","#006644","#bb4488","#775500"],
      "dark": ["#83b0f9","#c65fc3","#65c46a","#bebebe","#5cb1c3","#ff8da1","#face53","#688be8","#d86e9e","#4c9f79","#fc80c3","#b48c3d"]
    },
    "primary": 0,
    "legendColors": {
      "cds": 0,
      "trna": 1,
      "rrna": 2,
      "gc content": 3,
      "gc skew+": 4,
      "gc skew-": 5,
      "orf": 6
    }
  }
};
