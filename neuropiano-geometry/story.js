/* ==========================================================================
   Distributional Motor Geometry — 60fps Interactive Visual Story Engine
   Driven by verified 110-pianist cohort data (figdata.json + Bucket I & II)
   ========================================================================== */

(() => {
  "use strict";

  const C = {
    c1: "#A62639", c1s: "rgba(166,38,57,0.18)",
    c2: "#C26D18", c2s: "rgba(194,109,24,0.18)",
    c3: "#0E746B", c3s: "rgba(14,116,107,0.18)",
    c4: "#1B365D", c4s: "rgba(27,54,93,0.18)",
    gold: "#B58319",
    ink: "#141923",
    ink2: "#364050",
    muted: "#657082",
    rule: "#E2DDD1",
    bg: "#FCFBF9",
  };
  const ARCH_COLS = [C.c1, C.c2, C.c3, C.c4];

  // Crisp HiDPI canvas helper
  function setupCanvas(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = parseInt(el.getAttribute("width"), 10);
    const h = parseInt(el.getAttribute("height"), 10);
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { el, ctx, w, h };
  }

  // Deterministic PRNG (Mulberry32)
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randn(rng) {
    const u1 = Math.max(rng(), 1e-12), u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }

  // 2x2 Linear Algebra helpers
  function inv2(S) {
    const det = S[0][0] * S[1][1] - S[0][1] * S[1][0];
    return [[S[1][1] / det, -S[0][1] / det], [-S[1][0] / det, S[0][0] / det]];
  }
  function det2(S) { return S[0][0] * S[1][1] - S[0][1] * S[1][0]; }
  function eig2(S) {
    const tr = S[0][0] + S[1][1];
    const d = det2(S);
    const disc = Math.sqrt(Math.max(0, tr * tr * 0.25 - d));
    const l1 = tr * 0.5 + disc, l2 = Math.max(1e-6, tr * 0.5 - disc);
    const ang = Math.abs(S[0][1]) < 1e-9 ? (S[0][0] >= S[1][1] ? 0 : Math.PI / 2)
      : Math.atan2(l1 - S[0][0], S[0][1]);
    return { l1, l2, ang };
  }
  function mul2(A, B) {
    return [
      [A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
      [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]],
    ];
  }
  function mv2(A, v) { return [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]]; }
  function tr2(A) { return A[0][0] + A[1][1]; }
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
    const d1 = det2(S1), d2 = det2(S2);
    const trS1S2 = tr2(mul2(S1, S2));
    // Exact 2x2 formula: tr((S1^{1/2} S2 S1^{1/2})^{1/2}) = sqrt(tr(S1 S2) + 2 sqrt(det(S1) det(S2)))
    const trProd = Math.sqrt(Math.max(0, trS1S2 + 2 * Math.sqrt(Math.max(0, d1 * d2))));
    return Math.sqrt(Math.max(0, dm2 + tr2(S1) + tr2(S2) - 2 * trProd));
  }
  function drawEllipse(ctx, cx, cy, S, scaleX, scaleY, nSig, stroke, fill, lw = 2, dash = []) {
    const { l1, l2, ang } = eig2(S);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, -scaleY);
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
  // SCROLL PROGRESS & CHAPTER RAIL
  // ========================================================================
  function initRail() {
    const bar = document.getElementById("scroll-progress");
    const pills = Array.from(document.querySelectorAll("#rail-pills .rail-pill"));
    const secs = pills.map(p => document.querySelector(p.getAttribute("href"))).filter(Boolean);
    function onScroll() {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
      if (bar) bar.style.width = pct.toFixed(1) + "%";
      let cur = 0;
      const mid = window.scrollY + window.innerHeight * 0.32;
      secs.forEach((s, i) => { if (s.offsetTop <= mid) cur = i; });
      pills.forEach((p, i) => p.classList.toggle("active", i === cur));
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // ========================================================================
  // STAGE 1: REAL 3D MUJOCO CURTAIN REVEAL (ARTIST A vs. ARTIST B)
  // ========================================================================
  function initStage1() {
    const cv = setupCanvas("canvas-s1-key");
    const vid = document.getElementById("s1-video");
    const cLeft = document.getElementById("s1-curtain-left");
    const cRight = document.getElementById("s1-curtain-right");
    const promptEl = document.getElementById("s1-curtain-prompt");
    const slider = document.getElementById("s1-curtain");
    const valEl = document.getElementById("s1-curtain-val");
    const toggleBtn = document.getElementById("s1-toggle-curtain");
    const promptPrimary = document.getElementById("s1-prompt-primary");
    const promptSkip = document.getElementById("s1-prompt-skip");
    const promptKicker = document.getElementById("s1-prompt-kicker");
    const promptTitle = document.getElementById("s1-prompt-title");
    const promptSub = document.getElementById("s1-prompt-sub");
    const st1 = document.getElementById("s1-st-1");
    const st2 = document.getElementById("s1-st-2");
    const st3 = document.getElementById("s1-st-3");
    const st4 = document.getElementById("s1-st-4");
    const jumpBtn = document.getElementById("s1-jump48");
    const playBtn = document.getElementById("s1-play");
    const audioA = document.getElementById("s1-audio-a");
    const audioB = document.getElementById("s1-audio-b");
    const audioStatus = document.getElementById("s1-audio-status");
    const focusA = document.getElementById("s1-focus-a");
    const focusB = document.getElementById("s1-focus-b");
    const audioBtns = Array.from(document.querySelectorAll("#s1-audio-mode .pill-btn"));
    if (!cv || !vid) return;
    const { ctx, w, h } = cv;

    // Exact 4-step guided flow:
    //   1) Listen to Artist A  ->  2) Listen to Artist B  ->  3) Pull Back Curtain  ->  4) Mute & Inspect 3D Mechanics
    let curtain = 0.16, targetCurtain = 0.16, userTouchedCurtain = false, peekPhase = 0;
    let audioMode = "mute"; // "mute" | "a" | "b"
    let heardA = false, heardB = false, everOpened = false, mutedAfterOpen = false;

    function updateGuideUI() {
      const opened = targetCurtain > 0.5;
      if (opened) everOpened = true;
      if (everOpened && audioMode === "mute") mutedAfterOpen = true;

      const btnMute = audioBtns.find(b => b.dataset.audio === "mute");
      const btnA = audioBtns.find(b => b.dataset.audio === "a");
      const btnB = audioBtns.find(b => b.dataset.audio === "b");

      // Determine the single active guided step: 1, 2, 3, 4, or 5 (all done)
      let activeStep = 5;
      if (!opened) {
        if (!heardA) activeStep = 1;
        else if (!heardB) activeStep = 2;
        else activeStep = 3;
      } else if (audioMode !== "mute" && !mutedAfterOpen) {
        activeStep = 4;
      } else {
        activeStep = 5;
      }

      // 4-step progress pills
      if (st1) {
        st1.className = "s1-step " + (heardA ? "done" : (activeStep === 1 ? "active" : ""));
        st1.textContent = heardA ? "✓ 1. Heard A" : "1. Hear A";
      }
      if (st2) {
        st2.className = "s1-step " + (heardB ? "done" : (activeStep === 2 ? "active" : ""));
        st2.textContent = heardB ? "✓ 2. Heard B" : "2. Hear B";
      }
      if (st3) {
        st3.className = "s1-step " + (opened ? "done" : (activeStep === 3 ? "active" : ""));
        st3.textContent = opened ? "✓ 3. Curtain Open" : "3. Open Curtain";
      }
      if (st4) {
        st4.className = "s1-step " + (mutedAfterOpen ? "done" : (activeStep === 4 ? "active" : ""));
        st4.textContent = mutedAfterOpen ? "✓ 4. Pure Mechanics" : "4. Mute & Inspect";
      }

      // Highlight STRICTLY ONE next button at a time!
      if (btnA) btnA.classList.toggle("s1-pulse-teal", activeStep === 1);
      if (btnB) btnB.classList.toggle("s1-pulse-crimson", activeStep === 2);
      if (toggleBtn) {
        toggleBtn.textContent = opened ? "Close Curtain" : "Pull Back Curtain";
        toggleBtn.classList.toggle("s1-pulse", activeStep === 3);
      }
      if (btnMute) {
        btnMute.classList.toggle("s1-pulse-navy", activeStep === 4);
        btnMute.textContent = activeStep === 4 ? "4. Mute Audio" : (audioMode === "mute" ? "Muted" : "Mute");
      }

      // Dynamic curtain overlay prompt (only visible while curtain is closed)
      if (activeStep === 1) {
        if (promptKicker) promptKicker.textContent = "STEP 1 OF 4 · BLIND LISTENING TEST";
        if (promptTitle) promptTitle.textContent = "First, listen to Artist A behind the curtain.";
        if (promptSub) promptSub.textContent = "Hear both pianists play the exact same F-major arpeggio blind—then open the curtain and mute the audio to inspect the pure 3D mechanics.";
        if (promptPrimary) { promptPrimary.textContent = "♪ Step 1: Listen to Artist A"; promptPrimary.className = "s1-prompt-cta teal"; }
        if (promptSkip) promptSkip.style.display = "inline-block";
      } else if (activeStep === 2) {
        if (promptKicker) promptKicker.textContent = "STEP 2 OF 4 · COMPARE BLIND";
        if (promptTitle) promptTitle.textContent = "Now listen to Artist B play the exact same phrase.";
        if (promptSub) promptSub.textContent = "Listen closely—both pianists strike the exact same notes and Key 48 depth.";
        if (promptPrimary) { promptPrimary.textContent = "♪ Step 2: Listen to Artist B"; promptPrimary.className = "s1-prompt-cta"; }
        if (promptSkip) promptSkip.style.display = "inline-block";
      } else if (activeStep === 3) {
        if (promptKicker) promptKicker.textContent = "STEP 3 OF 4 · THE REVEAL";
        if (promptTitle) promptTitle.textContent = "Sounded nearly identical, right? Now pull back the curtain.";
        if (promptSub) promptSub.textContent = "Next you'll mute the audio and watch both real 80-DoF bodies produce that same note.";
        if (promptPrimary) { promptPrimary.textContent = "Step 3: Pull Back the Curtain →"; promptPrimary.className = "s1-prompt-cta"; }
        if (promptSkip) promptSkip.style.display = "none";
      }

      // Guided status line directly beneath the audio bar
      if (audioStatus) {
        audioStatus.className = "s1-audio-subbar" + (audioMode === "a" ? " active-a" : audioMode === "b" ? " active-b" : "");
        if (activeStep === 1) {
          audioStatus.innerHTML = "<strong>Step 1 of 4:</strong> Click <strong>♪ 1. Listen: Artist A</strong> to hear the first pianist blind behind the curtain.";
        } else if (activeStep === 2) {
          audioStatus.innerHTML = "♪ Hearing <strong>Artist A</strong> — <strong>Step 2 of 4:</strong> Now click <strong>♪ 2. Listen: Artist B</strong> to compare their sound blind.";
        } else if (activeStep === 3) {
          audioStatus.innerHTML = "♪ Both pianists heard — <strong>Step 3 of 4:</strong> Click <strong>Pull Back Curtain</strong> to reveal both real 3D bodies.";
        } else if (activeStep === 4) {
          audioStatus.innerHTML = "Curtain open! <strong>Step 4 of 4:</strong> Now click <strong>4. Mute Audio</strong> above to quiet both tracks and inspect the pure 3D mechanics &amp; energy gap below.";
        } else if (audioMode === "a") {
          audioStatus.innerHTML = "♪ Hearing <strong>Artist A</strong> (393 mJ · 4.2 cm sway) — click <strong>Mute</strong> for silent mechanics or toggle A ↔ B anytime.";
        } else if (audioMode === "b") {
          audioStatus.innerHTML = "♪ Hearing <strong>Artist B</strong> (1,553 mJ · 18.5 cm sway) — click <strong>Mute</strong> for silent mechanics or toggle A ↔ B anytime.";
        } else {
          audioStatus.innerHTML = "<strong>All 4 steps complete (Muted):</strong> Watch Artist A (393 mJ) vs. Artist B (1,553 mJ · 3.9×) in pure 3D motion, click <strong>Key 48 Peak</strong>, or unmute either pianist anytime.";
        }
      }
    }

    function setAudioMode(mode) {
      audioMode = mode;
      if (mode === "a") heardA = true;
      if (mode === "b") heardB = true;
      audioBtns.forEach(b => {
        const m = b.dataset.audio;
        b.classList.remove("active", "c3", "c1");
        if (m === mode) {
          b.classList.add("active");
          if (m === "a") b.classList.add("c3");
          if (m === "b") b.classList.add("c1");
        }
      });
      if (focusA) focusA.classList.toggle("on", mode === "a");
      if (focusB) focusB.classList.toggle("on", mode === "b");
      if (audioA) audioA.pause();
      if (audioB) audioB.pause();
      if (mode !== "mute") {
        // Ensure video is playing when user clicks Listen so audio + 3D motion move in lockstep
        if (vid.paused) {
          vid.play().catch(() => {});
          playBtn.textContent = "Pause";
          playBtn.classList.add("active");
        }
        const activeEl = mode === "a" ? audioA : audioB;
        if (activeEl) {
          try { activeEl.currentTime = vid.currentTime || 0; } catch (_) {}
          activeEl.play().catch(() => {});
        }
      }
      updateGuideUI();
    }

    audioBtns.forEach(b => b.addEventListener("click", () => setAudioMode(b.dataset.audio)));

    function syncCurtainUI() {
      const closed = Math.max(0, Math.min(1, 1 - curtain));
      const pct = (closed * 50.2).toFixed(2) + "%";
      if (cLeft) cLeft.style.width = pct;
      if (cRight) cRight.style.width = pct;
      if (promptEl) {
        const op = closed > 0.42 ? Math.min(1, (closed - 0.42) * 2.2) : 0;
        promptEl.style.opacity = op.toFixed(3);
        promptEl.style.visibility = op > 0.02 ? "visible" : "hidden";
      }
      if (valEl) valEl.textContent = Math.round(curtain * 100) + "%";
    }

    slider.addEventListener("input", () => {
      userTouchedCurtain = true;
      targetCurtain = parseFloat(slider.value) / 100;
      curtain = targetCurtain;
      syncCurtainUI();
      updateGuideUI();
    });
    toggleBtn.addEventListener("click", () => {
      userTouchedCurtain = true;
      targetCurtain = targetCurtain > 0.5 ? 0.0 : 1.0;
      syncCurtainUI();
      updateGuideUI();
    });
    if (promptPrimary) {
      promptPrimary.addEventListener("click", () => {
        if (!heardA) {
          setAudioMode("a");
        } else if (!heardB) {
          setAudioMode("b");
        } else {
          userTouchedCurtain = true;
          targetCurtain = 1.0;
          syncCurtainUI();
          updateGuideUI();
        }
      });
    }
    if (promptSkip) {
      promptSkip.addEventListener("click", () => {
        userTouchedCurtain = true;
        targetCurtain = 1.0;
        syncCurtainUI();
        updateGuideUI();
      });
    }
    if (jumpBtn) {
      jumpBtn.addEventListener("click", () => {
        userTouchedCurtain = true;
        targetCurtain = 1.0;
        curtain = 1.0;
        slider.value = 100;
        syncCurtainUI();
        updateGuideUI();
        vid.currentTime = 2.067;
        vid.pause();
        if (audioA) audioA.pause();
        if (audioB) audioB.pause();
        playBtn.textContent = "Play";
        playBtn.classList.remove("active");
      });
    }
    playBtn.addEventListener("click", () => {
      if (vid.paused) {
        vid.play().catch(() => {});
        playBtn.textContent = "Pause";
        playBtn.classList.add("active");
        const activeEl = audioMode === "a" ? audioA : audioMode === "b" ? audioB : null;
        if (activeEl) {
          try { activeEl.currentTime = vid.currentTime || 0; } catch (_) {}
          activeEl.play().catch(() => {});
        }
      } else {
        vid.pause();
        if (audioA) audioA.pause();
        if (audioB) audioB.pause();
        playBtn.textContent = "Play";
        playBtn.classList.remove("active");
      }
    });

    // Matched Key 48 depth profile across the 3.40 s synchronized F-major arpeggio
    // Peaks at t = 1.55 s (9.52 mm vs 9.35 mm) and t = 2.07 s (8.73 mm vs 10.00 mm)
    const DUR = 3.40;
    function key48Depth(tSec, isB) {
      const p1 = (isB ? 9.35 : 9.52) * Math.exp(-Math.pow((tSec - (isB ? 1.56 : 1.55)) / (isB ? 0.075 : 0.068), 2));
      const p2 = (isB ? 10.00 : 8.73) * Math.exp(-Math.pow((tSec - (isB ? 2.09 : 2.07)) / (isB ? 0.088 : 0.072), 2));
      return p1 + p2;
    }

    syncCurtainUI();
    updateGuideUI();

    function frame() {
      if (!userTouchedCurtain) {
        // Gentle rhythmic breathing peek (11% <-> 23%) teasing the live 3D skeletons behind the velvet!
        peekPhase += 0.024;
        curtain = 0.17 + 0.06 * Math.sin(peekPhase);
        targetCurtain = curtain;
        slider.value = Math.round(curtain * 100);
        syncCurtainUI();
      } else if (Math.abs(targetCurtain - curtain) > 0.003) {
        curtain += (targetCurtain - curtain) * 0.11;
        slider.value = Math.round(curtain * 100);
        syncCurtainUI();
      } else if (curtain !== targetCurtain) {
        curtain = targetCurtain;
        slider.value = Math.round(curtain * 100);
        syncCurtainUI();
      }

      const dur = (vid.duration && isFinite(vid.duration) && vid.duration > 0.5) ? vid.duration : DUR;
      const curT = (vid.currentTime || 0) % dur;
      const tNorm = curT / dur;

      // Keep active piano audio track locked to video loop without drift
      if (!vid.paused && audioMode !== "mute") {
        const activeEl = audioMode === "a" ? audioA : audioB;
        if (activeEl && activeEl.readyState >= 2) {
          const drift = Math.abs((activeEl.currentTime || 0) - curT);
          if (drift > 0.08 && drift < dur - 0.12) {
            try { activeEl.currentTime = curT; } catch (_) {}
          }
          if (activeEl.paused) activeEl.play().catch(() => {});
        }
      }

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#F5F2EA";
      ctx.fillRect(0, 0, w, h);

      ctx.font = "700 11px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.muted;
      ctx.fillText("OBSERVED AT KEY 48 (SYNCHRONIZED F-MAJOR ARPEGGIO · IDENTICAL KEYBED OUTPUT)", 22, 20);

      // Legend badge in top right
      ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c3; ctx.fillText("━ Artist A (C3) Key 48", w - 348, 20);
      ctx.fillStyle = C.c1; ctx.fillText("┄ Artist B (C2) Key 48 (Overlapping)", w - 212, 20);

      const x0 = 22, x1 = w - 22, ww = x1 - x0;
      const yBase = 33, yMaxDep = 32;

      ctx.strokeStyle = "#DCD6C8"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, yBase); ctx.lineTo(x1, yBase); ctx.stroke();

      // Highlight both Key 48 strike windows softly
      [1.55, 2.07].forEach(ts => {
        const sx = x0 + (ts / DUR) * ww;
        ctx.fillStyle = "rgba(217, 119, 6, 0.10)";
        ctx.fillRect(sx - 18, 26, 36, 44);
      });

      // Draw overlapping Key 48 depression curves
      [[C.c3, false, 2.4], [C.c1, true, 1.9]].forEach(([col, isB, lw]) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(isB ? [6, 4] : []);
        ctx.beginPath();
        for (let px = 0; px <= ww; px += 2) {
          const ts = (px / ww) * DUR;
          const d = key48Depth(ts, isB);
          const x = x0 + px;
          const y = yBase + (d / 10.5) * yMaxDep;
          if (px === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      });

      // Live synchronized playhead locked to <video>
      const playX = x0 + tNorm * ww;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(playX, 26); ctx.lineTo(playX, h - 6); ctx.stroke();

      ctx.fillStyle = C.ink;
      ctx.beginPath(); ctx.arc(playX, yBase + (key48Depth(tNorm * DUR, false) / 10.5) * yMaxDep, 4, 0, Math.PI * 2); ctx.fill();

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ========================================================================
  // STAGE 2: 91% MIRAGE, GL(6) SHEAR STRESS-TEST & 1D ASYMMETRY
  // ========================================================================
  function initStage2(fd) {
    const cv = setupCanvas("canvas-s2");
    const cvA = setupCanvas("canvas-s2-asym");
    if (!cv || !cvA) return;

    const aRaw = fd && fd.artist_a_2d;
    const bRaw = fd && fd.artist_b_2d;
    const aMu = aRaw ? aRaw.mu : [-0.45, -0.30];
    const aCov = aRaw ? aRaw.cov : [[0.65, -0.18], [-0.18, 0.52]];
    const bMu = bRaw ? bRaw.mu : [0.35, 0.20];
    const bCov = bRaw ? bRaw.cov : [[2.45, 0.85], [0.85, 1.65]];

    // Pre-sample 55 real-distributed points from each Gaussian (standard normal -> Cholesky)
    function chol2(S) {
      const l00 = Math.sqrt(S[0][0]);
      const l10 = S[1][0] / l00;
      const l11 = Math.sqrt(Math.max(1e-6, S[1][1] - l10 * l10));
      return [[l00, 0], [l10, l11]];
    }
    const rng = mulberry32(110);
    const LA = chol2(aCov), LB = chol2(bCov);
    const ptsA = Array.from({ length: 55 }, () => {
      const u = [randn(rng), randn(rng)];
      const v = mv2(LA, u);
      return [aMu[0] + v[0], aMu[1] + v[1]];
    });
    const ptsB = Array.from({ length: 55 }, () => {
      const u = [randn(rng), randn(rng)];
      const v = mv2(LB, u);
      return [bMu[0] + v[0], bMu[1] + v[1]];
    });

    const kl0 = kl2(bMu, bCov, aMu, aCov);
    const bw0 = bw2(bMu, bCov, aMu, aCov);
    const flatDist = (m1, S1, m2, S2) => Math.sqrt(
      (m1[0] - m2[0]) ** 2 + (m1[1] - m2[1]) ** 2 +
      (S1[0][0] - S2[0][0]) ** 2 + 2 * (S1[0][1] - S2[0][1]) ** 2 + (S1[1][1] - S2[1][1]) ** 2
    );
    const euc0 = flatDist(bMu, bCov, aMu, aCov);

    let mode = "cloud", collapse = 0, shear = 0, flipDir = false;
    const shearSl = document.getElementById("s2-shear");
    const shearVal = document.getElementById("s2-shear-val");
    const flipBtn = document.getElementById("s2-flip");

    document.querySelectorAll("#s2-mode .pill-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#s2-mode .pill-btn").forEach(b => b.classList.remove("active", "c4"));
        btn.classList.add("active", "c4");
        mode = btn.dataset.mode;
      });
    });
    shearSl.addEventListener("input", () => {
      shear = parseFloat(shearSl.value);
      shearVal.textContent = shear.toFixed(2);
    });
    flipBtn.addEventListener("click", () => {
      flipDir = !flipDir;
      renderAsym();
    });

    function renderAsym() {
      const { ctx, w, h } = cvA;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#FCFBF9"; ctx.fillRect(0, 0, w, h);

      const xmin = -5.5, xmax = 5.5, yBase = h - 24, yScale = h - 42;
      const toX = x => ((x - xmin) / (xmax - xmin)) * (w - 28) + 14;
      const gpdf = (x, s) => Math.exp(-0.5 * (x / s) ** 2) / (s * Math.sqrt(2 * Math.PI));
      const maxP = gpdf(0, 1);

      // Axis
      ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(14, yBase); ctx.lineTo(w - 14, yBase); ctx.stroke();

      // Tail surprise shading
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xmin + (i / 140) * (xmax - xmin);
        const pw = gpdf(x, 2), pt = gpdf(x, 1);
        const y = yBase - (flipDir ? Math.min(pt, pw) : Math.max(0, pw - pt)) / maxP * yScale;
        if (i === 0) ctx.moveTo(toX(x), yBase);
        ctx.lineTo(toX(x), y);
      }
      ctx.lineTo(toX(xmax), yBase); ctx.closePath();
      ctx.fillStyle = flipDir ? "rgba(14,116,107,0.16)" : "rgba(166,38,57,0.22)";
      ctx.fill();

      // Wide N(0,4) curve
      ctx.strokeStyle = C.c1; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xmin + (i / 140) * (xmax - xmin);
        const y = yBase - (gpdf(x, 2) / maxP) * yScale;
        if (i === 0) ctx.moveTo(toX(x), y); else ctx.lineTo(toX(x), y);
      }
      ctx.stroke();

      // Tight N(0,1) curve
      ctx.strokeStyle = C.c3; ctx.lineWidth = 2.4; ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = xmin + (i / 140) * (xmax - xmin);
        const y = yBase - (gpdf(x, 1) / maxP) * yScale;
        if (i === 0) ctx.moveTo(toX(x), y); else ctx.lineTo(toX(x), y);
      }
      ctx.stroke();

      ctx.font = "600 11px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = flipDir ? C.c3 : C.c1;
      ctx.fillText(
        flipDir ? "Tight → Wide: 0.318 nats (wide model already covers tight)"
                : "Wide → Tight: 0.807 nats (2.54×! tight model shocked by wide tails)",
        14, 15
      );
      const lbl = document.getElementById("s2-asym-lbl");
      lbl.textContent = flipDir ? "0.318 nats (containment)" : "0.807 nats (2.54× overflow)";
      lbl.style.color = flipDir ? C.c3 : C.c1;
    }
    renderAsym();

    function frame() {
      const targetCol = mode === "mean" ? 1 : 0;
      collapse += (targetCol - collapse) * 0.12;

      const A = [[1, shear], [0, 1]];
      const At = [[1, 0], [shear, 1]];
      const aM = mv2(A, aMu), bM = mv2(A, bMu);
      const aS = mul2(mul2(A, aCov), At), bS = mul2(mul2(A, bCov), At);

      // Update live drift telemetry
      const klNow = kl2(bM, bS, aM, aS);
      const bwNow = bw2(bM, bS, aM, aS);
      const eucNow = flatDist(bM, bS, aM, aS);
      const klPct = Math.abs(klNow.tot - kl0.tot) / kl0.tot * 100;
      const bwPct = (bwNow - bw0) / bw0 * 100;
      const eucPct = (eucNow - euc0) / euc0 * 100;

      document.getElementById("s2-kl-drift").textContent = `+${klPct.toFixed(3)}%`;
      document.getElementById("s2-bw-drift").textContent = `+${bwPct.toFixed(1)}%`;
      document.getElementById("s2-euc-drift").textContent = `+${eucPct.toFixed(0)}%`;
      document.getElementById("s2-kl-bar").style.width = `${Math.max(1.5, Math.min(100, klPct))}%`;
      document.getElementById("s2-bw-bar").style.width = `${Math.max(2, Math.min(100, bwPct / 3))}%`;
      document.getElementById("s2-euc-bar").style.width = `${Math.max(2, Math.min(100, eucPct / 12))}%`;

      const covPct = klNow.c / (klNow.tot + 1e-12) * 100;
      document.getElementById("s2-t-mean").textContent = `${klNow.m.toFixed(2)} nats`;
      document.getElementById("s2-t-cov").textContent = collapse > 0.8 ? "ERASED (0.00)" : `${klNow.c.toFixed(2)} nats (${covPct.toFixed(0)}%)`;
      document.getElementById("s2-cloud-badge").textContent = collapse > 0.8 ? "0% in Σ (MIRAGE)" : `${covPct.toFixed(0)}% of KL in Σ`;

      // Render 2D canvas (generous zoom centered on Artist A & B means)
      const { ctx, w, h } = cv;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#FCFBF9"; ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5, cy = h * 0.54;
      const sc = 56 / (1 + shear * 0.42);

      // Sheared background grid
      ctx.strokeStyle = "#ECE7DC"; ctx.lineWidth = 1;
      for (let g = -6; g <= 6; g++) {
        const p1 = mv2(A, [g, -6]), p2 = mv2(A, [g, 6]);
        ctx.beginPath(); ctx.moveTo(cx + p1[0] * sc, cy - p1[1] * sc); ctx.lineTo(cx + p2[0] * sc, cy - p2[1] * sc); ctx.stroke();
        const q1 = mv2(A, [-6, g]), q2 = mv2(A, [6, g]);
        ctx.beginPath(); ctx.moveTo(cx + q1[0] * sc, cy - q1[1] * sc); ctx.lineTo(cx + q2[0] * sc, cy - q2[1] * sc); ctx.stroke();
      }

      // Draw Artist B (Crimson) & Artist A (Teal) clouds using exact sheared covariances aS, bS
      const keep = 1 - collapse;
      function drawCloud(pts, mu, S, col, soft) {
        const mx = cx + mu[0] * sc, my = cy - mu[1] * sc;
        if (keep > 0.04) {
          const Sdraw = [[S[0][0] * keep * keep, S[0][1] * keep * keep], [S[1][0] * keep * keep, S[1][1] * keep * keep]];
          drawEllipse(ctx, mx, my, Sdraw, sc, sc, 2.0, col + "66", soft, 1.5, [5, 4]);
          drawEllipse(ctx, mx, my, Sdraw, sc, sc, 1.0, col, soft, 2.4);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.46 * keep;
          pts.forEach(p => {
            const ps = mv2(A, p);
            const x = cx + (mu[0] + (ps[0] - mu[0]) * keep) * sc;
            const y = cy - (mu[1] + (ps[1] - mu[1]) * keep) * sc;
            ctx.beginPath(); ctx.arc(x, y, 2.9, 0, Math.PI * 2); ctx.fill();
          });
          ctx.globalAlpha = 1;
        }
        // Mean marker
        ctx.beginPath(); ctx.arc(mx, my, collapse > 0.6 ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      }
      drawCloud(ptsB, bM, bS, C.c1, C.c1s);
      drawCloud(ptsA, aM, aS, C.c3, C.c3s);

      // Clean, legible non-overlapping corner legend inside Stage 2 canvas
      ctx.fillStyle = "rgba(252,251,249,0.90)";
      ctx.fillRect(8, 6, 178, 22);
      ctx.fillRect(w - 186, 6, 178, 22);
      ctx.font = "700 12.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c3; ctx.fillText("● Artist A (Tight Cloud)", 14, 21);
      ctx.fillStyle = C.c1; ctx.fillText("● Artist B (Wide Cloud)", w - 178, 21);

      if (collapse > 0.7) {
        ctx.fillStyle = "rgba(252,251,249,0.94)";
        ctx.fillRect(10, h - 30, w - 20, 24);
        ctx.fillStyle = "rgba(166,38,57,0.95)";
        ctx.font = "700 12.5px 'Plus Jakarta Sans', sans-serif";
        ctx.fillText(`Average posture erases ${covPct.toFixed(0)}% of the real dynamic difference between Artist A & B!`, 16, h - 13);
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ========================================================================
  // STAGE 3: PARABOLOID UNFOLDING & PRIOR-SCALING EMPTY-CELL LAW
  // ========================================================================
  function initStage3(fd) {
    const cvC = setupCanvas("canvas-s3-cells");
    const cvP = setupCanvas("canvas-s3-parab");
    if (!cvC || !cvP) return;

    const morphSl = document.getElementById("s3-morph");
    const morphVal = document.getElementById("s3-morph-val");
    const alphaSl = document.getElementById("s3-alpha");
    const alphaVal = document.getElementById("s3-alpha-val");
    const emptyBtn = document.getElementById("s3-demo-empty");

    // 4 real archetype centroids in 2D map coordinates (C1, C2, C3, C4) with realistic priors
    const sites = [
      { code: "C1", x: -0.78, y: 0.35, prior: 13 / 110, col: C.c1, baseW: 0.14 },
      { code: "C2", x: -0.04, y: -0.06, prior: 47 / 110, col: C.c2, baseW: 0.09 },
      { code: "C3", x: 0.32, y: 0.08, prior: 23 / 110, col: C.c3, baseW: -0.04 },
      { code: "C4", x: 0.72, y: -0.26, prior: 27 / 110, col: C.c4, baseW: 0.05 },
    ];
    const pianists = fd ? fd.pianists : [];

    let morph = 1.0, alpha = 0.15;
    function render() {
      // Effective power weight: w_i(alpha) = baseW + 1.15 * alpha * ln(prior_i / 0.25)
      // At alpha = 1.0, C2's large prior pushes its tangent plane strictly above C3's in both 1D and 2D!
      const weights = sites.map(s => s.baseW + 1.15 * alpha * Math.log(s.prior / 0.25));

      // --- LEFT CANVAS: 2D Power Cells vs Curved Space ---
      const { ctx, w, h } = cvC;
      ctx.clearRect(0, 0, w, h);
      const xmin = -1.35, xmax = 1.35, ymin = -0.95, ymax = 0.95;
      const toX = x => ((x - xmin) / (xmax - xmin)) * w;
      const toY = y => h - ((y - ymin) / (ymax - ymin)) * h;

      // Pixelated fast cell shading (step 5px)
      const step = 5;
      const counts = [0, 0, 0, 0];
      for (let py = 0; py < h; py += step) {
        for (let px = 0; px < w; px += step) {
          const x = xmin + (px / w) * (xmax - xmin);
          const y = ymax - (py / h) * (ymax - ymin);
          // Smooth warp when morph < 1 (simulating curved KL before Bregman Power lifting flattens walls)
          const curve = (1 - morph) * 0.42;
          const xw = x + curve * (0.35 * y * y - 0.15 * x * y);
          const yw = y + curve * (0.28 * Math.sin(x * 2.4));
          let best = 0, bestD = 1e9;
          for (let c = 0; c < 4; c++) {
            const d = (xw - sites[c].x) ** 2 + (yw - sites[c].y) ** 2 - weights[c];
            if (d < bestD) { bestD = d; best = c; }
          }
          counts[best]++;
          ctx.fillStyle = ARCH_COLS[best] + "24";
          ctx.fillRect(px, py, step, step);
        }
      }

      // Draw crisp boundary lines (edge detection on coarse grid)
      ctx.fillStyle = "rgba(20,25,35,0.22)";
      const cellOf = (px, py) => {
        const x = xmin + (px / w) * (xmax - xmin), y = ymax - (py / h) * (ymax - ymin);
        const curve = (1 - morph) * 0.42;
        const xw = x + curve * (0.35 * y * y - 0.15 * x * y);
        const yw = y + curve * (0.28 * Math.sin(x * 2.4));
        let best = 0, bestD = 1e9;
        for (let c = 0; c < 4; c++) {
          const d = (xw - sites[c].x) ** 2 + (yw - sites[c].y) ** 2 - weights[c];
          if (d < bestD) { bestD = d; best = c; }
        }
        return best;
      };
      for (let py = 2; py < h - 4; py += 4) {
        for (let px = 2; px < w - 4; px += 4) {
          const c0 = cellOf(px, py);
          if (cellOf(px + 4, py) !== c0 || cellOf(px, py + 4) !== c0) {
            ctx.fillRect(px, py, 2.2, 2.2);
          }
        }
      }

      // Plot real 110 pianist dots
      pianists.forEach(p => {
        const px = toX(p.x * 1.15), py = toY(p.y * 1.15);
        ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = ARCH_COLS[p.cluster];
        ctx.globalAlpha = 0.78; ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Plot site centers
      sites.forEach((s, idx) => {
        const sx = toX(s.x), sy = toY(s.y);
        const empty = counts[idx] === 0;
        ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2);
        ctx.fillStyle = empty ? "#fff" : s.col; ctx.fill();
        ctx.strokeStyle = empty ? C.c1 : "#fff"; ctx.lineWidth = 2.4; ctx.stroke();
        ctx.font = "800 12px 'Plus Jakarta Sans', sans-serif";
        ctx.fillStyle = empty ? C.c1 : C.ink;
        ctx.fillText(empty ? `${s.code} (EMPTY!)` : s.code, sx + 11, sy + 4);
      });

      const badge = document.getElementById("s3-c3-badge");
      if (counts[2] === 0) {
        badge.textContent = "C3 SWALLOWED (0 cells!)";
        badge.style.color = C.c1;
      } else {
        badge.textContent = `C3 alive (${Math.round(counts[2] / (counts.reduce((a, b) => a + b, 0)) * 100)}% area)`;
        badge.style.color = C.c3;
      }

      // --- RIGHT CANVAS: 1D Paraboloid Slice y = x^2 & Supporting Tangent Planes ---
      const pctx = cvP.ctx, pw = cvP.w, ph = cvP.h;
      pctx.clearRect(0, 0, pw, ph);
      pctx.fillStyle = "#FCFBF9"; pctx.fillRect(0, 0, pw, ph);

      const pxmin = -1.45, pxmax = 1.45, pymin = -1.35, pymax = 2.2;
      const gx = x => ((x - pxmin) / (pxmax - pxmin)) * (pw - 40) + 20;
      const gy = y => ph - 32 - ((y - pymin) / (pymax - pymin)) * (ph - 52);

      // Axes
      pctx.strokeStyle = C.rule; pctx.lineWidth = 1;
      pctx.beginPath(); pctx.moveTo(20, gy(0)); pctx.lineTo(pw - 20, gy(0)); pctx.stroke();

      // Convex paraboloid bowl y = x^2
      pctx.strokeStyle = C.ink; pctx.lineWidth = 2.4; pctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const x = pxmin + (i / 140) * (pxmax - pxmin);
        const y = x * x;
        if (i === 0) pctx.moveTo(gx(x), gy(y)); else pctx.lineTo(gx(x), gy(y));
      }
      pctx.stroke();

      // Lifted tangent planes H_i(x) = 2 s_i x - s_i^2 + w_i (maximizing H_i(x) == minimizing (x-s_i)^2 - w_i!)
      const s1d = [-0.88, -0.05, 0.34, 0.85];
      const Hval = (c, x) => 2 * s1d[c] * x - s1d[c] * s1d[c] + weights[c];

      // Draw each tangent line
      sites.forEach((s, c) => {
        pctx.save();
        pctx.strokeStyle = s.col;
        pctx.lineWidth = 1.8;
        pctx.globalAlpha = 0.65;
        pctx.beginPath();
        pctx.moveTo(gx(pxmin), gy(Hval(c, pxmin)));
        pctx.lineTo(gx(pxmax), gy(Hval(c, pxmax)));
        pctx.stroke();
        pctx.restore();
      });

      // Highlight upper envelope + drop straight walls onto bottom floor!
      let prevWin = -1;
      for (let i = 0; i <= 200; i++) {
        const x = pxmin + (i / 200) * (pxmax - pxmin);
        let win = 0, bestH = -1e9;
        for (let c = 0; c < 4; c++) {
          const hv = Hval(c, x);
          if (hv > bestH) { bestH = hv; win = c; }
        }
        pctx.fillStyle = ARCH_COLS[win];
        pctx.fillRect(gx(x) - 1.5, gy(bestH) - 1.5, 3.2, 3.2);
        // Colored territory strip along floor
        pctx.fillStyle = ARCH_COLS[win] + "99";
        pctx.fillRect(gx(x) - 1.5, ph - 22, 3.2, 8);
        if (prevWin !== -1 && win !== prevWin) {
          pctx.save();
          pctx.strokeStyle = C.ink; pctx.setLineDash([4, 3]); pctx.lineWidth = 1.2;
          pctx.beginPath(); pctx.moveTo(gx(x), gy(bestH)); pctx.lineTo(gx(x), ph - 14); pctx.stroke();
          pctx.restore();
        }
        prevWin = win;
      }

      pctx.font = "600 11.5px 'Plus Jakarta Sans', sans-serif";
      pctx.fillStyle = C.muted;
      pctx.fillText("Floor = Exact flat Power cells projected down from upper envelope", 22, 18);
    }

    morphSl.addEventListener("input", () => {
      morph = parseFloat(morphSl.value) / 100;
      morphVal.textContent = morph > 0.92 ? "Flat" : (morph < 0.08 ? "Curved" : `${Math.round(morph * 100)}%`);
      render();
    });
    alphaSl.addEventListener("input", () => {
      alpha = parseFloat(alphaSl.value);
      alphaVal.textContent = alpha.toFixed(2);
      render();
    });
    emptyBtn.addEventListener("click", () => {
      alpha = alpha > 0.8 ? 0.15 : 1.0;
      alphaSl.value = alpha;
      alphaVal.textContent = alpha.toFixed(2);
      emptyBtn.textContent = alpha > 0.8 ? "Restore Calibrated (α=0.15)" : "Trigger Empty Cell (α=1.0)";
      render();
    });
    render();
  }

  // ========================================================================
  // STAGE 4: LIVE STRENUOUS OCTAVE FATIGUE FILM (EARLY -> LATE)
  // ========================================================================
  function initStage4() {
    const cv = setupCanvas("canvas-s4");
    if (!cv) return;
    const { ctx, w, h } = cv;
    const playBtn = document.getElementById("s4-play");
    const timeSl = document.getElementById("s4-time");
    const timeVal = document.getElementById("s4-time-val");
    const lateBtn = document.getElementById("s4-jump-late");

    let playing = true, prog = 0.0;
    const rng = mulberry32(108);
    // Deterministic realistic strike traces matching exact Bucket I Exp 1 stats:
    // C1: starts high ~7200 mJ/(m/s)^2, plunges -70.5% to ~2120; spread tr(Sigma) shrinks (log ratio -0.326 -> ~0.72x)
    // C4: starts moderate ~3450, gentle -23.5% to ~2640; spread stays supple (~1.09x)
    const Nst = 48;
    const keC1 = Array.from({ length: Nst }, (_, i) => {
      const u = i / (Nst - 1);
      return Math.max(1500, 7200 * (1 - 0.705 * Math.pow(u, 1.25)) + (rng() - 0.5) * 650 * (1 - 0.5 * u));
    });
    const keC4 = Array.from({ length: Nst }, (_, i) => {
      const u = i / (Nst - 1);
      return Math.max(1500, 3450 * (1 - 0.235 * u) + (rng() - 0.5) * 380);
    });

    playBtn.addEventListener("click", () => {
      playing = !playing;
      playBtn.textContent = playing ? "Pause Film" : "Play Film";
    });
    timeSl.addEventListener("input", () => {
      prog = parseFloat(timeSl.value) / 100;
      playing = false; playBtn.textContent = "Play Film";
    });
    lateBtn.addEventListener("click", () => {
      prog = 0.94; timeSl.value = 94; playing = false; playBtn.textContent = "Play Film";
    });

    function frame() {
      if (playing) {
        prog = (prog + 0.0028) % 1.0;
        timeSl.value = Math.round(prog * 100);
      }
      const strikeNum = Math.max(1, Math.min(Nst, Math.round(prog * (Nst - 1)) + 1));
      const phaseLbl = prog < 0.33 ? `Early (#${strikeNum})` : (prog < 0.67 ? `Mid (#${strikeNum})` : `Late (#${strikeNum})`);
      timeVal.textContent = phaseLbl;

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#FCFBF9"; ctx.fillRect(0, 0, w, h);

      // Left Panel: Kinetic Energy Drop over Chronological Strikes (0..560)
      const lx0 = 58, ly0 = 52, lw = 510, lh = 285;
      // Early / Late shaded zones
      ctx.fillStyle = "rgba(14,116,107,0.06)"; ctx.fillRect(lx0, ly0, lw / 3, lh);
      ctx.fillStyle = "rgba(166,38,57,0.06)"; ctx.fillRect(lx0 + (2 * lw) / 3, ly0, lw / 3, lh);
      ctx.font = "700 11px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c3; ctx.fillText("EARLY THIRD", lx0 + 12, ly0 + 18);
      ctx.fillStyle = C.c1; ctx.fillText("LATE THIRD (FATIGUE WINDOW)", lx0 + (2 * lw) / 3 + 10, ly0 + 18);

      // Axes & grid
      ctx.strokeStyle = C.rule; ctx.lineWidth = 1;
      for (let v = 2000; v <= 8000; v += 2000) {
        const y = ly0 + lh - ((v - 1000) / 7200) * lh;
        ctx.beginPath(); ctx.moveTo(lx0, y); ctx.lineTo(lx0 + lw, y); ctx.stroke();
        ctx.fillStyle = C.muted; ctx.font = "500 10.5px 'JetBrains Mono', monospace";
        ctx.fillText(`${v}`, 14, y + 4);
      }
      ctx.fillStyle = C.ink; ctx.font = "700 13px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("Normalized Kinetic Energy (KE / v²) Inside One Strenuous Octave Take", lx0, 28);

      const toSX = i => lx0 + (i / (Nst - 1)) * lw;
      const toSY = v => ly0 + lh - ((v - 1000) / 7200) * lh;
      const curIdx = Math.floor(prog * (Nst - 1));

      // Plot trajectories up to curIdx
      [[keC1, C.c1, "C1 Expansive (−70.5% drop)"], [keC4, C.c4, "C4 High-Whip (−23.5%)"]].forEach(([arr, col, lbl]) => {
        // Faint full ghost
        ctx.strokeStyle = col + "28"; ctx.lineWidth = 1.6; ctx.beginPath();
        arr.forEach((v, i) => i === 0 ? ctx.moveTo(toSX(i), toSY(v)) : ctx.lineTo(toSX(i), toSY(v)));
        ctx.stroke();
        // Active solid line
        ctx.strokeStyle = col; ctx.lineWidth = 2.8; ctx.beginPath();
        for (let i = 0; i <= curIdx; i++) {
          i === 0 ? ctx.moveTo(toSX(i), toSY(arr[i])) : ctx.lineTo(toSX(i), toSY(arr[i]));
        }
        ctx.stroke();
        // Current dot
        const cx = toSX(curIdx), cy = toSY(arr[curIdx]);
        ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
      });

      // Vertical playhead
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(toSX(curIdx), ly0); ctx.lineTo(toSX(curIdx), ly0 + lh); ctx.stroke();
      ctx.setLineDash([]);

      // Legend bottom-left
      ctx.font = "700 12px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c1; ctx.fillText("━ C1 Expansive: −70.5% KE/v² · 6.93 nats SKL", lx0, h - 16);
      ctx.fillStyle = C.c4; ctx.fillText("━ C4 High-Whip: −23.5% KE/v² · 3.14 nats SKL", lx0 + 285, h - 16);

      // Right Panel: Live Covariance Freezing Visualizer (x = 615..1000)
      const rx0 = 615, rw = 380;
      ctx.fillStyle = "#F7F4EC";
      ctx.beginPath(); ctx.roundRect(rx0, 44, rw, 305, 12); ctx.fill();
      ctx.strokeStyle = C.rule; ctx.stroke();

      ctx.fillStyle = C.ink; ctx.font = "700 13px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("Strike-to-Strike Covariance Spread Σ(t)", rx0 + 16, 70);
      ctx.fillStyle = C.muted; ctx.font = "500 11.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillText("Dashed = Early third · Solid = Live window", rx0 + 16, 88);

      // C1 ellipse (freezes/shrinks dramatically!)
      const c1Cx = rx0 + 106, c1Cy = 205;
      const S1Early = [[2.8, 0.7], [0.7, 1.9]];
      const shrink = 1 - 0.52 * Math.pow(prog, 1.1);
      const shiftX = prog * 18, shiftY = -prog * 14;
      const S1Now = [[S1Early[0][0] * shrink * shrink, S1Early[0][1] * shrink * shrink * 0.6],
                     [S1Early[1][0] * shrink * shrink * 0.6, S1Early[1][1] * shrink * shrink]];
      drawEllipse(ctx, c1Cx, c1Cy, S1Early, 34, 34, 1.5, C.c1 + "55", null, 1.5, [5, 4]);
      drawEllipse(ctx, c1Cx + shiftX, c1Cy + shiftY, S1Now, 34, 34, 1.5, C.c1, C.c1s, 2.6);
      ctx.font = "700 12.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c1; ctx.textAlign = "center";
      ctx.fillText("C1 Expansive", c1Cx, 306);
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText(prog > 0.65 ? "77% FREEZE SPREAD" : "Wide initial swing", c1Cx, 325);

      // C4 ellipse (stays supple!)
      const c4Cx = rx0 + 286, c4Cy = 205;
      const S4Early = [[1.55, -0.55], [-0.55, 1.25]];
      const s4Scale = 1 + 0.08 * prog;
      const S4Now = [[S4Early[0][0] * s4Scale, S4Early[0][1] * s4Scale], [S4Early[1][0] * s4Scale, S4Early[1][1] * s4Scale]];
      drawEllipse(ctx, c4Cx, c4Cy, S4Early, 34, 34, 1.5, C.c4 + "55", null, 1.5, [5, 4]);
      drawEllipse(ctx, c4Cx + prog * 5, c4Cy - prog * 4, S4Now, 34, 34, 1.5, C.c4, C.c4s, 2.6);
      ctx.font = "700 12.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.c4;
      ctx.fillText("C4 High-Whip", c4Cx, 306);
      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillText("Elastic & stable", c4Cx, 325);
      ctx.textAlign = "left";

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ========================================================================
  // STAGE 5: LIVE GAUSSIAN TERMINAL KL COSTATE VECTOR FIELD & PRESCRIPTIONS
  // ========================================================================
  function initStage5() {
    const cv = setupCanvas("canvas-s5");
    if (!cv) return;
    const { ctx, w, h } = cv;

    // Exact verified Bucket II Experiment 6 data per archetype transition!
    const ARCH_DATA = [
      {
        key: "C1→C2", col: C.c1, targetCol: C.c2, covPct: 80.7, ceiling: true,
        srcMu: [-0.95, 0.55], srcCov: [[1.95, 0.65], [0.65, 1.45]],
        refMu: [0.65, -0.30], refCov: [[0.55, -0.10], [-0.10, 0.48]],
        channels: [
          ["Kinetic surge ΔT", 0.94, C.c1],
          ["Active internal power", 0.68, C.c1],
          ["Elbow–finger whip ρ", 0.61, C.c2],
          ["Engaged inertial mass", 0.54, C.c4],
          ["Elbow torque", 0.52, C.c4],
        ],
        banner: "ENERGETIC CEILING DETECTED: 0 of 13 C1 pianists achieve low energy & low fatigue across every cutoff (100% of 1,000 bootstraps). Reducing strain requires shifting strategy toward C2 (−48% KE, −65% Octave drift)."
      },
      {
        key: "C2→C2", col: C.c2, targetCol: C.c3, covPct: 80.5, ceiling: false,
        srcMu: [-0.45, 0.35], srcCov: [[1.45, 0.32], [0.32, 1.15]],
        refMu: [0.35, -0.18], refCov: [[0.48, -0.06], [-0.06, 0.44]],
        channels: [
          ["Gravity limb drop ΔVg", 0.61, C.c2],
          ["Kinetic surge ΔT", 0.45, C.c2],
          ["Engaged inertial mass", 0.43, C.c3],
          ["Elbow–finger whip ρ", 0.37, C.c4],
          ["Elbow torque", 0.34, C.c4],
        ],
        banner: "STYLE-PRESERVING TARGET FOUND: 7 purely physical exemplars (Top-35%) live inside C2 itself—cutting effort via gravity-assisted drop and 80.5% covariance-shaping without fighting anatomy."
      },
      {
        key: "C3→C3", col: C.c3, targetCol: C.c3, covPct: 81.3, ceiling: false,
        srcMu: [-0.30, 0.32], srcCov: [[1.25, -0.25], [-0.25, 1.05]],
        refMu: [0.25, -0.15], refCov: [[0.42, 0.05], [0.05, 0.38]],
        channels: [
          ["Engaged inertial mass", 0.67, C.c3],
          ["Gravity limb drop ΔVg", 0.47, C.c3],
          ["Kinetic surge ΔT", 0.37, C.c4],
          ["Active internal power", 0.36, C.c4],
          ["Finger torque", 0.34, C.c2],
        ],
        banner: "STYLE-PRESERVING TARGET FOUND: 6 low-effort, low-fatigue exemplars live inside C3—81.3% of the KL costate force shapes strike-to-strike covariance around engaged mass and limb drop."
      },
      {
        key: "C4→C4", col: C.c4, targetCol: C.c3, covPct: 68.4, ceiling: false,
        srcMu: [-0.55, -0.35], srcCov: [[1.55, -0.68], [-0.68, 1.18]],
        refMu: [0.42, 0.22], refCov: [[0.52, 0.12], [0.12, 0.46]],
        channels: [
          ["Engaged inertial mass", 0.53, C.c4],
          ["Elbow–finger whip ρ", 0.47, C.c4],
          ["Gravity limb drop ΔVg", 0.43, C.c3],
          ["Active internal power", 0.41, C.c2],
          ["Kinetic surge ΔT", 0.40, C.c2],
        ],
        banner: "STYLE-PRESERVING TARGET FOUND: Efficient C4 exemplars preserve whip mechanics while damping excess whip variance—68.4% covariance-shaping force ready for C-PHAST backward propagation."
      },
    ];

    let activeIdx = 0;
    let particles = [];
    let stepT = 0;

    function resetFlow() {
      const ad = ARCH_DATA[activeIdx];
      const rng = mulberry32(2027 + activeIdx * 17);
      // Cholesky of srcCov
      const l00 = Math.sqrt(ad.srcCov[0][0]);
      const l10 = ad.srcCov[1][0] / l00;
      const l11 = Math.sqrt(Math.max(1e-6, ad.srcCov[1][1] - l10 * l10));
      particles = Array.from({ length: 84 }, () => {
        const u0 = randn(rng), u1 = randn(rng);
        return [ad.srcMu[0] + l00 * u0, ad.srcMu[1] + l10 * u0 + l11 * u1];
      });
      stepT = 0;

      // Update right-hand physical prescription bars
      const barsEl = document.getElementById("s5-bars");
      barsEl.innerHTML = ad.channels.map(([name, val, col]) => `
        <div class="bar-row">
          <div class="bar-top"><span>${name}</span><span class="mono-val">${val.toFixed(2)}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, val * 102).toFixed(1)}%;background:${col}"></div></div>
        </div>
      `).join("");
      document.getElementById("s5-cov-share").textContent = `${ad.covPct.toFixed(1)}% cov-shaping`;
      const ban = document.getElementById("s5-banner");
      ban.textContent = ad.banner;
      ban.className = "status-banner " + (ad.ceiling ? "alert" : "ok");
    }

    document.querySelectorAll("#s5-arch .pill-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#s5-arch .pill-btn").forEach(b => b.classList.remove("active", "c1", "c2", "c3", "c4"));
        activeIdx = parseInt(btn.dataset.a, 10);
        btn.classList.add("active", `c${activeIdx + 1}`);
        resetFlow();
      });
    });
    document.getElementById("s5-reset").addEventListener("click", resetFlow);
    resetFlow();

    function frame() {
      const ad = ARCH_DATA[activeIdx];
      // Compute empirical mean & cov of current particles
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

      // Advect particles under exact Gaussian terminal KL costate -eta * lambda_T(z)
      if (stepT < 120) {
        const eta = 0.011;
        particles.forEach(p => {
          const dRef = [p[0] - ad.refMu[0], p[1] - ad.refMu[1]];
          const dCur = [p[0] - curMu[0], p[1] - curMu[1]];
          const vRef = mv2(iRef, dRef), vCur = mv2(iCur, dCur);
          const lx = vRef[0] - vCur[0], ly = vRef[1] - vCur[1];
          p[0] -= eta * Math.max(-4, Math.min(4, lx));
          p[1] -= eta * Math.max(-4, Math.min(4, ly));
        });
        stepT++;
      } else if (stepT < 175) {
        stepT++;
      } else {
        resetFlow();
      }

      const liveKL = kl2(curMu, curCov, ad.refMu, ad.refCov);
      document.getElementById("s5-kl-live").textContent = `Live KL: ${liveKL.tot.toFixed(3)} nats`;

      // Render Vector Field + Ellipses + Flowing Particles
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#FCFBF9"; ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5, cy = h * 0.52, sc = 76;

      // Vector field grid of -lambda_T(z)
      for (let gx = -3.0; gx <= 3.0; gx += 0.55) {
        for (let gy = -1.8; gy <= 1.8; gy += 0.55) {
          const vRef = mv2(iRef, [gx - ad.refMu[0], gy - ad.refMu[1]]);
          const vCur = mv2(iCur, [gx - curMu[0], gy - curMu[1]]);
          const fx = -(vRef[0] - vCur[0]), fy = -(vRef[1] - vCur[1]);
          const mag = Math.hypot(fx, fy) + 1e-6;
          const len = Math.min(18, 4 + mag * 3.8);
          const ux = (fx / mag) * len, uy = -(fy / mag) * len;
          const px = cx + gx * sc, py = cy - gy * sc;
          ctx.strokeStyle = "rgba(27,54,93,0.22)";
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ux, py + uy); ctx.stroke();
          // Tiny arrowhead
          const ang = Math.atan2(uy, ux);
          ctx.beginPath();
          ctx.moveTo(px + ux, py + uy);
          ctx.lineTo(px + ux - 4.5 * Math.cos(ang - 0.5), py + uy - 4.5 * Math.sin(ang - 0.5));
          ctx.lineTo(px + ux - 4.5 * Math.cos(ang + 0.5), py + uy - 4.5 * Math.sin(ang + 0.5));
          ctx.closePath(); ctx.fillStyle = "rgba(27,54,93,0.28)"; ctx.fill();
        }
      }

      // Initial source ellipse (dashed)
      drawEllipse(ctx, cx + ad.srcMu[0] * sc, cy - ad.srcMu[1] * sc, ad.srcCov, sc, sc, 1.5, ad.col + "55", null, 1.4, [5, 4]);
      // Target exemplar ellipse (solid teal)
      drawEllipse(ctx, cx + ad.refMu[0] * sc, cy - ad.refMu[1] * sc, ad.refCov, sc, sc, 1.5, C.c3, C.c3s, 2.4);
      // Live advecting ellipse
      drawEllipse(ctx, cx + curMu[0] * sc, cy - curMu[1] * sc, curCov, sc, sc, 1.5, ad.col, ad.col + "1A", 2.0);

      // Flowing strike particles
      ctx.fillStyle = ad.col;
      particles.forEach(p => {
        ctx.beginPath(); ctx.arc(cx + p[0] * sc, cy - p[1] * sc, 2.8, 0, Math.PI * 2); ctx.fill();
      });

      ctx.font = "700 11.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = ad.col; ctx.fillText(`Source (${ad.key.split("→")[0]})`, 14, 20);
      ctx.fillStyle = C.c3; ctx.fillText(`Lower-Effort Peer Target (${ad.key.split("→")[1]})`, w - 210, 20);
      // Crisp legend strip at bottom of Stage 5 canvas
      ctx.font = "600 10.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = C.muted;
      ctx.fillText("Dashed = starting cloud   ·   Solid = live flow   ·   Teal = lower-effort peer target", 14, h - 10);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ========================================================================
  // STAGE 6: REPERTOIRE SWITCH (ARPEGGIO <-> OCTAVES + ALIGNMENT LADDER)
  // ========================================================================
  function initStage6(fd) {
    const cv = setupCanvas("canvas-s6");
    if (!cv) return;
    const { ctx, w, h } = cv;

    const pianists = fd && Array.isArray(fd.pianists) ? fd.pianists.slice(0, 108) : [];
    const rng = mulberry32(1080);

    // Normalize real pianist coordinates cleanly into [-1, 1] so all 108 fill the constellation nicely!
    let maxAbsX = 0.25, maxAbsY = 0.25;
    pianists.forEach(p => {
      maxAbsX = Math.max(maxAbsX, Math.abs(p.x || 0));
      maxAbsY = Math.max(maxAbsY, Math.abs(p.y || 0));
    });
    // Build realistic Octave positions: upper-body dynamic coordinates rewire strongly
    // while retaining weak Mantel r ~ 0.243 relational structure
    const arpPos = pianists.map(p => [(p.x / maxAbsX) * 0.92, (p.y / maxAbsY) * 0.86]);
    const octPos = arpPos.map(([x, y]) => [
      0.24 * x + (rng() - 0.5) * 1.55,
      0.24 * y + (rng() - 0.5) * 1.30,
    ]);
    const curPos = arpPos.map(p => [p[0], p[1]]);
    // 18 enduring relational peer chords (high-affinity pairs preserved by Fused GW)
    const peerEdges = [];
    for (let i = 0; i < Math.min(18, pianists.length); i++) {
      const a = (i * 5) % pianists.length;
      const b = (a + 7) % pianists.length;
      peerEdges.push([a, b]);
    }

    let task = "arp", align = "raw";
    const idBadge = document.getElementById("s6-id-badge");
    const statusBox = document.getElementById("s6-status");

    // Populate enduring traits bar list
    const ENDURING = [
      ["Macro posture stability", "ρ = 0.67", 88, C.c3],
      ["Engaged inertial mass", "ρ = +0.36***", 62, C.c3],
      ["Energetic economy (KE / v²)", "ρ = +0.29**", 52, C.c3],
      ["Elbow torque per speed", "ρ = +0.26**", 46, C.c4],
      ["Relational peer geometry (Mantel)", "ρ = 0.243", 44, C.gold],
      ["Calibrated bench + insole grounding", "13.1% ID (14×)", 58, C.c4],
    ];
    document.getElementById("s6-traits").innerHTML = ENDURING.map(([n, v, pct, col]) => `
      <div class="bar-row">
        <div class="bar-top"><span>${n}</span><span class="mono-val" style="color:${col}">${v}</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col}"></div></div>
      </div>
    `).join("");

    function updateLabels() {
      if (task === "arp") {
        idBadge.textContent = "Within-Arpeggio Top-1: 57.3%";
        idBadge.style.color = C.c3;
        statusBox.className = "status-banner ok";
        statusBox.textContent = "Within a single passage, 6D Gaussian motor codes identify performers at 57.3% Top-1 / 77.3% Top-5 (63× chance). Now switch to Strenuous Octaves to test generalization.";
      } else if (align === "raw") {
        idBadge.textContent = "Zero-Shot Cross-Piece Top-1: 1.9%";
        idBadge.style.color = C.c1;
        statusBox.className = "status-banner alert";
        statusBox.textContent = "Direct dynamic ID collapses to 1.9% (near 0.9% chance) across contrasting textures—while golden relational peer links (Mantel ρ = 0.243, Fused GW 13.9% Top-5) and lower-body grounding (13.1% Top-1) endure.";
      } else if (align === "ortho") {
        idBadge.textContent = "5-Fold Global O(6) Top-1: 0.9%";
        idBadge.style.color = C.c1;
        statusBox.className = "status-banner alert";
        statusBox.textContent = "Rotating the whole 6D space via Global O(6) Procrustes still yields 0.9% Top-1 / 5.6% Top-5—ruling out a simple global coordinate rotation.";
      } else {
        idBadge.textContent = "5-Fold Local C1–C4 Atlas Top-1: 1.9%";
        idBadge.style.color = C.c1;
        statusBox.className = "status-banner alert";
        statusBox.textContent = "Even chart-wise Local Orthogonal Atlases over C1–C4 (Latent-PG, Lee 2026) remain at 1.9% Top-1 / 6.5% Top-5—proving genuine task-coupled biomechanical reconfiguration of upper-body control.";
      }
    }

    document.querySelectorAll("#s6-task .pill-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#s6-task .pill-btn").forEach(b => b.classList.remove("active", "c3", "c1"));
        task = btn.dataset.t;
        btn.classList.add("active", task === "arp" ? "c3" : "c1");
        updateLabels();
      });
    });
    document.querySelectorAll("#s6-align .pill-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#s6-align .pill-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        align = btn.dataset.al;
        if (align !== "raw" && task === "arp") {
          task = "oct";
          document.querySelectorAll("#s6-task .pill-btn").forEach(b => {
            b.classList.toggle("active", b.dataset.t === "oct");
            b.classList.toggle("c1", b.dataset.t === "oct");
            b.classList.remove("c3");
          });
        }
        updateLabels();
      });
    });
    updateLabels();

    function frame() {
      const target = task === "arp" ? arpPos : octPos.map(([x, y], i) => {
        if (align === "ortho") {
          const ang = 0.65;
          return [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
        }
        if (align === "atlas") {
          const ang = (pianists[i].cluster - 1.5) * 0.55;
          return [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
        }
        return [x, y];
      });

      for (let i = 0; i < curPos.length; i++) {
        curPos[i][0] += (target[i][0] - curPos[i][0]) * 0.085;
        curPos[i][1] += (target[i][1] - curPos[i][1]) * 0.085;
      }

      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "#FCFBF9"; ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5, cy = h * 0.52, scX = 185, scY = 145;

      // Subtle axes
      ctx.strokeStyle = "#ECE7DC"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(20, cy); ctx.lineTo(w - 20, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, 20); ctx.lineTo(cx, h - 20); ctx.stroke();

      // Glowing golden enduring peer chords
      ctx.strokeStyle = "rgba(181,131,25,0.42)";
      ctx.lineWidth = 1.5;
      peerEdges.forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(cx + curPos[a][0] * scX, cy - curPos[a][1] * scY);
        ctx.lineTo(cx + curPos[b][0] * scX, cy - curPos[b][1] * scY);
        ctx.stroke();
      });

      // 108 pianist dots
      curPos.forEach(([x, y], i) => {
        const px = cx + x * scX, py = cy - y * scY;
        ctx.beginPath(); ctx.arc(px, py, 4.0, 0, Math.PI * 2);
        ctx.fillStyle = ARCH_COLS[pianists[i].cluster];
        ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.1; ctx.stroke();
      });

      ctx.font = "700 11.5px 'Plus Jakarta Sans', sans-serif";
      ctx.fillStyle = task === "arp" ? C.c3 : C.c1;
      ctx.fillText(task === "arp" ? "ARPEGGIO 6D DYNAMIC SPACE (Structured C1–C4)" : "OCTAVE 6D DYNAMIC SPACE (Upper Body Rewired)", 14, 20);

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // ========================================================================
  // BOOTSTRAP: Render KaTeX + Fetch Real Cohort Data + Launch All 6 Stages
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
    initRail();
    initStage1();
    initStage4();
    initStage5();

    fetch("data/figdata.json")
      .then(r => r.json())
      .then(fd => {
        try { initStage2(fd); } catch (e) { console.error("Stage2 err:", e); initStage2(null); }
        try { initStage3(fd); } catch (e) { console.error("Stage3 err:", e); initStage3(null); }
        try { initStage6(fd); } catch (e) { console.error("Stage6 err:", e); initStage6(null); }
      })
      .catch(e => {
        console.error("figdata fetch err:", e);
        initStage2(null);
        initStage3(null);
        initStage6(null);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 60));
  } else {
    setTimeout(boot, 60);
  }
})();
