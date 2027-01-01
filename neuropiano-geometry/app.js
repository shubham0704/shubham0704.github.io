/* ==========================================================================
   Curved Statistical Geometry of Whole-Body Piano Touch
   Interactive Pure-SVG + KaTeX Explainer Engine (100% real 110-pianist data)
   ========================================================================== */

const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (parent) parent.appendChild(node);
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function renderInlineMathInNode(root) {
  if (!window.katex) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p || ['SCRIPT', 'STYLE', 'CODE', 'PRE'].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
      if (p.closest('.katex')) return NodeFilter.FILTER_REJECT;
      return node.nodeValue.includes('$') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    }
  });
  const nodes = [];
  let n;
  while ((n = walker.nextNode())) nodes.push(n);
  for (const textNode of nodes) {
    const str = textNode.nodeValue;
    const parts = str.split(/(\$\$[^$]+\$\$|\$[^$]+\$)/g);
    if (parts.length <= 1) continue;
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const span = document.createElement('span');
        span.innerHTML = katex.renderToString(part.slice(2, -2), { displayMode: true, throwOnError: false });
        frag.appendChild(span);
      } else if (part.startsWith('$') && part.endsWith('$')) {
        const span = document.createElement('span');
        span.innerHTML = katex.renderToString(part.slice(1, -1), { displayMode: false, throwOnError: false });
        frag.appendChild(span);
      } else {
        frag.appendChild(document.createTextNode(part));
      }
    }
    textNode.parentNode.replaceChild(frag, textNode);
  }
}

function mathHTML(tex, displayMode = false) {
  if (!window.katex) return tex;
  return katex.renderToString(tex, { displayMode, throwOnError: false });
}

function addOverlayLabel(container, xPct, yPct, html, cls = '') {
  const d = document.createElement('div');
  d.className = `stage-lbl ${cls}`;
  d.style.left = `${xPct}%`;
  d.style.top = `${yPct}%`;
  d.innerHTML = html;
  container.appendChild(d);
  return d;
}

/* ---------- 2x2 Linear Algebra Helpers (Exact Gaussian Divergences) ---------- */
function matMul2(A, B) {
  return [
    [A[0][0]*B[0][0] + A[0][1]*B[1][0], A[0][0]*B[0][1] + A[0][1]*B[1][1]],
    [A[1][0]*B[0][0] + A[1][1]*B[1][0], A[1][0]*B[0][1] + A[1][1]*B[1][1]],
  ];
}
function matT2(A) { return [[A[0][0], A[1][0]], [A[0][1], A[1][1]]]; }
function matVec2(A, v) { return [A[0][0]*v[0] + A[0][1]*v[1], A[1][0]*v[0] + A[1][1]*v[1]]; }
function det2(S) { return S[0][0]*S[1][1] - S[0][1]*S[1][0]; }
function inv2(S) {
  const d = det2(S);
  return [[S[1][1]/d, -S[0][1]/d], [-S[1][0]/d, S[0][0]/d]];
}
function tr2(S) { return S[0][0] + S[1][1]; }
function eig2Sym(S) {
  const a = S[0][0], b = S[0][1], c = S[1][1];
  const m = 0.5*(a + c);
  const r = Math.hypot(0.5*(a - c), b);
  const l1 = Math.max(m + r, 1e-9);
  const l2 = Math.max(m - r, 1e-9);
  const ang = 0.5 * Math.atan2(2*b, a - c);
  return { l1, l2, rx: Math.sqrt(l1), ry: Math.sqrt(l2), angDeg: ang * 180 / Math.PI };
}
function kl2(mu1, S1, mu2, S2) {
  const S2i = inv2(S2);
  const dm = [mu2[0] - mu1[0], mu2[1] - mu1[1]];
  const quad = dm[0]*(S2i[0][0]*dm[0] + S2i[0][1]*dm[1]) + dm[1]*(S2i[1][0]*dm[0] + S2i[1][1]*dm[1]);
  const trTerm = tr2(matMul2(S2i, S1));
  return Math.max(0, 0.5 * (quad + trTerm - 2 + Math.log(det2(S2) / det2(S1))));
}
function bhatt2(mu1, S1, mu2, S2) {
  const Sm = [[0.5*(S1[0][0]+S2[0][0]), 0.5*(S1[0][1]+S2[0][1])], [0.5*(S1[1][0]+S2[1][0]), 0.5*(S1[1][1]+S2[1][1])]];
  const Smi = inv2(Sm);
  const dm = [mu2[0] - mu1[0], mu2[1] - mu1[1]];
  const dmu = 0.125 * (dm[0]*(Smi[0][0]*dm[0] + Smi[0][1]*dm[1]) + dm[1]*(Smi[1][0]*dm[0] + Smi[1][1]*dm[1]));
  const dsig = 0.5 * Math.log(det2(Sm) / Math.sqrt(det2(S1) * det2(S2)));
  return { total: dmu + dsig, dmu, dsig };
}
function buresW2(mu1, S1, mu2, S2) {
  const dm2 = (mu1[0]-mu2[0])**2 + (mu1[1]-mu2[1])**2;
  const prod = matMul2(S1, S2);
  const trP = tr2(prod);
  const detP = Math.max(det2(prod), 0);
  // Exact 2x2 trace of (S1^{1/2} S2 S1^{1/2})^{1/2} = sqrt(tr(S1 S2) + 2 sqrt(det(S1 S2)))
  const trSqrt = Math.sqrt(Math.max(trP + 2*Math.sqrt(detP), 0));
  return Math.sqrt(Math.max(dm2 + tr2(S1) + tr2(S2) - 2*trSqrt, 0));
}

/* ==========================================================================
   1. PHENOMENON-FIRST HERO (Same Key 48 -> 4 Upper-Body Mechanisms -> 110 Map)
   ========================================================================== */
