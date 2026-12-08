// Tab 2: nanocrystal sizing curves.
// Formulas and coefficients ported 1:1 from gulo v5.2 (gulo/nc_sizing.py, gulo/materials.py).

const RY_EV = 13.605693122994;   // Rydberg energy, eV (CODATA)
const A0_NM = 0.0529177210903;   // Bohr radius of hydrogen, nm (CODATA)
const SE_ALPHA = 0.7;            // non-parabolicity / size-distribution correction (Aubert et al.)

// ---- sizing models, ported from gulo/nc_sizing.py ---------------------------

// Aubert et al., Nano Lett. 2022 — semi-empirical, gives an equivalent-sphere diameter.
// Uses |E_0| in the correction term (not just E_0) so that negative-gap semiconductors
// (e.g. HgTe, E_0 < 0) are handled the same way the paper does in going from eq 6 to eq
// 8/9: the gap is forced to extrapolate to 0 eV for d -> infinity instead of to E_0. For
// every positive-E_0 material |E_0| = E_0, so this is a no-op there (verified against
// gulo's own utils.py, which already carried the abs()).
function semiEmpirical_energyFromSize(d, p) {
  const { E_0, eps_inf, d_Bohr } = p;
  const E_fit = (2 * SE_ALPHA * Math.PI ** 2 * RY_EV * A0_NM) / (eps_inf * d_Bohr);
  const ex = Math.exp(-d / d_Bohr);
  const inside = E_0 ** 2 + (4 * Math.abs(E_0) * E_fit * ex) / Math.pow(1 - ex, 2);
  return 0.5 * (E_0 + Math.sqrt(Math.max(inside, 0)));
}
function semiEmpirical_sizeFromEnergy(E, p) {
  const { E_0, eps_inf, d_Bohr } = p;
  const dE = Math.max(E - E_0, 1e-90);
  const xsq = 1 + (2 * eps_inf * d_Bohr * E * dE) / (SE_ALPHA * Math.PI ** 2 * RY_EV * A0_NM * Math.abs(E_0));
  const x = Math.sqrt(Math.max(xsq, 0));
  if (x <= 1) return NaN;
  return d_Bohr * Math.log((x + 1) / (x - 1));
}

// Akkerman et al., Science 2022 — power law: size = amplitude * (E - E_0)^power
function power_sizeFromEnergy(E, p) {
  const { E_0, amplitude, power } = p;
  const base = E - E_0 > 0 ? E - E_0 : 1e-90;
  return amplitude * Math.pow(base, power);
}
function power_energyFromSize(d, p) {
  const { E_0, amplitude, power } = p;
  const base = d / amplitude > 0 ? d / amplitude : 1e-90;
  return E_0 + Math.pow(base, 1 / power);
}

// Maes et al. — inverse-polynomial law: size = 1 / (alpha*(E-E0)^gamma + beta) [solved as quadratic in 1/(E-E0)]
// gulo's own getSizingInversePoly always takes np.minimum(root1, root2), which happens
// to be the physical (positive) root for CsPbBr3's fitted coefficients (gamma < 0
// there) but can silently return a *negative* size for coefficient sets with gamma > 0
// -- so this picks the smallest strictly positive root instead, which reduces to the
// same answer whenever both roots are positive.
function inversePoly_sizeFromEnergy(E, p) {
  const { E_0, alpha, beta, gamma } = p;
  const K = 1 / (E - E_0);
  const a = gamma, b = beta, c = alpha - K;
  if (a === 0) return -c / b > 0 ? -c / b : NaN;   // linear when gamma = 0
  let delta = b * b - 4 * a * c;
  if (delta < 0) delta = 0;
  const sq = Math.sqrt(delta);
  const r1 = (-b + sq) / (2 * a);
  const r2 = (-b - sq) / (2 * a);
  const positives = [r1, r2].filter((r) => r > 0);
  if (positives.length === 0) return NaN;
  return Math.min(...positives);
}
function inversePoly_energyFromSize(d, p) {
  const { E_0, alpha, beta, gamma } = p;
  return E_0 + 1 / (alpha + beta * d + gamma * d * d);
}

