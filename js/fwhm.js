// Tab: convert a peak's FWHM from nm to eV/meV/cm-1 at a given peak position.
// E(lambda) = hc/lambda is nonlinear, so a symmetric window in wavelength is NOT
// symmetric in energy - the "exact" value here converts both edges and differences
// them, rather than just applying the local derivative (Jacobian) everywhere.

(function () {
  const inPeak = document.getElementById("fwhm-in-peak");
  const inWidth = document.getElementById("fwhm-in-width");
  const note = document.getElementById("fwhm-note");
  const resultExact = document.getElementById("fwhm-result-exact");
  const resultApprox = document.getElementById("fwhm-result-approx");
  const resultCm1 = document.getElementById("fwhm-result-cm1");

  function clearResults() {
    resultExact.textContent = "—";
    resultApprox.textContent = "—";
    resultCm1.textContent = "—";
  }

  function compute() {
    const peak = parseFloat(inPeak.value);
    const width = parseFloat(inWidth.value);
    note.classList.remove("warn");

    if (!isFinite(peak) || peak <= 0 || !isFinite(width) || width <= 0) {
      note.textContent = "Enter a peak position and a FWHM, both in nm.";
      clearResults();
      return;
    }
    if (width / 2 >= peak) {
      note.textContent = "FWHM is too large relative to the peak position (the low-wavelength edge would be at or below 0 nm).";
      note.classList.add("warn");
      clearResults();
      return;
    }

    const lambdaLow = peak - width / 2;
    const lambdaHigh = peak + width / 2;
    const eHigh = Conv.nmToEv(lambdaLow);
    const eLow = Conv.nmToEv(lambdaHigh);
    const exact = eHigh - eLow;
    const approx = (NM_EV / (peak * peak)) * width;
    const cm1 = Conv.evToCm1(exact);

    resultExact.textContent = `${fmt(exact, 4)} eV  (${fmt(exact * 1000, 4)} meV)`;
    resultApprox.textContent = `${fmt(approx, 4)} eV  (${fmt(approx * 1000, 4)} meV)`;
    resultCm1.textContent = `${fmt(cm1, 5)} cm⁻¹`;

    const diffPct = (Math.abs(exact - approx) / exact) * 100;
    if (diffPct > 2) {
      note.textContent = `Exact and linear-approximation values differ by ${fmt(diffPct, 3)}% here — FWHM is a sizeable fraction of the peak position, so use the exact value.`;
      note.classList.add("warn");
    } else {
      note.textContent = `Exact and linear-approximation values agree to within ${fmt(diffPct, 3)}%.`;
    }
  }

  inPeak.addEventListener("input", compute);
  inWidth.addEventListener("input", compute);

  inPeak.value = "500.0";
  inWidth.value = "20.0";
  compute();
})();
