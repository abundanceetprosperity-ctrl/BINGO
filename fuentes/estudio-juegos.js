// Estudio de fotos 3D para las tarjetas de la sala de juegos (juegos/img/*.jpg).
// Cada juego es una escena de objetos reales sobre una mesa, con luz cálida, reflejos y luces de árbol desenfocadas.
// No forma parte de la web: se compila con «npm run estudio» y se fotografía con «npm run fotos-juegos».
// La página fuentes/estudio-juegos.html?juego=reto deja window.listo = true cuando la foto está hecha.
import {AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Fog, Group, HalfFloatType, HemisphereLight, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping, Object3D, PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, Scene, Shape, ShapeGeometry, SphereGeometry, SpotLight, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer, Euler} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {BokehPass} from 'three/addons/postprocessing/BokehPass.js';

// ---------- Utilidades ----------
function lienzo(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function azar(semilla) { let a = semilla >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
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
function color(t) { t.colorSpace = SRGBColorSpace; t.anisotropy = 16; return t; }
function texto(x, s, px, y, fuente, col, alin = 'center', ancho = 0) {
  x.font = fuente; x.fillStyle = col; x.textAlign = alin; x.textBaseline = 'middle';
  if (ancho) x.fillText(s, px, y, ancho); else x.fillText(s, px, y);
}
// Escribe varias líneas centradas
function lineas(x, arr, cx, y0, alto, fuente, col) { arr.forEach((s, i) => { x.font = fuente; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, cx, y0 + i * alto); }); }
function redondo(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
// Fibras de papel por encima de un dibujo
function grano(x, w, h, fuerza = 0.05, semilla = 3) {
  const rnd = azar(semilla), img = x.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const k = 1 + (rnd() - 0.5) * fuerza; d[i] *= k; d[i + 1] *= k; d[i + 2] *= k; }
  x.putImageData(img, 0, 0);
}

function texturaBokeh(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2;
  const g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.7, 'rgba(255,255,255,.66)'); g.addColorStop(0.86, 'rgba(255,255,255,.95)'); g.addColorStop(0.94, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(m, m, m, 0, Math.PI * 2); x.fill();
  return new CanvasTexture(c);
}
function texturaMancha(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2, g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.4, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n); return new CanvasTexture(c);
}
function texturaPunto(n) {
  const c = lienzo(n), x = c.getContext('2d'), m = n / 2, g = x.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, n, n); return new CanvasTexture(c);
}

// Sala para los reflejos: lámparas cálidas, una ventana fría y luces de árbol alrededor.
function entorno(renderer, tono = [3.2, 2.5, 1.7]) {
  const s = new Scene(); s.background = new Color(0x060a09);
  const caja = new Mesh(new BoxGeometry(14, 7, 14), new MeshBasicMaterial({color: 0x0f1614, side: BackSide})); caja.position.y = 2.5; s.add(caja);
  const luz = (w, h, x, y, z, r, g, b, ry = 0, rx = 0) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({color: new Color().setRGB(r, g, b), side: DoubleSide})); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); s.add(m); };
  luz(3, 2, 0, 5.9, 0, ...tono, 0, Math.PI / 2);
  luz(2.4, 1.4, 2.5, 3.4, 6.9, 0.9, 0.75, 0.55);
  luz(2.2, 3, -6.9, 3.2, 1, 0.25, 0.3, 0.42, Math.PI / 2);
  const bola = new SphereGeometry(0.18, 12, 8), rnd = azar(11);
  for (let i = 0; i < 30; i++) { const m = new Mesh(bola, new MeshBasicMaterial({color: new Color().setRGB(6, 3.6 + rnd() * 1.2, 1.2)})); const a = rnd() * Math.PI * 2; m.position.set(Math.cos(a) * 6.5, 0.5 + rnd() * 3.5, Math.sin(a) * 6.5); s.add(m); }
  const pm = new PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.03).texture; pm.dispose();
  return tex;
}

// ---------- Materiales ----------
let PAPEL, ESCARCHA, MANCHA;
function papelMat(mapa, extra = {}) { return new MeshPhysicalMaterial({map: mapa, roughness: 0.92, roughnessMap: PAPEL, bumpMap: PAPEL, bumpScale: 0.22, specularIntensity: 0.3, ...extra}); }
const ORO = () => new MeshPhysicalMaterial({color: 0xe3b25a, metalness: 1, roughness: 0.16, clearcoat: 0.4, clearcoatRoughness: 0.1});
const LATON = () => new MeshPhysicalMaterial({color: 0xd6a654, metalness: 1, roughness: 0.3});
const CROMO = () => new MeshPhysicalMaterial({color: 0xe8e8ec, metalness: 1, roughness: 0.09});
function sombra(scene, x, z, rx, rz = rx, fuerza = 1, giro = 0) {
  const m = new Mesh(new PlaneGeometry(rx * 2, rz * 2), new MeshBasicMaterial({map: MANCHA, transparent: true, depthWrite: false, color: 0x000000, opacity: fuerza}));
  m.rotation.set(-Math.PI / 2, 0, giro); m.position.set(x, 0.0004, z); scene.add(m); return m;
}

// Mesa: terciopelo de un color o madera oscura barnizada
// Ruido de valor suave (para la veta de la madera)
function ruidoValor(semilla) {
  const rnd = azar(semilla), T = new Float32Array(256 * 256); for (let i = 0; i < T.length; i++) T[i] = rnd();
  const v = (x, y) => T[(y & 255) * 256 + (x & 255)];
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  return (x, y, oct = 3) => { let s = 0, amp = 0.5, f = 1; for (let o = 0; o < oct; o++) { s += n(x * f, y * f) * amp; amp *= 0.5; f *= 2.03; } return s / (1 - Math.pow(0.5, oct)); };
}
// Mesa de tablones de nogal: veta alargada, nudos suaves y juntas entre tablas
function texturaMadera(n, semilla) {
  const c = lienzo(n), x = c.getContext('2d'), img = x.createImageData(n, n), d = img.data;
  const fbm = ruidoValor(semilla), fibra = ruidoValor(semilla + 5), rnd = azar(semilla + 2);
  const tablas = 6, rug = new Float32Array(n * n), tonos = Array.from({length: tablas}, () => [0.85 + rnd() * 0.3, rnd() * 50, rnd() * 9]);
  for (let yy = 0; yy < n; yy++) {
    const v = yy / n, k = Math.floor(v * tablas), vt = v * tablas - k, [luz, desf, fase] = tonos[k];
    for (let xx = 0; xx < n; xx++) {
      const u = xx / n;
      const t = vt * 9 + fbm(u * 3 + desf, vt * 2 + fase, 3) * 3.2 + fbm(u * 0.7 + desf, vt * 0.6, 2) * 2;
      const f = t - Math.floor(t), linea = Math.pow(1 - Math.abs(f * 2 - 1), 5);
      const hebra = fibra(u * 30 + desf, vt * 700, 2);
      const mancha = fbm(u * 1.5 + desf, vt * 3, 2);
      const junta = Math.min(vt, 1 - vt) < 0.006 ? 0.35 : 1;
      let L = (0.62 + 0.25 * mancha - 0.32 * linea - 0.12 * hebra) * luz * junta;
      const i = (yy * n + xx) * 4;
      d[i] = Math.min(255, 128 * L + 14); d[i + 1] = Math.min(255, 74 * L + 8); d[i + 2] = Math.min(255, 42 * L + 4); d[i + 3] = 255;
      rug[yy * n + xx] = 0.45 + 0.25 * linea + 0.15 * hebra + (junta < 1 ? 0.3 : 0);
    }
  }
  x.putImageData(img, 0, 0);
  const t = color(new CanvasTexture(c)); t.wrapS = t.wrapT = RepeatWrapping;
  return {mapa: t, rug: texturaGris(rug, n)};
}
function mesa(scene, tipo, tono, borde = -0.35) {
  const D = 2.4, An = 4;
  let mat;
  if (tipo === 'madera') {
    const {mapa, rug} = texturaMadera(2048, 17);
    mapa.repeat.set(2, 1.2); rug.repeat.set(2, 1.2);
    mat = new MeshPhysicalMaterial({map: mapa, roughness: 0.62, roughnessMap: rug, clearcoat: 0.15, clearcoatRoughness: 0.3, bumpMap: rug, bumpScale: 0.35});
  } else {
    const alto = ruido(256, 3, 1), normal = mapaNormal(alto, 256, 2.2); normal.repeat.set(20, 12);
    const tonos = {verde: [0x0b2e20, 0x3f8a64], rojo: [0x4a0a12, 0xc05060], azul: [0x0e1a3a, 0x5a78c0], burdeos: [0x2a0610, 0x7a2a3c]};
    const [c1, c2] = tonos[tono];
    mat = new MeshPhysicalMaterial({color: c1, roughness: 0.9, normalMap: normal, normalScale: new Vector2(0.35, 0.35), sheen: 1, sheenRoughness: 0.45, sheenColor: new Color(c2)});
  }
  const m = new Mesh(new RoundedBoxGeometry(An, 0.04, D, 4, 0.012), mat);
  m.position.set(0, -0.02, borde + D / 2); m.receiveShadow = true; scene.add(m); return m;
}

// ---------- Objetos comunes ----------
function bolaNavidad(tipo, r) {
  const g = new Group();
  const mats = {
    oro: new MeshPhysicalMaterial({color: 0xe0ad4f, metalness: 1, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.08}),
    rojo: new MeshPhysicalMaterial({color: 0x9a0f1d, metalness: 0.55, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05}),
    escarcha: new MeshPhysicalMaterial({color: 0xd9c49a, metalness: 1, roughness: 0.42, roughnessMap: ESCARCHA, bumpMap: ESCARCHA, bumpScale: 2}),
    verde: new MeshPhysicalMaterial({color: 0x0f4a33, metalness: 0.4, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.1}),
    plata: new MeshPhysicalMaterial({color: 0xdfe3ea, metalness: 1, roughness: 0.1}),
    azul: new MeshPhysicalMaterial({color: 0x1d3f8f, metalness: 0.6, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05}),
  };
  const esfera = new Mesh(new SphereGeometry(r, 64, 48), mats[tipo]); esfera.castShadow = true; esfera.receiveShadow = true; g.add(esfera);
  const metal = new MeshPhysicalMaterial({color: 0xcfa24a, metalness: 1, roughness: 0.32});
  const tapa = new Mesh(new CylinderGeometry(r * 0.24, r * 0.27, r * 0.28, 32), metal); tapa.position.y = r * 1.02; tapa.castShadow = true; g.add(tapa);
  const aro = new Mesh(new TorusGeometry(r * 0.12, r * 0.03, 12, 32), metal); aro.position.y = r * 1.25; g.add(aro);
  return g;
}
function bolaEnMesa(scene, tipo, r, x, z, giro = 0) {
  const b = bolaNavidad(tipo, r); b.position.set(x, r, z); b.rotation.set(0, giro, Math.PI / 2 - 0.25); scene.add(b);
  sombra(scene, x, z, r * 1.5, r * 1.5, 0.9); return b;
}
function estrella(r1, r2, puntas = 5) {
  const s = new Shape();
  for (let i = 0; i <= puntas * 2; i++) { const a = i / (puntas * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? r2 : r1; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new ExtrudeGeometry(s, {depth: 0.0005, bevelEnabled: false});
}
function confeti(scene, n, cx, cz, rx, rz, semilla, colores = [0xe8b85a], tam = 0.0065, excluir = null) {
  const rnd = azar(semilla), geo = estrella(tam, tam * 0.45);
  const mats = colores.map(c => new MeshPhysicalMaterial({color: c, metalness: 1, roughness: 0.25, side: DoubleSide}));
  let puestos = 0, intentos = 0;
  while (puestos < n && intentos++ < n * 20) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
    const x = cx + Math.cos(a) * d * rx, z = cz + Math.sin(a) * d * rz;
    if (excluir && excluir(x, z)) continue;
    const m = new Mesh(geo, mats[Math.floor(rnd() * mats.length)]);
    m.position.set(x, 0.0004 + rnd() * 0.0005, z); m.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, rnd() * 6); m.receiveShadow = true; m.castShadow = true; scene.add(m); puestos++;
  }
}
// Rama de abeto con miles de agujas
function ramaPino(scene, puntos, semilla, largo = 0.022, densidad = 900) {
  const curva = new CatmullRomCurve3(puntos.map(p => new Vector3(...p)));
  const tallo = new Mesh(new TubeGeometry(curva, 60, 0.0016, 6), new MeshPhysicalMaterial({color: 0x4a3220, roughness: 0.8})); tallo.castShadow = true; scene.add(tallo);
  const geo = new CylinderGeometry(0.00045, 0.0007, largo, 4, 1); geo.translate(0, largo / 2, 0);
  const mat = new MeshPhysicalMaterial({color: 0xffffff, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4});
  const agujas = new InstancedMesh(geo, mat, densidad); agujas.castShadow = true; agujas.receiveShadow = true;
  const rnd = azar(semilla), m = new Matrix4(), q = new Quaternion(), e = new Euler(), col = new Color(), arriba = new Vector3(0, 1, 0);
  for (let i = 0; i < densidad; i++) {
    const t = i / densidad, p = curva.getPointAt(t), tg = curva.getTangentAt(t);
    const ang = rnd() * Math.PI * 2;
    // perpendicular aleatoria a la rama, inclinada hacia la punta
    const lado = new Vector3().crossVectors(tg, arriba).normalize();
    const sube = new Vector3().crossVectors(lado, tg).normalize();
    const dir = lado.multiplyScalar(Math.cos(ang)).add(sube.multiplyScalar(Math.sin(ang) * 0.75 + 0.15)).normalize().add(tg.clone().multiplyScalar(0.55)).normalize();
    q.setFromUnitVectors(arriba, dir);
    const s = (0.65 + rnd() * 0.45) * (t > 0.92 ? (1 - t) * 10 + 0.3 : 1);
    m.compose(p, q, new Vector3(1, s, 1)); agujas.setMatrixAt(i, m);
    col.setRGB(0.04 + rnd() * 0.04, 0.16 + rnd() * 0.1, 0.08 + rnd() * 0.05); agujas.setColorAt(i, col);
  }
  scene.add(agujas);
  return agujas;
}