function energyFromSize(method, d) {
  if (method.kind === "semiempirical") return semiEmpirical_energyFromSize(d, method.params);
  if (method.kind === "power") return power_energyFromSize(d, method.params);
  if (method.kind === "inversepoly") return inversePoly_energyFromSize(d, method.params);
}
function sizeFromEnergy(method, E) {
  if (method.kind === "semiempirical") return semiEmpirical_sizeFromEnergy(E, method.params);
  if (method.kind === "power") return power_sizeFromEnergy(E, method.params);
  if (method.kind === "inversepoly") return inversePoly_sizeFromEnergy(E, method.params);
}

// ---- material library ---------------------------------------------------------
// The 4 lead-halide perovskites below are ported 1:1 from gulo v5.2 (gulo/materials.py).
// The elemental/binary semiconductors are added from Table 1 and Table 2 of Aubert et
// al., Nano Lett. 2022, 22, 1778-1785 (the E_0 / eps_inf / d_fit columns, i.e. the
// experimentally-refined Bohr diameter the paper itself recommends for sizing real QDs).
// Note: Zn-chalcogenides (ZnS, ZnSe, ZnTe) were NOT among the materials tested in that
// paper, so they are intentionally left out rather than guessed.

const AUBERT_CIT = "T. Aubert et al., Nano Lett. 2022, 22, 1778–1785, doi:10.1021/acs.nanolett.2c00056";
const AKKERMAN_CIT = "Q. A. Akkerman et al., Science 2022, 377, 1406–1412";
const MAES_CIT = "J. Maes et al., J. Phys. Chem. Lett. 2018, 9, 3093–3097, doi:10.1021/acs.jpclett.8b01065";

function aubertTable(n) {
  return `${AUBERT_CIT} (Table ${n}, d_fit)`;
}

