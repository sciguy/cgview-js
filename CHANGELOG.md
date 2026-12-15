--------------------------------------------------------------------------------
# CGView.js Changelog
--------------------------------------------------------------------------------

## 1.9.0 - Unreleased

### Highlights

- **[Publication figures](https://js.cgview.ca/tutorials/details-figures.html).** Save multiple views of one map with individual print sizes and layouts. Export saved or current views as SVG or print-resolution PNG.
- **[Themes](https://js.cgview.ca/tutorials/details-themes.html).** Choose from six built-in themes, custom presets or the optional Proksee pack. Applying a preset replaces colors. Switching between light and dark modes preserves edits and legend assignments.
- **Feature labels.** Labels appear inside features when they fit and outside otherwise. The new Adaptive layout animates outside labels during pan and zoom, avoids legends and captions, and respects reduced-motion preferences.
- **Sequence detail.** Zoom in to see all six reading frames, highlighted start and stop codons, and codon details on hover. Frames restart at each contig boundary.

### Upgrading from 1.8.x

- **Map files.** CGView 1.8.2 cannot open maps saved by 1.9. Upgrade viewers before sharing new files.
- **[Annotation API](https://js.cgview.ca/docs.html#s.label-settings).** Replace `labelPlacement`, `labelPlacementFast` and `labelPlacementFull` with `labelMethod`. Use `labelDensity` (0 to 1) in place of `priorityMax`. The old count has no direct conversion.
- **Label placement.** JSON import converts `angled` to `adaptive` and `default` to `classic`. Pre-1.9 maps without a method keep Classic. Both methods allow inline labels by default. Set `annotation.labelPosition` to `outside` to keep all labels outside.
- **Tracks.** Plot tracks now default to `inside`. Feature tracks accept `both` through v1.x and save it as `around`. Support for `both` ends in v2.0.
- **Custom drawing.** `Canvas.drawElement()` now takes a single options object.
- **Browser global.** Use `CGView` in scripts. The deprecated `CGV` alias remains available through v1.x and will be removed in v2.0.
- **Builds.** Replace `cgview.js` with `cgview.min.js` and `cgview.esm.min.js` with `cgview.esm.js`. New standalone bundles include D3, SVG export and CSS.

### Contigs, sequences and rulers

- Add gaps, boundary lines and names with `sequence.contigSettings`. Gaps leave sequence coordinates unchanged on circular and linear maps.
- Contig `topology` (`circular`, `linear` or `unknown`) is independent of map format. Features can wrap within their contig, including joined locations. CGView warns when features wrap on linear or unknown contigs.
- `baseDisplayMode` offers colored boxes, uniform boxes or letters alone. Each contig uses a nucleotide palette suited to its backbone color. Circular maps support curved text.
- Customize ruler label positions and orientations. Set `ruler.coordinateSystem` to `contig` to restart numbering at 1 on each contig.

### Labels, tracks and plots

- `annotation.labelPosition` supports `auto` (default), `inline` and `outside`. Inline labels support automatic contrast, shrinking and optional ellipses.
- Adaptive (the default for new maps) and Classic share `labelDensity`, `keepLabelsInView`, `labelSpacing` and `labelLineThickness`. JSON import converts experimental `externalLabelRenderer` and `externalLabelRendererOptions` fields, giving explicit annotation settings priority.
- At close zoom, `showTrackLabels` identifies plot tracks and labels feature slots by strand, reading frame, type or legend.
- `Track.setThickness()` accepts a ratio or pixels per slot at overview zoom. `settings.maxSlotThickness` caps slot thickness.
- Line plots use contours by default. Map JSON saves `showPlotOutline` and omits the experimental `plotRenderer` switch.

### Map styling

- Legend items inherit `legend.defaultDecoration`. The default, `auto`, turns arcs into arrows as space permits.
- Legend items inherit the full `legend.defaultFontColor`. Editing an item's text color or opacity affects only that item. Set `fontColor` to `undefined` to restore inheritance.
- Optional borders scale with zoom up to `borderThickness`. Set `borderColor` to `null` for automatic contrast. The backbone can override `showBorder` and `showShading`.
- Captions and legends inherit the map background unless given an explicit color. `backgroundStyle` supports rectangles or text halos, including outlines around legend swatches.

### Selection and events

- Feature selection is off by default. With `viewer.selection.enabled`, click to select, Shift-click to add, Shift-drag with the primary button to select a region, or press Escape to clear. CGView outlines selected features and saves `selected` in JSON.
- `contextmenu` events identify the clicked map element. Mouse events on a `trackLabel` expose its track as `element` and lane as `slot`.
- Reorder bookmarks with `Bookmark.move()` or `Viewer.moveBookmark()` and listen for `bookmarks-moved`.

### Fixes and performance

- Feature translation respects `codonStart` across joined and wrapped locations. Reopening reversed contigs preserves their orientation. Reverse complements handle ambiguous bases correctly.
- Older maps preserve numbered legend references when names differ only by case.
- Unnamed feature popovers no longer show `undefined`. Hover highlights stay below legends and captions and clear when the pointer leaves the viewer.
- Progressive drawing resumes after SVG and PNG export. Large circular arcs stay sharp in Safari.
- `Viewer.batchUpdates()` groups synchronous changes into one redraw. Browser benchmarks compare revisions locally and in GitHub Actions.

Thanks to @paulstothard for the work behind plot contours, track labels and inline feature labels.


## 1.8.2 - 2026-05-04 - Paper Release
- This version corresponds to our Journal of Open Source Software publication


## 1.8.1 - 2026-05-04
- Fix undefined background color set to map backgroundColor
- Add track position 'along'. Show track as a single slot centered on the backbone.
- Renamed track position `both` to `around` and deprecated `both`.
- Add fast draw for backbones with many contigs
- Add a pixelLengthThreshold of 0.1. When minArcLength is 0, features smaller than pixelLengthThreshold will not be drawn.
- minORFLength for extracting ORFs no longer includes stop codon (i.e. minORFLength of 100 will extract ORFs of at least 100 amino acids)
- Fix separateFeaturesBy strand so when position is 'outside', outermost slot is the direct strand.


## 1.8.0 - 2025-08-29
- Fix seq with locations for features on reverse strand
- Removed jsdoc-dash: "jsdoc-dash-template": "^2.1.0"
- Highlighter getTrackDiv, getPositionDiv, getMetaDivs are now static methods
- Adding basic plugin system
  - Testing with CaptionTrackList plugin
- Added option to invertColors (`excludeLegends`) to exclude legend item swatch colors
- Transferred repo to @sciguy [2025-06-03]
- Add highlightRegion to contigs
- Update js.cgview.ca
  - Add CGParse.js tutorial
  - Add installation tutorial
  - Add SVG instructions
  - Update examples to use CGParse.js
  - Add nav link to the test page (and update test page)
  - Many other small updates
- `CGV` as a global variable is deprecated, use `CGView` instead
- Fix SVG image bug (images were dashed when centerLine was on)


## 1.7.1 - 2024-10-22
- Add optional static translation to feature
  - When present, this is used by feature.translate(), instead of translated from the sequence
- CodonTable translate uses correct M start codons


## 1.7.0 - 2024-10-03
## Added
- Add locations to features to work with joins (i.e. complex features) (e.g. join(10..20, 25..30))
- Add CenterLine
- Add new values for separatedFeaturesBy: 'type', 'legend'
- Add meta data to contig/backbone highlighter popups
- Add new tick step for ruler of large genomes
- Add Viewer.bpFloat property to access decimal/fraction base pairs for more accurate drawing
## Changed
- Labels move smoothly when at basepair level
- Use Settings 'layout' in JSON (instead of Viewer 'layout')
- Canvas.visibleRangeForCenterOffset now takes an options object as it's second param (instead of 'margin')
## Fixed
- Fix resize issue [issue#16](https://github.com/stothard-group/cgview-js/issues/16)
- Fix invert colors of caption background
- Fix legend box not clearing on load
- AdjustLayout after loading new JSON


## v1.6.0 - 2023-11-29
## Changed
- GC Skew/Content plots no longer scale the scores.
  - GC Content plots have values between 0 and 1
  - GC Skew plots have values between -1 and 1
- Change Color.getColor so first set of colors returned look better
## Fixed
- Improve zoom position for touch
- Fix wrapping features when visibleRange is over origin. Fixes [issue#12](https://github.com/stothard-group/cgview-js/issues/12)


## v1.5.0 - 2023-10-03
### Added
- Add labelPlacement to Annotation.toJSON()
- zoomIn/Out options (duration, ease, callback, bbOffset)
- New Color Picker with Hex/RGB values, swatches, and favorites
- Add drawOrder (position [default] or score) to Track
- Add length to default feature popups
## Changed
- Improvements to Angled Labels
- LegendItem highighting uses rounded corners with padding
- Captions highighting uses rounded corners
- Contigs without names will be named 'Unknown'
- toJSON for legendItems now exports meta object
- Moved minArcLength from Settings to Legend and LegendItems
## Removed
- Removed center alignement for legends
## Fixed
- Highlighting legend items in right-aligned legends now works
- When annotation is not visible labels are no longer highlighted when their features are moused over 
- Adding sequence extracted features (e.g. ORFs) no longer triggers dataHasChanged
- Added "type": "module" to package.json to allow the "import" syntax
- Stop muliple features/plots (from sequence) from being added on every track refresh

## v1.4.2 - 2023-03-10
## Fixed
- Feature popups no longer blocked by invisible features
- Improvements to Angled Labels

## v1.4.1 - 2023-03-01
### Added
- Label placement options (change with Annotation.labelPlacement)
  - Default labels (same as before): labels placed in straight line from map
  - Angled labels (in beta testing): labels spread (fan) out around map
- Captions can be centered "on map" (e.g center of circle) using the following settings:
  - lengthPercent: 50
  - mapOffset: 0

## Changed
- Better highlighting of labels (and their lines)

## v1.3.1 - 2023-02-17
### Added
- Viewer.isAnimating property
- Added animation button to tutorial on controls
- Added additional default window & step size for genomes larger than 10 million bp
- Added map and contig position to feature popovers
- Mousing over features will highlight feature label

## Changed
- Default minArcLength changed from 0 to 1
- Viewer.moveTo() and Viewer.zoomTo() now move along the backbone for circular maps when the zoomFactor is above 10

## Fixed
- Hide annotation labels if feature or track is hidden
- Changing layout will reset map position so canvas isn't empty. Fixes [issue#4](https://github.com/stothard-group/cgview-js/issues/4)

## v1.3.0 - 2022-06-24
### Added
- SVG downloads (IO.downloadSVG). Requires [svgcanvas](https://github.com/zenozeng/svgcanvas)
- Ability to animate map between random number of features or an array of features/bookmarks (Viewer.animate)

### Fixed
- Features are now drawn from start-0.5bp to stop+0.5bp. Fixes [issue#3](https://github.com/stothard-group/cgview-js/issues/3)
- Labels now center properly on small features
- Circle bp scale fixed. Top of circle is equal to 1bp and sequence length + 1
- Fixed disappearing features that wrap origin
- Fixed features that wrap origin from drawing past map boundaries on linear maps

## v1.2.0 - 2022-01-21
- Add tags for features and track dataMethod
- Added IO JSON converter for older versions
- Fixed ColorPicker and Highlighter Popup placement
- GeneticCode and format now saved with settings
- Fixed issue with extracting ORFs from contigs
- Ready for release with https://proksee.ca

## v1.1.0 - 2021-09-29
- Remove 'id' attribute from Contig (Use 'name' instead)
- Duplicate Contig and LegendItem names will automically become unique by appending a number
- Added contig.isMapContig property
- Changed contig.hasSeq() to contig.hasSeq (i.e. property instead of function)
- Refresh feature labels when feature start/stop changes
- Default Annotation font changed from 'sans-serif' to 'monospace'
- Changed events:
  - bookmark-shortcut -> bookmarks-shortcut
  - changed 'drag' event to 'zoom'

## v1.0.0 - 2021-08-24
- Initial Release
