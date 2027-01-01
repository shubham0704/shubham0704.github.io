/* ==========================================================================
   Interactive Geometry Primer — 6 Mathematically Exact Pure-SVG + KaTeX Labs
   Manifolds · Fisher-Rao · Bregman · GL(d) Smoothing · Power Diagrams · Lifting
   ========================================================================== */

const SVG_NS = 'http://www.w3.org/2000/svg';
const COL = {
  navy: '#1B365D',
  red: '#9E2A2B',
  teal: '#1D6F6B',
  amber: '#B8651B',
  slate: '#5d646b',
  grid: '#e6ebf1',
  axis: '#8c99a8'
};

function el(tag, attrs = {}, parent = null) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

const STAGE_MAP = new WeakMap();

function getStage(svg, opts = {}) {
  let st = STAGE_MAP.get(svg);
  if (!st && window.MathStage) {
    st = window.MathStage.create(svg, opts);
    st._seq = 0;
    st._flushQueued = false;
    STAGE_MAP.set(svg, st);
  }
  return st;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  if (node.tagName && node.tagName.toLowerCase() === 'svg') {
    const st = getStage(node);
    if (st) {
      st._seq = 0;
      st.beginLabels();
      if (!st._flushQueued) {
        st._flushQueued = true;
        queueMicrotask(() => {
          st._flushQueued = false;
          st.endLabels();
        });
      }
    }
  }
}

function txt(parent, x, y, str, attrs = {}) {
  const s = String(str);
  // Route any string containing $...$ LaTeX directly to Layer 3 KaTeX HTML Overlay!
  if (s.includes('$') && parent && parent.tagName && parent.tagName.toLowerCase() === 'svg') {
    const st = getStage(parent);
    if (st) {
      const key = 'l' + (st._seq++);
      const anc = attrs['text-anchor'] === 'end' ? 'r' : (attrs['text-anchor'] === 'start' ? 'l' : 'c');
      let rot = 0;
      if (attrs.transform && /rotate\((-?\d+)/.test(attrs.transform)) {
        rot = Number(attrs.transform.match(/rotate\((-?\d+)/)[1]);
      }
      const hasHalo = attrs['paint-order'] === 'stroke';
      // Offset baseline slightly upward (-3 px in SVG coords) so centered HTML matches SVG text baseline
      const yAdj = rot !== 0 ? y : (y - 3.2);
      st.label(key, s, Number(x), Number(yAdj), {
        anchor: anc,
        color: attrs.fill || COL.navy,
        size: Number(attrs['font-size'] || 10.5),
        weight: attrs['font-weight'] || 500,
        rotate: rot,
        bg: hasHalo ? 'rgba(255,255,255,0.86)' : ''
      });
      return null;
    }
  }
  const t = el('text', {
    x, y,
    'font-family': 'Source Sans 3, system-ui, sans-serif',
    'font-size': 11.2,
    fill: COL.navy,
    ...attrs
  }, parent);
  t.textContent = s;
  return t;
}

function setTex(node, str) {
  if (window.MathStage) window.MathStage.setTex(node, str);
  else if (node) node.textContent = str;
}

function renderInlineMath(root = document.body) {
  if (!window.katex) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  let n;
  while ((n = walker.nextNode())) {
    if (!n.parentElement) continue;
    const tag = n.parentElement.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'PRE' || tag === 'CODE' || n.parentElement.closest('.katex')) continue;
    if (n.nodeValue.includes('$')) nodes.push(n);
  }
  nodes.forEach(node => {
    const s = node.nodeValue;
    const parts = s.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g);
    if (parts.length <= 1) return;
    const frag = document.createDocumentFragment();
    parts.forEach(part => {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const sp = document.createElement('span');
        try {
          window.katex.render(part.slice(2, -2).trim(), sp, { displayMode: true, throwOnError: false });
        } catch { sp.textContent = part; }
        frag.appendChild(sp);
      } else if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        const sp = document.createElement('span');
        try {
          window.katex.render(part.slice(1, -1).trim(), sp, { displayMode: false, throwOnError: false });
        } catch { sp.textContent = part; }
        frag.appendChild(sp);
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    });
    node.parentNode.replaceChild(frag, node);
  });
}

function svgPoint(svg, evt) {
  const pt = svg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
}

function makeChips(container, chips) {
  if (window.MathStage) {
    window.MathStage.renderMetrics(container, chips);
    return;
  }
  container.innerHTML = chips.map(c => `
    <div class="metric-item">
      <span class="metric-k">${c.k}</span>
      <span class="metric-v ${c.cls || ''}">${c.v}</span>
    </div>
  `).join('');
}

/* ==========================================================================
   MODULE 1A: CURVED MANIFOLD, LOCAL TANGENT CHART & CURVATURE
   ========================================================================== */
function initModule1Chart() {
  const svgL = document.getElementById('m1c-svg-left');
  const svgR = document.getElementById('m1c-svg-right');
  const kSl = document.getElementById('m1c-kappa');
  const ySl = document.getElementById('m1c-y');
  const kVal = document.getElementById('m1c-kappa-val');
  const yVal = document.getElementById('m1c-y-val');
  const readout = document.getElementById('m1c-readout');

  let ux = -0.32;
  let uy = 0.58;
  let kappa = 0.85;
  let dragTarget = null;

  const fz = (u, k) => 0.5 * k * u * u;
  const fdz = (u, k) => k * u;
  function arcInt(u, k) {
    if (k < 1e-6) return u;
    const a = k * u;
    return (0.5 / k) * (a * Math.sqrt(1 + a * a) + Math.asinh(a));
  }
  const geoDist = (a, b, k) => Math.abs(arcInt(b, k) - arcInt(a, k));

  const padL = { l: 42, r: 22, t: 24, b: 36 };
  const mapLX = u => padL.l + ((u + 1.25) / 2.5) * (460 - padL.l - padL.r);
  const unmapLX = px => ((px - padL.l) / (460 - padL.l - padL.r)) * 2.5 - 1.25;
  const mapLY = z => (280 - padL.b) - ((z + 0.15) / 1.55) * (280 - padL.t - padL.b);

  function render() {
    kVal.textContent = kappa.toFixed(2);
    yVal.textContent = (uy >= 0 ? '+' : '') + uy.toFixed(2);

    clear(svgL);
    for (let u = -1; u <= 1; u += 0.5) {
      el('line', { x1: mapLX(u), y1: padL.t, x2: mapLX(u), y2: 280 - padL.b, stroke: COL.grid, 'stroke-width': 1 }, svgL);
    }
    for (let z = 0; z <= 1.2; z += 0.4) {
      el('line', { x1: padL.l, y1: mapLY(z), x2: 460 - padL.r, y2: mapLY(z), stroke: COL.grid, 'stroke-width': 1 }, svgL);
    }
    el('line', { x1: padL.l, y1: mapLY(0), x2: 460 - padL.r, y2: mapLY(0), stroke: COL.axis, 'stroke-width': 1.1 }, svgL);
    txt(svgL, 460 - padL.r, mapLY(0) + 15, 'coordinate $u$', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.8 });

    const EPS_TOL = 0.14;
    const safeR = kappa > 0.05 ? Math.min(1.2, Math.sqrt((2 * EPS_TOL) / kappa)) : 1.2;
    const x1Safe = Math.max(-1.2, ux - safeR);
    const x2Safe = Math.min(1.2, ux + safeR);
    el('rect', {
      x: mapLX(x1Safe), y: padL.t,
      width: Math.max(0, mapLX(x2Safe) - mapLX(x1Safe)),
      height: 280 - padL.t - padL.b,
      fill: '#1D6F6B', 'fill-opacity': 0.07, rx: 4
    }, svgL);
    txt(svgL, (mapLX(x1Safe) + mapLX(x2Safe)) / 2, padL.t + 13,
      `safe radius $r \\le ${safeR.toFixed(2)}$`,
      { 'text-anchor': 'middle', fill: COL.teal, 'font-size': 10.0, 'font-weight': 600 });

    let dFull = '';
    for (let i = 0; i <= 120; i++) {
      const u = -1.2 + (2.4 * i) / 120;
      dFull += (i === 0 ? 'M ' : 'L ') + `${mapLX(u).toFixed(1)} ${mapLY(fz(u, kappa)).toFixed(1)} `;
    }
    el('path', { d: dFull, fill: 'none', stroke: '#9aa8ba', 'stroke-width': 2.2 }, svgL);

    const uMin = Math.min(ux, uy), uMax = Math.max(ux, uy);
    let dGeo = '';
    for (let i = 0; i <= 60; i++) {
      const u = uMin + ((uMax - uMin) * i) / 60;
      dGeo += (i === 0 ? 'M ' : 'L ') + `${mapLX(u).toFixed(1)} ${mapLY(fz(u, kappa)).toFixed(1)} `;
    }
    el('path', { d: dGeo, fill: 'none', stroke: COL.red, 'stroke-width': 3.4, 'stroke-linecap': 'round' }, svgL);

    const zx = fz(ux, kappa), zy = fz(uy, kappa);
    const slope = fdz(ux, kappa);
    const tL = Math.max(-1.22, ux - 0.85), tR = Math.min(1.22, ux + 0.85);
    el('line', {
      x1: mapLX(tL), y1: mapLY(zx + slope * (tL - ux)),
      x2: mapLX(tR), y2: mapLY(zx + slope * (tR - ux)),
      stroke: COL.teal, 'stroke-width': 2, 'stroke-dasharray': '5,4'
    }, svgL);

    // Ambient chord (canonical Slate dashed)
    el('line', {
      x1: mapLX(ux), y1: mapLY(zx), x2: mapLX(uy), y2: mapLY(zy),
      stroke: COL.slate, 'stroke-width': 1.8, 'stroke-dasharray': '3,3'
    }, svgL);

    // Vertical tangent departure (canonical Amber)
    const zTanY = zx + slope * (uy - ux);
    if (Math.abs(zy - zTanY) > 0.02) {
      el('line', { x1: mapLX(uy), y1: mapLY(zTanY), x2: mapLX(uy), y2: mapLY(zy), stroke: COL.amber, 'stroke-width': 2.4 }, svgL);
      el('circle', { cx: mapLX(uy), cy: mapLY(zTanY), r: 3.5, fill: COL.teal }, svgL);
    }

    // Canonical entity colors: basepoint x = Navy, target y = Teal
    const hx = el('circle', { cx: mapLX(ux), cy: mapLY(zx), r: 7.2, fill: COL.navy, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hx.dataset.which = 'x';
    txt(svgL, mapLX(ux), mapLY(zx) - 13, '$x$ (base)', { 'text-anchor': 'middle', fill: COL.navy, 'font-weight': 700, 'font-size': 10.8 });

    const hy = el('circle', { cx: mapLX(uy), cy: mapLY(zy), r: 7.2, fill: COL.teal, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hy.dataset.which = 'y';
    txt(svgL, mapLX(uy), mapLY(zy) - 13, '$y$ (target)', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 10.8 });

    // Clean bottom legend
    el('line', { x1: 42, y1: 270, x2: 62, y2: 270, stroke: COL.red, 'stroke-width': 3 }, svgL);
    txt(svgL, 67, 273.5, 'Intrinsic geodesic', { 'text-anchor': 'start', fill: COL.red, 'font-size': 9.8, 'font-weight': 600 });
    el('line', { x1: 168, y1: 270, x2: 188, y2: 270, stroke: COL.slate, 'stroke-width': 1.8, 'stroke-dasharray': '3,3' }, svgL);
    txt(svgL, 193, 273.5, 'Euclidean chord', { 'text-anchor': 'start', fill: COL.slate, 'font-size': 9.8, 'font-weight': 600 });
    el('line', { x1: 294, y1: 270, x2: 314, y2: 270, stroke: COL.teal, 'stroke-width': 2, 'stroke-dasharray': '5,4' }, svgL);
    txt(svgL, 319, 273.5, 'Tangent $T_x\\mathcal{M}$', { 'text-anchor': 'start', fill: COL.teal, 'font-size': 9.8, 'font-weight': 600 });

    // --- RIGHT PANEL: Quadratic chart departure ---
    clear(svgR);
    const pr = { l: 46, r: 20, t: 24, b: 36 };
    const mapRX = r => pr.l + (r / 1.8) * (400 - pr.l - pr.r);
    const mapRY = e => (280 - pr.b) - (Math.min(e, 1.4) / 1.4) * (280 - pr.t - pr.b);
    for (let e = 0; e <= 1.2; e += 0.3) {
      el('line', { x1: pr.l, y1: mapRY(e), x2: 400 - pr.r, y2: mapRY(e), stroke: COL.grid, 'stroke-width': 1 }, svgR);
      txt(svgR, pr.l - 6, mapRY(e) + 4, e.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.6 });
    }
    [0, 0.5, 1.0, 1.5].forEach(rv => {
      el('line', { x1: mapRX(rv), y1: 280 - pr.b, x2: mapRX(rv), y2: 280 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, mapRX(rv), 280 - pr.b + 14, rv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.4 });
    });
    el('line', { x1: pr.l, y1: 280 - pr.b, x2: 400 - pr.r, y2: 280 - pr.b, stroke: COL.axis, 'stroke-width': 1.1 }, svgR);
    el('line', { x1: pr.l, y1: pr.t, x2: pr.l, y2: 280 - pr.b, stroke: COL.axis, 'stroke-width': 1.1 }, svgR);
    txt(svgR, (pr.l + 400 - pr.r) / 2, 275, 'Chart separation $r = |y - x|$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    txt(svgR, 14, 145, 'Chart departure', { transform: 'rotate(-90 14 145)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0 });
    el('line', { x1: pr.l, y1: mapRY(EPS_TOL), x2: 400 - pr.r, y2: mapRY(EPS_TOL), stroke: COL.teal, 'stroke-width': 1.2, 'stroke-dasharray': '4,3' }, svgR);
    txt(svgR, 400 - pr.r - 4, mapRY(EPS_TOL) - 5, 'tolerance $\\varepsilon = 0.14$', { 'text-anchor': 'end', fill: COL.teal, 'font-size': 9.6 });

    let dErr = '';
    for (let i = 0; i <= 90; i++) {
      const r = (1.8 * i) / 90;
      const err = 0.5 * kappa * r * r;
      if (err > 1.45) break;
      dErr += (i === 0 ? 'M ' : 'L ') + `${mapRX(r).toFixed(1)} ${mapRY(err).toFixed(1)} `;
    }
    if (dErr) el('path', { d: dErr, fill: 'none', stroke: COL.amber, 'stroke-width': 2.8 }, svgR);

    const curR = Math.abs(uy - ux);
    const curErr = Math.abs(zy - zTanY);
    el('line', { x1: mapRX(curR), y1: 280 - pr.b, x2: mapRX(curR), y2: mapRY(curErr), stroke: COL.red, 'stroke-width': 1.3, 'stroke-dasharray': '3,3' }, svgR);
    el('circle', { cx: mapRX(curR), cy: mapRY(curErr), r: 5.5, fill: COL.red, stroke: '#fff', 'stroke-width': 1.8 }, svgR);
    const lblLeft = curR > 0.55;
    txt(svgR, lblLeft ? Math.max(pr.l + 4, mapRX(curR) - 10) : Math.min(350, mapRX(curR) + 10),
      Math.max(36, mapRY(curErr) - 10),
      `$r=${curR.toFixed(2)},\\ \\text{err}=${curErr.toFixed(2)}$`,
      {
        'text-anchor': lblLeft ? 'end' : 'start', fill: COL.red, 'font-size': 9.8, 'font-weight': 700,
        'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
      });

    const dG = geoDist(ux, uy, kappa);
    const dC = Math.hypot(uy - ux, zy - zx);
    const pctShort = dG > 1e-6 ? ((dG - dC) / dG) * 100 : 0;
    makeChips(readout, [
      { k: 'Intrinsic geodesic $d_{\\mathcal{M}}(x, y)$', v: dG.toFixed(3), cls: 'red' },
      { k: 'Euclidean chord $\\|y - x\\|$', v: dC.toFixed(3) },
      { k: 'Chord shortcut bias', v: `−${pctShort.toFixed(1)}%`, cls: 'amber' },
      { k: 'Tangent departure $\\tfrac{1}{2}\\kappa r^2$', v: curErr.toFixed(3), cls: 'amber' },
      { k: 'Safe radius $\\sqrt{2\\varepsilon/|\\kappa|}$', v: kappa > 0.05 ? Math.sqrt((2 * EPS_TOL) / kappa).toFixed(2) : '∞', cls: 'teal' }
    ]);
  }

  kSl.addEventListener('input', () => { kappa = Number(kSl.value) / 100; render(); });
  ySl.addEventListener('input', () => { uy = Number(ySl.value) / 100; render(); });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.which) {
      dragTarget = e.target.dataset.which;
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    if (!dragTarget) return;
    const pt = svgPoint(svgL, e);
    const u = Math.max(-1.15, Math.min(1.15, unmapLX(pt.x)));
    if (dragTarget === 'x') ux = u;
    else { uy = u; ySl.value = Math.round(Math.max(-85, Math.min(85, uy * 100))); }
    render();
  });
  svgL.addEventListener('pointerup', () => { dragTarget = null; });

  render();
}

/* ==========================================================================
   MODULE 1B: HAUBERG SWIRL REPARAMETRIZATION & PULLBACK METRIC G_x = J^T J
   ========================================================================== */
function initModule1Swirl() {
  const svgL = document.getElementById('m1s-svg-left');
  const svgR = document.getElementById('m1s-svg-right');
  const sSl = document.getElementById('m1s-swirl');
  const sVal = document.getElementById('m1s-swirl-val');
  const readout = document.getElementById('m1s-readout');

  let alpha = 0.95;

  // Hauberg Fig. 1.3 swirl: h(x) = R_{alpha * sin(pi * ||x||)} x (preserves ||x||!)
  function swirlMap(x, y, a) {
    const r = Math.hypot(x, y);
    const th = a * Math.sin(Math.PI * r);
    const c = Math.cos(th), s = Math.sin(th);
    return [c * x - s * y, s * x + c * y];
  }
  function invSwirl(xh, yh, a) { return swirlMap(xh, yh, -a); }
  function pullbackG(xh, yh, a) {
    const e = 1e-4;
    const [x1, y1] = invSwirl(xh + e, yh, a);
    const [x0, y0] = invSwirl(xh - e, yh, a);
    const [u1, v1] = invSwirl(xh, yh + e, a);
    const [u0, v0] = invSwirl(xh, yh - e, a);
    const j00 = (x1 - x0) / (2 * e), j10 = (y1 - y0) / (2 * e);
    const j01 = (u1 - u0) / (2 * e), j11 = (v1 - v0) / (2 * e);
    return [
      [j00 * j00 + j10 * j10, j00 * j01 + j10 * j11],
      [j00 * j01 + j10 * j11, j01 * j01 + j11 * j11]
    ];
  }

  const pA = [-0.42, -0.22];
  const pB = [0.78, 0.55];

  function render() {
    sVal.textContent = alpha.toFixed(2);
    clear(svgL);
    clear(svgR);

    const cxL = 230, cyL = 140, scL = 86;
    const lx = x => cxL + x * scL, ly = y => cyL - y * scL;
    const cxR = 200, cyR = 140, scR = 86;
    const rx = x => cxR + x * scR, ry = y => cyR - y * scR;

    [0.5, 1.0].forEach(r => {
      el('circle', { cx: cxL, cy: cyL, r: r * scL, fill: 'none', stroke: '#e2e8f0', 'stroke-dasharray': '3,3' }, svgL);
      el('circle', { cx: cxR, cy: cyR, r: r * scR, fill: 'none', stroke: '#e2e8f0', 'stroke-dasharray': '3,3' }, svgR);
    });

    const gVals = [-1.0, -0.5, 0, 0.5, 1.0];
    gVals.forEach(g => {
      let dL1 = '', dR1 = '', dL2 = '', dR2 = '';
      for (let i = 0; i <= 50; i++) {
        const u = -1.15 + (2.30 * i) / 50;
        const [sx1, sy1] = swirlMap(u, g, alpha);
        const [sx2, sy2] = swirlMap(g, u, alpha);
        dL1 += (i === 0 ? 'M' : 'L') + ` ${lx(u).toFixed(1)} ${ly(g).toFixed(1)} `;
        dR1 += (i === 0 ? 'M' : 'L') + ` ${rx(sx1).toFixed(1)} ${ry(sy1).toFixed(1)} `;
        dL2 += (i === 0 ? 'M' : 'L') + ` ${lx(g).toFixed(1)} ${ly(u).toFixed(1)} `;
        dR2 += (i === 0 ? 'M' : 'L') + ` ${rx(sx2).toFixed(1)} ${ry(sy2).toFixed(1)} `;
      }
      el('path', { d: dL1, fill: 'none', stroke: '#dce3ec', 'stroke-width': 1 }, svgL);
      el('path', { d: dL2, fill: 'none', stroke: '#dce3ec', 'stroke-width': 1 }, svgL);
      el('path', { d: dR1, fill: 'none', stroke: '#dce3ec', 'stroke-width': 1 }, svgR);
      el('path', { d: dR2, fill: 'none', stroke: '#dce3ec', 'stroke-width': 1 }, svgR);
    });

    const drawTissot = (gx, gy, scaleR = 6.2) => {
      const G = pullbackG(gx, gy, alpha);
      const det = G[0][0] * G[1][1] - G[0][1] * G[1][0];
      const Gi = [[G[1][1] / det, -G[0][1] / det], [-G[1][0] / det, G[0][0] / det]];
      const tr = Gi[0][0] + Gi[1][1];
      const disc = Math.sqrt(Math.max(0, (Gi[0][0] - Gi[1][1]) ** 2 + 4 * Gi[0][1] * Gi[1][0]));
      const l1 = Math.max(0.01, 0.5 * (tr + disc));
      const l2 = Math.max(0.01, 0.5 * (tr - disc));
      const ang = 0.5 * Math.atan2(2 * Gi[0][1], Gi[0][0] - Gi[1][1]) * 180 / Math.PI;
      el('ellipse', {
        cx: rx(gx), cy: ry(gy),
        rx: (Math.sqrt(l1) * scaleR).toFixed(2),
        ry: (Math.sqrt(l2) * scaleR).toFixed(2),
        transform: `rotate(${(-ang).toFixed(1)} ${rx(gx).toFixed(1)} ${ry(gy).toFixed(1)})`,
        fill: COL.teal, 'fill-opacity': 0.14, stroke: COL.teal, 'stroke-width': 1.1
      }, svgR);
    };
    [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]].forEach(([gx, gy]) => drawTissot(gx, gy, 5.6));
    [0.18, 0.38, 0.56, 0.76].forEach(t => {
      const [xh, yh] = swirlMap(pA[0] + (pB[0] - pA[0]) * t, pA[1] + (pB[1] - pA[1]) * t, alpha);
      drawTissot(xh, yh, 6.2);
    });

    const NSEG = 80;
    let dGeoL = '', dGeoR = '';
    let pullLen = 0;
    let prevR = null;
    for (let i = 0; i <= NSEG; i++) {
      const t = i / NSEG;
      const x = pA[0] + (pB[0] - pA[0]) * t;
      const y = pA[1] + (pB[1] - pA[1]) * t;
      const [xh, yh] = swirlMap(x, y, alpha);
      dGeoL += (i === 0 ? 'M' : 'L') + ` ${lx(x).toFixed(1)} ${ly(y).toFixed(1)} `;
      dGeoR += (i === 0 ? 'M' : 'L') + ` ${rx(xh).toFixed(1)} ${ry(yh).toFixed(1)} `;
      if (prevR) {
        const dx = xh - prevR[0], dy = yh - prevR[1];
        const xm = 0.5 * (xh + prevR[0]), ym = 0.5 * (yh + prevR[1]);
        const G = pullbackG(xm, ym, alpha);
        const ds2 = dx * (G[0][0] * dx + G[0][1] * dy) + dy * (G[1][0] * dx + G[1][1] * dy);
        pullLen += Math.sqrt(Math.max(0, ds2));
      }
      prevR = [xh, yh];
    }

    const pAh = swirlMap(pA[0], pA[1], alpha);
    const pBh = swirlMap(pB[0], pB[1], alpha);

    el('line', {
      x1: rx(pAh[0]), y1: ry(pAh[1]), x2: rx(pBh[0]), y2: ry(pBh[1]),
      stroke: COL.slate, 'stroke-width': 1.8, 'stroke-dasharray': '5,4'
    }, svgR);

    el('path', { d: dGeoL, fill: 'none', stroke: COL.red, 'stroke-width': 3.0, 'stroke-linecap': 'round' }, svgL);
    el('path', { d: dGeoR, fill: 'none', stroke: COL.red, 'stroke-width': 3.0, 'stroke-linecap': 'round' }, svgR);

    [[pA, '$P_1$', COL.navy], [pB, '$P_2$', COL.teal]].forEach(([p, lb, c]) => {
      el('circle', { cx: lx(p[0]), cy: ly(p[1]), r: 6.5, fill: c, stroke: '#fff', 'stroke-width': 2 }, svgL);
      txt(svgL, lx(p[0]), ly(p[1]) - 11, lb, { 'text-anchor': 'middle', fill: c, 'font-weight': 700, 'font-size': 11.5 });
    });
    [[pAh, '$\\hat{P}_1$', COL.navy, 0, 18, 'middle'], [pBh, '$\\hat{P}_2$', COL.teal, 11, 5, 'start']].forEach(([p, lb, c, dx, dy, anc]) => {
      el('circle', { cx: rx(p[0]), cy: ry(p[1]), r: 6.5, fill: c, stroke: '#fff', 'stroke-width': 2 }, svgR);
      txt(svgR, rx(p[0]) + dx, ry(p[1]) + dy, lb, {
        'text-anchor': anc, fill: c, 'font-weight': 700, 'font-size': 11.5,
        'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
      });
    });

    const trueDist = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    const warpedChord = Math.hypot(pBh[0] - pAh[0], pBh[1] - pAh[1]);
    const chordErrPct = ((warpedChord - trueDist) / trueDist) * 100;
    const pullErrPct = Math.abs(pullLen - trueDist) / trueDist * 100;

    txt(svgL, 230, 269, `Key-48 posture coords (Shoulder vs. Wrist; $L = ${trueDist.toFixed(3)}$)`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    txt(svgR, 200, 269, 'Teal Tissot ellipses ($\\det G = 1$); dashed = Euclidean chord', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6 });

    makeChips(readout, [
      { k: 'True intrinsic length $L$', v: trueDist.toFixed(3), cls: 'red' },
      { k: 'Pullback $\\int \\|\\dot{c}\\|_G\\,dt$', v: `${pullLen.toFixed(3)} (${pullErrPct.toFixed(2)}% err)`, cls: 'teal' },
      { k: 'Swirled chord $\\|\\hat{P}_2 - \\hat{P}_1\\|$', v: `${warpedChord.toFixed(3)} (${chordErrPct >= 0 ? '+' : ''}${chordErrPct.toFixed(1)}%)`, cls: 'amber' },
      { k: 'Norm invariance $\\|\\hat{\\mathbf{x}}\\| = \\|\\mathbf{x}\\|$', v: 'Exact ($0.000\\%$)' }
    ]);
  }

  sSl.addEventListener('input', () => { alpha = Number(sSl.value) / 100; render(); });
  render();
}

