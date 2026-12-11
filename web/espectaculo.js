'use strict';
// Efectos visuales y sonoros de la versión web. Todo es opcional: si algo falla en un
// navegador, el juego sigue funcionando igual. navegador.js lo usa con window.espectaculo?.…
(function () {
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // En iPhone y iPad, pasar el audio por Web Audio lo silencia con el interruptor de silencio.
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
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
      g.strokeStyle = `rgba(${Math.round(203 - 110 * v)}, ${Math.round(243 - 60 * v)}, ${Math.round(107 + 140 * v)}, ${0.35 + 0.6 * v})`;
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
  const COLORS = ['#cbf36b', '#ffffff', '#6b8bf5', '#ff7eb6', '#ffd45c', '#7ef0e0'];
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
  function throwConfetti() {
    if (!cg || reduceMotion()) return;
    confetti.hidden = false;
    cratio = Math.min(2, window.devicePixelRatio || 1);
    const w = innerWidth, h = innerHeight;
    confetti.width = w * cratio; confetti.height = h * cratio;
    const n = Math.min(140, Math.round(w / 9));
    launch(-10, h * 0.85, -Math.PI / 3.2, 0.7, n, h / 38);
    launch(w + 10, h * 0.85, -Math.PI + Math.PI / 3.2, 0.7, n, h / 38);
    setTimeout(() => launch(w / 2, -20, Math.PI / 2, 2.2, n, 4), 350);
    if (!confettiId) confettiId = requestAnimationFrame(confettiFrame);
  }
  function fanfare(volume) {
    const c = getContext();
    if (!c || !volume) return;
    const play = () => {
      const t0 = c.currentTime + 0.03, master = c.createGain();
      master.gain.value = 0.16 * Math.min(1, volume); master.connect(c.destination);
      [[523.25, 0], [659.25, 0.12], [783.99, 0.24], [1046.5, 0.36], [783.99, 0.6], [1046.5, 0.72]].forEach(([f, at], i, list) => {
        const long = i === list.length - 1, dur = long ? 0.9 : 0.16;
        for (const [type, mult, level] of [['triangle', 1, 1], ['square', 0.5, 0.18]]) {
          const o = c.createOscillator(), env = c.createGain();
          o.type = type; o.frequency.value = f * mult;
          if (long) { const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 6; depth.gain.value = f * mult * 0.008; lfo.connect(depth); depth.connect(o.frequency); lfo.start(t0 + at); lfo.stop(t0 + at + dur); }
          env.gain.setValueAtTime(0.0001, t0 + at);
          env.gain.exponentialRampToValueAtTime(level, t0 + at + 0.02);
          env.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
          o.connect(env); env.connect(master); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
        }
      });
    };
    if (c.state === 'running') play();
    else c.resume().then(() => { if (c.state === 'running') play(); }).catch(() => {});
  }
  function celebrate(volume) {
    try { throwConfetti(); } catch {}
    try { fanfare(volume); } catch {}
  }

  window.espectaculo = {unlock, wake, burst, celebrate};
})();