const MATERIALS = {
  CsPbBr3: {
    label: "CsPbBr₃",
    fullName: "Cesium lead bromide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 2.38, eps_inf: 7.3, d_Bohr: 6.1 },
        range: [2.2, 14], citation: AUBERT_CIT,
      },
      InverseQuadratic_Cube: {
        label: "Inverse polynomial (Maes et al.)",
        kind: "inversepoly", shape: "cube",
        params: { E_0: 2.25, alpha: -1.26, beta: 0.996, gamma: -0.0324 },
        range: [3, 16], citation: MAES_CIT,
      },
      PowerLaw_insitu: {
        label: "Power law (Akkerman et al. form, in-situ fit)",
        kind: "power", shape: "cube",
        params: { E_0: 2.3815, amplitude: 1.904, power: -0.589 },
        range: [3, 16], citation: `${AKKERMAN_CIT} (functional form); parameters fit in-situ, cf. F. Montanarella et al., Nano Lett. 2023, 23, 667–676`,
      },
    },
  },
  FAPbBr3: {
    label: "FAPbBr₃",
    fullName: "Formamidinium lead bromide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 2.35, eps_inf: 8.2, d_Bohr: 5.4 },
        range: [2.0, 14], citation: AUBERT_CIT,
      },
      InverseQuadratic_sphere: {
        label: "Inverse polynomial (Maes et al.)",
        kind: "inversepoly", shape: "sphere",
        params: { E_0: 2.225, alpha: -1.294, beta: 0.963, gamma: -0.025 },
        range: [2.5, 15], citation: MAES_CIT,
      },
      PowerLaw_sphere: {
        label: "Power law (Akkerman et al.)",
        kind: "power", shape: "sphere",
        params: { E_0: 2.303, amplitude: 2.102, power: -0.659 },
        range: [2.5, 15], citation: AKKERMAN_CIT,
      },
    },
  },
  CsSnI3: {
    label: "CsSnI₃",
    fullName: "Cesium tin iodide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al. form)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.4095, eps_inf: 7.24, d_Bohr: 6.495 },
        range: [2.5, 15],
        citation: `${AUBERT_CIT} (functional form); E₀/ε∞/d_Bohr fitted in-house (gulo v5.2 materials.py)`,
      },
    },
  },

  // ---- Cd-, Pb-, Hg-, In- and Si-based QDs, from Aubert et al. Table 1 & 2 -----
  CdS: {
    label: "CdS",
    fullName: "Cadmium sulfide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 2.471, eps_inf: 5.3, d_Bohr: 3.5 },
        range: [1.5, 10], citation: aubertTable(1),
      },
    },
  },
  CdSe: {
    label: "CdSe",
    fullName: "Cadmium selenide (mixed / unknown polytype)",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.698, eps_inf: 6.2, d_Bohr: 6.8 },
        range: [1.5, 10], citation: aubertTable(1) + " — average of wurtzite/zinc-blende fits",
      },
    },
  },
  "CdSe-wz": {
    label: "CdSe (wurtzite)",
    fullName: "Cadmium selenide, wurtzite polytype",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.736, eps_inf: 6.2, d_Bohr: 5.4 },
        range: [1.5, 10], citation: aubertTable(1),
      },
    },
  },
  "CdSe-zb": {
    label: "CdSe (zinc blende)",
    fullName: "Cadmium selenide, zinc-blende polytype",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.660, eps_inf: 6.2, d_Bohr: 7.7 },
        range: [1.5, 10], citation: aubertTable(1),
      },
    },
  },
  CdTe: {
    label: "CdTe",
    fullName: "Cadmium telluride",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.50, eps_inf: 7.1, d_Bohr: 8.9 },
        range: [2, 12], citation: aubertTable(2),
      },
    },
  },
  PbS: {
    label: "PbS",
    fullName: "Lead sulfide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 0.42, eps_inf: 17.4, d_Bohr: 54 },
        range: [2, 15], citation: aubertTable(1),
      },
    },
  },
  PbSe: {
    label: "PbSe",
    fullName: "Lead selenide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 0.31, eps_inf: 23.6, d_Bohr: 82 },
        range: [2, 15], citation: aubertTable(1),
      },
    },
  },
  PbTe: {
    label: "PbTe",
    fullName: "Lead telluride",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 0.32, eps_inf: 33.4, d_Bohr: 103 },
        range: [2, 15], citation: aubertTable(2) + " — paper notes predicted sizes run ~1–2 nm large for PbTe",
      },
    },
  },
  InP: {
    label: "InP",
    fullName: "Indium phosphide",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.345, eps_inf: 9.5, d_Bohr: 12.3 },
        range: [1.5, 12], citation: aubertTable(2),
      },
    },
  },
  Si: {
    label: "Si",
    fullName: "Silicon (indirect gap)",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: 1.105, eps_inf: 11.6, d_Bohr: 9.2 },
        range: [3, 12], citation: aubertTable(2) + " — fitted to PL data, valid for d > 3 nm",
      },
    },
  },
  HgTe: {
    label: "HgTe",
    fullName: "Mercury telluride (negative-gap / semimetal)",
    methods: {
      SemiEmpirical: {
        label: "Semi-empirical (Aubert et al.)",
        kind: "semiempirical", shape: "sphere",
        params: { E_0: -0.32, eps_inf: 14, d_Bohr: 73 },
        range: [2, 20], citation: aubertTable(2) + " — bulk gap is negative (inverted band structure); the optical gap extrapolates to 0 eV, not to E_0, for large sizes",
      },
    },
  },
};

// ---- user-defined coefficients ----------------------------------------------
// The three models with editable coefficients, starting from the CsPbBr3 values.

const custom = (label, kind, params) => ({
  label, kind, params, shape: "sphere", range: [2, 20], custom: true,
  citation: "Your own coefficients (the starting values are those of CsPbBr₃).",
});

MATERIALS.Custom = {
  label: "Custom",
  fullName: "your own coefficients",
  methods: {
    SemiEmpirical: custom("Semi-empirical (Aubert et al. form)", "semiempirical",
      { E_0: 2.38, eps_inf: 7.3, d_Bohr: 6.1 }),
    InversePoly: custom("Inverse polynomial (Maes et al. form)", "inversepoly",
      { E_0: 2.25, alpha: -1.26, beta: 0.996, gamma: -0.0324 }),
    PowerLaw: custom("Power law (Akkerman et al. form)", "power",
      { E_0: 2.3815, amplitude: 1.904, power: -0.589 }),
  },
};

