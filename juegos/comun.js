'use strict';
// Piezas que comparten los juegos de la sala: guardado, sonido, confeti y la lista de jugadores.
// Cada juego carga este archivo antes que el suyo y lo usa como window.Juegos.
window.Juegos = (function () {
  const leer = (clave, defecto) => { try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch (e) { return defecto; } };
  const guardar = (clave, valor) => { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* ventana privada: no pasa nada */ } };
  const barajar = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const limpiar = s => String(s || '').replace(/\s+/g, ' ').trim();
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const whatsapp = texto => 'https://wa.me/?text=' + encodeURIComponent(texto);
  // Crea un elemento con su texto. Los nombres que escribe la gente se ponen siempre así, nunca como HTML.
  const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  const boton = (clase, texto, alPulsar) => { const b = el('button', clase, texto); b.type = 'button'; if (alPulsar) b.addEventListener('click', alPulsar); return b; };

  // ---------- Sonido (sintetizado, sin archivos) ----------
  const CLAVE_SONIDO = 'juegos-sonido';
  let ctx = null, sonido = leer(CLAVE_SONIDO, true) !== false;
  function tono(frec, inicio, dur, tipo = 'sine', vol = 0.18) {
    const t0 = ctx.currentTime + inicio, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = tipo; o.frequency.setValueAtTime(frec, t0);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function sonar(tipo) {
    if (!sonido) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      switch (tipo) {
        case 'bien': tono(784, 0, 0.18); tono(1175, 0.09, 0.32); break;
        case 'mal': tono(220, 0, 0.22, 'triangle', 0.2); tono(165, 0.14, 0.34, 'triangle', 0.2); break;
        case 'fin': [523, 659, 784, 1047].forEach((f, i) => tono(f, i * 0.11, 0.45)); break;
        case 'linea': [659, 784, 988].forEach((f, i) => tono(f, i * 0.09, 0.35)); break;
        case 'bingo': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tono(f, i * 0.1, 0.5, 'triangle', 0.2)); break;
        case 'tic': tono(1400, 0, 0.04, 'square', 0.04); break;
        case 'cuenta': tono(880, 0, 0.12, 'sine', 0.16); break;
        case 'ya': tono(1320, 0, 0.35, 'sine', 0.2); tono(1760, 0.05, 0.3, 'sine', 0.12); break;
        default: tono(660, 0, 0.08, 'sine', 0.08);
      }
    } catch (e) { /* sin audio */ }
  }
  function botonSonido(b) {
    const pintar = () => { b.setAttribute('aria-pressed', String(sonido)); b.textContent = sonido ? 'Sonido: sí' : 'Sonido: no'; };
    b.addEventListener('click', () => { sonido = !sonido; guardar(CLAVE_SONIDO, sonido); pintar(); sonar('clic'); });
    pintar();
  }

  // ---------- Confeti ----------
  let lienzo = null, dib = null, piezas = [], animando = 0;
  const COLORES = ['#f5c85a', '#e5484d', '#ffffff', '#2f9e6b', '#ffd97a'];
  function confeti(cantidad = 160) {
    if (reducido) return;
    if (!lienzo) { lienzo = el('canvas', 'confeti'); lienzo.setAttribute('aria-hidden', 'true'); document.body.append(lienzo); dib = lienzo.getContext('2d'); }
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2);
    lienzo.width = w * r; lienzo.height = h * r; dib.setTransform(r, 0, 0, r, 0, 0);
    lienzo.hidden = false;
    for (let i = 0; i < cantidad; i++) {
      piezas.push({x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4,
        tam: 6 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, color: COLORES[i % COLORES.length]});
    }
    if (!animando) animando = requestAnimationFrame(cuadro);
  }
  function cuadro() {
    animando = 0;
    const w = innerWidth, h = innerHeight;
    dib.clearRect(0, 0, w, h);
    piezas = piezas.filter(p => p.y < h + 30);
    for (const p of piezas) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      dib.save(); dib.translate(p.x, p.y); dib.rotate(p.rot); dib.fillStyle = p.color;
      dib.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2); dib.restore();
    }
    if (piezas.length) animando = requestAnimationFrame(cuadro);
    else lienzo.hidden = true;
  }

  // ---------- Jugadores (los mismos para todos los juegos de la sala) ----------
  const CLAVE_JUGADORES = 'juegos-jugadores';
  function jugadores({form, input, lista, error, max = 16, alCambiar, clave = CLAVE_JUGADORES}) {
    let nombres = leer(clave, []).filter(n => typeof n === 'string' && limpiar(n)).map(limpiar).slice(0, max);
    function pintar() {
      lista.replaceChildren(...nombres.map((n, i) => {
        const li = el('li', 'chip');
        li.append(el('span', null, n), boton('chip-x', '×', () => { nombres.splice(i, 1); guardar(clave, nombres); pintar(); }));
        li.lastChild.setAttribute('aria-label', `Quitar a ${n}`);
        return li;
      }));
      if (alCambiar) alCambiar(nombres.slice());
    }
    form.addEventListener('submit', e => {
      e.preventDefault();
      const n = limpiar(input.value).slice(0, 20);
      error.textContent = '';
      if (!n) { error.textContent = 'Escribe un nombre.'; input.focus(); return; }
      if (nombres.some(x => x.toLowerCase() === n.toLowerCase())) { error.textContent = `${n} ya está en la lista.`; input.select(); return; }
      if (nombres.length >= max) { error.textContent = `Como mucho ${max} jugadores.`; return; }
      nombres.push(n); guardar(clave, nombres);
      input.value = ''; input.focus(); sonar('clic'); pintar();
    });
    pintar();
    return {nombres: () => nombres.slice()};
  }

  // ---------- Copiar al portapapeles ----------
  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; }
    catch (e) {
      const campo = el('textarea'); campo.value = texto; campo.setAttribute('readonly', '');
      campo.className = 'sr-only'; document.body.append(campo); campo.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      campo.remove(); return ok;
    }
  }

  // ---------- Datos dentro de un enlace ----------
  // «sellar» convierte bytes en texto para el enlace, disfrazados para que no se lean a simple vista
  // (no es cifrado: quien tenga el enlace y sepa programar podría leerlo) y con un control que
  // detecta enlaces cortados. «abrirSello» hace lo contrario y devuelve null si algo no cuadra.
  function suma(bytes) { let h = 0x811c9dc5; for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function flujo(sal) {
    let a = (Math.imul(sal + 7, 2246822519) ^ 0x85ebca6b) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) & 255; };
  }
  function sellar(bytes) {
    const h = suma(bytes), datos = [...bytes, h & 255, (h >>> 8) & 255];
    const sal = (Math.random() * 256) | 0, ks = flujo(sal);
    return btoa(String.fromCharCode(sal, ...datos.map(b => b ^ ks()))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function abrirSello(texto) {
    try {
      if (!/^[A-Za-z0-9_-]{4,2000}$/.test(texto)) return null;
      const bytes = [...atob(texto.replace(/-/g, '+').replace(/_/g, '/'))].map(c => c.charCodeAt(0));
      if (bytes.length < 4) return null;
      const ks = flujo(bytes[0]), datos = bytes.slice(1).map(b => b ^ ks());
      const h2 = datos.pop(), h1 = datos.pop(), h = suma(datos);
      return (h & 255) === h1 && ((h >>> 8) & 255) === h2 ? Uint8Array.from(datos) : null;
    } catch (e) { return null; }
  }
  // Textos cortos en bytes: cada uno va con su largo delante (máximo 255 bytes).
  function textosABytes(textos) {
    const out = [];
    for (const t of textos) { const b = [...new TextEncoder().encode(t)].slice(0, 255); out.push(b.length, ...b); }
    return out;
  }
  function bytesATextos(bytes, desde = 0) {
    const textos = [], dec = new TextDecoder('utf-8', {fatal: true});
    let p = desde;
    while (p < bytes.length) {
      const n = bytes[p++];
      if (p + n > bytes.length) return null;
      textos.push(dec.decode(bytes.slice(p, p + n))); p += n;
    }
    return textos;
  }

  return {leer, guardar, barajar, limpiar, reducido, whatsapp, el, boton, sonar, botonSonido, confeti, jugadores, copiar, sellar, abrirSello, textosABytes, bytesATextos};
})();
