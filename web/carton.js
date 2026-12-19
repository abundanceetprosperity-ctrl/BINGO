'use strict';
// Cartón en el móvil. Se abre con el QR del cartón impreso (carton/?c=N4K7Q-12) o con un enlace
// enviado por WhatsApp. El cartón se calcula a partir de su código, igual que al imprimirlo y al
// comprobarlo en el bingo, así que no hace falta guardar nada en ningún servidor. El jugador tacha
// las canciones tocándolas; lo tachado se queda guardado solo en su móvil.
(function () {
  const $ = id => document.getElementById(id);
  const C = window.bingoCartones;
  const pad = n => String(n).padStart(2, '0');

  function pedirCodigo(texto) {
    $('cargando').hidden = true;
    $('pedir').hidden = false;
    if (texto) $('pedir-texto').textContent = texto;
    $('form-codigo').addEventListener('submit', e => {
      e.preventDefault();
      const p = C.leerCodigo($('entrada-codigo').value);
      if (!p) { $('error-codigo').textContent = 'Escribe el código tal como aparece abajo del cartón, por ejemplo N4K7Q-12.'; return; }
      if (!window.bingoEdicionPorLetra(p.letra)) { $('error-codigo').textContent = 'Este código no corresponde a ninguna edición del bingo.'; return; }
      location.search = '?c=' + encodeURIComponent(C.codigo(p.letra, p.tamano, p.serie, p.indice));
    });
  }

  const pedido = new URLSearchParams(location.search).get('c');
  if (!pedido) { pedirCodigo(); return; }
  const p = C.leerCodigo(pedido);
  const ed = p && window.bingoEdicionPorLetra(p.letra);
  if (!ed) { pedirCodigo('Este enlace no lleva un código de cartón válido. Escribe el código que hay abajo de tu cartón.'); return; }

  const codigo = C.codigo(p.letra, p.tamano, p.serie, p.indice);
  const clave = 'bingo-carton:' + codigo;
  if (ed.tema) document.documentElement.classList.add(ed.tema);
  document.title = `Cartón ${p.indice} · ${ed.nombre} · BINGO musical`;
  $('disco').textContent = ed.disco;
  $('num-carton').textContent = p.indice;
  $('numero').hidden = false;
  $('codigo').textContent = codigo;

  fetch('../' + ed.catalogo, {cache: 'no-cache'})
    .then(r => { if (!r.ok) throw new Error(); return r.json(); })
    .then(pintar)
    .catch(() => { $('cargando').textContent = 'No se ha podido cargar tu cartón. Comprueba la conexión a internet y vuelve a abrir el enlace.'; });

  function pintar(canciones) {
    const nums = C.numeros(p.letra, p.tamano, p.serie, p.indice, canciones.length);
    const celdas = nums.map((n, i) => ({i, n}));
    const total = nums.filter(Boolean).length;
    let tachadas;
    try { tachadas = new Set((JSON.parse(localStorage.getItem(clave)) || []).filter(i => Number.isInteger(i) && nums[i] > 0)); }
    catch { tachadas = new Set(); }
    const desa = () => { try { localStorage.setItem(clave, JSON.stringify([...tachadas])); } catch { /* navegación privada: no se guarda */ } };

    const rejilla = $('rejilla');
    rejilla.classList.add('t' + p.tamano);
    const botones = celdas.map(({i, n}) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (n === 0) {
        b.className = 'celda libre';
        b.disabled = true;
        b.innerHTML = '<span aria-hidden="true">★</span><small>Casilla libre</small>';
        return b;
      }
      const s = canciones[n - 1];
      b.className = 'celda' + (s.title.length > 30 ? ' muy-largo' : s.title.length > 20 ? ' largo' : '');
      const num = document.createElement('b'); num.textContent = pad(n);
      const tit = document.createElement('strong'); tit.textContent = s.title;
      // Idioma del título, para que el navegador parta bien las palabras largas
      const idioma = /^ingl/i.test(s.language || '') ? 'en' : /catal/i.test(s.language || '') ? 'ca' : '';
      if (idioma) tit.lang = idioma;
      const art = document.createElement('small'); art.textContent = s.artist;
      b.append(num, tit, art);
      b.setAttribute('aria-label', `${pad(n)}, ${s.title}, de ${s.artist}`);
      b.addEventListener('click', () => {
        if (tachadas.has(i)) tachadas.delete(i); else { tachadas.add(i); if (navigator.vibrate) navigator.vibrate(12); }
        desa(); actualiza(true);
      });
      return b;
    });
    rejilla.append(...botones);

    let lineasAntes = -1, completoAntes = false, espera;
    function actualiza(avisar) {
      const marcados = new Set([...tachadas].map(i => nums[i]));
      const lineas = C.lineas(nums, p.tamano, marcados);
      const enLinea = new Set(lineas.flatMap(l => l.celdas));
      const completo = tachadas.size === total;
      botones.forEach((b, i) => {
        if (nums[i] === 0) { b.classList.toggle('en-linea', enLinea.has(i)); return; }
        b.classList.toggle('tachada', tachadas.has(i));
        b.classList.toggle('en-linea', enLinea.has(i));
        b.setAttribute('aria-pressed', tachadas.has(i));
      });
      $('contador').textContent = `Tachadas: ${tachadas.size} de ${total}` + (completo ? ' · ¡Bingo!' : lineas.length ? ` · ${lineas.length === 1 ? '¡Línea!' : lineas.length + ' líneas'}` : '');
      document.body.classList.toggle('con-linea', lineas.length > 0);
      if (avisar && (completo && !completoAntes || !completo && lineas.length > lineasAntes)) {
        $('cantar-titulo').textContent = completo ? '¡BINGO!' : '¡LÍNEA!';
        $('cantar-texto').textContent = completo ? 'Grita «¡BINGO!» y enseña el código al presentador.' : 'Grita «¡LÍNEA!» y enseña el código al presentador.';
        $('cantar').hidden = false;
        clearTimeout(espera);
        espera = setTimeout(() => { $('cantar').hidden = true; }, 4000);
      }
      lineasAntes = lineas.length; completoAntes = completo;
    }
    $('cantar').addEventListener('click', () => { $('cantar').hidden = true; });
    actualiza(false);

    $('borrar').addEventListener('click', () => {
      if (!tachadas.size || !confirm('¿Borrar todas las canciones tachadas de este cartón?')) return;
      tachadas.clear(); desa(); actualiza(false);
    });

    $('cargando').hidden = true;
    $('juego').hidden = false;
    mantenerPantalla();
  }

  // Que el móvil no se apague mientras se juega (si el navegador lo permite)
  function mantenerPantalla() {
    if (!('wakeLock' in navigator)) return;
    const pide = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
    pide();
    document.addEventListener('visibilitychange', pide);
  }
})();