// Papel con un dibujo: plano algo curvado, como una tarjeta real
function tarjeta(tex, ancho, alto, curva = 0.002, extra = {}) {
  const geo = new PlaneGeometry(ancho, alto, 24, 24), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (ancho / 2), y = p.getY(i) / (alto / 2); p.setZ(i, curva * (x * x * 0.6 + y * y * 0.4)); }
  geo.computeVertexNormals();
  const m = new Mesh(geo, papelMat(tex, {side: DoubleSide, ...extra})); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function tumbar(m, x, y, z, giro = 0) { m.rotation.set(-Math.PI / 2, 0, giro); m.position.set(x, y, z); return m; }

// Ficha roja translúcida como las del bingo
function ficha(r = 0.012) {
  const m = new Mesh(new CylinderGeometry(r, r, 0.0032, 48), new MeshPhysicalMaterial({color: 0xff3b47, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, transmission: 0.7, thickness: 0.003, ior: 1.45, attenuationColor: new Color(0xd01826), attenuationDistance: 0.006}));
  m.castShadow = true; return m;
}

// ---------- Escenas ----------
const escenas = {};


// Tira de cinta de raso a lo largo de una curva (lado fijo o perpendicular a la vertical)
function tira(puntos, ancho, lado, segs = 140) {
  const curva = new CatmullRomCurve3(puntos), pos = [], idx = [], arriba = new Vector3(0, 1, 0);
  for (let i = 0; i <= segs; i++) {
    const p = curva.getPointAt(i / segs), t = curva.getTangentAt(i / segs);
    const l = lado ? lado.clone() : new Vector3().crossVectors(t, arriba).normalize();
    const nrm = new Vector3().crossVectors(t, l).normalize();
    for (let j = 0; j < 5; j++) { const u = j / 2 - 1; pos.push(...p.clone().addScaledVector(l, u * ancho / 2).addScaledVector(nrm, (1 - u * u) * ancho * 0.07).toArray()); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j, b = a + 5; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new BufferGeometry(); geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// Regalo envuelto con cinta y lazo
function regalo(scene, {x, z, giro, B, Hb, P, papel, cinta, lazo = true}) {
  const g = new Group(); g.position.set(x, 0, z); g.rotation.y = giro; scene.add(g);
  const caja = new Mesh(new RoundedBoxGeometry(B, Hb, P, 3, 0.004), new MeshPhysicalMaterial({map: papel, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3, bumpMap: PAPEL, bumpScale: 0.15}));
  caja.position.y = Hb / 2; caja.castShadow = true; caja.receiveShadow = true; g.add(caja);
  const a = 0.016 * (B / 0.15);
  const c1 = new Mesh(new BoxGeometry(B + 0.002, Hb + 0.002, a), cinta); c1.position.y = Hb / 2; c1.castShadow = true; g.add(c1);
  const c2 = new Mesh(new BoxGeometry(a, Hb + 0.002, P + 0.002), cinta); c2.position.y = Hb / 2; c2.castShadow = true; g.add(c2);
  if (lazo) {
    const k = B / 0.15, cintaD = cinta.clone(); cintaD.side = DoubleSide;
    const lazada = (giroL, alto, largo) => {
      const pts = [[0, 0, 0], [0.012, 0.012 * alto, 0], [0.032, 0.026 * alto, 0], [0.05 * largo, 0.022 * alto, 0], [0.056 * largo, 0.008 * alto, 0], [0.04 * largo, -0.001, 0], [0.012, 0.0, 0]].map(p => new Vector3(...p).multiplyScalar(k));
      const m = new Mesh(tira(pts, 0.017 * k, new Vector3(0, 0, 1)), cintaD); m.rotation.y = giroL; m.position.y = Hb + 0.002; m.castShadow = true; g.add(m);
    };
    lazada(0.35, 1, 1); lazada(Math.PI + 0.35, 1, 1); lazada(Math.PI / 2 + 0.6, 0.8, 0.85); lazada(-Math.PI / 2 + 0.15, 0.8, 0.85);
    for (const [a, l] of [[0.9, 0.07], [2.6, 0.06]]) { // colas sobre la tapa
      const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new Vector3(Math.cos(a) * t * l * k, 0.003 + Math.sin(t * 3) * 0.002 + (1 - t) * 0.004, Math.sin(a) * t * l * k)); }
      const m = new Mesh(tira(pts, 0.016 * k, null), cintaD); m.position.y = Hb; m.castShadow = true; g.add(m);
    }
    const nudo = new Mesh(new SphereGeometry(0.0095 * k, 24, 16), cinta); nudo.scale.set(1.1, 0.75, 0.9); nudo.position.y = Hb + 0.006 * k; nudo.castShadow = true; g.add(nudo);
  }
  sombra(scene, x, z, B * 0.75, P * 0.75, 0.75, giro);
  return g;
}
function papelRegalo(fondo, dibujo, semilla) {
  const c = lienzo(512), x = c.getContext('2d');
  x.fillStyle = fondo; x.fillRect(0, 0, 512, 512); dibujo(x); grano(x, 512, 512, 0.06, semilla);
  const t = color(new CanvasTexture(c)); t.wrapS = t.wrapT = RepeatWrapping; return t;
}
function estrellas2d(x, col, paso, r) {
  x.fillStyle = col;
  for (let yy = 0; yy < 512 / paso; yy++) for (let xx = 0; xx < 512 / paso; xx++) {
    const cx = xx * paso + (yy % 2) * paso / 2 + paso / 4, cy = yy * paso + paso / 2;
    x.save(); x.translate(cx, cy); x.beginPath();
    for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; i ? x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    x.fill(); x.restore();
  }
}
const cintaMat = (c, brillo) => new MeshPhysicalMaterial({color: c, metalness: 0.7, roughness: 0.3, sheen: 1, sheenColor: new Color(brillo)});

// Amigo invisible: el sobre rojo apoyado en un regalo, con la tarjeta «Te ha tocado: Lucía» asomando
escenas.amigo = function (scene) {
  mesa(scene, 'terciopelo', 'verde', -0.34);
  const verdeOro = papelRegalo('#0e4a33', x => estrellas2d(x, 'rgba(232,190,100,.92)', 64, 10), 7); verdeOro.repeat.set(1.6, 1.6);
  regalo(scene, {x: 0.05, z: -0.15, giro: -0.12, B: 0.22, Hb: 0.15, P: 0.17, papel: verdeOro, cinta: cintaMat(0xe2b04f, 0xffe2a0)});
  const rayas = papelRegalo('#a5121e', x => { for (let i = -512; i < 1024; i += 48) { x.fillStyle = 'rgba(255,246,223,.9)'; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 14, 0); x.lineTo(i + 14 + 512, 512); x.lineTo(i + 512, 512); x.fill(); } }, 8); rayas.repeat.set(1.2, 1.2);
  regalo(scene, {x: 0.27, z: -0.2, giro: 0.45, B: 0.11, Hb: 0.085, P: 0.11, papel: rayas, cinta: cintaMat(0xdfe3ea, 0xffffff)});

  // Sobre, de pie y algo inclinado hacia atrás
  const W = 0.17, H = 0.115;
  const sobre = new Group(); sobre.position.set(-0.04, 0.0, 0.03); sobre.rotation.set(-0.5, 0.1, 0); scene.add(sobre);
  const cr = lienzo(512), xr = cr.getContext('2d'); xr.fillStyle = '#b3141f'; xr.fillRect(0, 0, 512, 512); grano(xr, 512, 512, 0.08, 5);
  const rojo = color(new CanvasTexture(cr));
  const matSobre = papelMat(rojo, {roughness: 0.72, sheen: 0.3, sheenColor: new Color(0xff8080), side: DoubleSide});
  const matInterior = papelMat(null, {color: 0x6e0a13, roughness: 0.85, side: DoubleSide});
  const fondo = new Mesh(new PlaneGeometry(W, H), matSobre); fondo.position.set(0, H / 2, 0); fondo.castShadow = true; fondo.receiveShadow = true; sobre.add(fondo);
  // Solapa abierta hacia arriba, por detrás de la tarjeta
  const sol = new Shape(); sol.moveTo(-W / 2, 0); sol.lineTo(W / 2, 0); sol.lineTo(W * 0.07, H * 0.5); sol.quadraticCurveTo(0, H * 0.56, -W * 0.07, H * 0.5); sol.closePath();
  const solapa = new Mesh(new ShapeGeometry(sol, 16), matInterior); solapa.position.set(0, H, -0.0006); solapa.rotation.x = -0.12; solapa.castShadow = true; sobre.add(solapa);
  // Tarjeta
  const ct = lienzo(1024, 700), xt = ct.getContext('2d');
  xt.fillStyle = '#fbf3e2'; xt.fillRect(0, 0, 1024, 700);
  xt.strokeStyle = '#c9973f'; xt.lineWidth = 7; xt.strokeRect(34, 34, 956, 632); xt.lineWidth = 2.5; xt.strokeRect(52, 52, 920, 596);
  xt.letterSpacing = '10px'; texto(xt, 'TE HA TOCADO', 512, 150, '800 56px Inter', '#b3141f'); xt.letterSpacing = '0px';
  texto(xt, 'Lucía', 512, 318, 'italic 700 210px "Bitstream Charter", "DejaVu Serif", serif', '#14241f');
  xt.fillStyle = '#c9973f'; xt.fillRect(402, 450, 220, 5);
  texto(xt, 'Presupuesto: 20 €  ·  Sorteo del 24', 512, 530, '600 40px Inter', '#5b5a52');
  grano(xt, 1024, 700, 0.04, 9);
  const wC = W * 0.88, hC = wC * 700 / 1024;
  const card = tarjeta(color(new CanvasTexture(ct)), wC, hC, 0.0012); card.position.set(0.002, H * 0.36 + hC / 2 + 0.006, 0.0012); card.rotation.z = -0.035; sobre.add(card);
  // Bolsillo delantero con la uve de las solapas
  const s = new Shape(); s.moveTo(-W / 2, 0); s.lineTo(W / 2, 0); s.lineTo(W / 2, H * 0.6); s.lineTo(0, H * 0.34); s.lineTo(-W / 2, H * 0.6); s.closePath();
  const bolsillo = new Mesh(new ShapeGeometry(s, 12), matSobre); bolsillo.position.z = 0.0028; bolsillo.castShadow = true; bolsillo.receiveShadow = true; sobre.add(bolsillo);
  const pl = new Shape(); pl.moveTo(-W / 2, H * 0.6); pl.lineTo(0, H * 0.34); pl.lineTo(W / 2, H * 0.6); pl.lineTo(W / 2, H * 0.588); pl.lineTo(0, H * 0.326); pl.lineTo(-W / 2, H * 0.588); pl.closePath();
  const pliegue = new Mesh(new ShapeGeometry(pl), new MeshBasicMaterial({color: 0x2a0205, transparent: true, opacity: 0.4})); pliegue.position.z = 0.0029; sobre.add(pliegue);
  // Sello de lacre dorado con una estrella
  const sello = new Group(); sello.position.set(0, H * 0.34, 0.0045); sobre.add(sello);
  const lacreGeo = new CylinderGeometry(0.0155, 0.0165, 0.003, 48, 1), lp = lacreGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) { const xx = lp.getX(i), zz = lp.getZ(i), a = Math.atan2(zz, xx), r = Math.hypot(xx, zz); if (r > 0.012) { const k = 1 + Math.sin(a * 7) * 0.05 + Math.sin(a * 13 + 1) * 0.03; lp.setX(i, xx * k); lp.setZ(i, zz * k); } }
  lacreGeo.computeVertexNormals();
  const lacre = new Mesh(lacreGeo, new MeshPhysicalMaterial({color: 0xc8963c, metalness: 0.85, roughness: 0.3, clearcoat: 0.5})); lacre.rotation.x = Math.PI / 2; lacre.castShadow = true; sello.add(lacre);
  const estSh = new Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.0038 : 0.0088; i ? estSh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : estSh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const estS = new Mesh(new ExtrudeGeometry(estSh, {depth: 0.0006, bevelEnabled: true, bevelThickness: 0.0004, bevelSize: 0.0003, bevelSegments: 2}), ORO()); estS.position.z = 0.0015; sello.add(estS);
  const anillo = new Mesh(new TorusGeometry(0.0125, 0.0007, 8, 48), LATON()); anillo.position.z = 0.0016; sello.add(anillo);
  sombra(scene, -0.04, -0.0, 0.12, 0.06, 0.6, 0.1);

  // Abeto, bolas y estrellas
  ramaPino(scene, [[-0.5, 0.008, -0.2], [-0.38, 0.012, -0.12], [-0.29, 0.014, -0.08], [-0.22, 0.012, -0.09]], 3, 0.024, 1700);
  ramaPino(scene, [[-0.46, 0.008, -0.02], [-0.36, 0.012, -0.04], [-0.3, 0.01, -0.02]], 8, 0.019, 800);
  bolaEnMesa(scene, 'rojo', 0.03, -0.22, 0.07, 0.4);
  bolaEnMesa(scene, 'oro', 0.022, 0.17, 0.1, 1.2);
  bolaEnMesa(scene, 'escarcha', 0.018, -0.15, 0.17, 2.2);
  confeti(scene, 45, 0, 0.12, 0.4, 0.12, 31, [0xe8b85a, 0xe8b85a, 0xd9dde3], 0.0065, (x, z) => Math.abs(x + 0.04) < 0.1 && z < 0.06);
  return {pos: [0.0, 0.21, 0.64], mira: [0.01, 0.065, -0.06], foco: [-0.04, 0.07, 0.0], fov: 30, apertura: 0.0018, borde: -0.34};
};

