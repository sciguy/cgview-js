--------------------------------------------------------------------------------
# CGView.js Changelog
--------------------------------------------------------------------------------

## 1.9.0 - Unreleased
- Kept support for the deprecated feature track position `both` through v1.x. CGView saves it as `around` and will stop accepting `both` in v2.0.
- Added per-contig `topology` (`circular`, `linear`, or `unknown`) independently of map format and support for features that wrap within their owning contig, including joined locations and translation that respects `codonStart`. Wrapped features are supported for all topologies, with grouped warnings for linear or unknown contigs.
- Added `contextmenu` events with map element details for custom right-click menus and restricted Shift-drag selection to the primary mouse button.
- Added `trackLabel` mouse-event targets for visible track labels, exposing the Track as `element` and the clicked lane as `slot`.
- Added bookmark reordering through `Bookmark.move(newIndex)` and `Viewer.moveBookmark(oldIndex, newIndex)`, with a `bookmarks-moved` event.
- Added screen-aware line-plot contours and `showPlotOutline`, based on work by @paulstothard. Retained `plotRenderer` as an experimental testing switch that may change or be removed without notice.
- Added an `auto` feature decoration that changes from an arc to a progressively sized arrow as its projected length grows.
- Added a Legend `defaultDecoration`, defaulting to `auto`, for LegendItems without an explicit decoration.
- Added `selected` as a Feature attribute, with selected feature rendering support.
- Added configurable map element borders: `showBorder`, `borderColor`, and `borderThickness`.
- Feature and backbone borders now default to automatic colors when `settings.borderColor` is omitted, `undefined`, or `null`, blending each fill 50% toward black or white for background contrast while preserving opacity. Automatic coloring is saved as `null` in JSON.
- Added backbone `showBorder` and `showShading` overrides.
- Updated canvas element drawing to support border styling, selected outlines, and object-style draw options.
- Added `Selection` support to the Viewer, disabled by default.
- Added click selection: click selects one feature, shift-click adds to the selection, Escape clears selected features.
- Added marquee selection with shift-drag.
- Added a Selection checkbox to the test page options.
- Added configurable ruler label positions and horizontal or curved presentations.
- Added built-in and custom theme presets with `light` and `dark` modes. Applying a preset replaces custom colors and preserves opacity. Switching modes and reloading saved maps preserve edited colors and automatic legend assignments. Partial presets inherit Classic's colors.
- Added single-color and per-base nucleotide coloring, plus optional curved sequence text on circular maps. Each contig selects a light or dark palette based on its backbone color. Sequence palettes are independent of themes.
- Added caption `backgroundStyle` options for rectangular backgrounds (the default) or text halos using the background color and opacity, with font-relative halo widths.
- Captions with no explicit background color now follow the current map background, preserving inheritance through JSON reloads and color inversion.
- Added legend `backgroundStyle` options for rectangular backgrounds (the default) or text halos with swatch outlines. Legends now inherit the current map background when no explicit background color is set, including after JSON reloads and color inversion.
- Added `showTrackLabels` for compact feature and plot track identification at close zoom in circular and linear maps. Feature slots include strand, reading-frame, type, or legend details, based on work by @paulstothard.
- Added `Annotation.labelPosition` modes for outside, inline, and automatic feature labels, with automatic placement as the default. Inline labels include smooth bounded font shrinking, optional ellipsis truncation, internal padding, contrast-aware colors, collision handling, and circular or linear text rendering, based on work by @paulstothard.
- Added `Annotation.labelMethod` with `adaptive` (the default) and `classic` outside label rendering. Adaptive smoothly animates label placement during panning and zooming and respects reduced-motion preferences.
- Updated Adaptive from `adaptive-test-4`: overview labels use spare horizontal space for a rounder outline, keep outward pole fans as the circle fills the view, and avoid legends and captions during placement and animation.
- Added shared, flat annotation settings: `labelDensity` (`0..1`, from Clean to Maximum), `keepLabelsInView`, `labelSpacing`, and `labelLineThickness`. Spacing also controls viewport padding. Each setting can be updated independently and is saved in map JSON.
- Removed `labelPlacement`, `labelPlacementFast`, `labelPlacementFull`, and `priorityMax` from the annotation API. JSON import converts `angled` to `adaptive` and `default` to `classic`; maps saved before 1.9 without an explicit method retain Classic.
- Added import conversion for earlier experimental `externalLabelRenderer` and nested `externalLabelRendererOptions` JSON to the flat annotation fields, with explicit flat settings taking precedence.
- Fixed unnamed feature popovers showing `undefined`.
- Kept hover highlights below legends and captions.
- Cleared transient hover state when the pointer leaves the viewer.
- Resumed progressive Canvas drawing after SVG and PNG exports.
- Added browser-based performance benchmarks with local revision comparisons and automated GitHub Actions runs for pull requests and main pushes.
- Fixed blurry large-radius circular arcs in Safari using adaptive polylines. This workaround remains necessary because the underlying Safari canvas rendering bug is still present in Safari 26.6.2 and Safari Technology Preview 251.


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
