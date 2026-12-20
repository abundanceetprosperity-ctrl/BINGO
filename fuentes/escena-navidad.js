// Escena 3D de la portada de la página de venta: la tele con el bingo, cartones impresos,
// fichas, un disco, bolas de Navidad y una guirnalda de luces sobre un mantel de terciopelo.
// Todo se dibuja en el navegador con three.js (licencia MIT). Las texturas de papel, terciopelo,
// surcos del disco y etiqueta se generan aquí mismo; solo se descargan las fotos del producto.
// Se compila con «npm run escena» y genera navidad/escena.js.
import {AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Fog, Group, HalfFloatType, HemisphereLight, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, RectAreaLight, RepeatWrapping, SRGBColorSpace, Scene, Shape, SphereGeometry, SpotLight, Sprite, SpriteMaterial, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

const FONDO = 0x0a1716;

// ---------- Utilidades de texturas ----------
function lienzo(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function azar(semilla) { let a = semilla >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Ruido suave y repetible en mosaico, como mapa de alturas.
function ruido(n, semilla, pasadas = 2) {
  const rnd = azar(semilla); let a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = rnd();
  for (let p = 0; p < pasadas; p++) {
    const b = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += a[((y + dy + n) % n) * n + (x + dx + n) % n];
      b[y * n + x] = s / 9;
    }
    a = b;
  }
  let mn = 1, mx = 0; for (const v of a) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let i = 0; i < a.length; i++) a[i] = (a[i] - mn) / (mx - mn || 1);
  return a;
}
function mapaNormal(alt, n, fuerza) {
  const c = lienzo(n), ctx = c.getContext('2d'), img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const h = (xx, yy) => alt[((yy + n) % n) * n + (xx + n) % n];
    const dx = (h(x + 1, y) - h(x - 1, y)) * fuerza, dy = (h(x, y + 1) - h(x, y - 1)) * fuerza;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; return t;
}
function texturaGris(valores, n) {
  const c = lienzo(n), ctx = c.getContext('2d'), img = ctx.createImageData(n, n);
  for (let i = 0; i < valores.length; i++) { const v = valores[i] * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; return t;
}

// Surcos del disco: dirección del brillo (anisotropía) y bandas entre canciones (rugosidad).
function texturasDisco(n, rEtiqueta) {
  const ca = lienzo(n), cr = lienzo(n), ia = ca.getContext('2d').createImageData(n, n), ir = cr.getContext('2d').createImageData(n, n);
  const bandas = [0.40, 0.52, 0.63, 0.74, 0.86];
  const rnd = azar(7);
  const grano = Array.from({length: 512}, () => rnd());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), i = (y * n + x) * 4;
    const tx = r > 0 ? -v / r : 1, ty = r > 0 ? u / r : 0;
    const enSurcos = r > rEtiqueta + 0.02 && r < 0.965;
    ia.data[i] = (tx * 0.5 + 0.5) * 255; ia.data[i + 1] = (-ty * 0.5 + 0.5) * 255; ia.data[i + 2] = enSurcos ? 255 : 40; ia.data[i + 3] = 255;
    let rug = 0.30 + grano[Math.floor(r * 511)] * 0.08;
    if (!enSurcos) rug = 0.22;
    for (const b of bandas) if (Math.abs(r - b) < 0.006) rug = 0.12;
    if (r > 0.965) rug = 0.18;
    const g = Math.max(0, Math.min(1, rug)) * 255;
    ir.data[i] = ir.data[i + 1] = ir.data[i + 2] = g; ir.data[i + 3] = 255;
  }
  ca.getContext('2d').putImageData(ia, 0, 0); cr.getContext('2d').putImageData(ir, 0, 0);
  return {anis: new CanvasTexture(ca), rug: new CanvasTexture(cr)};
}