// Vela encendida en un candelero de latón
function vela(scene, x, z) {
  const g = new Group(); g.position.set(x, 0, z); scene.add(g);
  const perfil = [[0, 0], [0.034, 0], [0.036, 0.003], [0.03, 0.006], [0.012, 0.01], [0.009, 0.03], [0.016, 0.036], [0.017, 0.04], [0.013, 0.041], [0, 0.041]].map(([a, b]) => new Vector2(a, b));
  const candelero = new Mesh(new LatheGeometry(perfil, 64), LATON()); candelero.castShadow = true; candelero.receiveShadow = true; g.add(candelero);
  const cera = new Mesh(new CylinderGeometry(0.0115, 0.0115, 0.1, 48), new MeshPhysicalMaterial({color: 0xf1e4c4, roughness: 0.45, transmission: 0.25, thickness: 0.02, attenuationColor: new Color(0xf0c890), attenuationDistance: 0.03})); cera.position.y = 0.041 + 0.05; cera.castShadow = true; g.add(cera);
  const charco = new Mesh(new CircleGeometry(0.0095, 32), new MeshPhysicalMaterial({color: 0xf6e2b0, roughness: 0.1, emissive: 0xffa040, emissiveIntensity: 0.25})); charco.rotation.x = -Math.PI / 2; charco.position.y = 0.1411; g.add(charco);
  const mecha = new Mesh(new CylinderGeometry(0.0006, 0.0006, 0.008, 8), new MeshBasicMaterial({color: 0x1a1008})); mecha.position.y = 0.145; g.add(mecha);
  const llama = new Mesh(new SphereGeometry(0.0042, 24, 16), new MeshBasicMaterial({color: new Color().setRGB(9, 5.2, 1.6)})); llama.scale.set(1, 2.7, 1); llama.position.y = 0.158; g.add(llama);
  const nucleo = new Mesh(new SphereGeometry(0.0022, 16, 12), new MeshBasicMaterial({color: new Color().setRGB(3, 4, 8)})); nucleo.scale.set(1, 1.6, 1); nucleo.position.y = 0.151; g.add(nucleo);
  const luz = new PointLight(0xffa64d, 0.05, 1.2, 2); luz.position.y = 0.16; g.add(luz);
  sombra(scene, x, z, 0.045, 0.045, 0.7);
}

// Bingo de la cena: el cartón de frases con fichas junto al plato, la copa y los cubiertos
escenas.cena = function (scene) {
  mesa(scene, 'terciopelo', 'burdeos', -0.5);
  const perfil = [[0, 0.002], [0.06, 0.002], [0.075, 0.006], [0.08, 0.008], [0.12, 0.014], [0.125, 0.016], [0.127, 0.0145], [0.12, 0.011], [0.08, 0.004], [0.065, 0.0], [0, 0.0]].map(([x, y]) => new Vector2(x, y));
  const plato = new Mesh(new LatheGeometry(perfil, 96), new MeshPhysicalMaterial({color: 0xd8d1c3, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.12, side: DoubleSide}));
  plato.position.set(-0.29, 0.001, -0.2); plato.castShadow = true; plato.receiveShadow = true; scene.add(plato);
  const filo = new Mesh(new TorusGeometry(0.1205, 0.0011, 8, 128), ORO()); filo.rotation.x = -Math.PI / 2; filo.position.set(-0.29, 0.0151, -0.2); scene.add(filo);
  sombra(scene, -0.29, -0.2, 0.15, 0.15, 0.6);
  // Copa de vino tinto
  const perfilCopa = [[0, 0], [0.034, 0], [0.036, 0.0015], [0.006, 0.004], [0.0035, 0.01], [0.003, 0.07], [0.006, 0.078], [0.024, 0.09], [0.036, 0.11], [0.04, 0.13], [0.038, 0.155], [0.0355, 0.17], [0.0345, 0.17], [0.037, 0.155], [0.0385, 0.13], [0.0345, 0.11], [0.023, 0.092], [0.006, 0.081], [0, 0.08]].map(([x, y]) => new Vector2(x, y));
  const vidrio = new MeshPhysicalMaterial({color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.0015, ior: 1.5, metalness: 0, clearcoat: 1, specularIntensity: 1, envMapIntensity: 1.5, side: DoubleSide});
  const copa = new Group(); copa.position.set(0.19, 0, -0.17); scene.add(copa);
  copa.add(new Mesh(new LatheGeometry(perfilCopa, 96), vidrio));
  const perfilVino = [[0, 0.0815], [0.006, 0.0815], [0.022, 0.092], [0.032, 0.106], [0.0355, 0.118], [0, 0.118]].map(([x, y]) => new Vector2(x, y));
  copa.add(new Mesh(new LatheGeometry(perfilVino, 96), new MeshPhysicalMaterial({color: 0xffffff, roughness: 0.03, transmission: 1, thickness: 0.05, ior: 1.34, attenuationColor: new Color(0x6a0010), attenuationDistance: 0.008, specularIntensity: 1})));
  const sup = new Mesh(new CircleGeometry(0.0355, 64), new MeshPhysicalMaterial({color: 0x2a0006, roughness: 0.05, clearcoat: 1, metalness: 0.2})); sup.rotation.x = -Math.PI / 2; sup.position.y = 0.118; copa.add(sup);
  sombra(scene, 0.19, -0.17, 0.05, 0.05, 0.35);
  vela(scene, -0.07, -0.27);
  // Tenedor
  const plata = CROMO(); plata.roughness = 0.16;
  const tenedor = new Group(); tenedor.position.set(-0.43, 0.002, -0.2); tenedor.rotation.y = 0.2; scene.add(tenedor);
  const mango = new Mesh(new RoundedBoxGeometry(0.012, 0.003, 0.11, 2, 0.0014), plata); mango.position.z = 0.05; mango.castShadow = true; tenedor.add(mango);
  const cabeza = new Mesh(new RoundedBoxGeometry(0.02, 0.002, 0.03, 2, 0.0009), plata); cabeza.position.z = -0.02; cabeza.castShadow = true; tenedor.add(cabeza);
  for (let i = 0; i < 4; i++) { const p = new Mesh(new BoxGeometry(0.0028, 0.0018, 0.036), plata); p.position.set(-0.0072 + i * 0.0048, 0, -0.05); p.castShadow = true; tenedor.add(p); }
  // Cartón de frases
  const N = 1200, cc = lienzo(N, Math.round(N * 1.18)), x = cc.getContext('2d'), Hc = cc.height;
  x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, N, Hc);
  x.fillStyle = '#b3141f'; x.fillRect(0, 0, N, 170);
  x.letterSpacing = '6px'; texto(x, 'BINGO DE LA CENA', N / 2, 74, '900 80px Inter', '#fff6df'); x.letterSpacing = '0px';
  texto(x, 'Marca la frase en cuanto alguien la diga', N / 2, 132, '600 38px Inter', 'rgba(255,240,210,.92)');
  const frases = [['«¿Y los', 'novios?»'], ['Se derrama', 'una copa'], ['«En mis', 'tiempos…»'], ['Se habla', 'de fútbol'], ['Alguien se', 'duerme en', 'el sofá'], ['«¿Cuánto te', 'ha costado?»'], ['«Esto antes', 'no pasaba»'], ['Un chiste', 'malísimo'], ['«Qué rápido', 'pasa el año»']];
  const m0 = 60, gp = 22, cw = (N - m0 * 2 - gp * 2) / 3, top = 220, ch = (Hc - top - 90 - gp * 2) / 3;
  frases.forEach((f, i) => {
    const cx = m0 + (i % 3) * (cw + gp), cy = top + Math.floor(i / 3) * (ch + gp);
    redondo(x, cx, cy, cw, ch, 22); x.fillStyle = '#fffdf7'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#d8c7a3'; x.stroke();
    lineas(x, f, cx + cw / 2, cy + ch / 2 - (f.length - 1) * 31, 62, '700 52px Inter', '#1d2a28');
  });
  texto(x, '¡Línea!  ·  ¡Bingo!', N / 2, Hc - 48, '800 46px Inter', '#b3141f');
  // Frases ya cantadas, rodeadas a rotulador
  const rndR = azar(77);
  for (const i of [0, 4, 8]) {
    const cx = m0 + (i % 3) * (cw + gp) + cw / 2, cy = top + Math.floor(i / 3) * (ch + gp) + ch / 2;
    x.strokeStyle = 'rgba(196,18,36,.86)'; x.lineCap = 'round'; x.lineWidth = 9;
    x.beginPath();
    for (let a = 0; a <= Math.PI * 2.25; a += 0.05) { const r = 1 + Math.sin(a * 3 + i) * 0.025 + a * 0.012; const px = cx + Math.cos(a - 0.6) * cw * 0.47 * r + (rndR() - 0.5) * 1.5, py = cy + Math.sin(a - 0.6) * ch * 0.45 * r + (rndR() - 0.5) * 1.5; a ? x.lineTo(px, py) : x.moveTo(px, py); }
    x.stroke();
  }
  grano(x, N, Hc, 0.035, 12);
  const Wc = 0.19, Hcm = Wc * Hc / N;
  const carton = tarjeta(color(new CanvasTexture(cc)), Wc, Hcm, 0.0012); tumbar(carton, 0.0, 0.0014, -0.005, -0.1); scene.add(carton);
  sombra(scene, 0.0, -0.005, 0.12, 0.15, 0.45, -0.1);
  // Rotulador rojo encima del cartón
  const boli = new Group(); boli.position.set(0.155, 0.0064, 0.045); boli.rotation.set(0, 1.15, 0); scene.add(boli);
  const lacaR = new MeshPhysicalMaterial({color: 0xb3141f, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08});
  const cuerpoB = new Mesh(new CylinderGeometry(0.0058, 0.0058, 0.1, 32), lacaR); cuerpoB.rotation.z = Math.PI / 2; cuerpoB.castShadow = true; boli.add(cuerpoB);
  const capu = new Mesh(new CylinderGeometry(0.0064, 0.0064, 0.045, 32), new MeshPhysicalMaterial({color: 0x1a1a1a, roughness: 0.3, clearcoat: 0.6})); capu.rotation.z = Math.PI / 2; capu.position.x = -0.065; capu.castShadow = true; boli.add(capu);
  const clip = new Mesh(new BoxGeometry(0.03, 0.0012, 0.0026), ORO()); clip.position.set(-0.07, 0.0068, 0); boli.add(clip);
  const punta = new Mesh(new CylinderGeometry(0.0064, 0.0058, 0.004, 32), ORO()); punta.rotation.z = Math.PI / 2; punta.position.x = -0.0415; boli.add(punta);
  const culo = new Mesh(new SphereGeometry(0.0058, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), lacaR); culo.rotation.z = -Math.PI / 2; culo.position.x = 0.05; boli.add(culo);
  sombra(scene, 0.155, 0.045, 0.07, 0.012, 0.7, 1.15);
  bolaEnMesa(scene, 'oro', 0.026, 0.25, -0.06, 0.9);
  bolaEnMesa(scene, 'rojo', 0.02, -0.19, 0.12, 2.0);
  ramaPino(scene, [[0.48, 0.008, -0.34], [0.38, 0.012, -0.25], [0.31, 0.012, -0.24]], 12, 0.021, 1000);
  confeti(scene, 30, 0.0, 0.08, 0.36, 0.16, 7, [0xe8b85a], 0.006, (xx, z) => Math.abs(xx) < 0.11 && Math.abs(z - 0.02) < 0.14);
  return {pos: [0.0, 0.43, 0.42], mira: [0.0, 0.0, -0.085], foco: [0.0, 0, -0.005], fov: 34, apertura: 0.0014, borde: -0.5, clave: 4.5};
};

