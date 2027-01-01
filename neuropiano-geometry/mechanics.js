/* ==========================================================================
   mechanics.js — Audited Editorial Interactivity for mechanics.html
   Memoized KaTeX helper (zero raw ASCII math leaks), real 240-sample PIP
   acceleration canvas, unified physical bar scales, multi-token Eq. 2 arcs,
   and collision-free sticky TOC rail.
   ========================================================================== */

(function () {
  "use strict";

  const INK = {
    orange: "#6346cc",
    teal: "#0d7564",
    crimson: "#bf1e2e",
    ochre: "#b8760b",
    plum: "#5b3ec2",
    ink: "#1b1a29",
    ink3: "#6c6a80",
    rule: "rgba(27,26,41,0.14)",
  };

  // Memoized inline KaTeX helper
  const texCache = new Map();
  function tex(expr) {
    if (texCache.has(expr)) return texCache.get(expr);
    if (!window.katex) return expr;
    const html = window.katex.renderToString(expr, { throwOnError: false, displayMode: false });
    texCache.set(expr, html);
    return html;
  }
  function setHTML(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  // ========================================================================
  // CHROME: Frosted Header + Sticky Left TOC Rail (zero breakout overlap)
  // ========================================================================
  function initChrome() {
    const hd = document.getElementById("site-hd");
    const rail = document.getElementById("toc-rail");
    const tocLinks = Array.from(document.querySelectorAll("#toc-list a"));
    const sections = tocLinks
      .map(a => document.querySelector(a.getAttribute("href")))
      .filter(Boolean);
    const breakouts = Array.from(document.querySelectorAll("figure.breakout"));

    function onScroll() {
      const y = window.scrollY;
      if (hd) hd.classList.toggle("is-scrolled", y > 24);

      if (rail) {
        // Hide whenever ANY breakout overlaps the TOC vertical zone [72..480px]
        // or viewport is narrower than needed for rail + 1120px breakout.
        const hitsBreakout = breakouts.some(fig => {
          const r = fig.getBoundingClientRect();
          return r.top < 620 && r.bottom > 40;
        });
        const tooNarrow = window.innerWidth < 1540 && hitsBreakout;
        rail.classList.toggle("is-stepped-aside", y < 240 || hitsBreakout || tooNarrow || window.innerWidth < 1260);
      }

      let activeId = sections[0] ? sections[0].id : "";
      for (const sec of sections) {
        if (sec.getBoundingClientRect().top <= 180) activeId = sec.id;
      }
      tocLinks.forEach(a => {
        a.classList.toggle("is-active", a.getAttribute("href") === "#" + activeId);
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
  }

  // ========================================================================
  // INTERACTIVE EQUATIONS: MULTI-TOKEN SVG BEZIER ARCS + FOCUS-DIMMING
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

      function drawConnectors(active) {
        svg.innerHTML = "";
        if (!active) return;

        const br = block.getBoundingClientRect();
        svg.setAttribute("viewBox", `0 0 ${br.width.toFixed(1)} ${br.height.toFixed(1)}`);

        const matchedToks = toks.filter(el => el.dataset.term === active);
        const termEl = terms.find(el => el.dataset.term === active);
        if (!matchedToks.length || !termEl) return;

        const cr = termEl.getBoundingClientRect();
        const NS = "http://www.w3.org/2000/svg";

        matchedToks.forEach(tokEl => {
          const tr = tokEl.getBoundingClientRect();
          const col = getComputedStyle(tokEl).getPropertyValue("--tok-col").trim() || INK.orange;

          const x1 = tr.left + tr.width * 0.5 - br.left;
          const y1 = tr.bottom - br.top + 1;
          const x2 = cr.left + cr.width * 0.5 - br.left;
          const y2 = cr.top - br.top - 1;
          const dy = Math.max(24, Math.abs(y2 - y1) * 0.52);

          const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + dy).toFixed(1)}, ${x2.toFixed(1)} ${(y2 - dy).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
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
        });
      }

      function sync() {
        const active = hoverTerm !== null ? hoverTerm : lockedTerm;
        block.classList.toggle("has-active", active !== null);
        block.classList.toggle("is-locked", lockedTerm !== null);
        toks.forEach(el => el.classList.toggle("is-lit", active !== null && el.dataset.term === active));
        terms.forEach(el => el.classList.toggle("is-lit", active !== null && el.dataset.term === active));
        drawConnectors(active);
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

    window.addEventListener("resize", () => redrawers.forEach(r => r.redraw()));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") redrawers.forEach(r => r.clear());
    });
  }

  // ========================================================================
  // FIG. M1 — Interactive 3-Stage Control-Volume Ladder (plain English)
  // ========================================================================
  function initFigM1() {
    const DATA = {
      "1": {
        readout: "Stage 1 of 3 · Isolated finger",
        kicker: "Stage 1 · Moving-wrist cut",
        title: "One isolated finger leaves the arm hidden",
        summary: "Cutting right at the wrist traps every upstream push inside an unmeasured wrist force and torque. You can see how fast the finger curled, never whether the elbow or trunk drove it.",
        inside: "Three index-finger hinges (isolated hand)",
        unknown: "Unmeasured wrist force &amp; torque + key reaction force",
        solved: "Active tendon torques only if wrist force is measured separately",
        closure: "Not self-contained without an external wrist sensor",
      },
      "2": {
        readout: "Stage 2 of 3 · Primary cohort model",
        kicker: "Stage 2 · Primary cohort model (66 DoF)",
        title: "Moving the cut to the bench absorbs the wrist",
        summary: "Expanding the boundary across both wrists, elbows, shoulders, spine, and neck turns wrist loads into solved internal torques. Only bench support and fingertip key contacts cross the dashed boundary.",
        inside: "Seated upper body: 6 pelvis coordinates + 60 internal joints",
        unknown: "Key contact force proxy (bench support solved from root balance)",
        solved: "60 internal net joint torques + predicted bench sway",
        closure: `Relative energy-balance residual ${tex("2.9\\times 10^{-9}")} to ${tex("3.7\\times 10^{-8}")}`,
      },
      "3": {
        readout: "Stage 3 of 3 · Full seated body",
        kicker: "Stage 3 · Head-to-sneakers extension (80 DoF)",
        title: "External cuts exist only at keys, bench, and floor",
        summary: "Adding both legs brings hips, knees, ankles, and feet inside one energy-conserving model. External contact occurs solely at the keys, bench cushion, and floor or pedals.",
        inside: "Full seated body: 6 pelvis coordinates + 74 internal joints",
        unknown: "Key reaction force + floor or pedal contact forces",
        solved: "74 internal net joint torques + predicted bench sway",
        closure: `Relative energy-balance residual ${tex("2.56\\times 10^{-10}")} (Artist A)`,
      },
    };

    const buttons = Array.from(document.querySelectorAll("#m1-tabs .tab-btn"));
    const layers = {
      "1": document.getElementById("m1-layer-1"),
      "2": document.getElementById("m1-layer-2"),
      "3": document.getElementById("m1-layer-3"),
    };
    const pills = {
      "1": document.getElementById("m1-pills-1"),
      "2": document.getElementById("m1-pills-2"),
      "3": document.getElementById("m1-pills-3"),
    };

    function select(step) {
      const d = DATA[step];
      if (!d) return;
      buttons.forEach(b => b.classList.toggle("is-active", b.dataset.step === step));
      Object.keys(layers).forEach(k => {
        if (layers[k]) layers[k].classList.toggle("is-active", k === step);
        if (pills[k]) pills[k].classList.toggle("is-active", k === step);
      });
      setHTML("m1-readout", d.readout);
      setHTML("m1-kicker", d.kicker);
      setHTML("m1-title", d.title);
      setHTML("m1-summary", d.summary);
      setHTML("m1-inside", d.inside);
      setHTML("m1-unknown", d.unknown);
      setHTML("m1-solved", d.solved);
      setHTML("m1-closure", d.closure);
    }

    buttons.forEach(b => b.addEventListener("click", () => select(b.dataset.step)));
    select("2");
  }

  // ========================================================================
  // FIG. M2 — Interactive 4x4 Block Explorer of M(q) (full KaTeX rendering)
  // ========================================================================
  function initFigM2() {
    const INFO = {
      seat: {
        kicker: "Diagonal block · Pelvis floating root (6×6)",
        title: `Whole-body mass &amp; seat inertia (${tex("M_{\\mathrm{seat}}")})`,
        desc: `Captures total upper-body translational mass (kg) and seated pelvis rotational inertia (${tex("\\text{kg}\\cdot\\text{m}^2")}). Because no muscles act directly on empty space, the top 6 rows of rigid-body dynamics solve the unseen bench support wrench directly.`,
        s1l: "Upper-body tree", s1v: `44.0 kg`, s1s: "Artist A shape prior",
        s2l: "Max eigenvalue", s2v: `55.3`, s2s: `Unit-mixed (${tex("\\text{kg} / \\text{kg}\\cdot\\text{m}^2")})`,
        s3l: "Symmetry error", s3v: tex("1.4\\times 10^{-17}"), s3s: "Float64 exactness",
        s4l: "Condition span", s4v: tex("1.22\\times 10^{9}"), s4s: "~9.1 decades (unit-mixed)",
      },
      torso: {
        kicker: "Diagonal block · Spine &amp; neck",
        title: `Torso kinetic energy share (${tex("s_{\\mathrm{tor}}")})`,
        desc: `Multiplying this block by trunk angular speeds gives the torso share ${tex("s_{\\mathrm{tor}} = T_{\\mathrm{tor}} / T")} of total kinetic energy ${tex("T = \\tfrac12\\dot{q}^\\top M(q)\\dot{q}")}. Broad sweeping trunk motion dominates body energy even when fingertips match.`,
        s1l: "Artist A vs. B", s1v: "393 vs 1,553 mJ", s1s: "Matched Key 48 strikes",
        s2l: "Pelvis sway", s2v: "4.2 vs 18.5 cm", s2s: "4.4× wider for Artist B",
        s3l: "Constraints", s3v: "37 linear", s3s: "Spine &amp; shoulder couplings",
        s4l: "Max residual", s4v: tex("0.0"), s4s: "Exact nullspace elimination",
      },
      uarm: {
        kicker: "Diagonal block · Shoulder &amp; elbow",
        title: `Elbow &amp; upper-arm inertia (${tex("M_{\\mathrm{elb}}")})`,
        desc: `Artist A's elbow rotational diagonal entry is ${tex("6.33\\times 10^{-2}\\;\\text{kg}\\cdot\\text{m}^2")}—nearly thirty thousand times larger than the index middle hinge. Shape personalization shifts forearm rotational inertia by +18.2% between Artist C (${tex("44.8\\;\\text{kg}\\cdot\\text{cm}^2")}) and Artist B (${tex("52.9\\;\\text{kg}\\cdot\\text{cm}^2")}).`,
        s1l: `${tex("M_{\\mathrm{elb}}")} (Artist A)`, s1v: tex("6.33\\times 10^{-2}"), s1s: tex("\\text{kg}\\cdot\\text{m}^2"),
        s2l: `${tex("M_{\\mathrm{elb}}/M_{\\mathrm{pip}}")}`, s2v: "29,776×", s2s: "~4.5 decades (dimensionless)",
        s3l: "Forearm I (C→B)", s3v: "+18.2%", s3s: `44.8 → 52.9 ${tex("\\text{kg}\\cdot\\text{cm}^2")}`,
        s4l: "Forearm I (A)", s4v: `50.1`, s4s: `${tex("\\text{kg}\\cdot\\text{cm}^2")} (168.9 cm)`,
      },
      whip: {
        kicker: "Off-diagonal coupling · Arm ↔ Finger",
        title: `Elbow–PIP whip coupling (${tex("\\rho_{\\mathrm{coup}} = 9.46\\times")})`,
        desc: `Accelerating the elbow physically whips the middle finger hinge through this off-diagonal coupling. The asymmetric ratio ${tex("|M_{\\mathrm{elb,pip}}| / M_{\\mathrm{pip}} = 9.46\\times")} shows why proximal arm motion can substitute for isolated finger curl—distinct from the symmetric correlation (0.055).`,
        s1l: tex("|M_{\\mathrm{elb,pip}}|"), s1v: tex("2.01\\times 10^{-5}"), s1s: `${tex("\\text{kg}\\cdot\\text{m}^2")} (Artist A)`,
        s2l: tex("M_{\\mathrm{pip}}\\;(M_{22})"), s2v: tex("2.13\\times 10^{-6}"), s2s: `${tex("\\text{kg}\\cdot\\text{m}^2")} (Artist A)`,
        s3l: `Whip ratio ${tex("\\rho_{\\mathrm{coup}}")}`, s3v: "9.46×", s3s: tex("|M_{\\mathrm{elb,pip}}|/M_{\\mathrm{pip}}"),
        s4l: "Sym. correlation", s4v: "0.055", s4s: "Distinct from whip ratio",
      },
      hand: {
        kicker: "Diagonal block · Wrist &amp; 10 digits",
        title: `Finger inertia &amp; felt mass (${tex("M_{\\mathrm{hand}}")})`,
        desc: `Replacing ${tex("10^{-4}\\;\\text{kg}\\cdot\\text{m}^2")} solver-stability floor inertias (10–60× too high) with pixel-verified phalanx volumes puts Artist A's index PIP diagonal (${tex("M_{\\mathrm{pip}} \\equiv M_{22}")}) at ${tex("2.13\\times 10^{-6}\\;\\text{kg}\\cdot\\text{m}^2")}. The inverse pullback yields fingertip felt mass ${tex("m_{\\mathrm{eng}}")}.`,
        s1l: `${tex("M_{\\mathrm{pip}}")} (Artist A)`, s1v: tex("2.13\\times 10^{-6}"), s1s: `${tex("\\text{kg}\\cdot\\text{m}^2")} (compiled mesh)`,
        s2l: `${tex("M_{22}")} (Artist C)`, s2v: tex("[3.05, 3.84]\\times 10^{-6}"), s2s: `${tex("\\text{kg}\\cdot\\text{m}^2")} (781 slices)`,
        s3l: "Middle width", s3v: "16.61 mm", s3s: "vs. 16.66 mm mesh",
        s4l: "Distal width", s4v: "13.66 mm", s4s: "vs. 14.33 mm mesh",
      },
    };

    // Hydrate button labels with crisp KaTeX
    setHTML("m2-btn-seat", `${tex("M_{\\mathrm{seat}}")}<span class="m2-cell-sub">6×6 root</span>`);
    setHTML("m2-btn-torso", `${tex("M_{\\mathrm{tor}}")}<span class="m2-cell-sub">share ${tex("s_{\\mathrm{tor}}")}</span>`);
    setHTML("m2-btn-uarm", `${tex("M_{\\mathrm{uarm}}")}<span class="m2-cell-sub">elbow: ${tex("6.33\\times 10^{-2}")}</span>`);
    setHTML("m2-btn-whip", `${tex("M_{\\mathrm{elb,pip}}")}<span class="m2-cell-sub">9.46× whip</span>`);
    setHTML("m2-btn-hand", `${tex("M_{\\mathrm{hand}}")}<span class="m2-cell-sub">PIP: ${tex("2.13\\times 10^{-6}")}</span>`);

    const cells = Array.from(document.querySelectorAll(".m2-cell[data-block]"));

    function select(key) {
      const d = INFO[key];
      if (!d) return;
      cells.forEach(c => c.classList.toggle("is-selected", c.dataset.block === key));
      setHTML("m2-kicker", d.kicker);
      setHTML("m2-title", d.title);
      setHTML("m2-desc", d.desc);
      setHTML("m2-s1l", d.s1l); setHTML("m2-s1v", d.s1v); setHTML("m2-s1s", d.s1s);
      setHTML("m2-s2l", d.s2l); setHTML("m2-s2v", d.s2v); setHTML("m2-s2s", d.s2s);
      setHTML("m2-s3l", d.s3l); setHTML("m2-s3v", d.s3v); setHTML("m2-s3s", d.s3s);
      setHTML("m2-s4l", d.s4l); setHTML("m2-s4v", d.s4v); setHTML("m2-s4s", d.s4s);
    }

    cells.forEach(c => c.addEventListener("click", () => select(c.dataset.block)));
    select("whip");
  }

  // ========================================================================
  // FIG. M3 — Unified Physical Bar Scales (0–100 px & 0–12 mm), Zero Code Leaks
  // ========================================================================
  function initFigM3() {
    const MODES = {
      depth: {
        readout: "Depth + 8-cam hands only · 66-DoF",
        note: "Without orthogonal 2D body views, occluded forearms drift 50–73 px forward toward the piano—pulling overhead error to 54.7 px and hand landmarks to 10.6 mm.",
        ohVal: "54.7 px", ohPct: 54.7, ohSub: "Overhead RGB (~8.2 cm at 1.5 mm/px)",
        sdVal: "18.5 px", sdPct: 18.5, sdSub: "Side RGB (~3.7 cm at 2.0 mm/px)",
        hdVal: "10.6 mm", hdPct: 88.3, hdSub: "42 3D hand landmarks (median)",
        rrVal: "30.0 px", rrPct: 30.0, rrSub: "Rear-left upper body (held out)", rrWarn: false,
      },
      ortho: {
        readout: "+ Overhead &amp; Side 2D views · 66-DoF",
        note: "Fusing calibrated overhead and side 2D keypoints cuts overhead error 3.9× (head 3.7 px, right elbow 9.7 px) and locks all ten fingertips to 2.14 mm. Boundary: completely held-out rear-left upper-body error rises to 91.5 px when rear views are not fitted.",
        ohVal: "14.0 px", ohPct: 14.0, ohSub: "3.9× tighter (~2.1 cm; head 3.7 px)",
        sdVal: "10.8 px", sdPct: 10.8, sdSub: "Side RGB (~2.2 cm at 2.0 mm/px)",
        hdVal: "3.58 mm", hdPct: 29.8, hdSub: "All 10 fingertips: 2.14 mm median",
        rrVal: "91.5 px", rrPct: 91.5, rrSub: "Held-out rear-view error (not fitted)", rrWarn: true,
      },
      wb80: {
        readout: "80-DoF + fitted rear-left legs",
        note: "Fitting the calibrated rear-left camera directly in 80-DoF pins both legs from hips to sneakers (11.8 px rear legs; right heel 2.6 px side, left heel 12.4 px rear) while holding fingertips at 2.31 mm.",
        ohVal: "19.6 px", ohPct: 19.6, ohSub: "Overhead incl. hip landmarks",
        sdVal: "12.3 px", sdPct: 12.3, sdSub: "Side upper body (side legs: 10.0 px)",
        hdVal: "3.75 mm", hdPct: 31.3, hdSub: "All 10 fingertips: 2.31 mm median",
        rrVal: "11.8 px", rrPct: 11.8, rrSub: "Rear legs fitted (NOT held out)", rrWarn: false,
      },
    };

    const buttons = Array.from(document.querySelectorAll("#m3-tabs .tab-btn"));
    const setBar = (id, pct) => {
      const el = document.getElementById(id);
      if (el) el.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + "%";
    };

    function select(mode) {
      const m = MODES[mode];
      if (!m) return;
      buttons.forEach(b => b.classList.toggle("is-active", b.dataset.mode === mode));
      setHTML("m3-readout", m.readout);
      setHTML("m3-note", m.note);
      setHTML("m3-oh-val", m.ohVal); setBar("m3-oh-bar", m.ohPct); setHTML("m3-oh-sub", m.ohSub);
      setHTML("m3-sd-val", m.sdVal); setBar("m3-sd-bar", m.sdPct); setHTML("m3-sd-sub", m.sdSub);
      setHTML("m3-hd-val", m.hdVal); setBar("m3-hd-bar", m.hdPct); setHTML("m3-hd-sub", m.hdSub);
      setHTML("m3-rr-val", m.rrVal); setBar("m3-rr-bar", m.rrPct); setHTML("m3-rr-sub", m.rrSub);
      const rrCard = document.getElementById("m3-rr-card");
      if (rrCard) rrCard.classList.toggle("is-warn", m.rrWarn);
    }

    buttons.forEach(b => b.addEventListener("click", () => select(b.dataset.mode)));
    select("ortho");
  }

  // ========================================================================
  // STEP 4.1 — Real 240-Sample Artist A PIP Smoothing Canvas (Zero Faking)
  // ========================================================================
  function initSmoothingCanvas() {
    const canvas = document.getElementById("spark-canvas");
    if (!canvas) return;

    fetch("data/pip_smoothing_trace.json")
      .then(r => r.json())
      .then(data => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const W = Math.max(320, Math.round(rect.width || 680));
        const H = 196;
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        const ctx = canvas.getContext("2d");
        ctx.scale(dpr, dpr);

        const padL = 56, padR = 14, padT = 14, padB = 26;
        const pw = W - padL - padR;
        const ph = H - padT - padB;
        const yLim = 6000; // Shared physical scale (rad/s^2); 12 spikes exceed ±6000 (peak 22,512)
        const n = data.t_s.length;
        const t0 = data.t_s[0];
        const t1 = data.t_s[n - 1];
        const mapX = t => padL + ((t - t0) / (t1 - t0)) * pw;
        const mapY = y => padT + ph * 0.5 - (Math.max(-yLim, Math.min(yLim, y)) / yLim) * (ph * 0.5);

        ctx.clearRect(0, 0, W, H);

        // Subtle horizontal grid & ticks
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        [-6000, -3000, 0, 3000, 6000].forEach(val => {
          const yy = mapY(val);
          ctx.beginPath();
          ctx.moveTo(padL, yy);
          ctx.lineTo(W - padR, yy);
          ctx.strokeStyle = val === 0 ? "rgba(27,26,41,0.28)" : "rgba(27,26,41,0.09)";
          ctx.lineWidth = val === 0 ? 1 : 0.8;
          ctx.stroke();
          ctx.fillStyle = INK.ink3;
          const lbl = val === 0 ? "0" : (val > 0 ? `+${val / 1000}k` : `${val / 1000}k`);
          ctx.fillText(lbl, padL - 8, yy);
        });

        // X-axis time ticks
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        [2.0, 2.5, 3.0, 3.5, 4.0].forEach(tv => {
          const xx = mapX(Math.min(t1, Math.max(t0, tv)));
          ctx.fillStyle = INK.ink3;
          ctx.fillText(`${tv.toFixed(1)} s`, xx, H - padB + 8);
        });

        // Plot raw finite-difference trace (clipped spikes marked honestly with dots)
        ctx.beginPath();
        data.dd_raw.forEach((y, i) => {
          const xx = mapX(data.t_s[i]);
          const yy = mapY(y);
          if (i === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        });
        ctx.strokeStyle = "rgba(191,30,46,0.52)";
        ctx.lineWidth = 1.15;
        ctx.stroke();

        // Mark spikes exceeding ±6,000 rad/s^2 honestly
        ctx.fillStyle = INK.crimson;
        let clipped = 0;
        data.dd_raw.forEach((y, i) => {
          if (Math.abs(y) > yLim) {
            clipped += 1;
            const xx = mapX(data.t_s[i]);
            const yy = mapY(y);
            ctx.beginPath();
            ctx.arc(xx, yy, 2.4, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Plot real cubic Savitzky-Golay trace on the EXACT same vertical scale
        ctx.beginPath();
        data.dd_sg.forEach((y, i) => {
          const xx = mapX(data.t_s[i]);
          const yy = mapY(y);
          if (i === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        });
        ctx.strokeStyle = INK.teal;
        ctx.lineWidth = 2.0;
        ctx.stroke();

        setHTML("spark-foot", `Real 240-sample 120 Hz recording (Artist A, 2.0–4.0 s window). Vertical axis shows ${tex("\\pm 6{,}000\\;\\text{rad/s}^2")}; ${clipped} raw finite-difference spikes exceed the display cap (marked by crimson dots, peak ${tex("22{,}512\\;\\text{rad/s}^2")}). Cubic Savitzky–Golay peaks at ${tex("540\\;\\text{rad/s}^2")} on the identical scale.`);
      })
      .catch(err => console.error("Failed to load PIP trace:", err));
  }

  // ========================================================================
  // FIG. M4 — Worked Single-Strike Calculator (Shared Physical Bar Scales)
  // ========================================================================
  function initFigM4() {
    const slider = document.getElementById("m4-slider");
    const presets = Array.from(document.querySelectorAll("#m4-presets .quiet-link-btn"));
    const setBar = (id, pct) => {
      const el = document.getElementById(id);
      if (el) el.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + "%";
    };

    const ELB_MAX = 3.20; // Shared physical scale (N·m) covering max +30% values
    const PIP_MAX = 90.0; // Shared physical scale (mN·m) covering max +30% values

    function update(pct) {
      const scale = 1 + pct / 100;
      const fKey = 1.72 * scale;
      const elbLhs = 3.029;
      const elbKey = 1.183 * scale;
      const elbSol = elbLhs - elbKey;
      const pipLhs = 15.7;
      const pipKey = -53.5 * scale;
      const pipSol = pipLhs - pipKey;
      const pipShare = (Math.abs(pipKey) / Math.abs(pipSol)) * 100;

      setHTML("m4-readout", `Key 72 ${tex("F_{\\mathrm{key},z} = " + fKey.toFixed(2) + "\\;\\text{N}")} (${pct >= 0 ? "+" : ""}${pct}% all active keys)`);
      setHTML("m4-elb-key", `+${elbKey.toFixed(2)} N·m`);
      setHTML("m4-elb-sol", `+${elbSol.toFixed(2)} N·m`);
      setBar("m4-elb-bar-lhs", (elbLhs / ELB_MAX) * 100);
      setBar("m4-elb-bar-key", (elbKey / ELB_MAX) * 100);
      setBar("m4-elb-bar-sol", (elbSol / ELB_MAX) * 100);
      setHTML("m4-elb-num-lhs", `${elbLhs.toFixed(2)} N·m`);
      setHTML("m4-elb-num-key", `${elbKey.toFixed(2)} N·m`);
      setHTML("m4-elb-num-sol", `${elbSol.toFixed(2)} N·m`);

      setHTML("m4-pip-key", `${pipKey.toFixed(1)} mN·m`);
      setHTML("m4-pip-sol", `+${pipSol.toFixed(1)} mN·m`);
      setBar("m4-pip-bar-lhs", (pipLhs / PIP_MAX) * 100);
      setBar("m4-pip-bar-key", (Math.abs(pipKey) / PIP_MAX) * 100);
      setBar("m4-pip-bar-sol", (pipSol / PIP_MAX) * 100);
      setHTML("m4-pip-num-lhs", `${pipLhs.toFixed(1)} mN·m`);
      setHTML("m4-pip-num-key", `${Math.abs(pipKey).toFixed(1)} mN·m`);
      setHTML("m4-pip-num-sol", `${pipSol.toFixed(1)} mN·m`);
      setHTML("m4-pip-note", `Upward key push tends to extend/open the PIP hinge (${pipKey.toFixed(1)} mN·m), supplying ${pipShare.toFixed(1)}% of the net active torque flexors must produce.`);
      if (slider) slider.value = String(pct);
    }

    if (slider) {
      slider.addEventListener("input", () => update(parseInt(slider.value, 10)));
    }
    presets.forEach(btn => {
      btn.addEventListener("click", () => update(parseInt(btn.dataset.pct, 10)));
    });
    update(0);
  }

  // ========================================================================
  // FIG. M5 — Paused-by-default Blind Verification Videos
  // ========================================================================
  function initFigM5() {
    [
      { vid: "m5-vid-1", btn: "m5-btn-1", lbl: "Play 416-muscle twin" },
      { vid: "m5-vid-2", btn: "m5-btn-2", lbl: "Play blind bench check" },
    ].forEach(({ vid, btn, lbl }) => {
      const v = document.getElementById(vid);
      const b = document.getElementById(btn);
      if (!v || !b) return;
      b.addEventListener("click", () => {
        if (v.paused) {
          v.play().catch(() => {});
          b.textContent = "Pause";
        } else {
          v.pause();
          b.textContent = lbl;
        }
      });
    });
  }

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
    initFigM1();
    initFigM2();
    initFigM3();
    initSmoothingCanvas();
    initFigM4();
    initFigM5();
    window.addEventListener("resize", initSmoothingCanvas);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 60));
  } else {
    setTimeout(boot, 60);
  }
})();
