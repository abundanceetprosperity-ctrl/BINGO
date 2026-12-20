'use strict';
// «Bingo de la cena»: cada uno tiene en el móvil un cartón de 4×4 con frases típicas de la cena y las
// tacha cuando pasan. Línea = 4 en fila (horizontal, vertical o diagonal); bingo = el cartón entero.
// También imprime cartones (dos por folio) y deja añadir frases de la familia, que viajan en el enlace.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, boton, barajar, sonar, confeti, whatsapp, leer, guardar, limpiar} = J;
  const FRASES = window.CENA_FRASES;
  const LADO = 4, CASILLAS = LADO * LADO, MAX_PROPIAS = 12, PROPIAS_POR_CARTON = 5, LARGO_PROPIA = 60;
  const CLAVE_CARTON = 'cena-carton', CLAVE_PROPIAS = 'cena-propias', CLAVE_NOMBRE = 'cena-nombre';
  const rango = n => Array.from({length: n}, (_, i) => i);
  const LINEAS = [
    ...rango(LADO).map(f => rango(LADO).map(c => f * LADO + c)),
    ...rango(LADO).map(c => rango(LADO).map(f => f * LADO + c)),
    rango(LADO).map(i => i * LADO + i),
    rango(LADO).map(i => i * LADO + (LADO - 1 - i))
  ];
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'carton'];
  function mostrar(nombre) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  // ---------- Frases de la familia ----------
  function listaPropias(lineas) {
    const vistas = new Set(), lista = [];
    for (const l of lineas) {
      const f = limpiar(l).slice(0, LARGO_PROPIA);
      if (f && !vistas.has(f.toLowerCase())) { vistas.add(f.toLowerCase()); lista.push(f); }
    }
    return lista.slice(0, MAX_PROPIAS);
  }
  const propiasDelTexto = () => listaPropias($('c-propias').value.split('\n'));
  // En el enlace van como JSON en base64url (UTF-8), detrás de #f=
  function codificar(lista) {
    let s = ''; new TextEncoder().encode(JSON.stringify(lista)).forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodificar(txt) {
    try {
      const s = atob(txt.replace(/-/g, '+').replace(/_/g, '/'));
      const v = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0))));
      return Array.isArray(v) ? listaPropias(v.filter(x => typeof x === 'string')) : [];
    } catch (e) { return []; }
  }
  const mismaLista = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  function enlaceInvitacion(propias) {
    return location.href.split('#')[0] + (propias.length ? '#f=' + codificar(propias) : '');
  }
  function pintarInvitacion() {
    const propias = propiasDelTexto();
    const texto = `Esta noche jugamos al Bingo de la cena 🎄 Coge tu cartón y tacha las frases cuando pasen en la mesa («¿Y los novios?», alguien se duerme en el sofá…). Quien cante bingo primero, gana 👉 ${enlaceInvitacion(propias)}`;
    $('c-invitar').href = $('c-invitar-inicio').href = whatsapp(texto);
    const n = propias.length;
    $('c-propias-aviso').textContent = n ? `${n === 1 ? '1 frase propia' : `${n} frases propias`} de ${MAX_PROPIAS} como mucho. Cada cartón lleva hasta ${PROPIAS_POR_CARTON}.` : `Hasta ${MAX_PROPIAS} frases.`;
  }
  $('c-propias').addEventListener('input', () => { guardar(CLAVE_PROPIAS, propiasDelTexto()); pintarInvitacion(); });
  // Sin WhatsApp: el mismo enlace (con las frases de la familia), para pegarlo en Telegram, un SMS o un email.
  for (const id of ['c-copiar-inicio', 'c-copiar']) {
    let vuelta;
    $(id).addEventListener('click', async () => {
      const ok = await J.copiar(enlaceInvitacion(propiasDelTexto()));
      $(id).textContent = ok ? '¡Copiado!' : 'No se ha podido copiar';
      if (ok) sonar('clic');
      clearTimeout(vuelta);
      vuelta = setTimeout(() => { $(id).textContent = 'Copiar enlace'; }, 2500);
    });
  }

  // ---------- Cartones ----------
  function nuevasFrases(propias) {
    const mias = barajar(propias).slice(0, PROPIAS_POR_CARTON);
    const base = barajar(FRASES.filter(f => !mias.includes(f))).slice(0, CASILLAS - mias.length);
    return barajar([...mias, ...base]);
  }
  const valido = c => c && Array.isArray(c.frases) && c.frases.length === CASILLAS && c.frases.every(f => typeof f === 'string')
    && Array.isArray(c.marcadas) && c.marcadas.length === CASILLAS;

  let carton = leer(CLAVE_CARTON, null), casillas = [], ocultar = 0;
  if (!valido(carton)) carton = null;

  function empezar(nombre) {
    const propias = propiasDelTexto();
    carton = {nombre, frases: nuevasFrases(propias), propias, marcadas: rango(CASILLAS).map(() => false), lineas: 0, bingo: false};
    guardar(CLAVE_CARTON, carton);
    sonar('clic');
    pintarCarton();
  }
  $('c-form').addEventListener('submit', e => {
    e.preventDefault();
    const nombre = limpiar($('c-nombre').value).slice(0, 20);
    guardar(CLAVE_NOMBRE, nombre);
    empezar(nombre);
  });
  $('c-seguir').addEventListener('click', () => { sonar('clic'); pintarCarton(); });
  $('c-volver').addEventListener('click', () => { $('c-seguir').hidden = !carton; mostrar('inicio'); });
  $('c-nuevo').addEventListener('click', () => {
    if (carton.marcadas.some(Boolean) && !confirm('¿Empezar un cartón nuevo? Se borra lo que has tachado.')) return;
    empezar(carton.nombre);
  });

  function pintarCarton() {
    $('c-titulo').textContent = carton.nombre ? `Cartón de ${carton.nombre}` : 'Tu cartón';
    const propias = new Set(carton.propias || []);
    casillas = carton.frases.map((f, i) => {
      const b = boton('casilla' + (propias.has(f) ? ' propia' : ''), null, () => marcar(i));
      b.append(el('span', null, f));
      return b;
    });
    $('c-rejilla').replaceChildren(...casillas);
    $('c-cantar').hidden = true;
    actualizar();
    mostrar('carton');
  }
  function marcar(i) {
    carton.marcadas[i] = !carton.marcadas[i];
    const antes = carton.lineas, n = actualizar();
    if (!carton.marcadas[i]) { sonar('clic'); return; }
    if (n === CASILLAS && !carton.bingo) {
      carton.bingo = true; guardar(CLAVE_CARTON, carton);
      cantar('¡BINGO!', '¡Cartón completo! Cántalo bien alto.', true);
      sonar('bingo'); confeti(220);
    } else if (carton.lineas > antes) {
      cantar('¡LÍNEA!', '¡Cántala en voz alta antes que nadie!', false);
      sonar('linea'); confeti(70);
    } else sonar('clic');
  }
  function actualizar() {
    const m = carton.marcadas, completas = LINEAS.filter(l => l.every(i => m[i])), n = m.filter(Boolean).length;
    casillas.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(!!m[i]));
      b.classList.toggle('en-linea', completas.some(l => l.includes(i)));
    });
    const falta = Math.min(...LINEAS.map(l => l.filter(i => !m[i]).length));
    let texto;
    if (n === CASILLAS) texto = '¡Cartón completo! Bingo.';
    else if (completas.length) texto = `${completas.length === 1 ? '1 línea' : `${completas.length} líneas`} · Te ${CASILLAS - n === 1 ? 'falta 1 frase' : `faltan ${CASILLAS - n} frases`} para bingo`;
    else if (falta === 1) texto = '¡Te falta 1 para línea!';
    else texto = n ? `Has tachado ${n} de ${CASILLAS}` : 'Todavía no ha pasado nada… de momento.';
    $('c-estado').textContent = texto;
    if (n < CASILLAS) carton.bingo = false;
    // Al volver a un cartón cantado se ve el bingo; si se destacha una casilla, el aviso se va.
    if (carton.bingo) cantar('¡BINGO!', '¡Cartón completo! Cántalo bien alto.', true);
    else if ($('c-cantar').classList.contains('bingo')) $('c-cantar').hidden = true;
    carton.lineas = completas.length;
    guardar(CLAVE_CARTON, carton);
    return n;
  }
  function cantar(titulo, texto, fijo) {
    clearTimeout(ocultar);
    const caja = $('c-cantar');
    $('c-cantar-titulo').textContent = titulo; $('c-cantar-texto').textContent = texto;
    caja.className = 'cantar ' + (fijo ? 'bingo' : 'linea');
    caja.hidden = false;
    void caja.offsetWidth; caja.classList.add('late');
    if (!fijo) ocultar = setTimeout(() => { caja.hidden = true; }, 5000);
  }

  // ---------- Imprimir ----------
  function cartonImpreso(num, total, propias) {
    const c = el('section', 'carton-impreso');
    const cab = el('header');
    cab.append(el('b', null, 'Bingo de la cena'), el('span', null, `Cartón ${num} de ${total}`));
    const rejilla = el('div', 'rejilla-impresa');
    nuevasFrases(propias).forEach(f => rejilla.append(el('div', null, f)));
    c.append(cab, el('p', 'nombre-linea', 'Nombre:'), rejilla, el('p', 'pie', 'Tacha cada frase cuando pase en la mesa. Línea: 4 en fila (también en diagonal). Bingo: el cartón entero.'));
    return c;
  }
  $('c-imprimir').addEventListener('click', () => {
    const total = Number($('c-cantidad').value), propias = propiasDelTexto();
    const hojas = rango(Math.ceil(total / 2)).map(h => {
      const hoja = el('div', 'hoja');
      for (let k = 0; k < 2 && h * 2 + k < total; k++) hoja.append(cartonImpreso(h * 2 + k + 1, total, propias));
      return hoja;
    });
    $('hojas').replaceChildren(...hojas);
    sonar('clic');
    window.print();
  });

  // ---------- Arranque ----------
  $('c-nombre').value = leer(CLAVE_NOMBRE, '') || '';
  const delEnlace = (location.hash.match(/[#&]f=([\w-]+)/) || [])[1];
  let propias = listaPropias(leer(CLAVE_PROPIAS, []).filter(x => typeof x === 'string'));
  if (delEnlace) {
    const recibidas = decodificar(delEnlace);
    if (recibidas.length) {
      propias = recibidas;
      guardar(CLAVE_PROPIAS, propias);
      $('c-familia').textContent = recibidas.length === 1
        ? 'Vuestra familia ha añadido 1 frase propia: sale en los cartones (con una estrella).'
        : `Vuestra familia ha añadido ${recibidas.length} frases propias: salen mezcladas en los cartones (con una estrella).`;
      $('c-familia').hidden = false;
    }
  }
  $('c-propias').value = propias.join('\n');
  if (propias.length) $('c-propias-caja').open = true;
  pintarInvitacion();
  // Si se abre otro enlace de invitación en la misma pestaña, se vuelve a leer desde el principio.
  addEventListener('hashchange', () => location.reload());
  // Con un cartón empezado se vuelve a él, salvo que el enlace traiga frases distintas de las suyas.
  if (carton && !(delEnlace && $('c-familia').hidden === false && !mismaLista(carton.propias || [], propias))) pintarCarton();
  else { $('c-seguir').hidden = !carton; mostrar('inicio'); }
})();