// ¿Quién es más probable que…?: la pregunta en un soporte, fichas de colores y la elegida, dorada y con corona
function peon(mat, esc = 1) {
  const perfil = [[0, 0], [0.016, 0], [0.0165, 0.002], [0.015, 0.005], [0.0115, 0.007], [0.008, 0.014], [0.0062, 0.024], [0.0058, 0.03], [0.009, 0.032], [0.0092, 0.0335], [0.0055, 0.035], [0.0048, 0.037], [0, 0.037]].map(([x, y]) => new Vector2(x * esc, y * esc));
  const g = new Group();
  const cuerpo = new Mesh(new LatheGeometry(perfil, 64), mat); cuerpo.castShadow = true; cuerpo.receiveShadow = true; g.add(cuerpo);
  const cabeza = new Mesh(new SphereGeometry(0.0095 * esc, 48, 32), mat); cabeza.position.y = 0.045 * esc; cabeza.castShadow = true; g.add(cabeza);
  return g;
}
escenas.quien = function (scene) {
  mesa(scene, 'madera', null, -0.3);
  const N = 1100, Hn = 760, cc = lienzo(N, Hn), x = cc.getContext('2d');
  x.fillStyle = '#fbf3e2'; x.fillRect(0, 0, N, Hn);
  x.fillStyle = '#b3141f'; x.fillRect(0, 0, N, 22); x.fillRect(0, Hn - 22, N, 22);
  x.letterSpacing = '4px'; texto(x, '¿QUIÉN ES MÁS PROBABLE QUE…', N / 2, 130, '800 48px Inter', '#b3141f'); x.letterSpacing = '0px';
  lineas(x, ['…se duerma antes', 'de las uvas?'], N / 2, 320, 122, '800 100px Inter', '#14241f');
  x.fillStyle = '#c9973f'; x.fillRect(N / 2 - 90, 548, 180, 6);
  texto(x, 'A la de tres, todos señalan', N / 2, 630, '600 42px Inter', '#6b675c');
  grano(x, N, Hn, 0.04, 21);
  const wC = 0.215, hC = wC * Hn / N;
  const soporte = new Group(); soporte.position.set(-0.06, 0, -0.1); soporte.rotation.y = 0.12; scene.add(soporte);
  const card = tarjeta(color(new CanvasTexture(cc)), wC, hC, 0.0008); card.position.set(0, 0.016 + hC / 2, 0); card.rotation.x = -0.1; soporte.add(card);
  const base = new Mesh(new CylinderGeometry(0.02, 0.022, 0.01, 48), LATON()); base.position.y = 0.005; base.castShadow = true; soporte.add(base);
  const poste = new Mesh(new CylinderGeometry(0.0018, 0.0018, 0.012, 16), LATON()); poste.position.y = 0.016; soporte.add(poste);
  for (const s of [-1, 1]) { const pinza = new Mesh(new CylinderGeometry(0.0028, 0.0028, 0.012, 20), LATON()); pinza.rotation.z = Math.PI / 2; pinza.position.set(0, 0.02, s * 0.0035); pinza.castShadow = true; soporte.add(pinza); }
  sombra(scene, -0.06, -0.08, 0.1, 0.03, 0.6, 0.12);
  // Fichas de colores, todas mirando a la dorada
  const laca = c => new MeshPhysicalMaterial({color: c, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06});
  const colores = [0xc21f2b, 0x1f6b4a, 0x1d4f9a, 0xe9e3d6, 0x6a2a8a];
  const sitio = [[-0.2, 0.02], [-0.12, 0.1], [0.0, 0.13], [0.24, 0.1], [0.27, -0.02]];
  colores.forEach((c, i) => { const p = peon(laca(c), 1.15); p.position.set(sitio[i][0], 0, sitio[i][1]); scene.add(p); sombra(scene, sitio[i][0], sitio[i][1], 0.028, 0.028, 0.75); });
  const oro = new MeshPhysicalMaterial({color: 0xe7b55a, metalness: 1, roughness: 0.13, clearcoat: 0.5});
  const ex = 0.12, ez = 0.02;
  const elegido = peon(oro, 1.5); elegido.position.set(ex, 0, ez); scene.add(elegido); sombra(scene, ex, ez, 0.04, 0.04, 0.85);
  const corona = new Group(); corona.position.set(ex, 0.0675 + 0.0105, ez); scene.add(corona);
  const coronaMat = new MeshPhysicalMaterial({color: 0xf0c060, metalness: 1, roughness: 0.15, side: DoubleSide});
  corona.add(new Mesh(new CylinderGeometry(0.0108, 0.0098, 0.006, 40, 1, true), coronaMat));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const pico = new Mesh(new CylinderGeometry(0, 0.0029, 0.0075, 4), coronaMat); pico.position.set(Math.cos(a) * 0.0102, 0.006, Math.sin(a) * 0.0102); corona.add(pico);
    const perla = new Mesh(new SphereGeometry(0.0012, 12, 8), new MeshPhysicalMaterial({color: 0xfff7ea, roughness: 0.2, clearcoat: 1})); perla.position.set(Math.cos(a) * 0.0102, 0.0102, Math.sin(a) * 0.0102); corona.add(perla);
  }
  const rubi = new Mesh(new SphereGeometry(0.0018, 16, 12), new MeshPhysicalMaterial({color: 0xc0102a, roughness: 0.05, transmission: 0.5, thickness: 0.002})); rubi.position.set(0, 0, 0.011); corona.add(rubi);
  const foco = new SpotLight(0xffd59a, 1.4, 1.2, 0.16, 0.7, 2); foco.position.set(ex + 0.05, 0.6, ez + 0.1); foco.target.position.set(ex, 0, ez); scene.add(foco, foco.target);
  bolaEnMesa(scene, 'rojo', 0.024, -0.3, -0.12, 0.4);
  bolaEnMesa(scene, 'verde', 0.02, 0.34, -0.12, 1.7);
  ramaPino(scene, [[0.5, 0.008, -0.27], [0.4, 0.012, -0.2], [0.33, 0.012, -0.2], [0.28, 0.01, -0.23]], 14, 0.022, 1200);
  confeti(scene, 40, 0.02, 0.12, 0.4, 0.12, 17, [0xe8b85a, 0xe8b85a, 0xc0303a], 0.006);
  return {pos: [0.0, 0.19, 0.55], mira: [0.0, 0.065, -0.04], foco: [0.02, 0.06, -0.05], fov: 30, apertura: 0.0012, borde: -0.3};
};

