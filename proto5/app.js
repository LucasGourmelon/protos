setTimeout(() => {
  const $ = (s) => document.querySelector(s);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const DEG = Math.PI / 180;

  const fail = (msg) => { const l = $('#loader'); l.classList.remove('done'); l.querySelector('span').innerHTML = msg; };
  addEventListener('error', (e) => fail('Une erreur est survenue : ' + e.message));
  if (typeof THREE === 'undefined') { fail('Impossible de charger la bibliothèque 3D (une connexion internet est nécessaire).'); return; }
  { const t = document.createElement('canvas'); if (!(t.getContext('webgl2') || t.getContext('webgl'))) { fail('Votre navigateur n\'affiche pas la 3D (WebGL indisponible).<br>Ouvrez cette page dans Chrome ou Firefox.<br><br><a href="../proto1/">Voir la version illustrée du site</a>'); return; } }

  /* ================= BRUIT & TERRAIN ================= */
  const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); };
  const fbm = (x, y, sd = 0) => { let s = 0, a = .5, f = 1; for (let o = 0; o < 4; o++) { s += a * vnoise(x * f + sd * 17.3, y * f + sd * 9.1); f *= 2; a *= .5; } return s / .9375; };

  const S = 150, BOT = -42, N = 200;                         // demi-côté, fond du bloc, résolution
  const pathX = (z) => 38 * Math.sin(z * .016 + .5);          // chemin qui serpente
  const PONDS = [{ x: -72, z: 52, r: 22, d: 6 }, { x: 40, z: -84, r: 18, d: 5 }];
  const PAD = { x: 78, z: 70, r: 24 };
  const rawH = (x, z) => {
    const dx = x - pathX(z);
    return 24 + 17 * fbm(x * .0105 + 2, z * .0105) + 8 * Math.sin(x * .024 + 1) * Math.cos(z * .019) + 5 * Math.sin((x - z) * .03) - 19 * Math.exp(-((dx / 44) ** 2)) + (fbm(x * .05, z * .05, 4) - .5) * 3;
  };
  const padH = rawH(PAD.x, PAD.z);
  const heightAt = (x, z) => {
    let h = rawH(x, z);
    for (const p of PONDS) { const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); h -= p.d * Math.exp(-d2 * 1.4); }
    const dp = Math.hypot(x - PAD.x, z - PAD.z); h = lerp(h, padH, 1 - sstep(PAD.r * .35, PAD.r * 1.7, dp));
    return h;
  };
  const slopeAt = (x, z) => { const e = 2; return Math.hypot((heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)); };

  /* ---- grille ---- */
  const V = (N + 1) * (N + 1), pos = new Float32Array(V * 3), col = new Float32Array(V * 3), aRisk = new Float32Array(V * 3), HG = new Float32Array(V), SG = new Float32Array(V), SIDE = new Int8Array(V), ONPATH = new Float32Array(V);
  const hex = (h) => new THREE.Color(h);
  const PAL = {
    gL: [hex(0x6a9a3c), hex(0x5b8c35), hex(0x7aa844)], purple: [hex(0x9a5cc2), hex(0xb374d6), hex(0xc58ae0)], gR: [hex(0xcdb85c), hex(0xb9ae4c), hex(0xd8c46a), hex(0x9fae48)], dirt: [hex(0xc7a176), hex(0xb48d63)], dark: hex(0x45702c),
  };
  const idx3 = (i, j) => j * (N + 1) + i;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = idx3(i, j), x = -S + 2 * S * i / N, z = -S + 2 * S * j / N; HG[k] = heightAt(x, z); pos[k * 3] = x; pos[k * 3 + 1] = HG[k]; pos[k * 3 + 2] = z; }
  const cell = 2 * S / N;
  let hMin = 1e9, hMax = -1e9, pHi = [0, 0], pLo = [0, 0];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = idx3(i, j), x = pos[k * 3], z = pos[k * 3 + 2], il = Math.max(0, i - 1), ir = Math.min(N, i + 1), jl = Math.max(0, j - 1), jr = Math.min(N, j + 1);
    const gx = (HG[idx3(ir, j)] - HG[idx3(il, j)]) / ((ir - il) * cell), gz = (HG[idx3(i, jr)] - HG[idx3(i, jl)]) / ((jr - jl) * cell), g = Math.hypot(gx, gz);
    SG[k] = g; const dx = x - pathX(z), ad = Math.abs(dx), side = dx < 0 ? -1 : 1; SIDE[k] = side;
    const onp = 1 - sstep(2.2, 5.2, ad); ONPATH[k] = onp;
    const n1 = fbm(x * .06, z * .06, 1), n2 = fbm(x * .13, z * .13, 2), n3 = fbm(x * .02 + 9, z * .02, 3), hi = HG[k];
    let c;
    if (side < 0) { c = PAL.gL[Math.floor(n1 * 2.99)].clone(); const pf = sstep(.56, .66, n2 + (n3 - .5) * .35); if (pf > 0) c.lerp(PAL.purple[Math.floor(hash(Math.floor(x / 3), Math.floor(z / 3)) * 2.99)], pf * .9); }
    else { c = PAL.gR[Math.floor(n1 * 3.99)].clone(); c.lerp(PAL.gL[0], sstep(.55, .75, n3) * .55); }
    c.lerp(PAL.dark, sstep(32, 12, hi) * .25);                   // vallée plus verte
    if (onp > 0) c.lerp(PAL.dirt[n2 > .5 ? 0 : 1], onp);
    const sh = .92 + fbm(x * .25, z * .25, 7) * .16; c.multiplyScalar(sh);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
    // risques
    const nr = fbm(x * .03 + 20, z * .03, 5), nd = fbm(x * .018 + 40, z * .018, 6), nf = fbm(x * .04, z * .04, 8);
    aRisk[k * 3] = clamp(g * 1.75 * (side < 0 ? .9 : 1.05) + onp * .38 + (nr - .5) * .15 - .02);
    aRisk[k * 3 + 1] = clamp(.18 + .55 * nd + (side > 0 ? .25 : 0) + sstep(30, 55, hi) * .12 - onp * .1 - sstep(24, 10, hi) * .15);
    aRisk[k * 3 + 2] = side > 0 ? clamp(.32 + .55 * nf + g * .5 + sstep(35, 55, hi) * .1) : clamp(.08 + .25 * nf + g * .2);
    if (i > 2 && j > 2 && i < N - 2 && j < N - 2) { if (hi < hMin) { hMin = hi; pLo = [x, z]; } if (hi > hMax) { hMax = hi; pHi = [x, z]; } }
  }
  const mkIdx = new Uint32Array(N * N * 6); { let q = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = idx3(i, j), b = a + 1, c = a + N + 1, d = c + 1; mkIdx[q++] = a; mkIdx[q++] = c; mkIdx[q++] = b; mkIdx[q++] = b; mkIdx[q++] = c; mkIdx[q++] = d; } }

  /* ================= THREE ================= */
  const canvas = $('#gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  let pixelRatio = Math.min(devicePixelRatio, 1.5), maxPR = pixelRatio; renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 10, 4000);
  const hemi = new THREE.HemisphereLight(0xfff3dc, 0x8a6a4a, .62); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d0, 1.0); sun.position.set(-260, 330, -140); sun.target.position.set(0, 10, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -230; sc.right = 230; sc.top = 230; sc.bottom = -230; sc.near = 50; sc.far = 900; sun.shadow.bias = -.0005; sun.shadow.normalBias = .7;
  scene.add(sun, sun.target);

  /* ---- surface ---- */
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); tGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); tGeo.setAttribute('aRisk', new THREE.BufferAttribute(aRisk, 3));
  tGeo.setIndex(new THREE.BufferAttribute(mkIdx, 1)); tGeo.computeVertexNormals();
  const P = { R: 0, D: 0, F: 0, C: 0, dry: 0, green: 0, contour: 0, plan: 0, sensors: 0, flow: 0, rain: 0, fire: 0, outline: 0 };
  const T = Object.assign({}, P);
  const TU = { uR: { value: 0 }, uD: { value: 0 }, uF: { value: 0 }, uC: { value: 0 }, uDry: { value: 0 }, uGreen: { value: 0 }, uContour: { value: 0 } };
  const terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  terrainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec3 aRisk; uniform float uR, uD, uF, uC, uDry, uGreen; varying vec3 vWp;
