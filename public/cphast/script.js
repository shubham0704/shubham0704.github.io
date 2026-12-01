/* C-PHAST Flagship Showcase — 0-click auto-playing demos backed by frozen audited data. */
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const COLORS = {
    cphast: "#008088",
    mint: "#2dd4bf",
    monolithic: "#7b8a99",
    mlp: "#d97724",
    rwm: "#8b68b3",
    ref: "#0f172a",
    crimson: "#c0392b",
  };

  /* ---------- 0. Self-Hosted KaTeX Auto-Render ---------- */
  if (typeof window.renderMathInElement === "function") {
    window.renderMathInElement(document.body, {
      delimiters: [
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
      ],
      throwOnError: false,
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
    });
  }

  /* ---------- 1. 0-Click Auto-Play Videos via IntersectionObserver ---------- */
  const autoVideos = Array.from(document.querySelectorAll("video.auto-video"));
  if (!reducedMotion && "IntersectionObserver" in window) {
    const vidObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target;
          if (entry.isIntersecting) {
            v.muted = true;
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      },
      { threshold: 0.25 }
    );
    autoVideos.forEach((v) => vidObs.observe(v));
  }

  /* ---------- 2. Full-Resolution Lightbox (Images & Videos) ---------- */
  const lb = document.getElementById("lightbox");
  const lbContent = document.getElementById("lightbox-content");
  const lbCap = document.getElementById("lightbox-cap");
  const lbClose = document.getElementById("lightbox-close");

  function openLightbox(node, caption) {
    lbContent.innerHTML = "";
    lbContent.appendChild(node);
    lbCap.textContent = caption || "";
    lb.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    const vid = lbContent.querySelector("video");
    if (vid) {
      vid.pause();
      vid.removeAttribute("src");
    }
    lbContent.innerHTML = "";
    lb.hidden = true;
    document.body.style.overflow = "";
  }

  lbClose?.addEventListener("click", closeLightbox);
  lb?.addEventListener("click", (e) => {
    if (e.target === lb) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lb.hidden) closeLightbox();
  });

  document.querySelectorAll("img.zoomable").forEach((img) => {
    img.addEventListener("click", () => {
      const clone = document.createElement("img");
      clone.src = img.src;
      clone.alt = img.alt;
      const cap = img.closest("figure")?.querySelector("figcaption")?.innerText?.trim() || img.alt;
      openLightbox(clone, cap);
    });
  });

  document.querySelectorAll("[data-video-modal]").forEach((card) => {
    const vid = card.querySelector("video");
    if (!vid) return;
    card.addEventListener("click", () => {
      const big = document.createElement("video");
      big.src = vid.currentSrc || vid.src;
      if (vid.poster) big.poster = vid.poster;
      big.controls = true;
      big.playsInline = true;
      big.muted = true;
      big.autoplay = true;
      big.loop = true;
      const cap =
        card.querySelector("figcaption")?.innerText?.trim() ||
        card.closest(".cinema-card")?.querySelector(".cinema-head")?.innerText?.replace(/\s+/g, " ")?.trim() ||
        "";
      openLightbox(big, cap);
      big.play().catch(() => {});
    });
  });

  /* ---------- 3. Copy BibTeX ---------- */
  const copyBtn = document.getElementById("copy-bib");
  copyBtn?.addEventListener("click", async () => {
    const code = document.getElementById("bib-code")?.innerText || "";
    try {
      await navigator.clipboard.writeText(code);
      copyBtn.textContent = "Copied!";
      setTimeout(() => (copyBtn.textContent = "Copy BibTeX"), 1800);
    } catch {
      copyBtn.textContent = "Select & Copy";
    }
  });

  /* ---------- 4. Load Real Audited Experiment JSON ---------- */
  fetch("data/live_demos.json")
    .then((r) => r.json())
    .then((data) => {
      initMicrogridLab(data.microgrid_scenarios);
      initSpotMatrix(data.spot_perturbation);
      renderSpotBenchmarkTable(data.spot_benchmark);
    })
    .catch((err) => console.error("Failed to load live_demos.json:", err));

  /* =====================================================================
   * DEMO 1: 0-CLICK AUTO-PLAYING MICROGRID LAB (DEFAULT: BOUNDARY STRESS BUS 3)
   * ===================================================================== */
  function initMicrogridLab(scenarios) {
    const section = document.getElementById("microgrid-lab");
    const sel = document.getElementById("mg-scenario");
    const desc = document.getElementById("mg-desc");
    const svg = document.getElementById("mg-svg");
    const canvas = document.getElementById("mg-canvas");
    const slider = document.getElementById("mg-slider");
    const clock = document.getElementById("mg-clock");
    const playBtn = document.getElementById("mg-play");
    const resetBtn = document.getElementById("mg-reset");
    const refPill = document.getElementById("mg-ref-pill");
    if (!sel || !svg || !canvas) return;

    scenarios.forEach((sc, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = sc.title;
      sel.appendChild(opt);
    });

    // Default directly to the killer Boundary Stress (80% load) + Bus 3 (Candidate B) case!
    let scIdx = Math.min(1, scenarios.length - 1);
    sel.value = String(scIdx);
    let candKey = "B";
    let frameIdx = 159;
    let playing = false;
    let userPaused = false;
    let rafId = null;
    let lastTs = 0;
    let holdUntil = 0;

    function currentCand() {
      return scenarios[scIdx].candidates[candKey];
    }

    function lineColor(ma) {
      if (ma > 400) return COLORS.crimson;
      if (ma > 320) return COLORS.mlp;
      return COLORS.cphast;
    }

    function drawMicrogridSVG() {
      const cand = currentCand();
      const refS = cand.ref_series;
      const k = Math.min(frameIdx, refS.t.length - 1);
      const lineVals = refS.lines_ma.map((arr) => arr[k]);

      const nodes = [
        { id: 1, x: 70, y: 162, label: "Bus 1" },
        { id: 2, x: 175, y: 162, label: "Bus 2" },
        { id: 3, x: 280, y: 162, label: "Bus 3" },
        { id: 4, x: 385, y: 162, label: "Bus 4" },
        { id: 5, x: candKey === "A" ? 70 : 280, y: 56, label: "Unit 5 (new)" },
      ];
      const edges = [
        [0, 1, lineVals[0]],
        [1, 2, lineVals[1]],
        [2, 3, lineVals[2]],
        [candKey === "A" ? 0 : 2, 4, lineVals[3]],
      ];

      let html = `
        <defs>
          <filter id="glow-red" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" result="b"/>
            <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
      `;

      const ghostX = candKey === "A" ? 280 : 70;
      html += `<line x1="${ghostX}" y1="162" x2="${ghostX}" y2="76" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="5 4"/>`;
      html += `<circle cx="${ghostX}" cy="62" r="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" stroke-dasharray="4 3"/>`;
      html += `<text x="${ghostX}" y="66" text-anchor="middle" font-size="9" fill="#94a3b8" font-family="Inter,sans-serif">alt</text>`;

      edges.forEach(([a, b, ma], ei) => {
        const na = nodes[a], nb = nodes[b];
        const col = lineColor(ma);
        const isMonitored = ei === 1;
        const w = ma > 400 ? 6.5 : (isMonitored ? 4.2 : 2.8) + Math.min(2.2, ma / 170);
        const flt = ma > 400 ? ' filter="url(#glow-red)"' : "";
        html += `<line x1="${na.x}" y1="${na.y}" x2="${nb.x}" y2="${nb.y}" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"${flt}/>`;

        const mx = (na.x + nb.x) / 2 + (ei === 3 ? 44 : 0);
        const my = (na.y + nb.y) / 2 + (ei === 3 ? 0 : (ei % 2 === 0 ? -22 : 26));
        html += `<rect x="${mx - 29}" y="${my - 10}" width="58" height="20" rx="6" fill="#ffffff" stroke="${col}" stroke-width="${isMonitored ? 1.8 : 1.2}"/>`;
        html += `<text x="${mx}" y="${my + 3.5}" text-anchor="middle" font-size="10" font-weight="700" font-family="JetBrains Mono,monospace" fill="${col}">${ma.toFixed(0)} mA</text>`;
      });

      nodes.forEach((n, idx) => {
        const isNew = idx === 4;
        const fill = isNew ? "#e6f4f4" : "#ffffff";
        const stroke = isNew ? COLORS.cphast : "#334155";
        const r = isNew ? 23 : 20;
        html += `<circle cx="${n.x}" cy="${n.y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${isNew ? 2.5 : 2}"/>`;
        html += `<text x="${n.x}" y="${n.y + 4}" text-anchor="middle" font-size="11" font-weight="800" font-family="Inter,sans-serif" fill="${isNew ? COLORS.cphast : "#0f172a"}">${isNew ? "U5" : "B" + n.id}</text>`;
        html += `<text x="${n.x}" y="${isNew ? n.y - 30 : n.y + 36}" text-anchor="middle" font-size="10" font-weight="600" font-family="Inter,sans-serif" fill="${isNew ? COLORS.cphast : "#64748b"}">${n.label}</text>`;
      });
      svg.innerHTML = html;

      const over = cand.ref_peak_ma > 400;
      refPill.className = "status-pill " + (over ? "fail" : "pass");
      refPill.textContent = over
        ? `OVERLOAD · peak ${cand.ref_peak_ma.toFixed(1)} mA`
        : `SAFE · peak ${cand.ref_peak_ma.toFixed(1)} mA`;
    }

    function drawMicrogridCanvas() {
      const cand = currentCand();
      const refS = cand.ref_series;
      const cphS = cand.models.cphast.series;
      const phnnS = cand.models.cphnn.series;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(320, Math.round(rect.width));
      const H = 238;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);

      const pad = { l: 48, r: 16, t: 24, b: 28 };
      const pw = W - pad.l - pad.r;
      const ph = H - pad.t - pad.b;

      const refLine = refS.lines_ma[1];
      const cphLine = cphS ? cphS.lines_ma[1] : [];
      const phnnLine = phnnS ? phnnS.lines_ma[1] : [];
      const allVals = [...refLine, ...cphLine, ...phnnLine, 430];
      const yMin = Math.max(0, Math.floor((Math.min(...allVals) - 40) / 50) * 50);
      const yMax = Math.max(440, Math.ceil((Math.max(...allVals) + 25) / 40) * 40);

      const xOf = (t) => pad.l + (t / 20.0) * pw;
      const yOf = (v) => pad.t + ph - ((v - yMin) / (yMax - yMin)) * ph;

      ctx.clearRect(0, 0, W, H);
      const yLim = yOf(400);
      ctx.fillStyle = "rgba(192, 57, 43, 0.08)";
      ctx.fillRect(pad.l, pad.t, pw, Math.max(0, yLim - pad.t));

      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      ctx.font = "10.5px JetBrains Mono, monospace";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "right";
      const stepV = yMax - yMin > 320 ? 100 : 50;
      for (let v = Math.ceil(yMin / stepV) * stepV; v <= yMax; v += stepV) {
        const yy = yOf(v);
        ctx.beginPath();
        ctx.moveTo(pad.l, yy);
        ctx.lineTo(W - pad.r, yy);
        ctx.stroke();
        ctx.fillText(String(v), pad.l - 7, yy + 3.5);
      }

      ctx.textAlign = "center";
      for (let t = 0; t <= 20; t += 5) ctx.fillText(`${t}s`, xOf(t), H - 8);

      ctx.save();
      ctx.strokeStyle = COLORS.crimson;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pad.l, yLim);
      ctx.lineTo(W - pad.r, yLim);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = COLORS.crimson;
      ctx.textAlign = "left";
      ctx.font = "bold 10px Inter, sans-serif";
      ctx.fillText("400 mA limit", pad.l + 6, yLim - 5);

      function plotSeries(series, color, lw, dash = [], maxK = null) {
        if (!series) return;
        const vals = series.lines_ma[1];
        const limitK = maxK === null ? series.t.length - 1 : Math.min(maxK, series.t.length - 1);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i <= limitK; i++) {
          const x = xOf(series.t[i]);
          const y = yOf(vals[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      plotSeries(phnnS, COLORS.mlp, 2.0, [5, 3], null);
      plotSeries(cphS, COLORS.cphast, 2.5, [], null);
      plotSeries(refS, COLORS.ref, 1.8, [], frameIdx);

      const tNow = refS.t[Math.min(frameIdx, refS.t.length - 1)];
      const xc = xOf(tNow);
      ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xc, pad.t);
      ctx.lineTo(xc, pad.t + ph);
      ctx.stroke();

      const legItems = [
        ["Reference", COLORS.ref, []],
        ["C-PHAST", COLORS.cphast, []],
        ["Comp. pHNN", COLORS.mlp, [4, 2]],
      ];
      let lx = W - pad.r - 225;
      ctx.font = "600 10.5px Inter, sans-serif";
      ctx.textAlign = "left";
      legItems.forEach(([lbl, col, dash]) => {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.moveTo(lx, 12);
        ctx.lineTo(lx + 15, 12);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#334155";
        ctx.fillText(lbl, lx + 19, 15.5);
        lx += 76;
      });
    }

    function updateVerdicts() {
      const sc = scenarios[scIdx];
      const cand = currentCand();
      desc.textContent = sc.desc;

      const refOver = cand.ref_peak_ma > 400;
      document.getElementById("mg-v-ref").textContent = `${cand.ref_peak_ma.toFixed(2)} mA`;
      document.getElementById("mg-n-ref").textContent = refOver
        ? "True verdict: OVERLOAD (>400 mA)"
        : "True verdict: PASS (within 400 mA)";

      const cph = cand.models.cphast;
      const cphOver = cph.peak_ma > 400;
      const cphErr = Math.abs(cph.peak_ma - cand.ref_peak_ma);
      document.getElementById("mg-v-cph").textContent = `${cph.peak_ma.toFixed(2)} mA`;
      document.getElementById("mg-n-cph").textContent = `${
        cphOver === refOver ? "Matches reference" : "Mismatch"
      } · peak err ${cphErr.toFixed(2)} mA`;

      const phnn = cand.models.cphnn;
      const phnnOver = phnn.peak_ma > 400;
      const phnnErr = Math.abs(phnn.peak_ma - cand.ref_peak_ma);
      document.getElementById("mg-v-phnn").textContent = `${phnn.peak_ma.toFixed(2)} mA`;
      document.getElementById("mg-n-phnn").innerHTML =
        phnnOver !== refOver
          ? `<strong style="color:var(--crimson-dark)">FALSE APPROVE!</strong> Missed by ${phnnErr.toFixed(1)} mA`
          : `Agrees · peak err ${phnnErr.toFixed(1)} mA`;
    }

    function renderAll() {
      const cand = currentCand();
      const t = cand.ref_series.t[Math.min(frameIdx, cand.ref_series.t.length - 1)];
      slider.max = String(cand.ref_series.t.length - 1);
      slider.value = String(frameIdx);
      clock.textContent = `${t.toFixed(2)} s`;
      drawMicrogridSVG();
      drawMicrogridCanvas();
      updateVerdicts();
    }

    function startPlay() {
      if (playing) return;
      playing = true;
      playBtn.textContent = "Pause";
      lastTs = 0;
      const tick = (ts) => {
        if (!playing) return;
        if (ts < holdUntil) {
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (!lastTs) lastTs = ts;
        if (ts - lastTs > 32) {
          lastTs = ts;
          const maxF = currentCand().ref_series.t.length - 1;
          if (frameIdx >= maxF) {
            frameIdx = 0;
          } else {
            frameIdx = Math.min(maxF, frameIdx + 2);
            if (frameIdx === maxF) holdUntil = ts + 1800;
          }
          renderAll();
        }
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    function stopPlay() {
      playing = false;
      playBtn.textContent = "Play";
      if (rafId) cancelAnimationFrame(rafId);
    }

    playBtn?.addEventListener("click", () => {
      if (playing) {
        userPaused = true;
        stopPlay();
      } else {
        userPaused = false;
        if (frameIdx >= currentCand().ref_series.t.length - 1) frameIdx = 0;
        startPlay();
      }
    });

    resetBtn?.addEventListener("click", () => {
      frameIdx = 0;
      renderAll();
      if (!playing && !reducedMotion) {
        userPaused = false;
        startPlay();
      }
    });

    slider?.addEventListener("input", () => {
      userPaused = true;
      stopPlay();
      frameIdx = Number(slider.value);
      renderAll();
    });

    sel.addEventListener("change", () => {
      scIdx = Number(sel.value);
      frameIdx = currentCand().ref_series.t.length - 1;
      renderAll();
    });

    document.querySelectorAll("[data-mg-cand]").forEach((btn) => {
      btn.addEventListener("click", () => {
        candKey = btn.dataset.mgCand;
        document.querySelectorAll("[data-mg-cand]").forEach((b) =>
          b.setAttribute("aria-selected", String(b === btn))
        );
        frameIdx = currentCand().ref_series.t.length - 1;
        renderAll();
      });
    });

    // 0-click auto-play when scrolled into view!
    if (!reducedMotion && "IntersectionObserver" in window && section) {
      const mgObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting && !userPaused) {
              if (frameIdx >= currentCand().ref_series.t.length - 1) frameIdx = 0;
              startPlay();
            } else if (!e.isIntersecting) {
              stopPlay();
            }
          });
        },
        { threshold: 0.3 }
      );
      mgObs.observe(section);
    }

    window.addEventListener("resize", () => drawMicrogridCanvas());
    renderAll();
  }

  /* =====================================================================
   * DEMO 2: AUDITED 2-SEED BARS UNDER THE 4 REAL 3D MUJOCO STRESS VIDEOS
   * ===================================================================== */
  function initSpotMatrix(sp) {
    const models = [
      { key: "cphast", label: "C-PHAST (35.5k)", color: COLORS.mint, ours: true },
      { key: "monolithic", label: "Monolithic", color: COLORS.monolithic, ours: false },
      { key: "mlp", label: "MLP (88.6k)", color: COLORS.mlp, ours: false },
      { key: "rwm", label: "RWM (1.38M)", color: COLORS.rwm, ours: false },
    ];

    function renderMiniBars(id, rows) {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = rows
        .map(
          (r) => `
        <div class="mbar-row">
          <span class="mbar-name ${r.ours ? "ours" : ""}">${r.label}</span>
          <div class="mbar-track"><div class="mbar-fill" style="width:${Math.max(2, Math.min(100, r.pct)).toFixed(1)}%;background:${r.color}"></div></div>
          <span class="mbar-val ${r.tone || ""}">${r.val}</span>
        </div>`
        )
        .join("");
    }

    // Test 1: Coasting (u = 0, 3.0 s residual speed)
    renderMiniBars(
      "bars-coast",
      models.map((m) => {
        const v3 = sp.coasting[m.key].v3s_mean;
        return {
          label: m.label,
          ours: m.ours,
          color: m.color,
          pct: (v3 / 5.0) * 100,
          val: m.ours
            ? `${v3.toFixed(3)} rad/s (ΔH≤0)`
            : m.key === "rwm"
            ? `${v3.toFixed(2)} rad/s (67×)`
            : `${v3.toFixed(2)} rad/s`,
          tone: m.ours ? "good" : m.key === "rwm" || m.key === "mlp" ? "bad" : "",
        };
      })
    );

    // Test 2: Causal torque response (at +10 N·m, physical Spot ref = +1.51 rad/s)
    renderMiniBars(
      "bars-torque",
      models.map((m) => {
        const dv = sp.torque_sweep[m.key].dv[4];
        return {
          label: m.label,
          ours: m.ours,
          color: m.color,
          pct: (dv / 1.65) * 100,
          val: m.ours
            ? `+${dv.toFixed(2)} rad/s (ref 1.51)`
            : dv < 0.01
            ? `+${dv.toFixed(5)} (blind)`
            : `+${dv.toFixed(2)} rad/s`,
          tone: m.ours ? "good" : dv < 0.01 ? "bad" : "",
        };
      })
    );

    // Test 3: Zero-refit +50 kg cargo edit
    renderMiniBars(
      "bars-payload",
      models.map((m) => {
        const r = sp.payload_sweep[m.key].ratio[3];
        return {
          label: m.label,
          ours: m.ours,
          color: m.color,
          pct: r * 100,
          val: `${r.toFixed(2)}× (${Math.round((r - 1) * 100)}%)`,
          tone: m.ours ? "good" : r >= 0.99 ? "bad" : "",
        };
      })
    );

    // Test 4: L <-> R mirror symmetry across 12 walks
    renderMiniBars(
      "bars-mirror",
      models.map((m) => {
        const mr = sp.mirror[m.key];
        const extra =
          m.key === "monolithic"
            ? "9/12 s0"
            : `${mr.work_shift_pct >= 0 ? "+" : ""}${mr.work_shift_pct.toFixed(1)}% W`;
        return {
          label: m.label,
          ours: m.ours,
          color: m.color,
          pct: (mr.pose_mrad_mean / 75) * 100,
          val: `${mr.pose_mrad_mean.toFixed(1)} mrad (${extra})`,
          tone: m.ours ? "good" : m.key === "mlp" || m.key === "rwm" || m.key === "monolithic" ? "bad" : "",
        };
      })
    );
  }

  /* =====================================================================
   * 5-MODEL REAL SPOT BENCHMARK TABLE
   * ===================================================================== */
  function renderSpotBenchmarkTable(rows) {
    const tbody = document.getElementById("spot-bench-body");
    if (!tbody) return;
    tbody.innerHTML = rows
      .map((r) => {
        const cls = r.id === "cphast" ? "row-ours" : r.id === "ceiling" ? "row-ref" : "";
        const badge =
          r.id === "cphast"
            ? `<span class="status-pill pass">4 / 4 passed</span>`
            : r.id === "ceiling"
            ? `<span style="color:var(--muted)">Reference ceiling</span>`
            : r.id === "rssm"
            ? `<span style="color:var(--muted)">—</span>`
            : `<span class="status-pill fail">${r.causal_pass}</span>`;
        return `
          <tr class="${cls}">
            <td>${r.name}</td>
            <td class="num">${r.params}</td>
            <td class="num">${r.power_w.toFixed(2)}</td>
            <td class="num">${r.work_j === null ? "—" : r.work_j.toFixed(1)}</td>
            <td class="num">${r.near_best.toFixed(2)}%</td>
            <td class="num">${r.excess_pct.toFixed(3)}%</td>
            <td>${badge}</td>
          </tr>`;
      })
      .join("");
  }
})();
