(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  /* ---------- menu ---------- */
  $('#burger').addEventListener('click', (e) => { const o = $('#nav').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); });
  $('#nav').addEventListener('click', (e) => { if (e.target.closest('a')) $('#nav').classList.remove('open'); });

  /* ---------- formulaire ---------- */
  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const body = `Nom : ${d.get('nom')}\nFonction : ${d.get('fonction')}\nStructure : ${d.get('structure')}\nTerritoire : ${d.get('territoire')}\nAléas : ${d.getAll('al').join(', ') || 'non précisé'}\nEmail : ${d.get('email')}\n\n${d.get('msg')}`;
    location.href = `mailto:contact@franea.fr?subject=${encodeURIComponent("Demande de présentation FRANEA")}&body=${encodeURIComponent(body)}`;
    $('#ok').classList.add('show');
  });

  /* ================= CARTE SIMULÉE ================= */
  const cv = $('#map'), ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const makeNoise = (seed, G) => {
    const r = mulberry(seed), g = Array.from({ length: (G + 1) * (G + 1) }, r);
    const sm = (t) => t * t * (3 - 2 * t);
    return (x, y) => { // x,y in [0,1]
      const fx = x * G, fy = y * G, ix = Math.min(G - 1, Math.floor(fx)), iy = Math.min(G - 1, Math.floor(fy));
      const tx = sm(fx - ix), ty = sm(fy - iy), v = (i, j) => g[(iy + j) * (G + 1) + ix + i];
      return (v(0, 0) * (1 - tx) + v(1, 0) * tx) * (1 - ty) + (v(0, 1) * (1 - tx) + v(1, 1) * tx) * ty;
    };
  };
  const fbm = (seed, base) => { const ns = [0, 1, 2, 3, 4].map(i => makeNoise(seed + i * 31, base * 2 ** i)); return (x, y) => { let s = 0, a = 1, t = 0; ns.forEach((n, i) => { s += n(x, y) * a; t += a; a *= .5; }); return s / t; }; };

  const hN = fbm(11, 2), vN = fbm(47, 3), iN = fbm(91, 3), dN = fbm(5, 2);
  const N = W * H;
  const h = new Float32Array(N), gm = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H;
    // vallée centrale + relief : cuvette sinueuse
    const valley = Math.abs(v - (0.62 + 0.12 * Math.sin(u * 5.2 + 1))) ;
    h[y * W + x] = clamp(0.55 * hN(u, v) + 0.9 * valley * valley * 2.2 + 0.18 * (1 - u) * 0 + 0.08 * u);
  }
  let gmax = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, dx = (h[i + 1] - h[i - 1]) / 2, dy = (h[i + W] - h[i - W]) / 2;
    gx[i] = dx; gy[i] = dy; gm[i] = Math.hypot(dx, dy); if (gm[i] > gmax) gmax = gm[i];
  }
  const hs = [...h].sort((a, b) => a - b), hmin = hs[0], hmax = hs[N - 1];
  const gsorted = [...gm].sort((a, b) => a - b), g95 = gsorted[Math.floor(N * .95)] || gmax;

  const slope = new Float32Array(N), veg = new Float32Array(N), runoff = new Float32Array(N), drought = new Float32Array(N), fire = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W, v = y / H;
    const hn = (h[i] - hmin) / (hmax - hmin);
    const s = clamp(gm[i] / g95);
    const ve = clamp(vN(u, v) * 1.5 - 0.25 + hn * 0.35);
    const inf = clamp(iN(u, v) * 1.3 - .1);
    const dry = clamp(dN(u, v) * 1.4 - .1);
    slope[i] = s; veg[i] = ve;
    runoff[i] = clamp(s * 1.2 * (1 - .55 * ve) * (1 - .5 * inf) + .12 * (1 - inf) * (1 - ve));
    drought[i] = clamp((1 - inf) * .55 + (1 - ve) * .25 + dry * .3 + (gx[i] + gy[i] > 0 ? .08 : 0) - .1);
    fire[i] = clamp(ve * (.35 + s * .9) * (.5 + dry * .7) * 1.15 - .08);
  }
  const norm = (a) => { const s = [...a].sort((p, q) => p - q), lo = s[Math.floor(N * .03)], hi = s[Math.floor(N * .97)]; for (let i = 0; i < N; i++) a[i] = clamp((a[i] - lo) / (hi - lo)); };
  [runoff, drought, fire].forEach(norm);

  // images de base : relief + courbes
  const base = ctx.createImageData(W, H), bd = base.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, hn = (h[i] - hmin) / (hmax - hmin);
    const shade = clamp(.62 + (-gx[i] - gy[i]) * 38, .25, 1);
    let r = 232 * shade + 8 * hn, g = 236 * shade + 4 * hn, b = 230 * shade;
    const step = 0.03, f = (h[i] / step) % 1, dist = Math.min(f, 1 - f) * step / Math.max(gm[i], 1e-4);
    const major = Math.floor(h[i] / step) % 5 === 0;
    if (dist < (major ? 0.9 : 0.55)) { const a = major ? .55 : .3; r = r * (1 - a) + 11 * a; g = g * (1 - a) + 60 * a; b = b * (1 - a) + 73 * a; }
    const p = i * 4; bd[p] = r; bd[p + 1] = g; bd[p + 2] = b; bd[p + 3] = 255;
  }
  const baseCv = document.createElement('canvas'); baseCv.width = W; baseCv.height = H; baseCv.getContext('2d').putImageData(base, 0, 0);

  const ramp = (t) => { // vert → jaune → orange → rouge sombre
    const st = [[46, 139, 107], [233, 210, 74], [232, 89, 12], [163, 20, 27]], k = clamp(t) * 3, i = Math.min(2, Math.floor(k)), f = k - i;
    return st[i].map((c, j) => c + (st[i + 1][j] - c) * f);
  };
  const layerCv = {};
  const makeLayer = (arr) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const cx = c.getContext('2d'), im = cx.createImageData(W, H);
    for (let i = 0; i < N; i++) { const [r, g, b] = ramp(arr[i]); const p = i * 4; im.data[p] = r; im.data[p + 1] = g; im.data[p + 2] = b; im.data[p + 3] = 40 + arr[i] * 170; }
    cx.putImageData(im, 0, 0); return c;
  };
  layerCv.runoff = makeLayer(runoff); layerCv.drought = makeLayer(drought); layerCv.fire = makeLayer(fire);

  // plan d'actions : sites sélectionnés sur grille
  const pick = (arr, n, minD, filter = () => true) => {
    const c = [];
    for (let y = 30; y < H - 30; y += 12) for (let x = 30; x < W - 30; x += 12) { const i = y * W + x; if (filter(i)) c.push([x, y, arr[i]]); }
    c.sort((a, b) => b[2] - a[2]); const out = [];
    for (const p of c) { if (out.length >= n) break; if (out.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > minD)) out.push(p); }
    return out;
  };
  const noues = pick(runoff, 6, 70), fires = pick(fire, 3, 120, i => veg[i] > .5), dries = pick(drought, 3, 120, i => h[i] < hmin + (hmax - hmin) * .5);
  const phase1 = noues.slice(0, 3), phase2 = noues.slice(3);

  // couches composite et "après travaux"
  const comp = new Float32Array(N), after = new Float32Array(N);
  for (let i = 0; i < N; i++) comp[i] = Math.max(runoff[i], drought[i] * .9, fire[i]);
  const sites = [...noues, ...fires, ...dries];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = 0; for (const [sx_, sy_] of sites) { const d = (x - sx_) ** 2 + (y - sy_) ** 2; const v = Math.exp(-d / (2 * 75 * 75)); if (v > m) m = v; }
    after[y * W + x] = comp[y * W + x] * (1 - .62 * m) * .88;
  }
  layerCv.composite = makeLayer(comp); layerCv.after = makeLayer(after);

  const drawPlan = (c, maxPhase) => {
    const tangent = (x, y) => { const i = Math.round(y) * W + Math.round(x); return Math.atan2(gy[i], gx[i]) + Math.PI / 2; };
    const badge = (x, y, n, col) => { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#fff'; c.font = '600 11px IBM Plex Mono, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, x, y + 1); };
    const seg = (x, y, len, col, dash, w) => { const a = tangent(x, y), dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2; c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.strokeStyle = col; c.lineWidth = w; c.setLineDash(dash || []); c.lineCap = 'round'; c.stroke(); c.setLineDash([]); };
    if (maxPhase >= 1) phase1.forEach(([x, y]) => { seg(x, y, 70, '#1f78b4', null, 5); badge(x, y - 14, '1', '#0b3c49'); });
    if (maxPhase >= 2) {
      phase2.forEach(([x, y]) => { seg(x, y, 70, '#2e7d32', [1, 7], 7); badge(x, y - 14, '2', '#1e7f74'); });
      fires.forEach(([x, y]) => { seg(x, y, 90, '#e8590c', [8, 6], 4); badge(x, y - 14, '2', '#1e7f74'); });
    }
    if (maxPhase >= 3) dries.forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 16, 9, 0, 0, 7); c.fillStyle = '#2b8fc4'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); badge(x, y - 18, '3', '#e8590c'); });
  };

  const render = (c, layer, phase) => {
    c.clearRect(0, 0, W, H); c.drawImage(baseCv, 0, 0);
    if (layerCv[layer]) { c.drawImage(layerCv[layer], 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(layerCv[layer], 0, 0); c.globalCompositeOperation = 'source-over'; }
    if (layer === 'plan') { c.globalAlpha = .35; c.drawImage(layerCv.runoff, 0, 0); c.globalAlpha = 1; drawPlan(c, phase); }
    c.fillStyle = '#0e1a1f'; c.fillRect(20, H - 24, 100, 3); c.font = '11px IBM Plex Mono, monospace'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('1 km', 20, H - 30);
    c.fillText('N ↑', W - 40, 24);
  };
  const mk_cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const prevCv = mk_cv(), nextCv = mk_cv(); let anim = 0;
  const show = (layer, phase) => {
    prevCv.getContext('2d').clearRect(0, 0, W, H); prevCv.getContext('2d').drawImage(cv, 0, 0);
    render(nextCv.getContext('2d'), layer, phase);
    cancelAnimationFrame(anim); const t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, (t - t0) / 550); ctx.globalAlpha = 1; ctx.drawImage(prevCv, 0, 0); ctx.globalAlpha = k; ctx.drawImage(nextCv, 0, 0); ctx.globalAlpha = 1; if (k < 1) anim = requestAnimationFrame(tick); };
    anim = requestAnimationFrame(tick);
  };
  render(ctx, 'relief', 0);

  const ro = $('#readout'), coord = $('#coord');
  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H);
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return;
    const i = y * W + x, alt = Math.round(120 + (h[i] - hmin) / (hmax - hmin) * 680), pc = Math.round(slope[i] * 28);
    ro.hidden = false; ro.style.left = (e.clientX - r.left) + 'px'; ro.style.top = (e.clientY - r.top) + 'px';
    ro.innerHTML = `alt. ${alt} m · pente ${pc} %<br>ruiss. ${Math.round(runoff[i] * 100)} · séch. ${Math.round(drought[i] * 100)} · feu ${Math.round(fire[i] * 100)}`;
    coord.textContent = `x ${x} · y ${y}`;
  });
  cv.addEventListener('mouseleave', () => { ro.hidden = true; coord.textContent = 'x — · y —'; });

  /* ---------- scrollytelling ---------- */
  const steps = $$('.step'), mtitle = $('#mtitle'), mfoot = $('#mfoot'), stepno = $('#stepno');
  const RISK = '<div class="legend"><span>Risque faible</span><i></i><span>élevé</span></div><span>Données simulées, à titre d\'illustration</span>';
  const PLAN = '<span><b style="color:#1f78b4">1</b> noues, fossés · <b style="color:#2e7d32">2</b> haies, coupures · <b style="color:#2b8fc4">3</b> stockage, recharge</span><span>Simulation</span>';
  const SIMPLE = '<span>Courbes de niveau · équidistance constante</span><span>Données simulées, à titre d\'illustration</span>';
  let cur = -1;
  const setStep = (i) => {
    if (i === cur) return; cur = i;
    const s = steps[i], layer = s.dataset.layer, phase = +(s.dataset.phase || 0);
    steps.forEach((x, j) => x.classList.toggle('active', j === i));
    mtitle.textContent = s.dataset.title;
    stepno.textContent = `Étape ${String(i + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`;
    mfoot.innerHTML = layer === 'relief' ? SIMPLE : layer === 'plan' ? PLAN : RISK;
    show(layer, phase);
  };
  const mq = matchMedia('(max-width: 980px)');
  let obs;
  const observe = () => {
    obs && obs.disconnect();
    obs = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) setStep(steps.indexOf(e.target)); }), { rootMargin: mq.matches ? '-62% 0px -25% 0px' : '-45% 0px -45% 0px' });
    steps.forEach(s => obs.observe(s));
  };
  observe(); mq.addEventListener('change', observe);
  setStep(0);
  $$('[data-go]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); $(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'center' }); }));

  /* ================= OPTIMISATION ================= */
  const actions = [
    { n: 'Fossés', c: 4, g: 10 }, { n: 'Noues', c: 7, g: 19 }, { n: 'Restauration des sols', c: 12, g: 22 },
    { n: 'Haies', c: 10, g: 14 }, { n: 'Mares', c: 8, g: 9 }, { n: 'Bassines', c: 22, g: 13 }, { n: 'Recharge de nappe', c: 18, g: 13 },
  ].sort((a, b) => b.g / b.c - a.g / a.c);
  const total = actions.reduce((s, a) => s + a.c, 0);
  const sel = (b) => { let left = b; return actions.map(a => { if (a.c <= left) { left -= a.c; return true; } return false; }); };
  const gainAt = (b) => sel(b).reduce((s, on, i) => s + (on ? actions[i].g : 0), 0);

  const slider = $('#budget'); slider.max = total;
  const rank = $('#ranking');
  rank.innerHTML = `<li class="hd"><span></span><span>Action (classée par gain/coût)</span><span class="m">coût</span><span class="m">gain</span></li>` +
    actions.map(a => `<li><span class="ck"></span><span>${a.n}</span><span class="m">${a.c}</span><span class="m">${a.g}</span></li>`).join('');
  const rows = $$('li:not(.hd)', rank);

  const svg = $('#curve'), X0 = 46, X1 = 504, Y0 = 340, Y1 = 18;
  const sx = (b) => X0 + b / total * (X1 - X0), sy = (g) => Y0 - g / 100 * (Y0 - Y1);
  let pathD = '';
  for (let b = 0; b <= total; b++) pathD += (b ? 'L' : 'M') + sx(b).toFixed(1) + ' ' + sy(gainAt(b)).toFixed(1);
  let grid = '';
  [0, 25, 50, 75, 100].forEach(g => grid += `<line x1="${X0}" x2="${X1}" y1="${sy(g)}" y2="${sy(g)}" stroke="#d5d9d4"/><text x="${X0 - 8}" y="${sy(g) + 4}" text-anchor="end">${g}</text>`);
  [0, 20, 40, 60, 80].forEach(b => grid += `<text x="${sx(b)}" y="${Y0 + 18}" text-anchor="middle">${b}</text>`);
  svg.innerHTML = `${grid}<line x1="${X0}" x2="${X1}" y1="${Y0}" y2="${Y0}" stroke="#0e1a1f"/><line x1="${X0}" x2="${X0}" y1="${Y1}" y2="${Y0}" stroke="#0e1a1f"/>
    <path d="${pathD}" fill="none" stroke="#0b3c49" stroke-width="2.5"/>
    <line id="mv" stroke="#e8590c" stroke-dasharray="4 4"/><line id="mh" stroke="#e8590c" stroke-dasharray="4 4"/><circle id="mk" r="6" fill="#e8590c" stroke="#fff" stroke-width="2"/>
    <text x="${(X0 + X1) / 2}" y="372" text-anchor="middle">Budget engagé (unités relatives)</text>
    <text transform="rotate(-90)" x="${-(Y0 + Y1) / 2}" y="12" text-anchor="middle">Réduction du risque (% du max. modélisé)</text>`;
  const mv = $('#mv'), mh = $('#mh'), mk = $('#mk');
  const update = () => {
    const b = +slider.value, on = sel(b), g = gainAt(b), spent = actions.reduce((s, a, i) => s + (on[i] ? a.c : 0), 0);
    $('#budgetV').textContent = b; $('#gain').textContent = g + ' %'; $('#spent').textContent = spent; $('#nsel').textContent = on.filter(Boolean).length + ' / ' + actions.length;
    rows.forEach((r, i) => r.classList.toggle('off', !on[i]));
    const x = sx(b), y = sy(g);
    mv.setAttribute('x1', x); mv.setAttribute('x2', x); mv.setAttribute('y1', Y0); mv.setAttribute('y2', y);
    mh.setAttribute('x1', X0); mh.setAttribute('x2', x); mh.setAttribute('y1', y); mh.setAttribute('y2', y);
    mk.setAttribute('cx', x); mk.setAttribute('cy', y);
  };
  slider.addEventListener('input', update); update();
})();