// Verdad o reto: una ruleta de madera con pivotes de latón y dos mazos de cartas
escenas.reto = function (scene) {
  mesa(scene, 'terciopelo', 'verde', -0.32);
  const N = 2048, cr = lienzo(N), x = cr.getContext('2d'), m = N / 2;
  const sectores = [['VERDAD', '#b3141f', '#fff6df'], ['RETO', '#fbf3e2', '#b3141f'], ['VERDAD', '#165c40', '#fff6df'], ['RETO', '#e8b85a', '#3a1d05'], ['VERDAD', '#b3141f', '#fff6df'], ['RETO', '#fbf3e2', '#165c40'], ['VERDAD', '#165c40', '#fff6df'], ['RETO', '#e8b85a', '#3a1d05']];
  const n = sectores.length;
  x.fillStyle = '#2a1608'; x.fillRect(0, 0, N, N);
  sectores.forEach(([s, fondo, tinta], i) => {
    const a0 = -Math.PI / 2 - Math.PI / n + i * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n;
    x.beginPath(); x.moveTo(m, m); x.arc(m, m, m * 0.97, a0, a1); x.closePath(); x.fillStyle = fondo; x.fill();
    x.strokeStyle = '#d9a64a'; x.lineWidth = 10; x.stroke();
    x.save(); x.translate(m, m); x.rotate((a0 + a1) / 2); x.fillStyle = tinta; x.font = '900 118px Inter'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.translate(m * 0.6, 0); x.rotate(Math.PI / 2); x.fillText(s, 0, 0); x.restore();
  });
  x.lineWidth = 26; x.strokeStyle = '#d9a64a'; x.beginPath(); x.arc(m, m, m * 0.97, 0, Math.PI * 2); x.stroke();
  grano(x, N, N, 0.04, 2);
  const caraTex = color(new CanvasTexture(cr));
  const R = 0.16;
  const ruleta = new Group(); ruleta.position.set(0.0, 0.215, -0.12); ruleta.rotation.y = -0.2; scene.add(ruleta);
  const rueda = new Group(); rueda.rotation.z = 0.12; ruleta.add(rueda);
  const madera = new MeshPhysicalMaterial({color: 0x5a3216, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15});
  const disco = new Mesh(new CylinderGeometry(R, R, 0.016, 128), madera); disco.rotation.x = Math.PI / 2; disco.castShadow = true; disco.receiveShadow = true; rueda.add(disco);
  const cara = new Mesh(new CircleGeometry(R * 0.995, 128), new MeshPhysicalMaterial({map: caraTex, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.08})); cara.position.z = 0.0082; cara.receiveShadow = true; rueda.add(cara);
  const aroOro = new Mesh(new TorusGeometry(R, 0.0065, 24, 160), ORO()); aroOro.position.z = 0.002; aroOro.castShadow = true; rueda.add(aroOro);
  for (let i = 0; i < n * 2; i++) {
    const a = i / (n * 2) * Math.PI * 2 + Math.PI / 2 + Math.PI / n;
    const pv = new Mesh(new CylinderGeometry(0.0022, 0.0022, 0.014, 16), LATON()); pv.rotation.x = Math.PI / 2; pv.position.set(Math.cos(a) * R * 0.935, Math.sin(a) * R * 0.935, 0.015); pv.castShadow = true; rueda.add(pv);
    const cab = new Mesh(new SphereGeometry(0.0031, 16, 12), pv.material); cab.position.set(pv.position.x, pv.position.y, 0.022); cab.castShadow = true; rueda.add(cab);
  }
  const buje = new Mesh(new CylinderGeometry(0.022, 0.025, 0.012, 48), ORO()); buje.rotation.x = Math.PI / 2; buje.position.z = 0.014; buje.castShadow = true; rueda.add(buje);
  const tapon = new Mesh(new SphereGeometry(0.012, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), ORO()); tapon.rotation.x = Math.PI / 2; tapon.position.z = 0.02; rueda.add(tapon);
  const pata = new Mesh(new RoundedBoxGeometry(0.04, 0.22, 0.03, 3, 0.006), madera); pata.position.set(0, -0.1, -0.024); pata.castShadow = true; pata.receiveShadow = true; ruleta.add(pata);
  const base = new Mesh(new RoundedBoxGeometry(0.2, 0.024, 0.11, 3, 0.008), madera); base.position.set(0, -0.203, -0.01); base.castShadow = true; base.receiveShadow = true; ruleta.add(base);
  const ind = new Shape(); ind.moveTo(-0.012, 0); ind.lineTo(0.012, 0); ind.lineTo(0, -0.034); ind.closePath();
  const flecha = new Mesh(new ExtrudeGeometry(ind, {depth: 0.004, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 2}), new MeshPhysicalMaterial({color: 0xc0182a, roughness: 0.35, clearcoat: 0.8})); flecha.position.set(0, R + 0.022, 0.024); flecha.castShadow = true; ruleta.add(flecha);
  const sujeta = new Mesh(new CylinderGeometry(0.006, 0.006, 0.034, 24), LATON()); sujeta.rotation.x = Math.PI / 2; sujeta.position.set(0, R + 0.022, 0.01); ruleta.add(sujeta);
  const brazo = new Mesh(new RoundedBoxGeometry(0.014, R + 0.04, 0.012, 2, 0.003), madera); brazo.position.set(0, (R + 0.04) / 2 - 0.01, -0.016); brazo.castShadow = true; ruleta.add(brazo);
  sombra(scene, 0.0, -0.12, 0.14, 0.08, 0.8, -0.2);
  const mazo = (titulo, sub, fondo, tinta, px, pz, giro) => {
    const cc = lienzo(512, 720), xx = cc.getContext('2d');
    xx.fillStyle = fondo; xx.fillRect(0, 0, 512, 720);
    xx.strokeStyle = 'rgba(245,200,90,.9)'; xx.lineWidth = 8; redondo(xx, 30, 30, 452, 660, 28); xx.stroke();
    texto(xx, titulo, 256, 330, '900 96px Inter', tinta, 'center', 440);
    texto(xx, sub, 256, 430, '600 40px Inter', 'rgba(255,240,210,.85)');
    grano(xx, 512, 720, 0.05, titulo.length);
    const tx = color(new CanvasTexture(cc));
    const g = new Group(); g.position.set(px, 0, pz); g.rotation.y = giro; scene.add(g);
    const lado = new MeshPhysicalMaterial({color: 0xf3ead8, roughness: 0.85});
    const arriba = new MeshPhysicalMaterial({map: tx, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3});
    const Wm = 0.068, Hm = 0.095;
    for (let i = 0; i < 3; i++) { const b = new Mesh(new RoundedBoxGeometry(Wm, 0.006, Hm, 2, 0.002), lado); b.position.set((i - 1) * 0.0015, 0.003 + i * 0.006, (i - 1) * 0.001); b.rotation.y = (i - 1) * 0.03; b.castShadow = true; b.receiveShadow = true; g.add(b); }
    const top = new Mesh(new PlaneGeometry(Wm * 0.97, Hm * 0.97), arriba); top.rotation.set(-Math.PI / 2, 0, 0.03); top.position.set(0.0015, 0.0182, 0.001); top.receiveShadow = true; g.add(top);
    sombra(scene, px, pz, 0.055, 0.07, 0.65, giro);
  };
  mazo('VERDAD', 'Sin mentir…', '#1d3f8f', '#fff6df', -0.2, 0.1, 0.32);
  mazo('RETO', '¿Te atreves?', '#b3141f', '#fff6df', 0.2, 0.11, -0.28);
  bolaEnMesa(scene, 'oro', 0.024, -0.04, 0.17, 0.4);
  bolaEnMesa(scene, 'escarcha', 0.019, 0.33, -0.05, 2.4);
  ramaPino(scene, [[-0.52, 0.008, -0.24], [-0.4, 0.012, -0.14], [-0.31, 0.014, -0.1], [-0.25, 0.012, -0.12]], 22, 0.024, 1500);
  confeti(scene, 34, 0, 0.13, 0.4, 0.1, 19, [0xe8b85a, 0xe8b85a, 0xd9dde3], 0.006, (xx, z) => (Math.abs(xx + 0.2) < 0.06 && Math.abs(z - 0.1) < 0.06) || (Math.abs(xx - 0.2) < 0.06 && Math.abs(z - 0.11) < 0.06));
  return {pos: [0.03, 0.25, 0.8], mira: [0.0, 0.135, -0.08], foco: [0.0, 0.2, -0.1], fov: 33, apertura: 0.0011, borde: -0.32};
};

