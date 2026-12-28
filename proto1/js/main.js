(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs = {}, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  // PRNG déterministe pour une scène stable
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  /* ---------- header / menu ---------- */
  const header = $('.site-header');
  const burger = $('#burger');
  const nav = $('#nav');
  burger?.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
  nav?.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); } });
  const onScroll = () => {
    header.classList.toggle('solid', window.scrollY > 40);
    const h = document.documentElement;
    const p = $('#progress');
    if (p) p.style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight) * 100) + '%';
    $('#hint')?.classList.toggle('hide', window.scrollY > 60);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- reveal ---------- */
  const io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .15 });
  $$('.reveal').forEach(n => io.observe(n));

  /* ---------- FAQ : un seul ouvert ---------- */
  $$('.faq details').forEach(d => d.addEventListener('toggle', () => { if (d.open) $$('.faq details').forEach(o => o !== d && (o.open = false)); }));

  /* ---------- formulaire de contact ---------- */
  const form = $('#contact-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = new FormData(form);
      const enjeux = d.getAll('enjeu').join(', ') || 'non précisé';
      const body = `Nom : ${d.get('nom')}\nFonction : ${d.get('fonction')}\nCollectivité : ${d.get('collectivite')}\nTerritoire : ${d.get('territoire')}\nEnjeux : ${enjeux}\nEmail : ${d.get('email')}\n\n${d.get('message')}`;
      location.href = `mailto:contact@franea.fr?subject=${encodeURIComponent('Demande de démonstration FRANEA')}&body=${encodeURIComponent(body)}`;
      $('#form-msg').classList.add('show');
    });
    return;
  }

  /* ---------- Scrollytelling ---------- */
  const stage = $('#stage');
  const scene = $('#scene');
  if (!stage || !scene) return;

  // viewBox adaptée au format
  const mq = matchMedia('(max-width: 820px)');
  const setVB = () => scene.setAttribute('viewBox', mq.matches ? '-60 60 920 580' : '-280 0 1080 640');
  setVB(); mq.addEventListener('change', setVB);

  const R = rng(7);

  // pluie
  const rain = $('#rain');
  for (let i = 0; i < 70; i++) {
    const x = -300 + R() * 1200, y = -20 + R() * 340;
    const l = el('line', { x1: x, y1: y, x2: x - 6, y2: y + 20 }, rain);
    l.style.animationDelay = (-R() * 0.9) + 's';
    l.style.animationDuration = (0.7 + R() * 0.5) + 's';
  }

  // forêt
  const forest = $('#forest');
  const edge = (x) => { const p = [[420, 420], [480, 350], [560, 300], [680, 272], [800, 300], [1000, 300]]; for (let i = 0; i < p.length - 1; i++) if (x >= p[i][0] && x <= p[i + 1][0]) { const t = (x - p[i][0]) / (p[i + 1][0] - p[i][0]); return p[i][1] + t * (p[i + 1][1] - p[i][1]); } return 300; };
  const trees = [];
  for (let i = 0; i < 130; i++) {
    const x = 440 + R() * 480, y0 = edge(x);
    const y = y0 + 8 + R() * Math.min(150, 560 - y0);
    if (y > 565) continue;
    trees.push([x, y]);
  }
  trees.sort((a, b) => a[1] - b[1]).forEach(([x, y]) => {
    const s = 0.8 + R() * 0.7;
    const g = el('g', { transform: `translate(${x} ${y}) scale(${s})` }, forest);
    el('rect', { x: -1.5, y: 8, width: 3, height: 6, fill: '#5a3d26' }, g);
    el('path', { d: 'M0 -16 L-9 10 L9 10Z', class: 'tree', fill: R() > .5 ? '#2d5a37' : '#356b40' }, g);
  });
  // feu : flammes sur la forêt
  const flames = $('#flames'), smoke = $('#smoke');
  const fireSpots = trees.filter((_, i) => i % 6 === 0).slice(0, 16);
  fireSpots.forEach(([x, y], i) => {
    const s = 0.8 + R() * 0.9;
    const g = el('g', { transform: `translate(${x} ${y + 6}) scale(${s})` }, flames);
    const f = el('path', { d: 'M0 0 C-9 -9 -4 -19 0 -30 C5 -19 10 -9 0 0Z' }, g);
    f.style.animationDelay = (-R()) + 's';
    const f2 = el('path', { class: 'in', d: 'M0 0 C-4 -5 -2 -10 0 -16 C3 -10 5 -5 0 0Z' }, g);
    f2.style.animationDelay = (-R()) + 's';
  });
  for (let i = 0; i < 7; i++) {
    const [x, y] = fireSpots[i * 2] || [600, 330];
    const c = el('circle', { cx: x, cy: y - 20, r: 14 }, smoke);
    c.style.animationDelay = (-i * 0.6) + 's';
  }

  // points de données
  const dd = $('#datadots');
  for (let i = 0; i < 90; i++) {
    const x = -20 + R() * 820, y = 310 + R() * 270;
    const c = el('circle', { cx: x, cy: y, r: 1.8 + R() * 1.2 }, dd);
    c.style.animationDelay = (-R() * 2) + 's';
  }

  // haies le long des courbes
  const hedges = $('#hedges');
  ['hedgeA', 'hedgeB'].forEach(id => {
    const p = document.getElementById(id), L = p.getTotalLength();
    for (let d = 0; d < L; d += 9) {
      const pt = p.getPointAtLength(d);
      el('circle', { class: 'hedge', cx: pt.x, cy: pt.y - 3, r: 5 + R() * 2 }, hedges);
    }
  });
  // restauration des sols : points bruns dans les parcelles
  const soil = $('#soildots');
  [[-90, 520], [20, 560], [120, 590], [210, 570], [-40, 470]].forEach(([x, y]) => {
    for (let i = 0; i < 6; i++) el('circle', { class: 'soil', cx: x + R() * 50, cy: y + R() * 16 - 8, r: 2 }, soil);
  });

  // ---------- étapes ----------
  const steps = $$('.step');
  const layers = $$('.layer', scene).map(g => ({ g, show: g.dataset.show.split(',').map(Number) }));

  // pastilles de navigation
  const dots = $('#dots');
  if (dots) {
    const inner = document.createElement('div'); inner.className = 'dots-inner';
    steps.forEach((s, i) => {
      const a = document.createElement('a'); a.href = '#'; a.setAttribute('aria-label', s.dataset.label);
      a.innerHTML = `<span>${s.dataset.label}</span>`;
      a.addEventListener('click', (e) => { e.preventDefault(); s.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      inner.appendChild(a);
    });
    dots.appendChild(inner);
  }
  const dotEls = $$('.dots-inner a');

  let current = -1;
  const counted = new Set();
  const countUp = (card) => {
    $$('[data-count]', card).forEach(b => {
      if (counted.has(b)) return; counted.add(b);
      const to = +b.dataset.count, pre = b.dataset.prefix || '', suf = b.dataset.suffix || '';
      const t0 = performance.now();
      const tick = (t) => { const k = Math.min(1, (t - t0) / 1400), v = Math.round(to * (1 - Math.pow(1 - k, 3))); b.textContent = pre + v + suf; if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  };
  const setStep = (i) => {
    if (i === current) return;
    current = i;
    const s = steps[i];
    stage.dataset.step = s.dataset.step;
    stage.dataset.mode = s.dataset.mode;
    steps.forEach((x, j) => x.classList.toggle('active', j === i));
    layers.forEach(({ g, show }) => g.classList.toggle('on', show.includes(+s.dataset.step)));
    dotEls.forEach((d, j) => d.classList.toggle('on', j === i));
    if (s.dataset.step === '10') countUp(s);
  };

  const so = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) setStep(steps.indexOf(e.target)); }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach(s => so.observe(s));
  setStep(0);

  // ancres internes
  $$('[data-scroll]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); $(a.getAttribute('href')).scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
})();