vec3 rampC(float v){ vec3 a=vec3(.98,.86,.3), b=vec3(.97,.55,.12), c=vec3(.88,.2,.12), d=vec3(.5,.06,.1); float k=clamp(v,0.,1.)*3.; if(k<1.) return mix(a,b,k); if(k<2.) return mix(b,c,k-1.); return mix(c,d,k-2.); }
float sst(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec3 mixRisk(vec3 c, float v, float w){ return mix(c, rampC(v), w*sst(.28,.8,v)*.82); }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position;')
      .replace('#include <color_vertex>', `#ifdef USE_COLOR
  vec3 c = color.rgb;
  c = mix(c, vec3(c.r*1.12+.1, c.g*.95+.05, c.b*.6), uDry*.55);
  c = mix(c, vec3(c.r*.8, min(1.,c.g*1.12+.05), c.b*.8), uGreen*.28);
  c = mixRisk(c, aRisk.x, uR); c = mixRisk(c, aRisk.y, uD); c = mixRisk(c, aRisk.z, uF);
  c = mixRisk(c, max(aRisk.x, max(aRisk.y*.9, aRisk.z)), uC);
  vColor = c;
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vWp; uniform float uContour;
float lineAA(float v, float w){ float d = abs(fract(v+.5)-.5); float fw = fwidth(v); return 1.-smoothstep(w*fw*.5, w*fw*1.5+1e-5, d); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float ct = max(lineAA(vWp.y/3., 1.1)*.6, lineAA(vWp.y/15., 2.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.), ct*uContour*.6);`);
  };
  const terrain = new THREE.Mesh(tGeo, terrainMat); terrain.castShadow = terrain.receiveShadow = true; scene.add(terrain);

  /* ---- coupe de sol (parois) ---- */
  const strata = (() => {
    const W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H);
    const bands = [[0, [66, 42, 26]], [.1, [104, 68, 42]], [.34, [148, 98, 60]], [.58, [92, 128, 144]], [.7, [126, 114, 102]], [1, [112, 102, 92]]];
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const u = px / W, wob = (fbm(u * 5, py * .004, 11) - .5) * .08 + Math.sin(u * 9 + py * .01) * .006, t = clamp(py / H + wob);
      let k = 0; while (k < bands.length - 2 && t > bands[k + 1][0]) k++;
      const a = bands[k], b = bands[k + 1], f = sstep(a[0] - .0001, a[0] + .02, t) * 0 + clamp((t - a[0]) / (b[0] - a[0])), sm = f > .88 ? (f - .88) / .12 : 0;
      const n = (fbm(px * .08, py * .08, 12) - .5) * 38 + (hash(px, py) - .5) * 26;
      const o = (py * W + px) * 4; for (let q = 0; q < 3; q++) im.data[o + q] = clamp((a[1][q] * (1 - sm) + b[1][q] * sm + n) / 255) * 255; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    for (let i = 0; i < 160; i++) { const px = Math.random() * W, py = (.38 + Math.random() * .6) * H, r = 1.5 + Math.random() * 4; x.fillStyle = `rgba(${Math.random() < .5 ? '170,160,148' : '60,50,42'},.55)`; x.beginPath(); x.ellipse(px, py, r * 1.3, r, Math.random() * 3, 0, 7); x.fill(); }
    for (let i = 0; i < 60; i++) { const px = Math.random() * W, py = Math.random() * .12 * H; x.strokeStyle = 'rgba(40,26,14,.45)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - .5) * 8, py + 10 + Math.random() * 40); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  })();
  const wallMat = new THREE.MeshLambertMaterial({ map: strata, side: THREE.DoubleSide });
  const DMAX = 120;
  const wall = (pt, nx, nz) => {
    const p = new Float32Array((N + 1) * 6), uv = new Float32Array((N + 1) * 4), nm = new Float32Array((N + 1) * 6), ix = [];
    for (let i = 0; i <= N; i++) { const [x, z] = pt(i), h = heightAt(x, z); p.set([x, h, z, x, BOT, z], i * 6); uv.set([i / N * 1.3, 1, i / N * 1.3, 1 - (h - BOT) / DMAX], i * 4); nm.set([nx, 0, nz, nx, 0, nz], i * 6); if (i < N) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(nm, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, wallMat); m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  wall((i) => [-S + 2 * S * i / N, S], 0, 1); wall((i) => [-S + 2 * S * i / N, -S], 0, -1); wall((i) => [S, -S + 2 * S * i / N], 1, 0); wall((i) => [-S, -S + 2 * S * i / N], -1, 0);
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * S, 2 * S), new THREE.MeshLambertMaterial({ color: 0x3a2a1c })); m.rotation.x = Math.PI / 2; m.position.y = BOT; scene.add(m); }
  // ombre portée « au sol » sous le bloc
  { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(70,40,10,.55)'); g.addColorStop(.55, 'rgba(70,40,10,.22)'); g.addColorStop(1, 'rgba(70,40,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(720, 720), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(70, BOT - 6, 55); scene.add(m); }

  /* ---- fleurs et herbes (instances) ---- */
  { const fl = [], tf = []; for (let t = 0; t < 26000 && (fl.length < 2600 || tf.length < 4200); t++) {
      const x = (Math.random() * 2 - 1) * (S - 3), z = (Math.random() * 2 - 1) * (S - 3), dx = x - pathX(z), ad = Math.abs(dx), nn = fbm(x * .13, z * .13, 2) + (fbm(x * .02 + 9, z * .02, 3) - .5) * .35;
      if (ad < 5.5 || Math.hypot(x - PAD.x, z - PAD.z) < PAD.r * .9) continue;
      if (dx < 0 && nn > .57 && fl.length < 2600) fl.push([x, z]); else if (dx > 0 && tf.length < 4200) tf.push([x, z]); }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const fm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial(), fl.length);
    fl.forEach(([x, z], i) => { const r = .8 + Math.random() * .9; p.set(x, heightAt(x, z) + r * .9, z); s.set(r, r * 1.2, r); m4.compose(p, q, s); fm.setMatrixAt(i, m4); c.set([0x9a5cc2, 0xb374d6, 0xc58ae0, 0xd9a0e6][Math.floor(Math.random() * 4)]); fm.setColorAt(i, c); });
    scene.add(fm);
    const tg = new THREE.ConeGeometry(.55, 1, 3); tg.translate(0, .5, 0);
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshLambertMaterial(), tf.length);
    tf.forEach(([x, z], i) => { const h = 2.2 + Math.random() * 2.6; p.set(x, heightAt(x, z) - .2, z); q.setFromAxisAngle(new THREE.Vector3(Math.random() - .5, 0, Math.random() - .5).normalize(), Math.random() * .35); s.set(1, h, 1); m4.compose(p, q, s); tm.setMatrixAt(i, m4); c.set([0xd8c46a, 0xc9b455, 0xaebb52, 0xe0cf78][Math.floor(Math.random() * 4)]); tm.setColorAt(i, c); });
    scene.add(tm); }

  /* ---- contour dashed (limite de parcelle) ---- */
  const outline = (() => { const pts = []; const push = (x, z) => pts.push(new THREE.Vector3(x, heightAt(x, z) + 1.2, z));
    for (let i = 0; i <= N; i++) push(-S + 2 * S * i / N, -S); for (let i = 1; i <= N; i++) push(S, -S + 2 * S * i / N); for (let i = 1; i <= N; i++) push(S - 2 * S * i / N, S); for (let i = 1; i < N; i++) push(-S, S - 2 * S * i / N);
    const g = new THREE.BufferGeometry().setFromPoints(pts); const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 7, gapSize: 5, transparent: true, opacity: 0 })); l.computeLineDistances(); scene.add(l); return l; })();

  /* ---- écoulements : chemins de plus grande pente + perles animées ---- */
  const flowPaths = [];
  { const rnd = (() => { let a = 12345; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    for (let t = 0; t < 400 && flowPaths.length < 46; t++) { let x = (rnd() * 2 - 1) * (S - 12), z = (rnd() * 2 - 1) * (S - 12); if (slopeAt(x, z) < .22) continue; const path = [[x, z]];
      for (let st = 0; st < 140; st++) { const e = 1.5, gx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), gz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), gl = Math.hypot(gx, gz); if (gl < .02) break; x -= gx / gl * 2.4; z -= gz / gl * 2.4; if (Math.abs(x) > S - 1 || Math.abs(z) > S - 1) break; path.push([x, z]); }
      if (path.length > 28) flowPaths.push(path); } }
  const bead = { pos: [], t: [], off: [] }, lineSeg = [];
  flowPaths.forEach((pth, pi) => { const off = Math.random(); pth.forEach(([x, z], i) => { const y = heightAt(x, z) + .9; bead.pos.push(x, y, z); bead.t.push(i / (pth.length - 1)); bead.off.push(off); if (i) { const [px, pz] = pth[i - 1]; lineSeg.push(px, heightAt(px, pz) + .6, pz, x, y - .3, z); } }); });
  const bGeo = new THREE.BufferGeometry(); bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bead.pos, 3)); bGeo.setAttribute('aT', new THREE.Float32BufferAttribute(bead.t, 1)); bGeo.setAttribute('aOff', new THREE.Float32BufferAttribute(bead.off, 1));
  const beadU = { uT: { value: 0 }, uScale: { value: 400 }, uO: { value: 0 } };
  const beads = new THREE.Points(bGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: beadU,
    vertexShader: 'uniform float uT, uScale; attribute float aT, aOff; varying float vL; void main(){ float head = fract(uT*.16 + aOff); float d = mod(head - aT + 1., 1.); vL = 1. - smoothstep(0., .18, d); vec4 mv = modelViewMatrix*vec4(position,1.); gl_PointSize = (1.5 + 7.5*vL)*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uO; varying float vL; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = (1.-smoothstep(.5,1.,r)) * (.1 + .9*vL) * uO; gl_FragColor = vec4(mix(vec3(.55,.8,.95), vec3(1.), vL), a); }' }));
  beads.frustumCulled = false; scene.add(beads);
  const flowLines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lineSeg, 3)), new THREE.LineBasicMaterial({ color: 0x4d8fc0, transparent: true, opacity: 0 })); scene.add(flowLines);
  const accum = (() => { let best = flowPaths[0], bl = 0; flowPaths.forEach(p => { if (p.length > bl) { bl = p.length; best = p; } }); const e = best[best.length - 1]; return e; })();

  /* ---- pluie ---- */
  const RN = 520, rP = new Float32Array(RN * 6), rE = new Float32Array(RN * 2);
  for (let i = 0; i < RN; i++) { const x = (Math.random() * 2 - 1) * 200, y = Math.random() * 220, z = (Math.random() * 2 - 1) * 200; rP.set([x, y, z, x, y, z], i * 6); rE[i * 2 + 1] = 1; }
  const rGeo = new THREE.BufferGeometry(); rGeo.setAttribute('position', new THREE.BufferAttribute(rP, 3)); rGeo.setAttribute('aEnd', new THREE.BufferAttribute(rE, 1));
  const rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uO: { value: 0 } },
    vertexShader: 'uniform float uT; attribute float aEnd; void main(){ vec3 p = position; p.y = mod(p.y - uT*170., 220.) + 5.; p += vec3(-1.5,9.,0.)*aEnd; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform float uO; void main(){ gl_FragColor = vec4(.35,.5,.65,uO); }' });
  const rain = new THREE.LineSegments(rGeo, rainMat); rain.frustumCulled = false; scene.add(rain);

  /* ---- flammes ---- */
  const fireSpots = []; for (let t = 0; t < 6000 && fireSpots.length < 220; t++) { const x = Math.random() * (S - 8), z = (Math.random() * 2 - 1) * (S - 8); if (x - pathX(z) < 6) continue; const k = idx3(Math.round((x + S) / cell), Math.round((z + S) / cell)); if (aRisk[k * 3 + 2] > .72) fireSpots.push([x, heightAt(x, z), z]); }
  const FN = fireSpots.length;
  const mkTex = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([o, cc]) => g.addColorStop(o, cc)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  const fU = { uT: { value: 0 }, uScale: { value: 400 }, uO: { value: 0 }, map: { value: mkTex([[0, 'rgba(255,240,170,1)'], [.4, 'rgba(255,140,40,.8)'], [1, 'rgba(255,60,0,0)']]) } };
  const sU = { uT: { value: 0 }, uScale: { value: 400 }, uO: { value: 0 }, map: { value: mkTex([[0, 'rgba(60,46,40,.6)'], [1, 'rgba(60,46,40,0)']]) } };
  const fPos = new Float32Array(Math.max(1, FN) * 3), fPh = new Float32Array(Math.max(1, FN)); fireSpots.forEach(([x, y, z], i) => { fPos.set([x, y + 1, z], i * 3); fPh[i] = Math.random(); });
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3)); fGeo.setAttribute('aPh', new THREE.BufferAttribute(fPh, 1));
  const flames = new THREE.Points(fGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: fU,
    vertexShader: 'uniform float uT, uScale; attribute float aPh; varying float vQ; void main(){ float ph = fract(aPh + uT*.9); vQ = 1.-ph; vec3 p = position; p.y += ph*7.; p.x += sin(uT*6. + aPh*40.)*.7; vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = 11.*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uO; varying float vQ; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(1., .35+vQ*.5, vQ*.2, t.a*uO); }' }));
  flames.frustumCulled = false; scene.add(flames);
  const SN = 60, sP = new Float32Array(SN * 3), sPh = new Float32Array(SN); for (let i = 0; i < SN; i++) { const s = fireSpots[(i * 3) % Math.max(1, FN)] || [0, 0, 0]; sP.set(s, i * 3); sPh[i] = i / SN; }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sP, 3)); sGeo.setAttribute('aPh', new THREE.BufferAttribute(sPh, 1));
  const smoke = new THREE.Points(sGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: sU,
    vertexShader: 'uniform float uT, uScale; attribute float aPh; void main(){ float ph = fract(aPh + uT*.07); vec3 p = position + vec3(ph*30., 8.+ph*90., sin(aPh*50.)*8.); vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = 28.*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uO; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(t.rgb, t.a*uO); }' }));
  smoke.frustumCulled = false; scene.add(smoke);

  /* ---- objets du plan d'actions ---- */
  const plan = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; plan.forEach(g => scene.add(g));
  const planMats = [[], [], []];
  const pm = (ph, color, extra = {}) => { const m = new THREE.MeshLambertMaterial(Object.assign({ color, transparent: true, opacity: 0 }, extra)); planMats[ph].push(m); return m; };
  const iso = (offset, step, side, thrMul, maxN, seed) => { const out = []; let rs = seed; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    for (let j = 6; j < N - 6; j++) for (let i = 6; i < N - 6; i++) { const k = idx3(i, j), x = pos[k * 3], z = pos[k * 3 + 2]; if (SIDE[k] !== side || ONPATH[k] > .01) continue; const g = SG[k]; if (g < .1 || g > .55) continue; if (Math.hypot(x - PAD.x, z - PAD.z) < PAD.r * 1.8) continue; if (PONDS.some(p => Math.hypot(x - p.x, z - p.z) < p.r)) continue;
      const h = HG[k] + offset, f = h / step, d = Math.abs(f - Math.round(f)) * step; if (d < g * cell * thrMul && rnd() < .55) out.push([x, z]); }
    while (out.length > maxN) out.splice(Math.floor(rnd() * out.length), 1); return out; };
  const m4 = new THREE.Matrix4(), qI = new THREE.Quaternion(), sV = new THREE.Vector3(), pV = new THREE.Vector3();
  { const spots = iso(3.5, 7, -1, .5, 230, 7), blob = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), pm(0, 0x4a95c8, { emissive: 0x123a55 }), spots.length);
    spots.forEach(([x, z], i) => { pV.set(x, heightAt(x, z) + .5, z); sV.set(2.6, .8, 1.6); m4.compose(pV, qI, sV); blob.setMatrixAt(i, m4); }); plan[0].add(blob);
    const sp2 = iso(3.5, 7, 1, .5, 120, 19), b2 = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), planMats[0][0], sp2.length); sp2.forEach(([x, z], i) => { pV.set(x, heightAt(x, z) + .5, z); sV.set(2.6, .8, 1.6); m4.compose(pV, qI, sV); b2.setMatrixAt(i, m4); }); plan[0].add(b2); }
  { const spots = iso(0, 7, -1, .45, 240, 31).concat(iso(0, 7, 1, .45, 90, 41)), hm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), pm(1, 0x2f6a2c), spots.length), c = new THREE.Color();
    spots.forEach(([x, z], i) => { const r = 2.1 + Math.random() * 1.1; pV.set(x, heightAt(x, z) + r * .85, z); sV.set(r, r * 1.25, r); m4.compose(pV, qI, sV); hm.setMatrixAt(i, m4); });
    hm.castShadow = true; plan[1].add(hm); }
  PONDS.forEach(p => { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r * .62, 28), pm(1, 0x4aa3d0, { emissive: 0x174a66 })); m.rotation.x = -Math.PI / 2; m.position.set(p.x, heightAt(p.x, p.z) + p.d * .5, p.z); plan[1].add(m); });
  { const b = new THREE.Mesh(new THREE.BoxGeometry(34, 3.4, 20), pm(2, 0xa59a8a)); b.position.set(PAD.x, padH + 1.3, PAD.z); b.castShadow = true; plan[2].add(b);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(30, 16), pm(2, 0x4aa3d0, { emissive: 0x174a66 })); w.rotation.x = -Math.PI / 2; w.position.set(PAD.x, padH + 3.1, PAD.z); plan[2].add(w); }
  const RECH = { x: -20, z: -30 }; const rechArrows = [];
  { const h0 = heightAt(RECH.x, RECH.z), cy = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 22, 10), pm(2, 0xd2542b, { emissive: 0x5a1a08 })); cy.position.set(RECH.x, h0 + 2, RECH.z); plan[2].add(cy);
    const am = pm(2, 0x4aa3d0, { emissive: 0x174a66 }); for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6, 8), am); a.rotation.x = Math.PI; a.position.set(RECH.x, h0 - 8 - i * 9, RECH.z); a.userData.y0 = a.position.y; rechArrows.push(a); plan[2].add(a); } }
  // capteurs
  const sensors = new THREE.Group(); scene.add(sensors); const sensorMats = [];
  [[-90, -70], [-30, 70], [60, -30], [100, 100], [-110, 90], [20, 20]].forEach(([x, z]) => { const h = heightAt(x, z), g = new THREE.Group(); g.position.set(x, h, z);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }); sensorMats.push(m);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 11, 6), m); post.position.y = 5.5; g.add(post);
    const head = new THREE.Mesh(new THREE.SphereGeometry(2, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3f86b3, transparent: true, opacity: 0 })); head.position.y = 12; sensorMats.push(head.material); g.add(head);
    const rm = new THREE.MeshBasicMaterial({ color: 0x3f86b3, transparent: true, opacity: 0, side: THREE.DoubleSide }); sensorMats.push(rm); const ring = new THREE.Mesh(new THREE.RingGeometry(3, 3.6, 24), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 12; ring.userData.ring = true; g.add(ring); sensors.add(g); });

  /* ================= STATISTIQUES (calculées sur la parcelle) ================= */
  let sMax = 0, pSteep = [0, 0], dMax = 0, pDry = [0, 0], fMax = 0, pFire = [0, 0], sumS = 0, cnt = 0;
  const comp = []; for (let j = 8; j < N - 8; j++) for (let i = 8; i < N - 8; i++) { const k = idx3(i, j), x = pos[k * 3], z = pos[k * 3 + 2]; sumS += SG[k]; cnt++;
    if (SG[k] > sMax && ONPATH[k] < .01 && Math.hypot(x - PAD.x, z - PAD.z) > PAD.r * 1.9 && PONDS.every(p => Math.hypot(x - p.x, z - p.z) > p.r * 1.6)) { sMax = SG[k]; pSteep = [x, z]; }
    if (aRisk[k * 3 + 1] > dMax) { dMax = aRisk[k * 3 + 1]; pDry = [x, z]; }
    if (aRisk[k * 3 + 2] > fMax) { fMax = aRisk[k * 3 + 2]; pFire = [x, z]; }
    comp.push([Math.max(aRisk[k * 3], aRisk[k * 3 + 1] * .9, aRisk[k * 3 + 2]) + (SIDE[k] < 0 ? 0 : 0), x, z]); }
  comp.sort((a, b) => b[0] - a[0]); const prio = [comp[0]]; for (const c of comp) { if (prio.length >= 2) break; if (Math.hypot(c[1] - prio[0][1], c[2] - prio[0][2]) > 110) prio.push(c); }
  const dH = hMax - hMin, meanS = sumS / cnt, steepPct = Math.round(sMax * 100), meanPct = Math.round(meanS * 100);
  const wp = (z, frac, t) => { const h = heightAt(S, z); return px(S + 2, z, t, '', h - frac * (h - BOT)); };

  /* ================= ÉTAPES ================= */
  const px = (x, z, t, cls, y) => ({ x, z, t, cls, y });
  const corner = (x, z) => px(x, z, '');
  const STEPS = [
    { k: 'Parcours · Analyse d\'une parcelle', t: 'Voici votre parcelle, posée dans le vide.', b: 'Un bloc de territoire : 300 m × 300 m, une colline, un chemin qui serpente. FRANEA va l\'ausculter sous tous les angles pour savoir où agir.', name: 'Parcelle', cam: [38, 26, 650, 0, 12, 0], s: { outline: 1 },
      pins: [corner(-S, -S), corner(S, -S), corner(S, S), corner(-S, S), px(S, S, 'Limite de parcelle · 9 ha')], x: 'data0' },
    { k: 'Faites-la tourner', t: 'Lire le relief, sous tous les angles.', b: 'Pentes, creux, crêtes : la forme du terrain décide où l\'eau accélère et où elle s\'accumule. Les courbes de niveau révèlent les versants.', name: 'Relief', cam: [-140, 34, 560, 0, 14, 0], s: { contour: 1, outline: 1 },
      pins: [px(pHi[0], pHi[1], 'Point haut · +' + Math.round(hMax - hMin) + ' m'), px(pLo[0], pLo[1], 'Point bas · 0 m (référence)')], x: 'data1' },
    { k: 'Risque 01 · Ruissellement', t: 'Quand il pleut fort, l\'eau dévale.', b: 'Les perles bleues suivent le chemin que prendrait l\'eau, ligne de plus grande pente par ligne de plus grande pente. Les zones jaunes à rouges sont celles où elle s\'accélère le plus.', name: 'Ruissellement', cam: [Math.atan2(pSteep[0], pSteep[1]) / DEG + 20, 34, 300, pSteep[0] * .6, 20, pSteep[1] * .6], s: { R: 1, flow: 1, rain: 1 },
      pins: [px(pSteep[0], pSteep[1], 'Pente maximale · ' + steepPct + ' %', 'warn')] },
    { k: 'Risque 01 · Ruissellement', t: 'Le chemin de terre est une autoroute pour l\'eau.', b: 'Un sol compacté et nu infiltre très peu : le chemin concentre les écoulements et accélère l\'érosion. En bas de pente, l\'eau s\'accumule.', name: 'Accumulation', cam: [Math.atan2(accum[0], accum[1]) / DEG - 25, 30, 280, accum[0] * .5, 14, accum[1] * .5], s: { R: 1, flow: 1 },
      pins: [px(accum[0], accum[1], 'Zone d\'accumulation', 'warn'), px(pathX(20), 20, 'Chemin · écoulement rapide', 'warn')] },
    { k: 'Sous la surface', t: 'Regardez dans le sol.', b: 'La coupe montre ce que l\'on ne voit pas : une terre végétale fine, un sol argileux qui infiltre lentement, une nappe, puis la roche. Tout l\'enjeu est de faire pénétrer l\'eau jusque-là. (Coupe exagérée verticalement.)', name: 'Coupe de sol', cam: [90, 6, 400, 140, -10, 0], s: {},
      pins: [wp(-95, .05, 'Horizon A · terre végétale'), wp(-45, .22, 'Horizon B · sol argileux'), wp(5, .47, 'Nappe phréatique'), wp(55, .78, 'Roche mère')] },
    { k: 'Risque 02 · Sécheresse', t: 'L\'été, l\'eau manque.', b: 'Moins de réserve utile, plus d\'exposition : les secteurs en jaune puis orange sont les plus vulnérables au déficit d\'eau. La prairie dorée à droite en est le premier signe.', name: 'Sécheresse', cam: [Math.atan2(pDry[0], pDry[1]) / DEG + 15, 36, 330, pDry[0] * .5, 18, pDry[1] * .5], s: { D: 1, dry: 1 },
      pins: [px(pDry[0], pDry[1], 'Secteur le plus sec', 'warn')] },
    { k: 'Risque 03 · Incendie', t: 'Une herbe sèche est un combustible.', b: 'Végétation sèche, continue, sur des pentes exposées : un départ de feu se propage vite. Les flammes illustrent les secteurs les plus sensibles.', name: 'Incendie', cam: [Math.atan2(pFire[0], pFire[1]) / DEG - 20, 32, 320, pFire[0] * .55, 18, pFire[1] * .55], s: { F: 1, fire: 1 },
      pins: [px(pFire[0], pFire[1], 'Sensibilité maximale au feu', 'warn')] },
    { k: 'Méthode · Diagnostiquer', t: 'Où agir en priorité ?', b: 'Les trois risques sont combinés : les secteurs qui cumulent plusieurs menaces ressortent. C\'est là que l\'effort sera le mieux rentabilisé.', name: 'Diagnostic', cam: [-205, 32, 560, 0, 12, 0], s: { C: 1 },
      pins: [px(prio[0][1], prio[0][2], 'Zone prioritaire A', 'warn'), px(prio[1][1], prio[1][2], 'Zone prioritaire B', 'warn')] },
    { k: 'Méthode · Prescrire · Phase 1', t: 'Des gains rapides, sur les pentes.', b: 'Noues disposées le long des courbes de niveau : elles freinent l\'eau, la stockent et l\'infiltrent. Meilleur rapport coût/efficacité pour démarrer.', name: 'Phase 1', cam: [-70, 36, 330, -50, 18, -10], s: { plan: 1 }, pins: [px(-60, -20, 'Noues sur courbes de niveau')] },
    { k: 'Méthode · Prescrire · Phase 2', t: 'Un paysage qui travaille pour vous.', b: 'Haies sur les courbes de niveau, mares dans les creux : elles ralentissent l\'eau, protègent le sol et créent des points d\'eau utiles en cas de feu.', name: 'Phase 2', cam: [-30, 34, 330, -50, 14, 50], s: { plan: 2 }, pins: [px(PONDS[0].x, PONDS[0].z, 'Mare de rétention'), px(-95, -10, 'Haies')] },
    { k: 'Méthode · Prescrire · Phase 3', t: 'Sécuriser l\'eau pour l\'été.', b: 'Un stockage dimensionné avec sobriété, et un puits de recharge qui renvoie l\'eau d\'hiver vers la nappe.', name: 'Phase 3', cam: [25, 30, 360, 30, 10, 20], s: { plan: 3 }, pins: [px(PAD.x, PAD.z, 'Réserve de stockage'), px(RECH.x, RECH.z, 'Recharge de nappe')] },
    { k: 'Suivi', t: 'Mesurer ce qui change.', b: 'Capteurs d\'humidité et de débit, relevés de terrain : des indicateurs définis avant les travaux, suivis après, pour recaler le modèle.', name: 'Suivi', cam: [150, 32, 520, 0, 12, 0], s: { plan: 3, sensors: 1 }, pins: [px(60, -30, 'Capteur · humidité du sol'), px(-30, 70, 'Capteur · débit'), px(100, 100, 'Capteur · niveau de la réserve')] },
    { k: 'Le résultat', t: 'Une parcelle qui retient l\'eau et freine le feu.', b: 'Moins de ruissellement, des sols qui gardent l\'eau, des coupures qui protègent. Et des chiffres pour le prouver.', name: 'Résultat', cam: [405, 27, 620, 0, 12, 0], s: { plan: 3, sensors: 1, green: 1 }, pins: [], x: 'result' },
  ];
  const NS = STEPS.length;
  const BG = { day: '#fbdfaf', storm: '#d3d6d6', dry: '#f4c872', fire: '#e69a62', ok: '#e6efcf' };
  STEPS[0].bg = 'day'; STEPS[2].bg = 'storm'; STEPS[3].bg = 'storm'; STEPS[5].bg = 'dry'; STEPS[6].bg = 'fire'; STEPS[12].bg = 'ok';
  // fond par défaut : hérite de l'étape précédente selon la table
  let bgCur = 'day'; STEPS.forEach(s => { if (s.bg) bgCur = s.bg; else s.bg = bgCur; });
  STEPS[1].bg = 'day'; STEPS[4].bg = 'day'; STEPS[7].bg = 'day'; for (let i = 8; i <= 11; i++) STEPS[i].bg = 'day';

  /* ---- pins DOM ---- */
  const pinsEl = $('#pins'), pinEls = [];
  const SVG = '<svg viewBox="0 0 30 40"><path d="M15 1C7.3 1 1 7 1 14.6 1 24.6 15 39 15 39S29 24.6 29 14.6C29 7 22.7 1 15 1Z" fill="#4f93bd" stroke="#2f6d93" stroke-width="1.2"/><circle cx="15" cy="14.5" r="5.3" fill="#fff"/></svg>';
  STEPS.forEach((st, si) => st.pins.forEach(pn => { const e = document.createElement('div'); e.className = 'pin' + (pn.cls ? ' ' + pn.cls : ''); e.innerHTML = SVG + (pn.t ? '<span class="tip">' + pn.t + '</span>' : ''); pinsEl.appendChild(e);
    const y = pn.y !== undefined ? pn.y : heightAt(pn.x, pn.z) + 1; pinEls.push({ e, step: si, v: new THREE.Vector3(pn.x, y, pn.z) }); }));

  /* ---- carte d'informations ---- */
  const $card = $('#card'), cK = $('#cKick'), cT = $('#cTitle'), cB = $('#cBody'), cX = $('#cExtra');
  const fillCard = (i) => { const s = STEPS[i]; cK.textContent = s.k; cT.textContent = s.t; cB.textContent = s.b; cX.innerHTML = '';
    if (s.x === 'data0') cX.innerHTML = `<div class="data"><div><b>9 ha</b><span>surface simulée</span></div><div><b>${Math.round(dH)} m</b><span>dénivelé</span></div><div><b>${meanPct} %</b><span>pente moyenne</span></div></div>`;
    if (s.x === 'data1') cX.innerHTML = `<div class="data"><div><b>+${Math.round(dH)} m</b><span>entre le point bas et le point haut</span></div><div><b>${meanPct} %</b><span>pente moyenne</span></div><div><b>${steepPct} %</b><span>pente maximale</span></div></div>`;
    if (s.x === 'result') cX.innerHTML = '<div class="data"><div><b>−35 %</b><span>ruissellement de pointe</span></div><div><b>×2</b><span>infiltration sur sols restaurés</span></div><div><b>−40 %</b><span>surface exposée au feu</span></div></div><p class="fine">Ordres de grandeur d\'une simulation illustrative. Les résultats réels dépendent de chaque territoire et sont mesurés après travaux.</p><div class="btnrow"><a class="btn" href="../proto2/#contact">Demander un diagnostic</a><button class="btn alt" id="again">Revoir le parcours</button></div>';
    const ag = $('#again'); if (ag) ag.onclick = () => scrollTo({ top: 0, behavior: 'smooth' }); };
  const railEl = $('#rail'); STEPS.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', s.name); b.innerHTML = `<span>${s.name}</span>`; b.onclick = () => { if (mode === 'guided') scrollTo({ top: i / (NS - 1) * maxScroll(), behavior: 'smooth' }); }; railEl.appendChild(b); });
  const railBtns = [...railEl.children];

  let mode = 'guided', stepIdx = -1, freeStep = 0;
  const setState = (i) => { const st = STEPS[i].s; Object.keys(P).forEach(k => { T[k] = st[k] ?? 0; }); document.body.style.backgroundColor = BG[STEPS[i].bg]; pinEls.forEach(p => p.e.classList.toggle('show', p.step === i)); };
  const goStep = (i) => { if (i === stepIdx) return; stepIdx = i; $card.classList.add('swap'); setTimeout(() => { fillCard(i); $card.classList.remove('swap'); }, 220); railBtns.forEach((b, j) => b.classList.toggle('on', j === i)); setState(i); };

  /* ================= CAMÉRA ================= */
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let prog = 0, progTarget = 0, mx = 0, my = 0;
  const camAt = (t) => { const i = Math.min(NS - 2, Math.floor(t)), f = sstep(0, 1, t - i), a = STEPS[i].cam, b = STEPS[i + 1].cam; return a.map((v, k) => lerp(v, b[k], f)); };
  const FR = { az: 38, el: 26, d: 650, t: new THREE.Vector3(0, 12, 0) };
  const place = (az, el, d, tx, ty, tz) => { const a = az * DEG, e = el * DEG; camera.position.set(tx + d * Math.cos(e) * Math.sin(a), ty + d * Math.sin(e), tz + d * Math.cos(e) * Math.cos(a)); camera.lookAt(tx, ty, tz); };
  const FREE = [['Parcelle', 0], ['Courbes de niveau', 1], ['Ruissellement', 2], ['Sécheresse', 5], ['Incendie', 6], ['Diagnostic', 7], ['Plan d\'actions', 10], ['Après travaux', 12]];
  const chipsEl = $('#chips'); const fillChips = () => { chipsEl.innerHTML = ''; FREE.forEach(([n, s]) => { const b = document.createElement('button'); b.textContent = n; b.className = freeStep === s ? 'on' : ''; b.onclick = () => { freeStep = s; setState(s); fillChips(); }; chipsEl.appendChild(b); }); };
  const enterFree = () => { mode = 'free'; document.body.classList.add('free'); const c = camAt(clamp(prog, 0, 1) * (NS - 1)); FR.az = c[0]; FR.el = c[1]; FR.d = c[2]; FR.t.set(c[3], c[4], c[5]); $('#bGuided').classList.remove('on'); $('#bFree').classList.add('on'); pinEls.forEach(p => p.e.classList.remove('show')); setState(freeStep); fillChips(); };
  const exitFree = () => { mode = 'guided'; document.body.classList.remove('free'); $('#bGuided').classList.add('on'); $('#bFree').classList.remove('on'); scrollTo({ top: progTarget * maxScroll(), behavior: 'instant' }); stepIdx = -1; };
  $('#bGuided').onclick = () => mode === 'free' && exitFree(); $('#bFree').onclick = () => mode === 'guided' && enterFree();
  let drag = false, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => { if (mode !== 'free') return; drag = true; lx = e.clientX; ly = e.clientY; document.body.classList.add('drag'); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; if (!drag) return; FR.az -= (e.clientX - lx) * .4; FR.el = clamp(FR.el + (e.clientY - ly) * .3, 3, 88); lx = e.clientX; ly = e.clientY; });
  const endDrag = () => { drag = false; document.body.classList.remove('drag'); }; canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (e) => { if (mode !== 'free') return; e.preventDefault(); FR.d = clamp(FR.d * Math.exp(e.deltaY * .0012), 110, 1100); }, { passive: false });

  /* ================= BOUCLE ================= */
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < 760 ? 44 : (w / h < 1.2 ? 40 : 32); if (w > 900) camera.setViewOffset(w, h, -w * .1, 0, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); fU.uScale.value = sU.uScale.value = beadU.uScale.value = h * pixelRatio * .5; };
  addEventListener('resize', resize); resize();
  addEventListener('scroll', () => { if (mode === 'guided') progTarget = clamp(scrollY / maxScroll()); $('#hint').classList.toggle('hide', scrollY > 40); }, { passive: true });
  let loaderHidden = false, accT = 0, accN = 0, perfCool = 2;
  const perf = (dt) => { accT += dt; accN++; perfCool -= dt; if (accN >= 40) { const fps = accN / accT; accT = accN = 0; if (perfCool <= 0) { if (fps < 42 && pixelRatio > .7) { pixelRatio = Math.max(.7, pixelRatio - .2); resize(); perfCool = 1.5; } else if (fps > 57 && pixelRatio < maxPR) { pixelRatio = Math.min(maxPR, pixelRatio + .1); resize(); perfCool = 3; } } } };
  const SNAP = new URLSearchParams(location.search).has('p'); let snapped = false;
  { const qp = new URLSearchParams(location.search).get('p'); if (qp !== null) { progTarget = prog = clamp(parseFloat(qp)); $('#loader').style.display = 'none'; } }
  let last = performance.now(), time = 0; renderer.shadowMap.needsUpdate = true;
  const v3 = new THREE.Vector3();
  const frame = (now) => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
    let planMoving = false;
    for (const k in P) { const d = T[k] - P[k]; if (Math.abs(d) > .002) { P[k] += d * Math.min(1, dt * 2.4); if (k === 'plan') planMoving = true; } else P[k] = T[k]; }
    TU.uR.value = P.R; TU.uD.value = P.D; TU.uF.value = P.F; TU.uC.value = P.C; TU.uDry.value = P.dry; TU.uGreen.value = P.green; TU.uContour.value = P.contour;
    // caméra
    if (mode === 'guided') {
      prog += (progTarget - prog) * Math.min(1, dt * 3.2);
      const c = camAt(prog * (NS - 1)); place(c[0] + mx * 6, c[1] - my * 4, c[2], c[3], c[4], c[5]);
      goStep(Math.round(clamp(prog * (NS - 1), 0, NS - 1)));
      if (SNAP && !snapped && stepIdx >= 0) { snapped = true; for (const k in P) P[k] = T[k]; planMoving = true; }
    } else { place(FR.az, FR.el, FR.d, FR.t.x, FR.t.y, FR.t.z); }
    // objets du plan : fondu par phase
    for (let i = 0; i < 3; i++) { const w = clamp(P.plan - i); planMats[i].forEach(m => { m.opacity = w * .97; }); plan[i].visible = w > .01; }
    if (planMoving) renderer.shadowMap.needsUpdate = true;
    rechArrows.forEach((a, i) => { a.position.y = a.userData.y0 + Math.sin(time * 3 + i) * 2; });
    // effets
    beadU.uO.value = P.flow; beadU.uT.value = time; beads.visible = P.flow > .01; flowLines.material.opacity = P.flow * .38; flowLines.visible = P.flow > .01;
    rainMat.uniforms.uO.value = P.rain * .6; rainMat.uniforms.uT.value = time; rain.visible = P.rain > .01;
    fU.uO.value = P.fire * .95; sU.uO.value = P.fire * .8; fU.uT.value = sU.uT.value = time; flames.visible = smoke.visible = P.fire > .01;
    outline.material.opacity = P.outline; outline.visible = P.outline > .01;
    sensorMats.forEach(m => { m.opacity = P.sensors; }); sensors.visible = P.sensors > .01;
    sensors.children.forEach((g, i) => g.children.forEach(c => { if (c.userData.ring) { const s = 1 + ((time * .8 + i * .3) % 1) * 3; c.scale.set(s, s, s); } }));
    // pins
    const w = innerWidth, h = innerHeight, show = mode === 'guided' ? stepIdx : freeStep;
    pinEls.forEach(p => { if (p.step !== show) return; v3.copy(p.v).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.15 && Math.abs(v3.y) < 1.15; p.e.style.transform = `translate(${(v3.x * .5 + .5) * w}px, ${(-v3.y * .5 + .5) * h}px) translate(-15px, -100%)`; p.e.style.visibility = vis ? 'visible' : 'hidden'; });
    renderer.render(scene, camera); perf(dt);
    if (!loaderHidden) { loaderHidden = true; $('#loader').classList.add('done'); }
    requestAnimationFrame(frame);
  };
  fillCard(0); goStep(0); requestAnimationFrame(frame);
}, 60);