/* ==========================================================================
   MODULE 1C: RIEMANNIAN VOLUME ELEMENT sqrt(det G_x) & UNBIASED SAMPLING
   ========================================================================== */
function initModule1Volume() {
  const svgL = document.getElementById('m1v-svg-left');
  const svgR = document.getElementById('m1v-svg-right');
  const sampBtns = Array.from(document.querySelectorAll('#m1v-samp .pill'));
  const volSl = document.getElementById('m1v-beta');
  const volVal = document.getElementById('m1v-beta-val');
  const lSub = document.getElementById('m1v-l-sub');
  const readout = document.getElementById('m1v-readout');

  let volBeta = 1.15;
  let volSamp = 'latent';

  function volMap(u, v, b) {
    const su = u + 0.24 * b * (u * u - 1.0);
    const tv = v + 0.22 * b * (v * v - 1.0);
    return [su + 0.22 * b * Math.sin(1.2 * tv), tv + 0.14 * b * su];
  }
  function volJac(u, v, b) {
    const e = 1e-4;
    const [x1, y1] = volMap(u + e, v, b), [x0, y0] = volMap(u - e, v, b);
    const [u1, v1] = volMap(u, v + e, b), [u0, v0] = volMap(u, v - e, b);
    const j00 = (x1 - x0) / (2 * e), j10 = (y1 - y0) / (2 * e);
    const j01 = (u1 - u0) / (2 * e), j11 = (v1 - v0) / (2 * e);
    return { j00, j01, j10, j11, det: Math.abs(j00 * j11 - j01 * j10) };
  }

  const VOL_POOL = [];
  for (let i = 1; i <= 3600; i++) {
    const u = ((0.5 + i * 0.7548776662) % 1) * 1.94 - 0.97;
    const v = ((0.5 + i * 0.5698402910) % 1) * 1.94 - 0.97;
    const thresh = (i * 0.6180339887) % 1;
    VOL_POOL.push([u, v, thresh]);
  }

  function render() {
    volVal.textContent = volBeta.toFixed(2);
    setTex(lSub, volSamp === 'latent'
      ? '$p_{\\Omega}(\\mathbf{x}) = \\text{const}$ (equal $1\\times$ squares & equal dot counts)'
      : '$p_{\\Omega}(\\mathbf{x}) \\propto \\sqrt{\\det G_{\\mathbf{x}}}$ (draw more dots in stretched top-right)');

    clear(svgL);
    clear(svgR);

    const cxL = 230, cyL = 136, scL = 98;
    const lx = u => cxL + u * scL, ly = v => cyL - v * scL;
    const cxR = 200, cyR = 136, scR = 82;
    const rx = x => cxR + x * scR, ry = y => cyR - y * scR;

    const G = 4;
    const step = 2.0 / G;
    let minV = Infinity, maxV = 0;
    const cells = [];
    for (let ix = 0; ix < G; ix++) {
      for (let iy = 0; iy < G; iy++) {
        const u0 = -1 + ix * step, u1 = u0 + step;
        const v0 = -1 + iy * step, v1 = v0 + step;
        const uc = 0.5 * (u0 + u1), vc = 0.5 * (v0 + v1);
        const jac = volJac(uc, vc, volBeta);
        minV = Math.min(minV, jac.det);
        maxV = Math.max(maxV, jac.det);
        cells.push({ ix, iy, u0, u1, v0, v1, uc, vc, jac });
      }
    }

    const minCell = cells.reduce((a, b) => (b.jac.det < a.jac.det ? b : a));
    const maxCell = cells.reduce((a, b) => (b.jac.det > a.jac.det ? b : a));
    cells.forEach(c => {
      const pad = 0.025;
      const isMin = c === minCell, isMax = c === maxCell;
      el('rect', {
        x: lx(c.u0 + pad).toFixed(1),
        y: ly(c.v1 - pad).toFixed(1),
        width: ((step - 2 * pad) * scL).toFixed(1),
        height: ((step - 2 * pad) * scL).toFixed(1),
        fill: isMin ? '#e7f4f2' : (isMax ? '#fdf2ea' : '#f4f7fb'),
        stroke: isMin ? COL.teal : (isMax ? COL.red : '#94a3b8'),
        'stroke-width': (isMin || isMax) ? 1.8 : 0.9, rx: 2
      }, svgL);
    });

    cells.forEach(c => {
      const pad = 0.025;
      const uA = c.u0 + pad, uB = c.u1 - pad, vA = c.v0 + pad, vB = c.v1 - pad;
      const N = 6;
      const pts = [];
      for (let i = 0; i <= N; i++) pts.push(volMap(uA + (uB - uA) * (i / N), vA, volBeta));
      for (let i = 1; i <= N; i++) pts.push(volMap(uB, vA + (vB - vA) * (i / N), volBeta));
      for (let i = 1; i <= N; i++) pts.push(volMap(uB - (uB - uA) * (i / N), vB, volBeta));
      for (let i = 1; i < N; i++) pts.push(volMap(uA, vB - (vB - vA) * (i / N), volBeta));
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${rx(p[0]).toFixed(1)} ${ry(p[1]).toFixed(1)}`).join(' ') + ' Z';

      const isMin = c === minCell, isMax = c === maxCell;
      const norm = maxV > minV + 1e-4 ? (c.jac.det - minV) / (maxV - minV) : 0.5;
      const fillCol = norm < 0.48 ? '#1D6F6B' : '#B8651B';
      const fillOp = norm < 0.48 ? (0.06 + 0.14 * (1 - norm / 0.48)) : (0.06 + 0.16 * ((norm - 0.48) / 0.52));
      el('path', {
        d, fill: fillCol, 'fill-opacity': fillOp.toFixed(3),
        stroke: isMin ? COL.teal : (isMax ? COL.red : '#94a3b8'),
        'stroke-width': (isMin || isMax) ? 1.9 : 0.9
      }, svgR);
    });

    const N_SAMP = 360;
    let chosen = [];
    if (volSamp === 'latent') {
      chosen = VOL_POOL.slice(0, N_SAMP).map(([u, v]) => [u, v]);
    } else {
      const cap = Math.max(maxV * 1.15, 1.0);
      for (let i = 0; i < VOL_POOL.length && chosen.length < N_SAMP; i++) {
        const [u, v, th] = VOL_POOL[i];
        const w = volJac(u, v, volBeta).det / cap;
        if (th <= w) chosen.push([u, v]);
      }
    }

    let nMin = 0, nMax = 0;
    chosen.forEach(([u, v]) => {
      if (u >= minCell.u0 && u <= minCell.u1 && v >= minCell.v0 && v <= minCell.v1) nMin++;
      if (u >= maxCell.u0 && u <= maxCell.u1 && v >= maxCell.v0 && v <= maxCell.v1) nMax++;
      el('circle', { cx: lx(u).toFixed(1), cy: ly(v).toFixed(1), r: 1.85, fill: COL.navy, 'fill-opacity': 0.78 }, svgL);
      const [mx, my] = volMap(u, v, volBeta);
      el('circle', { cx: rx(mx).toFixed(1), cy: ry(my).toFixed(1), r: 1.85, fill: volSamp === 'riemann' ? COL.teal : COL.red, 'fill-opacity': 0.80 }, svgR);
    });

    const cellAreaLat = step * step;
    const densMin = nMin / Math.max(cellAreaLat * minCell.jac.det, 0.01);
    const densMax = nMax / Math.max(cellAreaLat * maxCell.jac.det, 0.01);

    const [minRx, minRy] = volMap(minCell.uc, minCell.vc, volBeta);
    const [maxRx, maxRy] = volMap(maxCell.uc, maxCell.vc, volBeta);
    txt(svgL, lx(minCell.uc), ly(minCell.v0) + 14, `${nMin} pts (area $1\\times$)`, {
      'text-anchor': 'middle', fill: COL.teal, 'font-size': 9.2, 'font-weight': 700, 'paint-order': 'stroke'
    });
    txt(svgL, lx(maxCell.uc), ly(maxCell.v1) - 10, `${nMax} pts (area $1\\times$)`, {
      'text-anchor': 'middle', fill: COL.red, 'font-size': 9.2, 'font-weight': 700, 'paint-order': 'stroke'
    });
    txt(svgR, rx(minRx) + 14, ry(minRy) + 22, `$${minCell.jac.det.toFixed(2)}\\times$ area · ${Math.round(densMin)}/unit`, {
      'text-anchor': 'middle', fill: COL.teal, 'font-size': 9.1, 'font-weight': 700, 'paint-order': 'stroke'
    });
    txt(svgR, rx(maxRx), ry(maxRy) - 34, `$${maxCell.jac.det.toFixed(2)}\\times$ area · ${Math.round(densMax)}/unit`, {
      'text-anchor': 'middle', fill: COL.red, 'font-size': 9.1, 'font-weight': 700, 'paint-order': 'stroke'
    });

    txt(svgL, 230, 270, volSamp === 'latent'
      ? 'Uniform draws $p_{\\Omega}(\\mathbf{x}) = \\text{const}$ (equal count per square)'
      : 'Reweighted draws $p_{\\Omega}(\\mathbf{x}) \\propto \\sqrt{\\det G_{\\mathbf{x}}}$ (more where $f$ stretches)',
      { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6 });
    txt(svgR, 200, 270, volSamp === 'latent'
      ? 'Physical $p_{\\mathcal{M}} \\propto 1/\\sqrt{\\det G}$: crowds compressed cell, starves stretched'
      : 'Factors cancel: $p_{\\mathcal{M}} = \\sqrt{\\det G}/\\sqrt{\\det G} = \\text{const}$ (even everywhere)',
      { 'text-anchor': 'middle', fill: volSamp === 'riemann' ? COL.teal : COL.red, 'font-size': 9.6, 'font-weight': 600 });

    const ratio = maxV / Math.max(minV, 1e-4);
    const biasRatio = Math.max(densMin, densMax) / Math.max(Math.min(densMin, densMax), 0.1);

    makeChips(readout, [
      { k: 'Patch area stretch $\\sqrt{\\det G}$', v: `${minV.toFixed(2)}× to ${maxV.toFixed(2)}× (${ratio.toFixed(1)}×)`, cls: 'amber' },
      { k: 'Dots in tight vs. stretched cell', v: `${nMin} vs. ${nMax}` },
      { k: 'Physical density (tight vs. stretched)', v: `${Math.round(densMin)} vs. ${Math.round(densMax)} / unit`, cls: volSamp === 'riemann' ? 'teal' : 'red' },
      { k: 'Manifold density imbalance', v: `${biasRatio.toFixed(2)}×`, cls: volSamp === 'riemann' ? 'teal' : 'red' }
    ]);
  }

  sampBtns.forEach(b => b.addEventListener('click', () => {
    volSamp = b.dataset.samp;
    sampBtns.forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  volSl.addEventListener('input', () => { volBeta = Number(volSl.value) / 100; render(); });

  render();
}

/* ==========================================================================
   MODULE 2 (HAUBERG): LOG/EXP ARITHMETIC & UNCERTAINTY-AWARE GEODESICS
   ========================================================================== */
function initModuleHauberg() {
  const svgL = document.getElementById('mh-svg-left');
  const svgR = document.getElementById('mh-svg-right');
  const metBtns = Array.from(document.querySelectorAll('#mh-metric .pill'));
  const tSl = document.getElementById('mh-t');
  const tVal = document.getElementById('mh-t-val');
  const readout = document.getElementById('mh-readout');

  let metricMode = 'density';
  let tShoot = 0.45;
  let xm = { x: -0.96, y: 0.22 };
  let xn = { x: 0.94, y: 0.28 };
  let dragWhich = null;

  // Deterministic ring data cloud (Hauberg Fig. 12.2 & Fig. 13.7!)
  const DATA_PTS = [];
  for (let i = 0; i < 72; i++) {
    const ang = (2 * Math.PI * i) / 72;
    const jitter = Math.sin(i * 19.7) * 0.08 + Math.cos(i * 7.3) * 0.05;
    const r = 1.0 + jitter;
    DATA_PTS.push([r * Math.cos(ang), r * Math.sin(ang)]);
  }

  // Smooth isotropic density/uncertainty metric G(y) = g(y) I (Hauberg Eq. 6.1)
  function metricFactor(x, y, mode) {
    if (mode === 'flat') return 1.0;
    const r = Math.hypot(x, y);
    // Data density concentrated smoothly on ring r = 1.0 (sigma = 0.22)
    const p = Math.exp(-0.5 * ((r - 1.0) / 0.23) ** 2);
    return 1.0 / (p + 0.055);
  }

  // Fast 29x29 grid Dijkstra shortest path + smoothing in domain [-1.6, 1.6]^2
  const GN = 29;
  const DOM = 1.6;
  const gCoord = idx => -DOM + (2 * DOM * idx) / (GN - 1);
  const gSnap = v => Math.max(0, Math.min(GN - 1, Math.round(((v + DOM) / (2 * DOM)) * (GN - 1))));

  function solveGeodesic(A, B, mode) {
    if (mode === 'flat') {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        pts.push([A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t]);
      }
      return pts;
    }
    const sx = gSnap(A.x), sy = gSnap(A.y);
    const tx = gSnap(B.x), ty = gSnap(B.y);
    const tot = GN * GN;
    const dist = new Float64Array(tot).fill(Infinity);
    const prev = new Int32Array(tot).fill(-1);
    const vis = new Uint8Array(tot);
    const start = sy * GN + sx, goal = ty * GN + tx;
    dist[start] = 0;

    // 8-neighbor Dijkstra (GN=29 -> 841 nodes, runs in <1.5ms!)
    const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
    for (let iter = 0; iter < tot; iter++) {
      let u = -1, best = Infinity;
      for (let i = 0; i < tot; i++) {
        if (!vis[i] && dist[i] < best) { best = dist[i]; u = i; }
      }
      if (u === -1 || u === goal) break;
      vis[u] = 1;
      const ux = u % GN, uy = Math.floor(u / GN);
      const wx = gCoord(ux), wy = gCoord(uy);
      for (let k = 0; k < 8; k++) {
        const nx = ux + dirs[k][0], ny = uy + dirs[k][1];
        if (nx < 0 || nx >= GN || ny < 0 || ny >= GN) continue;
        const v = ny * GN + nx;
        if (vis[v]) continue;
        const vx = gCoord(nx), vy = gCoord(ny);
        const stepLen = Math.hypot(vx - wx, vy - wy);
        const gMid = metricFactor(0.5 * (wx + vx), 0.5 * (wy + vy), mode);
        const nd = dist[u] + stepLen * Math.sqrt(gMid);
        if (nd < dist[v]) { dist[v] = nd; prev[v] = u; }
      }
    }

    // Reconstruct path & smooth with 14 Laplacian passes keeping endpoints pinned
    const raw = [];
    let cur = goal;
    while (cur !== -1) {
      raw.push([gCoord(cur % GN), gCoord(Math.floor(cur / GN))]);
      cur = prev[cur];
    }
    raw.reverse();
    if (raw.length < 2) return [[A.x, A.y], [B.x, B.y]];
    raw[0] = [A.x, A.y];
    raw[raw.length - 1] = [B.x, B.y];

    // Resample to 41 points & smooth gently along curve energy
    const resamp = [];
    for (let i = 0; i <= 40; i++) {
      const f = (i / 40) * (raw.length - 1);
      const i0 = Math.floor(f), i1 = Math.min(raw.length - 1, i0 + 1);
      const w = f - i0;
      resamp.push([raw[i0][0] * (1 - w) + raw[i1][0] * w, raw[i0][1] * (1 - w) + raw[i1][1] * w]);
    }
    for (let pass = 0; pass < 14; pass++) {
      for (let i = 1; i < resamp.length - 1; i++) {
        resamp[i][0] = 0.25 * resamp[i - 1][0] + 0.5 * resamp[i][0] + 0.25 * resamp[i + 1][0];
        resamp[i][1] = 0.25 * resamp[i - 1][1] + 0.5 * resamp[i][1] + 0.25 * resamp[i + 1][1];
      }
    }
    // Reparameterize by exact metric arclength (int sqrt(g) dl) so geodesic is genuinely constant-speed!
    const cumL = [0];
    for (let i = 1; i < resamp.length; i++) {
      const dl = Math.hypot(resamp[i][0] - resamp[i - 1][0], resamp[i][1] - resamp[i - 1][1]);
      const mx = 0.5 * (resamp[i][0] + resamp[i - 1][0]), my = 0.5 * (resamp[i][1] + resamp[i - 1][1]);
      cumL.push(cumL[i - 1] + dl * Math.sqrt(metricFactor(mx, my, mode)));
    }
    const totL = cumL[cumL.length - 1];
    if (totL < 1e-8) return resamp;
    const eqPts = [];
    for (let k = 0; k <= 40; k++) {
      const target = (k / 40) * totL;
      let j = 0;
      while (j < cumL.length - 2 && cumL[j + 1] < target) j++;
      const seg = Math.max(1e-9, cumL[j + 1] - cumL[j]);
      const w = (target - cumL[j]) / seg;
      eqPts.push([
        resamp[j][0] * (1 - w) + resamp[j + 1][0] * w,
        resamp[j][1] * (1 - w) + resamp[j + 1][1] * w
      ]);
    }
    return eqPts;
  }

  function curveProfile(pts, mode) {
    const N = pts.length - 1;
    let totalLen = 0, totalEnergy = 0;
    const energies = [];
    for (let i = 0; i < N; i++) {
      const dx = (pts[i + 1][0] - pts[i][0]) * N;
      const dy = (pts[i + 1][1] - pts[i][1]) * N;
      const mx = 0.5 * (pts[i][0] + pts[i + 1][0]);
      const my = 0.5 * (pts[i][1] + pts[i + 1][1]);
      const g = metricFactor(mx, my, mode);
      const e = g * (dx * dx + dy * dy);
      energies.push(e);
      totalEnergy += e / N; // Unified E[c] = int ||c_dot||_G^2 dt = L^2 + Var (matches Lab 2B!)
      totalLen += Math.sqrt(e) / N;
    }
    return { totalLen, totalEnergy, energies };
  }

  const cx = 230, cy = 145, sc = 80;
  const mapX = x => cx + x * sc;
  const mapY = y => cy - y * sc;
  const unmapX = px => (px - cx) / sc;
  const unmapY = py => (cy - py) / sc;

  const stageL = getStage(svgL, { canvas: true });

  function render() {
    tVal.textContent = tShoot.toFixed(2);
    clear(svgL);

    // Layer 1: Silky smooth HiDPI Canvas continuous metric-cost field (no blocky SVG rects!)
    const fX0 = mapX(-DOM), fY0 = mapY(DOM), fW = 2 * DOM * sc, fH = 2 * DOM * sc;
    if (stageL) {
      stageL.drawField(fX0, fY0, fW, fH, (u, v) => {
        if (metricMode === 'flat') return [241, 245, 249, 150];
        const wx = -DOM + u * 2 * DOM;
        const wy = DOM - v * 2 * DOM;
        const g = metricFactor(wx, wy, metricMode);
        const s = Math.min(1, Math.log(g) / Math.log(19));
        if (s < 0.45) {
          const a = Math.round(255 * 0.22 * (1 - s / 0.45));
          return [29, 111, 107, a]; // soft teal on observed data ring
        }
        const a = Math.round(255 * 0.16 * ((s - 0.45) / 0.55));
        return [184, 101, 27, a]; // warm ivory/amber in empty void
      }, 150, 150);
    }
    el('rect', { x: fX0.toFixed(1), y: fY0.toFixed(1), width: fW.toFixed(1), height: fH.toFixed(1), fill: 'none', stroke: '#e2e8f0', 'stroke-width': 1, rx: 4 }, svgL);

    // Ring data points (observed Key-48 pianist postures)
    DATA_PTS.forEach(([px, py]) => {
      el('circle', { cx: mapX(px).toFixed(1), cy: mapY(py).toFixed(1), r: 2.2, fill: '#334155', 'fill-opacity': 0.48 }, svgL);
    });

    // Recurring Teal Tissot metric balls (wide on data ring, tiny in void — bridging directly from Module 1!)
    const tissotSpots = [[0, 0], [0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95], [0.68, 0.68], [-0.68, -0.68]];
    tissotSpots.forEach(([tx, ty]) => {
      const g = metricFactor(tx, ty, metricMode);
      const rBall = 13.5 / Math.sqrt(g);
      el('circle', {
        cx: mapX(tx).toFixed(1), cy: mapY(ty).toFixed(1), r: rBall.toFixed(2),
        fill: COL.teal, 'fill-opacity': 0.13, stroke: COL.teal, 'stroke-width': 1.1
      }, svgL);
    });

    // Compute geodesic and straight chord
    const geoPts = solveGeodesic(xm, xn, metricMode);
    const chordPts = solveGeodesic(xm, xn, 'flat');
    const geoProf = curveProfile(geoPts, metricMode);
    const chordProf = curveProfile(chordPts, metricMode);

    // Straight Euclidean chord (dashed gray)
    el('line', {
      x1: mapX(xm.x), y1: mapY(xm.y), x2: mapX(xn.x), y2: mapY(xn.y),
      stroke: '#64748b', 'stroke-width': 1.8, 'stroke-dasharray': '5,4'
    }, svgL);

    // Geodesic path (thick brick red)
    const dGeo = geoPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p[0]).toFixed(1)} ${mapY(p[1]).toFixed(1)}`).join(' ');
    el('path', { d: dGeo, fill: 'none', stroke: COL.red, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, svgL);

    // Arrowhead defs for Log_xm(xn) tangent velocity vector!
    const defs = el('defs', {}, svgL);
    const mk = el('marker', { id: 'logArr', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: COL.navy }, mk);

    // Tangent launch vector Delta = Log_{xm}(xn) at xm
    const vx = geoPts[3][0] - geoPts[0][0];
    const vy = geoPts[3][1] - geoPts[0][1];
    const vn = Math.hypot(vx, vy) + 1e-6;
    const arrowLen = 0.58;
    const ax2 = xm.x + (vx / vn) * arrowLen;
    const ay2 = xm.y + (vy / vn) * arrowLen;
    el('line', {
      x1: mapX(xm.x), y1: mapY(xm.y), x2: mapX(ax2), y2: mapY(ay2),
      stroke: COL.navy, 'stroke-width': 2.5, 'marker-end': 'url(#logArr)'
    }, svgL);
    if (metricMode === 'flat') {
      txt(svgL, mapX(ax2) - 2, mapY(ay2) + 17, '$\\operatorname{Log}_{P_1}(P_2) = \\Delta$', {
        'text-anchor': 'middle', fill: COL.navy, 'font-size': 9.8, 'font-weight': 700,
        'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
      });
    } else {
      txt(svgL, mapX(ax2) - 8, mapY(ay2) - 6, '$\\operatorname{Log}_{P_1}(P_2) = \\Delta$', {
        'text-anchor': 'end', fill: COL.navy, 'font-size': 9.8, 'font-weight': 700,
        'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
      });
    }

    // Exp_{xm}(t * Delta) moving particle along geodesic!
    const fIdx = tShoot * (geoPts.length - 1);
    const i0 = Math.floor(fIdx), i1 = Math.min(geoPts.length - 1, i0 + 1);
    const w = fIdx - i0;
    const ex = geoPts[i0][0] * (1 - w) + geoPts[i1][0] * w;
    const ey = geoPts[i0][1] * (1 - w) + geoPts[i1][1] * w;
    el('circle', { cx: mapX(ex), cy: mapY(ey), r: 6.2, fill: COL.amber, stroke: '#fff', 'stroke-width': 2 }, svgL);
    txt(svgL, mapX(ex), mapY(ey) - 12, '$\\operatorname{Exp}(t\\Delta)$', {
      'text-anchor': 'middle', fill: COL.amber, 'font-size': 9.8, 'font-weight': 700,
      'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
    });

    // Draggable endpoints: Pianist P1 (Navy) & Pianist P2 (Teal)
    const hm = el('circle', { cx: mapX(xm.x), cy: mapY(xm.y), r: 7.5, fill: COL.navy, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hm.dataset.node = 'm';
    txt(svgL, mapX(xm.x), mapY(xm.y) + 19, '$P_1$', { 'text-anchor': 'middle', fill: COL.navy, 'font-weight': 700, 'font-size': 11.5 });

    const hn = el('circle', { cx: mapX(xn.x), cy: mapY(xn.y), r: 7.5, fill: COL.teal, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hn.dataset.node = 'n';
    txt(svgL, mapX(xn.x), mapY(xn.y) + 19, '$P_2$', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 11.5 });

    // Center low-support annotation (accurate to synthetic ring dots)
    if (metricMode === 'density') {
      txt(svgL, cx, cy + 20, 'low-support interior (no data)', { 'text-anchor': 'middle', fill: '#92400e', 'font-size': 9.2, 'font-weight': 600, opacity: 0.80 });
    }

    // --- RIGHT PANEL: Curve energy profile along t in [0, 1] ---
    clear(svgR);
    const pr = { l: 48, r: 18, t: 24, b: 38 };
    const rX = t => pr.l + t * (400 - pr.l - pr.r);
    const maxE = Math.max(12, ...chordProf.energies, ...geoProf.energies) * 1.12;
    const rY = e => (295 - pr.b) - (Math.min(e, maxE) / maxE) * (295 - pr.t - pr.b);

    // Numeric y-ticks & x-ticks
    const yStep = maxE > 40 ? 20 : (maxE > 20 ? 10 : 5);
    for (let ev = 0; ev <= maxE; ev += yStep) {
      const py = rY(ev);
      el('line', { x1: pr.l, y1: py, x2: 400 - pr.r, y2: py, stroke: COL.grid }, svgR);
      txt(svgR, pr.l - 6, py + 3.5, `${ev}`, { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.6 });
    }
    [0, 0.5, 1].forEach(tv => {
      const px = rX(tv);
      el('line', { x1: px, y1: 295 - pr.b, x2: px, y2: 295 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, px, 295 - pr.b + 14, tv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6 });
    });

    el('line', { x1: pr.l, y1: 295 - pr.b, x2: 400 - pr.r, y2: 295 - pr.b, stroke: COL.axis }, svgR);
    el('line', { x1: pr.l, y1: pr.t, x2: pr.l, y2: 295 - pr.b, stroke: COL.axis }, svgR);
    txt(svgR, (pr.l + 400 - pr.r) / 2, 289, 'Path parameter $t \\in [0, 1]$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0 });
    txt(svgR, 14, 145, 'Local energy $\\|\\dot{c}_t\\|_G^2$', { transform: 'rotate(-90 14 145)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0 });

    const plotCurve = (arr, col, dash, sw) => {
      let d = '';
      arr.forEach((e, i) => {
        const t = (i + 0.5) / arr.length;
        d += (i === 0 ? 'M' : 'L') + ` ${rX(t).toFixed(1)} ${rY(e).toFixed(1)} `;
      });
      const p = el('path', { d, fill: 'none', stroke: col, 'stroke-width': sw }, svgR);
      if (dash) p.setAttribute('stroke-dasharray', dash);
    };
    plotCurve(chordProf.energies, '#64748b', '5,4', 2.0);
    plotCurve(geoProf.energies, COL.red, null, 2.8);

    // Current t vertical marker
    el('line', { x1: rX(tShoot), y1: pr.t, x2: rX(tShoot), y2: 295 - pr.b, stroke: COL.amber, 'stroke-width': 1.4, 'stroke-dasharray': '3,3' }, svgR);

    // Legend
    el('line', { x1: 54, y1: 14, x2: 76, y2: 14, stroke: COL.red, 'stroke-width': 2.8 }, svgR);
    txt(svgR, 81, 17, 'Geodesic $c(t)$', { 'text-anchor': 'start', fill: COL.red, 'font-size': 10.2, 'font-weight': 700 });
    el('line', { x1: 184, y1: 14, x2: 206, y2: 14, stroke: '#64748b', 'stroke-width': 2, 'stroke-dasharray': '5,4' }, svgR);
    txt(svgR, 211, 17, 'Euclidean chord', { 'text-anchor': 'start', fill: '#64748b', 'font-size': 10.2, 'font-weight': 600 });

    const saving = chordProf.totalEnergy / Math.max(geoProf.totalEnergy, 1e-6);
    makeChips(readout, [
      { k: 'Geodesic length $L_G(c)$', v: geoProf.totalLen.toFixed(2), cls: 'red' },
      { k: 'Straight chord $L_G$', v: chordProf.totalLen.toFixed(2) },
      { k: 'Energy $\\mathcal{E}[\\text{geo}]$ vs $\\mathcal{E}[\\text{chord}]$', v: `${geoProf.totalEnergy.toFixed(1)} vs. ${chordProf.totalEnergy.toFixed(1)}`, cls: 'teal' },
      { k: 'Void-avoidance gain', v: `${saving.toFixed(2)}× lower energy`, cls: 'amber' }
    ]);
  }

  metBtns.forEach(b => b.addEventListener('click', () => {
    metricMode = b.dataset.metric;
    metBtns.forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  tSl.addEventListener('input', () => { tShoot = Number(tSl.value) / 100; render(); });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.node) {
      dragWhich = e.target.dataset.node;
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    if (!dragWhich) return;
    const pt = svgPoint(svgL, e);
    const x = Math.max(-1.42, Math.min(1.42, unmapX(pt.x)));
    const y = Math.max(-1.42, Math.min(1.42, unmapY(pt.y)));
    if (dragWhich === 'm') xm = { x, y };
    else xn = { x, y };
    render();
  });
  svgL.addEventListener('pointerup', () => { dragWhich = null; });

  render();
}

/* ==========================================================================
   MODULE 2: FISHER-RAO HYPERBOLIC HALF-PLANE GEODESICS
   ========================================================================== */
function initModule2() {
  const svgL = document.getElementById('m2-svg-left');
  const svgR = document.getElementById('m2-svg-right');
  const tSl = document.getElementById('m2-t');
  const tVal = document.getElementById('m2-t-val');
  const readout = document.getElementById('m2-readout');
  const presets = document.getElementById('m2-presets');

  let P = { mu: -1.5, sig: 0.25 };
  let Q = { mu: 1.5, sig: 0.25 };
  let tMorph = 0.50;
  let dragNode = null;

  // True 1:1 data-unit aspect ratio (64 px/unit on both mu and sigma) so sqrt(2):1 half-ellipse is exact!
  const pad = { l: 42, r: 20, t: 22, b: 34 };
  const scFR = 64;
  const cxFR = pad.l + (460 - pad.l - pad.r) / 2;
  const baseYFR = 290 - pad.b;
  const mapX = mu => cxFR + mu * scFR;
  const unmapX = px => (px - cxFR) / scFR;
  const mapY = s => baseYFR - s * scFR;
  const unmapY = py => (baseYFR - py) / scFR;

  function frDist(a, b) {
    const num = (a.mu - b.mu) ** 2 + 2 * (a.sig - b.sig) ** 2;
    const den = 4 * a.sig * b.sig;
    return Math.sqrt(2) * Math.acosh(Math.max(1, 1 + num / den));
  }

  // Exact Poincare half-plane geodesic in scaled coords (u = mu, v = sqrt(2)*sig)
  function geodesicAt(a, b, t) {
    const u1 = a.mu, v1 = Math.SQRT2 * a.sig;
    const u2 = b.mu, v2 = Math.SQRT2 * b.sig;
    if (Math.abs(u2 - u1) < 1e-4) {
      const s = a.sig * Math.pow(b.sig / a.sig, t);
      return { mu: a.mu + (b.mu - a.mu) * t, sig: s };
    }
    const c = (u2 * u2 + v2 * v2 - u1 * u1 - v1 * v1) / (2 * (u2 - u1));
    const R = Math.hypot(u1 - c, v1);
    const phi1 = Math.atan2(v1, u1 - c);
    const phi2 = Math.atan2(v2, u2 - c);
    // Constant-speed hyperbolic arclength parameterization via tan(phi/2)
    const s1 = Math.log(Math.tan(phi1 / 2));
    const s2 = Math.log(Math.tan(phi2 / 2));
    const s = s1 + (s2 - s1) * t;
    const phi = 2 * Math.atan(Math.exp(s));
    return { mu: c + R * Math.cos(phi), sig: (R * Math.sin(phi)) / Math.SQRT2 };
  }

  // Flat Euclidean path in (mu, sig) evaluated in Fisher-Rao metric
  function flatFRLength(a, b) {
    const N = 120;
    let total = 0;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const p0 = { mu: a.mu + (b.mu - a.mu) * t0, sig: a.sig + (b.sig - a.sig) * t0 };
      const p1 = { mu: a.mu + (b.mu - a.mu) * t1, sig: a.sig + (b.sig - a.sig) * t1 };
      const sm = 0.5 * (p0.sig + p1.sig);
      total += Math.sqrt(((p1.mu - p0.mu) ** 2 + 2 * (p1.sig - p0.sig) ** 2)) / sm;
    }
    return total;
  }

  function render() {
    tVal.textContent = tMorph.toFixed(2);
    clear(svgL);

    // Hyperbolic metric heat bands (subtle gradient near sigma -> 0)
    const defs = el('defs', {}, svgL);
    const lg = el('linearGradient', { id: 'hypGrad', x1: '0', y1: '1', x2: '0', y2: '0' }, defs);
    el('stop', { offset: '0%', 'stop-color': '#9E2A2B', 'stop-opacity': '0.13' }, lg);
    el('stop', { offset: '35%', 'stop-color': '#9E2A2B', 'stop-opacity': '0.02' }, lg);
    el('stop', { offset: '100%', 'stop-color': '#1D6F6B', 'stop-opacity': '0.03' }, lg);
    el('rect', { x: pad.l, y: pad.t, width: 460 - pad.l - pad.r, height: 290 - pad.t - pad.b, fill: 'url(#hypGrad)' }, svgL);

    // Grid (1:1 aspect ratio: mu in [-3, 3], sigma in [0, 3.5] visible to 3.4)
    for (let m = -3; m <= 3; m += 1) {
      el('line', { x1: mapX(m), y1: pad.t, x2: mapX(m), y2: baseYFR, stroke: COL.grid }, svgL);
      txt(svgL, mapX(m), baseYFR + 15, `${m}`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10 });
    }
    for (let s = 0.5; s <= 3.0; s += 0.5) {
      if (mapY(s) < pad.t) continue;
      el('line', { x1: pad.l, y1: mapY(s), x2: 460 - pad.r, y2: mapY(s), stroke: COL.grid }, svgL);
      txt(svgL, pad.l - 6, mapY(s) + 3.5, s.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 10 });
    }
    // Recurring Teal Tissot unit-ball ellipses: rx = r0*sigma, ry = r0*sigma/sqrt(2) (proving ds^2 = (dmu^2 + 2 dsig^2)/sig^2!)
    const frTissots = [[-2.35, 0.35], [0, 0.35], [2.35, 0.35], [-1.3, 1.15], [1.3, 1.15], [0, 1.85]];
    frTissots.forEach(([tm, ts]) => {
      const r0 = 0.22 * scFR;
      el('ellipse', {
        cx: mapX(tm).toFixed(1), cy: mapY(ts).toFixed(1),
        rx: (r0 * ts).toFixed(1), ry: (r0 * ts / Math.SQRT2).toFixed(1),
        fill: COL.teal, 'fill-opacity': 0.12, stroke: COL.teal, 'stroke-width': 1.0
      }, svgL);
    });
    // Boundary sigma = 0
    el('line', { x1: pad.l, y1: mapY(0), x2: 460 - pad.r, y2: mapY(0), stroke: COL.red, 'stroke-width': 1.4, 'stroke-dasharray': '4,3' }, svgL);
    txt(svgL, 460 - pad.r - 2, mapY(0) - 6, '$\\sigma = 0$ boundary (infinite FR distance)', { 'text-anchor': 'end', fill: COL.red, 'font-size': 9.4 });
    txt(svgL, (pad.l + 460 - pad.r) / 2, 285, 'Key-48 Mean Touch $\\mu$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2 });
    txt(svgL, 14, 145, 'Strike Spread $\\sigma$', { transform: 'rotate(-90 14 145)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2 });

    // Flat straight line
    el('line', { x1: mapX(P.mu), y1: mapY(P.sig), x2: mapX(Q.mu), y2: mapY(Q.sig), stroke: COL.slate, 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }, svgL);

    // Hyperbolic geodesic curve (true 1:1 sqrt(2):1 half-ellipse)
    let dArc = '';
    let sigMax = 0;
    for (let i = 0; i <= 80; i++) {
      const pt = geodesicAt(P, Q, i / 80);
      if (pt.sig > sigMax) sigMax = pt.sig;
      dArc += (i === 0 ? 'M ' : 'L ') + `${mapX(pt.mu).toFixed(1)} ${mapY(Math.min(3.5, pt.sig)).toFixed(1)} `;
    }
    el('path', { d: dArc, fill: 'none', stroke: COL.red, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, svgL);

    // Equally spaced Fisher-Rao ruler ticks along geodesic
    for (let k = 1; k <= 5; k++) {
      const pt = geodesicAt(P, Q, k / 6);
      el('circle', { cx: mapX(pt.mu), cy: mapY(Math.min(3.5, pt.sig)), r: 2.8, fill: '#fff', stroke: COL.red, 'stroke-width': 1.4 }, svgL);
    }

    // Current morph points at tMorph (amber moving highlight!)
    const gNow = geodesicAt(P, Q, tMorph);
    const fNow = { mu: P.mu + (Q.mu - P.mu) * tMorph, sig: P.sig + (Q.sig - P.sig) * tMorph };
    el('circle', { cx: mapX(gNow.mu), cy: mapY(Math.min(3.5, gNow.sig)), r: 5.5, fill: COL.amber, stroke: '#fff', 'stroke-width': 1.8 }, svgL);
    el('circle', { cx: mapX(fNow.mu), cy: mapY(fNow.sig), r: 4.5, fill: COL.slate, stroke: '#fff', 'stroke-width': 1.5 }, svgL);

    // Draggable P1 (Navy) & P2 (Teal)
    const hp = el('circle', { cx: mapX(P.mu), cy: mapY(P.sig), r: 7.5, fill: COL.navy, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hp.dataset.node = 'P';
    txt(svgL, mapX(P.mu), mapY(P.sig) - 13, '$P_1$', { 'text-anchor': 'middle', fill: COL.navy, 'font-weight': 700, 'font-size': 11.5 });

    const hq = el('circle', { cx: mapX(Q.mu), cy: mapY(Q.sig), r: 7.5, fill: COL.teal, stroke: '#fff', 'stroke-width': 2, class: 'drag-handle' }, svgL);
    hq.dataset.node = 'Q';
    txt(svgL, mapX(Q.mu), mapY(Q.sig) - 13, '$P_2$', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 11.5 });

    // --- RIGHT PANEL: Live Gaussian density morph ---
    clear(svgR);
    const pr = { l: 34, r: 18, t: 24, b: 34 };
    const rx = x => pr.l + ((x + 4.0) / 8.0) * (400 - pr.l - pr.r);
    const ry = y => (290 - pr.b) - (Math.min(y, 1.7) / 1.7) * (290 - pr.t - pr.b);
    const gauss = (x, m, s) => Math.exp(-0.5 * ((x - m) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

    [-3, -2, -1, 0, 1, 2, 3].forEach(xv => {
      el('line', { x1: rx(xv), y1: 290 - pr.b, x2: rx(xv), y2: 290 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, rx(xv), 290 - pr.b + 14, `${xv}`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6 });
    });
    el('line', { x1: pr.l, y1: 290 - pr.b, x2: 400 - pr.r, y2: 290 - pr.b, stroke: COL.axis }, svgR);
    txt(svgR, (pr.l + 400 - pr.r) / 2, 284, 'Key-48 strike feature value', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.5 });

    const drawBell = (m, s, stroke, fillOp, dash = null, width = 2) => {
      let d = '';
      for (let i = 0; i <= 120; i++) {
        const x = -4 + (8 * i) / 120;
        d += (i === 0 ? 'M ' : 'L ') + `${rx(x).toFixed(1)} ${ry(gauss(x, m, s)).toFixed(1)} `;
      }
      if (fillOp > 0) {
        const dFill = d + `L ${rx(4).toFixed(1)} ${(290 - pr.b).toFixed(1)} L ${rx(-4).toFixed(1)} ${(290 - pr.b).toFixed(1)} Z`;
        el('path', { d: dFill, fill: stroke, 'fill-opacity': fillOp }, svgR);
      }
      const p = el('path', { d, fill: 'none', stroke, 'stroke-width': width }, svgR);
      if (dash) p.setAttribute('stroke-dasharray', dash);
    };

    drawBell(P.mu, P.sig, COL.navy, 0.08, null, 1.5);
    drawBell(Q.mu, Q.sig, COL.teal, 0.08, null, 1.5);
    drawBell(fNow.mu, fNow.sig, COL.slate, 0.06, '5,4', 2.0);
    drawBell(gNow.mu, gNow.sig, COL.red, 0.16, null, 2.8);

    // Direct P1 / P2 labels on peaks
    txt(svgR, rx(P.mu), Math.max(36, ry(gauss(P.mu, P.mu, P.sig)) - 7), '$P_1$', { 'text-anchor': 'middle', fill: COL.navy, 'font-size': 10.5, 'font-weight': 700 });
    txt(svgR, rx(Q.mu), Math.max(36, ry(gauss(Q.mu, Q.mu, Q.sig)) - 7), '$P_2$', { 'text-anchor': 'middle', fill: COL.teal, 'font-size': 10.5, 'font-weight': 700 });

    // Legend
    el('line', { x1: 42, y1: 18, x2: 64, y2: 18, stroke: COL.red, 'stroke-width': 2.8 }, svgR);
    txt(svgR, 69, 21, `Geodesic ($\\sigma=${gNow.sig.toFixed(2)}$)`, { 'text-anchor': 'start', fill: COL.red, 'font-size': 10.2, 'font-weight': 700 });
    el('line', { x1: 202, y1: 18, x2: 224, y2: 18, stroke: COL.slate, 'stroke-width': 2, 'stroke-dasharray': '5,4' }, svgR);
    txt(svgR, 229, 21, `Flat path ($\\sigma=${fNow.sig.toFixed(2)}$)`, { 'text-anchor': 'start', fill: COL.slate, 'font-size': 10.2, 'font-weight': 600 });

    const dGeo = frDist(P, Q);
    const dFlat = flatFRLength(P, Q);
    const ratio = dFlat / Math.max(dGeo, 1e-6);
    makeChips(readout, [
      { k: 'Geodesic $L_{\\mathrm{FR}}$', v: dGeo.toFixed(3), cls: 'red' },
      { k: 'Straight-line $L_{\\mathrm{FR}}$', v: dFlat.toFixed(3) },
      { k: 'Geodesic shortcut', v: `${ratio.toFixed(2)}× shorter`, cls: 'teal' },
      { k: 'Peak exploratory $\\sigma_{\\max}$', v: sigMax.toFixed(2), cls: 'amber' }
    ]);
  }

  presets.addEventListener('click', e => {
    const btn = e.target.closest('button[data-preset]');
    if (!btn) return;
    presets.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const p = btn.dataset.preset;
    if (p === 'tight') { P = { mu: -1.5, sig: 0.25 }; Q = { mu: 1.5, sig: 0.25 }; }
    else if (p === 'loose') { P = { mu: -1.5, sig: 1.35 }; Q = { mu: 1.5, sig: 1.35 }; }
    else { P = { mu: -1.4, sig: 0.25 }; Q = { mu: 1.3, sig: 1.40 }; }
    render();
  });

  tSl.addEventListener('input', () => { tMorph = Number(tSl.value) / 100; render(); });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.node) {
      dragNode = e.target.dataset.node;
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    if (!dragNode) return;
    const pt = svgPoint(svgL, e);
    const mu = Math.max(-2.7, Math.min(2.7, unmapX(pt.x)));
    const sig = Math.max(0.16, Math.min(2.05, unmapY(pt.y)));
    if (dragNode === 'P') P = { mu, sig };
    else Q = { mu, sig };
    render();
  });
  svgL.addEventListener('pointerup', () => { dragNode = null; });

  render();
}

/* ==========================================================================
   MODULE 3: BREGMAN DIVERGENCES & LEGENDRE DUALITY
   ========================================================================== */
function initModule3() {
  const svgL = document.getElementById('m3-svg-left');
  const svgR = document.getElementById('m3-svg-right');
  const genGroup = document.getElementById('m3-gens');
  const readout = document.getElementById('m3-readout');

  const GENS = {
    kl: {
      name: 'Shannon / KL',
      dom: [0.18, 3.6],
      F: x => x * Math.log(x) - x,
      dF: x => Math.log(x),
      Fs: eta => Math.exp(eta),
      dFs: eta => Math.exp(eta),
      etaDom: [-1.75, 1.35],
      p0: 0.55, q0: 2.35
    },
    sq: {
      name: 'Squared Euclidean',
      dom: [-2.4, 2.4],
      F: x => 0.5 * x * x,
      dF: x => x,
      Fs: eta => 0.5 * eta * eta,
      dFs: eta => eta,
      etaDom: [-2.4, 2.4],
      p0: -1.1, q0: 1.4
    },
    is: {
      name: 'Itakura-Saito',
      dom: [0.30, 3.6],
      F: x => -Math.log(x),
      dF: x => -1 / x,
      Fs: eta => -1 - Math.log(-eta),
      dFs: eta => -1 / eta,
      etaDom: [-3.4, -0.26],
      p0: 0.65, q0: 2.25
    },
    lse: {
      name: 'Logistic',
      dom: [-2.6, 2.6],
      F: x => Math.log(1 + Math.exp(x)),
      dF: x => 1 / (1 + Math.exp(-x)),
      Fs: eta => eta * Math.log(eta) + (1 - eta) * Math.log(1 - eta),
      dFs: eta => Math.log(eta / (1 - eta)),
      etaDom: [0.06, 0.94],
      p0: -1.35, q0: 1.15
    }
  };

  let curKey = 'kl';
  let xp = GENS.kl.p0;
  let xq = GENS.kl.q0;
  let dragWhich = null;

  function drawPanel(svg, fn, dfn, dom, a, b, labelA, labelB, ptColA, ptColB, gapColA, gapColB, axisLabel, forcedY) {
    clear(svg);
    const W = Number(svg.getAttribute('viewBox').split(' ')[2]);
    const H = 290;
    const pad = { l: 46, r: 22, t: 28, b: 38 };

    const xs = [];
    for (let i = 0; i <= 100; i++) {
      const x = dom[0] + ((dom[1] - dom[0]) * i) / 100;
      xs.push([x, fn(x)]);
    }
    const fa = fn(a), fb = fn(b), dfa = dfn(a), dfb = dfn(b);
    const tanB_at_a = fb + dfb * (a - b);
    const tanA_at_b = fa + dfa * (b - a);
    const gapA = fa - tanB_at_a;
    const gapB = fb - tanA_at_b;

    const yMin = forcedY[0], yMax = forcedY[1];
    const mx = x => pad.l + ((x - dom[0]) / (dom[1] - dom[0])) * (W - pad.l - pad.r);
    const my = y => (H - pad.b) - ((y - yMin) / (yMax - yMin)) * (H - pad.t - pad.b);

    // Subtle y-grid & numeric ticks
    const ySpan = yMax - yMin;
    const rawStep = ySpan / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const yStep = rawStep / mag < 1.5 ? mag : (rawStep / mag < 3.5 ? 2 * mag : 5 * mag);
    const yStart = Math.ceil(yMin / yStep) * yStep;
    for (let yv = yStart; yv <= yMax + 1e-9; yv += yStep) {
      const py = my(yv);
      if (py >= pad.t - 2 && py <= H - pad.b + 2) {
        el('line', { x1: pad.l, y1: py, x2: W - pad.r, y2: py, stroke: COL.grid, 'stroke-width': 0.9 }, svg);
        txt(svg, pad.l - 6, py + 3.5, Math.abs(yv) < 1e-9 ? '0' : (yStep >= 1 ? yv.toFixed(0) : yv.toFixed(1)), {
          'text-anchor': 'end', fill: COL.slate, 'font-size': 9.3
        });
      }
    }

    // Numeric x-ticks
    for (let i = 0; i <= 4; i++) {
      const xv = dom[0] + ((dom[1] - dom[0]) * i) / 4;
      const px = mx(xv);
      el('line', { x1: px, y1: H - pad.b, x2: px, y2: H - pad.b + 4, stroke: COL.axis }, svg);
      txt(svg, px, H - pad.b + 14, xv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    }

    // Axes
    el('line', { x1: pad.l, y1: H - pad.b, x2: W - pad.r, y2: H - pad.b, stroke: COL.axis }, svg);
    el('line', { x1: pad.l, y1: pad.t, x2: pad.l, y2: H - pad.b, stroke: COL.axis }, svg);
    txt(svg, (pad.l + W - pad.r) / 2, H - 6, axisLabel, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2, 'font-weight': 600 });

    // Convex bowl F / F*
    const dCurve = xs.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${mx(x).toFixed(1)} ${my(y).toFixed(1)}`).join(' ');
    el('path', { d: dCurve, fill: 'none', stroke: COL.navy, 'stroke-width': 2.6 }, svg);

    // Tangent lines
    const drawTan = (x0, y0, sl, color) => {
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const u = dom[0] + ((dom[1] - dom[0]) * i) / 60;
        const v = y0 + sl * (u - x0);
        if (v >= yMin && v <= yMax) pts.push([u, v]);
      }
      if (pts.length >= 2) {
        el('line', {
          x1: mx(pts[0][0]), y1: my(pts[0][1]),
          x2: mx(pts[pts.length - 1][0]), y2: my(pts[pts.length - 1][1]),
          stroke: color, 'stroke-width': 1.45, 'stroke-dasharray': '5,4', 'stroke-opacity': 0.85
        }, svg);
      }
    };
    drawTan(b, fb, dfb, gapColA);
    drawTan(a, fa, dfa, gapColB);

    // Vertical gap A (at x = a) with numeric label right next to the bar
    el('line', { x1: mx(a), y1: my(tanB_at_a), x2: mx(a), y2: my(fa), stroke: gapColA, 'stroke-width': 3.8, 'stroke-linecap': 'round' }, svg);
    el('circle', { cx: mx(a), cy: my(tanB_at_a), r: 3.5, fill: '#fff', stroke: gapColA, 'stroke-width': 1.8 }, svg);
    if (Math.abs(my(fa) - my(tanB_at_a)) > 10) {
      const sideA = mx(a) > (pad.l + W - pad.r) * 0.68 ? -8 : 8;
      txt(svg, mx(a) + sideA, 0.5 * (my(fa) + my(tanB_at_a)) + 3.5, gapA.toFixed(2), {
        'text-anchor': sideA < 0 ? 'end' : 'start', fill: gapColA, 'font-weight': 700, 'font-size': 10.2
      });
    }

    // Vertical gap B (at x = b) with numeric label
    el('line', { x1: mx(b), y1: my(tanA_at_b), x2: mx(b), y2: my(fb), stroke: gapColB, 'stroke-width': 3.8, 'stroke-linecap': 'round' }, svg);
    el('circle', { cx: mx(b), cy: my(tanA_at_b), r: 3.5, fill: '#fff', stroke: gapColB, 'stroke-width': 1.8 }, svg);
    if (Math.abs(my(fb) - my(tanA_at_b)) > 10) {
      const sideB = mx(b) > (pad.l + W - pad.r) * 0.68 ? -8 : 8;
      txt(svg, mx(b) + sideB, 0.5 * (my(fb) + my(tanA_at_b)) + 3.5, gapB.toFixed(2), {
        'text-anchor': sideB < 0 ? 'end' : 'start', fill: gapColB, 'font-weight': 700, 'font-size': 10.2
      });
    }

    // Points a and b (preserve point identity color across primal & dual!)
    const ca = el('circle', { cx: mx(a), cy: my(fa), r: 7, fill: ptColA, stroke: '#fff', 'stroke-width': 2, class: labelA === '$p$' ? 'drag-handle' : '' }, svg);
    if (labelA === '$p$') ca.dataset.which = 'p';
    txt(svg, mx(a), my(fa) - 12, labelA, { 'text-anchor': 'middle', fill: ptColA, 'font-weight': 700, 'font-size': 11.5 });

    const cb = el('circle', { cx: mx(b), cy: my(fb), r: 7, fill: ptColB, stroke: '#fff', 'stroke-width': 2, class: labelB === '$q$' ? 'drag-handle' : '' }, svg);
    if (labelB === '$q$') cb.dataset.which = 'q';
    txt(svg, mx(b), my(fb) - 12, labelB, { 'text-anchor': 'middle', fill: ptColB, 'font-weight': 700, 'font-size': 11.5 });

    // Top scale-match pill
    txt(svg, W - pad.r, 15, 'Matched vertical scale', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2, 'font-weight': 600 });

    return { mx, unmapX: px => dom[0] + ((px - pad.l) / (W - pad.l - pad.r)) * (dom[1] - dom[0]) };
  }

  function rawBounds(fn, dfn, dom, a, b) {
    let yMin = Infinity, yMax = -Infinity;
    for (let i = 0; i <= 80; i++) {
      const x = dom[0] + ((dom[1] - dom[0]) * i) / 80;
      const y = fn(x);
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
    const fa = fn(a), fb = fn(b), dfa = dfn(a), dfb = dfn(b);
    yMin = Math.min(yMin, fb + dfb * (a - b), fa + dfa * (b - a));
    yMax = Math.max(yMax, fa, fb);
    return [yMin, yMax];
  }

  let leftMapper = null;
  function render() {
    const g = GENS[curKey];
    const etap = g.dF(xp);
    const etaq = g.dF(xq);

    // Compute SHARED vertical span so identical numerical gaps have identical pixel heights!
    const bL = rawBounds(g.F, g.dF, g.dom, xp, xq);
    const bR = rawBounds(g.Fs, g.dFs, g.etaDom, etaq, etap);
    const span = Math.max(0.6, bL[1] - bL[0], bR[1] - bR[0]) * 1.28;
    const midL = 0.5 * (bL[0] + bL[1]);
    const midR = 0.5 * (bR[0] + bR[1]);
    const yL = [midL - 0.5 * span, midL + 0.5 * span];
    const yR = [midR - 0.5 * span, midR + 0.5 * span];

    // Left: p = Navy, q = Teal; Forward gap at p = Red, Reverse gap at q = Amber
    leftMapper = drawPanel(svgL, g.F, g.dF, g.dom, xp, xq, '$p$', '$q$', COL.navy, COL.teal, COL.red, COL.amber, `Primal coordinate $x$ (${g.name})`, yL);
    // Right: η_q = Teal (same point q!), η_p = Navy (same point p!); Gap at η_q = Red (matches B_F(p||q)!), Gap at η_p = Amber
    drawPanel(svgR, g.Fs, g.dFs, g.etaDom, etaq, etap, '$\\eta_q$', '$\\eta_p$', COL.teal, COL.navy, COL.red, COL.amber, 'Dual slope $\\eta = F\'(x)$', yR);

    const bPQ = g.F(xp) - g.F(xq) - g.dF(xq) * (xp - xq);
    const bQP = g.F(xq) - g.F(xp) - g.dF(xp) * (xq - xp);
    const bDual = g.Fs(etaq) - g.Fs(etap) - g.dFs(etap) * (etaq - etap);
    const asym = Math.abs(bPQ - bQP);

    makeChips(readout, [
      { k: 'Forward $B_F(p \\| q)$', v: bPQ.toFixed(4), cls: 'red' },
      { k: 'Reverse $B_F(q \\| p)$', v: bQP.toFixed(4), cls: 'amber' },
      { k: 'Dual $B_{F^*}(\\eta_q \\| \\eta_p)$', v: bDual.toFixed(4), cls: 'red' },
      { k: 'Duality error $|\\text{primal} - \\text{dual}|$', v: Math.abs(bPQ - bDual).toExponential(1), cls: 'teal' },
      { k: 'Asymmetry $|\\text{fwd} - \\text{rev}|$', v: asym < 1e-12 ? '0 (symmetric)' : asym.toFixed(4) }
    ]);
  }

  genGroup.addEventListener('click', e => {
    const btn = e.target.closest('button[data-gen]');
    if (!btn) return;
    genGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    curKey = btn.dataset.gen;
    xp = GENS[curKey].p0;
    xq = GENS[curKey].q0;
    render();
  });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.which) {
      dragWhich = e.target.dataset.which;
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    if (!dragWhich || !leftMapper) return;
    const g = GENS[curKey];
    const pt = svgPoint(svgL, e);
    const padDom = (g.dom[1] - g.dom[0]) * 0.04;
    const x = Math.max(g.dom[0] + padDom, Math.min(g.dom[1] - padDom, leftMapper.unmapX(pt.x)));
    if (dragWhich === 'p') xp = x;
    else xq = x;
    render();
  });
  svgL.addEventListener('pointerup', () => { dragWhich = null; });

  render();
}

/* ==========================================================================
   MODULE 4: GAUSSIANS AS BREGMAN POINTS, GL(2) SHEAR & GEOMETRIC SMOOTHING
   ========================================================================== */
function initModule4() {
  const svgL = document.getElementById('m4-svg-left');
  const svgR = document.getElementById('m4-svg-right');
  const sSl = document.getElementById('m4-shear');
  const gSl = document.getElementById('m4-gamma');
  const sVal = document.getElementById('m4-shear-val');
  const gVal = document.getElementById('m4-gamma-val');
  const modeGroup = document.getElementById('m4-mode');
  const readout = document.getElementById('m4-readout');

  let shear = 0.85;
  let gamma = 0.12;
  let mode = 'pooled';

  // Two distinct 2D pianist-style Gaussian clouds (nearly degenerate raw covs to show smoothing!)
  const base1 = { mu: [-0.85, -0.35], S: [[0.52, -0.36], [-0.36, 0.30]] };
  const base2 = { mu: [0.85, 0.35], S: [[0.24, 0.19], [0.19, 0.44]] };
  const Sbar0 = [[0.85, 0.18], [0.18, 0.45]];

  const matMul = (A, B) => [
    [A[0][0]*B[0][0] + A[0][1]*B[1][0], A[0][0]*B[0][1] + A[0][1]*B[1][1]],
    [A[1][0]*B[0][0] + A[1][1]*B[1][0], A[1][0]*B[0][1] + A[1][1]*B[1][1]]
  ];
  const matT = A => [[A[0][0], A[1][0]], [A[0][1], A[1][1]]];
  const mv = (A, v) => [A[0][0]*v[0] + A[0][1]*v[1], A[1][0]*v[0] + A[1][1]*v[1]];
  const det2 = S => S[0][0]*S[1][1] - S[0][1]*S[1][0];
  const inv2 = S => { const d = det2(S); return [[S[1][1]/d, -S[0][1]/d], [-S[1][0]/d, S[0][0]/d]]; };
  const tr2 = S => S[0][0] + S[1][1];

  function kl2D(m1, S1, m2, S2) {
    const iS2 = inv2(S2);
    const dm = [m2[0] - m1[0], m2[1] - m1[1]];
    const quad = dm[0]*(iS2[0][0]*dm[0] + iS2[0][1]*dm[1]) + dm[1]*(iS2[1][0]*dm[0] + iS2[1][1]*dm[1]);
    return 0.5 * (tr2(matMul(iS2, S1)) + quad - 2 + Math.log(det2(S2) / det2(S1)));
  }

  function applyPipeline(s, gam, mMode) {
    const A = [[1, s], [0, 1]];
    const AT = matT(A);
    const m1 = mv(A, base1.mu), m2 = mv(A, base2.mu);
    const raw1 = matMul(matMul(A, base1.S), AT);
    const raw2 = matMul(matMul(A, base2.S), AT);
    const anchor = mMode === 'pooled'
      ? matMul(matMul(A, Sbar0), AT)
      : [[1, 0], [0, 1]];
    const reg = S => [
      [(1 - gam)*S[0][0] + gam*anchor[0][0], (1 - gam)*S[0][1] + gam*anchor[0][1]],
      [(1 - gam)*S[1][0] + gam*anchor[1][0], (1 - gam)*S[1][1] + gam*anchor[1][1]]
    ];
    const S1 = reg(raw1), S2 = reg(raw2);
    const kl = 0.5 * (kl2D(m1, S1, m2, S2) + kl2D(m2, S2, m1, S1));
    const euc = Math.hypot(m1[0] - m2[0], m1[1] - m2[1]);
    // Bregman agglomerative merge cost (equal cluster sizes n1 = n2 = 1): KL(1||m) + KL(2||m)
    const mm = [0.5*(m1[0]+m2[0]), 0.5*(m1[1]+m2[1])];
    const d1 = [m1[0]-mm[0], m1[1]-mm[1]], d2 = [m2[0]-mm[0], m2[1]-mm[1]];
    const Sm = [
      [0.5*(S1[0][0]+S2[0][0]+d1[0]*d1[0]+d2[0]*d2[0]), 0.5*(S1[0][1]+S2[0][1]+d1[0]*d1[1]+d2[0]*d2[1])],
      [0.5*(S1[1][0]+S2[1][0]+d1[1]*d1[0]+d2[1]*d2[0]), 0.5*(S1[1][1]+S2[1][1]+d1[1]*d1[1]+d2[1]*d2[1])]
    ];
    const mergeCost = kl2D(m1, S1, mm, Sm) + kl2D(m2, S2, mm, Sm);
    return { m1, S1, m2, S2, anchor, kl, euc, mergeCost };
  }

  function eig2(S) {
    const t = S[0][0] + S[1][1];
    const d = Math.sqrt(Math.max(0, (S[0][0] - S[1][1]) ** 2 + 4 * S[0][1] * S[1][0]));
    const l1 = 0.5 * (t + d), l2 = Math.max(1e-5, 0.5 * (t - d));
    const ang = 0.5 * Math.atan2(2 * S[0][1], S[0][0] - S[1][1]) * (180 / Math.PI);
    return { l1, l2, ang };
  }

  function render() {
    sVal.textContent = (shear >= 0 ? '+' : '') + shear.toFixed(2);
    gVal.textContent = gamma.toFixed(2);

    const refPool = applyPipeline(0, gamma, 'pooled');
    const refIso = applyPipeline(0, gamma, 'iso');
    const nowPool = applyPipeline(shear, gamma, 'pooled');
    const nowIso = applyPipeline(shear, gamma, 'iso');
    const ref0 = mode === 'pooled' ? refPool : refIso;
    const now = mode === 'pooled' ? nowPool : nowIso;

    // --- LEFT: Sheared 2D Gaussian space ---
    clear(svgL);
    const cx = 215, cy = 134, sc = 64;
    const mx = x => cx + x * sc, my = y => cy - y * sc;

    // Sheared coordinate grid lines so user sees the linear transformation physically
    for (let g = -3; g <= 3; g++) {
      el('line', { x1: mx(g - 3*shear), y1: my(-3), x2: mx(g + 3*shear), y2: my(3), stroke: COL.grid, 'stroke-width': 1 }, svgL);
      el('line', { x1: 28, y1: my(g), x2: 416, y2: my(g), stroke: COL.grid, 'stroke-width': 1 }, svgL);
    }
    el('line', { x1: 28, y1: cy, x2: 416, y2: cy, stroke: COL.axis }, svgL);
    el('line', { x1: cx, y1: 12, x2: cx, y2: 248, stroke: COL.axis }, svgL);
    txt(svgL, 414, cy - 6, 'Shoulder Angle $y_1$', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.6, 'font-weight': 600 });
    txt(svgL, 14, 130, 'Wrist Height $y_2$', { transform: 'rotate(-90 14 130)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6, 'font-weight': 600 });

    const drawEll = (m, S, color, fillOp, dash = null, label = '', lblDy = 0) => {
      const e = eig2(S);
      const rx = Math.sqrt(e.l1) * sc * 1.12;
      const ry = Math.sqrt(e.l2) * sc * 1.12;
      const ell = el('ellipse', {
        cx: mx(m[0]), cy: my(m[1]), rx, ry,
        transform: `rotate(${(-e.ang).toFixed(1)} ${mx(m[0]).toFixed(1)} ${my(m[1]).toFixed(1)})`,
        fill: color, 'fill-opacity': fillOp, stroke: color, 'stroke-width': dash ? 1.5 : 2.3
      }, svgL);
      if (dash) ell.setAttribute('stroke-dasharray', dash);
      if (!dash) el('circle', { cx: mx(m[0]), cy: my(m[1]), r: 3.5, fill: color }, svgL);
      if (label) {
        const rad = e.ang * Math.PI / 180;
        const yExtent = Math.hypot(rx * Math.sin(rad), ry * Math.cos(rad));
        txt(svgL, mx(m[0]), my(m[1]) - yExtent - 8 + lblDy, label, { 'text-anchor': 'middle', fill: color, 'font-weight': 700, 'font-size': 11 });
      }
    };

    drawEll([0, 0], now.anchor, COL.slate, 0.05, '4,3', '');
    drawEll(now.m1, now.S1, COL.navy, 0.16, null, '$P_1$');
    drawEll(now.m2, now.S2, COL.teal, 0.16, null, '$P_2$');
    txt(svgL, 218, 267, mode === 'pooled' ? 'Dashed: pooled anchor $\\bar{\\Sigma}$ (shears identically with data)' : 'Dashed: isotropic anchor $I$ (fixed circle; breaks $\\mathrm{GL}(2)$)', {
      'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8, 'font-weight': 600
    });

    // --- RIGHT: ALL 3 Drift curves simultaneously across shear s in [-1.5, 1.5] ---
    clear(svgR);
    const pr = { l: 48, r: 18, t: 32, b: 40 };
    const rX = s => pr.l + ((s + 1.5) / 3.0) * (430 - pr.l - pr.r);
    const rY = pct => (275 - pr.b) - (Math.min(pct, 85) / 85) * (275 - pr.t - pr.b);

    for (let p = 0; p <= 80; p += 20) {
      el('line', { x1: pr.l, y1: rY(p), x2: 430 - pr.r, y2: rY(p), stroke: COL.grid }, svgR);
      txt(svgR, pr.l - 6, rY(p) + 3.5, `${p}%`, { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.8 });
    }
    [-1.5, -0.75, 0, 0.75, 1.5].forEach(sv => {
      el('line', { x1: rX(sv), y1: 275 - pr.b, x2: rX(sv), y2: 275 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, rX(sv), 275 - pr.b + 14, sv === 0 ? '0' : (sv > 0 ? `+${sv}` : `${sv}`), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.3 });
    });
    el('line', { x1: pr.l, y1: 275 - pr.b, x2: 430 - pr.r, y2: 275 - pr.b, stroke: COL.axis }, svgR);
    el('line', { x1: rX(0), y1: pr.t, x2: rX(0), y2: 275 - pr.b, stroke: COL.grid, 'stroke-dasharray': '3,3' }, svgR);
    txt(svgR, (pr.l + 430 - pr.r) / 2, 269, 'Coordinate shear $s$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0, 'font-weight': 600 });
    txt(svgR, 14, 138, 'Relative drift (%)', { transform: 'rotate(-90 14 138)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2, 'font-weight': 600 });

    let dPool = '', dIso = '', dEuc = '';
    for (let i = 0; i <= 60; i++) {
      const s = -1.5 + (3.0 * i) / 60;
      const vp = applyPipeline(s, gamma, 'pooled');
      const vi = applyPipeline(s, gamma, 'iso');
      const pPct = Math.abs(vp.kl - refPool.kl) / refPool.kl * 100;
      const iPct = Math.abs(vi.kl - refIso.kl) / refIso.kl * 100;
      const ePct = Math.abs(vp.euc - refPool.euc) / refPool.euc * 100;
      dPool += (i === 0 ? 'M ' : 'L ') + `${rX(s).toFixed(1)} ${rY(pPct).toFixed(1)} `;
      dIso += (i === 0 ? 'M ' : 'L ') + `${rX(s).toFixed(1)} ${rY(iPct).toFixed(1)} `;
      dEuc += (i === 0 ? 'M ' : 'L ') + `${rX(s).toFixed(1)} ${rY(ePct).toFixed(1)} `;
    }
    el('path', { d: dEuc, fill: 'none', stroke: COL.slate, 'stroke-width': 2.0, 'stroke-dasharray': '5,4' }, svgR);
    el('path', { d: dIso, fill: 'none', stroke: COL.amber, 'stroke-width': mode === 'iso' ? 3.0 : 2.0, 'stroke-opacity': mode === 'iso' ? 1 : 0.72 }, svgR);
    el('path', { d: dPool, fill: 'none', stroke: COL.teal, 'stroke-width': mode === 'pooled' ? 3.2 : 2.2, 'stroke-opacity': mode === 'pooled' ? 1 : 0.8 }, svgR);

    // Current shear marker across all 3 curves
    const curPoolPct = Math.abs(nowPool.kl - refPool.kl) / refPool.kl * 100;
    const curIsoPct = Math.abs(nowIso.kl - refIso.kl) / refIso.kl * 100;
    const curEuPct = Math.abs(now.euc - ref0.euc) / ref0.euc * 100;
    const curKLPct = mode === 'pooled' ? curPoolPct : curIsoPct;
    el('line', { x1: rX(shear), y1: pr.t, x2: rX(shear), y2: 275 - pr.b, stroke: COL.red, 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }, svgR);
    el('circle', { cx: rX(shear), cy: rY(curEuPct), r: 4.2, fill: COL.slate, stroke: '#fff', 'stroke-width': 1.4 }, svgR);
    el('circle', { cx: rX(shear), cy: rY(curIsoPct), r: mode === 'iso' ? 5.6 : 4.2, fill: COL.amber, stroke: '#fff', 'stroke-width': 1.5 }, svgR);
    el('circle', { cx: rX(shear), cy: rY(curPoolPct), r: mode === 'pooled' ? 5.6 : 4.4, fill: COL.teal, stroke: '#fff', 'stroke-width': 1.6 }, svgR);

    // Compact 3-item KaTeX legend
    el('line', { x1: 48, y1: 15, x2: 64, y2: 15, stroke: COL.teal, 'stroke-width': 3 }, svgR);
    txt(svgR, 68, 18, 'Pooled $\\bar{\\Sigma}$ ($0\\%$)', { 'text-anchor': 'start', fill: COL.teal, 'font-size': 9.6, 'font-weight': 700 });
    el('line', { x1: 162, y1: 15, x2: 178, y2: 15, stroke: COL.amber, 'stroke-width': 2.5 }, svgR);
    txt(svgR, 182, 18, 'Isotropic $\\gamma I$', { 'text-anchor': 'start', fill: COL.amber, 'font-size': 9.6, 'font-weight': 700 });
    el('line', { x1: 266, y1: 15, x2: 282, y2: 15, stroke: COL.slate, 'stroke-width': 2, 'stroke-dasharray': '4,3' }, svgR);
    txt(svgR, 286, 18, 'Euclidean $\\|\\mu_1 - \\mu_2\\|$', { 'text-anchor': 'start', fill: COL.slate, 'font-size': 9.6, 'font-weight': 600 });

    const lamMin = Math.min(eig2(now.S1).l2, eig2(now.S2).l2);
    makeChips(readout, [
      { k: 'Pooled $\\bar{\\Sigma}$ drift', v: curPoolPct < 1e-9 ? '0.000% (exact)' : `${curPoolPct.toFixed(1)}%`, cls: 'teal' },
      { k: 'Isotropic $\\gamma I$ drift', v: `${curIsoPct.toFixed(1)}%`, cls: 'amber' },
      { k: 'Euclidean drift', v: `${curEuPct.toFixed(1)}%`, cls: 'red' },
      { k: 'Merge cost $\\Delta_{F^*}$', v: `${now.mergeCost.toFixed(3)} nats` },
      { k: 'Min eig $\\lambda_{\\min}(\\Sigma)$', v: `${lamMin.toFixed(3)} > 0` }
    ]);
  }

  sSl.addEventListener('input', () => { shear = Number(sSl.value) / 100; render(); });
  gSl.addEventListener('input', () => { gamma = Number(gSl.value) / 100; render(); });
  modeGroup.addEventListener('click', e => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    modeGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    mode = btn.dataset.mode;
    render();
  });

  render();
}

/* ==========================================================================
   MODULE 5: EXACT 2D POWER DIAGRAMS (LAGUERRE) & PARABOLOID LIFTING
   ========================================================================== */
function initModule5() {
  const svgL = document.getElementById('m5-svg-left');
  const svgR = document.getElementById('m5-svg-right');
  const wWrap = document.getElementById('m5-weights');
  const presets = document.getElementById('m5-presets');
  const readout = document.getElementById('m5-readout');

  const SITE_META = [
    { id: 0, name: '$C_1$', tag: 'Expansive', color: '#9E2A2B', rx: 28, ry: 17, rot: -18 },
    { id: 1, name: '$C_2$', tag: 'Balanced', color: '#B8651B', rx: 22, ry: 18, rot: 12 },
    { id: 2, name: '$C_3$', tag: 'Quiet-Trunk', color: '#1D6F6B', rx: 17, ry: 13, rot: -10 },
    { id: 3, name: '$C_4$', tag: 'High-Whip', color: '#1B365D', rx: 24, ry: 13, rot: 28 }
  ];

  // Default to Bayes Prior Shift so shifted Power walls vs dashed Voronoi are visible immediately!
  let sites = [
    { x: -1.15, y: 0.45, w: -0.35 },
    { x: -0.25, y: -0.35, w: 0.72 },
    { x: 0.55, y: 0.35, w: 0.20 },
    { x: 1.25, y: -0.30, w: -0.15 }
  ];
  let dragIdx = -1;
  let hoverPt = null;

  // Build weight slider cards
  wWrap.innerHTML = SITE_META.map((m, i) => `
    <div class="w-card">
      <div class="w-card-top">
        <span style="color:${m.color}">${m.name} ${m.tag} $w_${i+1}$</span>
        <span id="m5-wv-${i}" class="lab-val" style="min-width:42px">${(sites[i].w >= 0 ? '+' : '') + sites[i].w.toFixed(2)}</span>
      </div>
      <input id="m5-ws-${i}" type="range" min="-260" max="200" value="${Math.round(sites[i].w * 100)}" style="accent-color:${m.color}" />
    </div>
  `).join('');

  SITE_META.forEach((_, i) => {
    const sl = document.getElementById(`m5-ws-${i}`);
    sl.addEventListener('input', () => {
      sites[i].w = Number(sl.value) / 100;
      render();
    });
  });

  // Exact Sutherland-Hodgman half-plane clipping for a convex polygon
  // Keep points satisfying a*x + b*y <= rhs
  function clipPoly(poly, a, b, rhs) {
    if (poly.length === 0) return [];
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const P = poly[i];
      const Q = poly[(i + 1) % poly.length];
      const vP = a * P[0] + b * P[1] - rhs;
      const vQ = a * Q[0] + b * Q[1] - rhs;
      const inP = vP <= 1e-9;
      const inQ = vQ <= 1e-9;
      if (inP && inQ) {
        out.push(Q);
      } else if (inP && !inQ) {
        const t = vP / (vP - vQ);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
      } else if (!inP && inQ) {
        const t = vP / (vP - vQ);
        out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
        out.push(Q);
      }
    }
    return out;
  }

  function computeCells(useWeights) {
    const box = [[-2.0, -1.35], [2.0, -1.35], [2.0, 1.35], [-2.0, 1.35]];
    return sites.map((si, i) => {
      let poly = box.slice();
      const wi = useWeights ? si.w : 0;
      const ci2 = si.x * si.x + si.y * si.y;
      for (let j = 0; j < sites.length; j++) {
        if (i === j) continue;
        const sj = sites[j];
        const wj = useWeights ? sj.w : 0;
        const cj2 = sj.x * sj.x + sj.y * sj.y;
        // ||x - ci||^2 - wi <= ||x - cj||^2 - wj  <=>  2(cj - ci)·x <= (cj^2 - wj) - (ci^2 - wi)
        poly = clipPoly(poly, 2 * (sj.x - si.x), 2 * (sj.y - si.y), (cj2 - wj) - (ci2 - wi));
      }
      return poly;
    });
  }

  function polyArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      a += x1 * y2 - x2 * y1;
    }
    return Math.abs(a) * 0.5;
  }

  const padL = { l: 16, r: 16, t: 16, b: 28 };
  const mapLX = x => padL.l + ((x + 2.0) / 4.0) * (430 - padL.l - padL.r);
  const unmapLX = px => ((px - padL.l) / (430 - padL.l - padL.r)) * 4.0 - 2.0;
  const mapLY = y => (300 - padL.b) - ((y + 1.35) / 2.7) * (300 - padL.t - padL.b);
  const unmapLY = py => ((300 - padL.b - py) / (300 - padL.t - padL.b)) * 2.7 - 1.35;

  function render() {
    sites.forEach((s, i) => {
      document.getElementById(`m5-wv-${i}`).textContent = (s.w >= 0 ? '+' : '') + s.w.toFixed(2);
      document.getElementById(`m5-ws-${i}`).value = Math.round(s.w * 100);
    });

    const pCells = computeCells(true);
    const vCells = computeCells(false);

    // --- LEFT: Exact 2D Power Diagram ---
    clear(svgL);
    // Border box
    el('rect', { x: padL.l, y: padL.t, width: 430 - padL.l - padL.r, height: 300 - padL.t - padL.b, fill: '#fff', stroke: '#d6dde6', rx: 4 }, svgL);

    // Power cells (filled convex polygons!)
    pCells.forEach((poly, i) => {
      if (poly.length < 3) return;
      const pts = poly.map(([x, y]) => `${mapLX(x).toFixed(1)},${mapLY(y).toFixed(1)}`).join(' ');
      el('polygon', {
        points: pts,
        fill: SITE_META[i].color, 'fill-opacity': 0.14,
        stroke: SITE_META[i].color, 'stroke-width': 2.2
      }, svgL);
    });

    // Unweighted Voronoi dashed comparison lines
    vCells.forEach(poly => {
      if (poly.length < 3) return;
      const pts = poly.map(([x, y]) => `${mapLX(x).toFixed(1)},${mapLY(y).toFixed(1)}`).join(' ');
      el('polygon', { points: pts, fill: 'none', stroke: '#94a3b8', 'stroke-width': 1.0, 'stroke-dasharray': '4,3' }, svgL);
    });

    // Horizontal 1D slice line y = 0 (linked to Right Panel!)
    el('line', { x1: padL.l, y1: mapLY(0), x2: 430 - padL.r, y2: mapLY(0), stroke: COL.navy, 'stroke-width': 1.1, 'stroke-dasharray': '2,3', 'stroke-opacity': 0.55 }, svgL);
    txt(svgL, padL.l + 8, mapLY(0) - 8, '1D slice $y = 0 \\to$', {
      'text-anchor': 'start', fill: COL.navy, 'font-size': 9.4, 'font-weight': 700, 'paint-order': 'stroke'
    });

    // Power circles (for positive weights) + draggable sites
    let hiddenCount = 0;
    let outsideCount = 0;
    sites.forEach((s, i) => {
      const m = SITE_META[i];
      const empty = polyArea(pCells[i]) < 1e-4;
      if (empty) hiddenCount++;
      // Check if site lies outside its own cell
      const myPow = -s.w;
      const minOther = Math.min(...sites.map((o, j) => j === i ? Infinity : (s.x - o.x)**2 + (s.y - o.y)**2 - o.w));
      if (!empty && minOther < myPow - 1e-6) outsideCount++;

      // Ghost archetype covariance ellipse so cells connect visually to pianist clouds
      el('ellipse', {
        cx: mapLX(s.x), cy: mapLY(s.y), rx: m.rx, ry: m.ry,
        transform: `rotate(${m.rot} ${mapLX(s.x).toFixed(1)} ${mapLY(s.y).toFixed(1)})`,
        fill: m.color, 'fill-opacity': empty ? 0.03 : 0.08,
        stroke: m.color, 'stroke-width': 1.0, 'stroke-opacity': 0.38
      }, svgL);

      if (s.w > 0.04) {
        const rPx = Math.sqrt(s.w) * ((430 - padL.l - padL.r) / 4.0);
        el('circle', { cx: mapLX(s.x), cy: mapLY(s.y), r: rPx, fill: 'none', stroke: m.color, 'stroke-width': 1.1, 'stroke-opacity': 0.4, 'stroke-dasharray': '2,2' }, svgL);
      }
      const h = el('circle', {
        cx: mapLX(s.x), cy: mapLY(s.y), r: 7.2,
        fill: empty ? '#fff' : m.color,
        stroke: empty ? m.color : '#fff',
        'stroke-width': 2.2,
        class: 'drag-handle'
      }, svgL);
      h.dataset.idx = i;
      txt(svgL, mapLX(s.x), mapLY(s.y) - 11, empty ? `${m.name} (empty)` : m.name, {
        'text-anchor': 'middle', fill: m.color, 'font-weight': 700, 'font-size': 11
      });
    });

    // Hover probe marker
    let probeStr = 'Hover 2D diagram to inspect $d_{\\mathrm{pow}}$';
    if (hoverPt) {
      const dists = sites.map((s, i) => ({ i, d: (hoverPt.x - s.x)**2 + (hoverPt.y - s.y)**2 - s.w }));
      dists.sort((a, b) => a.d - b.d);
      const win = dists[0];
      el('circle', { cx: mapLX(hoverPt.x), cy: mapLY(hoverPt.y), r: 4, fill: SITE_META[win.i].color, stroke: '#fff', 'stroke-width': 1.5 }, svgL);
      probeStr = `Winner: ${SITE_META[win.i].name} ($d_{\\mathrm{pow}} = ${win.d.toFixed(2)}$)`;
    }
    txt(svgL, 215, 293, 'Query $\\mathbf{q}$: flat in $\\eta_P$ for $D_{\\mathrm{KL}}(P\\|C_i)$ · flat in $\\theta_P$ for $D_{\\mathrm{KL}}(C_i\\|P)$', {
      'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.1, 'font-weight': 600
    });

    // --- RIGHT: 1D Paraboloid Lifting z = x^2 along slice y = 0 ---
    clear(svgR);
    const pr = { l: 42, r: 16, t: 28, b: 42 };
    const rX = x => pr.l + ((x + 2.0) / 4.0) * (430 - pr.l - pr.r);
    const rY = z => (300 - pr.b) - ((z + 2.2) / 6.6) * (300 - pr.t - pr.b);

    // Subtle z-grid & numeric ticks
    [-2, 0, 2, 4].forEach(zv => {
      el('line', { x1: pr.l, y1: rY(zv), x2: 430 - pr.r, y2: rY(zv), stroke: COL.grid, 'stroke-width': 0.9 }, svgR);
      txt(svgR, pr.l - 6, rY(zv) + 3.5, `${zv}`, { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2 });
    });
    [-2, -1, 0, 1, 2].forEach(xv => {
      el('line', { x1: rX(xv), y1: 300 - pr.b, x2: rX(xv), y2: 300 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, rX(xv), 300 - pr.b + 14, `${xv}`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });
    el('line', { x1: pr.l, y1: 300 - pr.b, x2: 430 - pr.r, y2: 300 - pr.b, stroke: COL.axis }, svgR);
    el('line', { x1: pr.l, y1: pr.t, x2: pr.l, y2: 300 - pr.b, stroke: COL.axis }, svgR);
    txt(svgR, (pr.l + 430 - pr.r) / 2, 294, 'Slice coordinate $x$ (at $y = 0$)', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0, 'font-weight': 600 });
    txt(svgR, 14, 145, 'Lifted height $z$', { transform: 'rotate(-90 14 145)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0, 'font-weight': 600 });

    // Paraboloid z = x^2
    let dPar = '';
    for (let i = 0; i <= 80; i++) {
      const x = -2 + (4 * i) / 80;
      dPar += (i === 0 ? 'M ' : 'L ') + `${rX(x).toFixed(1)} ${rY(x * x).toFixed(1)} `;
    }
    el('path', { d: dPar, fill: 'none', stroke: '#94a3b8', 'stroke-width': 2.0 }, svgR);
    txt(svgR, rX(0), rY(3.45), 'paraboloid $z = x^2$', { 'text-anchor': 'middle', fill: '#64748b', 'font-size': 9.6, 'font-weight': 700 });
    txt(svgR, 430 - pr.r, 15, '$H_i(x,0) = 2s_{ix}x - s_{ix}^2 + (w_i - s_{iy}^2)$', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2, 'font-weight': 600 });

    // Lifted affine hyperplanes H_i(x, 0) = 2*c_ix*x - (c_ix^2 + c_iy^2) + w_i
    const Hval = (s, x) => 2 * s.x * x - (s.x * s.x + s.y * s.y) + s.w;
    sites.forEach((s, i) => {
      const pts = [];
      for (let k = 0; k <= 60; k++) {
        const x = -2 + (4 * k) / 60;
        const z = Hval(s, x);
        if (z >= -2.2 && z <= 4.4) pts.push([x, z]);
      }
      if (pts.length >= 2) {
        el('line', {
          x1: rX(pts[0][0]), y1: rY(pts[0][1]),
          x2: rX(pts[pts.length - 1][0]), y2: rY(pts[pts.length - 1][1]),
          stroke: SITE_META[i].color, 'stroke-width': 1.3, 'stroke-opacity': 0.45, 'stroke-dasharray': '4,3'
        }, svgR);
      }
    });

    // Upper envelope (piecewise linear) + vertical drop segments onto x-axis
    const N = 160;
    let prevW = -1;
    for (let k = 0; k < N; k++) {
      const x0 = -2 + (4 * k) / N;
      const x1 = -2 + (4 * (k + 1)) / N;
      const xm = 0.5 * (x0 + x1);
      let bestI = 0, bestV = -Infinity;
      sites.forEach((s, i) => {
        const v = Hval(s, xm);
        if (v > bestV) { bestV = v; bestI = i; }
      });
      const z0 = Hval(sites[bestI], x0), z1 = Hval(sites[bestI], x1);
      if (z0 >= -2.2 && z0 <= 4.4 && z1 >= -2.2 && z1 <= 4.4) {
        el('line', { x1: rX(x0), y1: rY(z0), x2: rX(x1), y2: rY(z1), stroke: SITE_META[bestI].color, 'stroke-width': 3.2, 'stroke-linecap': 'round' }, svgR);
      }
      // Color bar on x-axis showing exact 1D Power cell projection
      el('line', { x1: rX(x0), y1: 300 - pr.b, x2: rX(x1), y2: 300 - pr.b, stroke: SITE_META[bestI].color, 'stroke-width': 5 }, svgR);
      if (prevW !== -1 && prevW !== bestI && z0 >= -2.2 && z0 <= 4.4) {
        el('line', { x1: rX(x0), y1: rY(z0), x2: rX(x0), y2: 300 - pr.b, stroke: COL.navy, 'stroke-width': 1.1, 'stroke-dasharray': '2,2' }, svgR);
      }
      prevW = bestI;
    }

    // Echo Module 4 vertical gap at hoverPt.x along the y=0 slice
    if (hoverPt) {
      const hx = hoverPt.x;
      let bestI = 0, bestV = -Infinity;
      sites.forEach((s, i) => { const v = Hval(s, hx); if (v > bestV) { bestV = v; bestI = i; } });
      const zPar = hx * hx;
      if (bestV >= -2.2 && bestV <= 4.4 && zPar <= 4.4) {
        el('line', { x1: rX(hx), y1: rY(zPar), x2: rX(hx), y2: rY(bestV), stroke: SITE_META[bestI].color, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, svgR);
        el('circle', { cx: rX(hx), cy: rY(zPar), r: 3.5, fill: '#fff', stroke: SITE_META[bestI].color, 'stroke-width': 1.8 }, svgR);
        el('circle', { cx: rX(hx), cy: rY(bestV), r: 3.5, fill: SITE_META[bestI].color, stroke: '#fff', 'stroke-width': 1.5 }, svgR);
      }
    }

    makeChips(readout, [
      { k: 'Active cells', v: `${4 - hiddenCount} / 4`, cls: hiddenCount > 0 ? 'red' : 'teal' },
      { k: 'Hidden / empty cells', v: `${hiddenCount}`, cls: hiddenCount > 0 ? 'red' : '' },
      { k: 'Site outside own cell', v: `${outsideCount}`, cls: outsideCount > 0 ? 'amber' : '' },
      { k: 'Hover probe', v: probeStr }
    ]);
  }

  presets.addEventListener('click', e => {
    const btn = e.target.closest('button[data-preset]');
    if (!btn) return;
    presets.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const p = btn.dataset.preset;
    if (p === 'voronoi') {
      sites[0].w = 0; sites[1].w = 0; sites[2].w = 0; sites[3].w = 0;
    } else if (p === 'bayes') {
      sites[0].w = -0.35; sites[1].w = 0.72; sites[2].w = 0.20; sites[3].w = -0.15;
    } else {
      // Truly swallows c2 completely across the entire 2D box!
      sites[0].w = 0.95; sites[1].w = -2.35; sites[2].w = 0.95; sites[3].w = 0.35;
    }
    render();
  });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.idx !== undefined) {
      dragIdx = Number(e.target.dataset.idx);
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    const pt = svgPoint(svgL, e);
    const x = Math.max(-1.85, Math.min(1.85, unmapLX(pt.x)));
    const y = Math.max(-1.20, Math.min(1.20, unmapLY(pt.y)));
    if (dragIdx >= 0) {
      sites[dragIdx].x = x;
      sites[dragIdx].y = y;
      hoverPt = null;
      render();
    } else if (pt.x >= padL.l && pt.x <= 430 - padL.r && pt.y >= padL.t && pt.y <= 300 - padL.b) {
      hoverPt = { x, y };
      render();
    }
  });
  svgL.addEventListener('pointerup', () => { dragIdx = -1; });
  svgL.addEventListener('pointerleave', () => { hoverPt = null; dragIdx = -1; render(); });

  render();
}

/* ==========================================================================
   MODULE 7: BREGMAN POWER LIFTING — STANDALONE OT (7A) & MINIMAX MEB (7B)
   ========================================================================== */
function initModule6() {
  const otSvgL = document.getElementById('m6-ot-svg-left');
  const otSvgR = document.getElementById('m6-ot-svg-right');
  const dirGroup = document.getElementById('m6-dir-group');
  const spaceGroup = document.getElementById('m6-space-group');
  const otLTitle = document.getElementById('m6-ot-l-title');
  const otLSub = document.getElementById('m6-ot-l-sub');
  const otReadout = document.getElementById('m6-ot-readout');

  const mebSvgL = document.getElementById('m6-meb-svg-left');
  const mebSvgR = document.getElementById('m6-meb-svg-right');
  const mebReadout = document.getElementById('m6-meb-readout');

  let dir = 'fwd';
  let otSpace = 'param'; // 'param' = (mu, sigma), 'lifted' = dual (eta_i <-> theta_j)

  const toTheta = g => [g.mu / (g.sig * g.sig), -0.5 / (g.sig * g.sig)];
  const toEta = g => [g.mu, g.mu * g.mu + g.sig * g.sig];
  const etToG = et => ({ mu: et[0], sig: Math.sqrt(Math.max(1e-6, et[1] - et[0] * et[0])) });
  const Ftheta = th => -(th[0] * th[0]) / (4 * th[1]) - 0.5 * Math.log(-2 * th[1]);
  const Fstar = et => -0.5 * (1 + Math.log(Math.max(1e-8, et[1] - et[0] * et[0])));
  const kl1D = (p, q) => Math.log(q.sig / p.sig) + (p.sig * p.sig + (p.mu - q.mu) ** 2) / (2 * q.sig * q.sig) - 0.5;

  const cohortA = [
    { name: '$A_1$', raw: 'A_1', mu: -1.35, sig: 0.95 },
    { name: '$A_2$', raw: 'A_2', mu: -0.70, sig: 1.15 },
    { name: '$A_3$', raw: 'A_3', mu: -0.25, sig: 0.85 },
    { name: '$A_4$', raw: 'A_4', mu: -1.05, sig: 0.72 }
  ];
  const cohortB = [
    { name: '$B_1$', raw: 'B_1', mu: 0.55, sig: 0.42 },
    { name: '$B_2$', raw: 'B_2', mu: 1.05, sig: 0.48 },
    { name: '$B_3$', raw: 'B_3', mu: 1.45, sig: 0.38 },
    { name: '$B_4$', raw: 'B_4', mu: 0.85, sig: 0.55 }
  ];

  const mebPts = [
    { name: '$p_1$', mu: -0.95, sig: 0.65 },
    { name: '$p_2$', mu: -0.35, sig: 1.05 },
    { name: '$p_3$', mu: 0.45, sig: 0.95 },
    { name: '$p_4$', mu: 0.95, sig: 0.62 },
    { name: '$p_5$', mu: 0.05, sig: 0.52 },
    { name: 'outlier', mu: 1.65, sig: 1.25, draggable: true }
  ];
  let dragOutlier = false;

  function perms4() {
    const res = [];
    const arr = [0, 1, 2, 3];
    function gen(k) {
      if (k === 4) { res.push(arr.slice()); return; }
      for (let i = k; i < 4; i++) {
        [arr[k], arr[i]] = [arr[i], arr[k]];
        gen(k + 1);
        [arr[k], arr[i]] = [arr[i], arr[k]];
      }
    }
    gen(0);
    return res;
  }
  const ALL_PERMS = perms4();

  function solveExactOT(src, dst) {
    let bestKL = Infinity, bestPermKL = null;
    let bestW2 = Infinity, bestPermW2 = null;
    ALL_PERMS.forEach(p => {
      let cKL = 0, cW2 = 0;
      for (let i = 0; i < 4; i++) {
        cKL += kl1D(src[i], dst[p[i]]);
        const et = toEta(src[i]), th = toTheta(dst[p[i]]);
        cW2 += 0.5 * ((et[0] - th[0]) ** 2 + (et[1] - th[1]) ** 2);
      }
      if (cKL < bestKL) { bestKL = cKL; bestPermKL = p; }
      if (cW2 < bestW2) { bestW2 = cW2; bestPermW2 = p; }
    });
    const avgKL = bestKL / 4;
    const avgQuad = bestW2 / 4;
    let avgWeta = 0, avgWth = 0;
    for (let i = 0; i < 4; i++) {
      const et = toEta(src[i]);
      const th = toTheta(dst[i]);
      avgWeta += 0.5 * ((et[0]*et[0] + et[1]*et[1]) - 2 * Fstar(et)) / 4;
      avgWth += 0.5 * ((th[0]*th[0] + th[1]*th[1]) - 2 * Ftheta(th)) / 4;
    }
    const match = bestPermKL.every((v, i) => v === bestPermW2[i]);
    return { perm: bestPermKL, avgKL, avgQuad, avgWeta, avgWth, match };
  }

  function solveRightKLMEB(pts) {
    const n = pts.length;
    const etas = pts.map(toEta);
    let m0 = 0, m1 = 0;
    for (let i = 0; i < n; i++) { m0 += etas[i][0] / n; m1 += etas[i][1] / n; }
    const cMean = etToG([m0, m1]);
    const Rcentroid = Math.max(...pts.map(p => kl1D(p, cMean)));

    const evalW = w => {
      let e0 = 0, e1 = 0;
      for (let i = 0; i < n; i++) { e0 += w[i] * etas[i][0]; e1 += w[i] * etas[i][1]; }
      const c = etToG([e0, e1]);
      let dualVal = 0, primalVal = -1, argMax = 0, argMinSup = -1, minSup = Infinity;
      const dists = new Array(n);
      for (let i = 0; i < n; i++) {
        const d = kl1D(pts[i], c);
        dists[i] = d;
        dualVal += w[i] * d;
        if (d > primalVal) { primalVal = d; argMax = i; }
        if (w[i] > 1e-9 && d < minSup) { minSup = d; argMinSup = i; }
      }
      return { c, dists, dualVal, primalVal, argMax, argMinSup };
    };

    let w = new Array(n).fill(1 / n);
    for (let it = 0; it < 120; it++) {
      const res = evalW(w);
      if (res.primalVal - res.dualVal < 1e-7) break;
      const iAdd = res.argMax, iDrop = res.argMinSup;
      const stepDir = new Array(n).fill(0);
      let maxStep = 1;
      if (iDrop >= 0 && iDrop !== iAdd && (res.dists[iAdd] - res.dists[iDrop]) > (res.primalVal - res.dualVal)) {
        stepDir[iAdd] = 1; stepDir[iDrop] = -1; maxStep = w[iDrop];
      } else {
        for (let i = 0; i < n; i++) stepDir[i] = (i === iAdd ? 1 : 0) - w[i];
      }
      let lo = 0, hi = maxStep;
      const f = a => {
        let e0 = 0, e1 = 0;
        for (let i = 0; i < n; i++) { const wi = w[i] + a * stepDir[i]; e0 += wi * etas[i][0]; e1 += wi * etas[i][1]; }
        const c = etToG([e0, e1]);
        let dv = 0;
        for (let i = 0; i < n; i++) dv += (w[i] + a * stepDir[i]) * kl1D(pts[i], c);
        return dv;
      };
      for (let k = 0; k < 22; k++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (f(m1) > f(m2)) hi = m2; else lo = m1;
      }
      const aBest = 0.5 * (lo + hi);
      let s = 0;
      for (let i = 0; i < n; i++) { w[i] = Math.max(0, w[i] + aBest * stepDir[i]); s += w[i]; }
      for (let i = 0; i < n; i++) w[i] /= s;
    }
    const fin = evalW(w);
    const supports = fin.dists.map(d => d >= fin.primalVal - 2e-3);
    return { center: fin.c, Rstar: fin.primalVal, dualLB: fin.dualVal, Rcentroid, cMean, dists: fin.dists, supports };
  }

  const pad = { l: 46, r: 18, t: 24, b: 40 };
  const mapX = mu => pad.l + ((mu + 2.3) / 4.6) * (430 - pad.l - pad.r);
  const unmapX = px => ((px - pad.l) / (430 - pad.l - pad.r)) * 4.6 - 2.3;
  const mapYWithMax = (s, sMax) => (290 - pad.b) - (s / sMax) * (290 - pad.t - pad.b);
  const unmapYWithMax = (py, sMax) => ((290 - pad.b - py) / (290 - pad.t - pad.b)) * sMax;

  function drawMuSigAxes(svg, sMax, yTicks) {
    yTicks.forEach(sv => {
      const py = mapYWithMax(sv, sMax);
      el('line', { x1: pad.l, y1: py, x2: 430 - pad.r, y2: py, stroke: COL.grid, 'stroke-width': 0.9 }, svg);
      txt(svg, pad.l - 6, py + 3.5, sv.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2 });
    });
    [-2, -1, 0, 1, 2].forEach(mv => {
      const px = mapX(mv);
      el('line', { x1: px, y1: pad.t, x2: px, y2: 290 - pad.b, stroke: COL.grid, 'stroke-width': 0.8 }, svg);
      el('line', { x1: px, y1: 290 - pad.b, x2: px, y2: 290 - pad.b + 4, stroke: COL.axis }, svg);
      txt(svg, px, 290 - pad.b + 14, mv > 0 ? `+${mv}` : `${mv}`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });
    el('line', { x1: pad.l, y1: 290 - pad.b, x2: 430 - pad.r, y2: 290 - pad.b, stroke: COL.red, 'stroke-width': 1.2, 'stroke-dasharray': '4,3', 'stroke-opacity': 0.65 }, svg);
    el('line', { x1: pad.l, y1: pad.t, x2: pad.l, y2: 290 - pad.b, stroke: COL.axis }, svg);
    txt(svg, (pad.l + 430 - pad.r) / 2, 285, 'Key-48 Mean Touch $\\mu$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0, 'font-weight': 600 });
    txt(svg, 14, 142, 'Strike Spread $\\sigma$', { transform: 'rotate(-90 14 142)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.0, 'font-weight': 600 });
  }

  function renderOT() {
    clear(otSvgL);
    clear(otSvgR);

    const src = dir === 'fwd' ? cohortA : cohortB;
    const dst = dir === 'fwd' ? cohortB : cohortA;
    const srcCol = dir === 'fwd' ? COL.navy : COL.teal;
    const dstCol = dir === 'fwd' ? COL.teal : COL.navy;
    const otFwd = solveExactOT(cohortA, cohortB);
    const otRev = solveExactOT(cohortB, cohortA);
    const ot = dir === 'fwd' ? otFwd : otRev;

    setTex(otLTitle, otSpace === 'param'
      ? 'Cohort Transport Coupling $\\pi^*$ on $(\\mu, \\sigma)$'
      : 'Lifted Dual Coordinates: Exact $W_2$ Pairing ($\\eta_i \\leftrightarrow \\theta_j$)');
    setTex(otLSub, otSpace === 'param'
      ? (dir === 'fwd'
        ? 'Each dot = 1 pianist cloud · arrows match strikes from $A$ to models in $B$'
        : 'Each dot = 1 pianist cloud · arrows match strikes from $B$ to models in $A$')
      : 'Straight Euclidean $W_2$ segments between $\\eta(\\text{src})$ and $\\theta(\\text{dst})$ share optimal plans');

    const defs = el('defs', {}, otSvgL);
    const mk = el('marker', { id: 'otArr', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: COL.amber }, mk);

    if (otSpace === 'param') {
      const sMax = 1.55;
      drawMuSigAxes(otSvgL, sMax, [0, 0.5, 1.0, 1.5]);

      ot.perm.forEach((j, i) => {
        const s = src[i], d = dst[j];
        const x1 = mapX(s.mu), y1 = mapYWithMax(s.sig, sMax);
        const x2 = mapX(d.mu), y2 = mapYWithMax(d.sig, sMax);
        const mx = 0.5 * (x1 + x2), my = 0.5 * (y1 + y2) - 18;
        el('path', {
          d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          fill: 'none', stroke: COL.amber, 'stroke-width': 2.2, 'marker-end': 'url(#otArr)'
        }, otSvgL);
      });

      src.forEach(g => {
        el('circle', { cx: mapX(g.mu), cy: mapYWithMax(g.sig, sMax), r: 7, fill: srcCol, stroke: '#fff', 'stroke-width': 2 }, otSvgL);
        txt(otSvgL, mapX(g.mu), mapYWithMax(g.sig, sMax) + 18, g.name, { 'text-anchor': 'middle', fill: srcCol, 'font-weight': 700, 'font-size': 10.5 });
      });
      dst.forEach(g => {
        el('circle', { cx: mapX(g.mu), cy: mapYWithMax(g.sig, sMax), r: 7, fill: dstCol, stroke: '#fff', 'stroke-width': 2 }, otSvgL);
        txt(otSvgL, mapX(g.mu), mapYWithMax(g.sig, sMax) + 18, g.name, { 'text-anchor': 'middle', fill: dstCol, 'font-weight': 700, 'font-size': 10.5 });
      });
    } else {
      const srcCoords = src.map(toEta);
      const dstCoords = dst.map(toTheta);
      const allX = [...srcCoords.map(c => c[0]), ...dstCoords.map(c => c[0])];
      const allY = [...srcCoords.map(c => c[1]), ...dstCoords.map(c => c[1])];
      const xMin = Math.min(...allX) - 0.8, xMax = Math.max(...allX) + 0.8;
      const yMin = Math.min(...allY) - 0.6, yMax = Math.max(...allY) + 0.6;
      const lx = v => pad.l + ((v - xMin) / (xMax - xMin)) * (430 - pad.l - pad.r);
      const ly = v => (290 - pad.b) - ((v - yMin) / (yMax - yMin)) * (290 - pad.t - pad.b);

      for (let k = 0; k <= 4; k++) {
        const xv = xMin + (xMax - xMin) * (k / 4);
        const yv = yMin + (yMax - yMin) * (k / 4);
        el('line', { x1: lx(xv), y1: pad.t, x2: lx(xv), y2: 290 - pad.b, stroke: COL.grid, 'stroke-width': 0.8 }, otSvgL);
        txt(otSvgL, lx(xv), 290 - pad.b + 14, xv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.0 });
        el('line', { x1: pad.l, y1: ly(yv), x2: 430 - pad.r, y2: ly(yv), stroke: COL.grid, 'stroke-width': 0.8 }, otSvgL);
        txt(otSvgL, pad.l - 6, ly(yv) + 3.5, yv.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.0 });
      }
      el('line', { x1: pad.l, y1: 290 - pad.b, x2: 430 - pad.r, y2: 290 - pad.b, stroke: COL.axis }, otSvgL);
      el('line', { x1: pad.l, y1: pad.t, x2: pad.l, y2: 290 - pad.b, stroke: COL.axis }, otSvgL);
      txt(otSvgL, (pad.l + 430 - pad.r) / 2, 285, 'First component ($\\eta^{(1)} = \\mu$ vs. $\\theta^{(1)} = \\mu/\\sigma^2$)', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.4, 'font-weight': 600 });
      txt(otSvgL, 14, 142, 'Second component ($\\eta^{(2)}$ vs. $\\theta^{(2)}$)', { transform: 'rotate(-90 14 142)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.4, 'font-weight': 600 });

      ot.perm.forEach((j, i) => {
        const s = srcCoords[i], d = dstCoords[j];
        el('line', {
          x1: lx(s[0]), y1: ly(s[1]), x2: lx(d[0]), y2: ly(d[1]),
          stroke: COL.amber, 'stroke-width': 2.1, 'marker-end': 'url(#otArr)'
        }, otSvgL);
      });
      srcCoords.forEach((c, i) => {
        el('circle', { cx: lx(c[0]), cy: ly(c[1]), r: 6.5, fill: srcCol, stroke: '#fff', 'stroke-width': 1.8 }, otSvgL);
        txt(otSvgL, lx(c[0]), ly(c[1]) - 11, `$\\eta(${src[i].raw})$`, { 'text-anchor': 'middle', fill: srcCol, 'font-weight': 700, 'font-size': 9.2 });
      });
      dstCoords.forEach((c, i) => {
        el('rect', { x: lx(c[0]) - 5.5, y: ly(c[1]) - 5.5, width: 11, height: 11, rx: 2, fill: dstCol, stroke: '#fff', 'stroke-width': 1.8 }, otSvgL);
        txt(otSvgL, lx(c[0]), ly(c[1]) + 18, `$\\theta(${dst[i].raw})$`, { 'text-anchor': 'middle', fill: dstCol, 'font-weight': 700, 'font-size': 9.2 });
      });
    }

    const bars = [
      { label: 'Wide $A \\to$ Tight $B$ (Forward $W_{\\mathrm{KL}}$)', val: otFwd.avgKL, col: COL.red, active: dir === 'fwd' },
      { label: 'Tight $B \\to$ Wide $A$ (Reverse $W_{\\mathrm{KL}}$)', val: otRev.avgKL, col: COL.teal, active: dir === 'rev' }
    ];
    const maxBar = Math.max(otFwd.avgKL, otRev.avgKL) * 1.22;
    bars.forEach((b, idx) => {
      const y = 30 + idx * 44;
      txt(otSvgR, 22, y - 5, b.label, { 'text-anchor': 'start', fill: b.active ? b.col : COL.slate, 'font-weight': b.active ? 700 : 600, 'font-size': 10.4 });
      el('rect', { x: 22, y, width: 338, height: 18, rx: 4, fill: '#f1f5f9' }, otSvgR);
      el('rect', { x: 22, y, width: Math.max(6, (b.val / maxBar) * 338), height: 18, rx: 4, fill: b.col, 'fill-opacity': b.active ? 0.88 : 0.34 }, otSvgR);
      txt(otSvgR, 368, y + 13, `${b.val.toFixed(2)} nats`, { 'text-anchor': 'start', fill: b.col, 'font-weight': 700, 'font-size': 10.6 });
    });

    const wfTop = 132;
    el('line', { x1: 22, y1: wfTop - 10, x2: 408, y2: wfTop - 10, stroke: '#e2e8f0' }, otSvgR);
    txt(otSvgR, 22, wfTop + 4, `Active Direction Waterfall (${dir === 'fwd' ? '$A \\to B$' : '$B \\to A$'}): $\\pi^*_{\\mathrm{KL}} \\equiv \\pi^*_{W_2}$`, {
      'text-anchor': 'start', fill: COL.navy, 'font-weight': 700, 'font-size': 10.4
    });

    const offsetVal = ot.avgWeta + ot.avgWth;
    const sumKL = ot.avgQuad - offsetVal;
    const wfMax = Math.max(ot.avgQuad, Math.abs(offsetVal), sumKL, 1) * 1.18;
    const wL = 138, wR = 368;
    const wx = v => wL + (Math.max(0, v) / wfMax) * (wR - wL);

    const wfRows = [
      { lbl: 'Coupling $\\tfrac{1}{2}\\mathbb{E}[\\|\\eta-\\theta\\|^2]$', sub: 'depends on $\\pi$', x0: 0, x1: ot.avgQuad, val: `+${ot.avgQuad.toFixed(2)}`, col: COL.amber },
      { lbl: 'Marginal offset $-\\tfrac{1}{2}w$', sub: 'constant in $\\pi$', x0: sumKL, x1: ot.avgQuad, val: `${(-offsetVal).toFixed(2)}`, col: COL.slate },
      { lbl: 'Exact $W_{\\mathrm{KL}}$ result', sub: 'sum of above', x0: 0, x1: sumKL, val: `${sumKL.toFixed(2)}`, col: dir === 'fwd' ? COL.red : COL.teal }
    ];
    el('line', { x1: wx(ot.avgQuad), y1: wfTop + 26, x2: wx(ot.avgQuad), y2: wfTop + 82, stroke: '#cbd5e1', 'stroke-dasharray': '3,2' }, otSvgR);
    el('line', { x1: wx(sumKL), y1: wfTop + 62, x2: wx(sumKL), y2: wfTop + 122, stroke: '#cbd5e1', 'stroke-dasharray': '3,2' }, otSvgR);

    wfRows.forEach((r, idx) => {
      const y = wfTop + 18 + idx * 40;
      txt(otSvgR, wL - 8, y + 10, r.lbl, { 'text-anchor': 'end', fill: r.col, 'font-weight': 700, 'font-size': 9.6 });
      txt(otSvgR, wL - 8, y + 23, r.sub, { 'text-anchor': 'end', fill: COL.slate, 'font-size': 8.6 });
      const xA = wx(Math.min(r.x0, r.x1));
      const xB = wx(Math.max(r.x0, r.x1));
      el('rect', { x: wL, y: y + 2, width: wR - wL, height: 18, rx: 3, fill: '#f8fafc' }, otSvgR);
      el('rect', { x: xA, y: y + 2, width: Math.max(4, xB - xA), height: 18, rx: 3, fill: r.col, 'fill-opacity': 0.85 }, otSvgR);
      txt(otSvgR, 374, y + 15, r.val, { 'text-anchor': 'start', fill: r.col, 'font-weight': 700, 'font-size': 10.5 });
    });

    const wfAxisY = wfTop + 136;
    el('line', { x1: wL, y1: wfAxisY, x2: wR, y2: wfAxisY, stroke: COL.axis }, otSvgR);
    for (let k = 0; k <= 3; k++) {
      const tv = (wfMax * k) / 3;
      el('line', { x1: wx(tv), y1: wfAxisY, x2: wx(tv), y2: wfAxisY + 4, stroke: COL.axis }, otSvgR);
      txt(otSvgR, wx(tv), wfAxisY + 14, tv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.0 });
    }

    makeChips(otReadout, [
      { k: 'Forward $W_{\\mathrm{KL}}$ ($A \\to B$)', v: `${otFwd.avgKL.toFixed(3)} nats`, cls: 'red' },
      { k: 'Reverse $W_{\\mathrm{KL}}$ ($B \\to A$)', v: `${otRev.avgKL.toFixed(3)} nats`, cls: 'teal' },
      { k: 'Asymmetry ratio', v: `${(otFwd.avgKL / otRev.avgKL).toFixed(2)}×`, cls: 'amber' },
      { k: 'Optimal plan set match', v: ot.match ? 'Exact ($\\Delta\\pi = 0.000$)' : 'diff', cls: 'teal' }
    ]);
  }

  function renderMEB() {
    clear(mebSvgL);
    clear(mebSvgR);

    const meb = solveRightKLMEB(mebPts);
    const sMax = 3.15;
    drawMuSigAxes(mebSvgL, sMax, [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0]);

    const contourPts = [];
    for (let a = 0; a < 120; a++) {
      const ang = (2 * Math.PI * a) / 120;
      let lo = 0, hi = 4.4;
      for (let b = 0; b < 24; b++) {
        const mid = 0.5 * (lo + hi);
        const muT = meb.center.mu + mid * Math.cos(ang);
        const sT = Math.max(0.03, meb.center.sig + mid * 0.72 * Math.sin(ang));
        if (kl1D({ mu: muT, sig: sT }, meb.center) <= meb.Rstar) lo = mid;
        else hi = mid;
      }
      const muF = meb.center.mu + lo * Math.cos(ang);
      const sF = Math.max(0.03, meb.center.sig + lo * 0.72 * Math.sin(ang));
      contourPts.push([mapX(Math.max(-2.22, Math.min(2.22, muF))), mapYWithMax(Math.max(0.03, Math.min(sMax - 0.04, sF)), sMax)]);
    }
    const dBall = contourPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ' Z';
    el('path', { d: dBall, fill: COL.navy, 'fill-opacity': 0.08, stroke: COL.navy, 'stroke-width': 2.1, 'stroke-dasharray': '5,3' }, mebSvgL);

    const mx0 = mapX(meb.cMean.mu), my0 = mapYWithMax(meb.cMean.sig, sMax);
    el('polygon', { points: `${mx0},${my0-6} ${mx0+5.5},${my0} ${mx0},${my0+6} ${mx0-5.5},${my0}`, fill: '#fff', stroke: COL.slate, 'stroke-width': 1.8 }, mebSvgL);
    txt(mebSvgL, mx0 + 9, my0 + 3, '$\\bar{q}$', { 'text-anchor': 'start', fill: COL.slate, 'font-weight': 700, 'font-size': 10.2 });

    const cx = mapX(meb.center.mu), cy = mapYWithMax(meb.center.sig, sMax);
    el('polygon', { points: `${cx},${cy-8} ${cx+7},${cy} ${cx},${cy+8} ${cx-7},${cy}`, fill: COL.navy, stroke: '#fff', 'stroke-width': 1.8 }, mebSvgL);
    txt(mebSvgL, cx, cy - 12, 'MEB $q^*$', { 'text-anchor': 'middle', fill: COL.navy, 'font-weight': 700, 'font-size': 10.2 });

    mebPts.forEach((p, i) => {
      const px = mapX(p.mu), py = mapYWithMax(p.sig, sMax);
      if (meb.supports[i]) {
        el('circle', { cx: px, cy: py, r: 11, fill: 'none', stroke: COL.amber, 'stroke-width': 2.2 }, mebSvgL);
      }
      const c = el('circle', {
        cx: px, cy: py, r: p.draggable ? 7.5 : 5.6,
        fill: p.draggable ? COL.amber : COL.teal,
        stroke: '#fff', 'stroke-width': 1.8,
        class: p.draggable ? 'drag-handle' : ''
      }, mebSvgL);
      if (p.draggable) c.dataset.outlier = '1';
      txt(mebSvgL, px, py + 19, p.draggable ? 'drag outlier' : p.name, {
        'text-anchor': 'middle', fill: p.draggable ? COL.amber : COL.slate, 'font-weight': p.draggable ? 700 : 600, 'font-size': 10
      });
    });

    const maxD = Math.max(meb.Rcentroid, meb.Rstar) * 1.18;
    const pr = { l: 58, r: 22, t: 28, b: 42 };
    const bX = v => pr.l + (v / maxD) * (430 - pr.l - pr.r);

    const xStep = maxD > 1.2 ? 0.4 : 0.2;
    for (let xv = 0; xv <= maxD + 1e-9; xv += xStep) {
      el('line', { x1: bX(xv), y1: pr.t, x2: bX(xv), y2: 290 - pr.b, stroke: COL.grid, 'stroke-width': 0.8 }, mebSvgR);
      txt(mebSvgR, bX(xv), 290 - pr.b + 14, xv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    }
    el('line', { x1: pr.l, y1: 290 - pr.b, x2: 430 - pr.r, y2: 290 - pr.b, stroke: COL.axis }, mebSvgR);
    txt(mebSvgR, (pr.l + 430 - pr.r) / 2, 285, 'KL Divergence $D_{\\mathrm{KL}}(p_i \\| q^*)$ [nats]', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8, 'font-weight': 600 });

    mebPts.forEach((p, i) => {
      const y = 34 + i * 34;
      const sup = meb.supports[i];
      txt(mebSvgR, pr.l - 8, y + 12, p.draggable ? 'outlier' : p.name, { 'text-anchor': 'end', fill: sup ? COL.amber : COL.slate, 'font-weight': sup ? 700 : 600, 'font-size': 10.6 });
      el('rect', { x: pr.l, y, width: 430 - pr.l - pr.r, height: 17, rx: 3, fill: '#f1f5f9' }, mebSvgR);
      el('rect', { x: pr.l, y, width: Math.max(4, bX(meb.dists[i]) - pr.l), height: 17, rx: 3, fill: sup ? COL.amber : COL.teal, 'fill-opacity': 0.85 }, mebSvgR);
    });

    el('line', { x1: bX(meb.Rstar), y1: pr.t, x2: bX(meb.Rstar), y2: 290 - pr.b, stroke: COL.red, 'stroke-width': 2.1 }, mebSvgR);
    txt(mebSvgR, bX(meb.Rstar) - 4, 18, `Exact $R^* = ${meb.Rstar.toFixed(3)}$`, { 'text-anchor': 'end', fill: COL.red, 'font-weight': 700, 'font-size': 10.0 });

    el('line', { x1: bX(meb.Rcentroid), y1: pr.t, x2: bX(meb.Rcentroid), y2: 290 - pr.b, stroke: COL.slate, 'stroke-width': 1.6, 'stroke-dasharray': '4,3' }, mebSvgR);
    txt(mebSvgR, bX(meb.Rcentroid) - 5, 240, `Centroid $\\bar{R} = ${meb.Rcentroid.toFixed(3)}$`, { 'text-anchor': 'end', fill: COL.slate, 'font-weight': 700, 'font-size': 9.6 });

    const nSup = meb.supports.filter(Boolean).length;
    makeChips(mebReadout, [
      { k: 'Exact Right-KL MEB $R^*$', v: `${meb.Rstar.toFixed(3)} nats`, cls: 'red' },
      { k: 'Moment centroid $\\bar{R}$', v: `${meb.Rcentroid.toFixed(3)} nats` },
      { k: 'Active supports', v: `${nSup} / ${mebPts.length} (amber rings)`, cls: 'amber' },
      { k: 'MEB center $q^*$', v: `$\\mu = ${meb.center.mu.toFixed(2)},\\ \\sigma = ${meb.center.sig.toFixed(2)}$`, cls: 'teal' }
    ]);
  }

  dirGroup.addEventListener('click', e => {
    const btn = e.target.closest('button[data-dir]');
    if (!btn) return;
    dirGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    dir = btn.dataset.dir;
    renderOT();
  });

  if (spaceGroup) {
    spaceGroup.addEventListener('click', e => {
      const btn = e.target.closest('button[data-space]');
      if (!btn) return;
      spaceGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      otSpace = btn.dataset.space;
      renderOT();
    });
  }

  mebSvgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.outlier) {
      dragOutlier = true;
      mebSvgL.setPointerCapture(e.pointerId);
    }
  });
  mebSvgL.addEventListener('pointermove', e => {
    if (!dragOutlier) return;
    const pt = svgPoint(mebSvgL, e);
    mebPts[5].mu = Math.max(-1.85, Math.min(1.90, unmapX(pt.x)));
    mebPts[5].sig = Math.max(0.25, Math.min(2.15, unmapYWithMax(pt.y, 3.15)));
    renderMEB();
  });
  mebSvgL.addEventListener('pointerup', () => { dragOutlier = false; });

  renderOT();
  renderMEB();
}

/* ==========================================================================
   LAB 2B (HAUBERG): CURVE LENGTH VS. CURVE ENERGY LANDSCAPE (FIGS. 4.3, 7.4-7.5)
   ========================================================================== */
function initModuleLengthEnergy() {
  const svgL = document.getElementById('m2e-svg-left');
  const svgR = document.getElementById('m2e-svg-right');
  const viewBtns = Array.from(document.querySelectorAll('#m2e-view .pill'));
  const betaSl = document.getElementById('m2e-beta');
  const betaVal = document.getElementById('m2e-beta-val');
  const hSl = document.getElementById('m2e-h');
  const hVal = document.getElementById('m2e-h-val');
  const rTitle = document.getElementById('m2e-r-title');
  const rSub = document.getElementById('m2e-r-sub');
  const readout = document.getElementById('m2e-readout');

  let viewMode = 'length';
  let beta = 1.10;
  let bowH = 0.00;
  let dragging = false;

  // Monotonic speed warp phi_beta(t) in [0, 1] & its exact derivative dphi/dt
  function phiWarp(t, b) {
    if (Math.abs(b) < 1e-4) return t;
    return (Math.exp(b * t) - 1) / (Math.exp(b) - 1);
  }
  function phiDeriv(t, b) {
    if (Math.abs(b) < 1e-4) return 1.0;
    return (b * Math.exp(b * t)) / (Math.exp(b) - 1);
  }
  // Exact integral int_0^1 (phi'_beta(t))^2 dt = (beta/2) * coth(beta/2) >= 1
  function warpEnergyFactor(b) {
    if (Math.abs(b) < 1e-4) return 1.0;
    const hb = 0.5 * b;
    return hb / Math.tanh(hb);
  }

  // Arc-length table for gamma_h(s) = (2s - 1, 0.72 * h * sin(pi * s))
  function arcTable(h) {
    const N = 80;
    const sArr = new Float64Array(N + 1);
    const lArr = new Float64Array(N + 1);
    const xArr = new Float64Array(N + 1);
    const yArr = new Float64Array(N + 1);
    let acc = 0;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const x = 2 * s - 1;
      const y = 0.72 * h * Math.sin(Math.PI * s);
      sArr[i] = s; xArr[i] = x; yArr[i] = y;
      if (i > 0) acc += Math.hypot(x - xArr[i - 1], y - yArr[i - 1]);
      lArr[i] = acc;
    }
    return { N, totalLen: acc, sArr, lArr, xArr, yArr };
  }

  function evalArcFrac(tab, u) {
    const target = Math.max(0, Math.min(1, u)) * tab.totalLen;
    let lo = 0, hi = tab.N;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (tab.lArr[mid] <= target) lo = mid; else hi = mid;
    }
    const seg = Math.max(1e-9, tab.lArr[hi] - tab.lArr[lo]);
    const w = (target - tab.lArr[lo]) / seg;
    return [
      tab.xArr[lo] * (1 - w) + tab.xArr[hi] * w,
      tab.yArr[lo] * (1 - w) + tab.yArr[hi] * w
    ];
  }

  function curveLength(h) {
    // Fast Simpson/midpoint integral for heat map
    const M = 32;
    let L = 0;
    let px = -1, py = 0;
    for (let i = 1; i <= M; i++) {
      const s = i / M;
      const x = 2 * s - 1;
      const y = 0.72 * h * Math.sin(Math.PI * s);
      L += Math.hypot(x - px, y - py);
      px = x; py = y;
    }
    return L;
  }

  // Hauberg Figs. 7.4 & 7.5 cream -> dusty rose -> deep burgundy palette
  function haubergHeat(norm) {
    // norm in [0, 1]: 0 = optimum (deep burgundy), 1 = high cost (warm parchment)
    const t = Math.max(0, Math.min(1, norm));
    const r = Math.round(122 + (242 - 122) * Math.pow(t, 0.78));
    const g = Math.round(45 + (233 - 45) * Math.pow(t, 1.05));
    const b = Math.round(62 + (198 - 62) * Math.pow(t, 1.15));
    return `rgb(${r},${g},${b})`;
  }

  // Landscape coordinates on right SVG (400x285)
  const pr = { l: 48, r: 18, t: 22, b: 38 };
  const W_R = 400 - pr.l - pr.r;
  const H_R = 285 - pr.t - pr.b;
  const mapBetaX = b => pr.l + ((b + 1.8) / 3.6) * W_R;
  const mapBowY = h => pr.t + ((1.0 - h) / 2.0) * H_R;
  const unmapBetaX = px => Math.max(-1.8, Math.min(1.8, ((px - pr.l) / W_R) * 3.6 - 1.8));
  const unmapBowY = py => Math.max(-1.0, Math.min(1.0, 1.0 - ((py - pr.t) / H_R) * 2.0));

  function render() {
    betaVal.textContent = (beta >= 0 ? '+' : '') + beta.toFixed(2);
    hVal.textContent = (bowH >= 0 ? '+' : '') + bowH.toFixed(2);

    const tab = arcTable(bowH);
    const L = tab.totalLen;
    const E = L * L * warpEnergyFactor(beta);
    const speedVar = Math.max(0, E - L * L);

    // --- LEFT PANEL: Equal-time beads (top) + Speed profile (bottom) ---
    clear(svgL);

    // Top half: curve c(t) in [-1.15, 1.15] x [-0.85, 0.85]
    const cx = 230, cy = 88, sx = 172, sy = 76;
    const lx = x => cx + x * sx, ly = y => cy - y * sy;

    // Reference straight geodesic (h = 0)
    el('line', {
      x1: lx(-1), y1: ly(0), x2: lx(1), y2: ly(0),
      stroke: '#94a3b8', 'stroke-width': 1.5, 'stroke-dasharray': '5,4'
    }, svgL);
    if (Math.abs(bowH) > 0.14) {
      txt(svgL, cx, ly(0) + (bowH > 0 ? 14 : -7), 'shortest geodesic ($b = 0,\\, L = 2.00$)', {
        'text-anchor': 'middle', fill: '#64748b', 'font-size': 9.6
      });
    }

    // Active curve path
    let dCurve = '';
    for (let i = 0; i <= tab.N; i++) {
      dCurve += (i === 0 ? 'M' : 'L') + ` ${lx(tab.xArr[i]).toFixed(1)} ${ly(tab.yArr[i]).toFixed(1)} `;
    }
    el('path', { d: dCurve, fill: 'none', stroke: COL.navy, 'stroke-width': 2.6, 'stroke-linecap': 'round' }, svgL);

    // 17 equal-time beads t_k = k / 16 (P1 Navy -> P2 Teal; beads Red/Teal)
    const K = 16;
    for (let k = 0; k <= K; k++) {
      const tk = k / K;
      const [bx, by] = evalArcFrac(tab, phiWarp(tk, beta));
      const isStart = k === 0, isEnd = k === K;
      el('circle', {
        cx: lx(bx).toFixed(1), cy: ly(by).toFixed(1),
        r: (isStart || isEnd) ? 6.5 : 4.1,
        fill: isStart ? COL.navy : (isEnd ? COL.teal : (Math.abs(beta) < 0.08 ? COL.teal : COL.red)),
        stroke: '#ffffff', 'stroke-width': (isStart || isEnd) ? 1.8 : 1.3
      }, svgL);
    }
    txt(svgL, lx(-1), ly(0) + 19, '$P_1$', { 'text-anchor': 'middle', fill: COL.navy, 'font-weight': 700, 'font-size': 11.2 });
    txt(svgL, lx(1), ly(0) + 19, '$P_2$', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 11.2 });
    txt(svgL, cx, 18, Math.abs(beta) < 0.08
      ? 'Retraining $P_1 \\to P_2$ at constant speed (17 even beads, $\\operatorname{Var} = 0$)'
      : 'Retraining $P_1 \\to P_2$ with warped speed (same path, bunched beads)',
      { 'text-anchor': 'middle', fill: Math.abs(beta) < 0.08 ? COL.teal : COL.red, 'font-size': 10.0, 'font-weight': 700 });

    // Bottom strip: Live speed profile ||c_dot(t)|| vs t in [0, 1] with numeric ticks
    const sp = { l: 54, r: 24, t: 174, b: 254 };
    const spX = t => sp.l + t * (460 - sp.l - sp.r);
    const maxSpd = Math.max(5.2, L * Math.max(phiDeriv(0, beta), phiDeriv(1, beta)) * 1.12);
    const spY = v => sp.b - (Math.min(v, maxSpd) / maxSpd) * (sp.b - sp.t);

    [0, 2, 4].forEach(vv => {
      if (vv > maxSpd) return;
      el('line', { x1: sp.l, y1: spY(vv), x2: 460 - sp.r, y2: spY(vv), stroke: COL.grid }, svgL);
      txt(svgL, sp.l - 6, spY(vv) + 3.5, `${vv}`, { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.4 });
    });
    [0, 0.5, 1].forEach(tv => {
      el('line', { x1: spX(tv), y1: sp.b, x2: spX(tv), y2: sp.b + 3.5, stroke: COL.axis }, svgL);
      txt(svgL, spX(tv), sp.b + 13, tv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });

    el('line', { x1: sp.l, y1: sp.b, x2: 460 - sp.r, y2: sp.b, stroke: COL.axis }, svgL);
    el('line', { x1: sp.l, y1: sp.t, x2: sp.l, y2: sp.b, stroke: COL.axis }, svgL);
    // Shaded variance area between speed(t) and mean speed L
    let dFill = `M ${spX(0).toFixed(1)} ${spY(L).toFixed(1)} `;
    let dSpd = '';
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const v = L * phiDeriv(t, beta);
      dFill += `L ${spX(t).toFixed(1)} ${spY(v).toFixed(1)} `;
      dSpd += (i === 0 ? 'M' : 'L') + ` ${spX(t).toFixed(1)} ${spY(v).toFixed(1)} `;
    }
    dFill += `L ${spX(1).toFixed(1)} ${spY(L).toFixed(1)} Z`;
    el('path', { d: dFill, fill: COL.amber, 'fill-opacity': 0.22 }, svgL);
    el('line', { x1: sp.l, y1: spY(L), x2: 460 - sp.r, y2: spY(L), stroke: COL.teal, 'stroke-width': 1.5, 'stroke-dasharray': '4,3' }, svgL);
    el('path', { d: dSpd, fill: 'none', stroke: COL.red, 'stroke-width': 2.2 }, svgL);

    txt(svgL, 245, 275, 'Time parameter $t \\in [0, 1]$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    txt(svgL, 18, 214, 'Speed $\\|\\dot{c}(t)\\|$', { transform: 'rotate(-90 18 214)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6 });
    const lblOnLeft = beta >= 0;
    txt(svgL, lblOnLeft ? sp.l + 6 : 460 - sp.r - 4, spY(L) - 7, `constant avg speed $= L = ${L.toFixed(2)}$`, {
      'text-anchor': lblOnLeft ? 'start' : 'end', fill: COL.teal, 'font-size': 9.3, 'font-weight': 600,
      'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3
    });

    // --- RIGHT PANEL: Silky HiDPI Canvas 2D Optimization Landscape (Hauberg Figs. 7.4 & 7.5) ---
    const stageR = getStage(svgR, { canvas: true });
    clear(svgR);
    const isLen = viewMode === 'length';
    setTex(rTitle, isLen
      ? 'Length Optimization Landscape $L(b, \\nu)$ (Hauberg Fig. 7.4)'
      : 'Energy Optimization Landscape $\\mathcal{E}(b, \\nu)$ (Hauberg Fig. 7.5)');
    setTex(rSub, isLen
      ? 'Degenerate 1D valley: every speed warp $\\nu$ has equal length'
      : 'Isolated constant-speed minimum at $(b = 0, \\nu = 0)$');

    const minVal = isLen ? 2.0 : 4.0;
    const maxVal = isLen ? 2.65 : 8.2;

    if (stageR) {
      stageR.drawField(pr.l, pr.t, W_R, H_R, (u, v) => {
        const b = -1.8 + u * 3.6;
        const h = 1.0 - v * 2.0;
        const lv = curveLength(h);
        const val = isLen ? lv : (lv * lv * warpEnergyFactor(b));
        const t = Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal)));
        const r = Math.round(122 + (242 - 122) * Math.pow(t, 0.78));
        const g = Math.round(45 + (233 - 45) * Math.pow(t, 1.05));
        const bl = Math.round(62 + (198 - 62) * Math.pow(t, 1.15));
        return [r, g, bl, 255];
      }, 150, 110);
    }

    // Optimum geometry overlay (Hauberg Fig. 7.4 black ridge vs Fig. 7.5 single dot!)
    if (isLen) {
      el('line', {
        x1: pr.l + 8, y1: mapBowY(0), x2: pr.l + W_R - 8, y2: mapBowY(0),
        stroke: '#111827', 'stroke-width': 2.6, 'stroke-linecap': 'round'
      }, svgR);
      txt(svgR, pr.l + W_R * 0.5, mapBowY(0) + 17, 'Flat valley of optima: $L(0, \\nu) \\equiv 2.000$', {
        'text-anchor': 'middle', fill: '#ffffff', 'font-size': 9.8, 'font-weight': 700
      });
    } else {
      el('circle', {
        cx: mapBetaX(0), cy: mapBowY(0), r: 4.5,
        fill: '#111827', stroke: '#ffffff', 'stroke-width': 1.5
      }, svgR);
      txt(svgR, mapBetaX(0), mapBowY(0) + 18, 'Unique optimum $(b=0,\\, \\nu=0)$', {
        'text-anchor': 'middle', fill: '#ffffff', 'font-size': 9.8, 'font-weight': 700
      });
    }

    // Axes frame & ticks
    el('rect', { x: pr.l, y: pr.t, width: W_R, height: H_R, fill: 'none', stroke: '#334155', 'stroke-width': 1.2 }, svgR);
    [-1.5, 0, 1.5].forEach(b => {
      const px = mapBetaX(b);
      el('line', { x1: px, y1: pr.t + H_R, x2: px, y2: pr.t + H_R + 4, stroke: '#475569' }, svgR);
      txt(svgR, px, pr.t + H_R + 15, b === 0 ? '0' : (b > 0 ? `+${b}` : `${b}`), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    });
    [-1.0, 0, 1.0].forEach(h => {
      const py = mapBowY(h);
      el('line', { x1: pr.l - 4, y1: py, x2: pr.l, y2: py, stroke: '#475569' }, svgR);
      txt(svgR, pr.l - 7, py + 3.5, h === 0 ? '0' : (h > 0 ? `+${h.toFixed(1)}` : h.toFixed(1)), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.8 });
    });
    txt(svgR, pr.l + W_R / 2, 279, 'Reparametrization speed warp $\\nu$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2 });
    txt(svgR, 14, pr.t + H_R / 2, 'Path bow $b$', { transform: `rotate(-90 14 ${pr.t + H_R / 2})`, 'text-anchor': 'middle', fill: COL.slate, 'font-size': 10.2 });

    // Current draggable cursor (beta, bowH) — canonical Ochre Amber
    const curX = mapBetaX(beta), curY = mapBowY(bowH);
    el('circle', {
      cx: curX, cy: curY, r: 7.2,
      fill: COL.amber, stroke: '#ffffff', 'stroke-width': 2.2,
      class: 'drag-handle'
    }, svgR);
    txt(svgR, pr.l + W_R - 4, pr.t - 6, 'dark = lower (optimal) · light = higher', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2 });

    makeChips(readout, [
      { k: 'Curve Length $L[c]$', v: L.toFixed(3), cls: Math.abs(bowH) < 0.03 ? 'teal' : 'red' },
      { k: 'Squared Length $L[c]^2$', v: (L * L).toFixed(3) },
      { k: 'Curve Energy $\\mathcal{E}[c]$', v: E.toFixed(3), cls: speedVar < 0.02 ? 'teal' : 'amber' },
      { k: 'Speed Variance $\\mathcal{E} - L^2$', v: `+${speedVar.toFixed(3)}`, cls: speedVar < 0.02 ? 'teal' : 'red' }
    ]);
  }

  viewBtns.forEach(b => b.addEventListener('click', () => {
    viewMode = b.dataset.view;
    viewBtns.forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  betaSl.addEventListener('input', () => { beta = Number(betaSl.value) / 100; render(); });
  hSl.addEventListener('input', () => { bowH = Number(hSl.value) / 100; render(); });

  function updateFromPointer(e) {
    const pt = svgPoint(svgR, e);
    beta = unmapBetaX(pt.x);
    bowH = unmapBowY(pt.y);
    betaSl.value = Math.round(beta * 100);
    hSl.value = Math.round(bowH * 100);
    render();
  }
  svgR.addEventListener('pointerdown', e => {
    dragging = true;
    svgR.setPointerCapture(e.pointerId);
    updateFromPointer(e);
  });
  svgR.addEventListener('pointermove', e => { if (dragging) updateFromPointer(e); });
  svgR.addEventListener('pointerup', () => { dragging = false; });

  render();
}

/* ==========================================================================
   MODULE 4A: PAIRED GAUSSIAN BELLS <-> EXACT VARIANCE BREGMAN GAP F(v) = -0.5 ln v
   ========================================================================== */
function initModule3KLGap() {
  const svgL = document.getElementById('m3g-svg-left');
  const svgR = document.getElementById('m3g-svg-right');
  const roleBtns = Array.from(document.querySelectorAll('#m3g-role .pill'));
  const sigSl = document.getElementById('m3g-sigb');
  const sigVal = document.getElementById('m3g-sigb-val');
  const lTitle = document.getElementById('m3g-l-title');
  const readout = document.getElementById('m3g-readout');

  let role = 'ba'; // 'ba' = B plays, A predicts; 'ab' = A plays, B predicts
  let sigB = 1.00;
  const sigA = 0.50;

  const gauss = (x, s) => Math.exp(-0.5 * (x / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
  const Fv = v => -0.5 * Math.log(v);
  const dFv = v => -0.5 / v;
  const klVar = (v, w) => 0.5 * (v / w - 1 - Math.log(v / w));

  function render() {
    sigVal.textContent = sigB.toFixed(2);
    const vA = sigA * sigA;
    const vB = sigB * sigB;
    const isBA = role === 'ba';
    const vPlay = isBA ? vB : vA;
    const wPred = isBA ? vA : vB;
    const gapCol = isBA ? COL.red : COL.amber;

    setTex(lTitle, isBA
      ? 'Strike Densities: $B$ Plays (solid) · $A$ Predicts (dashed)'
      : 'Strike Densities: $A$ Plays (solid) · $B$ Predicts (dashed)');

    // --- LEFT PANEL: Centered Gaussian strike densities ---
    clear(svgL);
    const pl = { l: 38, r: 18, t: 24, b: 38 };
    const lx = x => pl.l + ((x + 3.5) / 7.0) * (430 - pl.l - pl.r);
    const ly = y => (275 - pl.b) - (Math.min(y, 0.92) / 0.92) * (275 - pl.t - pl.b);

    [-3, -2, -1, 0, 1, 2, 3].forEach(xv => {
      el('line', { x1: lx(xv), y1: pl.t, x2: lx(xv), y2: 275 - pl.b, stroke: COL.grid, 'stroke-width': 0.8 }, svgL);
      el('line', { x1: lx(xv), y1: 275 - pl.b, x2: lx(xv), y2: 275 - pl.b + 4, stroke: COL.axis }, svgL);
      txt(svgL, lx(xv), 275 - pl.b + 14, xv > 0 ? `+${xv}` : `${xv}`, { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });
    el('line', { x1: pl.l, y1: 275 - pl.b, x2: 430 - pl.r, y2: 275 - pl.b, stroke: COL.axis }, svgL);
    txt(svgL, (pl.l + 430 - pl.r) / 2, 270, 'Wrist height relative to shared mean (cm)', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });

    const drawBell = (s, col, isPlaying) => {
      let d = '';
      for (let i = 0; i <= 140; i++) {
        const x = -3.5 + (7.0 * i) / 140;
        d += (i === 0 ? 'M ' : 'L ') + `${lx(x).toFixed(1)} ${ly(gauss(x, s)).toFixed(1)} `;
      }
      const dFill = d + `L ${lx(3.5).toFixed(1)} ${(275 - pl.b).toFixed(1)} L ${lx(-3.5).toFixed(1)} ${(275 - pl.b).toFixed(1)} Z`;
      el('path', { d: dFill, fill: col, 'fill-opacity': isPlaying ? 0.14 : 0.05 }, svgL);
      const attrs = { d, fill: 'none', stroke: col, 'stroke-width': isPlaying ? 2.8 : 2.1 };
      if (!isPlaying) attrs['stroke-dasharray'] = '6,4';
      el('path', attrs, svgL);
    };

    // Draw predictor first, active player on top
    if (isBA) {
      drawBell(sigA, COL.navy, false);
      drawBell(sigB, COL.teal, true);
    } else {
      drawBell(sigB, COL.teal, false);
      drawBell(sigA, COL.navy, true);
    }

    txt(svgL, lx(0.32), ly(gauss(0, sigA)) + 6, `$A$ ($\\sigma=${sigA.toFixed(2)}$)`, { 'text-anchor': 'start', fill: COL.navy, 'font-weight': 700, 'font-size': 10.0 });
    txt(svgL, lx(1.15), Math.min(275 - pl.b - 18, ly(gauss(1.0, sigB)) - 8), `$B$ ($\\sigma=${sigB.toFixed(2)}$)`, { 'text-anchor': 'start', fill: COL.teal, 'font-weight': 700, 'font-size': 10.0 });

    // --- RIGHT PANEL: Exact convex bowl F(v) = -0.5 ln v & vertical tangent gap ---
    clear(svgR);
    const pr = { l: 46, r: 20, t: 24, b: 38 };
    const vMin = 0.12, vMax = 1.85;
    const yMin = -0.95, yMax = 1.25;
    const rx = v => pr.l + ((v - vMin) / (vMax - vMin)) * (430 - pr.l - pr.r);
    const ry = y => (275 - pr.b) - ((y - yMin) / (yMax - yMin)) * (275 - pr.t - pr.b);

    [-0.5, 0.0, 0.5, 1.0].forEach(yv => {
      el('line', { x1: pr.l, y1: ry(yv), x2: 430 - pr.r, y2: ry(yv), stroke: COL.grid, 'stroke-width': 0.9 }, svgR);
      txt(svgR, pr.l - 6, ry(yv) + 3.5, yv.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2 });
    });
    [0.25, 0.75, 1.25, 1.75].forEach(vv => {
      el('line', { x1: rx(vv), y1: pr.t, x2: rx(vv), y2: 275 - pr.b, stroke: COL.grid, 'stroke-width': 0.8 }, svgR);
      el('line', { x1: rx(vv), y1: 275 - pr.b, x2: rx(vv), y2: 275 - pr.b + 4, stroke: COL.axis }, svgR);
      txt(svgR, rx(vv), 275 - pr.b + 14, vv.toFixed(2), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });
    el('line', { x1: pr.l, y1: 275 - pr.b, x2: 430 - pr.r, y2: 275 - pr.b, stroke: COL.axis }, svgR);
    el('line', { x1: pr.l, y1: pr.t, x2: pr.l, y2: 275 - pr.b, stroke: COL.axis }, svgR);
    txt(svgR, (pr.l + 430 - pr.r) / 2, 270, 'Strike variance $v = \\sigma^2\\ (\\mathrm{cm}^2)$', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    txt(svgR, 14, 138, '$F(v) = -\\tfrac{1}{2}\\ln v$', { transform: 'rotate(-90 14 138)', 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });

    // Convex curve F(v) = -0.5 ln v
    let dCurve = '';
    for (let i = 0; i <= 120; i++) {
      const v = vMin + ((vMax - vMin) * i) / 120;
      const y = Fv(v);
      if (y >= yMin && y <= yMax) dCurve += (dCurve ? 'L ' : 'M ') + `${rx(v).toFixed(1)} ${ry(y).toFixed(1)} `;
    }
    el('path', { d: dCurve, fill: 'none', stroke: COL.navy, 'stroke-width': 2.5 }, svgR);

    // Tangent line at predictor variance wPred
    const tanPts = [];
    for (let i = 0; i <= 80; i++) {
      const v = vMin + ((vMax - vMin) * i) / 80;
      const y = Fv(wPred) + dFv(wPred) * (v - wPred);
      if (y >= yMin && y <= yMax) tanPts.push([v, y]);
    }
    if (tanPts.length >= 2) {
      el('line', {
        x1: rx(tanPts[0][0]), y1: ry(tanPts[0][1]),
        x2: rx(tanPts[tanPts.length - 1][0]), y2: ry(tanPts[tanPts.length - 1][1]),
        stroke: gapCol, 'stroke-width': 1.6, 'stroke-dasharray': '5,4'
      }, svgR);
    }

    // Vertical Bregman gap at player variance vPlay
    const yTop = Fv(vPlay);
    const yBot = Fv(wPred) + dFv(wPred) * (vPlay - wPred);
    const klNow = klVar(vPlay, wPred);
    el('line', { x1: rx(vPlay), y1: ry(Math.max(yMin, yBot)), x2: rx(vPlay), y2: ry(yTop), stroke: gapCol, 'stroke-width': 4.0, 'stroke-linecap': 'round' }, svgR);
    el('circle', { cx: rx(vPlay), cy: ry(Math.max(yMin, yBot)), r: 3.8, fill: '#fff', stroke: gapCol, 'stroke-width': 2 }, svgR);

    if (Math.abs(ry(yTop) - ry(Math.max(yMin, yBot))) > 12) {
      const side = vPlay > 0.9 ? 10 : 10;
      txt(svgR, Math.min(395, rx(vPlay) + side), 0.5 * (ry(yTop) + ry(Math.max(yMin, yBot))) + 3,
        `$${klNow.toFixed(3)}$ nats`,
        { 'text-anchor': 'start', fill: gapCol, 'font-weight': 700, 'font-size': 10.0, 'paint-order': 'stroke' });
    }

    // Points A (vA = 0.25) and B (vB = sigB^2)
    el('circle', { cx: rx(vA), cy: ry(Fv(vA)), r: 6.5, fill: COL.navy, stroke: '#fff', 'stroke-width': 2 }, svgR);
    txt(svgR, rx(vA) + 12, ry(Fv(vA)) - 9, '$A\\ (v_A)$', { 'text-anchor': 'start', fill: COL.navy, 'font-weight': 700, 'font-size': 10.0 });

    el('circle', { cx: rx(vB), cy: ry(Fv(vB)), r: 6.5, fill: COL.teal, stroke: '#fff', 'stroke-width': 2 }, svgR);
    txt(svgR, rx(vB), ry(Fv(vB)) - 12, '$B\\ (v_B)$', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 10.0 });

    const klBA = klVar(vB, vA);
    const klAB = klVar(vA, vB);
    const ratio = klAB > 1e-6 ? klBA / klAB : 1.0;

    makeChips(readout, [
      { k: '$B$ plays, $A$ predicts $D_{\\mathrm{KL}}(B\\|A)$', v: `${klBA.toFixed(4)} nats`, cls: 'red' },
      { k: '$A$ plays, $B$ predicts $D_{\\mathrm{KL}}(A\\|B)$', v: `${klAB.toFixed(4)} nats`, cls: 'amber' },
      { k: 'Asymmetry ratio', v: `${ratio.toFixed(2)}×`, cls: 'teal' },
      { k: 'Active tangent anchor $w$', v: isBA ? `$v_A = ${vA.toFixed(2)}$ (steep)` : `$v_B = ${vB.toFixed(2)}$ (shallow)` }
    ]);
  }

  roleBtns.forEach(b => b.addEventListener('click', () => {
    role = b.dataset.role;
    roleBtns.forEach(x => x.classList.toggle('active', x === b));
    render();
  }));
  sigSl.addEventListener('input', () => { sigB = Number(sigSl.value) / 100; render(); });

  render();
}

/* ==========================================================================
   MODULE 6A: ANIMATED SEMICIRCLE -> STRAIGHT-LINE COORDINATE MORPH
   ========================================================================== */
function initModule5Morph() {
  const svgL = document.getElementById('m5m-svg-left');
  const svgR = document.getElementById('m5m-svg-right');
  const morphBtns = Array.from(document.querySelectorAll('#m5m-morph-btns .pill'));
  const muSl = document.getElementById('m5m-mu');
  const sigSl = document.getElementById('m5m-sig');
  const muVal = document.getElementById('m5m-mu-val');
  const sigVal = document.getElementById('m5m-sig-val');
  const lTitle = document.getElementById('m5m-l-title');
  const readout = document.getElementById('m5m-readout');

  const THR = Math.log(4) / 3; // 0.462098 cm^2
  const CUT = Math.sqrt(THR);  // 0.679778 cm
  let qMu = 0.42;
  let qSig = 0.40;
  let morph = 0; // 0 = (mu, sigma), 1 = (mu, mu^2 + sigma^2)
  let animId = 0;
  let dragging = false;

  // Deterministic 37 pianist clouds (zero dots ever switch group under morph!)
  const CLOUD_PTS = [];
  for (let j = 0; j < 37; j++) {
    const mu = 1.96 * ((0.11 + j * 0.7548776662) % 1) - 0.98;
    const sig = 0.13 + 0.88 * ((0.39 + j * 0.569840291) % 1);
    CLOUD_PTS.push([mu, sig]);
  }

  const pl = { l: 48, r: 22, t: 24, b: 42 };
  const W_L = 460 - pl.l - pl.r;
  const H_L = 290 - pl.t - pl.b;
  const lx = mu => pl.l + ((mu + 1.08) / 2.16) * W_L;
  const unmapX = px => ((px - pl.l) / W_L) * 2.16 - 1.08;
  const ly = (mu, sig, m) => {
    const yNorm = (1 - m) * (sig / 1.15) + m * ((mu * mu + sig * sig) / 2.17);
    return (290 - pl.b) - Math.min(1.04, Math.max(0, yNorm)) * H_L;
  };
  const klToW = (mu, sig, w) => 0.5 * (Math.log(w / (sig * sig)) + (mu * mu + sig * sig) / w - 1.0);

  function render() {
    muVal.textContent = (qMu >= 0 ? '+' : '') + qMu.toFixed(2);
    sigVal.textContent = qSig.toFixed(2);

    setTex(lTitle, morph > 0.5
      ? 'Nearest Model in $(\\mu, \\mu^2 + \\sigma^2)$: Straight Horizontal Wall'
      : 'Nearest Model in $(\\mu, \\sigma)$: Curved Semicircle Boundary');

    // --- LEFT PANEL: Animated Coordinate Morph ---
    clear(svgL);

    // Gray infeasible region background (visible beneath m_2 = mu^2 when morph > 0)
    el('rect', { x: pl.l, y: pl.t, width: W_L, height: H_L, fill: '#ebe8e1', rx: 3 }, svgL);

    const botPts = [];
    for (let i = 0; i <= 100; i++) {
      const mu = -1.08 + (2.16 * i) / 100;
      botPts.push([lx(mu), ly(mu, 0, morph)]);
    }
    const arcPts = [];
    for (let i = 0; i <= 120; i++) {
      const th = -0.5 * Math.PI + (Math.PI * i) / 120;
      const mu = CUT * Math.sin(th);
      const sig = CUT * Math.cos(th);
      arcPts.push([lx(mu), ly(mu, sig, morph)]);
    }
    const lowPts = [];
    for (let i = 0; i <= 80; i++) {
      const mu = -CUT + (2 * CUT * i) / 80;
      lowPts.push([lx(mu), ly(mu, 0, morph)]);
    }

    // Feasible B region (warm soft tint above parabola)
    const dB = `M ${pl.l} ${pl.t} ` + botPts.map(p => `L ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ` L ${pl.l + W_L} ${pl.t} Z`;
    el('path', { d: dB, fill: '#f9ebe4' }, svgL);

    // Feasible A region (teal tint inside arc / below horizontal line)
    const dA = [...lowPts, ...arcPts.slice().reverse()].map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ') + ' Z';
    el('path', { d: dA, fill: '#dff1ec' }, svgL);

    // Feasibility lower curve m_2 = mu^2
    el('path', { d: botPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' '), fill: 'none', stroke: '#94a3b8', 'stroke-width': 1.4 }, svgL);
    if (morph > 0.65) {
      txt(svgL, pl.l + W_L - 6, 290 - pl.b - 7, 'infeasible ($m_2 < \\mu^2$)', { 'text-anchor': 'end', fill: COL.slate, 'font-size': 8.8 });
    }

    // Decision boundary curve (semicircle -> straight line!)
    el('path', { d: arcPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' '), fill: 'none', stroke: COL.navy, 'stroke-width': 2.6 }, svgL);

    // Region badges
    txt(svgL, pl.l + W_L - 8, pl.t + 16, '$B$ region', { 'text-anchor': 'end', fill: COL.red, 'font-weight': 700, 'font-size': 10.2 });
    txt(svgL, lx(0), ly(0, 0.47, morph), '$A$ region', { 'text-anchor': 'middle', fill: COL.teal, 'font-weight': 700, 'font-size': 10.0, 'paint-order': 'stroke' });

    // Y-axis ticks (clean at endpoints morph=0 or morph=1)
    if (morph < 0.08 || morph > 0.92) {
      const isMom = morph > 0.5;
      const ticks = isMom ? [0.5, 1.0, 1.5, 2.0] : [0.2, 0.5, 0.8, 1.0];
      const maxY = isMom ? 2.17 : 1.15;
      ticks.forEach(zv => {
        const py = (290 - pl.b) - (zv / maxY) * H_L;
        el('line', { x1: pl.l - 4, y1: py, x2: pl.l, y2: py, stroke: COL.axis }, svgL);
        txt(svgL, pl.l - 7, py + 3.5, zv.toFixed(1), { 'text-anchor': 'end', fill: COL.slate, 'font-size': 9.2 });
      });
    }
    [-1, -0.5, 0, 0.5, 1].forEach(mv => {
      el('line', { x1: lx(mv), y1: 290 - pl.b, x2: lx(mv), y2: 290 - pl.b + 4, stroke: COL.axis }, svgL);
      txt(svgL, lx(mv), 290 - pl.b + 15, mv === 0 ? '0' : (mv > 0 ? `+${mv}` : `${mv}`), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.2 });
    });
    el('line', { x1: pl.l, y1: 290 - pl.b, x2: pl.l + W_L, y2: 290 - pl.b, stroke: COL.axis }, svgL);
    el('line', { x1: pl.l, y1: pl.t, x2: pl.l, y2: 290 - pl.b, stroke: COL.axis }, svgL);
    txt(svgL, pl.l + W_L / 2, 284, 'Mean wrist height $\\mu$ (cm)', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.8 });
    txt(svgL, 14, pl.t + H_L / 2, morph > 0.5 ? 'Second moment $\\mu^2 + \\sigma^2$' : 'Spread $\\sigma$ (cm)', {
      transform: `rotate(-90 14 ${pl.t + H_L / 2})`, 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.6
    });

    // 37 pianist clouds (zero dots cross!)
    CLOUD_PTS.forEach(([mu, sig]) => {
      const inA = mu * mu + sig * sig < THR;
      el('circle', {
        cx: lx(mu).toFixed(1), cy: ly(mu, sig, morph).toFixed(1), r: 3.4,
        fill: inA ? COL.teal : COL.red, stroke: '#fff', 'stroke-width': 0.9, 'fill-opacity': 0.85
      }, svgL);
    });

    // Draggable query ring
    const qx = lx(qMu), qy = ly(qMu, qSig, morph);
    const h = el('circle', { cx: qx, cy: qy, r: 9.5, fill: '#fff', stroke: COL.navy, 'stroke-width': 2.5, class: 'drag-handle' }, svgL);
    h.dataset.query = '1';
    el('circle', { cx: qx, cy: qy, r: 4.5, fill: COL.navy, 'pointer-events': 'none' }, svgL);

    // --- RIGHT PANEL: Invariant KL scores + m_2 gauge ---
    clear(svgR);
    const klA = klToW(qMu, qSig, 0.25);
    const klB = klToW(qMu, qSig, 1.00);
    const m2 = qMu * qMu + qSig * qSig;
    const win = Math.abs(m2 - THR) < 1e-4 ? 'Tie' : (m2 < THR ? 'Model A (narrow)' : 'Model B (wide)');

    const maxKL = Math.max(klA, klB, 1.2) * 1.18;
    const bL = 22, bW = 304;
    const rows = [
      { lbl: '$D_{\\mathrm{KL}}(P \\| A)$ · narrow model ($w_A = 0.25$)', val: klA, col: COL.teal, active: m2 < THR },
      { lbl: '$D_{\\mathrm{KL}}(P \\| B)$ · wide model ($w_B = 1.00$)', val: klB, col: COL.red, active: m2 >= THR }
    ];
    rows.forEach((r, idx) => {
      const y = 34 + idx * 54;
      txt(svgR, bL, y - 6, r.lbl, { 'text-anchor': 'start', fill: r.active ? r.col : COL.slate, 'font-weight': r.active ? 700 : 600, 'font-size': 10.0 });
      el('rect', { x: bL, y, width: bW, height: 20, rx: 4, fill: '#f1f5f9' }, svgR);
      el('rect', { x: bL, y, width: Math.max(5, (r.val / maxKL) * bW), height: 20, rx: 4, fill: r.col, 'fill-opacity': r.active ? 0.88 : 0.34 }, svgR);
      txt(svgR, bL + bW + 8, y + 14, `${r.val.toFixed(3)}`, { 'text-anchor': 'start', fill: r.col, 'font-weight': 700, 'font-size': 10.5 });
    });

    // Bottom half: Second moment m_2 = mu^2 + sigma^2 threshold gauge
    el('line', { x1: 22, y1: 152, x2: 382, y2: 152, stroke: '#e2e8f0' }, svgR);
    txt(svgR, 22, 171, 'Exact Decision Rule: Second Moment $m_2 = \\mu^2 + \\sigma^2$', { 'text-anchor': 'start', fill: COL.navy, 'font-weight': 700, 'font-size': 10.2 });

    const gL = 26, gR = 374, gY = 208, gMax = 1.85;
    const gx = v => gL + (Math.min(gMax, Math.max(0, v)) / gMax) * (gR - gL);

    el('rect', { x: gL, y: gY - 10, width: gx(THR) - gL, height: 20, rx: 4, fill: '#dff1ec', stroke: COL.teal, 'stroke-width': 1 }, svgR);
    el('rect', { x: gx(THR), y: gY - 10, width: gR - gx(THR), height: 20, rx: 4, fill: '#f9ebe4', stroke: COL.red, 'stroke-width': 1 }, svgR);
    txt(svgR, gL + 4, gY - 16, '$A$ wins', { 'text-anchor': 'start', fill: COL.teal, 'font-weight': 700, 'font-size': 9.4 });
    txt(svgR, gR - 4, gY - 16, '$B$ wins', { 'text-anchor': 'end', fill: COL.red, 'font-weight': 700, 'font-size': 9.4 });

    // Tie threshold line
    el('line', { x1: gx(THR), y1: gY - 18, x2: gx(THR), y2: gY + 18, stroke: COL.navy, 'stroke-width': 2.0, 'stroke-dasharray': '4,3' }, svgR);
    txt(svgR, gx(THR) + 6, gY - 16, `Tie $m_2 = ${THR.toFixed(3)}$`, { 'text-anchor': 'start', fill: COL.navy, 'font-weight': 700, 'font-size': 9.3 });

    // Query marker on m_2 gauge
    el('circle', { cx: gx(m2), cy: gY, r: 7.5, fill: '#fff', stroke: COL.navy, 'stroke-width': 2.5 }, svgR);
    el('circle', { cx: gx(m2), cy: gY, r: 3.5, fill: COL.navy }, svgR);
    txt(svgR, gx(m2), gY + 38, `Query $m_2 = ${m2.toFixed(3)}\\ \\mathrm{cm}^2$`, { 'text-anchor': m2 < 0.35 ? 'start' : (m2 > 1.45 ? 'end' : 'middle'), fill: COL.navy, 'font-weight': 700, 'font-size': 9.8 });

    [0, 0.5, 1.0, 1.5].forEach(tv => {
      el('line', { x1: gx(tv), y1: gY + 14, x2: gx(tv), y2: gY + 19, stroke: COL.axis }, svgR);
      txt(svgR, gx(tv), gY + 28, tv.toFixed(1), { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 8.8 });
    });

    txt(svgR, 200, 276, 'Morphing the axis moves dots vertically without altering either KL score', { 'text-anchor': 'middle', fill: COL.slate, 'font-size': 9.3 });

    makeChips(readout, [
      { k: 'Closest model', v: win, cls: m2 < THR ? 'teal' : 'red' },
      { k: '$D_{\\mathrm{KL}}(P\\|A)$', v: `${klA.toFixed(3)} nats`, cls: 'teal' },
      { k: '$D_{\\mathrm{KL}}(P\\|B)$', v: `${klB.toFixed(3)} nats`, cls: 'red' },
      { k: 'Second moment $m_2 = \\mu^2 + \\sigma^2$', v: `${m2.toFixed(3)} cm²`, cls: 'amber' },
      { k: 'Players switching group on morph', v: '0 / 37 (exact invariance)' }
    ]);
  }

  function animateMorph(target) {
    if (animId) cancelAnimationFrame(animId);
    const start = morph;
    const t0 = performance.now();
    const dur = 560;
    const step = now => {
      const u = Math.min(1, Math.max(0, (now - t0) / dur));
      const ease = u * u * (3 - 2 * u);
      morph = u === 1 ? target : start + (target - start) * ease;
      render();
      if (u < 1) animId = requestAnimationFrame(step);
      else animId = 0;
    };
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      morph = target; render();
    } else {
      animId = requestAnimationFrame(step);
    }
  }

  morphBtns.forEach(b => b.addEventListener('click', () => {
    const target = Number(b.dataset.morph);
    morphBtns.forEach(x => x.classList.toggle('active', x === b));
    animateMorph(target);
  }));
  muSl.addEventListener('input', () => { qMu = Number(muSl.value) / 100; render(); });
  sigSl.addEventListener('input', () => { qSig = Number(sigSl.value) / 100; render(); });

  svgL.addEventListener('pointerdown', e => {
    if (e.target.dataset && e.target.dataset.query) {
      dragging = true;
      svgL.setPointerCapture(e.pointerId);
    }
  });
  svgL.addEventListener('pointermove', e => {
    if (!dragging) return;
    const pt = svgPoint(svgL, e);
    qMu = Math.max(-0.92, Math.min(0.92, unmapX(pt.x)));
    const yNorm = Math.max(0.05, Math.min(1.0, (290 - pl.b - pt.y) / H_L));
    if (morph < 0.5) {
      qSig = Math.max(0.10, Math.min(1.04, yNorm * 1.15));
    } else {
      const m2Target = yNorm * 2.17;
      qSig = Math.max(0.10, Math.min(1.04, Math.sqrt(Math.max(0.01, m2Target - qMu * qMu))));
    }
    muSl.value = Math.round(qMu * 100);
    sigSl.value = Math.round(qSig * 100);
    render();
  });
  svgL.addEventListener('pointerup', () => { dragging = false; });

  render();
}

/* ==========================================================================
   BOOT
   ========================================================================== */
function bootPrimer() {
  if (window.MathStage) window.MathStage.initStaticStages();
  initModule1Chart();
  initModule1Swirl();
  initModule1Volume();
  initModuleLengthEnergy();
  initModuleHauberg();
  initModule2();
  initModule3KLGap();
  initModule3();
  initModule4();
  initModule5Morph();
  initModule5();
  initModule6();
  renderInlineMath(document.body);
}

window.addEventListener('DOMContentLoaded', () => {
  if (window.katex) {
    bootPrimer();
  } else {
    const t = setInterval(() => {
      if (window.katex) { clearInterval(t); bootPrimer(); }
    }, 40);
  }
});
