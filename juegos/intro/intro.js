'use strict';
// «Adivina la intro»: suenan los primeros segundos de una canción y los equipos compiten por
// adivinarla. Usa las canciones que el bingo musical ya guardó en este navegador (una base de datos
// por edición) o, si no hay, archivos elegidos solo para esta partida.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, boton, barajar, sonar, confeti, whatsapp, leer, guardar} = J;
  const EDICIONES = window.BINGO_EDICIONES || {};
  const RAIZ = '../../', MIN_CANCIONES = 3, MAX_EQUIPOS = 4;
  const PUNTOS = {5: 3, 10: 2, 15: 1};
  const NOMBRES_EQUIPO = ['Equipo Turrón', 'Equipo Polvorón', 'Equipo Mazapán', 'Equipo Roscón'];
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'ronda', 'final'];
  function mostrar(nombre, foco) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = foco || $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  // ---------- Canciones guardadas por el bingo ----------
  // Misma base de datos que web/navegador.js (versión 2, almacenes «canciones» e «info»). Si todavía
  // no existe, se crea igual que la crearía el bingo, para que el bingo la pueda usar después.
  function abrirBase(nombre) {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('Este navegador no guarda canciones.')); return; }
      const req = indexedDB.open(nombre, 2);
      req.onupgradeneeded = () => {
        const db = req.result, tx = req.transaction;
        if (!db.objectStoreNames.contains('canciones')) db.createObjectStore('canciones', {keyPath: 'number'});
        if (!db.objectStoreNames.contains('info')) {
          const info = db.createObjectStore('info', {keyPath: 'number'});
          tx.objectStore('canciones').openCursor().onsuccess = e => {
            const c = e.target.result; if (!c) return;
            const r = c.value;
            info.put({number: r.number, name: r.name, type: r.type || '', size: r.size || 0, addedAt: r.addedAt || new Date().toISOString()});
            c.continue();
          };
        }
      };
      req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
      req.onerror = () => reject(req.error);
    });
  }
  async function leerGuardadas(ed) {
    const db = await abrirBase(ed.almacen);
    try {
      const filas = await new Promise((resolve, reject) => {
        const req = db.transaction('canciones', 'readonly').objectStore('canciones').getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      return filas.map(r => ({number: r.number, blob: r.blob instanceof Blob ? r.blob : r.data ? new Blob([r.data]) : null}))
        .filter(r => r.blob && r.blob.size > 0);
    } finally { db.close(); }
  }

  let catalogo = new Map(), guardadas = [], temporales = null;
  const disponibles = () => temporales || guardadas;
  function edicionElegida() { return EDICIONES[$('edicion').value] || EDICIONES.navidad || Object.values(EDICIONES)[0]; }
  async function cargarEdicion() {
    const ed = edicionElegida();
    guardar('intro-edicion', ed.id);
    temporales = null;
    $('ir-bingo').href = RAIZ + '?edicion=' + ed.id;
    $('canciones-estado').textContent = 'Buscando canciones…';
    try {
      const lista = await fetch(RAIZ + ed.catalogo).then(r => r.json());
      catalogo = new Map(lista.map(s => [s.number, s]));
      const deBase = await leerGuardadas(ed).catch(() => []);
      guardadas = deBase.filter(g => catalogo.has(g.number)).map(g => ({titulo: catalogo.get(g.number).title, artista: catalogo.get(g.number).artist, blob: g.blob}));
    } catch (e) { guardadas = []; }
    pintarEstado();
  }
  function pintarEstado() {
    const n = disponibles().length, ed = edicionElegida();
    let texto;
    if (temporales) texto = n === 1 ? '1 archivo elegido para hoy.' : `${n} archivos elegidos para hoy.`;
    else if (n) texto = n === 1 ? `1 canción (${ed.nombre}) en este navegador.` : `${n} canciones (${ed.nombre}) en este navegador.`;
    else texto = `Todavía no hay canciones de la ${ed.nombre} en este navegador.`;
    if (n > 0 && n < MIN_CANCIONES) texto += ` Hacen falta al menos ${MIN_CANCIONES}.`;
    $('canciones-estado').textContent = texto;
    $('sin-canciones').hidden = n >= MIN_CANCIONES;
    comprobarListo();
  }
  // Archivos solo para hoy: «07 - Noche de paz.mp3» toma el título del catálogo; si no, el del archivo.
  $('elegir-archivos').addEventListener('click', () => $('archivos').click());
  $('archivos').addEventListener('change', e => {
    const archivos = [...e.target.files].filter(f => f.size > 0);
    if (!archivos.length) return;
    temporales = archivos.map(f => {
      const num = Number((f.name.match(/^(\d{1,2})\D/) || [])[1]);
      if (catalogo.has(num)) return {titulo: catalogo.get(num).title, artista: catalogo.get(num).artist, blob: f};
      const base = f.name.replace(/\.[^.]+$/, '').replace(/^\d{1,3}\s*[-._)]?\s*/, '');
      const [titulo, ...resto] = base.split(' - ');
      return {titulo: titulo || base || f.name, artista: resto.join(' - '), blob: f};
    });
    e.target.value = '';
    pintarEstado();
  });

  Object.values(EDICIONES).forEach(ed => {
    const o = el('option', null, ed.nombre); o.value = ed.id; $('edicion').append(o);
  });
  $('edicion').value = EDICIONES[leer('intro-edicion', 'navidad')] ? leer('intro-edicion', 'navidad') : Object.keys(EDICIONES)[0];
  $('edicion').addEventListener('change', cargarEdicion);

  // ---------- Equipos ----------
  let equipos = leer('intro-equipos', NOMBRES_EQUIPO.slice(0, 2));
  if (!Array.isArray(equipos) || equipos.length < 2) equipos = NOMBRES_EQUIPO.slice(0, 2);
  equipos = equipos.slice(0, MAX_EQUIPOS).map(String);
  function pintarEquipos() {
    $('equipos').replaceChildren(...equipos.map((nombre, i) => {
      const li = el('li', 'equipo');
      const input = el('input');
      input.value = nombre; input.maxLength = 24; input.setAttribute('aria-label', `Nombre del equipo ${i + 1}`);
      input.addEventListener('input', () => { equipos[i] = input.value; guardar('intro-equipos', equipos); comprobarListo(); });
      li.append(input);
      if (equipos.length > 2) {
        const x = boton('chip-x', '×', () => { equipos.splice(i, 1); guardar('intro-equipos', equipos); pintarEquipos(); });
        x.setAttribute('aria-label', `Quitar ${nombre || 'equipo'}`);
        li.append(x);
      }
      return li;
    }));
    $('mas-equipo').hidden = equipos.length >= MAX_EQUIPOS;
    comprobarListo();
  }
  $('mas-equipo').addEventListener('click', () => {
    equipos.push(NOMBRES_EQUIPO.find(n => !equipos.includes(n)) || `Equipo ${equipos.length + 1}`);
    guardar('intro-equipos', equipos); pintarEquipos();
    $('equipos').lastChild.querySelector('input').select();
  });
  const nombresEquipo = () => equipos.map((n, i) => J.limpiar(n) || `Equipo ${i + 1}`);
  function comprobarListo() { $('empezar').disabled = disponibles().length < MIN_CANCIONES; }

  // ---------- Partida ----------
  const audio = $('audio');
  let partida = null, url = '';
  $('empezar').addEventListener('click', () => {
    const lista = disponibles();
    if (lista.length < MIN_CANCIONES) return;
    const nombres = nombresEquipo();
    partida = {equipos: nombres, puntos: nombres.map(() => 0), rondas: Math.min(Number($('rondas').value), lista.length), ronda: 0, cola: barajar(lista), limite: 0, revelada: false};
    sonar('clic');
    siguienteRonda();
  });

  function pintarTanteo() {
    $('i-marcador').replaceChildren(...partida.equipos.map((n, i) => {
      const li = el('li');
      li.append(el('span', null, n), el('b', null, String(partida.puntos[i])));
      return li;
    }));
  }
  function siguienteRonda() {
    audio.pause();
    if (partida.ronda >= partida.rondas) { final(); return; }
    partida.ronda++;
    partida.limite = 0; partida.revelada = false;
    const cancion = partida.cola[partida.ronda - 1];
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(cancion.blob);
    audio.src = url;
    $('i-ronda').textContent = `Ronda ${partida.ronda} de ${partida.rondas}`;
    $('i-barra').style.setProperty('--p', String((partida.ronda - 1) / partida.rondas));
    $('i-titulo').textContent = '¿Qué canción es?';
    $('i-artista').textContent = '';
    $('i-segundos').textContent = '?';
    $('i-estado').textContent = 'Silencio en la sala…';
    $('disco').classList.remove('suena', 'revelado');
    $('i-controles').hidden = false;
    $('i-play').textContent = '▶ Escuchar 5 segundos';
    $('i-mas').hidden = true; $('i-mas').disabled = false;
    $('i-revelar').hidden = true;
    $('i-puntuar').hidden = true;
    pintarTanteo();
    mostrar('ronda', $('i-play'));
  }

  // El audio se para solo al llegar al límite de segundos (5, 10 o 15) hasta que se revela.
  function vigilar() {
    if (audio.paused) return;
    if (!partida.revelada) {
      $('i-segundos').textContent = String(Math.min(partida.limite, Math.floor(audio.currentTime) + 1));
      if (audio.currentTime >= partida.limite) { parar(); return; }
    }
    requestAnimationFrame(vigilar);
  }
  function parar() {
    audio.pause();
    $('disco').classList.remove('suena');
    $('i-segundos').textContent = `${partida.limite}s`;
    $('i-estado').textContent = partida.limite < 15 ? `${partida.limite} segundos. ¿La sabéis? Si no, 5 segundos más.` : '15 segundos. ¡Última oportunidad!';
  }
  function sonarHasta(limite, desdeCero) {
    partida.limite = limite;
    if (desdeCero) audio.currentTime = 0;
    $('disco').classList.add('suena');
    $('i-estado').textContent = `Sonando… ¡${PUNTOS[limite]} ${PUNTOS[limite] === 1 ? 'punto' : 'puntos'} si la acertáis ahora!`;
    audio.play().then(() => requestAnimationFrame(vigilar)).catch(() => { $('i-estado').textContent = 'No se ha podido reproducir esta canción. Pasad a la siguiente.'; $('disco').classList.remove('suena'); });
    $('i-play').textContent = '↺ Repetir desde el principio';
    $('i-mas').hidden = false; $('i-mas').disabled = limite >= 15;
    $('i-revelar').hidden = false;
  }
  $('i-play').addEventListener('click', () => sonarHasta(partida.limite || 5, true));
  $('i-mas').addEventListener('click', () => {
    if (partida.limite >= 15) return;
    sonarHasta(partida.limite + 5, audio.currentTime >= partida.limite + 5);
  });
  $('i-revelar').addEventListener('click', () => {
    const cancion = partida.cola[partida.ronda - 1], pts = PUNTOS[partida.limite] || 1;
    partida.revelada = true;
    $('i-titulo').textContent = cancion.titulo;
    $('i-artista').textContent = cancion.artista;
    $('i-segundos').textContent = '♪';
    $('disco').classList.add('suena', 'revelado');
    $('i-estado').textContent = `Con ${partida.limite} segundos`;
    if (audio.paused) audio.play().catch(() => {});
    $('i-controles').hidden = true;
    $('i-pregunta').textContent = `¿Quién la ha acertado? Se lleva ${pts === 1 ? '1 punto' : `${pts} puntos`}.`;
    $('i-equipos').replaceChildren(...partida.equipos.map((n, i) => boton('btn nombre-boton', `${n} +${pts}`, () => {
      partida.puntos[i] += pts;
      sonar('bien');
      siguienteRonda();
    })));
    $('i-puntuar').hidden = false;
    sonar('ya');
    $('i-equipos').firstChild.focus({preventScroll: true});
  });
  $('i-nadie').addEventListener('click', () => { sonar('mal'); siguienteRonda(); });
  $('i-terminar').addEventListener('click', final);

  function final() {
    audio.pause();
    const filas = partida.equipos.map((n, i) => [n, partida.puntos[i]]).sort((a, b) => b[1] - a[1]);
    const max = filas[0][1], primeros = filas.filter(([, v]) => v === max).map(([n]) => n);
    const pts = n => n === 1 ? '1 punto' : `${n} puntos`;
    if (max === 0) { $('fin-titulo').textContent = 'Empate a cero'; $('fin-texto').textContent = 'Ningún equipo ha puntuado. ¿Otra partida?'; }
    else if (primeros.length === 1) { $('fin-titulo').textContent = `🏆 ${primeros[0]}`; $('fin-texto').textContent = `Gana con ${pts(max)}. ¡Qué oído!`; }
    else { $('fin-titulo').textContent = '🏆 Empate'; $('fin-texto').textContent = `${primeros.slice(0, -1).join(', ')} y ${primeros[primeros.length - 1]}, con ${pts(max)}.`; }
    $('fin-ranking').replaceChildren(...filas.map(([n, v], i) => {
      const li = el('li', primeros.includes(n) && max > 0 ? 'tu' : '');
      li.append(el('span', 'pos', ['🥇', '🥈', '🥉'][i] || String(i + 1)), el('span', 'quien', n), el('span', 'pts', String(v)));
      return li;
    }));
    const enlace = location.href.split('#')[0];
    $('fin-whatsapp').href = whatsapp(max > 0 && primeros.length === 1
      ? `Hemos jugado a «Adivina la intro» y ha ganado ${primeros[0]} con ${pts(max)} 🎵 Juega gratis 👉 ${enlace}`
      : `Hemos jugado a «Adivina la intro» en la cena 🎵 Juega gratis 👉 ${enlace}`);
    mostrar('final');
    sonar('bingo');
    if (max > 0) setTimeout(confeti, 300);
  }
  $('fin-otra').addEventListener('click', () => { mostrar('inicio'); cargarEdicion(); });

  pintarEquipos();
  mostrar('inicio');
  cargarEdicion();
})();
