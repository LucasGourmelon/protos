setTimeout(() => {
  const $ = (s) => document.querySelector(s);
  const fail = (msg) => { const l = $('#loader'); l.classList.remove('done'); l.querySelector('span').innerHTML = msg; l.querySelector('b').style.opacity = .6; };
  addEventListener('error', (e) => fail('Une erreur est survenue : ' + e.message));
  if (typeof THREE === 'undefined') { fail('Impossible de charger la bibliothèque 3D (une connexion internet est nécessaire).'); return; }
  { const t = document.createElement('canvas'); if (!(t.getContext('webgl2') || t.getContext('webgl'))) { fail('Votre navigateur n\'affiche pas la 3D (WebGL indisponible).<br>Ouvrez cette page dans Chrome ou Firefox.<br><br><a href="../proto1/" style="color:#f1b24a">Voir la version illustrée du site</a>'); return; } }
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* ================= CONTENU ================= */
  const STEPS = [
    { k: 'Parcours · Modèle numérique de terrain', t: 'Une vallée, trois menaces.', b: "Suivez le cours de l'eau. Au fil de la descente, FRANEA vous montre ce que le modèle lit du territoire, ce qu'il recommande, et ce que cela change.", name: 'Départ',
      cam: [0, 70, 0, 0, 170], s: {}, labels: [['Amont du bassin', 0, -440, 18]] },
    { k: 'Lire le territoire', t: "Tout commence par la forme du terrain.", b: "Pentes, versants, chemins de l'eau : le relief décide où l'eau accélère et où elle s'accumule. Les versants cultivés, la forêt et la rivière forment un même système.", name: 'Relief',
      cam: [0, 48, 0, 10, 130], s: {}, labels: [['Versants cultivés', -105, -380, 26], ['Forêt de versant', 120, -370, 40], ['Rivière', 0, -395, 4]] },
    { k: 'Risque 01 · Ruissellement', t: "Quand il pleut fort, l'eau dévale.", b: "Sur des sols nus ou tassés, la pluie ne s'infiltre plus : elle ruisselle, creuse des ravines et emporte la terre fertile. Les zones hachurées en diagonale, d'autant plus denses que le risque est fort, sont celles où l'eau se concentre.", name: 'Ruissellement',
      cam: [-60, 40, -95, -6, 80], s: { R: 1, rain: 1, sky: 'storm' }, labels: [['Ruissellement concentré', -100, -300, 14, 'warn'], ['Sols nus · érosion', -118, -262, 10, 'warn']] },
    { k: 'Risque 01 · En aval', t: 'En aval, les crues arrivent vite.', b: "L'eau accumulée en amont arrive en quelques heures sur les villages : crues éclair, coulées de boue, routes coupées. Chaque aménagement en amont protège ce qui est en aval.", name: 'Crues',
      cam: [10, 32, 55, -4, 120], s: { R: 1, rain: .7, sky: 'storm' }, labels: [['Village exposé', 66, -185, 14, 'warn']] },
    { k: 'Risque 02 · Sécheresse', t: "L'été, la vallée se vide.", b: "Les mêmes sols qui laissaient filer l'eau en hiver n'en gardent pas pour l'été : rivière à l'étiage, cultures en tension, nappe qui baisse.", name: 'Sécheresse',
      cam: [0, 40, 0, 6, 110], s: { D: 1, dry: 1, riverW: .28, sky: 'dry' }, labels: [['Rivière à l\'étiage', 0, -90, 3, 'warn'], ['Sols secs', -80, -130, 12, 'warn']] },
    { k: 'Risque 03 · Incendie', t: 'Et le feu trouve son combustible.', b: "Une végétation sèche et continue sur des pentes exposées propage le feu à grande vitesse. Sans coupure ni point d'eau, un départ devient un sinistre.", name: 'Incendie',
      cam: [-10, 38, 90, 14, 90], s: { F: 1, fire: 1, riverW: .5, sky: 'fire' }, labels: [['Forêt sèche · feu de pente', 105, -30, 32, 'warn'], ['Interface habitat-forêt', 78, -150, 22, 'warn']] },
    { k: 'Méthode · Lire', t: 'FRANEA croise sept couches de données.', b: "Données ouvertes et connaissance locale, assemblées dans un seul modèle de territoire pour calculer chaque risque à la maille fine.", name: 'Données',
      cam: [0, 60, 0, 8, 130], s: { scan: 1, sky: 'night' }, extra: 'chips',
      labels: [['Relief', -150, 55, 70, 'dark'], ['Sols', -90, 85, 30, 'dark'], ['Occupation du sol', -40, 130, 46, 'dark'], ['Hydrologie', 0, 40, 10, 'dark'], ['Climat', 30, 70, 120, 'dark'], ['Végétation', 120, 105, 55, 'dark'], ['Catastrophes passées', 60, 160, 20, 'dark']] },
    { k: 'Méthode · Diagnostiquer', t: "Où agir en priorité ?", b: "Les trois risques sont combinés en une carte. Les secteurs qui cumulent plusieurs menaces — et où l'effort sera le mieux rentabilisé — ressortent.", name: 'Diagnostic',
      cam: [0, 66, 0, 6, 120], s: { C: 1, sky: 'night' }, labels: [['Zone prioritaire A · ruissellement + sécheresse', -105, 120, 24, 'warn'], ['Zone prioritaire B · feu', 110, 80, 40, 'warn']] },
    { k: 'Méthode · Prescrire · Phase 1', t: 'Des gains rapides, visibles dès les premières pluies.', b: "Noues et fossés placés sur les chemins d'écoulement les plus actifs : le meilleur rapport coût/efficacité pour démarrer.", name: 'Phase 1',
      cam: [10, 42, -85, -4, 90], s: { plan: 1, sky: 'day' }, labels: [['Noues sur courbes de niveau', -88, 205, 18], ['Fossé vers la rivière', -50, 238, 6]] },
    { k: 'Méthode · Prescrire · Phase 2', t: 'Un paysage qui travaille pour vous.', b: "Haies sur les courbes de niveau, sols restaurés, mares, et coupure de combustible là où la sensibilité au feu est la plus forte.", name: 'Phase 2',
      cam: [0, 44, -40, 6, 100], s: { plan: 2, soil: 1, sky: 'day' }, labels: [['Haies', -112, 260, 12], ['Sols restaurés', -60, 290, 8], ['Mare', 32, 258, 4], ['Coupure de combustible', 120, 270, 40]] },
    { k: 'Méthode · Prescrire · Phase 3', t: "Sécuriser l'eau pour les années à venir.", b: "Stockage dimensionné avec sobriété et recharge de nappe sur les sites où le gisement le justifie, une fois les premières actions engagées.", name: 'Phase 3',
      cam: [5, 46, -60, 4, 100], s: { plan: 3, soil: 1, sky: 'day' }, labels: [['Réserve de stockage', -105, 345, 10], ['Recharge de nappe', 30, 332, 26]] },
    { k: 'Suivi', t: 'Mesurer ce qui change.', b: "Capteurs d'humidité, de débit et relevés de terrain : des indicateurs sont définis avant les travaux, suivis après, et le modèle est recalé sur les mesures.", name: 'Suivi',
      cam: [0, 50, 0, 4, 120], s: { plan: 3, soil: 1, sensors: 1, sky: 'day' }, labels: [['Capteur · débit', 0, 435, 16], ['Capteur · humidité du sol', -60, 425, 18], ['Capteur · humidité du sol', 65, 445, 18]] },
    { k: 'Le résultat', t: "Une vallée qui retient l'eau et freine le feu.", b: "Moins de ruissellement, des sols qui gardent l'eau, une rivière plus régulière, des coupures qui protègent. Et des chiffres pour le prouver.", name: 'Résultat',
      cam: [25, 75, -10, 12, 220], s: { plan: 3, soil: 1, sensors: 1, green: 1, riverW: 1.25, sky: 'bright' }, extra: 'result', labels: [] },
  ];
  const N = STEPS.length;

  /* ================= BRUIT / TERRAIN ================= */
  const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); };
  const fbm = (x, y, sd = 0) => { let s = 0, a = .5, f = 1; for (let o = 0; o < 4; o++) { s += a * vnoise(x * f + sd * 17.3, y * f + sd * 9.1); f *= 2; a *= .5; } return s / .9375; };

  const ZMIN = -560, ZMAX = 560, XMIN = -260, XMAX = 260;
  const meander = (z) => 28 * Math.sin(z * .011) + 10 * Math.sin(z * .027 + 1);
  const floorAt = (z) => 8 - z * .012;
  const heightAt = (x, z) => {
    const d = x - meander(z), ad = Math.abs(d), ex = Math.max(ad - 35, 0);
    const n = fbm(x * .008 + 10, z * .008);
    let h = floorAt(z) + .0034 * ex * ex * (.7 + n * .8) + (n - .5) * 10 * Math.min(1, ad / 80) + (fbm(x * .03, z * .03, 2) - .5) * 3 * Math.min(1, ad / 40);
    h -= 3.2 * Math.exp(-((d / 9) ** 2));
    return h;
  };
  const gradAt = (x, z) => { const e = 2, dx = (heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), dz = (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e); return Math.hypot(dx, dz); };
  const patchId = (x, z) => Math.floor(hash(Math.floor((x + z * .35) / 42), Math.floor(z / 58)) * 4);
  // couverture : 0 prairie, 1-2 champs, 3 forêt, 4 roche
  const coverAt = (x, z, g, hh) => {
    const d = x - meander(z), ad = Math.abs(d), up = (hh === undefined ? heightAt(x, z) : hh) - floorAt(z);
    if (g > .85) return 4;
    if (x > meander(z) + 40 && z > -220 && z < -140 && ad < 110) return 0; // village
    const nf = fbm(x * .012, z * .012, 3) + (d > 0 ? .13 : -.06);
    if (nf > .52 && up > 10 && ad > 45) return 3;
    if (g < .3 && ad > 14 && ad < 135) return 1 + (patchId(x, z) % 2);
    return 0;
  };

  /* ================= THREE ================= */
  const canvas = $('#gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  let pixelRatio = Math.min(devicePixelRatio, 1.5), maxPR = pixelRatio; renderer.setPixelRatio(pixelRatio);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xbcd8e0, .0017);
  const camera = new THREE.PerspectiveCamera(60, 1, 1, 3000);
  const hemi = new THREE.HemisphereLight(0xdfeeff, 0x4a5a3a, .95); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, .9); sun.position.set(-250, 380, -150); scene.add(sun);
  const fireLight = new THREE.PointLight(0xff7a2a, 0, 260); scene.add(fireLight);

  // ciel (dégradé)
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x6fa8d6) }, bot: { value: new THREE.Color(0xdfeaf0) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 p; void main(){ float h = clamp(normalize(p).y*1.4+.1,0.,1.); gl_FragColor = vec4(mix(bot, top, pow(h,.7)),1.); }',
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 12), skyMat); scene.add(sky);

  /* ---------- terrain (couleurs calculées sur le GPU) ---------- */
  const NX = 170, NZ = 380;
  const vcount = (NX + 1) * (NZ + 1);
  const pos = new Float32Array(vcount * 3), baseCol = new Float32Array(vcount * 3), aRisk = new Float32Array(vcount * 3), aMisc = new Float32Array(vcount * 2);
  const hexc = (h) => new THREE.Color(h);
  const C = { meadow: [hexc(0x6f9a4f), hexc(0x7da857), hexc(0x5f8c46)], f1: hexc(0xcbb05c), f2: hexc(0x86a758), f3: hexc(0xb08a5a), f4: hexc(0xc2b77c), forest: hexc(0x3c6a38), rock: hexc(0x8d8b82), snow: hexc(0xcfd3cf) };
  {
    const HG = new Float32Array(vcount), dxs = (XMAX - XMIN) / NX, dzs = (ZMAX - ZMIN) / NZ;
    for (let j = 0, k = 0; j <= NZ; j++) { const z = lerp(ZMIN, ZMAX, j / NZ); for (let i = 0; i <= NX; i++, k++) HG[k] = heightAt(lerp(XMIN, XMAX, i / NX), z); }
    let k = 0;
    for (let j = 0; j <= NZ; j++) {
      const z = lerp(ZMIN, ZMAX, j / NZ);
      for (let i = 0; i <= NX; i++, k++) {
        const x = lerp(XMIN, XMAX, i / NX), y = HG[k];
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        const il = Math.max(0, i - 1), ir = Math.min(NX, i + 1), jl = Math.max(0, j - 1), jr = Math.min(NZ, j + 1);
        const gx = (HG[j * (NX + 1) + ir] - HG[j * (NX + 1) + il]) / ((ir - il) * dxs), gz = (HG[jr * (NX + 1) + i] - HG[jl * (NX + 1) + i]) / ((jr - jl) * dzs);
        const g = Math.hypot(gx, gz), cv = coverAt(x, z, g, y), d = x - meander(z), ad = Math.abs(d), up = y - floorAt(z);
        let col;
        if (cv === 4) col = up > 140 && g < 1.4 ? C.snow : C.rock;
        else if (cv === 3) col = C.forest;
        else if (cv >= 1) { col = [C.f1, C.f2, C.f3, C.f4][patchId(x, z)]; aMisc[k * 2] = 1; }
        else col = C.meadow[Math.floor(hash(Math.floor(x / 20), Math.floor(z / 20)) * 3)];
        aMisc[k * 2 + 1] = cv === 4 ? 1 : 0;
        const sh = .93 + fbm(x * .05, z * .05, 6) * .14;
        baseCol[k * 3] = col.r * sh; baseCol[k * 3 + 1] = col.g * sh; baseCol[k * 3 + 2] = col.b * sh;
        const n1 = fbm(x * .01 + 5, z * .01), n2 = fbm(x * .02, z * .02, 9);
        const field = cv === 1 || cv === 2;
        aRisk[k * 3] = clamp(g * 2.4 * (field ? 1.25 : cv === 3 ? .3 : .8) + (field ? .12 : 0));
        aRisk[k * 3 + 1] = clamp(.2 + .75 * n1 + (field ? .18 : 0) + (up > 40 ? .1 : 0) - .55 * Math.exp(-((ad / 38) ** 2)));
        aRisk[k * 3 + 2] = cv === 3 ? clamp(.5 + .6 * n2 + g * .5) : clamp(.1 * n2 + (cv === 0 && d > 0 ? .12 : 0));
      }
    }
  }
  const idx = new Uint32Array(NX * NZ * 6);
  { let q = 0; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; } }
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tGeo.setAttribute('color', new THREE.BufferAttribute(baseCol, 3));
  tGeo.setAttribute('aRisk', new THREE.BufferAttribute(aRisk, 3));
  tGeo.setAttribute('aMisc', new THREE.BufferAttribute(aMisc, 2));
  tGeo.setIndex(new THREE.BufferAttribute(idx, 1)); tGeo.computeVertexNormals();
  const P = { R: 0, D: 0, F: 0, C: 0, dry: 0, green: 0, soil: 0, rain: 0, fire: 0, scan: 0, plan: 0, sensors: 0, riverW: 1 };
  const T = Object.assign({}, P);
  const TU = { uR: { value: 0 }, uD: { value: 0 }, uF: { value: 0 }, uC: { value: 0 }, uDry: { value: 0 }, uGreen: { value: 0 }, uSoil: { value: 0 }, uFog: { value: .002 }, uFogC: { value: new THREE.Color(0x050505) } };
  const terrainMat = new THREE.ShaderMaterial({
    uniforms: TU, extensions: { derivatives: true },
    vertexShader: `attribute vec3 aRisk; attribute vec2 aMisc; attribute vec3 color;
varying vec3 vW; varying vec3 vN; varying vec3 vRisk; varying vec2 vMisc; varying float vLum; varying float vDist;
void main(){ vW = position; vN = normal; vRisk = aRisk; vMisc = aMisc; vLum = dot(color, vec3(.3,.59,.11)); vec4 mv = modelViewMatrix*vec4(position,1.); vDist = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uR,uD,uF,uC,uDry,uGreen,uSoil,uFog; uniform vec3 uFogC;
varying vec3 vW; varying vec3 vN; varying vec3 vRisk; varying vec2 vMisc; varying float vLum; varying float vDist;
float sst(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float lineAA(float v, float w){ float d = abs(fract(v+.5)-.5); float fw = fwidth(v); return 1.-smoothstep(w*fw*.5, w*fw*1.5+1e-5, d); }
void main(){
  vec3 n = normalize(vN); float shade = clamp(dot(n, normalize(vec3(-.4,.8,-.3))),0.,1.);
  float base = .012 + shade*.085 + (vLum-.4)*.05;
  float fade = 1.-smoothstep(130.,420.,vDist);
  float gMinor = max(lineAA(vW.x/10.,1.), lineAA(vW.z/10.,1.)) * fade;
  float gMajor = max(lineAA(vW.x/50.,1.5), lineAA(vW.z/50.,1.5));
  float iso = lineAA(vW.y/9.,1.2) * fade * (1.-.55*uDry);
  float rR = uR*sst(.3,.85,vRisk.x), rD = uD*sst(.3,.85,vRisk.y), rF = uF*sst(.3,.85,vRisk.z);
  float rC = uC*sst(.3,.85,max(vRisk.x,max(vRisk.y*.9,vRisk.z)));
  float rv = max(max(rR,rD),max(rF,rC));
  float st1 = lineAA((vW.x+vW.z)/4.,1.3);
  float st2 = max(lineAA((vW.x-vW.z)/6.,1.1), lineAA((vW.x+vW.z)/6.,1.1));
  float st3 = lineAA(vW.z/3.5,1.3);
  float fade2 = 1.-smoothstep(170.,430.,vDist);
  float hatch = clamp(rR*st1 + rD*st2 + rF*st3 + rC*(st1*.7+st3*.5), 0., 1.) * fade2;
  float dots = 1.-smoothstep(.09,.16, length(fract(vW.xz/6.)-.5));
  float stip = uSoil*vMisc.x*dots*fade2*.4;
  float lum = base + rv*.2 + gMinor*.11*(1.+rv*2.5) + gMajor*.34 + iso*.2 + hatch*.6 + stip;
  lum *= 1. + uGreen*.25;
  vec3 col = vec3(clamp(lum,0.,1.));
  col = mix(col, uFogC, 1.-exp(-vDist*uFog));
  gl_FragColor = vec4(col,1.);
}`,
  });
  const terrain = new THREE.Mesh(tGeo, terrainMat);
  scene.add(terrain);

  /* ---------- rivière ---------- */
  const RN = 230;
  const rPos = new Float32Array(RN * 2 * 3), rOff = new Float32Array(RN * 2 * 3), rUv = new Float32Array(RN * 2 * 2), rIdx = [];
  for (let i = 0; i < RN; i++) {
    const z = lerp(ZMIN, ZMAX, i / (RN - 1)), cx = meander(z), dz = 2, tx = meander(z + dz) - meander(z - dz), len = Math.hypot(tx, 2 * dz), nx = (2 * dz) / len, nz = -tx / len, y = heightAt(cx, z) + 1.5;
    rPos.set([cx, y, z, cx, y, z], i * 6); rOff.set([-nx * 5, 0, -nz * 5, nx * 5, 0, nz * 5], i * 6);
    rUv[i * 4] = 0; rUv[i * 4 + 1] = i * .35; rUv[i * 4 + 2] = 1; rUv[i * 4 + 3] = i * .35;
    if (i < RN - 1) { const a = i * 2; rIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3)); rGeo.setAttribute('aOff', new THREE.BufferAttribute(rOff, 3)); rGeo.setAttribute('uv', new THREE.BufferAttribute(rUv, 2)); rGeo.setIndex(rIdx);
  const stripe = (() => { const c = document.createElement('canvas'); c.width = 32; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ececec'; x.fillRect(0, 0, 32, 64); x.fillStyle = 'rgba(0,0,0,.45)'; for (let i = 0; i < 6; i++) x.fillRect(4 + Math.random() * 20, Math.random() * 64, 3, 12); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const riverU = { uW: { value: 1 } };
  const riverMat = new THREE.MeshBasicMaterial({ map: stripe, side: THREE.DoubleSide, transparent: true, opacity: .92 });
  riverMat.onBeforeCompile = (sh) => {
    sh.uniforms.uW = riverU.uW;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOff; uniform float uW;').replace('#include <begin_vertex>', 'vec3 transformed = position + aOff * uW; transformed.y += (uW - 1.) * .6;');
  };
  const river = new THREE.Mesh(rGeo, riverMat); river.frustumCulled = false; scene.add(river);

  /* ---------- arbres ---------- */
  const trees = [];
  { let tries = 0; while (trees.length < 5200 && tries < 50000) { tries++; const x = lerp(XMIN, XMAX, Math.random()), z = lerp(ZMIN, ZMAX, Math.random()); const g = gradAt(x, z); if (coverAt(x, z, g) === 3 && Math.random() < .9) trees.push([x, heightAt(x, z), z, 6 + Math.random() * 6]); } }
  const treeGeo = new THREE.ConeGeometry(2.6, 1, 5, 1, true); treeGeo.translate(0, .5, 0);
  const treeMesh = new THREE.InstancedMesh(treeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: .33 }), trees.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); const col = new THREE.Color();
    trees.forEach((t, i) => { const sc = t[3]; p.set(t[0], t[1] - .5, t[2]); s.set(sc * .38, sc, sc * .38); m.compose(p, q, s); treeMesh.setMatrixAt(i, m); }); }
  scene.add(treeMesh);

  /* ---------- village ---------- */
  { const g = new THREE.Group(); const wallM = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }), roofM = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: .7 });
    for (let i = 0; i < 16; i++) { const z = -212 + hash(i, 4) * 60, x = meander(z) + 52 + hash(i, 5) * 44; const h = heightAt(x, z); const w = 7 + hash(i, 6) * 4, d = 8 + hash(i, 7) * 4;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), wallM); b.position.set(x, h + 3, z); b.rotation.y = (hash(i, 8) - .5) * .5; g.add(b);
      const r = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * .75, 4, 4), roofM); r.position.set(x, h + 8, z); r.rotation.y = b.rotation.y + Math.PI / 4; g.add(r); }
    scene.add(g); }

  /* ---------- courbes de niveau, haies, noues ---------- */
  const contourLine = (delta, side, z0, z1) => {
    const pieces = []; let cur = [];
    for (let z = z0; z <= z1; z += 4) {
      const c = meander(z), target = floorAt(z) + delta; let d = 0, found = false;
      for (d = 6; d < 230; d += 1) { if (heightAt(c + side * d, z) >= target) { found = true; break; } }
      const x = c + side * d, ok = found && gradAt(x, z) < .5 && coverAt(x, z, gradAt(x, z)) !== 3 && (!cur.length || Math.abs(x - cur[cur.length - 1][0]) < 9);
      if (ok) cur.push([x, z]); else { if (cur.length > 3) pieces.push(cur); cur = []; }
    }
    if (cur.length > 3) pieces.push(cur); return pieces;
  };
  const ribbon = (pts, w, yOff, mat) => {
    const n = pts.length, p = new Float32Array(n * 6), idxs = [];
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1, nx = -tz / l, nz = tx / l, [x, z] = pts[i];
      p.set([x - nx * w / 2, heightAt(x - nx * w / 2, z - nz * w / 2) + yOff, z - nz * w / 2, x + nx * w / 2, heightAt(x + nx * w / 2, z + nz * w / 2) + yOff, z + nz * w / 2], i * 6); if (i < n - 1) { const q = i * 2; idxs.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(p, 3)); gm.setIndex(idxs); gm.computeVertexNormals(); return new THREE.Mesh(gm, mat);
  };
  const mk = (color, extra = {}) => { const { emissive, ...rest } = extra; return new THREE.MeshBasicMaterial(Object.assign({ color, transparent: true, opacity: 0, side: THREE.DoubleSide }, rest)); };
  const plan = { p1: new THREE.Group(), p2: new THREE.Group(), p3: new THREE.Group() };
  const planMats = { p1: [], p2: [], p3: [] };
  const addTo = (ph, obj, mat) => { plan[ph].add(obj); if (!planMats[ph].includes(mat)) planMats[ph].push(mat); };
  Object.values(plan).forEach(g => scene.add(g));
  const noueMat = mk(0xffffff);
  [[14, -1], [32, -1]].forEach(([dl, sd]) => contourLine(dl, sd, -330, 400).forEach(pc => addTo('p1', ribbon(pc, 3.2, .6, noueMat), noueMat)));
  [-170, -20, 140, 300].forEach(z0 => { const pts = []; const c0 = meander(z0); for (let d = 6; d < 100; d += 4) pts.push([c0 - d, z0 + d * .15]); addTo('p1', ribbon(pts, 2.2, .5, noueMat), noueMat); });
  const hedgeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0 });
  { const spots = []; [[24, -1], [44, -1]].forEach(([dl, sd]) => contourLine(dl, sd, -330, 400).forEach(pc => { for (let i = 0; i < pc.length - 1; i++) for (let t = 0; t < 1; t += .5) spots.push([lerp(pc[i][0], pc[i + 1][0], t), lerp(pc[i][1], pc[i + 1][1], t)]); }));
    const hm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), hedgeMat, spots.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    spots.forEach(([x, z], i) => { const r = 2.2 + hash(i, 1) * 1.2; p.set(x, heightAt(x, z) + r * .8, z); s.set(r, r * 1.2, r); m.compose(p, q, s); hm.setMatrixAt(i, m); });
    addTo('p2', hm, hedgeMat); }
  // coupure de combustible
  { const mat = mk(0x8a8a8a); const pts = []; for (let z = -200; z <= 60; z += 6) { const c = meander(z); let d = 40; while (d < 200 && heightAt(c + d, z) < floorAt(z) + 45) d++; pts.push([c + d, z]); } addTo('p2', ribbon(pts, 13, .7, mat), mat); }
  // mares
  { const mat = mk(0xffffff); [[250, 34], [190, -38], [330, 40]].forEach(([z, side]) => { const x = meander(z) + side, m = new THREE.Mesh(new THREE.CircleGeometry(8, 20), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, heightAt(x, z) + .6, z); addTo('p2', m, mat); }); }
  // bassine
  { const mat = mk(0xdddddd, { wireframe: true }); const z = 345, px = meander(z) - 100; const m = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 18), mat); m.position.set(px, heightAt(px, z) + 1.4, z); addTo('p3', m, mat);
    const wm = mk(0x777777); const wt = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), wm); wt.rotation.x = -Math.PI / 2; wt.position.set(px, heightAt(px, z) + 3, z); addTo('p3', wt, wm); }
  // recharge
  const rechargeArrows = [];
  { const mat = mk(0xffffff, { wireframe: true }); const z = 332, x = meander(z) + 30, h = heightAt(x, z); const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 34, 10), mat); cyl.position.set(x, h + 5, z); addTo('p3', cyl, mat);
    const am = mk(0xffffff); for (let i = 0; i < 3; i++) { const a = new THREE.Mesh(new THREE.ConeGeometry(3, 7, 8), am); a.rotation.x = Math.PI; a.position.set(x, h - 4 - i * 6, z); a.userData.y0 = a.position.y; rechargeArrows.push(a); addTo('p3', a, am); } }

  /* ---------- capteurs ---------- */
  const sensors = new THREE.Group(); scene.add(sensors);
  const sensorMats = [];
  [[0, -300], [-75, -200], [70, -100], [0, 0], [-80, 100], [0, 200], [-60, 425], [65, 445], [0, 435]].forEach(([s, z]) => { const x = meander(z) + s, h = heightAt(x, z);
    const g = new THREE.Group(); g.position.set(x, h, z); const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }); sensorMats.push(m);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, 14, 6), m); post.position.y = 7; g.add(post);
    const head = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), m); head.position.y = 14.5; g.add(head);
    const rm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide }); sensorMats.push(rm); const ring = new THREE.Mesh(new THREE.RingGeometry(3, 3.6, 24), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 14.5; ring.userData.ring = true; g.add(ring); sensors.add(g); });

  /* ---------- pluie (animée sur le GPU) ---------- */
  const RAINN = 1400, rainPos = new Float32Array(RAINN * 6), rainEnd = new Float32Array(RAINN * 2);
  for (let i = 0; i < RAINN; i++) { const x = (Math.random() - .5) * 400, y = Math.random() * 160, z = (Math.random() - .5) * 400; rainPos.set([x, y, z, x, y, z], i * 6); rainEnd[i * 2] = 0; rainEnd[i * 2 + 1] = 1; }
  const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3)); rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(rainEnd, 1));
  const rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uO: { value: 0 } },
    vertexShader: 'uniform float uT; uniform vec3 uCam; attribute float aEnd; void main(){ vec3 p = position; p.y = mod(p.y - uT*160., 160.); p += vec3(-1.2,6.,0.)*aEnd; p += vec3(uCam.x, uCam.y-60., uCam.z); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform float uO; void main(){ gl_FragColor = vec4(.81,.88,.93,uO); }' });
  const rain = new THREE.LineSegments(rainGeo, rainMat); rain.frustumCulled = false; scene.add(rain);

  /* ---------- flammes et fumée (GPU) ---------- */
  const flameSpots = trees.filter(t => t[0] > meander(t[2]) + 45 && t[2] > -190 && t[2] < 40 && t[1] - floorAt(t[2]) > 12).filter((_, i) => i % 3 === 0).slice(0, 420);
  const FN = flameSpots.length;
  const mkTex = (stops) => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); };
  const fUniforms = { uT: { value: 0 }, uScale: { value: 400 }, uO: { value: 0 }, map: { value: mkTex([[0, 'rgba(255,240,170,1)'], [.4, 'rgba(255,140,40,.8)'], [1, 'rgba(255,60,0,0)']]) } };
  const sUniforms = { uT: { value: 0 }, uScale: { value: 400 }, uO: { value: 0 }, map: { value: mkTex([[0, 'rgba(40,34,32,.6)'], [1, 'rgba(40,34,32,0)']]) } };
  const fP = new Float32Array(FN * 3), fPh = new Float32Array(FN);
  flameSpots.forEach(([x, y, z, h], i) => { fP.set([x, y + h * .5, z], i * 3); fPh[i] = Math.random(); });
  const fGeo = new THREE.BufferGeometry(); fGeo.setAttribute('position', new THREE.BufferAttribute(fP, 3)); fGeo.setAttribute('aPh', new THREE.BufferAttribute(fPh, 1));
  const flames = new THREE.Points(fGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: fUniforms,
    vertexShader: 'uniform float uT, uScale; attribute float aPh; varying float vQ; void main(){ float ph = fract(aPh + uT*.9); vQ = 1.-ph; vec3 p = position; p.y += ph*9.; p.x += sin(uT*6. + aPh*40.)*.8; vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = 14.*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uO; varying float vQ; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vec3(.55+vQ*.45), t.a*uO); }' }));
  flames.frustumCulled = false; scene.add(flames);
  const SN = 90, sP = new Float32Array(SN * 3), sPh = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { const s = flameSpots[(i * 4) % FN] || [0, 0, 0]; sP.set([s[0], s[1], s[2]], i * 3); sPh[i] = i / SN; }
  const sGeo = new THREE.BufferGeometry(); sGeo.setAttribute('position', new THREE.BufferAttribute(sP, 3)); sGeo.setAttribute('aPh', new THREE.BufferAttribute(sPh, 1));
  const smoke = new THREE.Points(sGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: sUniforms,
    vertexShader: 'uniform float uT, uScale; attribute float aPh; void main(){ float ph = fract(aPh + uT*.06); vec3 p = position + vec3(ph*40., 10.+ph*120., sin(aPh*50.)*10.); vec4 mv = modelViewMatrix*vec4(p,1.); gl_PointSize = 34.*uScale/max(1.,-mv.z); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; uniform float uO; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(t.rgb, t.a*uO); }' }));
  smoke.frustumCulled = false; scene.add(smoke);
  if (FN) fireLight.position.set(flameSpots[0][0] - 20, flameSpots[0][1] + 30, flameSpots[0][2]);

  /* ---------- scan (données) ---------- */
  const scanMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(520, 150, 52, 15), scanMat); scan.rotation.y = 0; scene.add(scan);
  const scanLine = new THREE.Mesh(new THREE.PlaneGeometry(520, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); scene.add(scanLine);

  /* ================= ÉTATS ================= */
  const SKY = {
    day: [0x000000, 0x0c0c0c, 0x070707, 1.0, .0019], bright: [0x050505, 0x1a1a1a, 0x101010, 1.0, .0015],
    storm: [0x0a0a0a, 0x1d1d1d, 0x131313, .6, .0027], dry: [0x0a0a0a, 0x222222, 0x151515, 1.0, .0019],
    fire: [0x080808, 0x333333, 0x1c1c1c, .6, .0025], night: [0x000000, 0x050505, 0x030303, .6, .0018],
  };
  const skyCur = { top: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color(), li: 1, den: .0016 };
  skyCur.top.setHex(SKY.day[0]); skyCur.bot.setHex(SKY.day[1]); skyCur.fog.setHex(SKY.day[2]);
  const SKYC = {}; Object.keys(SKY).forEach(k => { SKYC[k] = [new THREE.Color(SKY[k][0]), new THREE.Color(SKY[k][1]), new THREE.Color(SKY[k][2])]; });
  let skyKey = 'day';
  let stepIdx = -1;
  const labelsEl = $('#labels'), labelEls = [];
  STEPS.forEach((st, si) => st.labels.forEach(([text, side, z, up, cls]) => { const e = document.createElement('div'); e.className = 'label' + (cls ? ' ' + cls : ''); e.textContent = text; e.dataset.step = si; labelsEl.appendChild(e); const x = meander(z) + side; labelEls.push({ e, step: si, v: new THREE.Vector3(x, heightAt(x, z) + up, z) }); }));

  const setState = (i) => {
    const st = STEPS[i].s, name = Object.keys(P);
    name.forEach(k => { T[k] = (k === 'riverW') ? (st.riverW ?? 1) : (st[k] ?? 0); });
    T.plan = st.plan || 0; skyKey = st.sky || 'day';
    labelEls.forEach(l => l.e.classList.toggle('show', l.step === i));
  };
  const $card = $('#card'), cK = $('#cKick'), cT = $('#cTitle'), cB = $('#cBody'), cX = $('#cExtra');
  const fillCard = (i) => {
    const s = STEPS[i]; cK.textContent = s.k; cT.textContent = s.t; cB.textContent = s.b; cX.innerHTML = '';
    if (s.extra === 'chips') cX.innerHTML = '<div class="chipset"><span>Relief</span><span>Sols</span><span>Occupation du sol</span><span>Hydrologie</span><span>Climat</span><span>Végétation</span><span>Catastrophes passées</span></div>';
    if (s.extra === 'result') cX.innerHTML = '<div class="stats"><div><b>−35 %</b><span>ruissellement de pointe</span></div><div><b>×2</b><span>infiltration sur sols restaurés</span></div><div><b>−40 %</b><span>surface exposée au feu de pente</span></div></div><p class="fine">Ordres de grandeur d\'une simulation illustrative. Les résultats réels dépendent de chaque territoire et sont mesurés après travaux.</p><div class="btnrow"><a class="btn" href="../proto2/#contact">Demander un diagnostic</a><button class="btn alt" id="again">Revoir le parcours</button></div>';
    const ag = $('#again'); if (ag) ag.onclick = () => { scrollTo({ top: 0, behavior: 'smooth' }); };
  };
  const railEl = $('#rail');
  STEPS.forEach((s, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', s.name); b.innerHTML = `<span>${s.name}</span>`; b.onclick = () => { if (mode === 'guided') scrollTo({ top: i / (N - 1) * maxScroll(), behavior: 'smooth' }); }; railEl.appendChild(b); });
  const railBtns = [...railEl.children];
  const goStep = (i) => {
    if (i === stepIdx) return; stepIdx = i;
    $card.classList.add('swap');
    setTimeout(() => { fillCard(i); $card.classList.remove('swap'); }, 220);
    railBtns.forEach((b, j) => b.classList.toggle('on', j === i));
    setState(i);
  };

  /* ================= CAMÉRA ================= */
  let mode = 'guided';
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let prog = 0, progTarget = 0, mx = 0, my = 0;
  const camParams = (t) => { // t in [0, N-1]
    const i = Math.min(N - 2, Math.floor(t)), f = sstep(0, 1, t - i), a = STEPS[i].cam, b = STEPS[i + 1].cam;
    return a.map((v, k) => lerp(v, b[k], f));
  };
  const zStart = -490, zEnd = 440;
  const camAt = (t) => {
    const [lat, alt, ox, oy, ahead] = camParams(t), z = lerp(zStart, zEnd, t / (N - 1)), x = meander(z) + lat;
    const y = Math.max(heightAt(x, z) + alt, heightAt(x, z) + 10);
    const lz = Math.min(ZMAX - 5, z + ahead), lx = meander(lz) + ox;
    return { p: new THREE.Vector3(x, y, z), l: new THREE.Vector3(lx, heightAt(lx, lz) + oy, lz) };
  };
  let yaw = 0, pitch = 0; const keys = {}; let dragging = false, lx0 = 0, ly0 = 0, touchF = 0;
  const tmp = new THREE.Vector3();

  const enterFree = () => {
    mode = 'free'; document.body.classList.add('free');
    const d = new THREE.Vector3(); camera.getWorldDirection(d); yaw = Math.atan2(-d.x, -d.z); pitch = Math.asin(clamp(d.y, -1, 1));
    $('#bGuided').classList.remove('on'); $('#bFree').classList.add('on'); labelEls.forEach(l => l.e.classList.remove('show')); setState(freeStep); fillChips();
  };
  const exitFree = () => {
    mode = 'guided'; document.body.classList.remove('free');
    $('#bGuided').classList.add('on'); $('#bFree').classList.remove('on');
    scrollTo({ top: progTarget * maxScroll(), behavior: 'instant' }); stepIdx = -1;
  };
  $('#bGuided').onclick = () => mode === 'free' && exitFree();
  $('#bFree').onclick = () => mode === 'guided' && enterFree();
  let freeStep = 0;
  const FREE = [['Vallée', 1], ['Ruissellement', 2], ['Sécheresse', 4], ['Incendie', 5], ['Diagnostic', 7], ['Plan d\'actions', 11], ['Après travaux', 12]];
  const chipsEl = $('#chips');
  const fillChips = () => { chipsEl.innerHTML = ''; FREE.forEach(([n, s]) => { const b = document.createElement('button'); b.textContent = n; b.className = freeStep === s ? 'on' : ''; b.onclick = () => { freeStep = s; setState(s); labelEls.forEach(l => l.e.classList.toggle('show', l.step === s)); fillChips(); }; chipsEl.appendChild(b); }); };

  addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; }); addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  canvas.addEventListener('pointerdown', (e) => { if (mode !== 'free') return; dragging = true; lx0 = e.clientX; ly0 = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; if (!dragging) return; yaw -= (e.clientX - lx0) * .0045; pitch = clamp(pitch - (e.clientY - ly0) * .0045, -1.3, 1.3); lx0 = e.clientX; ly0 = e.clientY; });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  const hold = (id, v) => { const b = $(id); b.addEventListener('pointerdown', () => { touchF = v; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => { touchF = 0; })); };
  hold('#tFwd', 1); hold('#tBack', -1);

  /* ================= BOUCLE ================= */
  const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false); fUniforms.uScale.value = sUniforms.uScale.value = h * pixelRatio * .5; camera.aspect = w / h; camera.fov = w < 760 ? 70 : 60; camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  addEventListener('scroll', () => { if (mode === 'guided') progTarget = clamp(scrollY / maxScroll()); $('#hint').classList.toggle('hide', scrollY > 40); }, { passive: true });

  const hud = $('#hud'); let hudT = 0;
  let loaderHidden = false, accT = 0, accN = 0, perfCool = 2;
  const perf = (dt) => { accT += dt; accN++; perfCool -= dt; if (accN >= 40) { const fps = accN / accT; accT = accN = 0; if (perfCool <= 0) { if (fps < 42 && pixelRatio > .7) { pixelRatio = Math.max(.7, pixelRatio - .2); resize(); perfCool = 1.5; } else if (fps > 57 && pixelRatio < maxPR) { pixelRatio = Math.min(maxPR, pixelRatio + .1); resize(); perfCool = 3; } } } };
  const SNAP = new URLSearchParams(location.search).has('p'); let snapped = false;
  let last = performance.now(), time = 0, colorTimer = 0;
  const lookV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const frame = (now) => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; time += dt;
    // paramètres animés
    for (const k in P) { const d = T[k] - P[k]; if (Math.abs(d) > .002) P[k] += d * Math.min(1, dt * 2.2); else P[k] = T[k]; }
    TU.uR.value = P.R; TU.uD.value = P.D; TU.uF.value = P.F; TU.uC.value = P.C; TU.uDry.value = P.dry; TU.uGreen.value = P.green; TU.uSoil.value = P.soil; riverU.uW.value = P.riverW; TU.uFog.value = skyCur.den * 1.1; TU.uFogC.value.copy(skyCur.fog);
    // ciel
    const S = SKY[skyKey], k2 = Math.min(1, dt * 1.6);
    skyCur.top.lerp(SKYC[skyKey][0], k2); skyCur.bot.lerp(SKYC[skyKey][1], k2); skyCur.fog.lerp(SKYC[skyKey][2], k2); skyCur.li = lerp(skyCur.li, S[3], k2); skyCur.den = lerp(skyCur.den, S[4], k2);
    skyMat.uniforms.top.value.copy(skyCur.top); skyMat.uniforms.bot.value.copy(skyCur.bot); scene.fog.color.copy(skyCur.fog); scene.fog.density = skyCur.den;
    hemi.intensity = .95 * skyCur.li; sun.intensity = .9 * skyCur.li;

    // caméra
    if (mode === 'guided') {
      prog += (progTarget - prog) * Math.min(1, dt * 3.2);
      const t = prog * (N - 1), c = camAt(t);
      camera.position.copy(c.p); lookV.copy(c.l); lookV.x += mx * 14; lookV.y -= my * 8;
      camera.lookAt(lookV);
      goStep(Math.round(clamp(t, 0, N - 1)));
      if (SNAP && !snapped && stepIdx >= 0) { snapped = true; for (const k in P) P[k] = T[k]; const S0 = SKY[skyKey]; skyCur.top.setHex(S0[0]); skyCur.bot.setHex(S0[1]); skyCur.fog.setHex(S0[2]); skyCur.li = S0[3]; skyCur.den = S0[4]; }
    } else {
      const sp = (keys.shift ? 130 : 45) * dt, f = ((keys.w || keys.z || keys.arrowup) ? 1 : 0) - ((keys.s || keys.arrowdown) ? 1 : 0) + touchF, r = ((keys.d || keys.arrowright) ? 1 : 0) - ((keys.a || keys.q || keys.arrowleft) ? 1 : 0), u = (keys[' '] ? 1 : 0) - (keys.c ? 1 : 0);
      camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0);
      camera.getWorldDirection(tmp); camera.position.addScaledVector(tmp, f * sp);
      tmp.crossVectors(tmp, up).normalize(); camera.position.addScaledVector(tmp, r * sp); camera.position.y += u * sp;
      camera.position.x = clamp(camera.position.x, XMIN + 5, XMAX - 5); camera.position.z = clamp(camera.position.z, ZMIN + 10, ZMAX - 10);
      camera.position.y = clamp(Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 4), 0, 420);
    }
    sky.position.copy(camera.position);

    // eau
    stripe.offset.y -= dt * (.35 * Math.max(.3, P.riverW));
    // pluie, feu (animés par shaders)
    rainMat.uniforms.uO.value = P.rain * .55; rainMat.uniforms.uT.value = time; rainMat.uniforms.uCam.value.copy(camera.position); rain.visible = P.rain > .01;
    fUniforms.uO.value = P.fire * .95; sUniforms.uO.value = P.fire * .8; fUniforms.uT.value = sUniforms.uT.value = time; flames.visible = smoke.visible = P.fire > .01;
    fireLight.intensity = P.fire * (2.2 + Math.sin(time * 14) * .4);
    // scan
    scanMat.opacity = P.scan * .4; scanLine.material.opacity = P.scan * .8; scan.visible = scanLine.visible = P.scan > .01;
    if (P.scan > .01) { const z = camera.position.z + 30 + ((time * 50) % 230); scan.position.set(meander(z), heightAt(meander(z), z) + 60, z); scanLine.position.set(meander(z), heightAt(meander(z), z) + 2, z); scanLine.rotation.x = -Math.PI / 2; }
    // plan : fondu par phase
    ['p1', 'p2', 'p3'].forEach((k, i) => { const w = clamp(P.plan - i); planMats[k].forEach(m => { m.opacity = w * (m.emissive ? .95 : .98); }); plan[k].visible = w > .01; });
    rechargeArrows.forEach((a, i) => { a.position.y = a.userData.y0 - 2 + Math.sin(time * 3 + i) * 2.2; });
    // capteurs
    sensorMats.forEach(m => { m.opacity = P.sensors; }); sensors.visible = P.sensors > .01;
    sensors.children.forEach((g, i) => g.children.forEach(c => { if (c.userData.ring) { const s = 1 + ((time * .8 + i * .3) % 1) * 3; c.scale.set(s, s, s); } }));
    // labels
    const w = innerWidth, h = innerHeight, show = mode === 'guided' ? stepIdx : freeStep;
    labelEls.forEach(l => { if (l.step !== show) return; tmp.copy(l.v).project(camera); const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1; l.e.style.transform = `translate(${(tmp.x * .5 + .5) * w}px, ${(-tmp.y * .5 + .5) * h}px) translate(-50%, -140%)`; l.e.style.visibility = vis ? 'visible' : 'hidden'; });
    hudT -= dt; if (hudT <= 0) { hudT = .1; const q = camera.position; hud.textContent = `X ${q.x.toFixed(0).padStart(4, ' ')}   Z ${q.z.toFixed(0).padStart(4, ' ')}   ALT ${(q.y - heightAt(q.x, q.z)).toFixed(0).padStart(3, ' ')} m   MAILLE 10 m · ISOLIGNES 9 m`; }
    renderer.render(scene, camera);
    perf(dt);
    if (!loaderHidden) { loaderHidden = true; $('#loader').classList.add('done'); }
    requestAnimationFrame(frame);
  };
  fillCard(0); stepIdx = -1; goStep(0);
  requestAnimationFrame(frame);
  { const qp = new URLSearchParams(location.search).get('p'); if (qp !== null) { progTarget = prog = clamp(parseFloat(qp)); $('#loader').style.display = 'none'; } }
  window.__franea = { get mode() { return mode; }, setProg: (p) => { progTarget = p; prog = p; } };
}, 60);