// Adivina la intro: el vinilo apoyado en su funda y un cronómetro antiguo que marca 5 segundos
function texturasDisco(n, rEtiqueta) {
  const ca = lienzo(n), cr = lienzo(n), ia = ca.getContext('2d').createImageData(n, n), ir = cr.getContext('2d').createImageData(n, n);
  const bandas = [0.40, 0.52, 0.63, 0.74, 0.86], rnd = azar(7), gr = Array.from({length: 512}, () => rnd());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, r = Math.hypot(u, v), i = (y * n + x) * 4;
    const tx = r > 0 ? -v / r : 1, ty = r > 0 ? u / r : 0;
    const enSurcos = r > rEtiqueta + 0.02 && r < 0.965;
    ia.data[i] = (tx * 0.5 + 0.5) * 255; ia.data[i + 1] = (-ty * 0.5 + 0.5) * 255; ia.data[i + 2] = enSurcos ? 255 : 40; ia.data[i + 3] = 255;
    let rug = 0.30 + gr[Math.floor(r * 511)] * 0.08; if (!enSurcos) rug = 0.22;
    for (const b of bandas) if (Math.abs(r - b) < 0.006) rug = 0.12;
    if (r > 0.965) rug = 0.18;
    const g = Math.max(0, Math.min(1, rug)) * 255; ir.data[i] = ir.data[i + 1] = ir.data[i + 2] = g; ir.data[i + 3] = 255;
  }
  ca.getContext('2d').putImageData(ia, 0, 0); cr.getContext('2d').putImageData(ir, 0, 0);
  return {anis: new CanvasTexture(ca), rug: new CanvasTexture(cr)};
}
function cronometro(Rc) {
  const cuerpo = new Group();
  const caja = new Mesh(new CylinderGeometry(Rc, Rc, 0.016, 96), CROMO()); caja.rotation.x = Math.PI / 2; caja.castShadow = true; cuerpo.add(caja);
  const bisel = new Mesh(new TorusGeometry(Rc - 0.001, 0.0035, 24, 128), CROMO()); bisel.position.z = 0.008; bisel.castShadow = true; cuerpo.add(bisel);
  const cd = lienzo(1024), xd = cd.getContext('2d'), md = 512;
  xd.fillStyle = '#fbf7ee'; xd.fillRect(0, 0, 1024, 1024);
  xd.fillStyle = 'rgba(179,20,31,.2)'; xd.beginPath(); xd.moveTo(md, md); xd.arc(md, md, 455, -Math.PI / 2, -Math.PI / 2 + Math.PI / 6); xd.closePath(); xd.fill();
  for (let i = 0; i < 300; i++) { const a = i / 300 * Math.PI * 2, largo = i % 25 === 0 ? 60 : i % 5 === 0 ? 34 : 18; xd.strokeStyle = '#1d1d1d'; xd.lineWidth = i % 5 === 0 ? 6 : 2.5; xd.beginPath(); xd.moveTo(md + Math.sin(a) * 470, md - Math.cos(a) * 470); xd.lineTo(md + Math.sin(a) * (470 - largo), md - Math.cos(a) * (470 - largo)); xd.stroke(); }
  for (let s = 5; s <= 60; s += 5) { const a = s / 60 * Math.PI * 2; texto(xd, String(s), md + Math.sin(a) * 362, md - Math.cos(a) * 362, `${s === 5 ? 900 : 700} ${s === 5 ? 72 : 58}px Inter`, s === 5 ? '#b3141f' : '#1d1d1d'); }
  texto(xd, 'ADIVINA LA INTRO', md, md + 175, '800 36px Inter', '#1d1d1d');
  texto(xd, '1/5 SECOND · SWISS MADE', md, md + 222, '600 24px Inter', '#6b675c');
  grano(xd, 1024, 1024, 0.025, 6);
  const esfera = new Mesh(new CircleGeometry(Rc - 0.004, 96), new MeshPhysicalMaterial({map: color(new CanvasTexture(cd)), color: 0xf2ece0, roughness: 0.55})); esfera.position.z = 0.0086; esfera.receiveShadow = true; cuerpo.add(esfera);
  const sh = new Shape(), largo = Rc * 0.84, ancho = 0.0014; sh.moveTo(-ancho, -largo * 0.2); sh.lineTo(ancho, -largo * 0.2); sh.lineTo(ancho * 0.35, largo); sh.lineTo(-ancho * 0.35, largo); sh.closePath();
  const aguja = new Mesh(new ShapeGeometry(sh), new MeshPhysicalMaterial({color: 0xb3141f, metalness: 0.4, roughness: 0.3})); aguja.rotation.z = -5 / 60 * Math.PI * 2; aguja.position.z = 0.0093; aguja.castShadow = true; cuerpo.add(aguja);
  const eje = new Mesh(new CylinderGeometry(0.0028, 0.0028, 0.002, 24), CROMO()); eje.rotation.x = Math.PI / 2; eje.position.z = 0.0099; cuerpo.add(eje);
  const corona = new Mesh(new CylinderGeometry(0.0075, 0.0075, 0.012, 32), LATON()); corona.position.set(0, Rc + 0.006, 0); corona.castShadow = true; cuerpo.add(corona);
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const r = new Mesh(new BoxGeometry(0.0009, 0.011, 0.0009), LATON()); r.position.set(Math.cos(a) * 0.0076, Rc + 0.006, Math.sin(a) * 0.0076); cuerpo.add(r); }
  const boton = new Mesh(new CylinderGeometry(0.0045, 0.0045, 0.008, 24), CROMO()); boton.position.set(0, Rc + 0.016, 0); cuerpo.add(boton);
  const anilla = new Mesh(new TorusGeometry(0.011, 0.0022, 16, 48), LATON()); anilla.position.set(0, Rc + 0.031, 0); anilla.castShadow = true; cuerpo.add(anilla);
  const lateral = new Mesh(new CylinderGeometry(0.0035, 0.0035, 0.009, 24), CROMO()); lateral.position.set(Math.sin(0.75) * (Rc + 0.003), Math.cos(0.75) * (Rc + 0.003), 0); lateral.rotation.z = -0.75; cuerpo.add(lateral);
  return cuerpo;
}
escenas.intro = function (scene) {
  mesa(scene, 'madera', null, -0.32);
  // Funda de cartón, de pie y algo inclinada
  const F = 0.31, cf = lienzo(1024), xf = cf.getContext('2d');
  const gf = xf.createLinearGradient(0, 0, 1024, 1024); gf.addColorStop(0, '#17442f'); gf.addColorStop(1, '#0a2219'); xf.fillStyle = gf; xf.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 10; i++) { xf.strokeStyle = ['#c0303a', '#e8b85a', '#fbf3e2'][i % 3]; xf.lineWidth = 30; xf.beginPath(); xf.arc(1024, 1024, 280 + i * 46, Math.PI, Math.PI * 1.5); xf.stroke(); }
  xf.letterSpacing = '4px';
  texto(xf, 'ADIVINA', 72, 150, '900 128px Inter', '#fbf3e2', 'left');
  texto(xf, 'LA INTRO', 72, 275, '900 128px Inter', '#e8b85a', 'left');
  xf.letterSpacing = '0px';
  texto(xf, 'Éxitos para jugar en familia', 76, 368, '600 40px Inter', 'rgba(251,243,226,.82)', 'left');
  texto(xf, 'LADO A', 76, 950, '800 34px Inter', 'rgba(251,243,226,.7)', 'left');
  grano(xf, 1024, 1024, 0.07, 4);
  const funda = new Group(); funda.position.set(-0.08, 0, -0.16); funda.rotation.set(0, 0.22, 0); scene.add(funda);
  const inclin = new Group(); inclin.rotation.x = -0.14; funda.add(inclin);
  const frente = tarjeta(color(new CanvasTexture(cf)), F, F, 0.0008, {roughness: 0.72}); frente.position.set(0, F / 2, 0.0015); inclin.add(frente);
  const lomo = new Mesh(new BoxGeometry(F, F, 0.003), new MeshPhysicalMaterial({color: 0x0d2a1f, roughness: 0.8})); lomo.position.set(0, F / 2, 0); lomo.castShadow = true; lomo.receiveShadow = true; inclin.add(lomo);
  sombra(scene, -0.08, -0.15, 0.17, 0.04, 0.7, 0.22);
  // El vinilo, de canto y apoyado delante de la funda
  const R = 0.15, rEt = 0.33, {anis, rug} = texturasDisco(1024, rEt);
  const disco = new Group(); disco.position.set(0.1, 0, -0.08); disco.rotation.set(0, -0.12, 0); scene.add(disco);
  const lean = new Group(); lean.rotation.x = -0.12; disco.add(lean);
  const caraMat = new MeshPhysicalMaterial({color: 0x030304, roughness: 1, roughnessMap: rug, metalness: 0, anisotropy: 0.85, anisotropyMap: anis, envMapIntensity: 0.8, specularIntensity: 0.9, side: DoubleSide});
  const cara = new Mesh(new CircleGeometry(R, 160), caraMat); cara.position.set(0, R, 0); cara.castShadow = true; cara.receiveShadow = true; lean.add(cara);
  const canto = new Mesh(new CylinderGeometry(R, R, 0.0022, 160, 1, true), new MeshPhysicalMaterial({color: 0x0b0b0d, roughness: 0.4})); canto.rotation.x = Math.PI / 2; canto.position.set(0, R, -0.0011); lean.add(canto);
  const ce = lienzo(512), xe = ce.getContext('2d'), me = 256;
  const ge = xe.createRadialGradient(me * 0.8, me * 0.7, 20, me, me, me); ge.addColorStop(0, '#f2c766'); ge.addColorStop(1, '#c48d2c');
  xe.fillStyle = ge; xe.beginPath(); xe.arc(me, me, me, 0, Math.PI * 2); xe.fill();
  xe.strokeStyle = 'rgba(80,30,5,.55)'; xe.lineWidth = 5; xe.beginPath(); xe.arc(me, me, me * 0.9, 0, Math.PI * 2); xe.stroke();
  texto(xe, '5s', me, me * 0.6, '900 130px Inter', '#3a1d05');
  texto(xe, 'ADIVINA LA INTRO', me, me * 1.4, '800 32px Inter', '#3a1d05');
  texto(xe, 'CARA A · 33⅓', me, me * 1.58, '600 25px Inter', 'rgba(58,29,5,.75)');
  xe.fillStyle = '#0c0c0e'; xe.beginPath(); xe.arc(me, me, 16, 0, Math.PI * 2); xe.fill();
  const etiqueta = new Mesh(new CircleGeometry(R * rEt, 96), new MeshPhysicalMaterial({map: color(new CanvasTexture(ce)), roughness: 0.7})); etiqueta.position.set(0, R, 0.0003); etiqueta.rotation.z = 0.12; lean.add(etiqueta);
  sombra(scene, 0.1, -0.075, 0.12, 0.02, 0.85, -0.12);
  // Cronómetro, recostado hacia la cámara
  const crono = new Group(); crono.position.set(-0.14, 0, 0.1); crono.rotation.y = 0.3; scene.add(crono);
  const cuerpo = cronometro(0.05); cuerpo.rotation.x = -0.95; cuerpo.position.set(0, 0.05 * Math.sin(0.95) * 0.82 + 0.01, 0); crono.add(cuerpo);
  sombra(scene, -0.14, 0.09, 0.07, 0.06, 0.85);
  bolaEnMesa(scene, 'rojo', 0.024, 0.26, 0.12, 0.4);
  bolaEnMesa(scene, 'oro', 0.019, 0.02, 0.16, 1.2);
  confeti(scene, 30, 0.0, 0.16, 0.4, 0.09, 23, [0xe8b85a, 0xe8b85a, 0xd9dde3], 0.006, (xx, z) => Math.hypot(xx + 0.14, z - 0.1) < 0.06);
  return {pos: [0.02, 0.21, 0.68], mira: [0.0, 0.1, -0.06], foco: [0.06, 0.12, -0.06], fov: 33, apertura: 0.0012, borde: -0.32};
};

