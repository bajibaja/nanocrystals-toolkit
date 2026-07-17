// Tab 1: quick calculator + two synced electromagnetic-spectrum widgets.

(function () {
  const inEnergy = document.getElementById("in-energy");
  const inWavelength = document.getElementById("in-wavelength");
  const inWavenumber = document.getElementById("in-wavenumber");
  const inFrequency = document.getElementById("in-frequency");
  const btnReset = document.getElementById("btn-reset");
  const readout1 = document.getElementById("readout-uvvisnir");
  const readout2 = document.getElementById("readout-full-em");

  let currentNm = 500;

  // ---- color functions -------------------------------------------------
  const DARK_UV = [18, 10, 36];
  const DARK_NIR = [26, 14, 12];

  function colorAtUvVisNir(nm) {
    if (nm < 380) {
      const t = (nm - 200) / (380 - 200);
      return lerpRgb(DARK_UV, wavelengthToRGB(380), Math.min(Math.max(t, 0), 1));
    }
    if (nm <= 750) return wavelengthToRGB(nm);
    const t = (nm - 750) / (2000 - 750);
    return lerpRgb(wavelengthToRGB(700), DARK_NIR, Math.min(Math.max(t, 0), 1));
  }

  const EM_ANCHORS = [
    [1e-4, [205, 160, 255]],
    [1e-2, [150, 110, 250]],
    [10, [80, 130, 250]],
    [380, wavelengthToRGB(380)],
    [750, wavelengthToRGB(750)],
    [1e6, [255, 110, 60]],
    [1e9, [255, 172, 60]],
    [1e13, [255, 216, 110]],
  ];
  function colorAtFullEM(nm) {
    if (nm >= 380 && nm <= 750) return wavelengthToRGB(nm);
    for (let i = 0; i < EM_ANCHORS.length - 1; i++) {
      const [nmA, cA] = EM_ANCHORS[i];
      const [nmB, cB] = EM_ANCHORS[i + 1];
      if (nm >= nmA && nm <= nmB) {
        const t = (Math.log10(nm) - Math.log10(nmA)) / (Math.log10(nmB) - Math.log10(nmA));
        return lerpRgb(cA, cB, t);
      }
    }
    return nm < EM_ANCHORS[0][0] ? EM_ANCHORS[0][1] : EM_ANCHORS[EM_ANCHORS.length - 1][1];
  }

  // ---- widgets -----------------------------------------------------------
  const widgetUvVisNir = createSpectrumWidget(document.getElementById("widget-uvvisnir"), {
    scale: "linear",
    min: 200,
    max: 2000,
    colorAt: colorAtUvVisNir,
    bandLabels: [
      { from: 200, to: 380, label: "UV" },
      { from: 380, to: 750, label: "Visible" },
      { from: 750, to: 2000, label: "NIR" },
    ],
    axisTicks: [200, 500, 800, 1100, 1400, 1700, 2000].map((nm) => ({ nm, label: `${nm}` })),
    onChange: (nm) => syncAll(nm, null),
  });

  const widgetFullEM = createSpectrumWidget(document.getElementById("widget-full-em"), {
    scale: "log",
    min: 1e-4,
    max: 1e13,
    colorAt: colorAtFullEM,
    bandLabels: [
      { from: 1e-4, to: 1e-2, label: "Gamma ray" },
      { from: 1e-2, to: 10, label: "X-ray" },
      { from: 10, to: 380, label: "UV" },
      { from: 380, to: 750, label: "" },
      { from: 750, to: 1e6, label: "Infrared" },
      { from: 1e6, to: 1e9, label: "Microwave" },
      { from: 1e9, to: 1e13, label: "Radio" },
    ],
    axisTicks: [
      { nm: 1e-3, label: "1 pm" },
      { nm: 1, label: "1 nm" },
      { nm: 1e3, label: "1 µm" },
      { nm: 1e6, label: "1 mm" },
      { nm: 1e9, label: "1 m" },
      { nm: 1e12, label: "1 km" },
    ],
    onChange: (nm) => syncAll(nm, null),
  });

  // ---- state sync ----------------------------------------------------------
  function syncAll(nm, sourceId) {
    if (!isFinite(nm) || nm <= 0) return;
    currentNm = nm;

    if (sourceId !== "in-energy") inEnergy.value = fmt(Conv.nmToEv(nm), 4);
    if (sourceId !== "in-wavelength") inWavelength.value = fmt(nm, 5);
    if (sourceId !== "in-wavenumber") inWavenumber.value = fmt(Conv.nmToCm1(nm), 5);
    if (sourceId !== "in-frequency") inFrequency.value = fmt(Conv.nmToHz(nm) / 1e12, 4);

    widgetUvVisNir.update(nm);
    widgetFullEM.update(nm);

    const summary = `${fmt(nm, 5)} nm  ·  ${fmt(Conv.nmToEv(nm), 4)} eV  ·  ${fmt(Conv.nmToCm1(nm), 5)} cm⁻¹  ·  ${fmt(Conv.nmToHz(nm) / 1e12, 4)} THz`;
    readout1.textContent = summary;
    readout2.textContent = summary;

    window.dispatchEvent(new CustomEvent("gulo:nm-changed", { detail: { nm } }));
  }

  inEnergy.addEventListener("input", () => {
    const v = parseFloat(inEnergy.value);
    if (isFinite(v) && v > 0) syncAll(Conv.evToNm(v), "in-energy");
  });
  inWavelength.addEventListener("input", () => {
    const v = parseFloat(inWavelength.value);
    if (isFinite(v) && v > 0) syncAll(v, "in-wavelength");
  });
  inWavenumber.addEventListener("input", () => {
    const v = parseFloat(inWavenumber.value);
    if (isFinite(v) && v > 0) syncAll(Conv.cm1ToNm(v), "in-wavenumber");
  });
  inFrequency.addEventListener("input", () => {
    const v = parseFloat(inFrequency.value);
    if (isFinite(v) && v > 0) syncAll(Conv.hzToNm(v * 1e12), "in-frequency");
  });
  btnReset.addEventListener("click", () => syncAll(500, null));

  syncAll(500, null);

  window.GuloConverter = {
    getNm: () => currentNm,
    setNm: (nm) => syncAll(nm, null),
  };
})();
