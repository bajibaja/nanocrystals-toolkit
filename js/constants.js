// Physical constants (CODATA), matching the definitions used in gulo v5.2 (gulo/utils.py, gulo/nc_sizing.py)
const PHYS = {
  h: 6.62607015e-34,        // Planck constant, J s
  c: 299792458,             // speed of light, m/s
  e: 1.602176634e-19,       // elementary charge, C
  N_A: 6.02214076e23,       // Avogadro constant, /mol
};

// gulo.utils.nm2eV = 1e9 * h * c / e  (eV * nm)
const NM_EV = 1e9 * PHYS.h * PHYS.c / PHYS.e;   // ~1239.842 eV*nm
const C_NM_PER_S = PHYS.c * 1e9;                // speed of light in nm/s

const Conv = {
  nmToEv: (nm) => NM_EV / nm,
  evToNm: (ev) => NM_EV / ev,
  nmToCm1: (nm) => 1e7 / nm,
  cm1ToNm: (cm1) => 1e7 / cm1,
  nmToHz: (nm) => C_NM_PER_S / nm,
  hzToNm: (hz) => C_NM_PER_S / hz,
  evToCm1: (ev) => 1e7 / (NM_EV / ev),
  cm1ToEv: (cm1) => NM_EV / (1e7 / cm1),
};

// Nanocrystal shape conversions, matching gulo.utils.convCube2Sphere / convSphere2Cube
const Shape = {
  cubeToSphere: (edge) => (2 / Math.sqrt(3)) * edge,
  sphereToCube: (diam) => (Math.sqrt(3) / 2) * diam,
  volSphere: (diam) => (Math.PI / 6) * Math.pow(diam, 3),
};

function fmt(x, sig = 4) {
  if (!isFinite(x) || x === null || x === undefined) return "—";
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e5 || abs < 1e-4) return x.toExponential(sig - 1);
  const digits = Math.max(0, sig - Math.floor(Math.log10(abs)) - 1);
  return x.toFixed(Math.min(digits, 6));
}

// For text on screen: same rounding as fmt(), with a real exponent ("8.00 × 10⁻¹⁴").
// Input fields keep fmt(), because their value has to be parsed back.
function sci(x, sig = 4) {
  return fmt(x, sig).replace(/e([+-])(\d+)$/, (_, sign, digits) =>
    " × 10" + (sign === "-" ? "⁻" : "") + [...digits].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join(""));
}

// Writes text into an element with exponents as true <sup> elements. The page font draws the
// Unicode superscript digits at mismatched sizes, so they are swapped for ordinary digits.
function setSup(node, text) {
  node.textContent = "";
  String(text).split(/([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/).forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 0) { node.appendChild(document.createTextNode(part)); return; }
    const sup = document.createElement("sup");
    sup.textContent = [...part].map((c) => (c === "⁻" ? "−" : "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c))).join("");
    node.appendChild(sup);
  });
}