// ¿Cuánto me conoces?: el móvil en su soporte con la pregunta del turrón, y turrón de verdad
escenas.conoces = function (scene) {
  mesa(scene, 'madera', null, -0.3);
  const Wm = 0.074, Hm = 0.156;
  const soporte = new Group(); soporte.position.set(-0.05, 0, -0.08); soporte.rotation.y = 0.08; scene.add(soporte);
  const roble = new MeshPhysicalMaterial({color: 0xb07a45, roughness: 0.5, clearcoat: 0.3});
  const base = new Mesh(new RoundedBoxGeometry(0.09, 0.012, 0.085, 3, 0.004), roble); base.position.set(0, 0.006, -0.01); base.castShadow = true; base.receiveShadow = true; soporte.add(base);
  const labio = new Mesh(new RoundedBoxGeometry(0.09, 0.012, 0.008, 3, 0.003), roble); labio.position.set(0, 0.016, 0.028); labio.castShadow = true; soporte.add(labio);
  const lean = 0.36;
  const respaldo = new Mesh(new RoundedBoxGeometry(0.07, 0.11, 0.008, 3, 0.003), roble); respaldo.position.set(0, 0.012 + 0.055 * Math.cos(lean), 0.012 - 0.055 * Math.sin(lean) - 0.012); respaldo.rotation.x = -lean; respaldo.castShadow = true; soporte.add(respaldo);
  const movil = new Group(); movil.position.set(0, 0.012, 0.02); movil.rotation.x = -lean; soporte.add(movil);
  const cuerpo = new Mesh(new RoundedBoxGeometry(Wm, Hm, 0.008, 8, 0.0036), new MeshPhysicalMaterial({color: 0x1a1d22, metalness: 0.85, roughness: 0.25, clearcoat: 0.6})); cuerpo.position.y = Hm / 2; cuerpo.castShadow = true; cuerpo.receiveShadow = true; movil.add(cuerpo);
  const W = 900, H = Math.round(900 * Hm / Wm), cp = lienzo(W, H), x = cp.getContext('2d');
  const gf = x.createLinearGradient(0, 0, 0, H); gf.addColorStop(0, '#123329'); gf.addColorStop(1, '#0a1716'); x.fillStyle = gf; x.fillRect(0, 0, W, H);
  texto(x, '21:30', 80, 70, '700 40px Inter', '#ffffff', 'left');
  redondo(x, W / 2 - 110, 36, 220, 64, 32); x.fillStyle = '#000'; x.fill();
  texto(x, 'PREGUNTA 3 DE 10', W / 2, 220, '800 36px Inter', '#e8b85a');
  redondo(x, 90, 256, W - 180, 14, 7); x.fillStyle = 'rgba(255,255,255,.15)'; x.fill(); redondo(x, 90, 256, (W - 180) * 0.3, 14, 7); x.fillStyle = '#e8b85a'; x.fill();
  lineas(x, ['¿Cuál es mi', 'turrón favorito?'], W / 2, 420, 98, '800 82px Inter', '#ffffff');
  const resp = [['A', 'Turrón duro'], ['B', 'Turrón blando'], ['C', 'De chocolate'], ['D', 'Polvorones']];
  resp.forEach(([l, s], i) => {
    const y = 640 + i * 170, ok = i === 0;
    redondo(x, 80, y, W - 160, 136, 34); x.fillStyle = ok ? '#dff5e5' : '#fbf3e2'; x.fill();
    if (ok) { x.lineWidth = 8; x.strokeStyle = '#3cbf6a'; x.stroke(); }
    redondo(x, 112, y + 30, 76, 76, 18); x.fillStyle = ok ? '#2e9e55' : '#1d4a3c'; x.fill();
    texto(x, ok ? '✓' : l, 150, y + 69, '800 46px "DejaVu Sans", Inter', '#ffffff');
    texto(x, s, 225, y + 69, '700 56px Inter', '#14241f', 'left');
  });
  texto(x, '¡Acertaste! +10 puntos', W / 2, 1400, '700 46px Inter', '#7ee0a0');
  const brillo = x.createLinearGradient(0, 0, W, H * 0.6); brillo.addColorStop(0, 'rgba(255,255,255,0)'); brillo.addColorStop(0.45, 'rgba(255,255,255,0)'); brillo.addColorStop(0.5, 'rgba(255,255,255,.07)'); brillo.addColorStop(0.62, 'rgba(255,255,255,0)'); x.fillStyle = brillo; x.fillRect(0, 0, W, H);
  const pantalla = new Mesh(new PlaneGeometry(Wm - 0.005, Hm - 0.005), new MeshBasicMaterial({map: color(new CanvasTexture(cp)), color: new Color(1.02, 1.02, 1.02)}));
  pantalla.position.set(0, Hm / 2, 0.00405); movil.add(pantalla);
  const luzPant = new PointLight(0x9fe0c0, 0.05, 0.3, 2); luzPant.position.set(0, Hm / 2, 0.05); movil.add(luzPant);
  sombra(scene, -0.05, -0.08, 0.07, 0.07, 0.8, 0.18);
  // Turrón duro con almendras, cortado sobre una tablilla
  const turron = new Group(); turron.position.set(0.1, 0.0, -0.025); turron.rotation.y = -0.55; scene.add(turron);
  const ct = lienzo(512), xt = ct.getContext('2d'); xt.fillStyle = '#e6d2a6'; xt.fillRect(0, 0, 512, 512);
  const rndT = azar(5);
  for (let i = 0; i < 9; i++) { const ax = (i % 3) * 170 + 85 + (rndT() - 0.5) * 60, ay = Math.floor(i / 3) * 170 + 85 + (rndT() - 0.5) * 60, aw = 150 + rndT() * 50, ah = 80 + rndT() * 22, rot = rndT() * 3; xt.save(); xt.translate(ax, ay); xt.rotate(rot); const ga = xt.createRadialGradient(0, 0, 2, 0, 0, aw / 2); ga.addColorStop(0, '#f0dcb0'); ga.addColorStop(0.55, '#d7aa6a'); ga.addColorStop(0.85, '#a8692e'); ga.addColorStop(1, '#6e3e16'); xt.fillStyle = ga; xt.beginPath(); xt.ellipse(0, 0, aw / 2, ah / 2, 0, 0, Math.PI * 2); xt.fill(); xt.restore(); }
  grano(xt, 512, 512, 0.08, 9);
  const nougat = color(new CanvasTexture(ct)); nougat.wrapS = nougat.wrapT = RepeatWrapping;
  const obleaC = lienzo(256), xo = obleaC.getContext('2d'); xo.fillStyle = '#f6efe0'; xo.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 16) { xo.fillStyle = 'rgba(160,130,80,.15)'; xo.fillRect(i, 0, 2, 256); xo.fillRect(0, i, 256, 2); }
  const oblea = color(new CanvasTexture(obleaC)); oblea.wrapS = oblea.wrapT = RepeatWrapping; oblea.repeat.set(3, 3);
  const matN = new MeshPhysicalMaterial({map: nougat, roughness: 0.62, bumpMap: nougat, bumpScale: 0.8, clearcoat: 0.15});
  const matO = new MeshPhysicalMaterial({map: oblea, roughness: 0.9});
  const tabla = new Mesh(new RoundedBoxGeometry(0.12, 0.01, 0.2, 3, 0.003), new MeshPhysicalMaterial({color: 0xc89a62, roughness: 0.6, clearcoat: 0.2})); tabla.position.set(0, 0.005, 0.0); tabla.receiveShadow = true; tabla.castShadow = true; turron.add(tabla);
  const porcion = (largo, px, pz, giro) => { const g = new Mesh(new RoundedBoxGeometry(0.042, 0.026, largo, 3, 0.0025), [matN, matN, matO, matO, matN, matN]); g.position.set(px, 0.01 + 0.013, pz); g.rotation.y = giro; g.castShadow = true; g.receiveShadow = true; turron.add(g); };
  porcion(0.11, -0.012, -0.03, 0);
  for (const [px, pz, giro] of [[0.0, 0.058, 0.2], [0.034, 0.072, 0.6]]) { const g = new Mesh(new RoundedBoxGeometry(0.042, 0.026, 0.02, 3, 0.0025), [matN, matN, matO, matO, matN, matN]); g.rotation.set(-Math.PI / 2, 0, giro); g.position.set(px, 0.01 + 0.01, pz); g.castShadow = true; g.receiveShadow = true; turron.add(g); }
  sombra(scene, 0.1, -0.025, 0.09, 0.13, 0.6, -0.55);
  bolaEnMesa(scene, 'rojo', 0.024, -0.17, 0.0, 0.4);
  bolaEnMesa(scene, 'oro', 0.018, -0.12, 0.1, 1.4);
  ramaPino(scene, [[-0.5, 0.008, -0.26], [-0.38, 0.012, -0.18], [-0.29, 0.014, -0.16], [-0.23, 0.012, -0.2]], 33, 0.024, 1500);
  confeti(scene, 30, 0.0, 0.12, 0.34, 0.08, 41, [0xe8b85a, 0xe8b85a, 0xd9dde3], 0.006, (xx, z) => Math.hypot(xx - 0.12, z) < 0.12);
  return {pos: [0.03, 0.16, 0.43], mira: [0.02, 0.07, -0.06], foco: [-0.05, 0.09, -0.07], fov: 30, apertura: 0.0013, borde: -0.3};
};

// Campanadas para niños: el despertador a punto de dar las doce, las doce uvas y serpentinas
escenas.campanadas = function (scene) {
  mesa(scene, 'terciopelo', 'azul', -0.3);
  const reloj = new Group(); reloj.position.set(-0.05, 0, -0.1); reloj.rotation.y = 0.22; scene.add(reloj);
  const Rr = 0.07, Pr = 0.04, cy = Rr + 0.02;
  const lacaRoja = new MeshPhysicalMaterial({color: 0xb3141f, metalness: 0.5, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05});
  const caja = new Mesh(new CylinderGeometry(Rr, Rr, Pr, 96), lacaRoja); caja.rotation.x = Math.PI / 2; caja.position.y = cy; caja.castShadow = true; caja.receiveShadow = true; reloj.add(caja);
  for (const z of [Pr / 2, -Pr / 2]) { const b = new Mesh(new TorusGeometry(Rr, 0.005, 24, 128), ORO()); b.position.set(0, cy, z); b.castShadow = true; reloj.add(b); }
  const tapaAtras = new Mesh(new CircleGeometry(Rr, 64), ORO()); tapaAtras.position.set(0, cy, -Pr / 2 - 0.001); tapaAtras.rotation.y = Math.PI; reloj.add(tapaAtras);
  const cd = lienzo(1024), xd = cd.getContext('2d'), md = 512;
  const gd = xd.createRadialGradient(md, md, 50, md, md, 512); gd.addColorStop(0, '#fffaf0'); gd.addColorStop(1, '#efe3c8'); xd.fillStyle = gd; xd.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, l = i % 5 === 0 ? 46 : 20; xd.strokeStyle = '#2a2a2a'; xd.lineWidth = i % 5 === 0 ? 10 : 4; xd.beginPath(); xd.moveTo(md + Math.sin(a) * 480, md - Math.cos(a) * 480); xd.lineTo(md + Math.sin(a) * (480 - l), md - Math.cos(a) * (480 - l)); xd.stroke(); }
  for (let h = 1; h <= 12; h++) { const a = h / 12 * Math.PI * 2; texto(xd, String(h), md + Math.sin(a) * 372, md - Math.cos(a) * 372 + 6, `${h === 12 ? 900 : 700} ${h === 12 ? 118 : 92}px Inter`, h === 12 ? '#b3141f' : '#1d1d1d'); }
  texto(xd, '¡Feliz Año Nuevo!', md, md + 200, 'italic 700 50px "Bitstream Charter", serif', '#b3141f');
  grano(xd, 1024, 1024, 0.03, 8);
  const esfera = new Mesh(new CircleGeometry(Rr - 0.003, 96), new MeshPhysicalMaterial({map: color(new CanvasTexture(cd)), roughness: 0.45})); esfera.position.set(0, cy, Pr / 2 + 0.0005); esfera.receiveShadow = true; reloj.add(esfera);
  const aguja = (largo, ancho, ang, col, z) => { const sh = new Shape(); sh.moveTo(-ancho, -largo * 0.15); sh.lineTo(ancho, -largo * 0.15); sh.lineTo(ancho * 0.6, largo * 0.8); sh.lineTo(0, largo); sh.lineTo(-ancho * 0.6, largo * 0.8); sh.closePath(); const m = new Mesh(new ExtrudeGeometry(sh, {depth: 0.0008, bevelEnabled: false}), new MeshPhysicalMaterial({color: col, metalness: 0.6, roughness: 0.3})); m.rotation.z = -ang; m.position.set(0, cy, z); m.castShadow = true; reloj.add(m); };
  aguja(Rr * 0.55, 0.0034, (11 + 58 / 60) / 12 * Math.PI * 2, 0x161616, Pr / 2 + 0.001);
  aguja(Rr * 0.82, 0.0025, 58 / 60 * Math.PI * 2, 0x161616, Pr / 2 + 0.002);
  aguja(Rr * 0.86, 0.0008, 50 / 60 * Math.PI * 2, 0xc0182a, Pr / 2 + 0.003);
  const eje = new Mesh(new CylinderGeometry(0.003, 0.003, 0.004, 24), ORO()); eje.rotation.x = Math.PI / 2; eje.position.set(0, cy, Pr / 2 + 0.004); reloj.add(eje);
  const vidrio = new Mesh(new SphereGeometry(Rr * 2.2, 64, 32, 0, Math.PI * 2, 0, 0.47), new MeshPhysicalMaterial({color: 0xffffff, roughness: 0.02, transmission: 1, thickness: 0.002, ior: 1.5, clearcoat: 1, envMapIntensity: 1.6, transparent: true}));
  vidrio.rotation.x = Math.PI / 2; vidrio.position.set(0, cy, Pr / 2 + 0.001 - Rr * 2.2 * Math.cos(0.47)); reloj.add(vidrio);
  const perfilCamp = [[0, 0.03], [0.012, 0.029], [0.022, 0.024], [0.028, 0.014], [0.031, 0.002], [0.034, 0], [0.031, -0.001], [0.028, 0.012], [0.021, 0.022], [0.011, 0.027], [0, 0.028]].map(([x, y]) => new Vector2(x, y));
  const top = cy + Rr;
  for (const s of [-1, 1]) {
    const c = new Mesh(new LatheGeometry(perfilCamp, 64), ORO()); c.position.set(s * 0.04, top - 0.006, 0); c.rotation.z = -s * 0.55; c.castShadow = true; reloj.add(c);
    const varilla = new Mesh(new CylinderGeometry(0.0016, 0.0016, 0.016, 12), ORO()); varilla.position.set(s * 0.034, top + 0.002, 0); varilla.rotation.z = -s * 0.55; reloj.add(varilla);
    const pata = new Mesh(new CylinderGeometry(0.0035, 0.006, 0.026, 16), ORO()); pata.position.set(s * 0.045, 0.012, 0.0); pata.rotation.z = s * 0.45; pata.castShadow = true; reloj.add(pata);
    const pie = new Mesh(new SphereGeometry(0.0065, 16, 12), ORO()); pie.position.set(s * 0.051, 0.0045, 0.0); pie.castShadow = true; reloj.add(pie);
  }
  const asa = new Mesh(new TorusGeometry(0.026, 0.0028, 12, 48, Math.PI), ORO()); asa.position.set(0, top + 0.01, -0.004); asa.castShadow = true; reloj.add(asa);
  const martillo = new Mesh(new CylinderGeometry(0.0014, 0.0014, 0.026, 12), ORO()); martillo.position.set(0, top + 0.008, 0.006); reloj.add(martillo);
  const mazo = new Mesh(new SphereGeometry(0.0042, 16, 12), ORO()); mazo.position.set(0, top + 0.022, 0.006); reloj.add(mazo);
  sombra(scene, -0.05, -0.1, 0.085, 0.05, 0.85, 0.22);
  // Platito de cristal con las uvas
  const plato = new Group(); plato.position.set(0.15, 0.0, 0.06); scene.add(plato);
  const perfil = [[0, 0.002], [0.05, 0.002], [0.07, 0.008], [0.085, 0.016], [0.088, 0.0175], [0.086, 0.0145], [0.068, 0.0055], [0.05, 0.0], [0, 0]].map(([x, y]) => new Vector2(x, y));
  plato.add(new Mesh(new LatheGeometry(perfil, 96), new MeshPhysicalMaterial({color: 0xffffff, roughness: 0.03, transmission: 1, thickness: 0.004, ior: 1.5, clearcoat: 1, envMapIntensity: 1.4, side: DoubleSide})));
  const uvaMat = new MeshPhysicalMaterial({color: 0xd6e08a, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.3, transmission: 0.62, thickness: 0.02, ior: 1.36, attenuationColor: new Color(0xa2bc3e), attenuationDistance: 0.025, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new Color(0xf4ffd0)});
  const uvaGeo = new SphereGeometry(0.0105, 40, 28); uvaGeo.scale(1, 1.08, 1);
  const rndU = azar(12);
  const sitio = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; sitio.push([Math.cos(a) * 0.045, 0.0135, Math.sin(a) * 0.045]); } for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4; sitio.push([Math.cos(a) * 0.015, 0.0135, Math.sin(a) * 0.015]); } sitio.push([0.0, 0.032, 0.0]);
  for (const [ux, uy, uz] of sitio) { const u = new Mesh(uvaGeo, uvaMat); u.position.set(ux + (rndU() - 0.5) * 0.004, uy, uz + (rndU() - 0.5) * 0.004); u.rotation.set(rndU(), rndU(), rndU()); u.castShadow = true; u.receiveShadow = true; plato.add(u); }
  sombra(scene, 0.15, 0.06, 0.1, 0.1, 0.4);
  // Serpentinas
  const serp = (cx, cz, col, vueltas, dirx, dirz) => {
    const pts = [];
    for (let i = 0; i <= 140; i++) { const t = i / 140, a = t * Math.PI * 2 * vueltas, r = 0.026 + t * 0.01; pts.push(new Vector3(cx + Math.cos(a) * r + t * dirx, 0.003 + (Math.sin(a) * 0.5 + 0.5) * r * 0.9 * (1 - t * 0.6), cz + Math.sin(a) * r * 0.35 + t * dirz)); }
    const m = new Mesh(tira(pts, 0.0055, null, 500), new MeshPhysicalMaterial({color: col, roughness: 0.4, metalness: 0.35, sheen: 0.6, side: DoubleSide})); m.castShadow = true; scene.add(m);
  };
  serp(-0.32, 0.08, 0xe8b85a, 3.2, 0.16, 0.04); serp(0.2, -0.22, 0xc0303a, 2.6, 0.14, 0.02); serp(-0.25, 0.2, 0xd9dde3, 2.2, 0.12, -0.03);
  const cg = lienzo(512), xg = cg.getContext('2d'); xg.fillStyle = '#1d3f8f'; xg.fillRect(0, 0, 512, 512);
  for (let i = -512; i < 1024; i += 64) { xg.fillStyle = '#e8b85a'; xg.beginPath(); xg.moveTo(i, 0); xg.lineTo(i + 22, 0); xg.lineTo(i + 22 + 256, 512); xg.lineTo(i + 256, 512); xg.fill(); }
  estrellas2d(xg, 'rgba(255,246,223,.9)', 96, 9); grano(xg, 512, 512, 0.06, 4);
  const gorroTex = color(new CanvasTexture(cg)); gorroTex.wrapS = gorroTex.wrapT = RepeatWrapping; gorroTex.repeat.set(2, 1);
  const gorro = new Group(); gorro.position.set(0.22, 0, -0.17); gorro.rotation.set(0, 0.4, 0); scene.add(gorro);
  const cono = new Mesh(new CylinderGeometry(0.0015, 0.038, 0.11, 64, 1, true), new MeshPhysicalMaterial({map: gorroTex, roughness: 0.35, metalness: 0.3, clearcoat: 0.5, side: DoubleSide})); cono.position.y = 0.055; cono.castShadow = true; gorro.add(cono);
  const pompon = new Mesh(new SphereGeometry(0.011, 32, 24), new MeshPhysicalMaterial({color: 0xe8b85a, roughness: 0.9, sheen: 1, sheenRoughness: 0.8, sheenColor: new Color(0xfff0c0), bumpMap: ESCARCHA, bumpScale: 3})); pompon.position.y = 0.112; pompon.castShadow = true; gorro.add(pompon);
  sombra(scene, 0.22, -0.17, 0.05, 0.05, 0.75);
  bolaEnMesa(scene, 'plata', 0.024, 0.33, -0.02, 0.4);
  bolaEnMesa(scene, 'oro', 0.018, -0.27, -0.16, 1.1);
  for (const [ux, uz] of [[0.02, 0.17], [0.045, 0.185]]) { const u = new Mesh(uvaGeo, uvaMat); u.position.set(ux, 0.0105, uz); u.castShadow = true; scene.add(u); sombra(scene, ux, uz, 0.014, 0.014, 0.8); }
  confeti(scene, 60, 0, 0.1, 0.44, 0.14, 51, [0xe8b85a, 0xd9dde3, 0xc0303a, 0xe8b85a], 0.0062, (xx, z) => Math.hypot(xx - 0.15, z - 0.06) < 0.09);
  return {pos: [0.04, 0.2, 0.58], mira: [0.02, 0.075, -0.05], foco: [-0.04, 0.09, -0.08], fov: 32, apertura: 0.0012, tono: [2.4, 2.6, 3.4], borde: -0.3};
};

