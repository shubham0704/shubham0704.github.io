/* ==========================================================================
   MathStage — Reusable 3-Layer Interactive Math Figure Engine
   Pattern reverse-engineered from Learning-ONBs (MIT CSAIL) & Distill.pub:
     Layer 1: HiDPI <canvas> for silky continuous fields / density heatmaps
     Layer 2: Crisp <svg viewBox="0 0 W H"> for vector curves, ticks & handles
     Layer 3: <div class="mstage-labels"> HTML + KaTeX overlay (zero SVG underscores!)
   ========================================================================== */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const texCache = new Map();

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  /**
   * Render mixed prose and inline $...$ LaTeX using KaTeX with memoization.
   * Safe to call on every frame / drag event at 60 FPS.
   */
  function inlineTex(str) {
    const key = String(str);
    if (texCache.has(key)) return texCache.get(key);
    const out = key
      .split(/(\$[^$]+\$)/g)
      .map(part => {
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const math = part.slice(1, -1);
          if (global.katex && typeof global.katex.renderToString === 'function') {
            return global.katex.renderToString(math, { throwOnError: false });
          }
          return escapeHtml(math);
        }
        return escapeHtml(part);
      })
      .join('');
    if (texCache.size > 1500) texCache.clear();
    texCache.set(key, out);
    return out;
  }

  function setTex(node, str) {
    if (!node) return;
    const html = inlineTex(str);
    if (node._lastHtml !== html) {
      node.innerHTML = html;
      node._lastHtml = html;
    }
  }

  /**
   * Render a clean hairline editorial metric strip with real KaTeX labels & values.
   * items: [{ k: 'Geodesic $L_{\\mathrm{FR}}$', v: '$6.087$', cls: 'red' | 'teal' | 'amber' | 'navy' | 'slate' }]
   */
  function renderMetrics(container, items) {
    if (!container) return;
    const html = items
      .map(
        it =>
          `<div class="metric-item">` +
          `<span class="metric-k">${inlineTex(it.k)}</span>` +
          `<span class="metric-v ${it.cls || ''}">${inlineTex(it.v)}</span>` +
          `</div>`
      )
      .join('');
    if (container._lastHtml !== html) {
      container.innerHTML = html;
      container._lastHtml = html;
    }
  }

  /**
   * Upgrade an existing <svg id="..."> inside a container into a 3-layer MathStage
   * (optional HiDPI <canvas> underneath + <svg> + <div class="mstage-labels"> on top).
   * Automatically tracks container width via ResizeObserver to scale --u smoothly.
   */
  function createStage(svgEl, opts = {}) {
    if (!svgEl) return null;
    const vb = (svgEl.getAttribute('viewBox') || '0 0 460 290').trim().split(/\s+/).map(Number);
    const W = opts.width || vb[2] || 460;
    const H = opts.height || vb[3] || 290;

    // Wrap svgEl in .mstage if not already wrapped
    let root = svgEl.parentElement;
    if (!root || !root.classList.contains('mstage')) {
      const wrap = document.createElement('div');
      wrap.className = 'mstage';
      wrap.style.aspectRatio = `${W} / ${H}`;
      svgEl.parentNode.insertBefore(wrap, svgEl);
      wrap.appendChild(svgEl);
      root = wrap;
    } else {
      root.style.aspectRatio = `${W} / ${H}`;
    }
    svgEl.classList.add('mstage-svg');

    // Optional Layer 1: HiDPI Canvas underneath the SVG
    let canvas = root.querySelector(':scope > canvas.mstage-canvas');
    if (opts.canvas && !canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'mstage-canvas';
      root.insertBefore(canvas, svgEl);
    }

    // Layer 3: KaTeX HTML overlay on top of the SVG
    let labelLayer = root.querySelector(':scope > .mstage-labels');
    if (!labelLayer) {
      labelLayer = document.createElement('div');
      labelLayer.className = 'mstage-labels';
      root.appendChild(labelLayer);
    }

    // Keep CSS variable --u = stageWidth / W so label fonts scale proportionally with SVG
    const updateUnit = () => {
      const rect = root.getBoundingClientRect();
      if (rect.width > 10) {
        root.style.setProperty('--u', (rect.width / W).toFixed(4) + 'px');
      }
    };
    updateUnit();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateUnit);
      ro.observe(root);
    } else {
      global.addEventListener('resize', updateUnit);
    }

    const labelNodes = new Map();
    const touchedKeys = new Set();

    function beginLabels() {
      touchedKeys.clear();
    }

    /**
     * Place or update a persistent KaTeX HTML label at SVG viewBox coordinates (x, y).
     * anchor: 'c' (center), 'l' (left-aligned), 'r' (right-aligned)
     * valign: 'm' (middle), 't' (top), 'b' (bottom)
     */
    function label(key, tex, x, y, cfg = {}) {
      touchedKeys.add(key);
      let d = labelNodes.get(key);
      if (!d) {
        d = document.createElement('div');
        d.className = 'mstage-lbl';
        labelLayer.appendChild(d);
        labelNodes.set(key, d);
      }
      const html = inlineTex(tex);
      if (d._html !== html) {
        d.innerHTML = html;
        d._html = html;
      }
      const size = cfg.size || 10.5;
      const anchor = cfg.anchor || 'c';
      const valign = cfg.valign || 'm';
      const tx = anchor === 'l' ? '0%' : anchor === 'r' ? '-100%' : '-50%';
      const ty = valign === 't' ? '0%' : valign === 'b' ? '-100%' : '-50%';
      const rot = cfg.rotate ? ` rotate(${cfg.rotate}deg)` : '';

      d.style.display = '';
      d.style.left = ((x / W) * 100).toFixed(3) + '%';
      d.style.top = ((y / H) * 100).toFixed(3) + '%';
      d.style.transform = `translate(${tx}, ${ty})${rot}`;
      d.style.fontSize = `calc(var(--u) * ${size})`;
      d.style.color = cfg.color || '#475569';
      d.style.fontWeight = cfg.weight ? String(cfg.weight) : '500';
      if (cfg.bg) {
        d.style.background = cfg.bg;
        d.style.padding = '1px 4px';
        d.style.borderRadius = '3px';
      } else {
        d.style.background = '';
        d.style.padding = '';
      }
      return d;
    }

    function endLabels() {
      labelNodes.forEach((d, k) => {
        if (!touchedKeys.has(k)) d.style.display = 'none';
      });
    }

    /**
     * Draw a silky smooth continuous 2D scalar field onto the HiDPI canvas inside
     * the SVG rectangle (x0, y0, rw, rh). Computes at internal resolution (resX x resY)
     * and scales smoothly via GPU/Canvas bilinear filtering onto the DPR backing buffer!
     */
    function drawField(x0, y0, rw, rh, evalRGBA, resX = 160, resY = 160) {
      if (!canvas) return;
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const cw = Math.round(W * dpr);
      const ch = Math.round(H * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, cw, ch);

      const off = document.createElement('canvas');
      off.width = resX;
      off.height = resY;
      const octx = off.getContext('2d');
      const img = octx.createImageData(resX, resY);
      const data = img.data;
      let idx = 0;
      for (let j = 0; j < resY; j++) {
        const v = (j + 0.5) / resY; // 0 = top, 1 = bottom
        for (let i = 0; i < resX; i++) {
          const u = (i + 0.5) / resX; // 0 = left, 1 = right
          const [r, g, b, a] = evalRGBA(u, v);
          data[idx++] = r;
          data[idx++] = g;
          data[idx++] = b;
          data[idx++] = a;
        }
      }
      octx.putImageData(img, 0, 0);

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(off, x0 * dpr, y0 * dpr, rw * dpr, rh * dpr);
      ctx.restore();
    }

    function clearCanvas() {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    return {
      root,
      svg: svgEl,
      canvas,
      labelLayer,
      W,
      H,
      beginLabels,
      label,
      endLabels,
      drawField,
      clearCanvas,
      updateUnit
    };
  }

  /**
   * Auto-upgrade any static .mstage element whose .mstage-labels already contains
   * declarative <div class="mstage-lbl" data-x="..." data-y="..." ...>$math$</div>
   */
  function initStaticStages() {
    document.querySelectorAll('.mstage[data-static="1"]').forEach(root => {
      const W = Number(root.dataset.w || 880);
      const H = Number(root.dataset.h || 232);
      root.style.aspectRatio = `${W} / ${H}`;
      const updateUnit = () => {
        const rect = root.getBoundingClientRect();
        if (rect.width > 10) root.style.setProperty('--u', (rect.width / W).toFixed(4) + 'px');
      };
      updateUnit();
      if (typeof ResizeObserver !== 'undefined') new ResizeObserver(updateUnit).observe(root);
      root.querySelectorAll('.mstage-lbl').forEach(d => {
        const x = Number(d.dataset.x || 0);
        const y = Number(d.dataset.y || 0);
        const size = Number(d.dataset.size || 11);
        const anchor = d.dataset.anchor || 'c';
        const tx = anchor === 'l' ? '0%' : anchor === 'r' ? '-100%' : '-50%';
        d.style.left = ((x / W) * 100).toFixed(3) + '%';
        d.style.top = ((y / H) * 100).toFixed(3) + '%';
        d.style.transform = `translate(${tx}, -50%)`;
        d.style.fontSize = `calc(var(--u) * ${size})`;
        d.innerHTML = inlineTex(d.dataset.tex || d.textContent);
      });
    });
  }

  global.MathStage = {
    create: createStage,
    inlineTex,
    setTex,
    renderMetrics,
    initStaticStages
  };
})(window);
