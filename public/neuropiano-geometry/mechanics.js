/* ==========================================================================
   mechanics.js — Calm Editorial Interactivity for mechanics.html
   Reuses exact chrome + Amari-style interactive equation engine from story.js.
   ========================================================================== */

(function () {
  "use strict";

  const INK = {
    orange: "#6346cc",
    teal: "#0d7564",
    crimson: "#bf1e2e",
    ochre: "#b8760b",
    plum: "#5b3ec2",
  };

  // ========================================================================
  // CHROME: Frosted Header + Sticky Left TOC Rail (steps aside for breakouts)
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
        const vwMid = window.innerHeight * 0.45;
        const hitsBreakout = breakouts.some(fig => {
          const r = fig.getBoundingClientRect();
          return r.top < vwMid + 160 && r.bottom > vwMid - 160;
        });
        const tooNarrow = window.innerWidth < 1340;
        rail.classList.toggle("is-stepped-aside", y < 260 || hitsBreakout || tooNarrow);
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

    window.addEventListener("resize", () => redrawers.forEach(r => r.redraw()));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") redrawers.forEach(r => r.clear());
    });
  }

  // ========================================================================
  // FIG. M1 — Interactive 3-Stage Control-Volume Ladder
  // ========================================================================
  function initFigM1() {
    const DATA = {
      "1": {
        readout: "Stage 1 of 3 · Isolated hand / finger",
        kicker: "Stage 1 · Moving-wrist cut",
        title: "One isolated finger leaves the arm hidden",
        summary: "Cutting right at the wrist traps every upstream push inside an unmeasured 6D wrist wrench (combined 3D force and torque). You can tell how hard the finger curled, never whether the elbow or trunk drove it.",
        inside: "3 index-finger hinges (or isolated hand)",
        unknown: "Wrist wrench w_wrist ∈ ℝ⁶ (unmeasured) + key force F_key",
        solved: "Active tendon torques only if wrist wrench is supplied externally",
        closure: "Not closed without external wrist force sensor",
      },
      "2": {
        readout: "Stage 2 of 3 · 66-DoF upper body (cohort workhorse)",
        kicker: "Stage 2 · Cohort workhorse (N = 110)",
        title: "Moving the cut to the bench absorbs the wrist",
        summary: "Expanding the boundary across both wrists, elbows, shoulders, spine, and neck turns w_wrist into solved internal torques. Only the bench support wrench and fingertip key contacts cross the dashed boundary.",
        inside: "6 pelvis root + 60 internal hinges (90 bodies, 37 linear couplings eliminated)",
        unknown: "Key contact proxy F_key (bench w_seat solved directly by top 6 rows)",
        solved: "60 internal joint torques τ_int + blind bench sway w_seat",
        closure: "2.9 × 10⁻⁹ – 3.7 × 10⁻⁸ across real 120 Hz takes",
      },
      "3": {
        readout: "Stage 3 of 3 · 80-DoF whole body + legs",
        kicker: "Stage 3 · Full head-to-sneakers extension",
        title: "External cuts exist only at keys, bench, and floor",
        summary: "Adding both legs introduces 14 degree-4 knee and kneecap-sliding couplings (making the nullspace basis pose-dependent). Every major joint in the seated pianist now sits inside one energy-conserving body.",
        inside: "6 pelvis root + 74 internal hinges (104 bodies, 51 couplings eliminated)",
        unknown: "Key force F_key + floor/pedal contact forces F_foot",
        solved: "74 internal joint torques τ_int⁽⁸⁰⁾ + blind bench sway",
        closure: "2.56 × 10⁻¹⁰ on real 120 Hz Artist A trajectory",
      },
    };

    const buttons = Array.from(document.querySelectorAll("#m1-tabs .tab-btn"));
    const layers = {
      "1": document.getElementById("m1-layer-1"),
      "2": document.getElementById("m1-layer-2"),
      "3": document.getElementById("m1-layer-3"),
    };
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    function select(step) {
      const d = DATA[step];
      if (!d) return;
      buttons.forEach(b => b.classList.toggle("is-active", b.dataset.step === step));
      Object.keys(layers).forEach(k => {
        if (layers[k]) layers[k].classList.toggle("is-active", k === step);
      });
      setTxt("m1-readout", d.readout);
      setTxt("m1-kicker", d.kicker);
      setTxt("m1-title", d.title);
      setTxt("m1-summary", d.summary);
      setTxt("m1-inside", d.inside);
      setTxt("m1-unknown", d.unknown);
      setTxt("m1-solved", d.solved);
      setTxt("m1-closure", d.closure);
    }

    buttons.forEach(b => b.addEventListener("click", () => select(b.dataset.step)));
    select("2");
  }

  // ========================================================================
  // FIG. M2 — Interactive 4x4 Block Explorer of M(q)
  // ========================================================================
  function initFigM2() {
    const INFO = {
      seat: {
        kicker: "Diagonal block · Pelvis floating root (6×6)",
        title: "Whole-body mass & seat inertia (M_seat)",
        desc: "Captures total upper-body translational mass (in kg) and seated pelvis rotational inertia (in kg·m²). Because no muscles act directly on empty space, the top 6 rows of Newton–Euler dynamics solve the blind bench support wrench directly.",
        s1l: "Upper-body tree", s1v: "44.0 kg", s1s: "Artist A shape prior",
        s2l: "Full eigenvalue max", s2v: "55.3 SI", s2s: "Unit-mixed spectrum",
        s3l: "Symmetry error", s3v: "1.4 × 10⁻¹⁷", s3s: "Float64 exactness",
        s4l: "Condition span", s4v: "1.22 × 10⁹", s4s: "~9.1 decades (SI units)",
      },
      torso: {
        kicker: "Diagonal block · Spine & neck",
        title: "Torso kinetic energy share (s_tor)",
        desc: "Multiplying this block by trunk angular speeds gives the torso's share of total kinetic energy T = ½ q̇ᵀ M(q) q̇. Broad sweeping trunk motion dominates total body energy even when fingertips barely differ.",
        s1l: "Artist A vs B", s1v: "393 vs 1,553 mJ", s1s: "Matched Key 48 strikes",
        s2l: "Pelvis sway", s2v: "4.2 vs 18.5 cm", s2s: "4.4× wider for Artist B",
        s3l: "Constraint count", s3v: "37 linear", s3s: "Spine & shoulder couplings",
        s4l: "Constraint residual", s4v: "0.0", s4s: "Exact nullspace elimination",
      },
      uarm: {
        kicker: "Diagonal block · Shoulder & elbow",
        title: "Elbow & upper-arm inertia (M_elb)",
        desc: "Artist A's elbow rotational diagonal entry is 0.0633 kg·m²—nearly thirty thousand times larger than the index finger's middle hinge. Body-shape personalization shifts forearm rotational inertia by +18.2% between Artist C (44.8 kg·cm²) and Artist B (52.9 kg·cm²).",
        s1l: "M_elb (Artist A)", s1v: "6.33 × 10⁻²", s1s: "kg·m²",
        s2l: "M_elb / M_pip", s2v: "29,776×", s2s: "~4.5 decades (dimensionless)",
        s3l: "Forearm I (C→B)", s3v: "+18.2%", s3s: "44.8 → 52.9 kg·cm²",
        s4l: "Forearm I (A)", s4v: "50.1 kg·cm²", s4s: "168.9 cm anchor pianist",
      },
      whip: {
        kicker: "Off-diagonal coupling · Arm ↔ Finger",
        title: "Elbow–PIP whip coupling (ρ_coup = 9.46×)",
        desc: "The single most revealing off-diagonal entry in M(q): accelerating the elbow physically whips the middle finger hinge through inertial coupling. This asymmetric ratio |M_elb,pip| / M_pip = 9.46× shows why proximal arm motion can substitute for isolated finger curl—unlike the symmetric correlation (0.055).",
        s1l: "|M_elb,pip|", s1v: "2.01 × 10⁻⁵", s1s: "kg·m² (Artist A)",
        s2l: "M_pip", s2v: "2.13 × 10⁻⁶", s2s: "kg·m² (Artist A)",
        s3l: "Whip ratio ρ_coup", s3v: "9.46×", s3s: "|M_elb,pip| / M_pip",
        s4l: "Sym. correlation", s4v: "0.055", s4s: "Distinct from whip ratio",
      },
      hand: {
        kicker: "Diagonal block · Wrist & 10 digits",
        title: "Tiny finger inertia & felt mass (M_hand)",
        desc: "Replacing solver-stability floor inertias (10⁻⁴ kg·m², a 10–60× overestimate) with pixel-verified phalanx volumes puts Artist A's index PIP diagonal at 2.13 × 10⁻⁶ kg·m² (Artist C's 781-slice silhouette check brackets [3.05, 3.84] × 10⁻⁶ kg·m²). The inverse pullback yields fingertip felt mass m_eng.",
        s1l: "M_pip (Artist A)", s1v: "2.13 × 10⁻⁶", s1s: "kg·m² (compiled model)",
        s2l: "M₂₂ (Artist C)", s2v: "3.05–3.84 μ", s2s: "kg·m² (781 pixel slices)",
        s3l: "Middle width", s3v: "16.61 mm", s3s: "vs. 16.66 mm mesh",
        s4l: "Distal width", s4v: "13.66 mm", s4s: "vs. 14.33 mm mesh",
      },
    };

    const cells = Array.from(document.querySelectorAll(".m2-cell[data-block]"));
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };

    function select(key) {
      const d = INFO[key];
      if (!d) return;
      cells.forEach(c => c.classList.toggle("is-selected", c.dataset.block === key));
      setTxt("m2-kicker", d.kicker);
      setTxt("m2-title", d.title);
      setTxt("m2-desc", d.desc);
      setTxt("m2-s1l", d.s1l); setTxt("m2-s1v", d.s1v); setTxt("m2-s1s", d.s1s);
      setTxt("m2-s2l", d.s2l); setTxt("m2-s2v", d.s2v); setTxt("m2-s2s", d.s2s);
      setTxt("m2-s3l", d.s3l); setTxt("m2-s3v", d.s3v); setTxt("m2-s3s", d.s3s);
      setTxt("m2-s4l", d.s4l); setTxt("m2-s4v", d.s4v); setTxt("m2-s4s", d.s4s);
    }

    cells.forEach(c => c.addEventListener("click", () => select(c.dataset.block)));
    select("whip");
  }

  // ========================================================================
  // FIG. M3 — Drop-a-Sensor Ablation Bars
  // ========================================================================
  function initFigM3() {
    const MODES = {
      depth: {
        readout: "Depth + 8-cam hands only · 66-DoF",
        note: "Without orthogonal 2D body views, occluded forearms drift 50–73 px forward toward the piano—pulling overhead body error to 54.7 px and hand landmarks to 10.6 mm.",
        ohVal: "54.7 px", ohPct: 92, ohSub: "Overhead RGB (~8.2 cm at 1.5 mm/px)",
        sdVal: "18.5 px", sdPct: 74, sdSub: "Side RGB (~3.7 cm at 2.0 mm/px)",
        hdVal: "10.6 mm", hdPct: 88, hdSub: "42 3D hand landmarks (median)",
        rrVal: "30.0 px", rrPct: 33, rrSub: "Rear-left upper body (held out)", rrWarn: false,
      },
      ortho: {
        readout: "+ Overhead & Side 2D views · 66-DoF",
        note: "Fusing calibrated overhead + side 2D keypoints cuts overhead error 3.9× (head 3.7 px, right elbow 9.7 px) and locks all 10 fingertips to 2.14 mm. Honest boundary: completely held-out rear-left upper body degrades to 91.5 px (49.5 px in the ablation split).",
        ohVal: "14.0 px", ohPct: 24, ohSub: "3.9× tighter (~2.1 cm; head 3.7 px)",
        sdVal: "10.8 px", sdPct: 43, sdSub: "Side RGB (~2.2 cm at 2.0 mm/px)",
        hdVal: "3.58 mm", hdPct: 30, hdSub: "All 10 fingertips: 2.14 mm median",
        rrVal: "91.5 px", rrPct: 98, rrSub: "Held-out rear check (not fitted)", rrWarn: true,
      },
      wb80: {
        readout: "80-DoF + fitted rear-left legs",
        note: "Fitting the calibrated rear-left camera directly in 80-DoF pins both legs from hips to sneakers (11.8 px rear legs; heel_r 2.6 px side, heel_l 12.4 px rear) while holding fingertips at 2.31 mm and achieving 2.56 × 10⁻¹⁰ power closure.",
        ohVal: "19.6 px", ohPct: 33, ohSub: "Overhead incl. hip landmarks",
        sdVal: "12.3 px", sdPct: 49, sdSub: "Side upper body (m1 legs: 10.0 px)",
        hdVal: "3.75 mm", hdPct: 31, hdSub: "All 10 fingertips: 2.31 mm median",
        rrVal: "11.8 px", rrPct: 16, rrSub: "Rear legs fitted (NOT held out)", rrWarn: false,
      },
    };

    const buttons = Array.from(document.querySelectorAll("#m3-tabs .tab-btn"));
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const setBar = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = pct + "%"; };

    function select(mode) {
      const m = MODES[mode];
      if (!m) return;
      buttons.forEach(b => b.classList.toggle("is-active", b.dataset.mode === mode));
      setTxt("m3-readout", m.readout);
      setTxt("m3-note", m.note);
      setTxt("m3-oh-val", m.ohVal); setBar("m3-oh-bar", m.ohPct); setTxt("m3-oh-sub", m.ohSub);
      setTxt("m3-sd-val", m.sdVal); setBar("m3-sd-bar", m.sdPct); setTxt("m3-sd-sub", m.sdSub);
      setTxt("m3-hd-val", m.hdVal); setBar("m3-hd-bar", m.hdPct); setTxt("m3-hd-sub", m.hdSub);
      setTxt("m3-rr-val", m.rrVal); setBar("m3-rr-bar", m.rrPct); setTxt("m3-rr-sub", m.rrSub);
      const rrCard = document.getElementById("m3-rr-card");
      if (rrCard) rrCard.classList.toggle("is-warn", m.rrWarn);
    }

    buttons.forEach(b => b.addEventListener("click", () => select(b.dataset.mode)));
    select("ortho");
  }

  // ========================================================================
  // FIG. M4 — Worked Single-Strike Calculator (±30% F_key,z slider)
  // ========================================================================
  function initFigM4() {
    const slider = document.getElementById("m4-slider");
    const presets = Array.from(document.querySelectorAll("#m4-presets .quiet-link-btn"));
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const setBar = (id, pct) => { const el = document.getElementById(id); if (el) el.style.width = Math.max(0, Math.min(100, pct)) + "%"; };

    function update(pct) {
      const scale = 1 + pct / 100;
      const fKey = 1.72 * scale;
      // Right elbow (N·m): lhs = +3.029, key = +1.183 * scale
      const elbLhs = 3.029;
      const elbKey = 1.183 * scale;
      const elbSol = elbLhs - elbKey;
      // Index PIP (mN·m): lhs = +15.7, key = -53.5 * scale
      const pipLhs = 15.7;
      const pipKey = -53.5 * scale;
      const pipSol = pipLhs - pipKey;
      const pipShare = (Math.abs(pipKey) / Math.abs(pipSol)) * 100;

      setTxt("m4-readout", `F_key,z = ${fKey.toFixed(2)} N (${pct >= 0 ? "+" : ""}${pct}%)`);
      setTxt("m4-elb-key", `+${elbKey.toFixed(2)} N·m`);
      setTxt("m4-elb-sol", `+${elbSol.toFixed(2)} N·m`);
      setBar("m4-elb-bar-key", (elbKey / elbLhs) * 100);
      setTxt("m4-elb-pct-key", `${((elbKey / elbSol) * 100).toFixed(0)}%`);

      setTxt("m4-pip-key", `${pipKey.toFixed(1)} mN·m`);
      setTxt("m4-pip-sol", `+${pipSol.toFixed(1)} mN·m`);
      setBar("m4-pip-bar-lhs", (pipLhs / 86.0) * 100);
      setBar("m4-pip-bar-key", (Math.abs(pipKey) / 86.0) * 100);
      setTxt("m4-pip-share", `${pipShare.toFixed(1)}%`);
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
    initFigM4();
    initFigM5();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(boot, 50));
  } else {
    setTimeout(boot, 50);
  }
})();
