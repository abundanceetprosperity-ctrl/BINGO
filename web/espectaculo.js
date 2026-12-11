'use strict';
// Efectos visuales y sonoros de la versión web. Todo es opcional: si algo falla en un
// navegador, el juego sigue funcionando igual. navegador.js lo usa con window.espectaculo?.…
(function () {
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // En iPhone y iPad, pasar el audio por Web Audio lo silencia con el interruptor de silencio.
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const navidad = document.documentElement.classList.contains('tema-navidad');
  // Colores del anillo: de A (poca energía) a B (mucha). Cambian con la edición.
  const VIZ_A = navidad ? [245, 200, 90] : [203, 243, 107], VIZ_B = navidad ? [230, 72, 77] : [93, 183, 247];
  let ctx = null, analyser = null, freq = null, media = null, connected = false;
  let energy = 0, bands = new Float32Array(48), loopId = 0;

  function getContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        ctx.addEventListener?.('statechange', () => { if (ctx.state !== 'running' && media && !media.paused) ctx.resume().catch(() => {}); });
      } catch { ctx = null; }
    }
    if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }
  // Se llama dentro del clic, antes de reproducir, para que el navegador permita el sonido.
  function unlock() {
    if (!isIOS) getContext();
  }
  // Solo se conecta el analizador cuando el contexto ya suena, para no dejar la música en silencio.
  function connect() {
    if (connected || isIOS || !media || !ctx || ctx.state !== 'running') return;
    try {
      const source = ctx.createMediaElementSource(media);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser); analyser.connect(ctx.destination);
      freq = new Uint8Array(analyser.frequencyBinCount);
      connected = true;
    } catch { analyser = null; }
  }

  // ---- Anillo de barras alrededor del disco y brillo que late con la música ----
  const canvas = document.getElementById('viz'), vinyl = document.getElementById('vinyl');
  const g = canvas?.getContext('2d');
  let size = 0, ratio = 1;
  function resize() {
    if (!canvas || !vinyl) return;
    const d = vinyl.offsetWidth; size = Math.round(d * 1.52); ratio = Math.min(2, window.devicePixelRatio || 1);
    document.getElementById('disc-wrap')?.style.setProperty('--disc', `${d}px`);
    canvas.width = size * ratio; canvas.height = size * ratio;
    canvas.style.width = canvas.style.height = `${size}px`;
  }
  if (canvas && 'ResizeObserver' in window) new ResizeObserver(resize).observe(vinyl); else resize();

  function sample(now) {
    const playing = media && !media.paused && !media.ended;
    if (analyser && playing) {
      analyser.getByteFrequencyData(freq);
      // Bandas con escala logarítmica: más detalle en graves y medios.
      for (let i = 0; i < bands.length; i++) {
        const a = Math.floor(Math.pow(i / bands.length, 1.6) * (freq.length * 0.72)), b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / bands.length, 1.6) * (freq.length * 0.72)));
        let sum = 0; for (let k = a; k < b; k++) sum += freq[k];
        bands[i] += ((sum / (b - a) / 255) - bands[i]) * 0.5;
      }
      let bass = 0; for (let k = 1; k < 6; k++) bass += freq[k];
      energy += (Math.pow(bass / 5 / 255, 1.6) - energy) * 0.35;
    } else if (playing) {
      // Sin analizador (iPhone o navegador antiguo): un latido suave a 120 pulsaciones.
      const t = now / 1000, beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2)), 6);
      for (let i = 0; i < bands.length; i++) bands[i] += ((0.18 + 0.32 * beat * (1 - i / bands.length) + 0.12 * Math.sin(t * 3 + i * 0.7) ** 2) - bands[i]) * 0.25;
      energy += (0.25 + 0.55 * beat - energy) * 0.3;
    } else {
      for (let i = 0; i < bands.length; i++) bands[i] *= 0.88;
      energy *= 0.9;
    }
  }
  function draw() {
    if (!g || !size) return;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, size, size);
    const c = size / 2, r0 = vinyl.offsetWidth / 2 + 5, max = size / 2 - r0 - 2, n = bands.length * 2;
    const floor = media && !media.paused && !media.ended ? 0.06 : 0;
    g.lineCap = 'round';
    g.lineWidth = Math.max(2, r0 * 0.045);
    for (let j = 0; j < n; j++) {
      // Espejo: la mitad derecha y la izquierda reflejan las mismas bandas.
      const i = j < bands.length ? j : n - 1 - j, v = Math.min(1, Math.max(floor, bands[i] * 1.15));
      if (v < 0.015) continue;
      const angle = -Math.PI / 2 + (j + 0.5) / n * Math.PI * 2, len = 2 + v * max;
      const mix = k => Math.round(VIZ_A[k] + (VIZ_B[k] - VIZ_A[k]) * v);
      g.strokeStyle = `rgba(${mix(0)}, ${mix(1)}, ${mix(2)}, ${0.35 + 0.6 * v})`;
      g.beginPath();
      g.moveTo(c + Math.cos(angle) * r0, c + Math.sin(angle) * r0);
      g.lineTo(c + Math.cos(angle) * (r0 + len), c + Math.sin(angle) * (r0 + len));
      g.stroke();
    }
  }
  function frame(now) {
    loopId = 0;
    connect();
    sample(now);
    if (!reduceMotion()) draw();
    document.body.style.setProperty('--energy', energy.toFixed(3));
    const active = (media && !media.paused && !media.ended) || energy > 0.01 || bands.some(v => v > 0.015);
    if (active) loopId = requestAnimationFrame(frame);
    else if (g) g.clearRect(0, 0, canvas.width, canvas.height);
  }
  function wake() { if (!loopId) loopId = requestAnimationFrame(frame); }
  media = document.getElementById('audio');
  media?.addEventListener('play', wake);
  media?.addEventListener('playing', wake);

  // ---- Destello al revelar la canción ----
  function restartAnimation(el, cls) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }
  function burst() {
    restartAnimation(document.getElementById('reveal-ring'), 'go');
    restartAnimation(vinyl, 'pop');
    document.querySelectorAll('.music-spark').forEach(el => restartAnimation(el, 'pop'));
  }

  // ---- Confeti y fanfarria cuando el cartón es ganador ----
  const confetti = document.getElementById('confetti'), cg = confetti?.getContext('2d');
  let pieces = [], confettiId = 0, cratio = 1;
  const COLORS = navidad ? ['#e5484d', '#f5c85a', '#2f9e6b', '#ffffff', '#ffe9a8', '#c3262c'] : ['#cbf36b', '#ffffff', '#6b8bf5', '#ff7eb6', '#ffd45c', '#7ef0e0'];
  function launch(x, y, angle, spread, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.55 + Math.random() * 0.6);
      pieces.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35, color: COLORS[(Math.random() * COLORS.length) | 0],
        round: Math.random() < 0.25, life: 0, ttl: 170 + Math.random() * 90, wobble: Math.random() * 10});
    }
  }
  function confettiFrame() {
    confettiId = 0;
    const w = confetti.width / cratio, h = confetti.height / cratio;
    cg.setTransform(cratio, 0, 0, cratio, 0, 0); cg.clearRect(0, 0, w, h);
    pieces = pieces.filter(p => p.life < p.ttl && p.y < h + 40);
    for (const p of pieces) {
      p.life++; p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.32; p.x += p.vx + Math.sin((p.life + p.wobble) / 9) * 0.6; p.y += p.vy; p.rot += p.vr;
      cg.globalAlpha = Math.min(1, (p.ttl - p.life) / 40);
      cg.fillStyle = p.color;
      cg.save(); cg.translate(p.x, p.y); cg.rotate(p.rot);
      if (p.round) { cg.beginPath(); cg.arc(0, 0, p.h / 2, 0, Math.PI * 2); cg.fill(); }
      else cg.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life / 7 + p.wobble)) + 1);
      cg.restore();
    }
    cg.globalAlpha = 1;
    if (pieces.length) confettiId = requestAnimationFrame(confettiFrame);
    else confetti.hidden = true;
  }
  function throwConfetti(scale = 1) {
    if (!cg || reduceMotion()) return;
    confetti.hidden = false;
    cratio = Math.min(2, window.devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight;
    confetti.width = w * cratio; confetti.height = h * cratio;
    const n = Math.round(Math.min(140, Math.round(w / 9)) * scale);
    launch(-10, h * 0.85, -Math.PI / 3.2, 0.7, n, h / 38);
    launch(w + 10, h * 0.85, -Math.PI + Math.PI / 3.2, 0.7, n, h / 38);
    setTimeout(() => launch(w / 2, -20, Math.PI / 2, 2.2, n, 4), 350);
    if (!confettiId) confettiId = requestAnimationFrame(confettiFrame);
  }
  function tone(c, master, f, at, dur, voices) {
    for (const [type, mult, level, decay] of voices) {
      const o = c.createOscillator(), env = c.createGain();
      o.type = type; o.frequency.value = f * mult;
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(level, at + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur * decay);
      o.connect(env); env.connect(master); o.start(at); o.stop(at + dur * decay + 0.05);
    }
  }
  function fanfare(volume, kind) {
    const c = getContext();
    if (!c || !volume) return;
    const play = () => {
      const t0 = c.currentTime + 0.03, master = c.createGain();
      master.gain.value = 0.16 * Math.min(1, volume); master.connect(c.destination);
      if (navidad) {
        // «Jingle Bells» (dominio público) con timbre de campanas. La línea toca solo la primera frase.
        const E = 659.25, G = 783.99, C = 523.25, D = 587.33, q = 0.17;
        const notes = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4]];
        const bells = [['sine', 1, 1, 2.2], ['sine', 2.76, 0.35, 0.9], ['triangle', 4.07, 0.12, 0.5]];
        let at = t0;
        notes.slice(0, kind === 'linea' ? 6 : notes.length).forEach(([f, beats]) => { tone(c, master, f, at, Math.max(0.3, q * beats), bells); at += q * beats; });
        return;
      }
      const notes = kind === 'linea' ? [[523.25, 0], [659.25, 0.12], [783.99, 0.24]] : [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.36], [783.99, 0.6], [1046.5, 0.72]];
      notes.forEach(([f, at], i) => {
        const long = i === notes.length - 1, dur = long ? 0.9 : 0.16;
        tone(c, master, f, t0 + at, dur, [['triangle', 1, 1, 1], ['square', 0.5, 0.18, 1]]);
      });
    };
    if (c.state === 'running') play();
    else c.resume().then(() => { if (c.state === 'running') play(); }).catch(() => {});
  }
  function celebrate(volume, kind = 'bingo') {
    try { throwConfetti(kind === 'linea' ? 0.45 : 1); } catch {}
    try { fanfare(volume, kind); } catch {}
  }

  // ---- Nieve para la edición Navidad ----
  if (navidad && !reduceMotion()) {
    const snow = document.createElement('canvas'), sg = snow.getContext('2d');
    snow.className = 'snow'; snow.setAttribute('aria-hidden', 'true');
    (document.querySelector('.ambient') || document.body).append(snow);
    let flakes = [], sw = 0, sh = 0, sr = 1, lastSnow = 0;
    const fit = () => {
      sr = Math.min(2, window.devicePixelRatio || 1); sw = innerWidth; sh = innerHeight;
      snow.width = sw * sr; snow.height = sh * sr;
      const count = Math.round(Math.min(110, sw * sh / 14000));
      while (flakes.length < count) flakes.push({x: Math.random() * sw, y: Math.random() * sh, r: 0.8 + Math.random() * 2.6, s: 0.25 + Math.random() * 0.8, p: Math.random() * 6.3});
      flakes.length = count;
    };
    fit(); addEventListener('resize', fit);
    const fall = now => {
      requestAnimationFrame(fall);
      if (now - lastSnow < 33) return; // unos 30 fotogramas por segundo bastan
      lastSnow = now;
      sg.setTransform(sr, 0, 0, sr, 0, 0); sg.clearRect(0, 0, sw, sh);
      sg.fillStyle = 'rgba(255,255,255,.75)';
      for (const f of flakes) {
        f.y += f.s * (1 + energy); f.x += Math.sin(now / 1600 + f.p) * 0.35;
        if (f.y > sh + 4) { f.y = -4; f.x = Math.random() * sw; }
        sg.beginPath(); sg.arc(f.x, f.y, f.r, 0, Math.PI * 2); sg.fill();
      }
    };
    requestAnimationFrame(fall);
  }

  window.espectaculo = {unlock, wake, burst, celebrate};
})();