// input fields shown for each model: [parameter, symbol, unit]
const COEFF_FIELDS = {
  semiempirical: [["E_0", "E₀, bulk gap", "eV"], ["eps_inf", "ε∞, optical dielectric constant", "–"], ["d_Bohr", "d₀, Bohr diameter", "nm"]],
  inversepoly: [["E_0", "E₀", "eV"], ["alpha", "α", "eV⁻¹"], ["beta", "β", "eV⁻¹ nm⁻¹"], ["gamma", "γ", "eV⁻¹ nm⁻²"]],
  power: [["E_0", "E₀", "eV"], ["amplitude", "A", "nm eV⁻ᵖ"], ["power", "p", "–"]],
};

// every coefficient filled in, and none that would make the model undefined
function coefficientsValid({ kind, params }) {
  if (!Object.values(params).every(Number.isFinite)) return false;
  if (kind === "semiempirical") return params.E_0 !== 0 && params.eps_inf > 0 && params.d_Bohr > 0;
  if (kind === "power") return params.amplitude > 0 && params.power !== 0;
  return params.beta !== 0 || params.gamma !== 0;
}

// ---- plot ---------------------------------------------------------------

function buildSizingPlot(container, { sizes, energies, xLabel, yLabel, marker, curveColor, method, recommendedRange, onScrub }) {
  const W = 620, H = 400;
  const mL = 62, mR = 20, mT = 20, mB = 50;
  const plotW = W - mL - mR, plotH = H - mT - mB;

  const xs = sizes, ys = energies;
  let xMin = Math.min(...xs), xMax = Math.max(...xs);
  let yMin = Math.min(...ys, marker ? marker.y : Infinity);
  let yMax = Math.max(...ys, marker ? marker.y : -Infinity);
  const yPad = (yMax - yMin) * 0.1 || 0.1;
  yMin -= yPad; yMax += yPad;

  const xPix = (x) => mL + ((x - xMin) / (xMax - xMin)) * plotW;
  const yPix = (y) => mT + (1 - (y - yMin) / (yMax - yMin)) * plotH;
  const xOfPix = (px) => xMin + ((px - mL) / plotW) * (xMax - xMin);

  const svg = el("svg", {
    viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid meet",
    class: "sizing-plot-svg",
  });

  // gridlines + ticks
  const NTICKS = 6;
  for (let i = 0; i <= NTICKS; i++) {
    const xv = xMin + (i / NTICKS) * (xMax - xMin);
    const x = xPix(xv);
    svg.appendChild(el("line", { x1: x, x2: x, y1: mT, y2: mT + plotH, stroke: "#232a33", "stroke-width": 1 }));
    const t = el("text", { x, y: mT + plotH + 18, "text-anchor": "middle", fill: "#c7cfd8", "font-size": "12.5" });
    t.textContent = xv.toFixed(1);
    svg.appendChild(t);
  }
  for (let i = 0; i <= 5; i++) {
    const yv = yMin + (i / 5) * (yMax - yMin);
    const y = yPix(yv);
    svg.appendChild(el("line", { x1: mL, x2: mL + plotW, y1: y, y2: y, stroke: "#232a33", "stroke-width": 1 }));
    const t = el("text", { x: mL - 8, y: y + 4, "text-anchor": "end", fill: "#c7cfd8", "font-size": "12.5" });
    t.textContent = yv.toFixed(2);
    svg.appendChild(t);
  }

  // axes
  svg.appendChild(el("line", { x1: mL, x2: mL, y1: mT, y2: mT + plotH, stroke: "#a7b0bc", "stroke-width": 1.2 }));
  svg.appendChild(el("line", { x1: mL, x2: mL + plotW, y1: mT + plotH, y2: mT + plotH, stroke: "#a7b0bc", "stroke-width": 1.2 }));

  // axis labels
  const xl = el("text", { x: mL + plotW / 2, y: H - 8, "text-anchor": "middle", fill: "#e8edf3", "font-size": "12" });
  xl.textContent = xLabel;
  svg.appendChild(xl);
  const yl = el("text", {
    x: 16, y: mT + plotH / 2, "text-anchor": "middle", fill: "#e8edf3", "font-size": "12",
    transform: `rotate(-90 16 ${mT + plotH / 2})`,
  });
  yl.textContent = yLabel;
  svg.appendChild(yl);

  // curve — split into a solid segment within the model's citation-recommended range
  // and dashed/faded segments for whatever the user has extended the plot range into.
  const color = curveColor || "#3aa0ff";
  const [recLo, recHi] = recommendedRange || [xMin, xMax];
  function segPath(indices) {
    let d = "";
    indices.forEach((i, j) => {
      const px = xPix(xs[i]), py = yPix(ys[i]);
      d += (j === 0 ? "M" : "L") + px.toFixed(1) + "," + py.toFixed(1) + " ";
    });
    return d;
  }
  const belowIdx = [], withinIdx = [], aboveIdx = [];
  xs.forEach((x, i) => {
    if (x < recLo) belowIdx.push(i);
    else if (x > recHi) aboveIdx.push(i);
    else withinIdx.push(i);
  });
  if (belowIdx.length && withinIdx.length) belowIdx.push(withinIdx[0]);
  if (aboveIdx.length && withinIdx.length) aboveIdx.unshift(withinIdx[withinIdx.length - 1]);
  if (belowIdx.length > 1) svg.appendChild(el("path", { d: segPath(belowIdx), fill: "none", stroke: color, "stroke-width": 2, "stroke-dasharray": "5 4", opacity: "0.5" }));
  if (withinIdx.length > 1) svg.appendChild(el("path", { d: segPath(withinIdx), fill: "none", stroke: color, "stroke-width": 2.4 }));
  if (aboveIdx.length > 1) svg.appendChild(el("path", { d: segPath(aboveIdx), fill: "none", stroke: color, "stroke-width": 2, "stroke-dasharray": "5 4", opacity: "0.5" }));

  // marker (always built so it can be cheaply repositioned on hover, without
  // rebuilding the whole plot every pointermove)
  const hasMarker = marker && isFinite(marker.x) && isFinite(marker.y);
  const markerVLine = el("line", { y1: mT, y2: mT + plotH, stroke: "#ffd23a", "stroke-width": 1, "stroke-dasharray": "4 3", opacity: hasMarker ? "0.6" : "0" });
  const markerHLine = el("line", { x1: mL, x2: mL + plotW, stroke: "#ffd23a", "stroke-width": 1, "stroke-dasharray": "4 3", opacity: hasMarker ? "0.6" : "0" });
  const markerDot = el("circle", { r: 6, fill: "#ffd23a", stroke: "#0f1216", "stroke-width": 2, opacity: hasMarker ? "1" : "0" });
  svg.appendChild(markerVLine);
  svg.appendChild(markerHLine);
  svg.appendChild(markerDot);

  function placeMarker(xVal, yVal) {
    const mx = xPix(Math.min(Math.max(xVal, xMin), xMax));
    const my = yPix(Math.min(Math.max(yVal, yMin), yMax));
    markerVLine.setAttribute("x1", mx); markerVLine.setAttribute("x2", mx);
    markerVLine.setAttribute("opacity", "0.6");
    markerHLine.setAttribute("y1", my); markerHLine.setAttribute("y2", my);
    markerHLine.setAttribute("opacity", "0.6");
    markerDot.setAttribute("cx", mx); markerDot.setAttribute("cy", my);
    markerDot.setAttribute("opacity", "1");
  }
  if (hasMarker) placeMarker(marker.x, marker.y);

  // hover/drag cursor: scrub along the curve, mirroring the spectrum widgets in the
  // Converter tab (plain hover moves it on a mouse; pointerdown+capture lets touch drag).
  if (method && onScrub) {
    function handleMove(clientX) {
      const rect = svg.getBoundingClientRect();
      const px = ((clientX - rect.left) / rect.width) * W;
      const size = Math.min(Math.max(xOfPix(px), xMin), xMax);
      const energy = energyFromSize(method, size);
      if (!isFinite(energy)) return;
      placeMarker(size, energy);
      onScrub(size, energy);
    }
    svg.addEventListener("pointerdown", (e) => { svg.setPointerCapture(e.pointerId); handleMove(e.clientX); });
    svg.addEventListener("pointermove", (e) => handleMove(e.clientX));
    svg.style.cursor = "crosshair";
  }

  container.innerHTML = "";
  container.appendChild(svg);
}