// ---------- Montaje común ----------
async function iniciar() {
  const q = new URLSearchParams(location.search), juego = q.get('juego') || 'reto';
  const W = +(q.get('w') || 1600), H = +(q.get('h') || 1000);
  await Promise.all(['900 40px Inter', '800 40px Inter', '700 40px Inter', '600 40px Inter', 'italic 700 40px "Bitstream Charter"', '700 40px "DejaVu Sans"'].map(f => document.fonts.load(f)));
  const renderer = new WebGLRenderer({antialias: false, preserveDrawingBuffer: true});
  renderer.setPixelRatio(1); renderer.setSize(W, H);
  renderer.toneMapping = NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  document.body.appendChild(renderer.domElement);

  PAPEL = texturaGris(ruido(256, 9, 1).map(v => 0.78 + v * 0.16), 256); PAPEL.repeat.set(3, 3);
  ESCARCHA = texturaGris(ruido(128, 21, 0), 128); ESCARCHA.repeat.set(6, 3);
  MANCHA = texturaMancha(128);

  const scene = new Scene();
  const cfg = escenas[juego](scene);
  const fondoCol = juego === 'campanadas' ? 0x070b1a : 0x0a1311;
  scene.background = new Color(fondoCol); scene.fog = new Fog(fondoCol, 1.0, 3.4);
  scene.environment = entorno(renderer, cfg.tono); scene.environmentIntensity = 0.6;

  const camera = new PerspectiveCamera(cfg.fov, W / H, 0.02, 20);
  camera.position.set(...cfg.pos); camera.lookAt(new Vector3(...cfg.mira)); camera.updateMatrixWorld(); camera.updateProjectionMatrix();

  const clave = new SpotLight(0xffdcb0, cfg.clave || 6, 4, 0.55, 0.85, 2); clave.position.set(0.55, 1.2, 0.9); clave.target.position.set(0, 0.03, 0);
  clave.castShadow = true; clave.shadow.mapSize.set(4096, 4096); clave.shadow.radius = 6; clave.shadow.bias = -0.0002; clave.shadow.normalBias = 0.002; clave.shadow.camera.near = 0.5; clave.shadow.camera.far = 3;
  scene.add(clave, clave.target);
    const contra = new SpotLight(juego === 'campanadas' ? 0x9fb8ff : 0xbcd6ff, 7, 4, 0.3, 0.8, 2); contra.position.set(-0.5, 1.4, -1.25); contra.target.position.set(0.02, 0.06, -0.12); scene.add(contra, contra.target);
  scene.add(new HemisphereLight(juego === 'campanadas' ? 0x2a3a6e : 0x2c4e43, 0x0a0f0e, 0.4));

  // Luces de árbol desenfocadas detrás del borde de la mesa
  const bokehTex = texturaBokeh(128), rnd = azar(41 + juego.length * 7);
  const tonos = juego === 'campanadas' ? [[1, 0.8, 0.45], [0.6, 0.72, 1], [1, 0.85, 0.6], [0.8, 0.7, 1], [1, 0.75, 0.4]] : [[1, 0.72, 0.32], [1, 0.62, 0.25], [1, 0.82, 0.5], [1, 0.7, 0.4], [0.9, 0.3, 0.25], [1, 0.76, 0.45]];
  const borde = new Vector3(0, 0, cfg.borde).project(camera).y;
  const dir = new Vector3();
  let puestos = 0;
  for (let i = 0; i < 400 && puestos < 52; i++) {
    const nx = -1.15 + rnd() * 2.3, ny = Math.max(borde - 0.1, -1) + rnd() * (1.15 - Math.max(borde - 0.1, -1));
    dir.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    if (dir.z > -0.2) continue;
    const zObj = cfg.borde - 0.5 - rnd() * 1.6, t = (zObj - camera.position.z) / dir.z;
    const p = camera.position.clone().addScaledVector(dir, t);
    const [r, g, b] = tonos[Math.floor(rnd() * tonos.length)];
    const sp = new Sprite(new SpriteMaterial({map: bokehTex, color: new Color(r, g, b), blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.08 + rnd() * 0.24}));
    const s = t * (0.016 + rnd() * 0.04); sp.scale.set(s, s, 1); sp.position.copy(p); scene.add(sp); puestos++;
  }
  // Un par de resplandores grandes y suaves de lámparas lejanas
  for (const [nx, ny, col, k] of [[-0.6, 0.75, [1, 0.6, 0.3], 0.7], [0.75, 0.6, juego === 'campanadas' ? [0.5, 0.6, 1] : [1, 0.75, 0.45], 0.5]]) {
    dir.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    const t = (cfg.borde - 1.6 - camera.position.z) / dir.z, p = camera.position.clone().addScaledVector(dir, t);
    const sp = new Sprite(new SpriteMaterial({map: texturaPunto(128), color: new Color(...col), blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.1 * k}));
    sp.scale.set(t * 0.8, t * 0.8, 1); sp.position.copy(p); scene.add(sp);
  }
  // Motas de polvo en la luz
  const nM = 140, mot = new Float32Array(nM * 3), rndM = azar(53);
  for (let i = 0; i < nM; i++) { mot[i * 3] = -0.5 + rndM() * 1.0; mot[i * 3 + 1] = 0.03 + rndM() * 0.4; mot[i * 3 + 2] = -0.4 + rndM() * 0.6; }
  const motasGeo = new BufferGeometry(); motasGeo.setAttribute('position', new BufferAttribute(mot, 3));
  scene.add(new Points(motasGeo, new PointsMaterial({map: texturaPunto(32), size: 0.0022, color: 0xffe2b0, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending})));

  const rt = new WebGLRenderTarget(W, H, {type: HalfFloatType, samples: 4});
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1); composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  const enfoque = new BokehPass(scene, camera, {focus: camera.position.distanceTo(new Vector3(...cfg.foco)), aperture: (cfg.apertura || 0.0015) * 14, maxblur: 0.012});
  composer.addPass(enfoque);
  composer.addPass(new UnrealBloomPass(new Vector2(W, H), 0.25, 0.5, 1.1));
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: {tDiffuse: {value: null}, grano: {value: 0.016}, vin: {value: 0.45}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float grano, vin; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; float v = 1.0 - vin * smoothstep(0.3, 0.9, length(d * vec2(1.0, 1.15)));
        c.rgb *= v; c.rgb += (h(vUv * 1000.0) - 0.5) * grano; gl_FragColor = c; }`,
  }));
  composer.render(); composer.render();
  window.listo = true;
}
iniciar().catch(e => { window.error = String(e && e.stack || e); window.listo = true; });
