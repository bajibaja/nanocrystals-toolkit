// Reusable electromagnetic-spectrum bar widgets with a draggable cursor.
// Two instances are built in converter.js: a linear UV-Vis-NIR bar and a
// log-scale full-spectrum bar (gamma rays -> radio waves).

const SVG_NS = "http://www.w3.org/2000/svg";

// Standard visible-light wavelength -> RGB approximation (Dan Bruton, 1996).
function wavelengthToRGB(nm) {
  let r = 0, g = 0, b = 0, factor;
  const w = Math.min(Math.max(nm, 380), 780);
  if (w < 440) { r = -(w - 440) / (440 - 380); g = 0; b = 1; }
  else if (w < 490) { r = 0; g = (w - 440) / (490 - 440); b = 1; }
  else if (w < 510) { r = 0; g = 1; b = -(w - 510) / (510 - 490); }
  else if (w < 580) { r = (w - 510) / (580 - 510); g = 1; b = 0; }
  else if (w < 645) { r = 1; g = -(w - 645) / (645 - 580); b = 0; }
  else { r = 1; g = 0; b = 0; }

  if (w < 420) factor = 0.3 + 0.7 * (w - 380) / (420 - 380);
  else if (w < 701) factor = 1.0;
  else factor = 0.3 + 0.7 * (780 - w) / (780 - 701);

  const gamma = 0.8, iMax = 255;
  const adjust = (c) => (c <= 0 ? 0 : Math.round(iMax * Math.pow(c * factor, gamma)));
  return [adjust(r), adjust(g), adjust(b)];
}

function rgbStr(rgb) { return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`; }

function lerpRgb(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) node.setAttribute(k, attrs[k]);
  children.forEach((c) => node.appendChild(c));
  return node;
}

// ---- generic widget builder -------------------------------------------------
// options: {
//   scale: 'linear' | 'log', min, max (nm),
//   colorAt(nm) -> [r,g,b],
//   bandLabels: [{from, to, label}]   (nm, drawn centered inside bar)
//   axisTicks: [{nm, label}]          (drawn below bar)
//   onChange(nm)
// }
function createSpectrumWidget(container, opts) {
  const W = 1000, H = 150;
  const barY = 40, barH = 48;

  const svg = el("svg", {
    viewBox: `0 0 ${W} ${H}`,
    class: "spectrum-plot",
    preserveAspectRatio: "none",
  });

  const toFrac = (nm) => {
    const clamped = Math.min(Math.max(nm, opts.min), opts.max);
    if (opts.scale === "log") {
      const lo = Math.log10(opts.min), hi = Math.log10(opts.max);
      return (Math.log10(clamped) - lo) / (hi - lo);
    }
    return (clamped - opts.min) / (opts.max - opts.min);
  };
  const fromFrac = (f) => {
    const cf = Math.min(Math.max(f, 0), 1);
    if (opts.scale === "log") {
      const lo = Math.log10(opts.min), hi = Math.log10(opts.max);
      return Math.pow(10, lo + cf * (hi - lo));
    }
    return opts.min + cf * (opts.max - opts.min);
  };

  // gradient bar via sampled linearGradient stops
  const gradId = "grad-" + Math.random().toString(36).slice(2, 9);
  const grad = el("linearGradient", { id: gradId, x1: "0", y1: "0", x2: "1", y2: "0" });
  const N = 160;
  for (let i = 0; i <= N; i++) {
    const f = i / N;
    const nm = fromFrac(f);
    const rgb = opts.colorAt(nm);
    grad.appendChild(el("stop", { offset: `${(f * 100).toFixed(2)}%`, "stop-color": rgbStr(rgb) }));
  }
  const defs = el("defs", {}, [grad]);
  svg.appendChild(defs);

  svg.appendChild(el("rect", {
    x: 0, y: barY, width: W, height: barH, rx: 6,
    fill: `url(#${gradId})`, stroke: "#000", "stroke-opacity": "0.25",
  }));

  // band separators + labels
  (opts.bandLabels || []).forEach((b) => {
    const f0 = toFrac(b.from), f1 = toFrac(b.to);
    if (b.from > opts.min) {
      svg.appendChild(el("line", {
        x1: f0 * W, x2: f0 * W, y1: barY, y2: barY + barH,
        stroke: "#0f1216", "stroke-width": 1.5, "stroke-opacity": 0.55,
      }));
    }
    const mid = (f0 + f1) / 2 * W;
    if (mid > 8 && mid < W - 8) {
      const t = el("text", {
        x: mid, y: barY - 10, "text-anchor": "middle",
        class: "band-label",
      });
      t.textContent = b.label;
      t.setAttribute("fill", "#e8edf3");
      t.setAttribute("font-size", "18");
      t.setAttribute("font-weight", "600");
      t.setAttribute("font-family", "inherit");
      svg.appendChild(t);
    }
  });

  // axis ticks
  (opts.axisTicks || []).forEach((tk) => {
    const f = toFrac(tk.nm);
    const x = f * W;
    svg.appendChild(el("line", {
      x1: x, x2: x, y1: barY + barH, y2: barY + barH + 6,
      stroke: "#a7b0bc", "stroke-width": 1,
    }));
    const t = el("text", {
      x, y: barY + barH + 24, "text-anchor": f < 0.02 ? "start" : f > 0.98 ? "end" : "middle",
      fill: "#c7cfd8", "font-size": "17", "font-family": "var(--mono)",
    });
    t.textContent = tk.label;
    svg.appendChild(t);
  });

  // cursor (line + handle)
  const cursorG = el("g", { class: "cursor-group" });
  const cursorLine = el("line", {
    y1: barY - 6, y2: barY + barH + 6,
    stroke: "#ffffff", "stroke-width": 2.2,
  });
  const cursorHandle = el("circle", {
    cy: barY + barH / 2, r: 7,
    fill: "#ffffff", stroke: "#0f1216", "stroke-width": 2,
  });
  cursorG.appendChild(cursorLine);
  cursorG.appendChild(cursorHandle);
  svg.appendChild(cursorG);

  function setCursorX(x) {
    cursorLine.setAttribute("x1", x);
    cursorLine.setAttribute("x2", x);
    cursorHandle.setAttribute("cx", x);
  }

  function update(nm) {
    const f = toFrac(nm);
    setCursorX(f * W);
  }

  function pointerToNm(clientX) {
    const rect = svg.getBoundingClientRect();
    const f = (clientX - rect.left) / rect.width;
    return fromFrac(f);
  }

  function handleMove(clientX) {
    const nm = pointerToNm(clientX);
    update(nm);
    if (opts.onChange) opts.onChange(nm);
  }

  // The cursor tracks the pointer freely: on a mouse, plain hovering (no button
  // held) already fires "pointermove", so it scrubs live without needing a
  // click-drag. pointerdown/capture is kept only so touch devices (which have no
  // hover) can still drag the cursor across the bar with a finger.
  svg.addEventListener("pointerdown", (e) => {
    svg.setPointerCapture(e.pointerId);
    handleMove(e.clientX);
  });
  svg.addEventListener("pointermove", (e) => {
    handleMove(e.clientX);
  });

  container.innerHTML = "";
  container.appendChild(svg);

  return { update, el: svg };
}
