// Tab 3: nanocrystal / precursor concentration calculator.
// Density, molar mass and intrinsic (molar) absorption coefficients are ported 1:1
// from gulo v5.2 (gulo/materials.py). Those epsilon values were determined for CsPbBr3
// by Maes et al., J. Phys. Chem. Lett. 2018, 9, 3093-3097 (SAXS-correlated absorbance);
// gulo v5.2 reuses the same numbers for MAPbBr3/FAPbBr3 as an approximation (the
// Pb-Br framework dominates the UV band used), which is carried over here as-is.

const CONC_MATERIALS = {
  CsPbBr3: {
    label: "CsPbBr₃", shape: "cube",
    density: 4.73, molarMass: 579.8,
    epsilon: { 335: 1.59e5, 375: 1.04e5, 400: 7.7e4 },
    epsNote: "ε(λ) from Maes et al., J. Phys. Chem. Lett. 2018, 9, 3093–3097 (gulo v5.2).",
  },
  MAPbBr3: {
    label: "MAPbBr₃", shape: "cube",
    density: 3.83, molarMass: 479,
    epsilon: { 335: 1.59e5, 375: 1.04e5, 400: 7.7e4 },
    epsNote: "ε(λ) reused from CsPbBr₃ as an approximation (gulo v5.2 materials.py).",
  },
  FAPbBr3: {
    label: "FAPbBr₃", shape: "cube",
    density: 3.78, molarMass: 491.98,
    epsilon: { 335: 1.59e5, 375: 1.04e5, 400: 7.7e4 },
    epsNote: "ε(λ) reused from CsPbBr₃ as an approximation (gulo v5.2 materials.py).",
  },
  CsSnI3: {
    label: "CsSnI₃", shape: "cube",
    density: 4.39, molarMass: 632.3,
    epsilon: { 700: 1e3 },
    epsNote: "Preliminary, unreferenced value carried over from gulo v5.2 materials.py.",
  },
};

