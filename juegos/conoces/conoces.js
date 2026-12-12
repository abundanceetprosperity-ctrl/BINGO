'use strict';
// «¿Cuánto me conoces?»: quien crea el test contesta 10 preguntas sobre sí; sus amigos las adivinan.
// No hay servidor: las respuestas viajan dentro del enlace (#t=…), un poco disfrazadas para que no
// se vean a simple vista. El ranking de cada test se guarda en el dispositivo donde se juega.
(function () {
  const $ = id => document.getElementById(id);
  const BANCO = window.CONOCES_PREGUNTAS || [];
  const POR_ID = new Map(BANCO.map(p => [p.id, p]));
  const TOTAL = 10, VERSION = 1, MAX_NOMBRE = 20;
  const CLAVE_MIOS = 'conoces-mis-tests', CLAVE_SONIDO = 'conoces-sonido';
  const claveRanking = codigo => 'conoces-ranking-' + codigo;

  // ---------- Enlace: datos <-> código ----------
  function suma(bytes) {
    let h = 0x811c9dc5;
    for (const b of bytes) { h ^= b; h = Math.imul(h, 0x01000193); }
    return (h >>> 0) & 255;
  }
  function flujo(sal) {
    let a = (Math.imul(sal + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ a >>> 15, a | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) & 255;
    };
  }
  function codificar({nombre, preguntas, respuestas}) {
    const nb = [...new TextEncoder().encode(nombre)];
    const datos = [VERSION, nb.length, ...nb, preguntas.length, ...preguntas];
    for (let i = 0; i < preguntas.length; i += 4) {
      let b = 0;
      for (let j = 0; j < 4 && i + j < preguntas.length; j++) b |= (respuestas[i + j] & 3) << (j * 2);
      datos.push(b);
    }
    datos.push(suma(datos));
    const sal = (Math.random() * 256) | 0, ks = flujo(sal);
    const bin = String.fromCharCode(sal, ...datos.map(b => b ^ ks()));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodificar(codigo) {
    try {
      if (!/^[A-Za-z0-9_-]{8,200}$/.test(codigo)) return null;
      const bin = atob(codigo.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = [...bin].map(c => c.charCodeAt(0));
      const ks = flujo(bytes[0]), datos = bytes.slice(1).map(b => b ^ ks());
      const control = datos.pop();
      if (suma(datos) !== control) return null;
      let p = 0;
      if (datos[p++] !== VERSION) return null;
      const largo = datos[p++];
      const nombre = new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(datos.slice(p, p + largo))).trim();
      p += largo;
      const n = datos[p++];
      if (!nombre || [...nombre].length > MAX_NOMBRE || !(n >= 1 && n <= 20)) return null;
      const preguntas = datos.slice(p, p + n); p += n;
      const respuestas = preguntas.map((_, i) => (datos[p + (i >> 2)] >> ((i & 3) * 2)) & 3);
      p += Math.ceil(n / 4);
      if (p !== datos.length || new Set(preguntas).size !== n) return null;
      if (!preguntas.every((id, i) => POR_ID.has(id) && respuestas[i] < POR_ID.get(id).op.length)) return null;
      return {nombre, preguntas, respuestas, codigo};
    } catch (e) {
      return null;
    }
  }
  window.conocesCodigo = {codificar, decodificar};

  // ---------- Utilidades ----------
  const leer = (clave, defecto) => { try { return JSON.parse(localStorage.getItem(clave)) ?? defecto; } catch (e) { return defecto; } };
  const guardar = (clave, valor) => { try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* modo privado: no pasa nada */ } };
  const limpiarNombre = s => String(s || '').replace(/\s+/g, ' ').trim();
  const barajar = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const enlaceDe = codigo => location.href.split('#')[0] + '#t=' + codigo;
  const whatsapp = texto => 'https://wa.me/?text=' + encodeURIComponent(texto);
  const el = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  // Escribe un texto con {n} sustituido por el nombre en negrita, sin usar HTML.
  function conNombre(nodo, texto, nombre) {
    nodo.replaceChildren();
    texto.split('{n}').forEach((trozo, i) => {
      if (i) nodo.append(el('b', 'nombre', nombre));
      nodo.append(trozo);
    });
  }
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Pantallas ----------
  const pantallas = ['inicio', 'pregunta', 'listo', 'reto', 'resultado', 'error'];
  function mostrar(nombre, foco) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = foco || $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  // ---------- Sonido ----------
  let audio = null, sonido = leer(CLAVE_SONIDO, true) !== false;
  function pintarSonido() {
    $('sonido').setAttribute('aria-pressed', String(sonido));
    $('sonido').textContent = sonido ? 'Sonido: sí' : 'Sonido: no';
  }
  function tono(frec, inicio, dur, tipo = 'sine', vol = 0.18) {
    const t0 = audio.currentTime + inicio, o = audio.createOscillator(), g = audio.createGain();
    o.type = tipo; o.frequency.setValueAtTime(frec, t0);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function sonar(tipo) {
    if (!sonido) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      if (tipo === 'bien') { tono(784, 0, 0.18); tono(1175, 0.09, 0.32); }
      else if (tipo === 'mal') { tono(220, 0, 0.22, 'triangle', 0.2); tono(165, 0.14, 0.34, 'triangle', 0.2); }
      else if (tipo === 'fin') [523, 659, 784, 1047].forEach((f, i) => tono(f, i * 0.11, 0.45));
      else tono(660, 0, 0.08, 'sine', 0.08);
    } catch (e) { /* sin audio */ }
  }
  $('sonido').addEventListener('click', () => { sonido = !sonido; guardar(CLAVE_SONIDO, sonido); pintarSonido(); sonar('clic'); });
  pintarSonido();

  // ---------- Confeti ----------
  const lienzo = $('confeti'), ctx = lienzo.getContext('2d');
  let piezas = [], animando = 0;
  const COLORES = ['#f5c85a', '#e5484d', '#ffffff', '#2f9e6b', '#ffd97a'];
  function confeti() {
    if (reducido) return;
    const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, 2);
    lienzo.width = w * r; lienzo.height = h * r; ctx.setTransform(r, 0, 0, r, 0, 0);
    lienzo.hidden = false;
    for (let i = 0; i < 160; i++) {
      piezas.push({x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 13 - 4,
        tam: 6 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, color: COLORES[i % COLORES.length]});
    }
    if (!animando) animando = requestAnimationFrame(cuadro);
  }
  function cuadro() {
    animando = 0;
    const w = innerWidth, h = innerHeight;
    ctx.clearRect(0, 0, w, h);
    piezas = piezas.filter(p => p.y < h + 30);
    for (const p of piezas) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color;
      ctx.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2); ctx.restore();
    }
    if (piezas.length) animando = requestAnimationFrame(cuadro);
    else lienzo.hidden = true;
  }

  // ---------- Mis tests (en este dispositivo) ----------
  function pintarMisTests() {
    const mios = leer(CLAVE_MIOS, []).map(m => decodificar(m.codigo)).filter(Boolean);
    $('mis-tests').hidden = !mios.length;
    $('mis-tests-lista').replaceChildren(...mios.map(t => {
      const li = el('li');
      const jugados = leer(claveRanking(t.codigo), []).length;
      li.append(el('span', 'mt-nombre', `Test de ${t.nombre}`), el('span', 'mt-info', jugados === 1 ? '1 persona ha jugado aquí' : `${jugados} personas han jugado aquí`));
      const compartir = el('button', 'btn small ghost', 'Compartir');
      compartir.type = 'button';
      compartir.addEventListener('click', () => abrirListo(t));
      const jugar = el('a', 'btn small gold', 'Jugar aquí');
      jugar.href = '#t=' + t.codigo;
      li.append(compartir, jugar);
      return li;
    }));
  }

  // ---------- Crear el test ----------
  let estado = null;
  $('form-crear').addEventListener('submit', e => {
    e.preventDefault();
    const nombre = limpiarNombre($('crear-nombre').value);
    if (!nombre) { $('crear-error').textContent = 'Escribe tu nombre para que tus amigos sepan de quién es el test.'; $('crear-nombre').focus(); return; }
    $('crear-error').textContent = '';
    sonar('clic');
    estado = {modo: 'crear', nombre, preguntas: barajar(BANCO.map(p => p.id)).slice(0, TOTAL), respuestas: [], i: 0};
    mostrar('pregunta');
    pintarPregunta();
  });

  function pintarPregunta() {
    const {modo, i} = estado, total = estado.preguntas.length;
    const p = POR_ID.get(estado.preguntas[i]), jugando = modo === 'jugar';
    $('q-paso').textContent = `Pregunta ${i + 1} de ${total}`;
    $('q-barra').style.setProperty('--p', String(i / total));
    $('q-puntos').hidden = !jugando;
    if (jugando) $('q-puntos').textContent = estado.aciertos === 1 ? '1 acierto' : `${estado.aciertos} aciertos`;
    $('q-quien').textContent = jugando ? `${estado.jugador}, ¿lo sabes?` : 'Sobre ti (nadie lo verá)';
    conNombre($('q-texto'), jugando ? p.el : p.yo, estado.test?.nombre || '');
    $('q-feedback').textContent = '';
    $('q-feedback').className = 'feedback';
    $('q-siguiente').hidden = true;
    $('q-atras').hidden = jugando || i === 0;
    $('q-cambiar').hidden = jugando;
    $('q-cambiar').disabled = estado.preguntas.length >= BANCO.length;
    const opciones = p.op.map((texto, k) => {
      const b = el('button', 'opcion');
      b.type = 'button';
      b.dataset.k = String(k);
      b.append(el('span', 'letra', 'ABCD'[k]), el('span', 'texto', texto));
      if (!jugando && estado.respuestas[i] === k) b.classList.add('elegida');
      b.addEventListener('click', () => elegir(k));
      return b;
    });
    $('q-opciones').replaceChildren(...opciones);
    $('pantalla-pregunta').classList.remove('entra');
    void $('pantalla-pregunta').offsetWidth;
    $('pantalla-pregunta').classList.add('entra');
    $('q-texto').focus({preventScroll: true});
  }

  function elegir(k) {
    if (estado.modo === 'crear') {
      estado.respuestas[estado.i] = k;
      sonar('clic');
      $('q-opciones').children[k].classList.add('elegida');
      setTimeout(() => {
        if (estado.i < estado.preguntas.length - 1) { estado.i++; pintarPregunta(); }
        else terminarCreacion();
      }, reducido ? 0 : 260);
      return;
    }
    if (estado.contestada) return;
    estado.contestada = true;
    const buena = estado.test.respuestas[estado.i], p = POR_ID.get(estado.preguntas[estado.i]);
    const botones = [...$('q-opciones').children];
    botones.forEach(b => { b.disabled = true; });
    botones[buena].classList.add('correcta');
    if (k === buena) {
      estado.aciertos++;
      $('q-feedback').textContent = barajar(['¡Correcto!', '¡Bien visto!', '¡Eso es!', '¡Clavado!'])[0];
      $('q-feedback').classList.add('bien');
      sonar('bien');
    } else {
      botones[k].classList.add('fallada');
      $('q-feedback').textContent = `¡Nooo! Era «${p.op[buena]}».`;
      $('q-feedback').classList.add('mal');
      sonar('mal');
    }
    $('q-puntos').textContent = estado.aciertos === 1 ? '1 acierto' : `${estado.aciertos} aciertos`;
    $('q-siguiente').textContent = estado.i < estado.preguntas.length - 1 ? 'Siguiente' : 'Ver mi nota';
    $('q-siguiente').hidden = false;
    $('q-siguiente').focus({preventScroll: true});
  }

  $('q-siguiente').addEventListener('click', () => {
    if (!estado || estado.modo !== 'jugar') return;
    if (estado.i < estado.preguntas.length - 1) { estado.i++; estado.contestada = false; pintarPregunta(); }
    else terminarPartida();
  });
  $('q-atras').addEventListener('click', () => { if (estado.i > 0) { estado.i--; pintarPregunta(); } });
  $('q-cambiar').addEventListener('click', () => {
    const libres = BANCO.map(p => p.id).filter(id => !estado.preguntas.includes(id));
    if (!libres.length) return;
    estado.preguntas[estado.i] = barajar(libres)[0];
    delete estado.respuestas[estado.i];
    sonar('clic');
    pintarPregunta();
  });
  document.addEventListener('keydown', e => {
    if (document.body.dataset.pantalla !== 'pregunta' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[1-4]$/.test(e.key)) {
      const b = $('q-opciones').children[Number(e.key) - 1];
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  function terminarCreacion() {
    const test = {nombre: estado.nombre, preguntas: estado.preguntas.slice(), respuestas: estado.respuestas.slice()};
    test.codigo = codificar(test);
    const mios = leer(CLAVE_MIOS, []).filter(m => m.codigo !== test.codigo);
    mios.unshift({codigo: test.codigo, fecha: Date.now()});
    guardar(CLAVE_MIOS, mios.slice(0, 5));
    sonar('fin');
    abrirListo(test);
  }

  function abrirListo(test) {
    estado = {modo: 'listo', test};
    const url = enlaceDe(test.codigo);
    const texto = `¿Cuánto me conoces? He hecho un test con ${test.preguntas.length} preguntas sobre mí. A ver cuántas aciertas 👉 ${url}`;
    $('listo-enlace').value = url;
    $('listo-whatsapp').href = whatsapp(texto);
    $('listo-compartir').hidden = !navigator.share;
    $('listo-compartir').onclick = () => navigator.share({title: '¿Cuánto me conoces?', text: texto.replace(' 👉 ' + url, ''), url}).catch(() => {});
    $('listo-respuestas').replaceChildren(...test.preguntas.map((id, i) => {
      const p = POR_ID.get(id), li = el('li');
      li.append(el('span', null, p.yo + ' '), el('b', null, p.op[test.respuestas[i]]));
      return li;
    }));
    $('listo-copiar').textContent = 'Copiar enlace';
    mostrar('listo');
  }
  $('listo-copiar').addEventListener('click', async () => {
    const campo = $('listo-enlace');
    try { await navigator.clipboard.writeText(campo.value); }
    catch (e) { campo.select(); document.execCommand('copy'); }
    $('listo-copiar').textContent = '¡Copiado!';
    sonar('clic');
  });
  $('listo-enlace').addEventListener('focus', e => e.target.select());
  $('listo-jugar').addEventListener('click', () => { location.hash = 't=' + estado.test.codigo; });

  // ---------- Jugar ----------
  function ranking(codigo) {
    return leer(claveRanking(codigo), []).sort((a, b) => b.aciertos - a.aciertos || a.fecha - b.fecha);
  }
  function pintarRanking(lista, codigo, actual) {
    const filas = ranking(codigo).slice(0, 10);
    lista.replaceChildren(...filas.map((f, i) => {
      const li = el('li', f.fecha === actual ? 'tu' : '');
      li.append(el('span', 'pos', i === 0 ? '🏆' : String(i + 1)), el('span', 'quien', f.nombre), el('span', 'pts', `${f.aciertos}/${f.total}`));
      return li;
    }));
    return filas.length;
  }

  function abrirReto(test) {
    estado = {modo: 'reto', test};
    $('reto-titulo').textContent = `a ${test.nombre}?`;
    $('reto-texto').textContent = `${test.nombre} ha contestado ${test.preguntas.length} preguntas sobre su vida. Adivina sus respuestas: ¿cuántas aciertas?`;
    document.title = `¿Cuánto conoces a ${test.nombre}?`;
    $('jugar-error').textContent = '';
    $('jugar-nombre').value = '';
    $('reto-ranking-titulo').textContent = `Quién conoce mejor a ${test.nombre} (en este dispositivo)`;
    $('reto-ranking').hidden = !pintarRanking($('reto-ranking-lista'), test.codigo);
    mostrar('reto');
  }

  $('form-jugar').addEventListener('submit', e => {
    e.preventDefault();
    const jugador = limpiarNombre($('jugar-nombre').value);
    if (!jugador) { $('jugar-error').textContent = 'Escribe tu nombre para entrar en el ranking.'; $('jugar-nombre').focus(); return; }
    const test = estado.test;
    sonar('clic');
    estado = {modo: 'jugar', test, jugador, preguntas: test.preguntas, i: 0, aciertos: 0, contestada: false};
    mostrar('pregunta');
    pintarPregunta();
  });

  const NIVELES = [
    [1, '¡Alma gemela!', n => `Lo sabes todo de ${n}. ¿Seguro que no habéis hecho trampa?`],
    [0.8, 'Os conocéis de maravilla', n => `Casi perfecto: se nota que has compartido muchas cenas con ${n}.`],
    [0.6, 'Vas por buen camino', n => `Sabes bastante, pero ${n} todavía guarda algún secreto.`],
    [0.4, 'Toca ponerse al día', n => `Hay que hablar más con ${n} en la próxima cena.`],
    [0, '¿Seguro que os conocéis?', n => `Tienes un café pendiente con ${n}. O dos.`]
  ];

  function terminarPartida() {
    const {test, jugador, aciertos} = estado, total = test.preguntas.length;
    const fecha = Date.now();
    const filas = leer(claveRanking(test.codigo), []);
    filas.push({nombre: jugador, aciertos, total, fecha});
    guardar(claveRanking(test.codigo), filas.slice(-50));
    const [, titulo, texto] = NIVELES.find(([min]) => aciertos / total >= min);
    $('res-quien').textContent = `${jugador} y ${test.nombre}`;
    $('res-total').textContent = String(total);
    $('res-titulo').textContent = titulo;
    $('res-texto').textContent = texto(test.nombre);
    const emoji = aciertos / total >= 0.8 ? '🏆' : aciertos / total >= 0.5 ? '😄' : '🙈';
    $('res-whatsapp').textContent = `Enviar mi nota a ${test.nombre}`;
    $('res-whatsapp').href = whatsapp(`He sacado ${aciertos}/${total} en tu test «¿Cuánto me conoces?» ${emoji} ¿Quién te conoce mejor? 👉 ${enlaceDe(test.codigo)}`);
    $('res-ranking-titulo').textContent = `Quién conoce mejor a ${test.nombre}`;
    pintarRanking($('res-ranking-lista'), test.codigo, fecha);
    estado = {modo: 'resultado', test};
    mostrar('resultado');
    contar($('res-nota'), aciertos);
    sonar('fin');
    if (aciertos / total >= 0.6) setTimeout(confeti, reducido ? 0 : 450);
  }
  function contar(nodo, hasta) {
    if (reducido || hasta === 0) { nodo.textContent = String(hasta); return; }
    let n = 0;
    nodo.textContent = '0';
    const paso = () => { n++; nodo.textContent = String(n); if (n < hasta) setTimeout(paso, 90); };
    setTimeout(paso, 250);
  }
  $('res-otro').addEventListener('click', () => abrirReto(estado.test));

  // ---------- Rutas ----------
  function ruta() {
    const m = location.hash.match(/^#t=([A-Za-z0-9_-]+)$/);
    if (m) {
      const test = decodificar(m[1]);
      if (test) abrirReto(test);
      else mostrar('error');
      return;
    }
    if (location.hash && location.hash !== '#') { mostrar('error'); return; }
    estado = null;
    document.title = '¿Cuánto me conoces? · El test para jugar en familia';
    pintarMisTests();
    mostrar('inicio');
  }
  window.addEventListener('hashchange', ruta);
  ruta();
})();