// ---- UI wiring -------------------------------------------------------------

(function () {
  const selMaterial = document.getElementById("sel-material");
  const selMethod = document.getElementById("sel-method");
  const methodNote = document.getElementById("method-note");
  const dirButtons = document.querySelectorAll("#direction-toggle .dir-btn");
  const rowEnergyInput = document.getElementById("row-energy-input");
  const rowEnergyWl = document.getElementById("row-energy-wl");
  const rowSizeInput = document.getElementById("row-size-input");
  const sizingInEnergy = document.getElementById("sizing-in-energy");
  const sizingInWavelength = document.getElementById("sizing-in-wavelength");
  const sizingInSize = document.getElementById("sizing-in-size");
  const sizingSizeUnit = document.getElementById("sizing-size-unit");
  const resultPrimary = document.getElementById("result-primary");
  const resultSecondary = document.getElementById("result-secondary");
  const resultTertiary = document.getElementById("result-tertiary");
  const citationEl = document.getElementById("method-citation");
  const plotContainer = document.getElementById("sizing-plot");
  const plotMinInput = document.getElementById("sizing-plot-min");
  const plotMaxInput = document.getElementById("sizing-plot-max");
  const plotResetBtn = document.getElementById("sizing-plot-reset");
  const coeffBox = document.getElementById("custom-coeffs");
  const coeffFields = document.getElementById("custom-coeff-fields");
  const coeffShape = document.getElementById("custom-shape");

  let direction = "e2d";
  let lastResult = null;

  for (const key in MATERIALS) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = `${MATERIALS[key].label} — ${MATERIALS[key].fullName}`;
    selMaterial.appendChild(opt);
  }

  function currentMaterial() { return MATERIALS[selMaterial.value]; }
  function currentMethod() {
    const mat = currentMaterial();
    return mat ? mat.methods[selMethod.value] : null;
  }

  function populateMethods() {
    const mat = currentMaterial();
    selMethod.innerHTML = "";
    const keys = Object.keys(mat.methods);
    if (keys.length === 0) {
      const opt = document.createElement("option");
      opt.textContent = "No method available";
      selMethod.appendChild(opt);
      selMethod.disabled = true;
      methodNote.textContent = `No sizing-curve coefficients are parameterized for ${mat.label} in gulo v5.2 yet.`;
      methodNote.classList.add("warn");
    } else {
      selMethod.disabled = false;
      methodNote.classList.remove("warn");
      keys.forEach((k) => {
        const opt = document.createElement("option");
        opt.value = k;
        opt.textContent = mat.methods[k].label;
        selMethod.appendChild(opt);
      });
    }
    updateMethodNote();
  }

  function updateMethodNote() {
    const method = currentMethod();
    renderCoefficientFields(method);
    if (!method) { citationEl.textContent = ""; return; }
    describeMethod(method);
    citationEl.textContent = method.citation;
    resetPlotRange();
  }

  function describeMethod(method) {
    const shapeTxt = method.shape === "cube"
      ? "Returns a nanocube edge length."
      : "Returns an equivalent-sphere diameter.";
    methodNote.textContent = method.custom
      ? `${shapeTxt} No validated range: check the curve against your own data.`
      : `${shapeTxt} Valid roughly over ${method.range[0]}–${method.range[1]} nm.`;
  }

  function renderCoefficientFields(method) {
    const show = Boolean(method && method.custom);
    coeffBox.style.display = show ? "" : "none";
    coeffFields.innerHTML = "";
    if (!show) return;
    COEFF_FIELDS[method.kind].forEach(([key, symbol, unit]) => {
      const row = document.createElement("div");
      row.className = "field-row";
      const label = document.createElement("label");
      label.textContent = symbol;
      label.htmlFor = `coeff-${key}`;
      const wrap = document.createElement("div");
      wrap.className = "input-unit";
      const input = document.createElement("input");
      input.type = "text";
      input.id = `coeff-${key}`;
      input.value = Number.isFinite(method.params[key]) ? method.params[key] : "";
      const unitEl = document.createElement("span");
      unitEl.className = "unit";
      unitEl.textContent = unit;
      input.addEventListener("input", () => {
        method.params[key] = Number(input.value.trim() || NaN);
        compute();
      });
      wrap.append(input, unitEl);
      row.append(label, wrap);
      coeffFields.appendChild(row);
    });
    coeffShape.value = method.shape;
  }

  function setDirection(dir) {
    direction = dir;
    dirButtons.forEach((b) => b.classList.toggle("active", b.dataset.dir === dir));
    rowEnergyInput.style.display = dir === "e2d" ? "" : "none";
    rowEnergyWl.style.display = dir === "e2d" ? "" : "none";
    rowSizeInput.style.display = dir === "d2e" ? "" : "none";
    compute();
  }
  dirButtons.forEach((b) => b.addEventListener("click", () => setDirection(b.dataset.dir)));

  function compute() {
    const method = currentMethod();
    if (!method) {
      resultPrimary.textContent = "—";
      resultSecondary.textContent = "";
      resultTertiary.textContent = "";
      plotContainer.innerHTML = "";
      return;
    }

    if (method.custom && !coefficientsValid(method)) {
      resultPrimary.textContent = "Fill in all coefficients with usable values";
      resultSecondary.textContent = "";
      resultTertiary.textContent = "";
      plotContainer.innerHTML = "";
      return;
    }

    let sizeVal, energyVal;
    if (direction === "e2d") {
      energyVal = parseFloat(sizingInEnergy.value);
      if (!isFinite(energyVal) || energyVal <= method.params.E_0) {
        resultPrimary.textContent = "Enter an energy above the bulk gap (E₀ = " + method.params.E_0.toFixed(3) + " eV)";
        resultSecondary.textContent = "";
        resultTertiary.textContent = "";
      } else {
        sizeVal = sizeFromEnergy(method, energyVal);
        if (isFinite(sizeVal) && sizeVal > 0) {
          renderResult(sizeVal, energyVal, method);
        } else {
          sizeVal = undefined;
          resultPrimary.textContent = "No positive size at this energy with these coefficients";
          resultSecondary.textContent = "";
          resultTertiary.textContent = "";
        }
      }
    } else {
      sizeVal = parseFloat(sizingInSize.value);
      if (!isFinite(sizeVal) || sizeVal <= 0) {
        resultPrimary.textContent = "Enter a size in nm";
        resultSecondary.textContent = "";
        resultTertiary.textContent = "";
      } else {
        energyVal = energyFromSize(method, sizeVal);
        renderResult(sizeVal, energyVal, method);
      }
    }

    renderPlot(method, isFinite(sizeVal) ? sizeVal : null, isFinite(energyVal) ? energyVal : null);

    if (isFinite(sizeVal) && sizeVal > 0) {
      lastResult = {
        size: sizeVal, energy: isFinite(energyVal) ? energyVal : null,
        shape: method.shape, materialKey: selMaterial.value,
      };
    }
  }

  function renderResult(size, energy, method) {
    if (direction === "e2d") {
      const unitLabel = method.shape === "cube" ? "nm cube edge" : "nm diameter";
      setSup(resultPrimary, `${sci(size, 4)} ${unitLabel}`);
      // NB: gulo's own "equivalent sphere diameter" (2/sqrt3 * edge) equalizes the
      // confinement energy of a cube and a sphere (Aubert et al., eq. for E_Q); it does
      // NOT conserve volume. True particle volume must use the native shape (edge^3 for
      // a cube), matching what gulo's notebooks actually do (see step4_gulo_reprocessing).
      if (method.shape === "cube") {
        const dEquiv = Shape.cubeToSphere(size);
        const trueVolume = Math.pow(size, 3);
        setSup(resultSecondary, `volume ≈ ${sci(trueVolume, 4)} nm³`);
        setSup(resultTertiary, `≈ ${sci(dEquiv, 4)} nm confinement-equivalent sphere diameter`);
      } else {
        const edgeEquiv = Shape.sphereToCube(size);
        const trueVolume = Shape.volSphere(size);
        setSup(resultSecondary, `volume ≈ ${sci(trueVolume, 4)} nm³`);
        setSup(resultTertiary, `≈ ${sci(edgeEquiv, 4)} nm confinement-equivalent cube edge`);
      }
    } else {
      setSup(resultPrimary, `${sci(energy, 4)} eV`);
      setSup(resultSecondary, `≈ ${sci(Conv.evToNm(energy), 5)} nm  ·  ${sci(Conv.evToNm(energy) ? 1e7 / Conv.evToNm(energy) : NaN, 5)} cm⁻¹`);
      resultTertiary.textContent = "";
    }
  }

  // The plot range defaults to the method's citation-recommended range, but the user
  // can widen (or narrow) it via the min/max fields to see more of the curve, e.g. to
  // check extrapolated behaviour. That recommended range is still shown (as a solid vs.
  // dashed curve) regardless of how far the display range is stretched.
  function resetPlotRange() {
    const method = currentMethod();
    if (!method) return;
    plotMinInput.value = method.range[0];
    plotMaxInput.value = method.range[1];
  }

  function renderPlot(method, size, energy) {
    let lo = parseFloat(plotMinInput.value);
    let hi = parseFloat(plotMaxInput.value);
    if (!isFinite(lo) || !isFinite(hi) || hi <= lo) { lo = method.range[0]; hi = method.range[1]; }
    const N = 160;
    const sizes = [], energies = [];
    for (let i = 0; i <= N; i++) {
      const s = lo + (i / N) * (hi - lo);
      const e = energyFromSize(method, s);
      // arbitrary coefficients can put poles in the range: keep only physical points
      const usable = isFinite(e) && (!method.custom || (e > method.params.E_0 && e - method.params.E_0 < 10));
      if (usable) { sizes.push(s); energies.push(e); }
    }
    if (sizes.length < 2) { plotContainer.textContent = "No physical curve in this plot range."; return; }
    const xLabel = method.shape === "cube" ? "Cube edge length (nm)" : "Equivalent-sphere diameter (nm)";
    let marker = null;
    if (size != null && energy != null) marker = { x: size, y: energy };
    buildSizingPlot(plotContainer, {
      sizes, energies, xLabel, yLabel: "Band-gap energy (eV)", marker, curveColor: "#3aa0ff",
      method, recommendedRange: method.custom ? null : method.range,
      // Dragging/hovering the plot itself is a second way to explore the curve: it
      // writes straight back into the input fields (without rebuilding the plot on
      // every pointer move — only the marker is repositioned during the scrub).
      onScrub: (scrubSize, scrubEnergy) => {
        if (direction === "e2d") {
          sizingInEnergy.value = fmt(scrubEnergy, 4);
          sizingInWavelength.value = fmt(Conv.evToNm(scrubEnergy), 5);
        } else {
          sizingInSize.value = fmt(scrubSize, 4);
        }
        renderResult(scrubSize, scrubEnergy, method);
        lastResult = { size: scrubSize, energy: scrubEnergy, shape: method.shape, materialKey: selMaterial.value };
      },
    });
  }

  selMaterial.addEventListener("change", () => { populateMethods(); compute(); });
  selMethod.addEventListener("change", () => { updateMethodNote(); compute(); });

  coeffShape.addEventListener("change", () => {
    const method = currentMethod();
    method.shape = coeffShape.value;
    describeMethod(method);
    compute();
  });

  plotMinInput.addEventListener("input", compute);
  plotMaxInput.addEventListener("input", compute);
  plotResetBtn.addEventListener("click", () => { resetPlotRange(); compute(); });

  sizingInEnergy.addEventListener("input", () => {
    const v = parseFloat(sizingInEnergy.value);
    if (isFinite(v) && v > 0) sizingInWavelength.value = fmt(Conv.evToNm(v), 5);
    compute();
  });
  sizingInWavelength.addEventListener("input", () => {
    const v = parseFloat(sizingInWavelength.value);
    if (isFinite(v) && v > 0) {
      sizingInEnergy.value = fmt(Conv.nmToEv(v), 4);
      compute();
    }
  });
  sizingInSize.addEventListener("input", compute);

  // init
  selMaterial.value = "CsPbBr3";
  populateMethods();
  selMethod.value = "SemiEmpirical";
  sizingInEnergy.value = "2.55";
  sizingInWavelength.value = fmt(Conv.evToNm(2.55), 5);
  sizingInSize.value = "8.0";
  setDirection("e2d");

  window.GuloSizing = {
    getLastResult: () => lastResult,
  };
})();
