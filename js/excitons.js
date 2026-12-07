// Tab: average number of excitons per nanocrystal.
// Pulsed: <N> = sigma * F / (h*nu) per pulse. CW: <N> = sigma * I * tau / (h*nu) in steady state.
//
// Absorption cross section of a cube-shaped nanocrystal: sigma = mu_i * L^3, with mu_i the
// intrinsic absorption coefficient at 400 nm taken from the chosen paper. F is the peak
// fluence of a Gaussian focus, F = E_pulse / (pi * w^2 / 2), w = 1/e^2 intensity radius.

// large quantities are always written with a power of ten, e.g. mu = 8.00 × 10⁴
const power10 = (x) => {
  const [mantissa, exponent] = x.toExponential(2).split("e");
  const digits = [...exponent.replace(/[+-]/, "")].map((d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]).join("");
  return `${mantissa} × 10${exponent.startsWith("-") ? "⁻" : ""}${digits}`;
};

// mu_i implied by a published cross section (cm^2) of a cube with edge L (nm)
const muFromSigma = (sigma, edgeNm) => sigma / Math.pow(edgeNm * 1e-7, 3);

const EXCITON_SOURCES = {
  Br: {
    label: "CsPbBr₃",
    edgeNm: 520,
    refs: [
      {
        name: "Maes et al. 2018",
        mu: 8.0e4,
        note: "μ at 400 nm, rounded. The paper's Table 3 gives 7.7 × 10⁴ (n-hexane) and 8.7 × 10⁴ (toluene).",
      },
      {
        name: "Makarov et al. 2016",
        mu: (muFromSigma(3.5e-15, 6.3) + muFromSigma(8e-15, 8.1) + muFromSigma(13e-15, 9.3)) / 3,
        note: "Mean of σ/L³ for three sizes (6.3, 8.1 and 9.3 nm).",
      },
    ],
  },
  I: {
    label: "CsPbI₃",
    edgeNm: 700,
    refs: [
      {
        name: "Makarov et al. 2016",
        mu: muFromSigma(13e-15, 11.2),
        note: "From σ for a single size (11.2 nm).",
      },
      {
        name: "Hsu et al. 2021",
        mu: muFromSigma(251e-15, 10),
        note: "From σ for 10 nm spray-synthesised dots. Value not yet checked against the paper.",
      },
    ],
  },
};

// Diffraction-limited focus: intensity FWHM = 0.51 * lambda / NA, converted to the
// 1/e^2 radius of the equivalent Gaussian.
const waistFromNA = (lambdaNm, na) => (0.51 * lambdaNm) / na / Math.sqrt(2 * Math.LN2);