function etiquetaDisco(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2;
  const g = x.createRadialGradient(m * 0.8, m * 0.7, n * 0.05, m, m, m);
  g.addColorStop(0, '#d9373d'); g.addColorStop(1, '#8f1720');
  x.fillStyle = g; x.beginPath(); x.arc(m, m, m, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(245,200,90,.85)'; x.lineWidth = n * 0.012; x.beginPath(); x.arc(m, m, m * 0.9, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#fff6df'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `900 ${n * 0.16}px "Avenir Next", "Segoe UI", system-ui, sans-serif`; x.fillText('BINGO', m, m * 0.56);
  x.fillStyle = '#f5c85a'; x.font = `800 ${n * 0.055}px "Avenir Next", "Segoe UI", system-ui, sans-serif`; x.fillText('EDICIÓN NAVIDAD', m, m * 1.42);
  x.fillStyle = 'rgba(255,246,223,.8)'; x.font = `600 ${n * 0.045}px "Avenir Next", "Segoe UI", system-ui, sans-serif`; x.fillText('CARA A · 33⅓', m, m * 1.62);
  x.fillStyle = '#0c0c0e'; x.beginPath(); x.arc(m, m, n * 0.035, 0, Math.PI * 2); x.fill();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; return t;
}

// Bokeh: disco suave con el borde algo más brillante, como el de un objetivo abierto.
function texturaBokeh(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2;
  const g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.72, 'rgba(255,255,255,.7)'); g.addColorStop(0.86, 'rgba(255,255,255,.95)'); g.addColorStop(0.94, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(m, m, m, 0, Math.PI * 2); x.fill();
  return new CanvasTexture(c);
}
function texturaMancha(n) { // sombra de contacto
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2, g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(0.45, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n); return new CanvasTexture(c);
}
function texturaPunto(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2, g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n); return new CanvasTexture(c);
}

// Entorno para los reflejos: una sala oscura con lámparas cálidas, la tele y una ventana fría.
function entorno(renderer) {
  const s = new Scene(); s.background = new Color(0x060a09);
  const caja = new Mesh(new BoxGeometry(14, 7, 14), new MeshBasicMaterial({color: 0x0d1513, side: BackSide})); caja.position.y = 2.5; s.add(caja);
  const luz = (w, h, x, y, z, r, g, b, ry = 0, rx = 0) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({color: new Color().setRGB(r, g, b), side: DoubleSide})); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  luz(3, 2, 0, 5.9, 0, 3.2, 2.5, 1.7, 0, Math.PI / 2);       // lámpara del techo
  luz(1.8, 1.1, 0, 1.3, -6.9, 0.6, 1.1, 0.85);                 // la tele
  luz(2.2, 3, -6.9, 2.2, 1, 0.9, 1.1, 1.5, Math.PI / 2);       // ventana
  const bola = new SphereGeometry(0.18, 12, 8);
  const rnd = azar(11);
  for (let i = 0; i < 26; i++) { const m = new Mesh(bola, new MeshBasicMaterial({color: new Color().setRGB(6, 3.6 + rnd() * 1.2, 1.2)})); const a = rnd() * Math.PI * 2; m.position.set(Math.cos(a) * 6.5, 0.5 + rnd() * 3.5, Math.sin(a) * 6.5); s.add(m); }
  const pm = new PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture; pm.dispose();
  return tex;
}

// ---------- Objetos ----------
function carton(tex, papel, ancho = 0.22) { // apaisado, como sale impreso: dos por A4
  const alto = ancho * tex.image.height / tex.image.width;
  const geo = new PlaneGeometry(ancho, alto, 34, 24), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { // el papel nunca queda del todo plano
    const x = p.getX(i) / (ancho / 2), y = p.getY(i) / (alto / 2);
    const esquina = Math.max(0, x - 0.55) * Math.max(0, -y - 0.5);
    p.setZ(i, 0.0016 * x * x + 0.0008 * (1 + Math.sin(y * 2.2 + 0.5)) + esquina * 0.05);
  }
  geo.computeVertexNormals();
  const mat = new MeshPhysicalMaterial({map: tex, roughness: 1, roughnessMap: papel, bumpMap: papel, bumpScale: 0.25, specularIntensity: 0.35, side: DoubleSide});
  const m = new Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.castShadow = true; m.receiveShadow = true;
  return {malla: m, ancho, alto};
}