(function () {
  const selMaterial = document.getElementById("conc-sel-material");
  const inSize = document.getElementById("conc-in-size");
  const sizeUnit = document.getElementById("conc-size-unit");
  const btnUseSizing = document.getElementById("conc-btn-use-sizing");
  const sizeInfo = document.getElementById("conc-size-info");

  const modeButtons = document.querySelectorAll("#conc-mode-toggle .dir-btn");
  const rowDirect = document.getElementById("conc-row-direct");
  const rowAbsorbance = document.getElementById("conc-row-absorbance");
  const inMolar = document.getElementById("conc-in-molar");
  const inMass = document.getElementById("conc-in-mass");
  const selWavelength = document.getElementById("conc-sel-wavelength");
  const inAbsorbance = document.getElementById("conc-in-absorbance");
  const inPathlength = document.getElementById("conc-in-pathlength");
  const epsNote = document.getElementById("conc-eps-note");
  const absorbanceMolarOut = document.getElementById("conc-absorbance-molar");
  const citationEl = document.getElementById("conc-citation");

  const resultUnits = document.getElementById("conc-result-units");
  const resultNcMolar = document.getElementById("conc-result-nc-molar");
  const resultNcNumber = document.getElementById("conc-result-nc-number");
  const resultMass = document.getElementById("conc-result-mass");
  const inVolume = document.getElementById("conc-in-volume");
  const totalBox = document.getElementById("conc-total-box");
  const resultTotal = document.getElementById("conc-result-total");

  let mode = "direct";

  for (const key in CONC_MATERIALS) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = CONC_MATERIALS[key].label;
    selMaterial.appendChild(opt);
  }

  function currentMaterial() { return CONC_MATERIALS[selMaterial.value]; }

  function populateWavelengths() {
    const mat = currentMaterial();
    selWavelength.innerHTML = "";
    Object.keys(mat.epsilon).forEach((wl) => {
      const opt = document.createElement("option");
      opt.value = wl;
      opt.textContent = `${wl} nm  (ε = ${fmt(mat.epsilon[wl], 3)} M⁻¹cm⁻¹)`;
      selWavelength.appendChild(opt);
    });
    epsNote.textContent = mat.epsNote;
  }

  function nativeVolumeNm3(size, shape) {
    return shape === "cube" ? Math.pow(size, 3) : Shape.volSphere(size);
  }

  // Monomer (formula-unit) concentration in mol/L, from whichever input mode is active.
  function getMonomerMolar() {
    if (mode === "direct") {
      const v = parseFloat(inMolar.value);
      return isFinite(v) && v > 0 ? v : NaN;
    }
    const mat = currentMaterial();
    const eps = mat.epsilon[selWavelength.value];
    const A = parseFloat(inAbsorbance.value);
    const l = parseFloat(inPathlength.value);
    if (!isFinite(A) || !isFinite(l) || l <= 0 || !eps) return NaN;
    return A / (eps * l);
  }

  function compute() {
    const mat = currentMaterial();
    sizeUnit.textContent = mat.shape === "cube" ? "nm (cube edge)" : "nm (diameter)";

    const size = parseFloat(inSize.value);
    if (!isFinite(size) || size <= 0) {
      sizeInfo.textContent = "Enter a nanocrystal size.";
      clearResults();
      return;
    }

    const volNm3 = nativeVolumeNm3(size, mat.shape);
    const volCm3 = volNm3 * 1e-21;
    const massPerNC_g = mat.density * volCm3;
    const molesPerNC = massPerNC_g / mat.molarMass;
    const unitsPerNC = molesPerNC * PHYS.N_A;

    const equivLabel = mat.shape === "cube"
      ? `≈ ${fmt(Shape.cubeToSphere(size), 4)} nm confinement-equivalent sphere diameter`
      : `≈ ${fmt(Shape.sphereToCube(size), 4)} nm confinement-equivalent cube edge`;
    sizeInfo.textContent = `volume ≈ ${fmt(volNm3, 4)} nm³  ·  ${equivLabel}`;

    // absorbance-mode readout
    if (mode === "absorbance") {
      const cAbs = getMonomerMolar();
      absorbanceMolarOut.textContent = isFinite(cAbs)
        ? `${fmt(cAbs, 4)} mol/L  ≈  ${fmt(cAbs * mat.molarMass, 4)} mg/mL`
        : "—";
    }

    const cMonomer = getMonomerMolar();
    if (!isFinite(cMonomer) || cMonomer <= 0 || !isFinite(unitsPerNC) || unitsPerNC <= 0) {
      clearResults();
      return;
    }

    const cNC_molar = cMonomer / unitsPerNC;               // mol NC / L
    const cNC_perML = (cNC_molar * PHYS.N_A) / 1000;        // particles / mL
    const cMass = cMonomer * mat.molarMass;                 // mg/mL == g/L

    resultUnits.textContent = fmt(unitsPerNC, 4);
    resultNcMolar.textContent = `${fmt(cNC_molar, 4)} mol/L`;
    resultNcNumber.textContent = `${fmt(cNC_perML, 4)} particles/mL`;
    resultMass.textContent = `${fmt(cMass, 4)} mg/mL`;

    const vol = parseFloat(inVolume.value);
    if (isFinite(vol) && vol > 0) {
      totalBox.style.display = "";
      resultTotal.textContent = `${fmt(cNC_perML * vol, 4)} nanocrystals`;
    } else {
      totalBox.style.display = "none";
    }
  }

  function clearResults() {
    resultUnits.textContent = "—";
    resultNcMolar.textContent = "—";
    resultNcNumber.textContent = "—";
    resultMass.textContent = "—";
    totalBox.style.display = "none";
  }

  function setMode(m) {
    mode = m;
    modeButtons.forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
    rowDirect.style.display = m === "direct" ? "" : "none";
    rowAbsorbance.style.display = m === "absorbance" ? "" : "none";
    compute();
  }
  modeButtons.forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

  selMaterial.addEventListener("change", () => {
    populateWavelengths();
    citationEl.textContent = `Density = ${currentMaterial().density} g/cm³, M = ${currentMaterial().molarMass} g/mol (gulo v5.2 materials.py).`;
    compute();
  });

  inSize.addEventListener("input", compute);
  btnUseSizing.addEventListener("click", () => {
    const last = window.GuloSizing && window.GuloSizing.getLastResult();
    if (!last) return;
    const targetShape = currentMaterial().shape;
    const size = last.shape === targetShape
      ? last.size
      : (targetShape === "cube" ? Shape.sphereToCube(last.size) : Shape.cubeToSphere(last.size));
    inSize.value = fmt(size, 4);
    compute();
  });

  inMolar.addEventListener("input", () => {
    const v = parseFloat(inMolar.value);
    if (isFinite(v) && v > 0) inMass.value = fmt(v * currentMaterial().molarMass, 4);
    compute();
  });
  inMass.addEventListener("input", () => {
    const v = parseFloat(inMass.value);
    if (isFinite(v) && v > 0) inMolar.value = fmt(v / currentMaterial().molarMass, 4);
    compute();
  });
  selWavelength.addEventListener("change", compute);
  inAbsorbance.addEventListener("input", compute);
  inPathlength.addEventListener("input", compute);
  inVolume.addEventListener("input", compute);

  // init
  selMaterial.value = "CsPbBr3";
  populateWavelengths();
  citationEl.textContent = `Density = ${currentMaterial().density} g/cm³, M = ${currentMaterial().molarMass} g/mol (gulo v5.2 materials.py).`;
  inSize.value = "8.0";
  inMolar.value = "1.0e-4";
  inMass.value = fmt(1.0e-4 * currentMaterial().molarMass, 4);
  inAbsorbance.value = "0.1";
  setMode("direct");
})();