(function () {
  const $ = (id) => document.getElementById(id);
  const halideButtons = document.querySelectorAll("#nex-halide-toggle .dir-btn");
  const spotButtons = document.querySelectorAll("#nex-spot-toggle .dir-btn");
  const sourceButtons = document.querySelectorAll("#nex-source-toggle .dir-btn");
  const inputs = ["nex-in-power", "nex-in-lifetime", "nex-in-rep", "nex-in-wavelength", "nex-in-edge", "nex-in-na", "nex-in-radius"];

  let halide = "Br";
  let spotMode = "na";
  let cw = false;

  const read = (id) => {
    const v = parseFloat($(id).value);
    return isFinite(v) && v > 0 ? v : NaN;
  };

  function compute() {
    const source = EXCITON_SOURCES[halide];
    const power = read("nex-in-power") * 1e-9;                           // W at the sample
    const rep = read("nex-in-rep") * 1e6;                                // Hz
    const tau = read("nex-in-lifetime") * 1e-9;                          // s
    const lambda = read("nex-in-wavelength");                            // nm
    const edge = read("nex-in-edge");                                    // nm
    const na = read("nex-in-na");
    const wNm = spotMode === "na" ? waistFromNA(lambda, na <= 1.7 ? na : NaN) : read("nex-in-radius");

    const area = (Math.PI * Math.pow(wNm * 1e-7, 2)) / 2;                // cm^2
    const intensity = power / area;                                      // W/cm^2 at the centre
    const fluence = intensity / rep;                                     // J/cm^2 per pulse
    const photonJ = (PHYS.h * PHYS.c) / (lambda * 1e-9);
    // photons/cm^2 per pulse (pulsed) or photons/cm^2/s (CW)
    const photons = (cw ? intensity : fluence) / photonJ;

    const show = (id, value, unit) => {
      setSup($(id), isFinite(value) ? `${sci(value, 4)} ${unit}` : "—");
    };
    show("nex-out-radius", wNm, "nm");
    show("nex-out-fluence", fluence * 1e6, "µJ/cm²");
    show("nex-out-photons", photons, cw ? "photons/cm²/s" : "photons/cm²");
    show("nex-out-intensity", intensity, "W/cm²");
    $("nex-box-fluence").style.display = cw ? "none" : "";
    $("nex-label-photons").textContent = cw ? "Peak photon flux" : "Peak photon fluence per pulse";
    $("nex-label-intensity").textContent = cw ? "Peak intensity" : "Peak time-averaged intensity";

    const body = $("nex-table-body");
    body.innerHTML = "";
    $("nex-col-rate").style.display = cw ? "" : "none";
    let largestN = 0;
    source.refs.forEach((ref) => {
      const sigma = isFinite(edge) ? ref.mu * Math.pow(edge * 1e-7, 3) : NaN;
      const rate = sigma * photons;          // CW: photons absorbed per nanocrystal per second
      const n = cw ? rate * tau : rate;
      if (isFinite(n)) largestN = Math.max(largestN, n);
      const cells = [ref.name, power10(ref.mu), isFinite(sigma) ? power10(sigma) : "—"];
      if (cw) cells.push(isFinite(rate) ? sci(rate, 3) : "—");
      cells.push(isFinite(n) ? sci(n, 3) : "—");
      const row = document.createElement("tr");
      cells.forEach((text) => {
        const cell = document.createElement("td");
        setSup(cell, text);
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    $("nex-table-title").textContent = `${cw ? "Steady-state ⟨N⟩" : "⟨N⟩ per pulse"}, ${source.label}`;
    $("nex-ref-notes").innerHTML = "";
    source.refs.forEach((ref) => {
      const li = document.createElement("li");
      li.textContent = `${ref.name}: ${ref.note}`;
      $("nex-ref-notes").appendChild(li);
    });

    const warnings = [];
    if (isFinite(lambda) && lambda >= source.edgeNm) {
      warnings.push(`${lambda} nm is at or beyond the ${source.label} absorption edge, so these 400 nm cross sections do not apply.`);
    } else if (isFinite(lambda) && Math.abs(lambda - 400) > 10) {
      warnings.push(`The cross sections are for 400 nm and are used unchanged at ${lambda} nm, so treat ⟨N⟩ as approximate.`);
    }
    if (spotMode === "na") {
      warnings.push("The NA gives the smallest (diffraction-limited) spot. A real spot is usually larger, which lowers ⟨N⟩.");
    }
    if (cw) {
      warnings.push("CW ⟨N⟩ is proportional to the exciton lifetime: enter the value measured for your sample.");
      if (largestN > 0.1) {
        warnings.push("Above ⟨N⟩ ≈ 0.1, multiexciton Auger recombination shortens the lifetime, so this simple estimate is too high.");
      }
    }
    $("nex-warnings").innerHTML = "";
    warnings.forEach((text) => {
      const p = document.createElement("div");
      p.className = "method-note warn";
      setSup(p, text);
      $("nex-warnings").appendChild(p);
    });
  }

  halideButtons.forEach((b) => b.addEventListener("click", () => {
    halide = b.dataset.halide;
    halideButtons.forEach((x) => x.classList.toggle("active", x === b));
    compute();
  }));
  sourceButtons.forEach((b) => b.addEventListener("click", () => {
    cw = b.dataset.source === "cw";
    sourceButtons.forEach((x) => x.classList.toggle("active", x === b));
    $("nex-row-rep").style.display = cw ? "none" : "";
    $("nex-row-lifetime").style.display = cw ? "" : "none";
    compute();
  }));
  spotButtons.forEach((b) => b.addEventListener("click", () => {
    spotMode = b.dataset.spot;
    spotButtons.forEach((x) => x.classList.toggle("active", x === b));
    $("nex-row-na").style.display = spotMode === "na" ? "" : "none";
    $("nex-row-radius").style.display = spotMode === "measured" ? "" : "none";
    compute();
  }));
  inputs.forEach((id) => $(id).addEventListener("input", compute));

  compute();
})();