function bolaNavidad(tipo, r, ruidoTex) {
  const g = new Group();
  const mats = {
    oro: new MeshPhysicalMaterial({color: 0xe0ad4f, metalness: 1, roughness: 0.13, clearcoat: 0.6, clearcoatRoughness: 0.08}),
    rojo: new MeshPhysicalMaterial({color: 0x8e0f1b, metalness: 0.55, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06}),
    escarcha: new MeshPhysicalMaterial({color: 0xd9c49a, metalness: 1, roughness: 0.42, roughnessMap: ruidoTex, bumpMap: ruidoTex, bumpScale: 2}),
    verde: new MeshPhysicalMaterial({color: 0x0f4a33, metalness: 0.4, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1}),
  };
  const esfera = new Mesh(new SphereGeometry(r, 64, 48), mats[tipo]); esfera.castShadow = true; esfera.receiveShadow = true; g.add(esfera);
  const metal = new MeshPhysicalMaterial({color: 0xcfa24a, metalness: 1, roughness: 0.32});
  const tapa = new Mesh(new CylinderGeometry(r * 0.24, r * 0.27, r * 0.28, 32), metal); tapa.position.y = r * 1.02; tapa.castShadow = true; g.add(tapa);
  const aro = new Mesh(new TorusGeometry(r * 0.12, r * 0.03, 12, 32), metal); aro.position.y = r * 1.25; g.add(aro);
  return g;
}

