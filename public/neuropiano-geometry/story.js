/* ==========================================================================
   Distributional Motor Geometry — Calm Editorial Interactivity
   Goodfire principles: still until touched, slow tactile decel, focus-dimming,
   sticky TOC rail that steps aside automatically for borderless breakouts.
   ========================================================================== */

(function () {
  "use strict";

  const INK = {
    paper: "#faf9fc",
    paper2: "#f2f0f7",
    ink: "#1b1a29",
    ink2: "#48465c",
    ink3: "#6c6a80",
    rule: "rgba(27,26,41,0.13)",
    orange: "#6346cc",
    teal: "#0d7564",
    tealS: "rgba(13,117,100,0.13)",
    crimson: "#bf1e2e",
    crimsonS: "rgba(191,30,46,0.12)",
    ochre: "#b8760b",
    ochreS: "rgba(184,118,11,0.14)",
    plum: "#5b3ec2",
    plumS: "rgba(91,62,194,0.12)",
  };
  const ARCH_COLS = [INK.crimson, INK.ochre, INK.teal, INK.plum];

  function setupCanvas(id) {
    const c = document.getElementById(id);
    if (!c) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.getAttribute("width") ? parseInt(c.getAttribute("width"), 10) : 600;
    const h = c.getAttribute("height") ? parseInt(c.getAttribute("height"), 10) : 340;
    c.width = w * dpr;
    c.height = h * dpr;
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    return { c, ctx, w, h };
  }

  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randn(rng) {
    return Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-12))) * Math.cos(2 * Math.PI * rng());
  }

  // 2x2 Linear Algebra
  function det2(S) { return S[0][0] * S[1][1] - S[0][1] * S[1][0]; }
  function inv2(S) {
    const d = det2(S);
    return [[S[1][1] / d, -S[0][1] / d], [-S[1][0] / d, S[0][0] / d]];
  }
  function mul2(A, B) {
    return [
      [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
      [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
    ];
  }
  function mv2(A, v) { return [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]]; }
  function tr2(A) { return A[0][0] + A[1][1]; }
  function eig2(S) {
    const tr = S[0][0] + S[1][1];
    const disc = Math.sqrt(Math.max(0, tr * tr * 0.25 - det2(S)));
    const l1 = tr * 0.5 + disc, l2 = Math.max(1e-6, tr * 0.5 - disc);
    const ang = Math.abs(S[0][1]) < 1e-9 ? (S[0][0] >= S[1][1] ? 0 : Math.PI / 2)
      : Math.atan2(l1 - S[0][0], S[0][1]);
    return { l1, l2, ang };
  }
  function chol2(S) {
    const l00 = Math.sqrt(S[0][0]);
    const l10 = S[1][0] / l00;
    const l11 = Math.sqrt(Math.max(1e-6, S[1][1] - l10 * l10));
    return [[l00, 0], [l10, l11]];
  }
  function kl2(m1, S1, m2, S2) {
    const i2 = inv2(S2);
    const dm = [m2[0] - m1[0], m2[1] - m1[1]];
    const i2dm = mv2(i2, dm);
    const mTerm = 0.5 * (dm[0] * i2dm[0] + dm[1] * i2dm[1]);
    const cTerm = Math.max(0, 0.5 * (tr2(mul2(i2, S1)) - 2 + Math.log(det2(S2) / det2(S1))));
    return { tot: mTerm + cTerm, m: mTerm, c: cTerm };
  }
  function bw2(m1, S1, m2, S2) {
    const dm2 = (m1[0] - m2[0]) ** 2 + (m1[1] - m2[1]) ** 2;
    const trProd = Math.sqrt(Math.max(0, tr2(mul2(S1, S2)) + 2 * Math.sqrt(Math.max(0, det2(S1) * det2(S2)))));
    return Math.sqrt(Math.max(0, dm2 + tr2(S1) + tr2(S2) - 2 * trProd));
  }
  function drawEllipse(ctx, cx, cy, S, scX, scY, nSig, stroke, fill, lw = 1.8, dash = []) {
    const { l1, l2, ang } = eig2(S);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scX, -scY);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.ellipse(0, 0, nSig * Math.sqrt(l1), nSig * Math.sqrt(l2), 0, 0, Math.PI * 2);
    ctx.restore();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      ctx.save();
      ctx.setLineDash(dash);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
      ctx.restore();
    }
  }

  // ========================================================================
  // CHROME: Frosted Header + Sticky Left TOC Rail (steps aside for breakouts)
  // ========================================================================
  function initChrome() {
    const hd = document.getElementById("site-hd");
    const rail = document.getElementById("toc-rail");
    const links = Array.from(document.querySelectorAll("#toc-list a"));
    const secs = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
    const breakouts = Array.from(document.querySelectorAll("figure.breakout"));

    function onScroll() {
      if (hd) hd.classList.toggle("is-scrolled", window.scrollY > 18);

      // Active section in TOC
      const mid = window.scrollY + window.innerHeight * 0.30;
      let active = 0;
      secs.forEach((s, i) => { if (s.offsetTop <= mid) active = i; });
      links.forEach((a, i) => a.classList.toggle("is-active", i === active));

      // Step left TOC rail aside whenever any wide breakout overlaps its vertical band (110px..440px)
      if (rail) {
        let overlap = false;
        const railTop = 105, railBot = 450;
        for (const fig of breakouts) {
          const r = fig.getBoundingClientRect();
          if (r.top < railBot && r.bottom > railTop) { overlap = true; break; }
        }
        rail.classList.toggle("is-stepped-aside", overlap);
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
  }

  // ========================================================================
  // FIGURE 1: CALM 4-STEP CURTAIN & REAL STUDIO AUDIO (ZERO PULSING)
  // ========================================================================
  function initFig1() {
    const cv = setupCanvas("canvas-f1-key");
    const vid = document.getElementById("f1-video");
    const aA = document.getElementById("f1-audio-a");
    const aB = document.getElementById("f1-audio-b");
    const cL = document.getElementById("f1-curtain-l");
    const cR = document.getElementById("f1-curtain-r");
    const veil = document.getElementById("f1-veil");
    const veilK = document.getElementById("f1-veil-kicker");
    const veilT = document.getElementById("f1-veil-title");
    const veilS = document.getElementById("f1-veil-sub");
    const veilBtn = document.getElementById("f1-veil-btn");
    const focusA = document.getElementById("f1-focus-a");
    const focusB = document.getElementById("f1-focus-b");
    const readout = document.getElementById("f1-readout");
    const note = document.getElementById("f1-note");
    const peakBtn = document.getElementById("f1-peak");
    const playBtn = document.getElementById("f1-play");
    const tBtns = [1, 2, 3, 4].map(n => document.getElementById(`f1-t${n}`));
    if (!cv || !vid) return;
    const { ctx, w, h } = cv;

    const DUR = 3.40;
    let step = 0; // 0 = initial quiet state; 1..4 = active tab
    let heardA = false, heardB = false, curtainOpen = false, mutedAfterOpen = false;
    let audioMode = "mute"; // "mute" | "a" | "b"

    function key48Depth(tSec, isB) {
      const p1 = (isB ? 9.35 : 9.52) * Math.exp(-Math.pow((tSec - (isB ? 1.56 : 1.55)) / (isB ? 0.075 : 0.068), 2));
      const p2 = (isB ? 10.00 : 8.73) * Math.exp(-Math.pow((tSec - (isB ? 2.09 : 2.07)) / (isB ? 0.088 : 0.072), 2));
      return p1 + p2;
    }

    function drawKeybar(tNorm) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper;
      ctx.fillRect(0, 0, w, h);

      ctx.font = "500 10.5px 'IBM Plex Mono', monospace";
      ctx.fillStyle = INK.ink3;
      ctx.fillText("OBSERVED AT KEY 48  ·  SYNCHRONIZED F-MAJOR ARPEGGIO", 4, 14);
      ctx.fillStyle = INK.teal;
      ctx.fillText("— ARTIST A", w - 210, 14);
      ctx.fillStyle = INK.crimson;
      ctx.fillText("-- ARTIST B", w - 102, 14);

      const x0 = 4, x1 = w - 4, ww = x1 - x0;
      const yBase = 26, yMax = 30;
      ctx.strokeStyle = INK.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, yBase); ctx.lineTo(x1, yBase); ctx.stroke();

      [[INK.teal, false, 2.0], [INK.crimson, true, 1.7]].forEach(([col, isB, lw]) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(isB ? [5, 4] : []);
        ctx.beginPath();
        for (let px = 0; px <= ww; px += 2) {
          const ts = (px / ww) * DUR;
          const y = yBase + (key48Depth(ts, isB) / 10.5) * yMax;
          if (px === 0) ctx.moveTo(x0 + px, y); else ctx.lineTo(x0 + px, y);
        }
        ctx.stroke();
        ctx.restore();
      });

      const px = x0 + tNorm * ww;
      ctx.strokeStyle = INK.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(px, 20); ctx.lineTo(px, h - 4); ctx.stroke();
    }

    function syncAudio(mode) {
      audioMode = mode;
      if (aA) aA.pause();
      if (aB) aB.pause();
      if (focusA) focusA.classList.toggle("is-on", curtainOpen && mode === "a");
      if (focusB) focusB.classList.toggle("is-on", curtainOpen && mode === "b");
      if (mode !== "mute") {
        if (vid.paused) {
          vid.play().catch(() => {});
          playBtn.textContent = "Pause";
        }
        const el = mode === "a" ? aA : aB;
        if (el) {
          try { el.currentTime = vid.currentTime || 0; } catch (_) {}
          el.play().catch(() => {});
        }
      }
    }

    function renderUI() {
      if (cL) cL.classList.toggle("is-open", curtainOpen);
      if (cR) cR.classList.toggle("is-open", curtainOpen);
      if (veil) veil.classList.toggle("is-hidden", curtainOpen);
      if (focusA) focusA.classList.toggle("is-on", curtainOpen && audioMode === "a");
      if (focusB) focusB.classList.toggle("is-on", curtainOpen && audioMode === "b");

      const nextIdx = !heardA ? 1 : !heardB ? 2 : !curtainOpen ? 3 : (!mutedAfterOpen && audioMode !== "mute") ? 4 : 0;
      const doneFlags = [heardA, heardB, curtainOpen, mutedAfterOpen];
      const baseLabels = ["1. Hear Artist A", "2. Hear Artist B", "3. Open Curtain", "4. Mute & Watch"];

      tBtns.forEach((b, i) => {
        if (!b) return;
        const n = i + 1;
        b.classList.remove("is-active", "is-done", "is-next");
        if (n === nextIdx) {
          b.classList.add("is-next");
        } else if (step === n) {
          b.classList.add("is-active");
        } else if (doneFlags[i]) {
          b.classList.add("is-done");
        }
        b.textContent = doneFlags[i]
          ? `✓ ${baseLabels[i]}`
          : (n === nextIdx ? `${baseLabels[i]} →` : baseLabels[i]);
      });

      if (!curtainOpen) {
        if (!heardA) {
          veilK.textContent = "Step 1 of 4 · Blind listening";
          veilT.textContent = "Listen to Artist A first, then Artist B.";
          veilS.textContent = "Both recordings come directly from the studio grand piano microphone while the curtain hides their bodies.";
          if (veilBtn) veilBtn.textContent = "1. Hear Artist A →";
          readout.textContent = "Step 1 of 4 · Curtain closed";
          note.innerHTML = "Click <strong>1. Hear Artist A →</strong> to listen to the first pianist behind the curtain.";
        } else if (!heardB) {
          veilK.textContent = "Step 2 of 4 · Compare by ear";
          veilT.textContent = "Now listen to Artist B play the same arpeggio.";
          veilS.textContent = "Notice how closely their timing and Key 48 depth align.";
          if (veilBtn) veilBtn.textContent = "2. Hear Artist B →";
          readout.textContent = "Playing Artist A · Next: 2. Hear Artist B";
          note.innerHTML = "Hearing <strong>Artist A</strong>. Next, click <strong>2. Hear Artist B →</strong> to hear the second pianist blind.";
        } else {
          veilK.textContent = "Step 3 of 4 · The reveal";
          veilT.textContent = "Nearly identical to the ear. Ready to open the curtain?";
          veilS.textContent = "Both pianists weigh ~67 kg and hit Key 48 in unison.";
          if (veilBtn) veilBtn.textContent = "3. Open Curtain →";
          readout.textContent = "Playing Artist B · Next: 3. Open Curtain";
          note.innerHTML = "Both pianists heard blind. Click <strong>3. Open Curtain →</strong> to reveal both real 80-DoF bodies.";
        }
      } else if (audioMode !== "mute") {
        readout.textContent = `Curtain open · Hearing Artist ${audioMode.toUpperCase()} · Next: 4. Mute & Watch`;
        note.innerHTML = "Curtain open. Click <strong>4. Mute &amp; Watch →</strong> to silence both tracks and study the pure 3D mechanics and energy traces.";
      } else {
        readout.textContent = "Curtain open · Muted · Pure 3D mechanics (393 mJ vs. 1,553 mJ)";
        note.innerHTML = "Audio muted. Watch <strong>Artist A</strong> (left, calm spine, 393 mJ) beside <strong>Artist B</strong> (right, sweeping trunk, 1,553 mJ · 3.9&times;), or click <strong>Key 48 peak</strong> to freeze the matched impact.";
      }
    }

    function runStep(n) {
      step = n;
      if (n === 1) {
        heardA = true;
        syncAudio("a");
      } else if (n === 2) {
        heardB = true;
        syncAudio("b");
      } else if (n === 3) {
        curtainOpen = true;
        if (vid.paused) { vid.play().catch(() => {}); playBtn.textContent = "Pause"; }
      } else if (n === 4) {
        curtainOpen = true;
        mutedAfterOpen = true;
        syncAudio("mute");
        if (vid.paused) { vid.play().catch(() => {}); playBtn.textContent = "Pause"; }
      }
      renderUI();
    }

    tBtns.forEach((b, i) => {
      if (!b) return;
      b.addEventListener("click", () => runStep(i + 1));
    });

    if (veilBtn) {
      veilBtn.addEventListener("click", () => {
        if (!heardA) runStep(1);
        else if (!heardB) runStep(2);
        else runStep(3);
      });
    }

    peakBtn.addEventListener("click", () => {
      curtainOpen = true;
      mutedAfterOpen = true;
      step = 4;
      syncAudio("mute");
      vid.pause();
      try { vid.currentTime = 2.067; } catch (_) {}
      playBtn.textContent = "Play";
      renderUI();
      drawKeybar(2.067 / DUR);
    });

    playBtn.addEventListener("click", () => {
      if (vid.paused) {
        vid.play().catch(() => {});
        playBtn.textContent = "Pause";
        if (audioMode !== "mute") syncAudio(audioMode);
      } else {
        vid.pause();
        if (aA) aA.pause();
        if (aB) aB.pause();
        playBtn.textContent = "Play";
      }
    });

    // Draw initial serene paused state; only animate playhead while video plays
    renderUI();
    drawKeybar(0);

    function tick() {
      if (!vid.paused) {
        const dur = (vid.duration && isFinite(vid.duration) && vid.duration > 0.5) ? vid.duration : DUR;
        const curT = (vid.currentTime || 0) % dur;
        drawKeybar(curT / dur);
        if (audioMode !== "mute") {
          const el = audioMode === "a" ? aA : aB;
          if (el && el.readyState >= 2) {
            const drift = Math.abs((el.currentTime || 0) - curT);
            if (drift > 0.08 && drift < dur - 0.12) { try { el.currentTime = curT; } catch (_) {} }
            if (el.paused) el.play().catch(() => {});
          }
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  // ========================================================================
  // FIGURE 2: REAL CLOUDS, COORDINATE SHEAR & 1D ASYMMETRY (STILL UNTIL TOUCHED)
  // ========================================================================
  function initFig2(fd) {
    const cv = setupCanvas("canvas-f2-clouds");
    const cvA = setupCanvas("canvas-f2-asym");
    if (!cv || !cvA) return;

    const aRaw = fd && fd.artist_a_2d;
    const bRaw = fd && fd.artist_b_2d;
    const aMu = aRaw ? aRaw.mu : [-0.45, -0.30];
    const aCov = aRaw ? aRaw.cov : [[0.65, -0.18], [-0.18, 0.52]];
    const bMu = bRaw ? bRaw.mu : [0.35, 0.20];
    const bCov = bRaw ? bRaw.cov : [[2.45, 0.85], [0.85, 1.65]];

    const rng = mulberry32(110);
    const LA = chol2(aCov), LB = chol2(bCov);
    const ptsA = Array.from({ length: 55 }, () => { const v = mv2(LA, [randn(rng), randn(rng)]); return [aMu[0] + v[0], aMu[1] + v[1]]; });
    const ptsB = Array.from({ length: 55 }, () => { const v = mv2(LB, [randn(rng), randn(rng)]); return [bMu[0] + v[0], bMu[1] + v[1]]; });

    const flatDist = (m1, S1, m2, S2) => Math.sqrt(
      (m1[0] - m2[0]) ** 2 + (m1[1] - m2[1]) ** 2 +
      (S1[0][0] - S2[0][0]) ** 2 + 2 * (S1[0][1] - S2[0][1]) ** 2 + (S1[1][1] - S2[1][1]) ** 2
    );
    const kl0 = kl2(bMu, bCov, aMu, aCov);
    const bw0 = bw2(bMu, bCov, aMu, aCov);
    const euc0 = flatDist(bMu, bCov, aMu, aCov);

    let collapse = 0, targetCol = 0, shear = 0, flipDir = false, animId = null;
    const shearSl = document.getElementById("f2-shear");
    const shearVal = document.getElementById("f2-shear-val");

    function renderAsym() {
      const { ctx, w, h } = cvA;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);

      const xmin = -5.5, xmax = 5.5, yBase = h - 22, yScale = h - 42;
      const toX = x => ((x - xmin) / (xmax - xmin)) * (w - 20) + 10;
      const gpdf = (x, s) => Math.exp(-0.5 * (x / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
      const maxP = gpdf(0, 1);

      ctx.strokeStyle = INK.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(10, yBase); ctx.lineTo(w - 10, yBase); ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xmin + (i / 140) * (xmax - xmin);
        const pw = gpdf(x, 2), pt = gpdf(x, 1);
        const y = yBase - (flipDir ? Math.min(pt, pw) : Math.max(0, pw - pt)) / maxP * yScale;
        if (i === 0) ctx.moveTo(toX(x), yBase);
        ctx.lineTo(toX(x), y);
      }
      ctx.lineTo(toX(xmax), yBase); ctx.closePath();
      ctx.fillStyle = flipDir ? INK.tealS : INK.crimsonS;
      ctx.fill();

      [[2, INK.crimson], [1, INK.teal]].forEach(([s, col]) => {
        ctx.strokeStyle = col; ctx.lineWidth = 2.0; ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const x = xmin + (i / 140) * (xmax - xmin);
          const y = yBase - (gpdf(x, s) / maxP) * yScale;
          if (i === 0) ctx.moveTo(toX(x), y); else ctx.lineTo(toX(x), y);
        }
        ctx.stroke();
      });

      ctx.font = "500 11px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = flipDir ? INK.teal : INK.crimson;
      ctx.fillText(
        flipDir ? "Tight → Wide: 0.318 nats (tight sits comfortably inside wide)"
                : "Wide → Tight: 0.807 nats (2.54× · wide tails overflow tight model)",
        10, 14
      );
      const tag = document.getElementById("f2-asym-tag");
      tag.textContent = flipDir ? "0.318 nats (containment)" : "0.807 nats (2.54× overflow)";
      tag.style.color = flipDir ? INK.teal : INK.crimson;
    }

    function renderClouds() {
      const A = [[1, shear], [0, 1]];
      const At = [[1, 0], [shear, 1]];
      const aM = mv2(A, aMu), bM = mv2(A, bMu);
      const aS = mul2(mul2(A, aCov), At), bS = mul2(mul2(A, bCov), At);

      const klNow = kl2(bM, bS, aM, aS);
      const bwNow = bw2(bM, bS, aM, aS);
      const eucNow = flatDist(bM, bS, aM, aS);
      const klPct = Math.abs(klNow.tot - kl0.tot) / kl0.tot * 100;
      const bwPct = (bwNow - bw0) / bw0 * 100;
      const eucPct = (eucNow - euc0) / euc0 * 100;
      const covPct = klNow.c / (klNow.tot + 1e-12) * 100;

      document.getElementById("f2-kl-drift").textContent = `+${klPct.toFixed(3)}%`;
      document.getElementById("f2-bw-drift").textContent = `+${bwPct.toFixed(1)}%`;
      document.getElementById("f2-euc-drift").textContent = `+${eucPct.toFixed(0)}%`;
      document.getElementById("f2-kl-bar").style.width = `${Math.max(1.5, Math.min(100, klPct))}%`;
      document.getElementById("f2-bw-bar").style.width = `${Math.max(1.5, Math.min(100, bwPct / 2.2))}%`;
      document.getElementById("f2-euc-bar").style.width = `${Math.max(1.5, Math.min(100, eucPct / 8))}%`;

      document.getElementById("f2-cov-tag").textContent = collapse > 0.8 ? "0% in Σ (erased)" : `${covPct.toFixed(0)}% of KL in Σ`;
      document.getElementById("f2-readout").textContent = collapse > 0.8
        ? `Average-only mirage · D_mean = ${klNow.m.toFixed(2)} nats · D_cov erased`
        : `D_mean = ${klNow.m.toFixed(2)} nats · D_cov = ${klNow.c.toFixed(2)} nats (${covPct.toFixed(0)}% in Σ)`;

      const { ctx, w, h } = cv;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5, cy = h * 0.53;
      const sc = 45 / (1 + shear * 0.40);

      // Hairline sheared grid
      ctx.strokeStyle = "rgba(27,26,41,0.08)"; ctx.lineWidth = 1;
      for (let g = -6; g <= 6; g++) {
        const p1 = mv2(A, [g, -6]), p2 = mv2(A, [g, 6]);
        ctx.beginPath(); ctx.moveTo(cx + p1[0] * sc, cy - p1[1] * sc); ctx.lineTo(cx + p2[0] * sc, cy - p2[1] * sc); ctx.stroke();
        const q1 = mv2(A, [-6, g]), q2 = mv2(A, [6, g]);
        ctx.beginPath(); ctx.moveTo(cx + q1[0] * sc, cy - q1[1] * sc); ctx.lineTo(cx + q2[0] * sc, cy - q2[1] * sc); ctx.stroke();
      }

      const keep = 1 - collapse;
      function drawCloud(pts, mu, S, col, soft) {
        const mx = cx + mu[0] * sc, my = cy - mu[1] * sc;
        if (keep > 0.04) {
          const Sd = [[S[0][0] * keep * keep, S[0][1] * keep * keep], [S[1][0] * keep * keep, S[1][1] * keep * keep]];
          drawEllipse(ctx, mx, my, Sd, sc, sc, 2.0, col + "66", soft, 1.3, [4, 4]);
          drawEllipse(ctx, mx, my, Sd, sc, sc, 1.0, col, soft, 2.1);
          ctx.fillStyle = col; ctx.globalAlpha = 0.44 * keep;
          pts.forEach(p => {
            const ps = mv2(A, p);
            const x = cx + (mu[0] + (ps[0] - mu[0]) * keep) * sc;
            const y = cy - (mu[1] + (ps[1] - mu[1]) * keep) * sc;
            ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
          });
          ctx.globalAlpha = 1;
        }
        ctx.beginPath(); ctx.arc(mx, my, collapse > 0.6 ? 6.5 : 4.8, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = INK.paper; ctx.lineWidth = 1.8; ctx.stroke();
      }
      drawCloud(ptsB, bM, bS, INK.crimson, INK.crimsonS);
      drawCloud(ptsA, aM, aS, INK.teal, INK.tealS);

      ctx.font = "500 12px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.teal; ctx.fillText("● Artist A (tight cloud)", 8, 18);
      ctx.fillStyle = INK.crimson; ctx.fillText("● Artist B (wide cloud)", w - 155, 18);

      if (collapse > 0.75) {
        ctx.fillStyle = INK.crimson;
        ctx.font = "500 12px 'IBM Plex Sans', sans-serif";
        ctx.fillText(`Average posture erases ${covPct.toFixed(0)}% of the divergence between Artist A and Artist B.`, 8, h - 10);
      }
    }

    function animateCollapse() {
      if (animId) cancelAnimationFrame(animId);
      function step() {
        collapse += (targetCol - collapse) * 0.14;
        renderClouds();
        if (Math.abs(targetCol - collapse) > 0.004) {
          animId = requestAnimationFrame(step);
        } else {
          collapse = targetCol;
          renderClouds();
          animId = null;
        }
      }
      animId = requestAnimationFrame(step);
    }

    document.querySelectorAll("#f2-mode .tab-btn").forEach(b => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#f2-mode .tab-btn").forEach(x => x.classList.remove("is-active"));
        b.classList.add("is-active");
        targetCol = b.dataset.mode === "mean" ? 1 : 0;
        animateCollapse();
      });
    });
    shearSl.addEventListener("input", () => {
      shear = parseFloat(shearSl.value);
      shearVal.textContent = shear.toFixed(2);
      renderClouds();
    });
    document.getElementById("f2-flip").addEventListener("click", () => {
      flipDir = !flipDir;
      renderAsym();
    });

    renderAsym();
    renderClouds();
  }

  // ========================================================================
  // FIGURE 3: BREGMAN POWER LIFTING & EMPTY-CELL LAW (CALM PRESET SWITCHER)
  // ========================================================================
  function initFig3(fd) {
    const cvC = setupCanvas("canvas-f3-cells");
    const cvP = setupCanvas("canvas-f3-parab");
    if (!cvC || !cvP) return;

    const sites = [
      { code: "C1", x: -0.78, y: 0.35, prior: 13 / 110, col: INK.crimson, baseW: 0.14 },
      { code: "C2", x: -0.04, y: -0.06, prior: 47 / 110, col: INK.ochre, baseW: 0.09 },
      { code: "C3", x: 0.32, y: 0.08, prior: 23 / 110, col: INK.teal, baseW: -0.04 },
      { code: "C4", x: 0.72, y: -0.26, prior: 27 / 110, col: INK.plum, baseW: 0.05 },
    ];
    const pianists = fd && Array.isArray(fd.pianists) ? fd.pianists : [];

    let morph = 1.0, targetMorph = 1.0;
    let alpha = 0.15, targetAlpha = 0.15;
    let animId = null;

    const alphaSl = document.getElementById("f3-alpha");
    const alphaVal = document.getElementById("f3-alpha-val");

    function render() {
      const weights = sites.map(s => s.baseW + 1.15 * alpha * Math.log(s.prior / 0.25));
      const { ctx, w, h } = cvC;
      ctx.clearRect(0, 0, w, h);
      const xmin = -1.35, xmax = 1.35, ymin = -0.95, ymax = 0.95;
      const toX = x => ((x - xmin) / (xmax - xmin)) * w;
      const toY = y => h - ((y - ymin) / (ymax - ymin)) * h;

      const step = 5, counts = [0, 0, 0, 0];
      const cellOf = (px, py) => {
        const x = xmin + (px / w) * (xmax - xmin), y = ymax - (py / h) * (ymax - ymin);
        const curve = (1 - morph) * 0.44;
        const xw = x + curve * (0.35 * y * y - 0.15 * x * y);
        const yw = y + curve * (0.28 * Math.sin(x * 2.4));
        let best = 0, bestD = 1e9;
        for (let c = 0; c < 4; c++) {
          const d = (xw - sites[c].x) ** 2 + (yw - sites[c].y) ** 2 - weights[c];
          if (d < bestD) { bestD = d; best = c; }
        }
        return best;
      };

      const cellFills = [
        "rgba(191,30,46,0.09)",
        "rgba(184,118,11,0.09)",
        "rgba(13,117,100,0.11)",
        "rgba(91,62,194,0.09)",
      ];
      for (let py = 0; py < h; py += step) {
        for (let px = 0; px < w; px += step) {
          const b = cellOf(px, py);
          counts[b]++;
          ctx.fillStyle = cellFills[b];
          ctx.fillRect(px, py, step, step);
        }
      }

      // Crisp cell boundary hairlines
      ctx.fillStyle = "rgba(27,26,41,0.34)";
      for (let py = 0; py < h - step; py += step) {
        for (let px = 0; px < w - step; px += step) {
          const c0 = cellOf(px, py);
          if (cellOf(px + step, py) !== c0 || cellOf(px, py + step) !== c0) {
            ctx.fillRect(px, py, 1.5, 1.5);
          }
        }
      }

      // Real pianist scatter
      let maxAbsX = 0.25, maxAbsY = 0.25;
      pianists.forEach(p => { maxAbsX = Math.max(maxAbsX, Math.abs(p.x || 0)); maxAbsY = Math.max(maxAbsY, Math.abs(p.y || 0)); });
      pianists.forEach(p => {
        const px = toX((p.x / maxAbsX) * 0.92), py = toY((p.y / maxAbsY) * 0.72);
        ctx.beginPath(); ctx.arc(px, py, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = ARCH_COLS[p.cluster];
        ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
      });

      // Site centroids
      sites.forEach(s => {
        const px = toX(s.x), py = toY(s.y);
        ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = s.col; ctx.fill();
        ctx.strokeStyle = INK.paper; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.font = "500 11.5px 'IBM Plex Mono', monospace";
        ctx.fillStyle = INK.ink;
        ctx.fillText(s.code, px + 8, py + 4);
      });

      const tot = counts.reduce((a, b) => a + b, 0);
      const c3Pct = (counts[2] / tot) * 100;
      const c3Tag = document.getElementById("f3-c3-tag");
      const ro = document.getElementById("f3-readout");
      if (c3Pct < 0.2) {
        c3Tag.textContent = "C3 SWALLOWED (0 cells)";
        c3Tag.style.color = INK.crimson;
        ro.textContent = `Unscaled prior · α = ${alpha.toFixed(2)} · C3 vanishes into empty cell`;
      } else {
        c3Tag.textContent = `C3 alive (${c3Pct.toFixed(0)}% area)`;
        c3Tag.style.color = INK.teal;
        ro.textContent = `${morph > 0.5 ? "Flat Power cells" : "Curved KL space"} · α = ${alpha.toFixed(2)} · C3 alive`;
      }

      // --- RIGHT CANVAS: 1D Parabola y = x^2 & Supporting Planes H_c(x) ---
      const { ctx: cp, w: wp, h: hp } = cvP;
      cp.clearRect(0, 0, wp, hp);
      cp.fillStyle = INK.paper; cp.fillRect(0, 0, wp, hp);

      const x0 = -1.35, x1 = 1.35, y0 = -0.35, y1 = 1.95;
      const tx = x => ((x - x0) / (x1 - x0)) * (wp - 32) + 16;
      const ty = y => hp - 34 - ((y - y0) / (y1 - y0)) * (hp - 56);

      // Parabola y = x^2
      cp.strokeStyle = INK.ink; cp.lineWidth = 1.8; cp.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = x0 + (i / 140) * (x1 - x0);
        if (i === 0) cp.moveTo(tx(x), ty(x * x)); else cp.lineTo(tx(x), ty(x * x));
      }
      cp.stroke();

      // 4 tangent planes H_c(x) = 2 s_c x - s_c^2 + w_c
      const s1d = [
        { x: -0.82, w: 0.14 + 1.15 * alpha * Math.log((13 / 110) / 0.25), col: INK.crimson, code: "C1" },
        { x: -0.05, w: 0.09 + 1.15 * alpha * Math.log((47 / 110) / 0.25), col: INK.ochre, code: "C2" },
        { x: 0.34,  w: -0.04 + 1.15 * alpha * Math.log((23 / 110) / 0.25), col: INK.teal, code: "C3" },
        { x: 0.80,  w: 0.05 + 1.15 * alpha * Math.log((27 / 110) / 0.25), col: INK.plum, code: "C4" },
      ];
      s1d.forEach(s => {
        cp.strokeStyle = s.col; cp.lineWidth = 1.4; cp.globalAlpha = 0.78;
        cp.beginPath();
        cp.moveTo(tx(x0), ty(2 * s.x * x0 - s.x * s.x + s.w));
        cp.lineTo(tx(x1), ty(2 * s.x * x1 - s.x * s.x + s.w));
        cp.stroke();
        cp.globalAlpha = 1;
      });

      // Floor strip projecting the upper envelope (winning cell)
      const floorY = hp - 18;
      let prevW = -1;
      for (let px = 16; px <= wp - 16; px += 2) {
        const x = x0 + ((px - 16) / (wp - 32)) * (x1 - x0);
        let best = 0, bestY = -1e9;
        s1d.forEach((s, i) => {
          const val = 2 * s.x * x - s.x * s.x + s.w;
          if (val > bestY) { bestY = val; best = i; }
        });
        cp.fillStyle = s1d[best].col;
        cp.fillRect(px, floorY, 2.5, 6);
        if (prevW !== -1 && prevW !== best) {
          cp.strokeStyle = "rgba(27,26,41,0.28)"; cp.lineWidth = 1; cp.setLineDash([3, 3]);
          cp.beginPath(); cp.moveTo(px, ty(bestY)); cp.lineTo(px, floorY); cp.stroke();
          cp.setLineDash([]);
        }
        prevW = best;
      }
      cp.font = "500 10.5px 'IBM Plex Mono', monospace";
      cp.fillStyle = INK.ink3;
      cp.fillText("Projected 1D Power cells (upper envelope)", 16, hp - 24);
    }

    function animateTo(mTarget, aTarget) {
      targetMorph = mTarget; targetAlpha = aTarget;
      if (animId) cancelAnimationFrame(animId);
      function tick() {
        morph += (targetMorph - morph) * 0.14;
        alpha += (targetAlpha - alpha) * 0.14;
        alphaSl.value = alpha.toFixed(2);
        alphaVal.textContent = alpha.toFixed(2);
        render();
        if (Math.abs(targetMorph - morph) > 0.004 || Math.abs(targetAlpha - alpha) > 0.004) {
          animId = requestAnimationFrame(tick);
        } else {
          morph = targetMorph; alpha = targetAlpha;
          alphaSl.value = alpha.toFixed(2);
          alphaVal.textContent = alpha.toFixed(2);
          render();
          animId = null;
        }
      }
      animId = requestAnimationFrame(tick);
    }

    document.querySelectorAll("#f3-presets .tab-btn").forEach(b => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#f3-presets .tab-btn").forEach(x => x.classList.remove("is-active"));
        b.classList.add("is-active");
        const p = b.dataset.p;
        if (p === "curved") animateTo(0.0, 0.15);
        else if (p === "flat") animateTo(1.0, 0.15);
        else animateTo(1.0, 1.0);
      });
    });
    alphaSl.addEventListener("input", () => {
      alpha = parseFloat(alphaSl.value);
      targetAlpha = alpha;
      alphaVal.textContent = alpha.toFixed(2);
      render();
    });
    render();
  }

  // ========================================================================
  // FIGURE 4: STRENUOUS OCTAVE FATIGUE (STILL BY DEFAULT, CALM STEPPING)
  // ========================================================================
  function initFig4() {
    const cv = setupCanvas("canvas-f4");
    if (!cv) return;
    const { ctx, w, h } = cv;

    const N = 48;
    const rng = mulberry32(108);
    const keC1 = Array.from({ length: N }, (_, i) => {
      const f = i / (N - 1);
      return 7400 * Math.pow(1 - 0.705 * f, 1.08) + (rng() - 0.5) * 420;
    });
    const keC4 = Array.from({ length: N }, (_, i) => {
      const f = i / (N - 1);
      return 3450 * (1 - 0.235 * f) + (rng() - 0.5) * 260;
    });

    let prog = 0.92, targetProg = 0.92, playing = false, animId = null;
    const playBtn = document.getElementById("f4-play");
    const readout = document.getElementById("f4-readout");
    const tabs = Array.from(document.querySelectorAll("#f4-tabs .tab-btn"));

    function render() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);

      // Left 62%: KE/v^2 time course
      const lx0 = 56, lx1 = w * 0.61, ly0 = 36, ly1 = h - 46;
      const lw = lx1 - lx0, lh = ly1 - ly0;

      // Subtle Early & Late bands
      ctx.fillStyle = "rgba(13,117,100,0.05)";
      ctx.fillRect(lx0, ly0, lw * 0.33, lh);
      ctx.fillStyle = "rgba(191,30,46,0.055)";
      ctx.fillRect(lx0 + lw * 0.67, ly0, lw * 0.33, lh);

      ctx.font = "500 10px 'IBM Plex Mono', monospace";
      ctx.fillStyle = INK.teal; ctx.fillText("EARLY THIRD", lx0 + 8, ly0 + 15);
      ctx.fillStyle = INK.crimson; ctx.fillText("LATE THIRD (FATIGUE)", lx0 + lw * 0.67 + 8, ly0 + 15);

      // Horizontal hairline grid
      ctx.strokeStyle = INK.rule; ctx.lineWidth = 1;
      [0, 4000, 8000].forEach(v => {
        const y = ly1 - (v / 8500) * lh;
        ctx.beginPath(); ctx.moveTo(lx0, y); ctx.lineTo(lx1, y); ctx.stroke();
        ctx.fillStyle = INK.ink3;
        ctx.fillText(v === 0 ? "0" : `${v}`, 12, y + 3);
      });

      const idxCur = Math.max(1, Math.floor(prog * (N - 1)));
      function drawSeries(arr, col) {
        // Ghost full trajectory
        ctx.strokeStyle = col + "26"; ctx.lineWidth = 1.3; ctx.beginPath();
        arr.forEach((v, i) => {
          const x = lx0 + (i / (N - 1)) * lw, y = ly1 - (v / 8500) * lh;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Active trajectory up to cursor
        ctx.strokeStyle = col; ctx.lineWidth = 2.3; ctx.beginPath();
        for (let i = 0; i <= idxCur; i++) {
          const x = lx0 + (i / (N - 1)) * lw, y = ly1 - (arr[i] / 8500) * lh;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();

        const cx = lx0 + (idxCur / (N - 1)) * lw, cy = ly1 - (arr[idxCur] / 8500) * lh;
        ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = INK.paper; ctx.lineWidth = 1.5; ctx.stroke();
      }
      drawSeries(keC1, INK.crimson);
      drawSeries(keC4, INK.plum);

      const curX = lx0 + (idxCur / (N - 1)) * lw;
      ctx.strokeStyle = "rgba(27,26,41,0.4)"; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(curX, ly0); ctx.lineTo(curX, ly1); ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = "500 11.5px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.ink2; ctx.fillText("Normalized kinetic energy (KE / v²) across continuous octave strikes", lx0, 18);
      ctx.fillStyle = INK.crimson; ctx.fillText("— C1 Expansive (−70.5% KE · 6.93 nats SKL)", lx0, h - 14);
      ctx.fillStyle = INK.plum; ctx.fillText("— C4 High-Whip (−23.5% KE · 3.14 nats SKL)", lx0 + 295, h - 14);

      // Right 35%: Strike-to-Strike Covariance Spread Σ(t) separated by 1px hairline
      const rx = w * 0.65;
      ctx.strokeStyle = INK.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(rx - 18, 12); ctx.lineTo(rx - 18, h - 16); ctx.stroke();

      ctx.font = "500 11.5px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.ink2; ctx.fillText("Strike-to-strike covariance spread Σ(t)", rx, 18);
      ctx.font = "400 11px 'IBM Plex Mono', monospace";
      ctx.fillStyle = INK.ink3; ctx.fillText("Dashed = early third · Solid = current window", rx, 36);

      const shrinkC1 = 1 - 0.36 * prog;
      const shrinkC4 = 1 - 0.06 * prog;
      const cyE = h * 0.54;
      const cx1 = rx + (w - rx) * 0.27;
      const cx4 = rx + (w - rx) * 0.74;

      drawEllipse(ctx, cx1, cyE, [[1.35, 0.28], [0.28, 0.92]], 54, 54, 1.0, INK.crimson + "55", null, 1.3, [4, 4]);
      drawEllipse(ctx, cx1, cyE, [[1.35 * shrinkC1 * shrinkC1, 0.28 * shrinkC1], [0.28 * shrinkC1, 0.92 * shrinkC1 * shrinkC1]], 54, 54, 1.0, INK.crimson, INK.crimsonS, 2.0);

      drawEllipse(ctx, cx4, cyE, [[0.86, -0.22], [-0.22, 0.96]], 54, 54, 1.0, INK.plum + "55", null, 1.3, [4, 4]);
      drawEllipse(ctx, cx4, cyE, [[0.86 * shrinkC4 * shrinkC4, -0.22 * shrinkC4], [-0.22 * shrinkC4, 0.96 * shrinkC4 * shrinkC4]], 54, 54, 1.0, INK.plum, INK.plumS, 2.0);

      ctx.textAlign = "center";
      ctx.font = "600 12px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.crimson; ctx.fillText("C1 Expansive", cx1, cyE + 84);
      ctx.font = "400 11.5px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.ink3; ctx.fillText(prog > 0.65 ? "77% freeze spread" : "Wide initial swing", cx1, cyE + 101);

      ctx.font = "600 12px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.plum; ctx.fillText("C4 High-Whip", cx4, cyE + 84);
      ctx.font = "400 11.5px 'IBM Plex Sans', sans-serif";
      ctx.fillStyle = INK.ink3; ctx.fillText("Elastic & stable", cx4, cyE + 101);
      ctx.textAlign = "left";

      const lbl = prog < 0.34 ? "Early third" : prog < 0.68 ? "Middle third" : "Late third (fatigue)";
      readout.textContent = `${lbl} · C1 KE ≈ ${Math.round(keC1[idxCur]).toLocaleString()} vs. C4 ≈ ${Math.round(keC4[idxCur]).toLocaleString()}`;
    }

    function stepTo(val) {
      playing = false;
      playBtn.textContent = "Play slowly";
      targetProg = val;
      if (animId) cancelAnimationFrame(animId);
      function tick() {
        prog += (targetProg - prog) * 0.12;
        render();
        if (Math.abs(targetProg - prog) > 0.004) animId = requestAnimationFrame(tick);
        else { prog = targetProg; render(); animId = null; }
      }
      animId = requestAnimationFrame(tick);
    }

    tabs.forEach(b => {
      b.addEventListener("click", () => {
        tabs.forEach(x => x.classList.remove("is-active"));
        b.classList.add("is-active");
        stepTo(parseFloat(b.dataset.t));
      });
    });

    playBtn.addEventListener("click", () => {
      if (playing) {
        playing = false;
        playBtn.textContent = "Play slowly";
        if (animId) cancelAnimationFrame(animId);
        return;
      }
      playing = true;
      playBtn.textContent = "Pause";
      prog = 0.0;
      if (animId) cancelAnimationFrame(animId);
      function tick() {
        if (!playing) return;
        prog += 0.0028; // Slow, calm ~6 second sweep
        if (prog >= 0.96) {
          prog = 0.96;
          playing = false;
          playBtn.textContent = "Replay slowly";
          tabs.forEach(x => x.classList.toggle("is-active", x.dataset.t === "0.92"));
          render();
          return;
        }
        tabs.forEach(x => {
          const t = parseFloat(x.dataset.t);
          x.classList.toggle("is-active", (prog < 0.34 && t < 0.3) || (prog >= 0.34 && prog < 0.68 && t > 0.3 && t < 0.7) || (prog >= 0.68 && t > 0.7));
        });
        render();
        animId = requestAnimationFrame(tick);
      }
      animId = requestAnimationFrame(tick);
    });

    render();
  }

  // ========================================================================
  // FIGURE 5: TERMINAL KL COSTATE FORCE FIELD (STILL SNAPSHOT + 1-PASS FLOW)
  // ========================================================================
  function initFig5() {
    const cv = setupCanvas("canvas-f5");
    if (!cv) return;
    const { ctx, w, h } = cv;

    const ARCH_DATA = [
      {
        label: "C1 → C2 (Ceiling)", col: INK.crimson, covShare: "80.7% covariance-shaping",
        srcMu: [-0.90, 0.38], srcCov: [[2.10, 0.55], [0.55, 1.50]],
        refMu: [0.58, -0.28], refCov: [[0.55, -0.10], [-0.10, 0.48]],
        bars: [
          ["Kinetic surge ΔT", 0.94, INK.crimson],
          ["Active internal power", 0.68, INK.crimson],
          ["Elbow–finger whip ρ", 0.61, INK.ochre],
          ["Engaged inertial mass", 0.54, INK.plum],
          ["Elbow torque", 0.52, INK.plum],
        ],
        note: "<strong>Energetic ceiling detected:</strong> 0 of 13 C1 pianists achieve low energy and low Octave fatigue across every cutoff (100% of 1,000 bootstraps). Reducing strain requires shifting strategy toward C2 (−48% KE, −65% Octave drift)."
      },
      {
        label: "C2 → C2 (Within-style polish)", col: INK.ochre, covShare: "79.3% covariance-shaping",
        srcMu: [-0.42, 0.26], srcCov: [[1.42, 0.35], [0.35, 1.12]],
        refMu: [0.34, -0.16], refCov: [[0.48, -0.06], [-0.06, 0.44]],
        bars: [
          ["Gravitational arm drop ΔVg", 0.61, INK.ochre],
          ["Kinetic surge ΔT", 0.45, INK.crimson],
          ["Engaged inertial mass", 0.43, INK.plum],
          ["Torso energy share", 0.41, INK.teal],
          ["Active internal power", 0.39, INK.plum],
        ],
        note: "<strong>Within-style polish:</strong> C2 holds lower-effort peers inside the exact same style (−28% KE, −41% Octave drift) by harnessing gravity-assisted arm drop and trimming excess strike variance."
      },
      {
        label: "C3 → C3 (Within-style polish)", col: INK.teal, covShare: "68.4% covariance-shaping",
        srcMu: [-0.28, -0.16], srcCov: [[1.02, -0.14], [-0.14, 0.88]],
        refMu: [0.22, 0.14], refCov: [[0.38, -0.08], [-0.08, 0.34]],
        bars: [
          ["Engaged inertial mass", 0.67, INK.teal],
          ["Gravitational arm drop ΔVg", 0.47, INK.ochre],
          ["Upper-arm share", 0.42, INK.plum],
          ["Kinetic surge ΔT", 0.35, INK.crimson],
          ["Elbow–finger whip ρ", 0.31, INK.plum],
        ],
        note: "<strong>Within-style polish:</strong> Quiet-Trunk artists already minimize waste; refinement trims engaged inertial mass and sharpens gravity drop while staying inside C3 (−30% KE, −34% drift)."
      },
      {
        label: "C4 → C4 (Within-style polish)", col: INK.plum, covShare: "81.3% covariance-shaping",
        srcMu: [-0.40, 0.18], srcCov: [[1.32, -0.30], [-0.30, 1.08]],
        refMu: [0.32, -0.14], refCov: [[0.44, -0.12], [-0.12, 0.40]],
        bars: [
          ["Engaged inertial mass", 0.53, INK.plum],
          ["Elbow–finger whip ρ", 0.47, INK.ochre],
          ["Torso energy share", 0.45, INK.teal],
          ["Active internal power", 0.41, INK.crimson],
          ["Kinetic surge ΔT", 0.39, INK.crimson],
        ],
        note: "<strong>Within-style polish:</strong> High-Whip peers refine whip coupling and reduce engaged mass without abandoning elbow-driven kinematics (−33% KE, −62% drift)."
      }
    ];

    let activeIdx = 0, particles = [], animId = null;

    function buildParticles() {
      const ad = ARCH_DATA[activeIdx];
      const rng = mulberry32(500 + activeIdx * 31);
      const L = chol2(ad.srcCov);
      particles = Array.from({ length: 64 }, () => {
        const v = mv2(L, [randn(rng), randn(rng)]);
        return [ad.srcMu[0] + v[0], ad.srcMu[1] + v[1]];
      });
    }

    function updateSidePanel() {
      const ad = ARCH_DATA[activeIdx];
      document.getElementById("f5-readout").textContent = `${ad.label} · ${ad.covShare}`;
      document.getElementById("f5-cov-tag").textContent = ad.covShare;
      document.getElementById("f5-note").innerHTML = ad.note;
      document.getElementById("f5-bars").innerHTML = ad.bars.map(([name, val, col]) => `
        <div>
          <div class="ink-bar-head"><span>${name}</span><span class="val" style="color:${col}">${val.toFixed(2)}</span></div>
          <div class="ink-bar-track"><div class="ink-bar-fill" style="width:${(val / 1.0) * 100}%;background:${col}"></div></div>
        </div>
      `).join("");
    }

    function render() {
      const ad = ARCH_DATA[activeIdx];
      const n = particles.length;
      let mx = 0, my = 0;
      particles.forEach(p => { mx += p[0]; my += p[1]; });
      mx /= n; my /= n;
      let s00 = 0.05, s01 = 0, s11 = 0.05;
      particles.forEach(p => {
        const dx = p[0] - mx, dy = p[1] - my;
        s00 += dx * dx / n; s01 += dx * dy / n; s11 += dy * dy / n;
      });
      const curMu = [mx, my], curCov = [[s00, s01], [s01, s11]];
      const iCur = inv2(curCov), iRef = inv2(ad.refCov);
      const liveKL = kl2(curMu, curCov, ad.refMu, ad.refCov);
      document.getElementById("f5-kl-tag").textContent = `KL: ${liveKL.tot.toFixed(3)} nats`;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5, cy = h * 0.51, sc = 76;

      // Clean vector field arrows
      for (let gx = -3.0; gx <= 3.0; gx += 0.58) {
        for (let gy = -1.75; gy <= 1.75; gy += 0.58) {
          const vRef = mv2(iRef, [gx - ad.refMu[0], gy - ad.refMu[1]]);
          const vCur = mv2(iCur, [gx - curMu[0], gy - curMu[1]]);
          const fx = -(vRef[0] - vCur[0]), fy = -(vRef[1] - vCur[1]);
          const mag = Math.hypot(fx, fy) + 1e-6;
          const len = Math.min(16, 4 + mag * 3.4);
          const ux = (fx / mag) * len, uy = -(fy / mag) * len;
          const px = cx + gx * sc, py = cy - gy * sc;
          ctx.strokeStyle = "rgba(27,26,41,0.18)"; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ux, py + uy); ctx.stroke();
          const ang = Math.atan2(uy, ux);
          ctx.beginPath();
          ctx.moveTo(px + ux, py + uy);
          ctx.lineTo(px + ux - 4 * Math.cos(ang - 0.5), py + uy - 4 * Math.sin(ang - 0.5));
          ctx.lineTo(px + ux - 4 * Math.cos(ang + 0.5), py + uy - 4 * Math.sin(ang + 0.5));
          ctx.closePath(); ctx.fillStyle = "rgba(27,26,41,0.24)"; ctx.fill();
        }
      }

      drawEllipse(ctx, cx + ad.srcMu[0] * sc, cy - ad.srcMu[1] * sc, ad.srcCov, sc, sc, 1.5, ad.col + "66", null, 1.3, [4, 4]);
      drawEllipse(ctx, cx + ad.refMu[0] * sc, cy - ad.refMu[1] * sc, ad.refCov, sc, sc, 1.5, INK.teal, INK.tealS, 2.2);
      drawEllipse(ctx, cx + curMu[0] * sc, cy - curMu[1] * sc, curCov, sc, sc, 1.5, ad.col, ad.col + "14", 1.8);

      ctx.fillStyle = ad.col;
      particles.forEach(p => {
        ctx.beginPath(); ctx.arc(cx + p[0] * sc, cy - p[1] * sc, 2.5, 0, Math.PI * 2); ctx.fill();
      });

      ctx.font = "500 11px 'IBM Plex Mono', monospace";
      ctx.fillStyle = INK.ink3;
      ctx.fillText("Dashed = starting cloud  ·  Solid = current  ·  Teal = lower-effort peer target", 8, h - 10);
      return { curMu, curCov, iCur, iRef };
    }

    function runOnce() {
      if (animId) cancelAnimationFrame(animId);
      buildParticles();
      let stepT = 0;
      const ad = ARCH_DATA[activeIdx];
      function tick() {
        const state = render();
        if (stepT < 90) {
          const eta = 0.014;
          particles.forEach(p => {
            const vRef = mv2(state.iRef, [p[0] - ad.refMu[0], p[1] - ad.refMu[1]]);
            const vCur = mv2(state.iCur, [p[0] - state.curMu[0], p[1] - state.curMu[1]]);
            p[0] -= eta * Math.max(-4, Math.min(4, vRef[0] - vCur[0]));
            p[1] -= eta * Math.max(-4, Math.min(4, vRef[1] - vCur[1]));
          });
          stepT++;
          animId = requestAnimationFrame(tick);
        } else {
          animId = null;
        }
      }
      animId = requestAnimationFrame(tick);
    }

    document.querySelectorAll("#f5-tabs .tab-btn").forEach(b => {
      b.addEventListener("click", () => {
        if (animId) cancelAnimationFrame(animId);
        document.querySelectorAll("#f5-tabs .tab-btn").forEach(x => x.classList.remove("is-active"));
        b.classList.add("is-active");
        activeIdx = parseInt(b.dataset.a, 10);
        buildParticles();
        updateSidePanel();
        render();
      });
    });
    document.getElementById("f5-animate").addEventListener("click", runOnce);

    buildParticles();
    updateSidePanel();
    render();
  }

  // ========================================================================
  // FIGURE 6: CROSS-PASSAGE CONSTELLATION WITH GOODFIRE FOCUS-DIMMING
  // ========================================================================
  function initFig6(fd) {
    const cv = setupCanvas("canvas-f6");
    if (!cv) return;
    const { c, ctx, w, h } = cv;

    const pianists = fd && Array.isArray(fd.pianists) ? fd.pianists.slice(0, 108) : [];
    const rng = mulberry32(1080);

    let maxAbsX = 0.25, maxAbsY = 0.25;
    pianists.forEach(p => {
      maxAbsX = Math.max(maxAbsX, Math.abs(p.x || 0));
      maxAbsY = Math.max(maxAbsY, Math.abs(p.y || 0));
    });
    const arpPos = pianists.map(p => [(p.x / maxAbsX) * 0.90, (p.y / maxAbsY) * 0.84]);
    const octPos = arpPos.map(([x, y]) => [0.24 * x + (rng() - 0.5) * 1.50, 0.24 * y + (rng() - 0.5) * 1.28]);
    const curPos = arpPos.map(p => [p[0], p[1]]);

    const peerEdges = [];
    for (let i = 0; i < Math.min(18, pianists.length); i++) {
      const a = (i * 5) % pianists.length;
      peerEdges.push([a, (a + 7) % pianists.length]);
    }

    const ENDURING = [
      ["Macro posture stability", "ρ = 0.67", 88, INK.teal],
      ["Engaged inertial mass", "ρ = +0.36***", 62, INK.teal],
      ["Energetic economy (KE / v²)", "ρ = +0.29**", 52, INK.teal],
      ["Elbow torque per speed", "ρ = +0.26**", 46, INK.plum],
      ["Relational peer geometry (Mantel)", "ρ = 0.243", 44, INK.ochre],
      ["Seated bench + insole grounding", "13.1% ID (14×)", 58, INK.plum],
    ];
    document.getElementById("f6-traits").innerHTML = ENDURING.map(([n, v, pct, col]) => `
      <div>
        <div class="ink-bar-head"><span>${n}</span><span class="val" style="color:${col}">${v}</span></div>
        <div class="ink-bar-track"><div class="ink-bar-fill" style="width:${pct}%;background:${col}"></div></div>
      </div>
    `).join("");

    let view = "arp", hoverIdx = -1, animId = null;
    const cx = w * 0.5, cy = h * 0.52, scX = 215, scY = 148;

    const VIEW_INFO = {
      arp:   ["Within-arpeggio Top-1: 57.3% (63× chance)", "Arpeggio 6D space", INK.teal, "Within a single passage, 6D Gaussian codes identify performers at <strong>57.3% Top-1 / 77.3% Top-5</strong>. Switch to Octaves to see what happens when the repertoire changes."],
      oct:   ["Zero-shot cross-piece Top-1: 1.9%", "Octave 6D space (rewired)", INK.crimson, "Direct dynamic identification collapses to <strong>1.9%</strong> (near 0.9% chance), while ochre peer chords (Mantel ρ = 0.243, Fused GW 13.9% Top-5) and seated grounding (13.1%) endure."],
      ortho: ["5-fold Global O(6) Top-1: 0.9%", "Global O(6) Procrustes", INK.crimson, "Rotating the entire 6D space via Global O(6) Procrustes yields <strong>0.9% Top-1 / 5.6% Top-5</strong>—ruling out a simple global coordinate rotation."],
      atlas: ["5-fold Local C1–C4 Atlas Top-1: 1.9%", "Local C1–C4 orthogonal atlas", INK.crimson, "Even rotating each style cluster independently (Latent-PG, Lee 2026) stays at <strong>1.9% Top-1 / 6.5% Top-5</strong>—proving genuine task-coupled upper-body reorganization."],
    };

    function targetFor(v) {
      if (v === "arp") return arpPos;
      return octPos.map(([x, y], i) => {
        if (v === "ortho") {
          const ang = 0.65;
          return [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
        }
        if (v === "atlas") {
          const ang = (pianists[i].cluster - 1.5) * 0.55;
          return [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
        }
        return [x, y];
      });
    }

    function render() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = INK.paper; ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(27,26,41,0.09)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(16, cy); ctx.lineTo(w - 16, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, 16); ctx.lineTo(cx, h - 16); ctx.stroke();

      // Determine highlighted peers for Goodfire focus-dimming
      const focused = new Set();
      if (hoverIdx >= 0) {
        focused.add(hoverIdx);
        peerEdges.forEach(([a, b]) => {
          if (a === hoverIdx) focused.add(b);
          if (b === hoverIdx) focused.add(a);
        });
      }

      // Enduring ochre peer chords
      peerEdges.forEach(([a, b]) => {
        const hi = hoverIdx >= 0 && (a === hoverIdx || b === hoverIdx);
        ctx.strokeStyle = hi ? INK.orange : "rgba(184,118,11,0.42)";
        ctx.globalAlpha = hoverIdx >= 0 ? (hi ? 0.95 : 0.08) : 0.65;
        ctx.lineWidth = hi ? 2.2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(cx + curPos[a][0] * scX, cy - curPos[a][1] * scY);
        ctx.lineTo(cx + curPos[b][0] * scX, cy - curPos[b][1] * scY);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;

      // 108 pianist dots
      curPos.forEach(([x, y], i) => {
        const px = cx + x * scX, py = cy - y * scY;
        const isHi = hoverIdx < 0 || focused.has(i);
        ctx.globalAlpha = isHi ? 0.92 : 0.14;
        ctx.beginPath(); ctx.arc(px, py, i === hoverIdx ? 6.0 : 4.0, 0, Math.PI * 2);
        ctx.fillStyle = ARCH_COLS[pianists[i].cluster];
        ctx.fill();
        ctx.strokeStyle = INK.paper; ctx.lineWidth = 1.1; ctx.stroke();
      });
      ctx.globalAlpha = 1;

      if (hoverIdx >= 0) {
        const clNames = ["C1 Expansive", "C2 Balanced", "C3 Quiet-Trunk", "C4 High-Whip"];
        ctx.font = "500 11px 'IBM Plex Mono', monospace";
        ctx.fillStyle = INK.ink;
        ctx.fillText(`Pianist #${hoverIdx + 1} · ${clNames[pianists[hoverIdx].cluster]}`, 12, h - 12);
      }
    }

    function updateMeta() {
      const [ro, sp, col, note] = VIEW_INFO[view];
      document.getElementById("f6-readout").textContent = ro;
      const st = document.getElementById("f6-space-tag");
      st.textContent = sp; st.style.color = col;
      document.getElementById("f6-note").innerHTML = note;
    }

    function animateSwitch() {
      if (animId) cancelAnimationFrame(animId);
      const tgt = targetFor(view);
      function tick() {
        let maxD = 0;
        for (let i = 0; i < curPos.length; i++) {
          const dx = tgt[i][0] - curPos[i][0], dy = tgt[i][1] - curPos[i][1];
          curPos[i][0] += dx * 0.095;
          curPos[i][1] += dy * 0.095;
          maxD = Math.max(maxD, Math.hypot(dx, dy));
        }
        render();
        if (maxD > 0.004) animId = requestAnimationFrame(tick);
        else { animId = null; }
      }
      animId = requestAnimationFrame(tick);
    }

    document.querySelectorAll("#f6-tabs .tab-btn").forEach(b => {
      b.addEventListener("click", () => {
        document.querySelectorAll("#f6-tabs .tab-btn").forEach(x => x.classList.remove("is-active"));
        b.classList.add("is-active");
        view = b.dataset.view;
        updateMeta();
        animateSwitch();
      });
    });

    // Goodfire focus-dimming on pointer hover
    c.addEventListener("mousemove", e => {
      const r = c.getBoundingClientRect();
      const mx = ((e.clientX - r.left) / r.width) * w;
      const my = ((e.clientY - r.top) / r.height) * h;
      let best = -1, bestD = 16;
      curPos.forEach(([x, y], i) => {
        const d = Math.hypot(mx - (cx + x * scX), my - (cy - y * scY));
        if (d < bestD) { bestD = d; best = i; }
      });
      if (best !== hoverIdx) { hoverIdx = best; render(); }
    });
    c.addEventListener("mouseleave", () => {
      if (hoverIdx !== -1) { hoverIdx = -1; render(); }
    });

    updateMeta();
    render();
  }

  // ========================================================================
  // INTERACTIVE EQUATIONS: AMARI-STYLE NOTATION FOCUS-DIMMING + SVG ARCS
  // ========================================================================
  function initEquations() {
    const blocks = Array.from(document.querySelectorAll(".eq-block.eq-interactive"));
    const redrawers = [];

    blocks.forEach(block => {
      const svg = block.querySelector(".eq-svg");
      const toks = Array.from(block.querySelectorAll(".eq-tok"));
      const terms = Array.from(block.querySelectorAll(".eq-term"));
      const resetBtn = block.querySelector(".eq-reset");
      if (!svg) return;

      let hoverTerm = null;
      let lockedTerm = null;

      function drawConnector(active) {
        svg.innerHTML = "";
        if (!active) return;

        const br = block.getBoundingClientRect();
        svg.setAttribute("viewBox", `0 0 ${br.width.toFixed(1)} ${br.height.toFixed(1)}`);

        const tokEl = toks.find(el => el.dataset.term === active);
        const termEl = terms.find(el => el.dataset.term === active);
        if (!tokEl || !termEl) return;

        const tr = tokEl.getBoundingClientRect();
        const cr = termEl.getBoundingClientRect();
        const col = getComputedStyle(tokEl).getPropertyValue("--tok-col").trim() || INK.orange;

        const x1 = tr.left + tr.width * 0.5 - br.left;
        const y1 = tr.bottom - br.top + 1;
        const x2 = cr.left + cr.width * 0.5 - br.left;
        const y2 = cr.top - br.top - 1;
        const dy = Math.max(24, Math.abs(y2 - y1) * 0.52);

        const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
        const NS = "http://www.w3.org/2000/svg";

        const path = document.createElementNS(NS, "path");
        path.setAttribute("d", d);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", col);
        path.setAttribute("stroke-width", "1.5");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-opacity", "0.82");
        svg.appendChild(path);

        [[x1, y1], [x2, y2]].forEach(([cx, cy]) => {
          const dot = document.createElementNS(NS, "circle");
          dot.setAttribute("cx", cx.toFixed(1));
          dot.setAttribute("cy", cy.toFixed(1));
          dot.setAttribute("r", "3");
          dot.setAttribute("fill", col);
          svg.appendChild(dot);
        });
      }

      function sync() {
        const active = hoverTerm !== null ? hoverTerm : lockedTerm;
        block.classList.toggle("has-active", active !== null);
        block.classList.toggle("is-locked", lockedTerm !== null);
        toks.forEach(el => el.classList.toggle("is-lit", active !== null && el.dataset.term === active));
        terms.forEach(el => el.classList.toggle("is-lit", active !== null && el.dataset.term === active));
        drawConnector(active);
      }

      [...toks, ...terms].forEach(el => {
        const key = el.dataset.term;
        el.addEventListener("mouseenter", () => { hoverTerm = key; sync(); });
        el.addEventListener("mouseleave", () => { hoverTerm = null; sync(); });
        el.addEventListener("focus", () => { hoverTerm = key; sync(); });
        el.addEventListener("blur", () => { hoverTerm = null; sync(); });
        el.addEventListener("click", () => {
          lockedTerm = (lockedTerm === key) ? null : key;
          sync();
        });
      });

      if (resetBtn) {
        resetBtn.addEventListener("click", () => {
          lockedTerm = null;
          hoverTerm = null;
          sync();
        });
      }

      redrawers.push({
        clear: () => { lockedTerm = null; hoverTerm = null; sync(); },
        redraw: () => sync(),
      });
    });

    window.addEventListener("resize", () => {
      redrawers.forEach(r => r.redraw());
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") redrawers.forEach(r => r.clear());
    });
  }

  // ========================================================================
  // BOOTSTRAP
  // ========================================================================
  function boot() {
    if (window.renderMathInElement) {
      window.renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
        ],
        throwOnError: false,
      });
    }
    initEquations();
    initChrome();
    initFig1();
    initFig4();
    initFig5();

    fetch("data/figdata.json")
      .then(r => r.json())
      .then(fd => {
        try { initFig2(fd); } catch (e) { console.error(e); initFig2(null); }
        try { initFig3(fd); } catch (e) { console.error(e); initFig3(null); }
        try { initFig6(fd); } catch (e) { console.error(e); initFig6(null); }
      })
      .catch(e => {
        console.error(e);
        initFig2(null); initFig3(null); initFig6(null);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 50));
  } else {
    setTimeout(boot, 50);
  }
})();
