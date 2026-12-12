'use strict';
// «Verdad o reto»: una ruleta con los nombres elige a quién le toca; esa persona elige verdad
// o reto y sale una carta. Cumplirla suma un punto.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, barajar, sonar, confeti, whatsapp, reducido} = J;
  const CARTAS = window.RETO_CARTAS || {familia: {verdad: [], reto: []}, atrevido: {verdad: [], reto: []}};
  const MIN = 2, MAX = 16, SVG = 'http://www.w3.org/2000/svg';
  const COLORES = [['#c3262c', '#fff'], ['#1f4d3e', '#fff'], ['#f5c85a', '#3a2306'], ['#fffaf0', '#172033']];
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'ruleta', 'carta', 'final'];
  function mostrar(nombre, foco) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = foco || $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  const lista = J.jugadores({form: $('form-jugador'), input: $('jugador-nombre'), lista: $('jugadores-lista'), error: $('jugador-error'), max: MAX,
    alCambiar: nombres => {
      const faltan = MIN - nombres.length;
      $('empezar').disabled = faltan > 0;
      $('jugadores-aviso').textContent = faltan > 0 ? (faltan === 1 ? 'Falta 1 jugador para empezar.' : `Añade al menos ${MIN} jugadores.`) : `${nombres.length} jugadores. ¡Listos!`;
    }});

  let partida = null;
  $('empezar').addEventListener('click', () => {
    const jugadores = lista.nombres();
    if (jugadores.length < MIN) return;
    const nivel = document.querySelector('input[name="nivel"]:checked').value;
    const mazo = tipo => nivel === 'atrevido' ? [...CARTAS.familia[tipo], ...CARTAS.atrevido[tipo]] : CARTAS.familia[tipo].slice();
    partida = {jugadores, nivel, turno: 1, puntos: new Map(jugadores.map(n => [n, 0])), anterior: -1, actual: -1, giro: 0,
      mazos: {verdad: barajar(mazo('verdad')), reto: barajar(mazo('reto'))}, origen: {verdad: mazo('verdad'), reto: mazo('reto')}};
    dibujarRuleta();
    sonar('clic');
    nuevoTurno();
  });

  // ---------- Ruleta ----------
  const punto = (grados, r) => { const a = grados * Math.PI / 180; return [(r * Math.sin(a)).toFixed(2), (-r * Math.cos(a)).toFixed(2)]; };
  function dibujarRuleta() {
    const g = $('ruleta-giro'), n = partida.jugadores.length, seg = 360 / n;
    const tam = n <= 6 ? 13 : n <= 10 ? 11 : 9, letras = n <= 10 ? 10 : 8;
    g.replaceChildren();
    partida.jugadores.forEach((nombre, i) => {
      let [fondo, tinta] = COLORES[i % COLORES.length];
      if (i === n - 1 && i % COLORES.length === 0 && n > 1) [fondo, tinta] = ['#26304a', '#fff'];
      const [x0, y0] = punto(i * seg, 104), [x1, y1] = punto((i + 1) * seg, 104);
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', `M0 0 L${x0} ${y0} A104 104 0 ${seg > 180 ? 1 : 0} 1 ${x1} ${y1} Z`);
      path.setAttribute('fill', fondo);
      const texto = document.createElementNS(SVG, 'text');
      // El nombre se lee del centro hacia el borde y termina junto al borde, como en una ruleta de feria.
      texto.setAttribute('transform', `rotate(${(i + 0.5) * seg - 90})`);
      texto.setAttribute('x', '94'); texto.setAttribute('y', '0');
      texto.setAttribute('fill', tinta); texto.setAttribute('font-size', String(tam));
      texto.setAttribute('text-anchor', 'end'); texto.setAttribute('dominant-baseline', 'central');
      texto.textContent = [...nombre].length > letras ? [...nombre].slice(0, letras - 1).join('') + '…' : nombre;
      g.append(path, texto);
    });
    g.style.transition = 'none';
    g.style.transform = `rotate(${partida.giro}deg)`;
  }
  const bajoAguja = grados => { const n = partida.jugadores.length, a = ((-grados % 360) + 360) % 360; return Math.floor(a / (360 / n)) % n; };

  function nuevoTurno() {
    $('r-turno').textContent = `Turno ${partida.turno}`;
    $('r-toca').textContent = '';
    $('r-acciones').hidden = false;
    $('girar').disabled = false;
    $('r-eleccion').hidden = true;
    pintarMarcador();
    mostrar('ruleta', $('girar'));
  }
  function pintarMarcador() {
    $('marcador').replaceChildren(...partida.jugadores.map(n => {
      const li = el('li');
      li.append(el('span', null, n), el('b', null, String(partida.puntos.get(n))));
      return li;
    }));
  }

  $('girar').addEventListener('click', () => {
    const n = partida.jugadores.length, seg = 360 / n;
    let elegido = (Math.random() * n) | 0;
    if (n > 2) while (elegido === partida.anterior) elegido = (Math.random() * n) | 0;
    const centro = (elegido + 0.5) * seg + (Math.random() - 0.5) * seg * 0.6;
    const destino = ((360 - centro) % 360 + 360) % 360;
    const actual = ((partida.giro % 360) + 360) % 360;
    partida.giro += 360 * 5 + ((destino - actual) % 360 + 360) % 360;
    partida.actual = elegido;
    $('girar').disabled = true;
    const g = $('ruleta-giro');
    const dur = reducido ? 0 : 4200;
    g.style.transition = dur ? `transform ${dur}ms cubic-bezier(.12,.6,.1,1)` : 'none';
    g.style.transform = `rotate(${partida.giro}deg)`;
    if (!dur) { aterriza(); return; }
    // Un «tic» cada vez que un nombre pasa por la aguja.
    let ultimo = -1, vivo = true;
    const vigila = () => {
      if (!vivo) return;
      const m = getComputedStyle(g).transform.match(/matrix\(([^,]+),\s*([^,]+)/);
      if (m) { const grados = Math.atan2(Number(m[2]), Number(m[1])) * 180 / Math.PI; const i = bajoAguja(grados); if (i !== ultimo) { if (ultimo !== -1) sonar('tic'); ultimo = i; } }
      requestAnimationFrame(vigila);
    };
    requestAnimationFrame(vigila);
    setTimeout(() => { vivo = false; aterriza(); }, dur + 80);
  });
  function aterriza() {
    const nombre = partida.jugadores[partida.actual];
    partida.anterior = partida.actual;
    $('r-toca').textContent = `¡Le toca a ${nombre}!`;
    $('r-acciones').hidden = true;
    $('r-eleccion').hidden = false;
    sonar('ya');
    $('elige-verdad').focus({preventScroll: true});
  }

  // ---------- Cartas ----------
  let cambio = false, tipoActual = 'verdad';
  function robar(tipo) {
    if (!partida.mazos[tipo].length) partida.mazos[tipo] = barajar(partida.origen[tipo]);
    return partida.mazos[tipo].pop();
  }
  function sacarCarta(tipo) {
    tipoActual = tipo;
    const carta = $('carta');
    carta.classList.toggle('es-reto', tipo === 'reto');
    $('c-tipo').textContent = tipo === 'reto' ? 'Reto' : 'Verdad';
    $('c-texto').textContent = robar(tipo);
    $('c-quien').textContent = partida.jugadores[partida.actual];
    carta.classList.remove('gira'); void carta.offsetWidth; carta.classList.add('gira');
  }
  const elegir = tipo => { cambio = false; $('c-otra').disabled = false; sacarCarta(tipo); sonar('clic'); mostrar('carta'); };
  $('elige-verdad').addEventListener('click', () => elegir('verdad'));
  $('elige-reto').addEventListener('click', () => elegir('reto'));
  $('elige-azar').addEventListener('click', () => elegir(Math.random() < 0.5 ? 'verdad' : 'reto'));
  $('c-otra').addEventListener('click', () => { if (cambio) return; cambio = true; $('c-otra').disabled = true; sacarCarta(tipoActual); sonar('clic'); });
  $('c-hecho').addEventListener('click', () => {
    const n = partida.jugadores[partida.actual];
    partida.puntos.set(n, partida.puntos.get(n) + 1);
    sonar('bien');
    partida.turno++;
    nuevoTurno();
  });
  $('c-paso').addEventListener('click', () => { sonar('mal'); partida.turno++; nuevoTurno(); });

  // ---------- Final ----------
  $('r-terminar').addEventListener('click', () => {
    const filas = [...partida.puntos].sort((a, b) => b[1] - a[1]);
    const max = filas[0][1], primeros = filas.filter(([, v]) => v === max).map(([n]) => n);
    const cartas = n => n === 1 ? '1 carta' : `${n} cartas`;
    if (max === 0) { $('fin-titulo').textContent = 'Sin puntos todavía'; $('fin-texto').textContent = 'Nadie ha cumplido ninguna carta. ¿Otra partida?'; }
    else if (primeros.length === 1) { $('fin-titulo').textContent = `🏆 ${primeros[0]}`; $('fin-texto').textContent = `Gana con ${cartas(max)} cumplidas. ¡Sin miedo a nada!`; }
    else { $('fin-titulo').textContent = '🏆 Empate'; $('fin-texto').textContent = `${primeros.slice(0, -1).join(', ')} y ${primeros[primeros.length - 1]}, con ${cartas(max)} cada cual.`; }
    $('fin-ranking').replaceChildren(...filas.map(([n, v], i) => {
      const li = el('li', primeros.includes(n) && max > 0 ? 'tu' : '');
      li.append(el('span', 'pos', ['🥇', '🥈', '🥉'][i] || String(i + 1)), el('span', 'quien', n), el('span', 'pts', String(v)));
      return li;
    }));
    const url = location.href.split('#')[0];
    $('fin-whatsapp').href = whatsapp(max > 0 && primeros.length === 1
      ? `Hemos jugado a Verdad o reto en la cena y ha ganado ${primeros[0]} con ${cartas(max)} 🎡 Juega gratis 👉 ${url}`
      : `Hemos jugado a Verdad o reto en la cena 🎡 Juega gratis 👉 ${url}`);
    mostrar('final');
    sonar('bingo');
    if (max > 0) setTimeout(confeti, 300);
  });
  $('fin-otra').addEventListener('click', () => mostrar('inicio'));

  mostrar('inicio');
})();