function estrella(r1, r2, puntas = 5) {
  const s = new Shape();
  for (let i = 0; i <= puntas * 2; i++) { const a = i / (puntas * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : r1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new ExtrudeGeometry(s, {depth: 0.0006, bevelEnabled: false});
}

// ---------- Escena ----------
export async function iniciar(caja, opciones = {}) {
  const movil = matchMedia('(max-width: 900px), (pointer: coarse)').matches;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches || opciones.quieto;
  const base = opciones.base || new URL('img/', document.baseURI).href;

  const renderer = new WebGLRenderer({antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opciones.captura});
  let dpr = Math.min(devicePixelRatio || 1, movil ? 1.5 : 1.75, opciones.dpr || 9);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const canvas = renderer.domElement; canvas.className = 'escena-3d'; canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  scene.background = new Color(FONDO);
  scene.fog = new Fog(FONDO, 2.2, 6.5);
  scene.environment = entorno(renderer); scene.environmentIntensity = 0.55;
  RectAreaLightUniformsLib.init();

  const camera = new PerspectiveCamera(30, 1, 0.02, 20);

  // Cargar las fotos del producto
  const cargador = new TextureLoader();
  const cargar = nombre => cargador.loadAsync(base + nombre).then(t => { t.colorSpace = SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; });
  const [pantalla, ca, cb, cc] = await Promise.all(['bingo-pantalla.jpg?v=2', 'carton-a.jpg?v=3', 'carton-b.jpg?v=3', 'carton-c.jpg?v=3'].map(cargar));

  // Mantel de terciopelo verde
  const alturaTela = ruido(256, 3, 1);
  const normalTela = mapaNormal(alturaTela, 256, 2.2); normalTela.repeat.set(40, 40);
  const pliegues = ruido(128, 5, 6); const normalPliegues = mapaNormal(pliegues, 128, 6); normalPliegues.repeat.set(2, 2);
  const mantel = new Mesh(new PlaneGeometry(8, 8), new MeshPhysicalMaterial({
    color: 0x0f3a29, roughness: 0.9, normalMap: normalTela, normalScale: new Vector2(0.35, 0.35),
    sheen: 1, sheenRoughness: 0.45, sheenColor: new Color(0x4f9b74), clearcoat: 0.0,
  }));
  mantel.rotation.x = -Math.PI / 2; mantel.receiveShadow = true; scene.add(mantel);

  // Tele con el bingo
  const W = 0.9, H = W * pantalla.image.height / pantalla.image.width;
  const tele = new Group(); tele.position.set(-0.12, 0, -0.78); tele.rotation.y = 0.16; scene.add(tele);
  const marco = new Mesh(new RoundedBoxGeometry(W + 0.022, H + 0.022, 0.03, 4, 0.006), new MeshPhysicalMaterial({color: 0x0a0a0b, roughness: 0.3, metalness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2}));
  const yPant = 0.085 + H / 2; marco.position.set(0, yPant, 0); marco.castShadow = true; tele.add(marco);
  const pant = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({map: pantalla, color: new Color(0.97, 0.97, 0.97)}));
  pant.position.set(0, yPant, 0.0152); tele.add(pant);
  const cristal = new Mesh(new PlaneGeometry(W, H), new MeshPhysicalMaterial({color: 0x000000, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.1, envMapIntensity: 1.5}));
  cristal.position.set(0, yPant, 0.0156); tele.add(cristal);
  const pie = new Mesh(new RoundedBoxGeometry(0.34, 0.012, 0.2, 3, 0.004), new MeshPhysicalMaterial({color: 0x161617, metalness: 0.9, roughness: 0.35})); pie.position.set(0, 0.006, 0.0); pie.castShadow = true; pie.receiveShadow = true; tele.add(pie);
  const cuello = new Mesh(new RoundedBoxGeometry(0.06, 0.08, 0.02, 2, 0.004), pie.material); cuello.position.set(0, 0.05, -0.01); cuello.castShadow = true; tele.add(cuello);
  const luzTele = new RectAreaLight(0xa9e0c4, 2.4, W, H); luzTele.position.set(0, yPant, 0.02); luzTele.lookAt(0, yPant, 1); tele.add(luzTele);

  // Cartones, uno encima de otro
  const papel = texturaGris(ruido(256, 9, 1).map(v => 0.78 + v * 0.16), 256); papel.repeat.set(3, 3);
  const cartones = [];
  [[cc, -0.13, 0.42, -0.24, 0.0004], [cb, 0.21, 0.41, 0.26, 0.0008], [ca, 0.04, 0.52, 0.07, 0.0012]].forEach(([t, x, z, rot, y]) => {
    const c = carton(t, papel); c.malla.position.set(x, y, z); c.malla.rotation.z = rot; scene.add(c.malla); cartones.push(c);
  });
  // Fichas rojas en la fila del medio y la diagonal del cartón de arriba (lo que ha sonado)
  const arriba = cartones[2];
  const fichaGeo = new CylinderGeometry(0.0108, 0.0108, 0.003, 48);
  const fichaMat = new MeshPhysicalMaterial({color: 0xff3b47, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, transmission: movil ? 0 : 0.7, thickness: 0.003, ior: 1.45, attenuationColor: new Color(0xd01826), attenuationDistance: 0.006});
  const celdas = [[0, 1], [1, 1], [2, 1], [2, 0], [0, 2]]; // columna, fila
  const cols = [0.18, 0.5, 0.82], filas = [0.276, 0.502, 0.729];
  for (const [ci, fi] of celdas) {
    const u = cols[ci] - 0.5, v = 0.5 - filas[fi];
    const lx = u * arriba.ancho, ly = v * arriba.alto;
    const p = new Vector3(lx, ly, 0.0042).applyEuler(arriba.malla.rotation).add(arriba.malla.position);
    const f = new Mesh(fichaGeo, fichaMat); f.position.copy(p); f.castShadow = true; scene.add(f);
  }

  // Disco de vinilo
  const R = 0.152, rEt = 0.33;
  const {anis, rug} = texturasDisco(movil ? 512 : 1024, rEt);
  const disco = new Group(); disco.position.set(-0.3, 0.0012, 0.22); disco.rotation.y = 0.6; scene.add(disco);
  const caraMat = new MeshPhysicalMaterial({color: 0x030304, roughness: 1, roughnessMap: rug, metalness: 0, anisotropy: 0.85, anisotropyMap: anis, envMapIntensity: 0.55, specularIntensity: 0.9});
  const cara = new Mesh(new CircleGeometry(R, 160), caraMat); cara.rotation.x = -Math.PI / 2; cara.castShadow = true; cara.receiveShadow = true; disco.add(cara);
  const canto = new Mesh(new CylinderGeometry(R, R, 0.0022, 160, 1, true), new MeshPhysicalMaterial({color: 0x0b0b0d, roughness: 0.4})); canto.position.y = -0.0011; disco.add(canto);
  const etiqueta = new Mesh(new CircleGeometry(R * rEt, 96), new MeshPhysicalMaterial({map: etiquetaDisco(512), roughness: 0.72, sheen: 0.2})); etiqueta.rotation.x = -Math.PI / 2; etiqueta.position.y = 0.0002; etiqueta.rotation.z = 0.4; disco.add(etiqueta);

  // Bolas de Navidad
  const escarcha = texturaGris(ruido(128, 21, 0), 128); escarcha.repeat.set(6, 3);
  const bolas = [['oro', 0.036, -0.25, 0.4, 0.5], ['rojo', 0.032, -0.17, 0.5, -0.9], ['escarcha', 0.026, 0.34, 0.3, 1.4], ['verde', 0.029, -0.33, 0.47, 2.1], ['oro', 0.022, 0.27, 0.1, -0.3]];
  const mancha = texturaMancha(128);
  const sombraMat = new MeshBasicMaterial({map: mancha, transparent: true, depthWrite: false, color: 0x000000});
  for (const [tipo, r, x, z, giro] of bolas) {
    const b = bolaNavidad(tipo, r, escarcha); b.position.set(x, r, z); b.rotation.set(0, giro, Math.PI / 2 - 0.25); scene.add(b);
    const s = new Mesh(new PlaneGeometry(r * 3.2, r * 3.2), sombraMat); s.rotation.x = -Math.PI / 2; s.position.set(x, 0.0006, z); scene.add(s);
  }

  // Confeti de estrellas doradas
  const confMat = new MeshPhysicalMaterial({color: 0xe8b85a, metalness: 1, roughness: 0.25, side: DoubleSide});
  const rndC = azar(31); const est = estrella(0.0075, 0.0034);
  for (let i = 0; i < (movil ? 18 : 34); i++) {
    const m = new Mesh(est, confMat); const a = rndC() * Math.PI * 2, d = 0.18 + rndC() * 0.5;
    m.position.set(Math.cos(a) * d * 1.1, 0.0005 + rndC() * 0.0006, 0.45 + Math.sin(a) * d * 0.45); m.rotation.set(-Math.PI / 2 + (rndC() - 0.5) * 0.3, (rndC() - 0.5) * 0.3, rndC() * 6); m.receiveShadow = true; scene.add(m);
  }

  // Guirnalda de luces sobre el mantel
  const ruta = new CatmullRomCurve3([[-1.1, 0.002, 0.25], [-0.72, 0.002, 0.12], [-0.55, 0.002, -0.3], [-0.62, 0.002, -0.72], [-0.3, 0.002, -0.98], [0.25, 0.002, -0.92], [0.55, 0.002, -0.55], [0.5, 0.002, -0.2], [0.62, 0.002, 0.2], [0.95, 0.002, 0.45]].map(p => new Vector3(...p)));
  const cable = new Mesh(new TubeGeometry(ruta, 300, 0.0011, 6), new MeshPhysicalMaterial({color: 0x123b26, roughness: 0.5})); cable.castShadow = true; scene.add(cable);
  const bombillas = [], bulboGeo = new SphereGeometry(0.0042, 16, 12), nB = 60;
  for (let i = 0; i < nB; i++) {
    const p = ruta.getPointAt((i + 0.5) / nB); const mat = new MeshBasicMaterial({color: new Color().setRGB(9, 5.6, 2.1)});
    const b = new Mesh(bulboGeo, mat); b.position.copy(p); b.position.y += 0.004; scene.add(b); bombillas.push({b, fase: i * 1.7});
  }
  for (const t of [0.15, 0.45, 0.75]) { const l = new PointLight(0xffb066, 0.035, 0.8, 2); l.position.copy(ruta.getPointAt(t)); l.position.y = 0.03; scene.add(l); }

  // Luces principales
  const clave = new SpotLight(0xffdcb0, 5, 4, 0.6, 0.85, 2); clave.position.set(0.6, 1.45, 1.2); clave.target.position.set(0.02, 0, 0.25);
  clave.castShadow = true; clave.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048); clave.shadow.radius = 5; clave.shadow.bias = -0.0002; clave.shadow.normalBias = 0.004; clave.shadow.camera.near = 0.5; clave.shadow.camera.far = 3.5;
  scene.add(clave, clave.target);
  const contra = new SpotLight(0xbcd6ff, 5, 4, 0.7, 0.9, 2); contra.position.set(-0.9, 0.9, -1.1); contra.target.position.set(0.1, 0, 0.1); scene.add(contra, contra.target);
  scene.add(new HemisphereLight(0x2c4e43, 0x0a0f0e, 0.35));

  // Luces de un árbol desenfocadas al fondo
  const bokehTex = texturaBokeh(128), rndB = azar(41), bokeh = [];
  const tonos = [[1, 0.72, 0.32], [1, 0.62, 0.25], [1, 0.82, 0.5], [1, 0.7, 0.4], [0.9, 0.3, 0.25], [1, 0.76, 0.45]];
  const nBok = movil ? 40 : 70;
  for (let i = 0; i < nBok; i++) {
    const [r, g, b] = tonos[Math.floor(rndB() * tonos.length)];
    const sp = new Sprite(new SpriteMaterial({map: bokehTex, color: new Color(r, g, b), blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.12 + rndB() * 0.3}));
    let x, y, z;
    if (i % 2) { const h = rndB(); y = 0.1 + h * 1.5; x = -1.25 + (rndB() - 0.5) * (1 - h) * 1.1; z = -2.2 - rndB() * 0.8; } // un árbol a la izquierda
    else { x = -0.6 + rndB() * 2.4; y = 0.95 + Math.sin(x * 2.4) * 0.12 + rndB() * 0.12; z = -2.6 - rndB() * 1.2; } // guirnalda al fondo
    const s = 0.07 + rndB() * 0.16; sp.scale.set(s, s, 1); sp.position.set(x, y, z); scene.add(sp); bokeh.push({sp, base: sp.material.opacity, fase: rndB() * 9, vel: 0.3 + rndB() * 0.6});
  }

  // Motas de polvo en la luz
  const nM = movil ? 90 : 220, mot = new Float32Array(nM * 3), rndM = azar(53);
  for (let i = 0; i < nM; i++) { mot[i * 3] = -0.6 + rndM() * 1.3; mot[i * 3 + 1] = 0.02 + rndM() * 0.7; mot[i * 3 + 2] = -0.5 + rndM() * 1.1; }
  const motasGeo = new BufferGeometry(); motasGeo.setAttribute('position', new BufferAttribute(mot, 3));
  const motas = new Points(motasGeo, new PointsMaterial({map: texturaPunto(32), size: 0.004, color: 0xffe2b0, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending}));
  scene.add(motas);

  // Posproceso: brillo de las luces, viñeta y grano de foto
  const rt = new WebGLRenderTarget(2, 2, {type: HalfFloatType, samples: movil ? 2 : 4});
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const enfoque = new BokehPass(scene, camera, {focus: 0.8, aperture: 0.0022, maxblur: 0.005}); if (!movil) composer.addPass(enfoque);
  const bloom = new UnrealBloomPass(new Vector2(2, 2), 0.5, 0.5, 1.0); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const acabado = new ShaderPass({
    uniforms: {tDiffuse: {value: null}, t: {value: 0}, grano: {value: 0.035}, vin: {value: 0.32}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float t, grano, vin; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + t) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; float v = 1.0 - vin * smoothstep(0.25, 0.85, length(d * vec2(1.1, 1.0)));
        c.rgb *= v; c.rgb += (h(vUv * 1000.0) - 0.5) * grano; gl_FragColor = c; }`,
  });
  composer.addPass(acabado);

  // Encuadre según el tamaño de la caja
  const objetivo = new Vector3(), pos = new Vector3();
  function encuadre(w, h) {
    const asp = w / h; camera.aspect = asp;
    camera.fov = asp < 1.05 ? 40 : 36;
    pos.set(0.2, 0.37, 1.36); objetivo.set(0.0, 0.1, -0.2);
    enfoque.uniforms.focus.value = pos.distanceTo(new Vector3(0.05, 0, 0.5));
    camera.updateProjectionMatrix();
  }
  function medir() {
    const r = caja.getBoundingClientRect(), w = Math.max(2, Math.round(r.width)), h = Math.max(2, Math.round(r.height));
    renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h); bloom.resolution.set(w, h); encuadre(w, h);
  }
  caja.appendChild(canvas); medir();
  const ro = new ResizeObserver(() => { medir(); if (quieto || !vivo) dibujar(0); }); ro.observe(caja);

  // Movimiento: deriva lenta de cámara, el ratón mueve un poco el punto de vista, las luces titilan
  const raton = new Vector2(), suave = new Vector2();
  const alMover = e => { const r = caja.getBoundingClientRect(); raton.set((e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1); };
  if (!quieto) addEventListener('pointermove', alMover, {passive: true});
  function dibujar(t) {
    suave.lerp(raton, 0.04);
    const deriva = quieto ? 0 : Math.sin(t * 0.00012) * 0.025;
    camera.position.set(pos.x + suave.x * 0.05 + deriva, pos.y - suave.y * 0.025, pos.z + Math.cos(t * 0.0001) * 0.012 * (quieto ? 0 : 1));
    camera.lookAt(objetivo);
    if (!quieto) {
      for (const {b, fase} of bombillas) { const k = 0.82 + 0.18 * Math.sin(t * 0.002 + fase) * Math.sin(t * 0.0013 + fase * 0.7); b.material.color.setRGB(9 * k, 5.6 * k, 2.1 * k); }
      for (const o of bokeh) o.sp.material.opacity = o.base * (0.75 + 0.25 * Math.sin(t * 0.001 * o.vel + o.fase));
      const p = motasGeo.attributes.position.array;
      for (let i = 0; i < nM; i++) { p[i * 3 + 1] -= 0.00004 + (i % 7) * 0.000004; p[i * 3] += Math.sin(t * 0.0004 + i) * 0.00003; if (p[i * 3 + 1] < 0.01) p[i * 3 + 1] = 0.7; }
      motasGeo.attributes.position.needsUpdate = true;
    }
    acabado.uniforms.t.value = (t * 0.001) % 100;
    composer.render();
  }

  // Bucle: solo mientras se ve. Si el equipo va justo, baja la resolución y, si no basta, se queda quieta.
  let vivo = false, raf = 0, visible = true, tiempos = [], rebajado = false;
  function bucle(t) {
    raf = requestAnimationFrame(bucle);
    const a = performance.now(); dibujar(t);
    tiempos.push(performance.now() - a);
    if (tiempos.length === 40) {
      const media = tiempos.reduce((x, y) => x + y) / tiempos.length; tiempos = [];
      if (media > 28 && !rebajado) { rebajado = true; dpr = 1; medir(); if (media > 45) enfoque.enabled = false; bloom.enabled = media < 60; }
      else if (media > 28) { parar(); }
    }
  }
  function arrancar() { if (!vivo && visible && !quieto && !document.hidden) { vivo = true; raf = requestAnimationFrame(bucle); } }
  function parar() { vivo = false; cancelAnimationFrame(raf); }
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? arrancar() : parar(); }); io.observe(caja);
  const alOcultar = () => (document.hidden ? parar() : arrancar());
  document.addEventListener('visibilitychange', alOcultar);

  dibujar(0); dibujar(16);
  caja.classList.add('en-vivo');
  arrancar();

  return {
    renderer, scene, camera, dibujar,
    destruir() { parar(); io.disconnect(); ro.disconnect(); removeEventListener('pointermove', alMover); document.removeEventListener('visibilitychange', alOcultar); renderer.dispose(); canvas.remove(); caja.classList.remove('en-vivo'); },
  };
}
