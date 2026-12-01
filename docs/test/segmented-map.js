// The options checkbox reveals this panel; a zero gap disables segmentation.
(function initializeSegmentedMapControls() {
  const numberInput = document.getElementById('segmented-map-gap');
  const slider = document.getElementById('segmented-map-slider');
  const effectiveOutput = document.getElementById('segmented-map-effective');
  const angleReadout = document.getElementById('segmented-map-angle-readout');
  const bpOutput = document.getElementById('segmented-map-bp');
  const fractionOutput = document.getElementById('segmented-map-fraction');
  const countOutput = document.getElementById('segmented-map-count');
  const status = document.getElementById('segmented-map-status');
  const contigLines = document.getElementById('segmented-map-contig-lines');
  const edgeThickness = document.getElementById('segmented-map-edge-thickness');
  const contigLabels = document.getElementById('segmented-map-contig-labels');
  const fontSize = document.getElementById('segmented-map-contig-font-size');
  const labelOrientation = document.getElementById('segmented-map-label-orientation');
  const labelPosition = document.getElementById('segmented-map-label-position');
  const contigRuler = document.getElementById('segmented-map-contig-ruler');
  let editingNumber = false;
  let syncFrame;
  let drawFrame;
  let syncedSettings;

  // Preserve unsubmitted edits during unrelated map updates.
  function syncAppearanceInput(input, value, settingsChanged) {
    const saved = String(value ?? '');
    if (settingsChanged || input.defaultValue !== saved) {
      input.defaultValue = input.value = saved;
    }
  }

  function syncControls() {
    if (cgv.loading) { return; }
    const settings = cgv.sequence.contigSettings;
    const gap = settings.gap;
    contigLines.checked = settings.showEdges;
    contigLabels.checked = settings.showLabels;
    labelOrientation.value = settings.labelOrientation;
    labelPosition.value = settings.labelPosition;
    syncAppearanceInput(edgeThickness, settings.toJSON().edgeThickness, settings !== syncedSettings);
    syncAppearanceInput(fontSize, settings.labelFont.size, settings !== syncedSettings);
    syncedSettings = settings;
    contigRuler.checked = cgv.ruler.coordinateSystem === 'contig';
    const mapping = cgv.layout.segmentedMap;
    const effective = (cgv.layout.circularMap?.gap || 0) * 180 / Math.PI;
    const count = cgv.sequence.contigs().filter(contig => contig.visible && contig.length > 0).length;
    if (!editingNumber) { numberInput.value = String(gap); }
    slider.value = String(gap);
    slider.setAttribute('aria-valuetext', `${gap}; ${Number(((mapping?.gapFraction || 0) * 100).toPrecision(5))}% total gap space`);
    angleReadout.hidden = cgv.format !== 'circular';
    effectiveOutput.value = String(Number(effective.toPrecision(5)));
    bpOutput.value = String(Number((mapping?.gapBp || 0).toPrecision(6)));
    fractionOutput.value = String(Number(((mapping?.gapFraction || 0) * 100).toPrecision(5)));
    countOutput.value = String(count);
    status.textContent = count === 0 ? 'Show a contig to see gaps.' :
      cgv.format === 'linear' && count === 1 ? 'A single-contig linear map has no gaps between contigs.' :
      cgv.format === 'linear' ? 'Linear gaps appear only between contigs.' :
      'Circular gaps follow every contig, including the last.';
  }

  function requestSync() {
    if (syncFrame !== undefined) { return; }
    syncFrame = requestAnimationFrame(() => {
      syncFrame = undefined;
      syncControls();
    });
  }

  function requestDraw(fast) {
    if (drawFrame !== undefined) { cancelAnimationFrame(drawFrame); }
    drawFrame = requestAnimationFrame(() => {
      drawFrame = undefined;
      cgv.draw(fast);
    });
  }

  function applyGap(gap, fast = false) {
    cgv.sequence.contigSettings.update({gap});
    requestDraw(fast);
  }

  numberInput.addEventListener('input', () => { editingNumber = true; });
  numberInput.addEventListener('change', () => {
    if (!numberInput.checkValidity()) {
      numberInput.reportValidity();
      return;
    }
    editingNumber = false;
    applyGap(numberInput.valueAsNumber);
  });
  numberInput.addEventListener('blur', () => {
    editingNumber = false;
    syncControls();
  });
  slider.addEventListener('input', () => applyGap(slider.valueAsNumber, true));
  slider.addEventListener('change', () => requestDraw(false));
  contigLines.addEventListener('change', () => {
    cgv.sequence.contigSettings.update({showEdges: contigLines.checked});
  });
  edgeThickness.addEventListener('change', () => {
    if (edgeThickness.reportValidity()) {
      cgv.sequence.contigSettings.update({edgeThickness: edgeThickness.value === '' ? null : edgeThickness.valueAsNumber});
    }
  });
  contigLabels.addEventListener('change', () => {
    cgv.sequence.contigSettings.update({showLabels: contigLabels.checked});
  });
  labelOrientation.addEventListener('change', () => {
    cgv.sequence.contigSettings.update({labelOrientation: labelOrientation.value});
  });
  labelPosition.addEventListener('change', () => {
    cgv.sequence.contigSettings.update({labelPosition: labelPosition.value});
  });
  fontSize.addEventListener('change', () => {
    if (fontSize.reportValidity()) {
      const settings = cgv.sequence.contigSettings;
      const {family, style} = settings.labelFont;
      settings.update({labelFont: `${family},${style},${fontSize.valueAsNumber}`});
    }
  });
  contigRuler.addEventListener('change', () => {
    cgv.ruler.update({coordinateSystem: contigRuler.checked ? 'contig' : 'map'});
    requestDraw(false);
  });
  for (const event of ['sequence-contig-settings-update', 'contigs-add', 'contigs-update', 'contigs-remove',
    'contigs-moved', 'settings-update', 'ruler-update', 'viewer-update']) {
    cgv.on(`${event}.segmented-map`, requestSync);
  }
  cgv.on('cgv-json-load.segmented-map', () => {
    editingNumber = false;
    requestSync(); // Replacement records are constructed after this event.
  });
  syncControls();
})();