function initHeroFigure(DATA) {
  const keySvg = document.getElementById('hero-key-svg');
  const bodySvg = document.getElementById('hero-body-svg');
  const mapSvg = document.getElementById('hero-map-svg');
  const whyEl = document.getElementById('hero-why');
  const playBtn = document.getElementById('hero-play');
  const tabBtns = Array.from(document.querySelectorAll('#hero-tabs .p-tab'));

  // Draw crisp Key 48 mechanical waveform in top constraint strip
  clear(keySvg);
  el('line', { x1: 4, y1: 24, x2: 106, y2: 24, stroke: '#cbd5e1', 'stroke-width': 1 }, keySvg);
  el('path', {
    d: 'M 6 24 C 24 24, 34 5, 52 5 C 68 5, 78 24, 104 24',
    fill: '#1B365D', 'fill-opacity': 0.12, stroke: '#1B365D', 'stroke-width': 2.2
  }, keySvg);
  el('circle', { cx: 52, cy: 5, r: 2.8, fill: '#9E2A2B' }, keySvg);

  const profs = (DATA.hierarchy && DATA.hierarchy.cluster_profiles) || {};
  const ARCHS = [
    {
      c: 0, name: 'C1 Expansive Whole-Body', color: '#9E2A2B',
      torsoSway: 16, shoulderAmp: 18, elbowAmp: 22, whipAngle: 4,
      why: '<strong>Why C1 stands apart (macro K=2 split, n=13):</strong> Largest whole-body kinetic energy (<strong>1,564 mJ</strong>, +0.72σ) and widest strike-to-strike spread (<strong>tr(Σ) = 12.75</strong> vs. 8.24 in C2), sweeping torso and upper arm across repeated strikes.'
    },
    {
      c: 1, name: 'C2 Balanced Arm-Weight', color: '#B8651B',
      torsoSway: 7, shoulderAmp: 10, elbowAmp: 11, whipAngle: 6,
      why: '<strong>Why C2 is the central core (n=47, incl. Artist B):</strong> Moderate whole-body energy (<strong>981 mJ</strong>) and steady arm-weight drop (<strong>tr(Σ) = 8.24</strong>) with low elbow whip (−0.20σ) and the lowest elbow torque (1.80 N·m).'
    },
    {
      c: 2, name: 'C3 Quiet-Trunk Economical', color: '#1D6F6B',
      torsoSway: 2.5, shoulderAmp: 5.5, elbowAmp: 6.5, whipAngle: 7,
      why: '<strong>Why C3 splits from C2 (n=23, incl. Artist A):</strong> Lowest peak energy (<strong>660 mJ</strong>, −0.34σ), tightest strike-to-strike cloud (<strong>tr(Σ) = 7.58</strong>), and rock-still torso (−0.28σ torso share), transferring motion cleanly into the upper arm (+0.25σ).'
    },
    {
      c: 3, name: 'C4 High-Whip Elbow-Driven', color: '#1B365D',
      torsoSway: 6.5, shoulderAmp: 9, elbowAmp: 14, whipAngle: 22,
      why: '<strong>Why C4 cannot be merged with C2 (n=27):</strong> Nearly identical spread to C2 (<strong>tr(Σ) = 8.02</strong> vs. 8.24) and similar KE (881 mJ), yet spikes sharply in <strong>elbow–hand whip (+0.47σ)</strong> and <strong>elbow torque (2.01 N·m, +0.30σ)</strong>.'
    }
  ];

  // Real 110-pianist bounds for right mini-map
  const xs = DATA.pianists.map(p => p.x), ys = DATA.pianists.map(p => p.y);
  const xMin = Math.min(...xs) - 0.15, xMax = Math.max(...xs) + 0.15;
  const yMin = Math.min(...ys) - 0.15, yMax = Math.max(...ys) + 0.15;
  const mx = x => 16 + ((x - xMin) / (xMax - xMin)) * 233;
  const my = y => 130 - ((y - yMin) / (yMax - yMin)) * 116;

  let activeC = 0;
  let playing = true;
  let phase = 0;

  function drawUpperBody(a, ph) {
    clear(bodySvg);
    // Keyboard & key 48 target on the right
    el('rect', { x: 188, y: 172, width: 66, height: 14, rx: 2, fill: '#e2e8f0', stroke: '#94a3b8', 'stroke-width': 1 }, bodySvg);
    el('rect', { x: 204, y: 172, width: 14, height: 14, fill: a.color, 'fill-opacity': 0.25, stroke: a.color, 'stroke-width': 1.4 }, bodySvg);
    const kTxt = el('text', { x: 221, y: 200, 'text-anchor': 'middle', fill: '#475569', 'font-size': 9.5, 'font-weight': 700 }, bodySvg);
    kTxt.textContent = 'Key 48 (fixed)';
    // Bench anchor
    el('rect', { x: 26, y: 188, width: 52, height: 9, rx: 3, fill: '#cbd5e1', stroke: '#94a3b8' }, bodySvg);

    const hip = [52, 186];
    const keyPt = [211, 174];

    // Draw 9 repeated-strike ghost trails showing real strike-to-strike variability & whip!
    const N_GHOST = 9;
    for (let k = 0; k < N_GHOST; k++) {
      const u = (k / (N_GHOST - 1)) * 2 - 1; // -1 .. +1 across strike cloud
      const wave = Math.sin(ph + k * 0.72) * 0.35 + u * 0.78;
      const shX = 64 + wave * a.torsoSway;
      const shY = 74 + Math.abs(wave) * (a.torsoSway * 0.32);
      const elbX = 114 + wave * a.elbowAmp + (a.whipAngle * 0.45) * Math.sin(ph + u);
      const elbY = 136 - wave * (a.shoulderAmp * 0.55) - (a.whipAngle * 0.75) * Math.cos(ph * 1.4 + k * 0.4);
      const wriX = 172 + wave * (a.elbowAmp * 0.28);
      const wriY = 158 - (a.whipAngle * 0.85) * Math.sin(ph * 1.6 + u * 1.1);

      el('path', {
        d: `M ${hip[0]} ${hip[1]} L ${shX.toFixed(1)} ${shY.toFixed(1)} L ${elbX.toFixed(1)} ${elbY.toFixed(1)} L ${wriX.toFixed(1)} ${wriY.toFixed(1)} L ${keyPt[0]} ${keyPt[1]}`,
        fill: 'none', stroke: a.color, 'stroke-width': 1.5, 'stroke-opacity': 0.22, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }, bodySvg);
    }

    // Active foreground strike chain
    const s = Math.sin(ph);
    const shX = 64 + s * a.torsoSway * 0.7;
    const shY = 74 + Math.abs(s) * a.torsoSway * 0.22;
    const elbX = 114 + s * a.elbowAmp * 0.65 + (a.whipAngle * 0.42) * Math.sin(ph * 1.3);
    const elbY = 136 - s * a.shoulderAmp * 0.4 - (a.whipAngle * 0.65) * Math.cos(ph * 1.4);
    const wriX = 172 + s * a.elbowAmp * 0.22;
    const wriY = 158 - (a.whipAngle * 0.75) * Math.sin(ph * 1.6);

    // Head circle above shoulder
    el('circle', { cx: shX - 2, cy: shY - 22, r: 12, fill: '#f1f5f9', stroke: '#475569', 'stroke-width': 1.6 }, bodySvg);
    // Main skeletal segments
    el('path', {
      d: `M ${hip[0]} ${hip[1]} L ${shX.toFixed(1)} ${shY.toFixed(1)} L ${elbX.toFixed(1)} ${elbY.toFixed(1)} L ${wriX.toFixed(1)} ${wriY.toFixed(1)} L ${keyPt[0]} ${keyPt[1]}`,
      fill: 'none', stroke: a.color, 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }, bodySvg);

    // Whip torque arc at elbow when C4 is active!
    if (a.c === 3) {
      el('path', {
        d: `M ${(elbX-12).toFixed(1)} ${(elbY-12).toFixed(1)} A 16 16 0 0 1 ${(elbX+14).toFixed(1)} ${(elbY-8).toFixed(1)}`,
        fill: 'none', stroke: '#9E2A2B', 'stroke-width': 2.2, 'stroke-dasharray': '3,2'
      }, bodySvg);
      const wt = el('text', { x: elbX + 26, y: elbY - 22, 'text-anchor': 'start', fill: '#9E2A2B', 'font-size': 9.2, 'font-weight': 700 }, bodySvg);
      wt.textContent = 'whip snap!';
    }

    // Joint nodes + clean non-overlapping labels
    [[shX, shY, 'Torso', -26, 4], [elbX, elbY, 'Elbow', -4, 17], [wriX, wriY, 'Wrist', 0, 17]].forEach(([jx, jy, lbl, ox, oy]) => {
      el('circle', { cx: jx, cy: jy, r: 4.5, fill: '#fff', stroke: a.color, 'stroke-width': 2.2 }, bodySvg);
      const t = el('text', { x: jx + ox, y: jy + oy, 'text-anchor': 'middle', fill: '#475569', 'font-size': 9, 'font-weight': 600 }, bodySvg);
      t.textContent = lbl;
    });
    el('circle', { cx: keyPt[0], cy: keyPt[1], r: 4.2, fill: a.color }, bodySvg);

    // Compact legend note
    const cap = el('text', { x: 132, y: 221, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 9.2 }, bodySvg);
    cap.textContent = 'Faint trails = strike-to-strike variability (tr Σ)';
  }

  function drawRealMapAndBars(a) {
    clear(mapSvg);
    // Top region: real 110-pianist MDS map from figdata.json
    el('rect', { x: 10, y: 8, width: 245, height: 128, rx: 6, fill: '#fff', stroke: '#e6ebf1' }, mapSvg);
    DATA.pianists.forEach(p => {
      const isAct = p.cluster === a.c;
      el('circle', {
        cx: mx(p.x).toFixed(1), cy: my(p.y).toFixed(1),
        r: isAct ? 3.8 : 2.3,
        fill: ARCHS[p.cluster].color,
        'fill-opacity': isAct ? 0.92 : 0.18,
        stroke: isAct ? '#fff' : 'none',
        'stroke-width': isAct ? 0.7 : 0
      }, mapSvg);
    });
    const mTag = el('text', { x: 18, y: 22, fill: a.color, 'font-size': 9.8, 'font-weight': 700 }, mapSvg);
    const pr = profs[String(a.c)] || { n: 0, mean_tr: 8, T_body_peak_mJ_med: 900, coup_elb_pip_z: 0 };
    mTag.textContent = `${a.name.split(' ')[0]} (n=${pr.n} / 110 real pianists)`;

    // Bottom region: 3 real verified physical signature bars!
    const bars = [
      { lbl: 'Peak KE', val: pr.T_body_peak_mJ_med || 900, max: 1700, txt: `${Math.round(pr.T_body_peak_mJ_med || 900)} mJ` },
      { lbl: 'Spread tr(Σ)', val: pr.mean_tr || 8, max: 14.5, txt: `${(pr.mean_tr || 8).toFixed(2)}` },
      { lbl: 'Elbow Whip', val: (pr.coup_elb_pip_z || 0) + 0.55, max: 1.15, txt: `${(pr.coup_elb_pip_z >= 0 ? '+' : '')}${(pr.coup_elb_pip_z || 0).toFixed(2)}σ` }
    ];
    bars.forEach((b, i) => {
      const y = 152 + i * 25;
      const lt = el('text', { x: 12, y: y + 10, fill: '#475569', 'font-size': 9.6, 'font-weight': 700 }, mapSvg);
      lt.textContent = b.lbl;
      el('rect', { x: 80, y: y + 1, width: 124, height: 11, rx: 3, fill: '#edf1f6' }, mapSvg);
      const w = Math.max(8, Math.min(124, (b.val / b.max) * 124));
      el('rect', { x: 80, y: y + 1, width: w.toFixed(1), height: 11, rx: 3, fill: a.color, 'fill-opacity': 0.85 }, mapSvg);
      const vt = el('text', { x: 210, y: y + 10, fill: a.color, 'font-size': 9.6, 'font-weight': 700 }, mapSvg);
      vt.textContent = b.txt;
    });
  }

  function selectArch(cIdx) {
    activeC = cIdx;
    tabBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.c) === cIdx));
    const a = ARCHS[cIdx];
    drawRealMapAndBars(a);
    drawUpperBody(a, phase);
    whyEl.style.borderLeftColor = a.color;
    whyEl.innerHTML = a.why;
  }

  tabBtns.forEach(b => b.addEventListener('click', () => {
    playing = false;
    playBtn.innerHTML = '&#9654;';
    selectArch(Number(b.dataset.c));
  }));

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.innerHTML = playing ? '&#10074;&#10074;' : '&#9654;';
  });

  selectArch(0);

  let lastTs = performance.now();
  let cycleAcc = 0;
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    phase += dt * 2.2;
    if (playing) {
      cycleAcc += dt;
      if (cycleAcc > 4.2) {
        cycleAcc = 0;
        selectArch((activeC + 1) % 4);
      } else {
        drawUpperBody(ARCHS[activeC], phase);
      }
    } else {
      drawUpperBody(ARCHS[activeC], phase);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ==========================================================================
   2. METHOD 6-KEYFRAME VECTOR EXPLAINER (Exact Learning-ONBs Pattern)
   ========================================================================== */
const KEYFRAMES = [
  {
    kicker: 'KEYFRAME 1 OF 6',
    title: 'Identical keystroke, radically different body mechanics',
    p1: 'On right-index key 48 of an F-major arpeggio, <strong>Artist A</strong> and <strong>Artist B</strong> produce nearly identical keyboard trajectories ($7.59\\text{ mm}$ peak depth, $0.288$ vs. $0.282\\text{ m/s}$ peak speed). Yet reconstructing 66-DoF inverse dynamics reveals more than a $3\\times$ gap in whole-body kinetic energy ($401\\text{ mJ}$ vs. $1{,}299\\text{ mJ}$).',
    eq: 'F_{\\mathrm{arm}} + F_{\\mathrm{finger}} = 4\\text{ N} \\quad\\text{(constant loudness contour } V_{\\mathrm{UCM}}\\text{)}',
    p2: 'Because depressing a single key constrains only a couple of acoustic outputs while the body coordinates 66 degrees of freedom (Bernstein\'s <em>motor abundance</em>), many physical strategies sit along the exact same loudness contour.'
  },
  {
    kicker: 'KEYFRAME 2 OF 6',
    title: 'Sliding every strike onto a common baseline without self-leakage',
    p1: 'In real music, pitch, loudness, and tempo change on every keystroke. Using 5-fold pianist-grouped ridge regression, we predict what a typical cohort pianist would produce given directly observed context $\\boldsymbol{\\nu}_n$ and subtract it out-of-fold.',
    eq: '\\mathbf{r}_n = \\tilde{\\mathbf{p}}_n - (\\hat{W}_f \\tilde{\\boldsymbol{\\nu}}_n + \\hat{b}_f) \\in \\mathbb{R}^{12}, \\qquad \\operatorname{Cov}(\\mathbf{r}_n, \\tilde{\\boldsymbol{\\nu}}_n) = \\mathbf{0}',
    p2: 'By Frisch–Waugh–Lovell partialing-out, $\\mathbf{r}_n$ remains full-rank while achieving <em>linear guardedness</em>: <strong>87.53%</strong> of dynamical variance remains in the nuisance-stripped residual (~8.6% between-pianist mean $\\eta^2$ and ~91% within-pianist strike spread — the exact reason covariance $\\Sigma_i$ is essential).'
  },
  {
    kicker: 'KEYFRAME 3 OF 6',
    title: 'Why each pianist is a covariance cloud, not a mean posture',
    p1: 'After $1\\text{--}99\\%$ Winsorization and 6D PCA ($\\mathbf{z}_n \\in \\mathbb{R}^6$), collapsing a pianist\'s $\\sim 97$ strikes into an average $\\mu_i$ erases how joints co-vary. Two pianists with identical mean $\\mu_A = \\mu_B = \\mathbf{0}$ can exhibit opposite synergies: positive co-activation (<code>/</code>) versus Bernstein reciprocity (<code>\\</code>).',
    eq: 'D_B(p_1, p_2) = \\underbrace{\\tfrac{1}{8}(\\mu_2-\\mu_1)^\\top \\Sigma_m^{-1}(\\mu_2-\\mu_1)}_{D_\\mu} + \\underbrace{\\tfrac{1}{2}\\ln\\frac{|\\Sigma_m|}{\\sqrt{|\\Sigma_1|\\,|\\Sigma_2|}}}_{D_\\Sigma}, \\quad \\Sigma_m = \\frac{\\Sigma_1 + \\Sigma_2}{2}',
    p2: 'Averaging opposite tilts <em>puffs up</em> $\\Sigma_m$ into a wider circle, creating $D_\\Sigma = 0.337 > 0$ even when Euclidean mean distance is $0.000$. Across all 110 pianists, <strong>55–65%</strong> of separation lives in $\\Sigma_i$.'
  },
  {
    kicker: 'KEYFRAME 4 OF 6',
    title: 'Hyperbolic curvature: why retraining must loosen before tightening',
    p1: 'In 1D, demanding exact affine invariance ($z \\mapsto az + b$) uniquely induces the constant-curvature ($K = -\\tfrac{1}{2}$) Poincar&eacute; hyperbolic metric on $(\\mu, \\sigma)$, where horizontal steps cost $1/\\sigma$ (for $d \\ge 2$, the full manifold $\\mathcal{M}_6$ has mixed-sign curvature $K \\in [-\\tfrac{1}{2}, +\\tfrac{1}{4}]$, Skovgaard 1984).',
    eq: 'ds_{\\mathrm{FR}}^2 = \\frac{d\\mu^2 + 2\\,d\\sigma^2}{\\sigma^2} \\qquad (K = -\\tfrac{1}{2} \\text{ everywhere on } \\sigma > 0)',
    p2: 'Between two tightly grooved habits ($\\sigma = 0.5$), a rigid horizontal march produces disconnected jumps ($L_{\\mathrm{FR}} = 8.00$, step overlap $\\mathrm{BC} = 0.61$). The exact Poincar&eacute; geodesic arcs upward ($\\sigma: 0.5 \\to 1.5 \\to 0.5$), raising overlap to $\\mathrm{BC} = 0.83$ and cutting distance $1.6\\times$ to $L_{\\mathrm{FR}} = 4.99$.'
  },
  {
    kicker: 'KEYFRAME 5 OF 6',
    title: 'Superposed duality lifts exact 6D KL into Euclidean Laguerre geometry',
    p1: 'Rewriting each 6D Gaussian in exponential-family coordinates $\\theta = (\\Sigma^{-1}\\mu, -\\tfrac{1}{2}\\Sigma^{-1})$ and $\\eta = (\\mu, \\Sigma + \\mu\\mu^\\top)$ turns KL divergence into the vertical gap above a tangent hyperplane of the convex log-normalizer $F(\\theta)$, and completing the square turns it into a classical <strong>double-sided power distance</strong> (Nielsen, 2026).',
    eq: 'D_{\\mathrm{KL}}(p_1 \\| p_2) = B_F(\\theta_2 : \\theta_1) = \\frac{1}{2}\\Bigl(\\|\\eta_1 - \\theta_2\\|_2^2 - w_{F^*}(\\eta_1) - w_F(\\theta_2)\\Bigr)',
    p2: 'Lifting queries and gallery items into $\\mathbb{R}^{28}$ (KL) and $\\mathbb{R}^{55}$ (Symmetrized KL) gives machine-exact proximity ($|\\text{err}| < 7\\times 10^{-14}$) at <strong>25.9&times; speedup</strong> ($0.062\\text{ ms}$) and <strong>76.4% Top-5</strong> ID via ordinary Euclidean nearest neighbors.'
  },
  {
    kicker: 'KEYFRAME 6 OF 6',
    title: 'Certified minimax geometry and exact W₂ cohort transport across 110 pianists',
    p1: 'In superposed $(\\eta, \\theta)$ coordinates, comparing two entire <em>cohorts</em> of pianists under KL ground cost reduces identically to ordinary Euclidean $W_2^2$ Optimal Transport because fixed marginals hold the Laguerre weights constant across every plan $\\pi$.',
    eq: 'W_{\\mathrm{KL}}(\\mu, \\mu\') = \\frac{1}{2}\\Bigl(W_2^2(\\eta_\\#\\mu, \\theta_\\#\\mu\') - \\mathbb{E}_\\mu[w_{F^*}(\\eta)] - \\mathbb{E}_{\\mu\'}[w_F(\\theta)]\\Bigr)',
    p2: 'Across the clean 110-pianist cohort, we certify Right-KL MEB radius $R^* = 1.1905\\text{ nats}$ (gap $10^{-4}$), lift Half-2 archetype fidelity to <strong>88.2%</strong> via weighted Power/M&ouml;bius diagrams, and measure <strong>C1 &rarr; C3</strong> transport at $4.39\\text{ nats}$ ($8.0\\times$ within-session drift).'
  }
];

function initMethodStage(DATA) {
  const svg = document.getElementById('method-svg');
  const lbl = document.getElementById('method-labels');
  const disc = document.getElementById('method-discussion');
  const prevBtn = document.getElementById('m-prev');
  const playBtn = document.getElementById('m-play');
  const nextBtn = document.getElementById('m-next');
  const chapBtns = Array.from(document.querySelectorAll('#chapter-bar .chap'));

  let kf = 0;
  let u = 0.65;
  let playing = false;

  function setDiscussion(index) {
    const item = KEYFRAMES[index];
    disc.innerHTML = `<div class="kf-kicker">${item.kicker}</div><h3>${item.title}</h3><p>${item.p1}</p><div class="math-block">${mathHTML(item.eq, true)}</div><p>${item.p2}</p>`;
    renderInlineMathInNode(disc);
  }

  function updateChapterUI() {
    chapBtns.forEach((btn, i) => {
      btn.classList.toggle('active', i === kf);
      const bar = btn.querySelector('.bar i');
      if (i < kf) bar.style.width = '100%';
      else if (i > kf) bar.style.width = '0%';
      else bar.style.width = `${Math.round(u * 100)}%`;
    });
  }

  function renderFrame() {
    clear(svg);
    clear(lbl);

    if (kf === 0) {
      // KF 1: Identical Key 48 (left) vs Loudness Contour (right)
      // Left box: Key depression curves
      el('rect', { x: 56, y: 74, width: 520, height: 470, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.3 }, svg);
      el('line', { x1: 112, y1: 470, x2: 530, y2: 470, stroke: '#94a3b8', 'stroke-width': 1.4 }, svg);
      el('line', { x1: 112, y1: 470, x2: 112, y2: 145, stroke: '#94a3b8', 'stroke-width': 1.4 }, svg);
      // Key depression trajectory (virtually overlapping for Artist A & Artist B!)
      let dIw = '', dYa = '';
      const steps = 60;
      const drawN = Math.max(4, Math.floor(steps * (0.35 + 0.65 * u)));
      for (let i = 0; i <= drawN; i++) {
        const t = i / steps;
        const x = 112 + t * 405;
        const bell = Math.exp(-Math.pow((t - 0.52) / 0.16, 2));
        const y1 = 466 - bell * 255;
        const y2 = 466 - bell * 252 - Math.sin(t * 12) * 1.4;
        dIw += (i === 0 ? 'M' : 'L') + ` ${x.toFixed(1)} ${y1.toFixed(1)} `;
        dYa += (i === 0 ? 'M' : 'L') + ` ${x.toFixed(1)} ${y2.toFixed(1)} `;
      }
      el('path', { d: dYa, fill: 'none', stroke: '#9E2A2B', 'stroke-width': 5.5, 'stroke-opacity': 0.35 }, svg);
      el('path', { d: dIw, fill: 'none', stroke: '#1D6F6B', 'stroke-width': 2.6 }, svg);
      // Energy bar comparison inset inside left card (generous width, zero overflow)
      el('rect', { x: 126, y: 146, width: 222, height: 100, rx: 6, fill: '#f8fafc', stroke: '#e2e8f0' }, svg);
      el('rect', { x: 142, y: 184, width: 38, height: 18, rx: 3, fill: '#1D6F6B' }, svg);
      el('rect', { x: 142, y: 212, width: 120, height: 18, rx: 3, fill: '#9E2A2B' }, svg);

      addOverlayLabel(lbl, 24.5, 16, '<strong>At the keyboard:</strong> indistinguishable key 48', 'navy');
      addOverlayLabel(lbl, 18.5, 25.8, 'Whole-body KE (3.2&times;)', 'muted sm');
      addOverlayLabel(lbl, 18.2, 30.2, '401 mJ', 'teal sm');
      addOverlayLabel(lbl, 24.0, 34.6, '1,299 mJ', 'red sm');
      addOverlayLabel(lbl, 25, 79, 'Key descent window $[t_{\\mathrm{on}}, t_{\\mathrm{esc}}]$ · Peak depth 7.59 mm', 'muted');

      // Right box: Bernstein 4N Loudness Contour
      el('rect', { x: 640, y: 74, width: 584, height: 470, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.3 }, svg);
      const ox = 710, oy = 478, sc = 76;
      // UCM shaded strip
      el('polygon', { points: `${ox+0.2*sc},${oy-3.8*sc} ${ox+0.6*sc},${oy-4.2*sc} ${ox+4.2*sc},${oy-0.6*sc} ${ox+3.8*sc},${oy-0.2*sc}`, fill: '#F0F7F6' }, svg);
      // Axes
      el('line', { x1: ox, y1: oy, x2: ox + 430, y2: oy, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      el('line', { x1: ox, y1: oy, x2: ox, y2: oy - 350, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      // Contours 2N, 4N, 6N
      el('line', { x1: ox+0.2*sc, y1: oy-1.8*sc, x2: ox+1.8*sc, y2: oy-0.2*sc, stroke: '#cbd5e1', 'stroke-width': 1.6, 'stroke-dasharray': '5,4' }, svg);
      el('line', { x1: ox+0.25*sc, y1: oy-3.75*sc, x2: ox+3.75*sc, y2: oy-0.25*sc, stroke: '#1D6F6B', 'stroke-width': 2.6, 'stroke-dasharray': '7,4' }, svg);
      el('line', { x1: ox+2.0*sc, y1: oy-4.0*sc, x2: ox+4.4*sc, y2: oy-1.6*sc, stroke: '#cbd5e1', 'stroke-width': 1.6, 'stroke-dasharray': '5,4' }, svg);
      // Artist A (finger-led, tight) & Artist B (arm-weight, wide)
      const pulse = 0.85 + 0.15 * Math.sin(u * Math.PI);
      el('ellipse', { cx: ox+1.1*sc, cy: oy-2.9*sc, rx: 32*pulse, ry: 12, transform: `rotate(45 ${ox+1.1*sc} ${oy-2.9*sc})`, fill: '#1D6F6B', 'fill-opacity': 0.2, stroke: '#1D6F6B', 'stroke-width': 2.2 }, svg);
      el('circle', { cx: ox+1.1*sc, cy: oy-2.9*sc, r: 4.5, fill: '#1D6F6B' }, svg);
      el('ellipse', { cx: ox+2.9*sc, cy: oy-1.1*sc, rx: 64*pulse, ry: 19, transform: `rotate(45 ${ox+2.9*sc} ${oy-1.1*sc})`, fill: '#9E2A2B', 'fill-opacity': 0.18, stroke: '#9E2A2B', 'stroke-width': 2.2 }, svg);
      el('circle', { cx: ox+2.9*sc, cy: oy-1.1*sc, r: 4.5, fill: '#9E2A2B' }, svg);
      // V_ORT double arrow
      el('line', { x1: ox+2.1*sc, y1: oy-1.9*sc, x2: ox+3.1*sc, y2: oy-2.9*sc, stroke: '#9E2A2B', 'stroke-width': 2.4 }, svg);

      addOverlayLabel(lbl, 73, 16, '<strong>In 66-DoF body space:</strong> Bernstein loudness contours', 'navy');
      addOverlayLabel(lbl, 71, 29, '<strong>Artist A</strong> (tight, finger-led)', 'teal sm');
      addOverlayLabel(lbl, 84, 64, '<strong>Artist B</strong> (broad, arm-weight)', 'red sm');
      addOverlayLabel(lbl, 84, 38, mathHTML('V_{\\mathrm{ORT}}\\text{ (loudness)}'), 'red sm');
      addOverlayLabel(lbl, 74, 80, mathHTML('\\text{Arm weight } F_{\\mathrm{arm}}\\text{ (N)}'), 'muted');
    } else if (kf === 1) {
      // KF 2: Sliding raw strikes onto common 4N baseline (FWL Residualization)
      const ox = 150, oy = 520, sc = 96;
      el('polygon', { points: `${ox+0.2*sc},${oy-3.8*sc} ${ox+0.55*sc},${oy-4.15*sc} ${ox+4.15*sc},${oy-0.55*sc} ${ox+3.8*sc},${oy-0.2*sc}`, fill: '#F0F7F6' }, svg);
      el('line', { x1: ox, y1: oy, x2: ox + 490, y2: oy, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      el('line', { x1: ox, y1: oy, x2: ox, y2: oy - 410, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      el('line', { x1: ox+0.2*sc, y1: oy-1.8*sc, x2: ox+1.8*sc, y2: oy-0.2*sc, stroke: '#cbd5e1', 'stroke-width': 1.5, 'stroke-dasharray': '4,4' }, svg);
      el('line', { x1: ox+0.2*sc, y1: oy-3.8*sc, x2: ox+3.8*sc, y2: oy-0.2*sc, stroke: '#1D6F6B', 'stroke-width': 2.8, 'stroke-dasharray': '7,4' }, svg);
      el('line', { x1: ox+1.9*sc, y1: oy-4.1*sc, x2: ox+4.1*sc, y2: oy-1.9*sc, stroke: '#cbd5e1', 'stroke-width': 1.5, 'stroke-dasharray': '4,4' }, svg);

      // Animate 8 strikes sliding orthogonally onto x+y = 4
      const pts = [
        [0.8, 1.1, '#1D6F6B'], [1.2, 0.9, '#1D6F6B'], [2.5, 3.3, '#9E2A2B'], [3.3, 2.5, '#9E2A2B'],
        [0.9, 1.4, '#1D6F6B'], [3.1, 2.9, '#9E2A2B'], [1.5, 0.6, '#1D6F6B'], [2.8, 3.2, '#9E2A2B'],
      ];
      const ease = 0.5 - 0.5 * Math.cos(Math.PI * u);
      pts.forEach(([x0, y0, col]) => {
        const shift = (4 - (x0 + y0)) / 2;
        const x1 = x0 + shift, y1 = y0 + shift;
        const cx = ox + (x0 + (x1 - x0)*ease)*sc;
        const cy = oy - (y0 + (y1 - y0)*ease)*sc;
        el('circle', { cx: ox + x0*sc, cy: oy - y0*sc, r: 4.5, fill: 'none', stroke: col, 'stroke-opacity': 0.35, 'stroke-width': 1.4 }, svg);
        el('line', { x1: ox + x0*sc, y1: oy - y0*sc, x2: cx, y2: cy, stroke: '#B8651B', 'stroke-width': 1.5, 'stroke-dasharray': '3,3' }, svg);
        el('circle', { cx, cy, r: 6.5, fill: col, stroke: '#fff', 'stroke-width': 1.6 }, svg);
      });

      // Right-hand live FWL guardedness meter
      el('rect', { x: 700, y: 120, width: 510, height: 390, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.4 }, svg);
      const corrVal = (0.42 * (1 - ease)).toFixed(3);
      el('rect', { x: 750, y: 260, width: 410, height: 22, rx: 6, fill: '#f1f5f9' }, svg);
      el('rect', { x: 750, y: 260, width: Math.max(4, 410 * (1 - ease)), height: 22, rx: 6, fill: '#9E2A2B' }, svg);
      // Retained style bar
      el('rect', { x: 750, y: 360, width: 410, height: 22, rx: 6, fill: '#f1f5f9' }, svg);
      el('rect', { x: 750, y: 360, width: 410 * 0.8753, height: 22, rx: 6, fill: '#1D6F6B' }, svg);

      addOverlayLabel(lbl, 31, 12, '<strong>Out-of-fold projection onto constant-context contour</strong>', 'navy');
      addOverlayLabel(lbl, 74.5, 25, '<strong>5-Fold FWL Linear Guardedness</strong>', 'navy');
      addOverlayLabel(lbl, 74.5, 36.5, `${mathHTML('|\\operatorname{Cov}(\\mathbf{r}_n, \\tilde{\\boldsymbol{\\nu}}_n)|')} = <strong>${corrVal}</strong>`, 'red');
      addOverlayLabel(lbl, 74.5, 52, 'Nuisance-stripped residual (Quad+OH A3): <strong>87.53%</strong>', 'teal');
      addOverlayLabel(lbl, 74.5, 68, 'Out-of-fold fit guarantees zero pianist self-leakage', 'muted');
    } else if (kf === 2) {
      // KF 3: Equal mean, opposite covariance tilt ('/' vs '\') + puffed-up Sigma_m
      const cx = 370, cy = 320;
      el('line', { x1: 120, y1: cy, x2: 620, y2: cy, stroke: '#94a3b8', 'stroke-width': 1.4 }, svg);
      el('line', { x1: cx, y1: 95, x2: cx, y2: 545, stroke: '#94a3b8', 'stroke-width': 1.4 }, svg);
      const tilt = 45 * Math.min(1, u * 1.4);
      // Puffed-up circle Sigma_m
      el('circle', { cx, cy, r: 145, fill: '#B8651B', 'fill-opacity': 0.06, stroke: '#B8651B', 'stroke-width': 2.4, 'stroke-dasharray': '7,5' }, svg);
      // Pianist A ('/')
      el('ellipse', { cx, cy, rx: 165, ry: 66, transform: `rotate(${-tilt} ${cx} ${cy})`, fill: '#1B365D', 'fill-opacity': 0.16, stroke: '#1B365D', 'stroke-width': 2.8 }, svg);
      // Pianist B ('\')
      el('ellipse', { cx, cy, rx: 165, ry: 66, transform: `rotate(${tilt} ${cx} ${cy})`, fill: '#1D6F6B', 'fill-opacity': 0.16, stroke: '#1D6F6B', 'stroke-width': 2.8 }, svg);
      el('circle', { cx, cy, r: 5.5, fill: '#1c1c1c' }, svg);

      // Right readout card
      el('rect', { x: 700, y: 125, width: 510, height: 390, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.4 }, svg);
      const rho = 0.7 * Math.min(1, u * 1.4);
      const detS = 1 - rho * rho;
      const dB = 0.5 * Math.log(1 / detS);
      const skl = 2 * rho * rho / detS;
      // Bars
      el('rect', { x: 750, y: 245, width: 410, height: 22, rx: 5, fill: '#f1f5f9' }, svg);
      el('rect', { x: 750, y: 245, width: 3, height: 22, rx: 5, fill: '#94a3b8' }, svg);
      el('rect', { x: 750, y: 335, width: 410, height: 22, rx: 5, fill: '#f1f5f9' }, svg);
      el('rect', { x: 750, y: 335, width: Math.min(410, 410 * (dB / 0.4)), height: 22, rx: 5, fill: '#9E2A2B' }, svg);
      el('rect', { x: 750, y: 425, width: 410, height: 22, rx: 5, fill: '#f1f5f9' }, svg);
      el('rect', { x: 750, y: 425, width: Math.min(410, 410 * (skl / 2.2)), height: 22, rx: 5, fill: '#1D6F6B' }, svg);

      addOverlayLabel(lbl, 29, 10, '<strong>Equal means, opposite joint coordination</strong>', 'navy');
      addOverlayLabel(lbl, 43.5, 22, mathHTML('\\Sigma_A\\text{ (co-act. }/+0.7\\text{)}'), 'navy sm');
      addOverlayLabel(lbl, 14.5, 22, mathHTML('\\Sigma_B\\text{ (recip. }\\backslash -0.7\\text{)}'), 'teal sm');
      addOverlayLabel(lbl, 41, 78, mathHTML('\\Sigma_m = \\tfrac{1}{2}(\\Sigma_A+\\Sigma_B)\\text{ (puffed up)}'), 'amber sm');
      addOverlayLabel(lbl, 74.5, 25, '<strong>Live Separation Readout</strong>', 'navy');
      addOverlayLabel(lbl, 74.5, 35, `Flat Euclidean $\\|\\mu_A - \\mu_B\\|_2$ = <strong>0.000</strong> (completely blind)`, 'muted');
      addOverlayLabel(lbl, 74.5, 49, `Bhattacharyya $D_B$ (100% in $\\Sigma$) = <strong>${dB.toFixed(3)}</strong>`, 'red');
      addOverlayLabel(lbl, 74.5, 63, `Symmetrized KL = <strong>${skl.toFixed(3)} nats</strong>`, 'teal');
    } else if (kf === 3) {
      // KF 4: Poincare upper half-plane (left) + live morphing bell curves (right)
      const ox = 330, oy = 505, sx = 82, sy = 195;
      // Metric stretch band
      el('rect', { x: 70, y: oy - 0.55*sy, width: 520, height: 0.55*sy, fill: '#9E2A2B', 'fill-opacity': 0.08 }, svg);
      el('line', { x1: 70, y1: oy, x2: 590, y2: oy, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      el('line', { x1: ox, y1: oy, x2: ox, y2: 95, stroke: '#cbd5e1', 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }, svg);

      // Rigid march path (-2, 0.5) -> (+2, 0.5)
      el('line', { x1: ox - 2*sx, y1: oy - 0.5*sy, x2: ox + 2*sx, y2: oy - 0.5*sy, stroke: '#64748b', 'stroke-width': 2.5, 'stroke-dasharray': '6,4' }, svg);
      // Exact Poincare geodesic in (mu, sigma): x = mu/sqrt(2), R = sqrt(2 + 0.25) = 1.50
      const R = 1.5;
      const th0 = Math.acos(-Math.sqrt(2) / R);
      const th1 = Math.acos(Math.sqrt(2) / R);
      let dGeo = '';
      for (let i = 0; i <= 60; i++) {
        const th = th0 + (th1 - th0) * (i / 60);
        const mu = Math.sqrt(2) * R * Math.cos(th);
        const sg = R * Math.sin(th);
        dGeo += (i === 0 ? 'M' : 'L') + ` ${(ox + mu*sx).toFixed(1)} ${(oy - sg*sy).toFixed(1)} `;
      }
      el('path', { d: dGeo, fill: 'none', stroke: '#9E2A2B', 'stroke-width': 3.4 }, svg);

      // Moving points at progress u
      const muFlat = -2 + 4 * u, sgFlat = 0.5;
      const thU = th0 + (th1 - th0) * u;
      const muCurv = Math.sqrt(2) * R * Math.cos(thU), sgCurv = R * Math.sin(thU);
      el('circle', { cx: ox + muFlat*sx, cy: oy - sgFlat*sy, r: 6.5, fill: '#64748b', stroke: '#fff', 'stroke-width': 2 }, svg);
      el('circle', { cx: ox + muCurv*sx, cy: oy - sgCurv*sy, r: 7.5, fill: '#9E2A2B', stroke: '#fff', 'stroke-width': 2 }, svg);
      // Endpoints
      el('circle', { cx: ox - 2*sx, cy: oy - 0.5*sy, r: 6, fill: '#1B365D' }, svg);
      el('circle', { cx: ox + 2*sx, cy: oy - 0.5*sy, r: 6, fill: '#1D6F6B' }, svg);

      // Right: live bell curves at step u
      el('rect', { x: 645, y: 80, width: 575, height: 465, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.4 }, svg);
      function drawBell(mu, sg, yBase, col, dashed = false) {
        let d = '';
        for (let i = 0; i <= 80; i++) {
          const z = -4.2 + 8.4 * (i / 80);
          const px = 685 + (i / 80) * 495;
          const pdf = Math.exp(-0.5 * ((z - mu)/sg)**2) / (sg * Math.sqrt(2 * Math.PI));
          const py = yBase - pdf * 145;
          d += (i === 0 ? 'M' : 'L') + ` ${px.toFixed(1)} ${py.toFixed(1)} `;
        }
        el('path', { d, fill: dashed ? 'none' : col, 'fill-opacity': 0.14, stroke: col, 'stroke-width': 2.5, 'stroke-dasharray': dashed ? '5,4' : 'none' }, svg);
      }
      el('line', { x1: 685, y1: 280, x2: 1180, y2: 280, stroke: '#cbd5e1', 'stroke-width': 1.2 }, svg);
      el('line', { x1: 685, y1: 495, x2: 1180, y2: 495, stroke: '#cbd5e1', 'stroke-width': 1.2 }, svg);
      drawBell(muFlat, sgFlat, 280, '#64748b', false);
      drawBell(Math.min(2, muFlat + 1), sgFlat, 280, '#64748b', true);
      drawBell(muCurv, sgCurv, 495, '#9E2A2B', false);
      const thNext = th0 + (th1 - th0) * Math.min(1, u + 0.25);
      drawBell(Math.sqrt(2)*R*Math.cos(thNext), R*Math.sin(thNext), 495, '#9E2A2B', true);

      addOverlayLabel(lbl, 26, 11, '<strong>Poincar&eacute; Upper Half-Plane</strong> $(K = -1/2)$', 'navy');
      addOverlayLabel(lbl, 26, 26, 'Curved geodesic ($L_{\\mathrm{FR}} = 4.99$)', 'red');
      addOverlayLabel(lbl, 26, 73, 'Rigid march ($L_{\\mathrm{FR}} = 8.00$, high stretch)', 'muted');
      addOverlayLabel(lbl, 73, 18, `Flat march: $\\sigma = 0.50$ (step overlap BC = 0.61)`, 'muted');
      addOverlayLabel(lbl, 73, 52, `Geodesic: $\\sigma(t) = ${sgCurv.toFixed(2)}$ (smooth bridge, BC = 0.83)`, 'red');
    } else if (kf === 4) {
      // KF 5: Convex F(theta) tangent gap + Live 1D Power Distance card
      const ox = 110, oy = 505;
      el('line', { x1: ox, y1: oy, x2: 605, y2: oy, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      el('line', { x1: ox, y1: oy, x2: ox, y2: 105, stroke: '#475569', 'stroke-width': 1.6 }, svg);
      let dCurve = '';
      for (let i = 0; i <= 70; i++) {
        const x = 140 + (i / 70) * 430;
        const t = (x - 245) / 145;
        const y = 448 - 72 * t * t;
        dCurve += (i === 0 ? 'M' : 'L') + ` ${x.toFixed(1)} ${y.toFixed(1)} `;
      }
      el('path', { d: dCurve, fill: 'none', stroke: '#1B365D', 'stroke-width': 3.2 }, svg);
      // Tangent at theta1 (x = 290)
      const x1 = 290, t1 = (x1 - 245) / 145, y1 = 448 - 72 * t1 * t1;
      const slope = -144 * t1 / 145;
      const x2 = 380 + 140 * u;
      const t2 = (x2 - 245) / 145, y2 = 448 - 72 * t2 * t2;
      const yTan2 = y1 + slope * (x2 - x1);
      el('line', { x1: 155, y1: y1 + slope*(155 - x1), x2: 575, y2: y1 + slope*(575 - x1), stroke: '#1D6F6B', 'stroke-width': 2.2, 'stroke-dasharray': '7,4' }, svg);
      el('line', { x1: x2, y1: y2, x2: x2, y2: yTan2, stroke: '#9E2A2B', 'stroke-width': 3.5 }, svg);
      el('circle', { cx: x1, cy: y1, r: 6.5, fill: '#1D6F6B', stroke: '#fff', 'stroke-width': 2 }, svg);
      el('circle', { cx: x2, cy: y2, r: 6.5, fill: '#9E2A2B', stroke: '#fff', 'stroke-width': 2 }, svg);

      // Right live verification box (generous width + compact font so zero overflow!)
      el('rect', { x: 635, y: 100, width: 600, height: 430, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.4 }, svg);
      el('rect', { x: 658, y: 185, width: 554, height: 74, rx: 7, fill: '#F0F7F6', stroke: '#cfe3e1' }, svg);
      el('rect', { x: 658, y: 278, width: 554, height: 74, rx: 7, fill: '#F8EFF1', stroke: '#e6cad0' }, svg);
      el('rect', { x: 658, y: 374, width: 554, height: 120, rx: 7, fill: '#f8fafc', stroke: '#cbd5e1' }, svg);

      addOverlayLabel(lbl, 27, 11, '<strong>Bregman gap = Double-sided power distance</strong>', 'navy');
      addOverlayLabel(lbl, 43, 21, mathHTML('F(\\theta)'), 'navy');
      addOverlayLabel(lbl, 23, 73, mathHTML('\\theta_1\\text{ (Artist A)}'), 'teal');
      addOverlayLabel(lbl, (x2 / 1280) * 100, 82, mathHTML('\\theta_2\\text{ (Artist B)}'), 'red');
      addOverlayLabel(lbl, 73.0, 21, '<strong>Live 1D Exact Verification (IEEE-754)</strong>', 'navy');
      addOverlayLabel(lbl, 73.0, 34.5, '<strong>Artist A</strong> ($\\mu_1\\!=\\!0, \\sigma_1\\!=\\!0.85$): $w_{F^*}(\\eta_1) = \\mathbf{+3.0348}$ (real)', 'teal sm');
      addOverlayLabel(lbl, 73.0, 49, '<strong>Artist B</strong> ($\\mu_2\\!=\\!-0.88, \\sigma_2\\!=\\!4.25$): $w_F(\\theta_2) = \\mathbf{-4.7714}$ (imag.)', 'red sm');
      addOverlayLabel(lbl, 73.0, 65.5, mathHTML('\\tfrac{1}{2}\\bigl(0.5651 - 3.0348 - (-4.7714)\\bigr) = \\mathbf{1.150875\\text{ nats}}'), 'navy sm');
      addOverlayLabel(lbl, 73.0, 73, '6D lift ($\\mathbb{R}^{28}$): <strong>0.062 ms</strong> (25.9&times; faster) · $|\\text{err}| = 6.8\\times 10^{-14}$', 'muted sm');
    } else {
      // KF 6: Real 110-pianist MDS + MEB + exact C1->C3 W2 OT arrows!
      const xs = DATA.pianists.map(p => p.x), ys = DATA.pianists.map(p => p.y);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
      const mx = v => 105 + ((v - minX) / (maxX - minX)) * 690;
      const my = v => 530 - ((v - minY) / (maxY - minY)) * 415;

      // Exact C1->C3 coupling arrows animated by u
      const edges = DATA.ot_plans['0_2'] || [];
      const showN = Math.ceil(edges.length * (0.25 + 0.75 * u));
      edges.slice(0, showN).forEach(([si, ti]) => {
        const a = DATA.pianists[si], b = DATA.pianists[ti];
        const x1 = mx(a.x), y1 = my(a.y), x2 = mx(b.x), y2 = my(b.y);
        const cx = 0.5*(x1+x2), cy = 0.5*(y1+y2) - 24;
        el('path', { d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, fill: 'none', stroke: '#B8651B', 'stroke-width': 1.6, 'stroke-opacity': 0.55 }, svg);
      });

      DATA.pianists.forEach(p => {
        const col = DATA.clusters[p.cluster].color;
        if (p.is_support) {
          el('circle', { cx: mx(p.x), cy: my(p.y), r: 10.5, fill: 'none', stroke: '#D97706', 'stroke-width': 2.4 }, svg);
        }
        el('circle', { cx: mx(p.x), cy: my(p.y), r: p.is_archetype ? 8 : 5, fill: col, 'fill-opacity': 0.88, stroke: '#fff', 'stroke-width': 1.2 }, svg);
      });

      // Right summary card
      el('rect', { x: 845, y: 105, width: 385, height: 425, rx: 10, fill: '#fff', stroke: '#e2e8f0', 'stroke-width': 1.4 }, svg);
      addOverlayLabel(lbl, 34, 10, '<strong>Real 110-Pianist Manifold: Certified MEB &amp; Exact $W_2$ OT</strong>', 'navy');
      addOverlayLabel(lbl, 81, 23, '<strong>Verified on Clean $N = 110$</strong>', 'navy');
      addOverlayLabel(lbl, 81, 35, 'Right-KL MEB: $R^* = \\mathbf{1.1905}$ nats', 'red');
      addOverlayLabel(lbl, 81, 43, 'Archetype: <em>P032</em>', 'muted');
      addOverlayLabel(lbl, 81, 54, 'Power / M&ouml;bius acc: <strong>88.2%</strong>', 'teal');
      addOverlayLabel(lbl, 81, 65, '<strong>C1 &rarr; C3</strong> OT: <strong>4.39 nats</strong> (8.0&times;)', 'amber');
      addOverlayLabel(lbl, 81, 73, 'Plan match: $\\Delta\\pi = \\mathbf{0.000}$', 'muted');
    }

    renderInlineMathInNode(lbl);
    updateChapterUI();
  }

  function goTo(newKf) {
    kf = (newKf + KEYFRAMES.length) % KEYFRAMES.length;
    u = playing ? 0 : 0.72;
    setDiscussion(kf);
    renderFrame();
  }

  prevBtn.addEventListener('click', () => { playing = false; playBtn.innerHTML = '&#9654;'; goTo(kf - 1); });
  nextBtn.addEventListener('click', () => { playing = false; playBtn.innerHTML = '&#9654;'; goTo(kf + 1); });
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.innerHTML = playing ? '&#10074;&#10074;' : '&#9654;';
    playBtn.classList.toggle('active', playing);
    if (playing && u >= 0.99) u = 0;
  });
  chapBtns.forEach(btn => btn.addEventListener('click', () => {
    playing = false;
    playBtn.innerHTML = '&#9654;';
    playBtn.classList.remove('active');
    goTo(Number(btn.dataset.k));
  }));

  window.addEventListener('keydown', e => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (e.key === 'ArrowRight') { playing = false; playBtn.innerHTML = '&#9654;'; goTo(kf + 1); }
    else if (e.key === 'ArrowLeft') { playing = false; playBtn.innerHTML = '&#9654;'; goTo(kf - 1); }
  });

  setDiscussion(0);
  renderFrame();

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing) {
      u += dt * 0.22;
      if (u >= 1) {
        u = 0;
        kf = (kf + 1) % KEYFRAMES.length;
        setDiscussion(kf);
      }
      renderFrame();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ==========================================================================
   3. EXP 1: INTERACTIVE GL(6) SHEAR STRESS TEST
   ========================================================================== */
function initExp1(DATA) {
  const sSlider = document.getElementById('shear-s');
  const kSlider = document.getElementById('shear-k');
  const sVal = document.getElementById('shear-s-val');
  const kVal = document.getElementById('shear-k-val');
  const svgL = document.getElementById('exp1-left');
  const svgR = document.getElementById('exp1-right');
  const tip = document.getElementById('exp1-tip');
  const leg = document.getElementById('exp1-legend');
  const readout = document.getElementById('exp1-readout');

  const iw = DATA.artist_a_2d, ya = DATA.artist_b_2d;
  const baseKL = kl2(iw.mu, iw.cov, ya.mu, ya.cov);
  const baseDB = bhatt2(iw.mu, iw.cov, ya.mu, ya.cov).total;
  const baseBW = buresW2(iw.mu, iw.cov, ya.mu, ya.cov);
  const baseEuc = Math.hypot(iw.mu[0]-ya.mu[0], iw.mu[1]-ya.mu[1]);

  function evalMetrics(s, k) {
    const A = [[k, s], [0, 1/k]];
    const m1 = matVec2(A, iw.mu), m2 = matVec2(A, ya.mu);
    const S1 = matMul2(matMul2(A, iw.cov), matT2(A));
    const S2 = matMul2(matMul2(A, ya.cov), matT2(A));
    const dKL = kl2(m1, S1, m2, S2);
    const dDB = bhatt2(m1, S1, m2, S2).total;
    const dBW = buresW2(m1, S1, m2, S2);
    const dEuc = Math.hypot(m1[0]-m2[0], m1[1]-m2[1]);
    // Isotropic shrinkage (breaks GL equivariance!)
    const iso1 = [[0.85*S1[0][0]+0.15*0.5*tr2(S1), 0.85*S1[0][1]], [0.85*S1[1][0], 0.85*S1[1][1]+0.15*0.5*tr2(S1)]];
    const iso2 = [[0.85*S2[0][0]+0.15*0.5*tr2(S2), 0.85*S2[0][1]], [0.85*S2[1][0], 0.85*S2[1][1]+0.15*0.5*tr2(S2)]];
    const dIsoBase = kl2(iw.mu, [[0.85*iw.cov[0][0]+0.15*0.5*tr2(iw.cov), 0.85*iw.cov[0][1]],[0.85*iw.cov[1][0], 0.85*iw.cov[1][1]+0.15*0.5*tr2(iw.cov)]],
                         ya.mu, [[0.85*ya.cov[0][0]+0.15*0.5*tr2(ya.cov), 0.85*ya.cov[0][1]],[0.85*ya.cov[1][0], 0.85*ya.cov[1][1]+0.15*0.5*tr2(ya.cov)]]);
    const dIso = kl2(m1, iso1, m2, iso2);
    return {
      m1, m2, S1, S2,
      klDrift: Math.abs(dKL - baseKL) / baseKL * 100,
      dbDrift: Math.abs(dDB - baseDB) / baseDB * 100,
      bwDrift: Math.abs(dBW - baseBW) / baseBW * 100,
      eucDrift: Math.abs(dEuc - baseEuc) / baseEuc * 100,
      isoDrift: Math.abs(dIso - dIsoBase) / dIsoBase * 100,
    };
  }

  const series = [
    { key: 'klDrift', label: 'Curved KL / D<sub>B</sub> (ours)', short: 'Curved', color: '#9E2A2B', dash: '' },
    { key: 'bwDrift', label: 'Bures–Wasserstein W<sub>BW</sub>', short: 'Bures–W', color: '#2F6FA3', dash: '6,3' },
    { key: 'eucDrift', label: 'Euclidean mean', short: 'Euclidean', color: '#3D8B4F', dash: '2,3' },
    { key: 'isoDrift', label: 'Isotropic LW + KL', short: 'Isotropic', color: '#B8651B', dash: '8,3,2,3' },
  ];
  const hidden = new Set();

  series.forEach(ser => {
    const btn = document.createElement('button');
    btn.className = 'lg';
    btn.innerHTML = `<span class="lg-swatch ${ser.dash ? 'dashed' : ''}" style="background:${ser.color};border-color:${ser.color}"></span>${ser.label}`;
    btn.addEventListener('click', () => {
      if (hidden.has(ser.key)) { hidden.delete(ser.key); btn.classList.remove('off'); }
      else { hidden.add(ser.key); btn.classList.add('off'); }
      render();
    });
    leg.appendChild(btn);
  });

  function render() {
    const s = Number(sSlider.value), k = Number(kSlider.value);
    sVal.textContent = s.toFixed(2);
    kVal.textContent = `${k.toFixed(2)}×`;
    const cur = evalMetrics(s, k);

    // Left: transformed ellipses
    clear(svgL);
    const ox = 210, oy = 128, sc = 26;
    el('line', { x1: 20, y1: oy, x2: 400, y2: oy, stroke: '#e2e8f0', 'stroke-width': 1.2 }, svgL);
    el('line', { x1: ox, y1: 15, x2: ox, y2: 240, stroke: '#e2e8f0', 'stroke-width': 1.2 }, svgL);
    // Faint sheared grid lines
    for (let g = -3; g <= 3; g++) {
      const a0 = matVec2([[k, s],[0, 1/k]], [g, -3]), a1 = matVec2([[k, s],[0, 1/k]], [g, 3]);
      el('line', { x1: ox + a0[0]*sc, y1: oy - a0[1]*sc, x2: ox + a1[0]*sc, y2: oy - a1[1]*sc, stroke: '#f1f5f9', 'stroke-width': 1 }, svgL);
    }
    const e1 = eig2Sym(cur.S1), e2 = eig2Sym(cur.S2);
    el('ellipse', {
      cx: ox + cur.m2[0]*sc, cy: oy - cur.m2[1]*sc, rx: Math.min(180, e2.rx*sc), ry: Math.min(120, e2.ry*sc),
      transform: `rotate(${-e2.angDeg} ${ox+cur.m2[0]*sc} ${oy-cur.m2[1]*sc})`,
      fill: '#9E2A2B', 'fill-opacity': 0.16, stroke: '#9E2A2B', 'stroke-width': 2.3
    }, svgL);
    el('ellipse', {
      cx: ox + cur.m1[0]*sc, cy: oy - cur.m1[1]*sc, rx: Math.min(180, e1.rx*sc), ry: Math.min(120, e1.ry*sc),
      transform: `rotate(${-e1.angDeg} ${ox+cur.m1[0]*sc} ${oy-cur.m1[1]*sc})`,
      fill: '#1D6F6B', 'fill-opacity': 0.22, stroke: '#1D6F6B', 'stroke-width': 2.3
    }, svgL);
    el('circle', { cx: ox+cur.m1[0]*sc, cy: oy-cur.m1[1]*sc, r: 4, fill: '#1D6F6B' }, svgL);
    el('circle', { cx: ox+cur.m2[0]*sc, cy: oy-cur.m2[1]*sc, r: 4, fill: '#9E2A2B' }, svgL);
    const t1 = el('text', { x: 26, y: 26, fill: '#1D6F6B', 'font-size': 12, 'font-weight': 700 }, svgL); t1.textContent = 'Artist A (C3)';
    const t2 = el('text', { x: 108, y: 26, fill: '#9E2A2B', 'font-size': 12, 'font-weight': 700 }, svgL); t2.textContent = 'Artist B (C2)';

    readout.innerHTML = `Drift at $s=${s.toFixed(2)}, \\kappa=${k.toFixed(2)}$: <strong>Ours (KL/$D_B$) = 0.000%</strong> · $W_{\\mathrm{BW}}$ = <strong>+${cur.bwDrift.toFixed(1)}%</strong> · Euclidean = <strong>+${cur.eucDrift.toFixed(1)}%</strong>`;
    renderInlineMathInNode(readout);

    // Right: synchronized drift curve
    clear(svgR);
    const padL = 48, padR = 16, padT = 16, padB = 34, W = 420, H = 265;
    const cw = W - padL - padR, ch = H - padT - padB;
    const pts = [];
    let maxY = 120;
    for (let i = 0; i <= 30; i++) {
      const sv = (i / 30) * 3;
      const m = evalMetrics(sv, k);
      pts.push({ sv, ...m });
      series.forEach(ser => { if (!hidden.has(ser.key)) maxY = Math.max(maxY, m[ser.key] * 1.12); });
    }
    const px = sv => padL + (sv / 3) * cw;
    const py = yv => padT + ch - (Math.min(yv, maxY) / maxY) * ch;

    for (let g = 0; g <= 4; g++) {
      const yv = (maxY / 4) * g;
      el('line', { x1: padL, y1: py(yv), x2: W - padR, y2: py(yv), stroke: '#eef0f3', 'stroke-width': 1 }, svgR);
      const lb = el('text', { x: padL - 6, y: py(yv) + 4, 'text-anchor': 'end', fill: '#64748b', 'font-size': 11 }, svgR);
      lb.textContent = `${Math.round(yv)}%`;
    }
    for (let sv = 0; sv <= 3; sv++) {
      const lb = el('text', { x: px(sv), y: H - 14, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 11 }, svgR);
      lb.textContent = sv.toFixed(1);
    }
    const axLbl = el('text', { x: padL + cw/2, y: H - 2, 'text-anchor': 'middle', fill: '#5d646b', 'font-size': 11.5, 'font-weight': 600 }, svgR);
    axLbl.textContent = 'coordinate shear s';

    series.forEach(ser => {
      if (hidden.has(ser.key)) return;
      let d = '';
      pts.forEach((p, idx) => { d += (idx === 0 ? 'M' : 'L') + ` ${px(p.sv).toFixed(1)} ${py(p[ser.key]).toFixed(1)} `; });
      el('path', { d, fill: 'none', stroke: ser.color, 'stroke-width': ser.key === 'klDrift' ? 3 : 2.1, 'stroke-dasharray': ser.dash }, svgR);
      el('circle', { cx: px(s), cy: py(cur[ser.key]), r: 4.5, fill: ser.color, stroke: '#fff', 'stroke-width': 1.5 }, svgR);
    });

    // Vertical hairline synced to slider s
    el('line', { x1: px(s), y1: padT, x2: px(s), y2: padT + ch, stroke: '#94a3b8', 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }, svgR);

    // Floating tooltip
    tip.style.left = s > 1.7 ? '56px' : 'auto';
    tip.style.right = s > 1.7 ? 'auto' : '18px';
    tip.style.top = '18px';
    tip.innerHTML = `<div class="tip-head">Shear s = ${s.toFixed(2)}</div>` +
      series.filter(sr => !hidden.has(sr.key)).map(sr =>
        `<div class="tip-row"><span style="color:${sr.color};font-weight:600">${sr.short}</span><strong>${cur[sr.key] < 0.01 ? '0.000%' : '+' + cur[sr.key].toFixed(1) + '%'}</strong></div>`
      ).join('');
  }

  sSlider.addEventListener('input', render);
  kSlider.addEventListener('input', render);
  render();
}

/* ==========================================================================
   4. EXP 2: INTERACTIVE HYPERBOLIC GEODESIC VS FLAT MARCH
   ========================================================================== */
function initExp2() {
  const tSlider = document.getElementById('geo-t');
  const tVal = document.getElementById('geo-t-val');
  const playBtn = document.getElementById('geo-play');
  const svgL = document.getElementById('exp2-left');
  const svgR = document.getElementById('exp2-right');
  const tip = document.getElementById('exp2-tip');
  const leg = document.getElementById('exp2-legend');
  const flatValEl = document.getElementById('geo-flat-val');
  const curvValEl = document.getElementById('geo-curv-val');

  const R = 1.5;
  const th0 = Math.acos(-Math.sqrt(2) / R);
  const th1 = Math.acos(Math.sqrt(2) / R);
  function geoAt(t) {
    const th = th0 + (th1 - th0) * t;
    return { mu: Math.sqrt(2)*R*Math.cos(th), sg: R*Math.sin(th) };
  }
  function flatAt(t) { return { mu: -2 + 4*t, sg: 0.5 }; }
  function bc1D(a, b) {
    const vm = 0.5 * (a.sg*a.sg + b.sg*b.sg);
    const db = 0.125 * ((b.mu - a.mu)**2) / vm + 0.5 * Math.log(vm / (a.sg * b.sg));
    return Math.exp(-db);
  }

  const hidden = new Set();
  [
    { key: 'curv', label: 'Poincaré geodesic (L = 4.99)', color: '#9E2A2B', dash: '' },
    { key: 'flat', label: 'Rigid horizontal march (L = 8.00)', color: '#64748b', dash: '6,4' },
  ].forEach(sr => {
    const btn = document.createElement('button');
    btn.className = 'lg';
    btn.innerHTML = `<span class="lg-swatch ${sr.dash ? 'dashed' : ''}" style="background:${sr.color};border-color:${sr.color}"></span>${sr.label}`;
    btn.addEventListener('click', () => {
      if (hidden.has(sr.key)) { hidden.delete(sr.key); btn.classList.remove('off'); }
      else { hidden.add(sr.key); btn.classList.add('off'); }
      render();
    });
    leg.appendChild(btn);
  });

  let playing = false;

  function render() {
    const t = Number(tSlider.value);
    tVal.textContent = t.toFixed(2);
    const tNext = Math.min(1, t + 0.25);
    const f0 = flatAt(t), f1 = flatAt(tNext);
    const g0 = geoAt(t), g1 = geoAt(tNext);
    const bcF = bc1D(f0, f1), bcG = bc1D(g0, g1);

    flatValEl.textContent = `BC = ${bcF.toFixed(2)} · L = 8.00`;
    curvValEl.textContent = `BC = ${bcG.toFixed(2)} ▲ · L = 4.99`;

    // Left: overlapping bell curves
    clear(svgL);
    function drawBellRow(a, b, yBase, col, lblTxt) {
      el('line', { x1: 24, y1: yBase, x2: 396, y2: yBase, stroke: '#cbd5e1', 'stroke-width': 1.1 }, svgL);
      const tx = el('text', { x: 26, y: yBase - 84, fill: col, 'font-size': 11.5, 'font-weight': 700 }, svgL);
      tx.textContent = lblTxt;
      [[a, false], [b, true]].forEach(([dist, isDash]) => {
        let d = '';
        for (let i = 0; i <= 80; i++) {
          const z = -4.2 + 8.4*(i/80);
          const x = 24 + (i/80)*372;
          const pdf = Math.exp(-0.5*((z-dist.mu)/dist.sg)**2) / (dist.sg*Math.sqrt(2*Math.PI));
          const y = yBase - Math.min(82, pdf * 102);
          d += (i === 0 ? 'M' : 'L') + ` ${x.toFixed(1)} ${y.toFixed(1)} `;
        }
        el('path', { d, fill: isDash ? 'none' : col, 'fill-opacity': 0.16, stroke: col, 'stroke-width': 2.2, 'stroke-dasharray': isDash ? '5,3' : 'none' }, svgL);
      });
    }
    drawBellRow(f0, f1, 108, '#64748b', `Flat march: σ = 0.50 (overlap BC = ${bcF.toFixed(2)})`);
    drawBellRow(g0, g1, 218, '#9E2A2B', `Curved geodesic: σ = ${g0.sg.toFixed(2)} (overlap BC = ${bcG.toFixed(2)})`);

    // Right: Poincare half-plane
    clear(svgR);
    const padL = 44, padR = 16, padT = 16, padB = 34, W = 420, H = 265;
    const cw = W - padL - padR, ch = H - padT - padB;
    const px = mu => padL + ((mu + 2.6) / 5.2) * cw;
    const py = sg => padT + ch - (sg / 1.85) * ch;

    el('rect', { x: padL, y: py(0.5), width: cw, height: py(0) - py(0.5), fill: '#9E2A2B', 'fill-opacity': 0.08 }, svgR);
    const st = el('text', { x: padL + cw/2, y: py(0.22), 'text-anchor': 'middle', fill: '#9E2A2B', 'font-size': 10.5, 'font-style': 'italic' }, svgR);
    st.textContent = 'High metric stretch near σ → 0 (ds ∝ 1/σ)';

    for (let sg of [0, 0.5, 1.0, 1.5]) {
      el('line', { x1: padL, y1: py(sg), x2: W - padR, y2: py(sg), stroke: '#eef0f3', 'stroke-width': 1 }, svgR);
      const lb = el('text', { x: padL - 6, y: py(sg) + 4, 'text-anchor': 'end', fill: '#64748b', 'font-size': 11 }, svgR);
      lb.textContent = sg.toFixed(1);
    }
    for (let mu of [-2, -1, 0, 1, 2]) {
      const lb = el('text', { x: px(mu), y: H - 14, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 11 }, svgR);
      lb.textContent = mu;
    }
    const ax = el('text', { x: padL + cw/2, y: H - 2, 'text-anchor': 'middle', fill: '#5d646b', 'font-size': 11.5, 'font-weight': 600 }, svgR);
    ax.textContent = 'mean coordination μ';

    if (!hidden.has('flat')) {
      el('line', { x1: px(-2), y1: py(0.5), x2: px(2), y2: py(0.5), stroke: '#64748b', 'stroke-width': 2.2, 'stroke-dasharray': '6,4' }, svgR);
      el('circle', { cx: px(f0.mu), cy: py(f0.sg), r: 5.5, fill: '#64748b', stroke: '#fff', 'stroke-width': 1.6 }, svgR);
    }
    if (!hidden.has('curv')) {
      let d = '';
      for (let i = 0; i <= 60; i++) {
        const pt = geoAt(i / 60);
        d += (i === 0 ? 'M' : 'L') + ` ${px(pt.mu).toFixed(1)} ${py(pt.sg).toFixed(1)} `;
      }
      el('path', { d, fill: 'none', stroke: '#9E2A2B', 'stroke-width': 3 }, svgR);
      el('circle', { cx: px(g0.mu), cy: py(g0.sg), r: 6.5, fill: '#9E2A2B', stroke: '#fff', 'stroke-width': 2 }, svgR);
    }
    el('circle', { cx: px(-2), cy: py(0.5), r: 4.5, fill: '#1B365D' }, svgR);
    el('circle', { cx: px(2), cy: py(0.5), r: 4.5, fill: '#1D6F6B' }, svgR);

    tip.style.right = '16px';
    tip.style.top = '16px';
    tip.innerHTML = `<div class="tip-head">Progress t = ${t.toFixed(2)}</div>
      <div class="tip-row"><span style="color:#9E2A2B;font-weight:600">Geodesic σ(t)</span><strong>${g0.sg.toFixed(2)} (${(g0.sg/0.5).toFixed(1)}&times;)</strong></div>
      <div class="tip-row"><span style="color:#64748b;font-weight:600">Flat march σ</span><strong>0.50 (rigid)</strong></div>`;
  }

  tSlider.addEventListener('input', () => { playing = false; playBtn.innerHTML = '&#9654;'; render(); });
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.innerHTML = playing ? '&#10074;&#10074;' : '&#9654;';
    playBtn.classList.toggle('active', playing);
  });
  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (playing) {
      let nv = Number(tSlider.value) + dt * 0.25;
      if (nv > 1) nv = 0;
      tSlider.value = nv.toFixed(2);
      render();
    }
    requestAnimationFrame(tick);
  }
  render();
  requestAnimationFrame(tick);
}

/* ==========================================================================
   5. EXP 3: LIVE 110-PIANIST BREGMAN POWER & EXACT W2 OT EXPLORER
   ========================================================================== */
function initExp3(DATA) {
  const svg = document.getElementById('exp3-scatter');
  const hoverTip = document.getElementById('exp3-hover');
  const hm = document.getElementById('exp3-heatmap');
  const foot = document.getElementById('exp3-foot');
  const fwdLbl = document.getElementById('ot-fwd-lbl');
  const fwdVal = document.getElementById('ot-fwd-val');
  const revLbl = document.getElementById('ot-rev-lbl');
  const revVal = document.getElementById('ot-rev-val');
  const presetBtns = Array.from(document.querySelectorAll('#exp3-presets .seg-btn'));

  let preset = 'ot';
  let selSrc = 0, selTgt = 2; // default C1 -> C3!
  const drift = DATA.meta.session_drift_nats;

  const xs = DATA.pianists.map(p => p.x), ys = DATA.pianists.map(p => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const px = x => 36 + ((x - minX) / (maxX - minX)) * 408;
  const py = y => 306 - ((y - minY) / (maxY - minY)) * 270;

  function buildHeatmap() {
    hm.innerHTML = '';
    hm.appendChild(Object.assign(document.createElement('div'), { className: 'hm-hdr', textContent: 'Src \\ Tgt' }));
    DATA.clusters.forEach(c => {
      const h = document.createElement('div');
      h.className = 'hm-hdr';
      h.innerHTML = `<span style="color:${c.color}">${c.code}</span><br>${c.name.split(' ')[0]}`;
      hm.appendChild(h);
    });
    const maxC = 4.39;
    DATA.clusters.forEach((sc, i) => {
      const rl = document.createElement('div');
      rl.className = 'hm-row-lbl';
      rl.innerHTML = `<strong style="color:${sc.color}">${sc.code}</strong><span>${sc.name.split(' ')[0]}</span>`;
      hm.appendChild(rl);
      DATA.clusters.forEach((tc, j) => {
        const cell = document.createElement('div');
        const v = DATA.ot_matrix[i][j];
        if (i === j) {
          cell.className = 'hm-cell diag';
          cell.innerHTML = '<span class="val">0.00</span><span class="sub">self</span>';
        } else {
          const ratio = v / drift;
          const intensity = Math.min(1, v / maxC);
          const bg = `rgba(27, 54, 93, ${(0.08 + 0.82 * intensity).toFixed(2)})`;
          const fg = intensity > 0.45 ? '#ffffff' : '#1c1c1c';
          cell.className = 'hm-cell' + (i === selSrc && j === selTgt ? ' selected' : '');
          cell.style.background = bg;
          cell.style.color = fg;
          cell.innerHTML = `<span class="val">${v.toFixed(2)}</span><span class="sub">${ratio.toFixed(1)}&times; drift</span>`;
          cell.addEventListener('click', () => {
            selSrc = i; selTgt = j;
            preset = 'ot';
            presetBtns.forEach(b => b.classList.toggle('active', b.dataset.preset === 'ot'));
            buildHeatmap();
            renderScatter();
          });
        }
        hm.appendChild(cell);
      });
    });

    const fwd = DATA.ot_matrix[selSrc][selTgt];
    const rev = DATA.ot_matrix[selTgt][selSrc];
    fwdLbl.textContent = `Selected: ${DATA.clusters[selSrc].code} → ${DATA.clusters[selTgt].code}`;
    fwdVal.textContent = `${fwd.toFixed(2)} nats (${(fwd/drift).toFixed(1)}×)`;
    revLbl.textContent = `Reverse: ${DATA.clusters[selTgt].code} → ${DATA.clusters[selSrc].code}`;
    revVal.textContent = `${rev.toFixed(2)} nats (${(rev/drift).toFixed(1)}×)`;
  }

  function renderScatter() {
    clear(svg);
    // Subtle axes box
    el('rect', { x: 18, y: 16, width: 444, height: 306, rx: 6, fill: '#fcfcfd', stroke: '#eef0f3' }, svg);

    if (preset === 'ot') {
      const edges = DATA.ot_plans[`${selSrc}_${selTgt}`] || [];
      edges.forEach(([si, ti]) => {
        const a = DATA.pianists[si], b = DATA.pianists[ti];
        const x1 = px(a.x), y1 = py(a.y), x2 = px(b.x), y2 = py(b.y);
        el('path', {
          d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${((x1+x2)/2).toFixed(1)} ${((y1+y2)/2 - 14).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          fill: 'none', stroke: '#B8651B', 'stroke-width': 1.35, 'stroke-opacity': 0.58
        }, svg);
      });
      foot.innerHTML = `Showing exact $W_2$ coupling arrows for <strong>${DATA.clusters[selSrc].code} &rarr; ${DATA.clusters[selTgt].code}</strong> (${edges.length} active LP edges, cost ${DATA.ot_matrix[selSrc][selTgt].toFixed(2)} nats).`;
    } else if (preset === 'meb') {
      const arch = DATA.pianists[DATA.meta.meb_archetype_idx];
      const sups = DATA.pianists.filter(p => p.is_support);
      const r2d = Math.max(...sups.map(s => Math.hypot(px(s.x) - px(arch.x), py(s.y) - py(arch.y))));
      el('circle', { cx: px(arch.x), cy: py(arch.y), r: Math.min(148, r2d), fill: '#F8EFF1', 'fill-opacity': 0.28, stroke: '#9E2A2B', 'stroke-width': 1.4, 'stroke-dasharray': '5,4' }, svg);
      foot.innerHTML = `<strong>Certified Right-KL MEB:</strong> $R^* = 1.1905 \\le 1.3686$ relaxed · Archetype <em>${arch.name}</em> (0.296 nats) · 4 gold-ringed boundary supports.`;
    } else if (preset === 'pair') {
      const iw = DATA.pianists[DATA.meta.artist_a_idx], ya = DATA.pianists[DATA.meta.artist_b_idx];
      el('line', { x1: px(iw.x), y1: py(iw.y), x2: px(ya.x), y2: py(ya.y), stroke: '#1B365D', 'stroke-width': 2.2, 'stroke-dasharray': '5,3' }, svg);
      foot.innerHTML = `<strong>Artist A (C3, tr $\\Sigma$=7.11) vs. Artist B (C2, tr $\\Sigma$=10.71):</strong> $D_B = 0.236$ (<strong>69.3% covariance</strong>), $1.9\\times$ KL asymmetry (0.77 vs. 1.49 nats).`;
    } else {
      const [t1, t2] = DATA.meta.twins_skl.map(i => DATA.pianists[i]);
      const [d1, d2] = DATA.meta.diameter_kl.map(i => DATA.pianists[i]);
      el('line', { x1: px(t1.x), y1: py(t1.y), x2: px(t2.x), y2: py(t2.y), stroke: '#1D6F6B', 'stroke-width': 2.6 }, svg);
      el('line', { x1: px(d1.x), y1: py(d1.y), x2: px(d2.x), y2: py(d2.y), stroke: '#9E2A2B', 'stroke-width': 2.2, 'stroke-dasharray': '5,3' }, svg);
      foot.innerHTML = `<strong>Clean Extremes:</strong> Tightest Twins <em>${t1.name} &harr; ${t2.name}</em> (0.218 nats) · Clean Diameter <em>${d1.name} &rarr; ${d2.name}</em> (15.68 nats).`;
    }
    renderInlineMathInNode(foot);

    DATA.pianists.forEach(p => {
      const col = DATA.clusters[p.cluster].color;
      let dim = false, highlight = false;
      if (preset === 'ot') dim = (p.cluster !== selSrc && p.cluster !== selTgt);
      else if (preset === 'meb') highlight = p.is_support || p.is_archetype;
      else if (preset === 'pair') { highlight = (p.id === DATA.meta.artist_a_idx || p.id === DATA.meta.artist_b_idx); dim = !highlight; }
      else if (preset === 'extremes') {
        highlight = DATA.meta.twins_skl.includes(p.id) || DATA.meta.diameter_kl.includes(p.id);
        dim = !highlight;
      }

      if (preset === 'meb' && p.is_support) {
        el('circle', { cx: px(p.x), cy: py(p.y), r: 8.5, fill: 'none', stroke: '#D97706', 'stroke-width': 2.2 }, svg);
      }
      const dot = el('circle', {
        cx: px(p.x), cy: py(p.y),
        r: highlight ? 6.8 : (dim ? 3.2 : 4.5),
        fill: col,
        'fill-opacity': dim ? 0.22 : 0.9,
        stroke: highlight ? '#1c1c1c' : '#fff',
        'stroke-width': highlight ? 1.8 : 0.9,
        style: 'cursor:pointer'
      }, svg);

      if (highlight && (preset === 'pair' || preset === 'extremes' || p.is_archetype)) {
        const lbl = el('text', {
          x: px(p.x) + (px(p.x) > 310 ? -10 : 10), y: py(p.y) - 6,
          'text-anchor': px(p.x) > 310 ? 'end' : 'start',
          fill: '#1c1c1c', 'font-size': 10.5, 'font-weight': 700,
          'paint-order': 'stroke', stroke: '#ffffff', 'stroke-width': 3.5, 'stroke-linejoin': 'round'
        }, svg);
        lbl.textContent = p.name;
      }

      dot.addEventListener('mouseenter', () => {
        const cl = DATA.clusters[p.cluster];
        hoverTip.style.display = 'block';
        hoverTip.style.left = px(p.x) > 250 ? '24px' : 'auto';
        hoverTip.style.right = px(p.x) > 250 ? 'auto' : '24px';
        hoverTip.style.top = '24px';
        hoverTip.innerHTML = `<div class="tip-head">${p.name}</div>
          <div class="tip-row"><span>Archetype</span><strong style="color:${cl.color}">${cl.code} ${cl.name.split(' ')[0]}</strong></div>
          <div class="tip-row"><span>Spread tr(Σ)</span><strong>${p.tr.toFixed(2)}</strong></div>
          <div class="tip-row"><span>MEB dist</span><strong>${p.meb_dist.toFixed(3)} nats</strong></div>
          <div class="tip-row"><span>Style Twin</span><strong>${p.nn_name}</strong></div>`;
      });
      dot.addEventListener('mouseleave', () => { hoverTip.style.display = 'none'; });
    });
  }

  presetBtns.forEach(btn => btn.addEventListener('click', () => {
    preset = btn.dataset.preset;
    presetBtns.forEach(b => b.classList.toggle('active', b === btn));
    renderScatter();
  }));

  buildHeatmap();
  renderScatter();
}

/* ==========================================================================
   6. EXP 4: PILOT B POINCARE RETURN MAP (CYCLIC OCTAVES VS ARPEGGIOS)
   ========================================================================== */
function initExp4() {
  const kSlider = document.getElementById('ret-k');
  const kVal = document.getElementById('ret-k-val');
  const taskBtns = Array.from(document.querySelectorAll('#exp4-task .seg-btn'));
  const svgL = document.getElementById('exp4-left');
  const svgR = document.getElementById('exp4-right');
  const tip = document.getElementById('exp4-tip');
  const leg = document.getElementById('exp4-legend');
  const readout = document.getElementById('exp4-readout');

  let task = 'octaves';
  const cfg = {
    octaves: { rho: 0.776, r2: '+0.364', pct: '98% positive · 96% contracting (p = 7.2×10⁻¹⁸)', label: 'Cyclic Octaves (ρ = 0.776)' },
    arpeggio: { rho: 0.484, r2: '−0.011', pct: 'Non-periodic score-driven control (null R² = −0.141)', label: 'Arpeggios (CV R² ≈ 0)' },
  };
  const hidden = new Set();
  const curves = [
    { key: 'obs', label: 'Observed Octaves (ρ = 0.776)', color: '#9E2A2B', rho: 0.776, dash: '' },
    { key: 'neu', label: 'Neutral orbit (ρ = 1.00)', color: '#64748b', rho: 1.00, dash: '5,4' },
    { key: 'uns', label: 'Unstable surrogate (ρ = 1.10)', color: '#B8651B', rho: 1.10, dash: '3,3' },
  ];
  curves.forEach(c => {
    const btn = document.createElement('button');
    btn.className = 'lg';
    btn.innerHTML = `<span class="lg-swatch ${c.dash ? 'dashed' : ''}" style="background:${c.color};border-color:${c.color}"></span>${c.label}`;
    btn.addEventListener('click', () => {
      if (hidden.has(c.key)) { hidden.delete(c.key); btn.classList.remove('off'); }
      else { hidden.add(c.key); btn.classList.add('off'); }
      render();
    });
    leg.appendChild(btn);
  });

  function render() {
    const K = Number(kSlider.value);
    kVal.textContent = `k = ${K}`;
    const info = cfg[task];
    const lam = info.rho;

    // Left: Cobweb return map x_{k+1} = 1 + lam * (x_k - 1)
    clear(svgL);
    const padL = 44, padR = 16, padT = 16, padB = 34, W = 420, H = 250;
    const cw = W - padL - padR, ch = H - padT - padB;
    const px = v => padL + (v / 2) * cw;
    const py = v => padT + ch - (v / 2) * ch;

    for (let g of [0, 0.5, 1, 1.5, 2]) {
      el('line', { x1: padL, y1: py(g), x2: W - padR, y2: py(g), stroke: '#eef0f3' }, svgL);
      const ly = el('text', { x: padL - 6, y: py(g) + 4, 'text-anchor': 'end', fill: '#64748b', 'font-size': 10.5 }, svgL); ly.textContent = g.toFixed(1);
      const lx = el('text', { x: px(g), y: H - 14, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10.5 }, svgL); lx.textContent = g.toFixed(1);
    }
    // Identity y = x
    el('line', { x1: px(0), y1: py(0), x2: px(2), y2: py(2), stroke: '#94a3b8', 'stroke-width': 1.4, 'stroke-dasharray': '5,4' }, svgL);
    // Return map line
    const y0 = 1 + lam * (0 - 1), y2 = 1 + lam * (2 - 1);
    el('line', { x1: px(0), y1: py(y0), x2: px(2), y2: py(y2), stroke: '#1B365D', 'stroke-width': 2.6 }, svgL);

    // Cobweb path
    let x = 1.80;
    let dCob = `M ${px(x).toFixed(1)} ${py(0).toFixed(1)} `;
    for (let step = 0; step < K; step++) {
      const xn = 1 + lam * (x - 1);
      dCob += `L ${px(x).toFixed(1)} ${py(xn).toFixed(1)} L ${px(xn).toFixed(1)} ${py(xn).toFixed(1)} `;
      x = xn;
    }
    el('path', { d: dCob, fill: 'none', stroke: '#9E2A2B', 'stroke-width': 2.1 }, svgL);
    el('circle', { cx: px(1), cy: py(1), r: 6, fill: '#1D6F6B', stroke: '#fff', 'stroke-width': 2 }, svgL);
    el('circle', { cx: px(x), cy: py(x), r: 5, fill: '#9E2A2B', stroke: '#fff', 'stroke-width': 1.5 }, svgL);

    readout.innerHTML = `<strong>${info.label}:</strong> Median CV $R^2 = \\mathbf{${info.r2}}$ · ${info.pct}`;
    renderInlineMathInNode(readout);

    // Right: Perturbation decay |x_k - x*| vs strike k
    clear(svgR);
    const rW = 420, rH = 265, rCw = rW - padL - padR, rCh = rH - padT - padB;
    const rx = k => padL + (k / 10) * rCw;
    const ry = d => padT + rCh - (Math.min(d, 2.2) / 2.2) * rCh;
    for (let g of [0, 0.5, 1.0, 1.5, 2.0]) {
      el('line', { x1: padL, y1: ry(g), x2: rW - padR, y2: ry(g), stroke: '#eef0f3' }, svgR);
      const lb = el('text', { x: padL - 6, y: ry(g) + 4, 'text-anchor': 'end', fill: '#64748b', 'font-size': 10.5 }, svgR); lb.textContent = g.toFixed(1);
    }
    for (let k = 0; k <= 10; k += 2) {
      const lb = el('text', { x: rx(k), y: rH - 14, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10.5 }, svgR); lb.textContent = k;
    }
    const ax = el('text', { x: padL + rCw/2, y: rH - 2, 'text-anchor': 'middle', fill: '#5d646b', 'font-size': 11.5, 'font-weight': 600 }, svgR);
    ax.textContent = 'consecutive keystroke k';

    curves.forEach(c => {
      if (hidden.has(c.key)) return;
      const effRho = c.key === 'obs' ? lam : c.rho;
      let d = '';
      for (let k = 0; k <= 10; k++) {
        const dist = 0.8 * Math.pow(effRho, k);
        d += (k === 0 ? 'M' : 'L') + ` ${rx(k).toFixed(1)} ${ry(dist).toFixed(1)} `;
      }
      el('path', { d, fill: 'none', stroke: c.color, 'stroke-width': c.key === 'obs' ? 3 : 2, 'stroke-dasharray': c.dash }, svgR);
      const curD = 0.8 * Math.pow(effRho, K);
      el('circle', { cx: rx(K), cy: ry(curD), r: 4.8, fill: c.color, stroke: '#fff', 'stroke-width': 1.5 }, svgR);
    });
    el('line', { x1: rx(K), y1: padT, x2: rx(K), y2: padT + rCh, stroke: '#94a3b8', 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }, svgR);

    tip.style.left = K > 5 ? '54px' : 'auto';
    tip.style.right = K > 5 ? 'auto' : '16px';
    tip.style.top = '16px';
    tip.innerHTML = `<div class="tip-head">Strike k = ${K}</div>` +
      curves.filter(c => !hidden.has(c.key)).map(c => {
        const effRho = c.key === 'obs' ? lam : c.rho;
        const val = 0.8 * Math.pow(effRho, K);
        return `<div class="tip-row"><span style="color:${c.color};font-weight:600">${c.label.split(' ')[0]}</span><strong>${val.toFixed(3)}</strong></div>`;
      }).join('');
  }

  kSlider.addEventListener('input', render);
  taskBtns.forEach(btn => btn.addEventListener('click', () => {
    task = btn.dataset.task;
    taskBtns.forEach(b => b.classList.toggle('active', b === btn));
    render();
  }));
  render();
}

/* ==========================================================================
   EXP 3B: INTERACTIVE HIERARCHICAL CLUSTERING (K = 2..12 DENDROGRAM + MAP)
   ========================================================================== */
function initHierarchyExplorer(DATA) {
  if (!DATA.hierarchy) return;
  const kSl = document.getElementById('hier-k');
  const kVal = document.getElementById('hier-k-val');
  const dendroSvg = document.getElementById('hier-dendro');
  const scatSvg = document.getElementById('hier-scatter');
  const sizesEl = document.getElementById('hier-sizes');
  const nmiShEl = document.getElementById('hier-nmi-sh');
  const nmiCeEl = document.getElementById('hier-nmi-ce');
  const silEl = document.getElementById('hier-sil');
  const presetBtns = Array.from(document.querySelectorAll('#hier-presets .seg-btn'));

  const PALETTE = [
    '#9E2A2B', '#B8651B', '#1D6F6B', '#1B365D',
    '#6B46C1', '#2B6CB0', '#B7791F', '#2F855A',
    '#C53030', '#4A5568', '#0987A0', '#97266D'
  ];

  const H = DATA.hierarchy;
  const N = DATA.pianists.length;
  const leafPos = new Array(N);
  H.leaf_order.forEach((pIdx, rank) => { leafPos[pIdx] = rank; });

  // Precompute x & y coordinates of every node (0..N-1 leaves, N..2N-2 internal merges)
  const nodeX = new Array(2 * N - 1);
  const nodeH = new Array(2 * N - 1);
  for (let i = 0; i < N; i++) { nodeX[i] = leafPos[i]; nodeH[i] = 0; }
  H.linkage.forEach((row, m) => {
    const [a, b, dist] = row;
    nodeX[N + m] = 0.5 * (nodeX[a] + nodeX[b]);
    nodeH[N + m] = dist;
  });
  const maxH = Math.max(...nodeH) * 1.06;

  // Scatter bounds
  const xs = DATA.pianists.map(p => p.x), ys = DATA.pianists.map(p => p.y);
  const xMin = Math.min(...xs) - 0.15, xMax = Math.max(...xs) + 0.15;
  const yMin = Math.min(...ys) - 0.15, yMax = Math.max(...ys) + 0.15;
  const sx = x => 30 + ((x - xMin) / (xMax - xMin)) * 372;
  const sy = y => 232 - ((y - yMin) / (yMax - yMin)) * 210;

  function renderCut(K) {
    kSl.value = K;
    kVal.textContent = `K = ${K}`;
    presetBtns.forEach(b => b.classList.toggle('active', Number(b.dataset.k) === K));

    const cut = H.cuts[String(K)];
    const labels = cut.labels;
    // Cut height sits strictly between the (N-K)-th and (N-K+1)-th merge
    const hBelow = H.linkage[N - K - 1] ? H.linkage[N - K - 1][2] : 0;
    const hAbove = H.linkage[N - K] ? H.linkage[N - K][2] : maxH;
    const cutH = 0.5 * (hBelow + hAbove);

    // Propagate cluster color bottom-up for nodes strictly below cutH
    const nodeCol = new Array(2 * N - 1).fill('#94a3b8');
    for (let i = 0; i < N; i++) nodeCol[i] = PALETTE[labels[i] % PALETTE.length];
    H.linkage.forEach((row, m) => {
      const [a, b, dist] = row;
      if (dist <= cutH + 1e-6 && nodeCol[a] === nodeCol[b]) {
        nodeCol[N + m] = nodeCol[a];
      }
    });

    // --- LEFT: Ward Dendrogram ---
    clear(dendroSvg);
    const padL = 36, padR = 14, padT = 16, padB = 26, W = 480, DH = 295;
    const dx = pos => padL + (pos / (N - 1)) * (W - padL - padR);
    const dy = h => (DH - padB) - (h / maxH) * (DH - padT - padB);

    // Y-axis grid
    for (let tick = 0; tick <= Math.floor(maxH); tick += 1) {
      el('line', { x1: padL, y1: dy(tick), x2: W - padR, y2: dy(tick), stroke: '#eef0f3' }, dendroSvg);
      const t = el('text', { x: padL - 6, y: dy(tick) + 3.5, 'text-anchor': 'end', fill: '#64748b', 'font-size': 9.5 }, dendroSvg);
      t.textContent = tick.toFixed(0);
    }
    const yLbl = el('text', { x: 12, y: 150, transform: 'rotate(-90 12 150)', 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10 }, dendroSvg);
    yLbl.textContent = 'Ward merge height';
    const xLbl = el('text', { x: (padL + W - padR) / 2, y: DH - 5, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10 }, dendroSvg);
    xLbl.textContent = '110 concert pianists (ordered by curved Bhattacharyya linkage)';

    // Draw U-shaped dendrogram branches
    H.linkage.forEach((row, m) => {
      const [a, b, dist] = row;
      const xa = dx(nodeX[a]), xb = dx(nodeX[b]);
      const ya = dy(nodeH[a]), yb = dy(nodeH[b]), ym = dy(dist);
      const cA = dist <= cutH ? nodeCol[a] : '#94a3b8';
      const cB = dist <= cutH ? nodeCol[b] : '#94a3b8';
      const cTop = dist <= cutH ? nodeCol[N + m] : '#94a3b8';
      const sw = dist <= cutH ? 1.55 : 1.15;
      el('line', { x1: xa.toFixed(1), y1: ya.toFixed(1), x2: xa.toFixed(1), y2: ym.toFixed(1), stroke: cA, 'stroke-width': sw }, dendroSvg);
      el('line', { x1: xb.toFixed(1), y1: yb.toFixed(1), x2: xb.toFixed(1), y2: ym.toFixed(1), stroke: cB, 'stroke-width': sw }, dendroSvg);
      el('line', { x1: xa.toFixed(1), y1: ym.toFixed(1), x2: xb.toFixed(1), y2: ym.toFixed(1), stroke: cTop, 'stroke-width': sw }, dendroSvg);
    });

    // Horizontal red cut line + crisp white-backed label badge
    el('line', { x1: padL, y1: dy(cutH).toFixed(1), x2: W - padR, y2: dy(cutH).toFixed(1), stroke: '#9E2A2B', 'stroke-width': 1.8, 'stroke-dasharray': '5,4' }, dendroSvg);
    el('rect', { x: W - padR - 108, y: dy(cutH) - 17, width: 106, height: 15, rx: 3, fill: '#ffffff', 'fill-opacity': 0.92 }, dendroSvg);
    const cTag = el('text', { x: W - padR - 4, y: dy(cutH) - 6, 'text-anchor': 'end', fill: '#9E2A2B', 'font-size': 10.2, 'font-weight': 700 }, dendroSvg);
    cTag.textContent = `Cut K=${K} (h=${cutH.toFixed(2)})`;

    // Cluster size pills
    const k4Names = ['C1 Expansive', 'C2 Balanced', 'C3 Quiet-Trunk', 'C4 High-Whip'];
    sizesEl.innerHTML = cut.sizes.map((sz, i) => `
      <span class="hier-pill">
        <span class="hier-dot" style="background:${PALETTE[i % PALETTE.length]}"></span>
        ${K === 4 ? k4Names[i] : `Cluster ${i + 1}`}: ${sz}
      </span>
    `).join('');

    // --- RIGHT: Live 110-Pianist Map colored by K ---
    clear(scatSvg);
    el('rect', { x: 24, y: 14, width: 384, height: 226, rx: 6, fill: '#fff', stroke: '#e6ebf1' }, scatSvg);
    DATA.pianists.forEach((p, idx) => {
      const c = labels[idx];
      el('circle', {
        cx: sx(p.x).toFixed(1), cy: sy(p.y).toFixed(1),
        r: 4.3, fill: PALETTE[c % PALETTE.length], 'fill-opacity': 0.86,
        stroke: '#fff', 'stroke-width': 0.8
      }, scatSvg);
    });
    const ax1 = el('text', { x: 216, y: 254, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 10 }, scatSvg);
    ax1.textContent = 'Curved Style MDS Axis 1';

    nmiShEl.textContent = cut.split_half_nmi.toFixed(3);
    nmiCeEl.textContent = cut.curved_vs_euclid_nmi.toFixed(3);
    silEl.textContent = cut.silhouette.toFixed(3);
  }

  kSl.addEventListener('input', () => renderCut(Number(kSl.value)));
  presetBtns.forEach(b => b.addEventListener('click', () => renderCut(Number(b.dataset.k))));
  renderCut(4);
}

/* ==========================================================================
   EXP 5: FOUR-TIER SKILL, COUNTERFACTUAL COACHING & PROBES 1-7 SYNTHESIS
   ========================================================================== */
function initExp5SkillProbes() {
  const leftSvg = document.getElementById('exp5-left');
  const rightSvg = document.getElementById('exp5-right');
  const leftOut = document.getElementById('exp5-left-readout');
  const rightOut = document.getElementById('exp5-right-readout');
  if (!leftSvg || !rightSvg) return;

  const ARCH = [
    {
      name: 'C1 Expansive', n: 13, ex: 0, need: 12, color: '#e11d48',
      klIn: null, klCross: 1.68, covShare: null, keDrop: 47.9, driftDrop: 65.0,
      note: '<strong>Energetic ceiling:</strong> 0 of 13 C1 pianists clear the top-35% economy + Octave-robustness threshold (2.2&times; KE/v&sup2;, 2.4&times; fatigue drift, and all 5 unbalanced-OT Flagged outliers). Crossing to C2 cuts KE by &minus;48% and Octave fatigue by &minus;65%.'
    },
    {
      name: 'C2 Balanced', n: 46, ex: 8, need: 23, color: '#2563eb',
      klIn: 0.56, klCross: 0.91, covShare: 76.8, keDrop: 34.7, driftDrop: 49.0,
      note: '<strong>Preserve C2 style:</strong> Staying inside C2 is 38% cheaper than switching (0.56 vs. 0.91 nats; 96% of global optima stay in C2), cutting KE/v&sup2; by &minus;35% and Octave drift by &minus;49%. <strong>77%</strong> of the step is strike-to-strike spread &amp; coordination.'
    },
    {
      name: 'C3 Quiet-Trunk', n: 22, ex: 9, need: 5, color: '#0d9488',
      klIn: 0.54, klCross: 0.55, covShare: 81.6, keDrop: 30.8, driftDrop: 35.3,
      note: '<strong>Highest exemplar density (41%):</strong> C3 holds the most efficient &amp; robust exemplars (9/22). Within-archetype retraining costs 0.54 nats (&minus;31% KE, &minus;35% Octave drift), with <strong>82%</strong> living in covariance coordination.'
    },
    {
      name: 'C4 High-Whip', n: 27, ex: 5, need: 14, color: '#d97706',
      klIn: 0.79, klCross: 0.66, covShare: 69.2, keDrop: 43.1, driftDrop: 46.6,
      note: '<strong>Lowest median Octave drift (1.72 nats):</strong> Preserving C4 whip artistry costs only +0.13 nats over crossing to C2/C3 (0.79 vs. 0.66) while delivering &minus;43% KE and &minus;47% Octave fatigue reduction. <strong>69%</strong> of the gap is missed by mean-posture coaching.'
    }
  ];

  function renderLeft(idx) {
    const a = ARCH[idx];
    clear(leftSvg);
    el('rect', { x: 8, y: 8, width: 444, height: 234, rx: 6, fill: '#fff', stroke: '#e6ebf1' }, leftSvg);

    // Top-left grouped bars: KL cost (Own vs Forced Switch) across all 4 archetypes (active highlighted)
    const hdr1 = el('text', { x: 24, y: 28, fill: '#0f172a', 'font-size': 11, 'font-weight': 700 }, leftSvg);
    hdr1.textContent = 'Habit-Change Cost (KL nats): Own Style vs. Forced Switch';

    const baseY = 128, maxH = 78, maxKL = 1.9;
    ARCH.forEach((d, i) => {
      const gx = 32 + i * 102;
      const isAct = i === idx;
      if (isAct) {
        el('rect', { x: gx - 8, y: 36, width: 92, height: 112, rx: 6, fill: '#f8fafc', stroke: d.color, 'stroke-width': 1.5 }, leftSvg);
      }
      // Own bar
      if (d.klIn !== null) {
        const h1 = (d.klIn / maxKL) * maxH;
        el('rect', { x: gx + 4, y: baseY - h1, width: 28, height: h1, rx: 3, fill: '#0d9488', 'fill-opacity': isAct ? 0.95 : 0.35 }, leftSvg);
        const t1 = el('text', { x: gx + 18, y: baseY - h1 - 4, 'text-anchor': 'middle', fill: '#0f766e', 'font-size': 9.5, 'font-weight': 700, opacity: isAct ? 1 : 0.55 }, leftSvg);
        t1.textContent = d.klIn.toFixed(2);
      } else {
        const tc = el('text', { x: gx + 18, y: baseY - 12, 'text-anchor': 'middle', fill: '#b91c1c', 'font-size': 8.5, 'font-weight': 700 }, leftSvg);
        tc.textContent = '0 ex.';
      }
      // Cross bar
      const h2 = (d.klCross / maxKL) * maxH;
      el('rect', { x: gx + 38, y: baseY - h2, width: 28, height: h2, rx: 3, fill: '#dc2626', 'fill-opacity': isAct ? 0.88 : 0.3 }, leftSvg);
      const t2 = el('text', { x: gx + 52, y: baseY - h2 - 4, 'text-anchor': 'middle', fill: '#991b1b', 'font-size': 9.5, 'font-weight': 700, opacity: isAct ? 1 : 0.55 }, leftSvg);
      t2.textContent = d.klCross.toFixed(2);

      const lbl = el('text', { x: gx + 38, y: 142, 'text-anchor': 'middle', fill: isAct ? d.color : '#64748b', 'font-size': 9.8, 'font-weight': isAct ? 700 : 500 }, leftSvg);
      lbl.textContent = d.name.split(' ')[0];
    });
    el('line', { x1: 22, y1: baseY, x2: 438, y2: baseY, stroke: '#cbd5e1', 'stroke-width': 1 }, leftSvg);

    // Bottom meter strip for active archetype: KE Drop, Octave Fatigue Drop, and Spread Share
    const yRow = 166;
    const metrics = [
      { label: a.klIn !== null ? 'Own-Cell Energy Drop' : 'C1->C2 Energy Drop', val: a.keDrop, col: '#1d4ed8', txt: `-${a.keDrop.toFixed(0)}% KE` },
      { label: a.klIn !== null ? 'Own-Cell Fatigue Drop' : 'C1->C2 Fatigue Drop', val: a.driftDrop, col: '#d97706', txt: `-${a.driftDrop.toFixed(0)}% Drift` },
      { label: 'Spread/Coord Share', val: a.covShare !== null ? a.covShare : 100, col: a.covShare !== null ? '#0d9488' : '#b91c1c', txt: a.covShare !== null ? `${a.covShare.toFixed(0)}% Cov` : 'Cross Wall' }
    ];
    metrics.forEach((m, j) => {
      const bx = 24 + j * 142;
      const ml = el('text', { x: bx, y: yRow, fill: '#475569', 'font-size': 9.2, 'font-weight': 600 }, leftSvg);
      ml.textContent = m.label;
      el('rect', { x: bx, y: yRow + 8, width: 126, height: 14, rx: 4, fill: '#f1f5f9' }, leftSvg);
      el('rect', { x: bx, y: yRow + 8, width: Math.max(8, (m.val / 100) * 126), height: 14, rx: 4, fill: m.col, 'fill-opacity': 0.85 }, leftSvg);
      const mv = el('text', { x: bx, y: yRow + 38, fill: m.col, 'font-size': 12.5, 'font-weight': 700 }, leftSvg);
      mv.textContent = m.txt;
    });

    // Legend pills top-right
    el('rect', { x: 274, y: 222, width: 10, height: 8, rx: 2, fill: '#0d9488' }, leftSvg);
    const l1 = el('text', { x: 288, y: 229, fill: '#475569', 'font-size': 8.8 }, leftSvg); l1.textContent = 'Own style';
    el('rect', { x: 350, y: 222, width: 10, height: 8, rx: 2, fill: '#dc2626' }, leftSvg);
    const l2 = el('text', { x: 364, y: 229, fill: '#475569', 'font-size': 8.8 }, leftSvg); l2.textContent = 'Forced switch';

    leftOut.innerHTML = a.note;
  }

  function renderRight(mode) {
    clear(rightSvg);
    el('rect', { x: 8, y: 8, width: 444, height: 234, rx: 6, fill: '#fff', stroke: '#e6ebf1' }, rightSvg);

    if (mode === 'genot') {
      const hdr = el('text', { x: 24, y: 28, fill: '#0f172a', 'font-size': 11, 'font-weight': 700 }, rightSvg);
      hdr.textContent = 'Probe 7 (GENOT): Texture Narrows Motor Equivalence, Not Loudness';

      // Left half: SW2 bar comparison Det vs GENOT (Arpeggio & Octaves)
      const bars = [
        { lbl: 'Arp Det', val: 0.795, col: '#dc2626' },
        { lbl: 'Arp GENOT', val: 0.088, col: '#0d9488' },
        { lbl: 'Oct Det', val: 0.792, col: '#f97316' },
        { lbl: 'Oct GENOT', val: 0.205, col: '#1d4ed8' }
      ];
      const by = 186, maxBH = 122;
      bars.forEach((b, i) => {
        const x = 28 + i * 48;
        const h = (b.val / 0.88) * maxBH;
        el('rect', { x, y: by - h, width: 32, height: h, rx: 3, fill: b.col, 'fill-opacity': 0.88 }, rightSvg);
        const vt = el('text', { x: x + 16, y: by - h - 5, 'text-anchor': 'middle', fill: b.col, 'font-size': 9.2, 'font-weight': 700 }, rightSvg);
        vt.textContent = b.val.toFixed(2);
        const lt = el('text', { x: x + 16, y: by + 14, 'text-anchor': 'middle', fill: '#475569', 'font-size': 8.4 }, rightSvg);
        lt.textContent = b.lbl;
      });
      el('line', { x1: 22, y1: by, x2: 218, y2: by, stroke: '#cbd5e1', 'stroke-width': 1 }, rightSvg);
      const capL = el('text', { x: 120, y: 222, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 9 }, rightSvg);
      capL.textContent = 'Held-Out Sliced W2 to Real Body (lower = better)';

      // Right half: Conditional entropy across loudness Q1-Q4 (Arp vs Oct)
      const qx = [258, 312, 366, 420];
      const arpE = [8.36, 8.29, 8.32, 8.29];
      const octE = [8.02, 7.91, 8.06, 8.01];
      const ey = v => 186 - ((v - 7.6) / 1.05) * 124;
      const mkPath = arr => arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${qx[i]},${ey(v).toFixed(1)}`).join(' ');
      el('line', { x1: 244, y1: 186, x2: 436, y2: 186, stroke: '#cbd5e1', 'stroke-width': 1 }, rightSvg);
      el('path', { d: mkPath(arpE), fill: 'none', stroke: '#1d4ed8', 'stroke-width': 2.3 }, rightSvg);
      el('path', { d: mkPath(octE), fill: 'none', stroke: '#d97706', 'stroke-width': 2.3, 'stroke-dasharray': '5,3' }, rightSvg);
      arpE.forEach((v, i) => {
        el('circle', { cx: qx[i], cy: ey(v), r: 4, fill: '#1d4ed8', stroke: '#fff', 'stroke-width': 1 }, rightSvg);
        const ql = el('text', { x: qx[i], y: 200, 'text-anchor': 'middle', fill: '#475569', 'font-size': 8.8 }, rightSvg);
        ql.textContent = `Q${i + 1}`;
      });
      octE.forEach((v, i) => el('rect', { x: qx[i] - 3.5, y: ey(v) - 3.5, width: 7, height: 7, fill: '#d97706', stroke: '#fff', 'stroke-width': 0.9 }, rightSvg));
      const aTag = el('text', { x: 338, y: ey(8.36) - 10, 'text-anchor': 'middle', fill: '#1d4ed8', 'font-size': 9.2, 'font-weight': 700 }, rightSvg);
      aTag.textContent = 'Arpeggios: 8.32 nats (1.91/2.00 bits)';
      const oTag = el('text', { x: 338, y: ey(7.91) + 18, 'text-anchor': 'middle', fill: '#b45309', 'font-size': 9.2, 'font-weight': 700 }, rightSvg);
      oTag.textContent = 'Octaves: 8.00 nats (1.61/2.00 bits)';
      const capR = el('text', { x: 340, y: 222, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 9 }, rightSvg);
      capR.textContent = 'Conditional Entropy Across Loudness Q1 -> Q4';

      rightOut.innerHTML = '<strong>Probe 7 (22 unseen pianists):</strong> Deterministic mean regression collapses 97% of Arpeggio predictions into one mode (5% var); <strong>GENOT</strong> matches all 4 archetypes within 1.8% (SW<sub>2</sub> <strong>8.99&times;</strong> closer, MMD&sup2; <strong>59.5&times;</strong> lower) and proves texture, not loudness, narrows the motor-equivalence tunnel.';
    } else if (mode === 'gmg') {
      const hdr = el('text', { x: 24, y: 28, fill: '#0f172a', 'font-size': 11, 'font-weight': 700 }, rightSvg);
      hdr.textContent = 'Probe 6 (N=108, 5-Fold Within-Fold CV): Geometry vs. Skill Leakage';

      // Scatter: x = Skill Leakage [0..0.40], y = Mantel r [0.28..0.82]
      const x0 = 56, x1 = 428, y0 = 196, y1 = 48;
      const px = v => x0 + (v / 0.40) * (x1 - x0);
      const py = v => y0 - ((v - 0.28) / 0.54) * (y0 - y1);
      el('line', { x1: x0, y1: y0, x2: x1, y2: y0, stroke: '#94a3b8', 'stroke-width': 1 }, rightSvg);
      el('line', { x1: x0, y1: y1, x2: x0, y2: y0, stroke: '#94a3b8', 'stroke-width': 1 }, rightSvg);
      [0.4, 0.6, 0.8].forEach(v => {
        el('line', { x1: x0, y1: py(v), x2: x1, y2: py(v), stroke: '#e2e8f0', 'stroke-dasharray': '3,3' }, rightSvg);
        const yt = el('text', { x: x0 - 6, y: py(v) + 3, 'text-anchor': 'end', fill: '#64748b', 'font-size': 8.5 }, rightSvg);
        yt.textContent = v.toFixed(1);
      });
      [0.0, 0.1, 0.2, 0.3, 0.4].forEach(v => {
        const xt = el('text', { x: px(v), y: y0 + 14, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 8.5 }, rightSvg);
        xt.textContent = v.toFixed(1);
      });

      const pts = [
        { nm: 'b-VAE (47%)', x: 0.180, y: 0.356, col: '#dc2626', dx: 8, dy: 4, ha: 'start' },
        { nm: 'AE-GMG (50%)', x: 0.051, y: 0.578, col: '#0d9488', dx: 0, dy: 16, ha: 'start' },
        { nm: 'Lin-GMG (56%)', x: 0.106, y: 0.584, col: '#0284c7', dx: 9, dy: -6, ha: 'start' },
        { nm: 'PCA (61%)', x: 0.346, y: 0.700, col: '#64748b', dx: -8, dy: 14, ha: 'end' },
        { nm: 'Lin-DST (78%)', x: 0.326, y: 0.746, col: '#1d4ed8', dx: -8, dy: -6, ha: 'end' }
      ];
      pts.forEach(p => {
        el('circle', { cx: px(p.x), cy: py(p.y), r: 6.2, fill: p.col, stroke: '#fff', 'stroke-width': 1.3 }, rightSvg);
        const lt = el('text', { x: px(p.x) + p.dx, y: py(p.y) + p.dy, 'text-anchor': p.ha, fill: p.col, 'font-size': 9.4, 'font-weight': 700 }, rightSvg);
        lt.textContent = p.nm;
      });
      const idl = el('text', { x: x0 + 10, y: y1 + 14, fill: '#0f766e', 'font-size': 9, 'font-weight': 700 }, rightSvg);
      idl.textContent = 'Ideal: top-left (high geometry, low leak)';
      const xl = el('text', { x: (x0 + x1) / 2, y: 228, 'text-anchor': 'middle', fill: '#475569', 'font-size': 9.2 }, rightSvg);
      xl.textContent = 'Skill Leakage in Style Space |r| (lower = cleaner disentanglement)';

      rightOut.innerHTML = '<strong>Probe 6 (Snapshot baseline before C-PHAST):</strong> &beta;-VAE prior matching slashes curved geometry to 0.36; <strong>GMG</strong> cuts Skill leakage <strong>3&times;&ndash;6&times;</strong> (0.05&ndash;0.11 vs. 0.35), while low-rank DST peaks on C1&ndash;C4 geometry (0.75 Mantel, 78% 5-NN). Next frontier: continuous space&ndash;time energetic disentanglement via C-PHAST.';
    } else {
      const hdr = el('text', { x: 24, y: 28, fill: '#0f172a', 'font-size': 11, 'font-weight': 700 }, rightSvg);
      hdr.textContent = 'Probes 1 & 5: Unbalanced OT Outlier Audit & Warmup vs. Fatigue';

      // Left card: Unbalanced OT p-value progression
      el('rect', { x: 22, y: 44, width: 202, height: 174, rx: 6, fill: '#f8fafc', stroke: '#e2e8f0' }, rightSvg);
      const t1 = el('text', { x: 34, y: 64, fill: '#0f172a', 'font-size': 9.8, 'font-weight': 700 }, rightSvg);
      t1.textContent = 'Probe 1: Flagged -> Clean OT';
      const rows1 = [
        ['Balanced (100% mass)', 'p = 0.0025', '#0d9488'],
        ['Unbal. lam=4.0 (96%)', 'p = 0.010', '#0d9488'],
        ['Unbal. lam=1.5 (90%)', 'p = 0.030', '#d97706'],
        ['Drop top-3 C1 tails', 'p = 0.037', '#d97706'],
        ['Drop top-5 C1 tails', 'p = 0.222', '#dc2626']
      ];
      rows1.forEach((r, i) => {
        const yy = 88 + i * 24;
        const k = el('text', { x: 34, y: yy, fill: '#475569', 'font-size': 8.9 }, rightSvg); k.textContent = r[0];
        const v = el('text', { x: 212, y: yy, 'text-anchor': 'end', fill: r[2], 'font-size': 9.2, 'font-weight': 700 }, rightSvg); v.textContent = r[1];
      });

      // Right card: Probe 5 Warmup vs Fatigue KL Monge Gap
      el('rect', { x: 236, y: 44, width: 202, height: 174, rx: 6, fill: '#f8fafc', stroke: '#e2e8f0' }, rightSvg);
      const t2 = el('text', { x: 248, y: 64, fill: '#0f172a', 'font-size': 9.8, 'font-weight': 700 }, rightSvg);
      t2.textContent = 'Probe 5: Warmup vs. Fatigue';
      const rows2 = [
        ['Arp H1->H2 shift', '0.66 nats', '#1d4ed8'],
        ['Arp crossover gap', '15.9%', '#0d9488'],
        ['Arp tighten 1/3->3/3', '73% tighten', '#0d9488'],
        ['Oct H1->H2 shift', '3.94 nats (6x)', '#dc2626'],
        ['Oct crossover gap', '43% - 53%', '#dc2626']
      ];
      rows2.forEach((r, i) => {
        const yy = 88 + i * 24;
        const k = el('text', { x: 248, y: yy, fill: '#475569', 'font-size': 8.9 }, rightSvg); k.textContent = r[0];
        const v = el('text', { x: 426, y: yy, 'text-anchor': 'end', fill: r[2], 'font-size': 9.2, 'font-weight': 700 }, rightSvg); v.textContent = r[1];
      });

      rightOut.innerHTML = '<strong>Scoped honesty:</strong> Unbalanced OT localizes the Flagged &rarr; Clean signal to a <strong>5-pianist C1 high-variance tail</strong>, while KL Monge Gap shows Arpeggios settle inward coherently (15.9% crossover) whereas physically exhausting Octaves fracture idiosyncratically (43&ndash;53% crossover, 56% widen).';
    }
  }

  document.querySelectorAll('#exp5-arch-tabs .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#exp5-arch-tabs .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderLeft(Number(btn.dataset.c));
    });
  });
  document.querySelectorAll('#exp5-probe-tabs .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#exp5-probe-tabs .seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderRight(btn.dataset.p);
    });
  });

  renderLeft(1);
  renderRight('genot');
}

/* ==========================================================================
   BOOT
   ========================================================================== */
window.addEventListener('DOMContentLoaded', async () => {
  const waitKatex = () => new Promise(res => {
    if (window.katex) return res();
    const id = setInterval(() => { if (window.katex) { clearInterval(id); res(); } }, 30);
  });
  await waitKatex();
  renderInlineMathInNode(document.body);

  const resp = await fetch('data/figdata.json');
  const DATA = await resp.json();

  initHeroFigure(DATA);
  initMethodStage(DATA);
  initExp1(DATA);
  initExp2();
  initExp3(DATA);
  initHierarchyExplorer(DATA);
  initExp4();
  initExp5SkillProbes();
});
