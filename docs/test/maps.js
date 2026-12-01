maps = {

  // GENERATED WITH CGPARSE
  cgparse_mito: {
    name: 'Mitochondrion: NC_001823 [69,034 bp]',
    type: 'generated',
    format: 'genbank',
    url: '../data/seq/NC_001823.gbk',
  },
  cgparse_pa2: {
    name: 'Contigs: E. coli PA2 [5,246,924 bp]',
    type: 'generated',
    format: 'genbank',
    url: '../data/seq/GCF_000335355.gbk',
  },

  // BASIC
  small: {
    name: 'Mitochondia [69,034 bp]',
    type: 'basic',
    url: 'maps/basic_mito.json',
  },
  small_noplots: {
    name: 'Mitochondia No Plots [69,034 bp]',
    type: 'basic',
    url: 'maps/basic_mito_no_plots.json',
  },
  medium: {
    name: 'E. coli [4,641,652 bp]',
    type: 'basic',
    url: 'maps/basic_ecoli.json',
  },

  // CONTIGS
  small_contigs: {
    name: 'Contigs: MNHM01000001 [133,342 bp]',
    type: 'contigs',
    url: 'maps/contigs_small.json',
  },
  ecoli_pa2_contigs: {
    name: 'Contigs: Ecoli PA2 [5,246,924 bp]',
    type: 'contigs',
    url: 'maps/contigs_ecoli_pa2.json',
  },
  gcf_002285535_2_genbank: {
    name: 'GCF_002285535.2 (full GenBank via CGParse)',
    type: 'contigs',
    format: 'genbank',
    url: '../data/seq/GCF_002285535.2.gbk',
  },
  gcf_002285535_2: {
    name: 'GCF_002285535.2 (compact fixture, 3 wrapped CDS)',
    type: 'contigs',
    url: 'maps/contigs_gcf_002285535_2.json',
  },

  // WRAPPED FEATURES
  wrapped_contig_origin: {
    name: 'Contig origin crossing (issue #34) [300 bp]',
    type: 'wrapped',
    url: 'maps/wrapped_features_contig_origin.json',
  },

  // LARGE - NOT WORKING
  large: {
    name: 'L. guizhouensis [9,997,872 bp]',
    type: 'large',
    url: 'maps/large_lentzea.json',
  },
  large_noplots: {
    name: 'L. guizhouensis No Plots [9,997,872 bp]',
    type: 'large',
    url: 'maps/large_lentzea_no_plots.json',
  },

  // TESTING
  locations: {
    name: 'Locations Test [69,034 bp]',
    type: 'test',
    url: 'maps/test_locations.json',
  },
  blast: {
    name: 'Blast Overlap Test [69,034 bp]',
    type: 'test',
    url: 'maps/test_blast_overlap.json',
  },
  test_single_bases: {
    name: 'Test Single Base Features',
    type: 'test',
    url: 'maps/test_single_base_features.json',
  },
  paper: {
    name: 'Paper Figure (E. coli PA2)',
    type: 'test',
    url: 'maps/e.coli.pa2.paper.figure.json',
  },

  // LABELS
  labels: {
    name: 'Label Test [69,034 bp]',
    type: 'labels',
    url: 'maps/labels_1.json',
  },
  labels2: {
    name: 'Label 2 Test [69,034 bp]',
    type: 'labels',
    url: 'maps/labels_2.json',
  },
  labels3: {
    name: 'Label 3 Test [69,034 bp]',
    type: 'labels',
    url: 'maps/labels_3.json',
  },
  pcDNA3: {
    name: 'pcDNA3.1',
    type: 'labels',
    url: 'maps/labels_pcDNA3.1.json',
  },
  pcET30c: {
    name: 'pET-30c',
    type: 'labels',
    url: 'maps/labels_pET-30c.json',
  },
  pPICZ: {
    name: 'pPICZ',
    type: 'labels',
    url: 'maps/labels_pPICZ.json',
  },
  phastest: {
    name: 'phastest example',
    type: 'labels',
    url: 'maps/labels_phastest2.json',
  },

  // VERSION
  version_0_1: {
    name: 'Mitochondia [69,034 bp]; Version 0.1',
    type: 'version',
    url: 'maps/version_mito-0.1.json',
  },
  linear_1_6: {
    name: 'Linear Plasmid [90,229 bp]',
    type: 'version',
    url: 'maps/version_linear.1.6.json',
  },

  // BAD
}
