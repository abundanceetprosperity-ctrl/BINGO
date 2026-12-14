'use strict';
// Sintetizador de las melodías de muestra (web/melodias.js). Convierte una melodía escrita nota a
// nota en un WAV, todo en el navegador: no se descarga ningún audio. El cálculo es síncrono y
// rápido (osciladores por rotación) porque Safari solo deja sonar el audio si audio.play() llega
// en el mismo clic que lo pide. El mismo archivo sirve de «worker» para preparar las melodías en
// segundo plano antes de que salgan en el sorteo.
(() => {
  const raiz = typeof window !== 'undefined' ? window : self;
  const SR = 22050;
  const PASO = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11};
  const ACORDE = {'': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6]};

  function midi(nombre) {
    const m = /^([A-G])(#|b)?(\d)$/.exec(nombre);
    if (!m) throw new Error(`Nota no válida: ${nombre}`);
    return 12 * (Number(m[3]) + 1) + PASO[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);

  // «G4/1.5 A4/.5 | E4/3» → compases de [nota midi o null (silencio), duración en pulsos].
  // Un compás que empieza por «[3]» mide 3 pulsos aunque la canción tenga otro compás
  // (cambios de compás); queda en su propiedad «pulsos».
  function compases(texto) {
    return texto.split('|').map(c => {
      const fichas = c.trim().split(/\s+/).filter(Boolean), medida = /^\[(\d*\.?\d+)\]$/.exec(fichas[0] || '');
      if (medida) fichas.shift();
      const notas = fichas.map(t => {
        const [n, d] = t.split('/'), dur = Number(d);
        if (!(dur > 0)) throw new Error(`Duración no válida: ${t}`);
        return [n === 'R' ? null : midi(n), dur];
      });
      if (medida) notas.pulsos = Number(medida[1]);
      return notas;
    });
  }
  // «C G7,C D/2,A7 -» → por compás, sus acordes con el tramo que ocupan [desde, hasta) en pulsos.
  // «D/2» dura dos pulsos; los acordes sin duración se reparten a partes iguales lo que queda.
  // «compas» es los pulsos de cada compás: un número, o una lista si la canción cambia de compás.
  function acordes(texto, compas) {
    return texto.trim().split(/\s+/).map((c, i) => {
      const pulsos = Array.isArray(compas) ? compas[i] : compas;
      if (c === '-') return [];
      const lista = c.split(',').map(a => {
        const m = /^([A-G])(#|b)?(m7|m|7|dim)?(?:\/(\d*\.?\d+))?$/.exec(a);
        if (!m) throw new Error(`Acorde no válido: ${a}`);
        const raiz = (PASO[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
        return {raiz, tonos: ACORDE[m[3] || ''], dur: m[4] ? Number(m[4]) : null};
      });
      const fijos = lista.reduce((s, a) => s + (a.dur || 0), 0), libres = lista.filter(a => !a.dur).length;
      if (fijos > pulsos + 1e-9 || (!libres && Math.abs(fijos - pulsos) > 1e-9)) throw new Error(`Los acordes «${c}» no llenan el compás.`);
      let pos = 0;
      return lista.map(a => { const d = a.dur || (pulsos - fijos) / libres; const r = {raiz: a.raiz, tonos: a.tonos, desde: pos, hasta: pos + d}; pos += d; return r; });
    });
  }

  // Una voz: parciales armónicos con caída exponencial propia, ataque corto y salida suave.
  function voz(buf, t0, f, dur, nivel, timbre) {
    const ini = Math.round(t0 * SR), largo = Math.min(Math.round(dur * SR), buf.length - ini);
    if (largo <= 0) return;
    const ataque = Math.max(1, Math.round(timbre.ataque * SR)), salida = Math.max(1, Math.round(timbre.salida * SR));
    timbre.parciales.forEach(([k, a, caida]) => {
      const fk = f * k;
      if (fk > SR * 0.45) return;
      const w = 2 * Math.PI * fk / SR, cw = Math.cos(w), sw = Math.sin(w), factor = Math.exp(-caida / SR);
      let c = 1, s = 0, env = a * nivel;
      for (let i = 0; i < largo; i++) {
        let g = env;
        if (i < ataque) g *= i / ataque;
        const resto = largo - i;
        if (resto < salida) g *= resto / salida;
        buf[ini + i] += g * s;
        const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc;
        env *= factor;
      }
    });
  }
  const CAMPANA = {ataque: 0.003, salida: 0.12, parciales: [[1, 1, 2.4], [2, 0.38, 3.6], [3, 0.16, 5.2], [4, 0.07, 7.5]]};
  const GOLPE = {ataque: 0.006, salida: 0.1, parciales: [[1, 1, 3.2], [2, 0.3, 5], [3, 0.1, 8]]};
  const MANTO = {ataque: 0.12, salida: 0.25, parciales: [[1, 1, 0.35], [2, 0.18, 0.6], [3, 0.08, 0.9]]};
  const BAJO = {ataque: 0.005, salida: 0.12, parciales: [[1, 1, 2.2], [2, 0.35, 3.5], [3, 0.12, 5]]};

  // Ritmo del acompañamiento: [posición en pulsos, 'b' bajo o 'c' acorde]
  function patron(estilo, compas) {
    if (estilo === 'seisocho') return [[0, 'b'], [1, 'c'], [1.5, 'b'], [2.5, 'c']];
    const lista = [];
    for (let p = 0; p < compas; p++) lista.push([p, (estilo === 'vals' ? p === 0 : p % 2 === 0) ? 'b' : 'c']);
    return lista;
  }
  const tonosAcorde = ac => ac.tonos.map(i => { let n = 60 + ((ac.raiz + i) % 12); if (n > 67) n -= 12; return n; });
  const bajoDe = ac => 40 + ((ac.raiz - 4 + 12) % 12);

  // Reverberación sencilla (Schroeder): cuatro filtros peine en paralelo y dos pasa-todo.
  function reverberar(seco, mezcla) {
    const n = seco.length, mojado = new Float32Array(n);
    for (const [d, fb] of [[557, 0.78], [593, 0.77], [641, 0.76], [677, 0.75]]) {
      const linea = new Float32Array(d); let p = 0, filtro = 0;
      for (let i = 0; i < n; i++) {
        const y = linea[p]; filtro = y * 0.8 + filtro * 0.2;
        linea[p] = seco[i] + filtro * fb; mojado[i] += y * 0.25; p = (p + 1) % d;
      }
    }
    for (const d of [278, 220]) {
      const linea = new Float32Array(d); let p = 0;
      for (let i = 0; i < n; i++) {
        const b = linea[p], x = mojado[i], y = b - 0.5 * x;
        linea[p] = x + 0.5 * y; mojado[i] = y; p = (p + 1) % d;
      }
    }
    for (let i = 0; i < n; i++) seco[i] += mojado[i] * mezcla;
  }

  function wavBytes(muestras) {
    const datos = new DataView(new ArrayBuffer(44 + muestras.length * 2));
    const texto = (o, t) => { for (let i = 0; i < t.length; i++) datos.setUint8(o + i, t.charCodeAt(i)); };
    texto(0, 'RIFF'); datos.setUint32(4, 36 + muestras.length * 2, true); texto(8, 'WAVE');
    texto(12, 'fmt '); datos.setUint32(16, 16, true); datos.setUint16(20, 1, true); datos.setUint16(22, 1, true);
    datos.setUint32(24, SR, true); datos.setUint32(28, SR * 2, true); datos.setUint16(32, 2, true); datos.setUint16(34, 16, true);
    texto(36, 'data'); datos.setUint32(40, muestras.length * 2, true);
    for (let i = 0; i < muestras.length; i++) datos.setInt16(44 + i * 2, Math.max(-1, Math.min(1, muestras[i])) * 32767, true);
    return datos.buffer;
  }

  // Devuelve las muestras (Float32Array, mono, 22 050 Hz) de una melodía de web/melodias.js.
  function sintetizar(mel) {
    const melodia = compases(mel.notas), medidas = melodia.map(c => c.pulsos || mel.compas);
    const armonia = acordes(mel.acordes, medidas);
    if (melodia.length !== armonia.length) throw new Error('Cada compás necesita su acorde (o «-»).');
    const pulso = 60 / mel.tempo, veces = mel.repetir || 1;
    const largoCompas = c => c.reduce((s, [, d]) => s + d, 0);
    const vuelta = melodia.reduce((s, c) => s + largoCompas(c), 0) * pulso;
    const total = vuelta * veces + 2.2, buf = new Float32Array(Math.ceil(total * SR));
    for (let v = 0; v < veces; v++) {
      let t = v * vuelta;
      melodia.forEach((notas, i) => {
        const inicioCompas = t, dur = largoCompas(notas);
        // Melodía (una octava más aguda: suena a caja de música)
        let tn = t;
        for (const [n, d] of notas) {
          if (n !== null) voz(buf, tn, hz(n + 12), Math.min(d * pulso + 0.35, 2.6), 0.42, CAMPANA);
          tn += d * pulso;
        }
        // Acompañamiento. Las posiciones cuentan desde el principio del compás completo: en la
        // anacrusa (primer compás, más corto) las notas ocupan solo su final.
        const compas = medidas[i], lista = armonia[i], desfase = i === 0 ? compas - dur : 0;
        const momento = p => inicioCompas + (p - desfase) * pulso;
        lista.forEach((ac, j) => {
          const desde = Math.max(ac.desde, desfase), hasta = Math.min(ac.hasta, desfase + dur);
          if (hasta <= desde) return;
          const notasAc = tonosAcorde(ac), bajo = bajoDe(ac), tocaBajo = p => voz(buf, momento(p), hz(bajo), Math.min(pulso * 1.6, 1.4), 0.24, BAJO);
          if (mel.estilo === 'nana' || mel.estilo === 'himno') {
            notasAc.forEach(n => voz(buf, momento(desde), hz(n), (hasta - desde) * pulso + 0.2, 0.07, MANTO));
            const cada = mel.estilo === 'himno' ? 2 : compas;
            for (let p = desde; p < hasta - 1e-9; p += cada) tocaBajo(p);
            return;
          }
          let primero = true;
          for (const [p, tipo] of patron(mel.estilo, compas)) {
            if (p < desde - 1e-9 || p >= hasta - 1e-9) continue;
            // Cada acorde nuevo entra con su bajo, aunque caiga en un tiempo débil
            if (tipo === 'b' || (primero && j > 0)) tocaBajo(p);
            if (tipo === 'c') notasAc.forEach(n => voz(buf, momento(p), hz(n), Math.min(pulso * 0.9, 0.55), 0.1, GOLPE));
            primero = false;
          }
        });
        t += dur * pulso;
      });
    }
    reverberar(buf, 0.24);
    let pico = 0;
    for (let i = 0; i < buf.length; i++) pico = Math.max(pico, Math.abs(buf[i]));
    const ganancia = pico > 0 ? 0.89 / pico : 1, fin = Math.round(1.5 * SR);
    for (let i = 0; i < buf.length; i++) {
      let g = ganancia;
      if (i < 110) g *= i / 110;
      if (buf.length - i < fin) g *= (buf.length - i) / fin;
      buf[i] *= g;
    }
    return buf;
  }

  const wav = mel => new Blob([wavBytes(sintetizar(mel))], {type: 'audio/wav'});
  raiz.bingoSinte = {SR, midi, compases, acordes, sintetizar, wav};
  // Como worker: recibe {clave, melodia} y devuelve {clave, wav} (los bytes del WAV) o {clave, error}.
  if (typeof window === 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.onmessage = e => {
      const {clave, melodia} = e.data || {};
      try { const bytes = wavBytes(sintetizar(melodia)); self.postMessage({clave, wav: bytes}, [bytes]); }
      catch (err) { self.postMessage({clave, error: String(err?.message || err)}); }
    };
  }
})();
