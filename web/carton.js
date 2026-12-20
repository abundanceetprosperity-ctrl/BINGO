'use strict';
// Cartón en el móvil. Se abre con el QR del cartón impreso (carton/?c=N4K7Q-12) o con un enlace
// enviado por WhatsApp. El cartón se calcula a partir de su código, igual que al imprimirlo y al
// comprobarlo en el bingo, así que no hace falta guardar nada en ningún servidor. El jugador tacha
// las canciones tocándolas; lo tachado se queda guardado solo en su móvil.
(function () {
  const $ = id => document.getElementById(id);
  const C = window.bingoCartones;
  const pad = n => String(n).padStart(2, '0');
  // Las listas de canciones se buscan junto a este script, esté donde esté la página
  const RAIZ = new URL('../', document.currentScript ? document.currentScript.src : location.href);
  const VISTA = 'bingo-carton:vista';
  const LETRA = 'bingo-carton:letra';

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

  // El código va en ?c=… (el QR y los enlaces); también vale #… por si alguna aplicación quita lo de después de «?»
  const parametros = new URLSearchParams(location.search);
  let pedido = parametros.get('c') || decodeURIComponent(location.hash.slice(1));
  // QR de la sala (carton/?sala=N4K7Q): a cada móvil le toca su propio cartón. Se queda guardado en
  // ese móvil, así que al volver a escanear sale el mismo; la dirección pasa a ser la del cartón (?c=…)
  // para que también salga el mismo al recargar, aunque el navegador no guarde nada.
  const deSala = parametros.has('sala');
  if (deSala) {
    const s = C.leerSala(parametros.get('sala'));
    if (!s || !window.bingoEdicionPorLetra(s.letra)) { pedirCodigo('Este QR no lleva a ningún bingo. Escribe el código de tu cartón o pide al organizador el QR de la fiesta.'); return; }
    const sala = C.sala(s.letra, s.tamano, s.serie), claveSala = 'bingo-sala:' + sala;
    let n = null;
    try { n = Number(localStorage.getItem(claveSala)); } catch { /* sin almacenamiento */ }
    const listo = C.leerCodigo(C.codigo(s.letra, s.tamano, s.serie, n)) ? Promise.resolve(n) : numeroDeSala(sala).then(m => {
      try { localStorage.setItem(claveSala, m); } catch { /* navegación privada: vale la dirección */ }
      return m;
    });
    listo.then(m => {
      const codigo = C.codigo(s.letra, s.tamano, s.serie, m);
      history.replaceState(null, '', '?c=' + encodeURIComponent(codigo));
      abrir(codigo);
    });
    return;
  }
  abrir(pedido);

  // La web reparte los cartones del móvil en orden (api/carton.php): así dos invitados nunca tienen
  // el mismo. Si no contesta (sin conexión, o una copia de la web sin ese servicio), el número se
  // sortea del 50000 al 99999, lejos de los repartidos en orden.
  async function numeroDeSala(sala) {
    for (let intento = 0; intento < 3; intento++) {
      try {
        const r = await fetch(new URL('api/carton.php', RAIZ), {
          method: 'POST', cache: 'no-store',
          headers: {'Content-Type': 'application/x-www-form-urlencoded'},
          body: 'sala=' + encodeURIComponent(sala),
        });
        if (r.ok) {
          const n = (await r.json()).n;
          if (Number.isInteger(n) && n >= C.MOVIL.desde && n < C.MOVIL.azar) return n;
        }
        if (![500, 502, 503, 504].includes(r.status)) break; // la web no tiene el servicio: no insistir
      } catch { /* sin conexión: se vuelve a probar */ }
      await new Promise(listo => setTimeout(listo, 700 * (intento + 1)));
    }
    return C.numeroMovil();
  }

  function abrir(pedido) {
    if (!pedido) { pedirCodigo(); return; }
    const p = C.leerCodigo(pedido);
    const ed = p && window.bingoEdicionPorLetra(p.letra);
    if (!ed) { pedirCodigo('Este enlace no lleva un código de cartón válido. Escribe el código que hay abajo de tu cartón.'); return; }

    const codigo = C.codigo(p.letra, p.tamano, p.serie, p.indice);
    const clave = 'bingo-carton:' + codigo;
    if (ed.tema) document.documentElement.classList.add(ed.tema);
    document.title = `Cartón ${p.indice} · ${ed.nombre} · Cantalínea`;
    $('disco').textContent = ed.disco;
    $('num-carton').textContent = p.indice;
    $('numero').hidden = false;
    $('codigo').textContent = codigo;

    fetch(new URL(ed.catalogo, RAIZ), {cache: 'no-cache'})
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

      // Vista en lista: las mismas canciones, una debajo de otra y con letra grande, por filas del cartón
      const lista = $('lista'), items = [];
      for (let f = 0; f < p.tamano; f++) {
        const h = document.createElement('h2'); h.className = 'fila-titulo'; h.textContent = 'Fila ' + (f + 1);
        lista.appendChild(h);
        for (let c = 0; c < p.tamano; c++) {
          const i = f * p.tamano + c, n = nums[i];
          if (n === 0) {
            const d = document.createElement('div'); d.className = 'item libre'; d.textContent = '★ Casilla libre';
            lista.appendChild(d); items[i] = d; continue;
          }
          const s = canciones[n - 1];
          const b = document.createElement('button'); b.type = 'button'; b.className = 'item';
          const marca = document.createElement('span'); marca.className = 'circulo'; marca.setAttribute('aria-hidden', 'true');
          const txt = document.createElement('span'); txt.className = 'item-texto';
          const tit = document.createElement('strong'); tit.textContent = s.title;
          const det = document.createElement('small'); det.textContent = `${pad(n)} · ${s.artist}`;
          txt.append(tit, det); b.append(marca, txt);
          b.setAttribute('aria-label', `${pad(n)}, ${s.title}, de ${s.artist}`);
          b.addEventListener('click', () => botones[i].click());
          lista.appendChild(b); items[i] = b;
        }
      }
      // Mini cartón de la barra: qué está tachado y dónde hay línea, cuando se ve la lista
      const mapa = $('mapa');
      mapa.style.setProperty('--n', p.tamano);
      const puntos = nums.map(n => { const e = document.createElement('i'); if (n === 0) e.className = 'libre'; mapa.appendChild(e); return e; });

      let preferencias = {};
      try { preferencias = JSON.parse(localStorage.getItem(VISTA)) || {}; } catch { /* sin preferencias guardadas */ }
      function ver(vista, guardar) {
        const enLista = vista === 'lista';
        rejilla.hidden = enLista; lista.hidden = !enLista; mapa.hidden = !enLista;
        $('letra').hidden = !enLista;
        $('a-lista').hidden = enLista || p.tamano === 3;
        $('ver-carton').setAttribute('aria-pressed', !enLista);
        $('ver-lista').setAttribute('aria-pressed', enLista);
        if (guardar) { preferencias[p.tamano] = vista; try { localStorage.setItem(VISTA, JSON.stringify(preferencias)); } catch { /* no se guarda */ } }
      }
      $('ver-carton').addEventListener('click', () => ver('carton', true));
      $('ver-lista').addEventListener('click', () => ver('lista', true));
      $('a-lista').addEventListener('click', () => ver('lista', true));
      // En el móvil, los cartones de 4×4 y 5×5 se leen mejor en lista; el 3×3 cabe bien como cartón
      ver(['carton', 'lista'].includes(preferencias[p.tamano]) ? preferencias[p.tamano] : p.tamano > 3 && innerWidth < 600 ? 'lista' : 'carton', false);

      // Tamaño de la letra de la lista (normal, grande o muy grande), el mismo para todos los cartones
      const tamanos = [...document.querySelectorAll('#letra button')];
      function letra(n, guardar) {
        for (const t of [2, 3]) $('juego').classList.toggle('letra-' + t, n === t);
        tamanos.forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.letra) === n));
        if (guardar) try { localStorage.setItem(LETRA, n); } catch { /* no se guarda */ }
      }
      tamanos.forEach(b => b.addEventListener('click', () => letra(Number(b.dataset.letra), true)));
      let letraGuardada = 1;
      try { letraGuardada = Number(localStorage.getItem(LETRA)) || 1; } catch { /* sin preferencia guardada */ }
      letra([1, 2, 3].includes(letraGuardada) ? letraGuardada : 1, false);

      let lineasAntes = -1, completoAntes = false, espera;
      function actualiza(avisar) {
        const marcados = new Set([...tachadas].map(i => nums[i]));
        const lineas = C.lineas(nums, p.tamano, marcados);
        const enLinea = new Set(lineas.flatMap(l => l.celdas));
        const completo = tachadas.size === total;
        botones.forEach((b, i) => {
          for (const e of [b, items[i]]) e.classList.toggle('en-linea', enLinea.has(i));
          puntos[i].classList.toggle('linea', enLinea.has(i));
          if (nums[i] === 0) return;
          for (const e of [b, items[i]]) { e.classList.toggle('tachada', tachadas.has(i)); e.setAttribute('aria-pressed', tachadas.has(i)); }
          puntos[i].classList.toggle('on', tachadas.has(i));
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

      $('bienvenida').hidden = !deSala;
      $('cargando').hidden = true;
      $('juego').hidden = false;
      mantenerPantalla();
    }
  }

  // Que el móvil no se apague mientras se juega (si el navegador lo permite)
  function mantenerPantalla() {
    const politica = document.permissionsPolicy || document.featurePolicy;
    if (!('wakeLock' in navigator) || politica && !politica.allowsFeature('screen-wake-lock')) return;
    const pide = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(() => {}); };
    pide();
    document.addEventListener('visibilitychange', pide);
  }
})();
