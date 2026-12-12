'use strict';
// «Campanadas para los peques»: cuenta atrás hasta la hora elegida, los cuatro cuartos y doce
// campanadas (sintetizadas en el navegador) con doce uvas en pantalla, y al final fuegos artificiales.
// Como en la tele: los cuartos empiezan 12 segundos antes y la primera campanada cae justo a la hora.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, sonar, confeti, leer, guardar} = J;
  const CLAVE = 'campanadas-ajustes', ANTES_CUARTOS = 12000, AHORA_MISMO = 22000;
  const COMIDAS = {uvas: ['🍇', 'uvas'], gominolas: ['🍬', 'gominolas'], fresas: ['🍓', 'fresas'], palomitas: ['🍿', 'palomitas']};
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'cuenta', 'final'];
  function mostrar(nombre) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  // ---------- Sonido de campana ----------
  let ctx = null;
  const conSonido = () => leer('juegos-sonido', true) !== false;
  function audio() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; }
    return ctx;
  }
  // Una campana es la suma de varios tonos que se apagan poco a poco (los agudos, antes).
  function campana(base, duracion, volumen) {
    if (!conSonido() || !audio()) return;
    const t0 = ctx.currentTime + 0.01, salida = ctx.createGain();
    salida.gain.value = volumen; salida.connect(ctx.destination);
    [[0.5, 0.35, 1], [1, 0.6, 0.9], [1.19, 0.3, 0.7], [1.5, 0.25, 0.6], [2, 0.22, 0.5], [2.74, 0.12, 0.35], [3.76, 0.08, 0.25], [5.4, 0.05, 0.18]]
      .forEach(([relacion, nivel, caida]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = base * relacion;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(nivel, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion * caida);
        o.connect(g).connect(salida); o.start(t0); o.stop(t0 + duracion * caida + 0.05);
      });
  }
  const campanada = () => campana(196, 4.2, 0.5);
  function cuarto() { campana(659, 1.6, 0.28); setTimeout(() => campana(523, 1.8, 0.28), 650); }
  function petardo() {
    if (!conSonido() || !audio()) return;
    const t0 = ctx.currentTime, largo = 0.5, buf = ctx.createBuffer(1, ctx.sampleRate * largo, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = ctx.createBufferSource(), filtro = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; filtro.type = 'lowpass'; filtro.frequency.value = 900 + Math.random() * 900; g.gain.value = 0.35;
    src.connect(filtro).connect(g).connect(ctx.destination); src.start(t0);
  }

  // ---------- Ajustes ----------
  const ajustes = Object.assign({cuando: 'hora', hora: '21:00', comida: 'uvas', ritmo: '3'}, leer(CLAVE, {}) || {});
  const radio = (nombre, valor) => { const r = document.querySelector(`input[name="${nombre}"][value="${valor}"]`); if (r) r.checked = true; };
  radio('cuando', ajustes.cuando); radio('comida', ajustes.comida); radio('ritmo', ajustes.ritmo);
  if (/^\d{2}:\d{2}$/.test(ajustes.hora)) $('hora').value = ajustes.hora;
  const elegido = nombre => (document.querySelector(`input[name="${nombre}"]:checked`) || {}).value;
  function leerAjustes() {
    return {cuando: elegido('cuando'), hora: /^\d{2}:\d{2}$/.test($('hora').value) ? $('hora').value : '21:00', comida: COMIDAS[elegido('comida')] ? elegido('comida') : 'uvas', ritmo: elegido('ritmo') === '5' ? '5' : '3'};
  }
  // La próxima vez que el reloj marque esa hora: hoy o, si ya ha pasado, mañana.
  function proxima(hora, desde = Date.now()) {
    const [h, m] = hora.split(':').map(Number), d = new Date(desde);
    d.setHours(h, m, 0, 0);
    if (d.getTime() <= desde) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  function duracion(ms) {
    const min = Math.ceil(ms / 60000), h = Math.floor(min / 60), m = min % 60;
    if (h && m) return `${h} h y ${m} min`;
    return h ? (h === 1 ? '1 hora' : `${h} horas`) : (m === 1 ? '1 minuto' : `${m} minutos`);
  }
  function pintarNota() {
    const a = leerAjustes();
    $('fila-hora').hidden = a.cuando !== 'hora';
    if (a.cuando === 'ya') { $('falta-nota').textContent = 'Los cuartos empiezan en 10 segundos y la primera campanada, a los 20.'; return; }
    const ms = proxima(a.hora) - Date.now(), manana = new Date(proxima(a.hora)).getDate() !== new Date().getDate();
    $('falta-nota').textContent = `${manana ? 'Mañana' : 'Hoy'} a las ${a.hora}: faltan ${duracion(ms)}.`;
  }
  document.querySelectorAll('.ajustes input').forEach(i => i.addEventListener('change', () => { guardar(CLAVE, leerAjustes()); pintarNota(); }));
  $('hora').addEventListener('input', pintarNota);
  let notaCada = setInterval(pintarNota, 20000);
  $('probar').addEventListener('click', () => { audio(); campanada(); });

  // ---------- Cuenta atrás y campanadas ----------
  let partida = null, cada = 0, bloqueo = null;
  const ano = () => { const d = new Date(); return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); };
  function reloj(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), seg = s % 60;
    const dd = n => String(n).padStart(2, '0');
    return h ? `${h}:${dd(m)}:${dd(seg)}` : `${dd(m)}:${dd(seg)}`;
  }
  async function noApagar() {
    try { if (navigator.wakeLock && !bloqueo && document.visibilityState === 'visible') { bloqueo = await navigator.wakeLock.request('screen'); bloqueo.addEventListener('release', () => { bloqueo = null; }); } } catch (e) { bloqueo = null; }
  }
  document.addEventListener('visibilitychange', () => { if (partida) noApagar(); });

  $('empezar').addEventListener('click', () => {
    audio();
    const a = leerAjustes(), ahora = Date.now();
    guardar(CLAVE, a);
    let objetivo = a.cuando === 'ya' ? ahora + AHORA_MISMO : proxima(a.hora, ahora);
    objetivo = Math.max(objetivo, ahora + ANTES_CUARTOS + 2000);
    const ritmo = Number(a.ritmo) * 1000, t0 = objetivo - ANTES_CUARTOS;
    const eventos = [0, 2500, 5000, 7500].map((d, i) => ({t: t0 + d, tipo: 'cuarto', n: i + 1}));
    for (let k = 1; k <= 12; k++) eventos.push({t: objetivo + (k - 1) * ritmo, tipo: 'campanada', n: k});
    eventos.push({t: objetivo + 11 * ritmo + 2500, tipo: 'fin'});
    eventos.push({t: objetivo - 60000, tipo: 'minuto'});
    eventos.sort((x, y) => x.t - y.t);
    partida = {objetivo, t0, eventos: eventos.filter(e => e.t > ahora || e.tipo === 'cuarto' || e.tipo === 'campanada'), comida: COMIDAS[a.comida], fase: ''};
    const [icono, nombre] = partida.comida;
    $('uvas').replaceChildren(...Array.from({length: 12}, (_, i) => { const li = el('li', 'uva', icono); li.setAttribute('aria-label', `${nombre} ${i + 1}`); return li; }));
    $('c-ano').textContent = `Nochevieja · ${ano()}`;
    const hora = new Date(objetivo).toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
    $('objetivo').textContent = `Primera campanada a las ${hora}${a.ritmo === '5' ? ', una cada 5 segundos' : ''}.`;
    $('numero').hidden = true; $('reloj').hidden = false;
    fase(objetivo - ahora > 60000 ? `Preparad las ${nombre} ${icono} · Doce para cada uno` : `¡Falta menos de un minuto! Doce ${nombre} cada uno ${icono}`);
    clearInterval(notaCada);
    mostrar('cuenta');
    noApagar();
    clearInterval(cada);
    cada = setInterval(paso, 50);
    paso();
  });
  function fase(texto) { if (partida.fase !== texto) { partida.fase = texto; $('fase').textContent = texto; } }

  function paso() {
    if (!partida) return;
    const ahora = Date.now();
    const texto = reloj(partida.objetivo - ahora);
    if ($('reloj').textContent !== texto) $('reloj').textContent = texto;
    while (partida && partida.eventos.length && partida.eventos[0].t <= ahora) lanzar(partida.eventos.shift());
  }
  function lanzar(e) {
    const [icono, nombre] = partida.comida;
    if (e.tipo === 'minuto') { fase(`¡Falta menos de un minuto! Doce ${nombre} cada uno ${icono}`); sonar('cuenta'); }
    else if (e.tipo === 'cuarto') {
      fase('¡Los cuartos! Todavía no… 🤫');
      document.body.classList.add('cuartos');
      cuarto();
    } else if (e.tipo === 'campanada') {
      document.body.classList.remove('cuartos');
      if (e.n === 1) { $('reloj').hidden = true; $('numero').hidden = false; fase(`¡Ahora! Una ${nombre.replace(/s$/, '')} por campanada`); }
      $('numero').textContent = String(e.n);
      $('numero').classList.remove('late'); void $('numero').offsetWidth; $('numero').classList.add('late');
      const uva = $('uvas').children[e.n - 1];
      if (uva) uva.classList.add('comida');
      campanada();
    } else if (e.tipo === 'fin') terminar();
  }
  function parar() {
    clearInterval(cada); cada = 0; partida = null;
    document.body.classList.remove('cuartos');
    if (bloqueo) { bloqueo.release().catch(() => {}); bloqueo = null; }
  }
  function terminar() {
    parar();
    $('fin-titulo').replaceChildren('¡Feliz ', el('span', null, `${ano()}!`));
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    mostrar('final');
    sonar('bingo');
    confeti(220);
    fuegos(9000);
  }
  $('cancelar').addEventListener('click', () => {
    if (partida && Date.now() > partida.t0 - 30000 && !confirm('¿Parar las campanadas?')) return;
    parar();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    notaCada = setInterval(pintarNota, 20000); pintarNota();
    mostrar('inicio');
  });
  $('otra').addEventListener('click', () => { notaCada = setInterval(pintarNota, 20000); pintarNota(); mostrar('inicio'); });
  $('completa').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => { $('completa').textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
  $('completa').hidden = !document.documentElement.requestFullscreen;

  // ---------- Fuegos artificiales ----------
  function fuegos(duracionMs) {
    if (J.reducido) return;
    const lienzo = el('canvas', 'fuegos'), dib = lienzo.getContext('2d');
    lienzo.setAttribute('aria-hidden', 'true');
    document.body.append(lienzo);
    const r = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight;
    lienzo.width = w * r; lienzo.height = h * r; dib.setTransform(r, 0, 0, r, 0, 0);
    const COLORES = ['#f5c85a', '#e5484d', '#ffffff', '#2f9e6b', '#7cc4ff', '#ff9bd2'];
    let chispas = [], siguiente = 0;
    const fin = performance.now() + duracionMs;
    function cuadro(t) {
      if (t < fin && t >= siguiente) {
        const x = w * (0.15 + Math.random() * 0.7), y = h * (0.12 + Math.random() * 0.35), color = COLORES[(Math.random() * COLORES.length) | 0];
        for (let i = 0; i < 80; i++) {
          const ang = Math.random() * Math.PI * 2, vel = 1.5 + Math.random() * 4.5;
          chispas.push({x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, vida: 1, color});
        }
        petardo();
        siguiente = t + 380 + Math.random() * 520;
      }
      dib.clearRect(0, 0, w, h);
      dib.globalCompositeOperation = 'lighter';
      chispas = chispas.filter(c => c.vida > 0);
      for (const c of chispas) {
        c.vx *= 0.985; c.vy = c.vy * 0.985 + 0.045; c.x += c.vx; c.y += c.vy; c.vida -= 0.012;
        dib.globalAlpha = Math.max(0, c.vida); dib.fillStyle = c.color;
        dib.beginPath(); dib.arc(c.x, c.y, 2.3, 0, Math.PI * 2); dib.fill();
      }
      dib.globalAlpha = 1;
      if (t < fin || chispas.length) requestAnimationFrame(cuadro); else lienzo.remove();
    }
    requestAnimationFrame(cuadro);
  }

  pintarNota();
  mostrar('inicio');
})();
