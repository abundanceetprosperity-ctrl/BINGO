'use strict';
// «¿Quién es más probable que…?»: sale una frase y la mesa vota a quien le pega más.
// Dos formas de votar: todos señalan a la vez (y se apunta quién se llevó más dedos) o voto
// secreto pasando el móvil. Cada ronda ganada suma un punto.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, boton, barajar, sonar, confeti, whatsapp, reducido} = J;
  const FRASES = window.QUIEN_FRASES || [];
  const MIN = 3, MAX = 16;
  const unir = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1] : l.join('');
  const rondasTexto = n => n === 1 ? '1 ronda' : `${n} rondas`;
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'frase', 'voto', 'revelar', 'final'];
  function mostrar(nombre) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const foco = $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (foco) foco.focus({preventScroll: true});
  }

  // ---------- Preparación ----------
  const lista = J.jugadores({form: $('form-jugador'), input: $('jugador-nombre'), lista: $('jugadores-lista'), error: $('jugador-error'), max: MAX,
    alCambiar: nombres => {
      const faltan = MIN - nombres.length;
      $('empezar').disabled = faltan > 0;
      $('jugadores-aviso').textContent = faltan > 0 ? (faltan === 1 ? 'Falta 1 jugador para empezar.' : `Añade al menos ${MIN} jugadores (faltan ${faltan}).`) : `${nombres.length} jugadores. ¡Listos!`;
    }});
  const modoElegido = () => document.querySelector('input[name="modo"]:checked').value;

  let partida = null;
  $('empezar').addEventListener('click', () => {
    const jugadores = lista.nombres();
    if (jugadores.length < MIN) return;
    const rondas = Number($('rondas').value);
    partida = {jugadores, modo: modoElegido(), rondas, ronda: 0, frases: barajar(FRASES), usadas: 0,
      puntos: new Map(jugadores.map(n => [n, 0])), momentos: []};
    sonar('clic');
    siguienteRonda();
  });

  // ---------- Ronda ----------
  function fraseActual() { return partida.frases[partida.usadas % partida.frases.length]; }
  function siguienteRonda() {
    if (partida.ronda >= partida.rondas) { final(); return; }
    partida.ronda++;
    pintarFrase();
  }
  function pintarFrase() {
    const {ronda, rondas, modo} = partida;
    $('f-ronda').textContent = `Ronda ${ronda} de ${rondas}`;
    $('f-barra').style.setProperty('--p', String((ronda - 1) / rondas));
    $('f-texto').textContent = fraseActual() + '?';
    $('f-cuenta').hidden = true;
    $('f-acciones').hidden = false;
    $('f-senalar').hidden = modo !== 'senalar';
    $('f-votar').hidden = modo !== 'secreto';
    $('f-elegir').hidden = true;
    $('f-ganador').textContent = '';
    mostrar('frase');
    $('pantalla-frase').classList.remove('entra'); void $('pantalla-frase').offsetWidth; $('pantalla-frase').classList.add('entra');
  }
  $('f-saltar').addEventListener('click', () => { partida.usadas++; sonar('clic'); pintarFrase(); });
  $('f-terminar').addEventListener('click', () => final());

  // Señalad a la vez: cuenta atrás y se apunta quién se llevó más dedos.
  $('f-senalar').addEventListener('click', () => {
    $('f-acciones').hidden = true;
    const cuenta = $('f-cuenta');
    cuenta.hidden = false;
    const pasos = ['3', '2', '1', '¡Ya!'];
    let i = 0;
    const paso = () => {
      cuenta.textContent = pasos[i];
      cuenta.classList.remove('late'); void cuenta.offsetWidth; cuenta.classList.add('late');
      sonar(i < 3 ? 'cuenta' : 'ya');
      i++;
      if (i < pasos.length) setTimeout(paso, reducido ? 300 : 750);
      else setTimeout(() => { cuenta.hidden = true; mostrarElegir(); }, reducido ? 300 : 900);
    };
    paso();
  });
  function mostrarElegir() {
    $('f-nombres').replaceChildren(...partida.jugadores.map(n => boton('btn nombre-boton', n, () => ganaRonda([n]))));
    $('f-elegir').hidden = false;
    $('f-nombres').firstChild.focus({preventScroll: true});
  }
  $('f-empate').addEventListener('click', () => ganaRonda([]));

  function ganaRonda(ganadores, votos) {
    ganadores.forEach(n => partida.puntos.set(n, partida.puntos.get(n) + 1));
    partida.momentos.push({frase: fraseActual(), ganadores, votos});
    partida.usadas++;
    if (votos) return;   // el voto secreto enseña su propia pantalla
    $('f-elegir').hidden = true;
    $('f-ganador').textContent = ganadores.length ? `👑 ${ganadores[0]} +1` : 'Nadie suma esta vez';
    sonar(ganadores.length ? 'bien' : 'clic');
    setTimeout(siguienteRonda, reducido ? 400 : 1100);
  }

  // Voto secreto: el móvil pasa de mano en mano.
  let votacion = null;
  $('f-votar').addEventListener('click', () => {
    votacion = {turno: 0, votos: new Map(partida.jugadores.map(n => [n, 0]))};
    sonar('clic');
    pintarTurno();
  });
  function pintarTurno() {
    const quien = partida.jugadores[votacion.turno];
    $('v-cuenta').textContent = `Voto ${votacion.turno + 1} de ${partida.jugadores.length}`;
    $('v-turno').textContent = `Pasa el móvil a ${quien}`;
    $('v-aviso').textContent = 'Que no mire nadie más.';
    $('v-listo').textContent = `Soy ${quien}: votar`;
    $('v-listo').hidden = false;
    $('v-opciones').hidden = true;
    mostrar('voto');
  }
  $('v-listo').addEventListener('click', () => {
    const quien = partida.jugadores[votacion.turno];
    $('v-frase').textContent = fraseActual() + '?';
    $('v-nombres').replaceChildren(...partida.jugadores.filter(n => n !== quien).map(n => boton('btn nombre-boton', n, () => votar(n))));
    $('v-listo').hidden = true;
    $('v-aviso').textContent = 'Toca un nombre. Nadie sabrá lo que has votado.';
    $('v-turno').textContent = `${quien}, tu voto`;
    $('v-opciones').hidden = false;
    $('v-nombres').firstChild.focus({preventScroll: true});
  });
  function votar(n) {
    votacion.votos.set(n, votacion.votos.get(n) + 1);
    sonar('clic');
    votacion.turno++;
    if (votacion.turno < partida.jugadores.length) pintarTurno();
    else revelar();
  }
  function revelar() {
    const filas = [...votacion.votos].sort((a, b) => b[1] - a[1]);
    const max = filas[0][1];
    const ganadores = filas.filter(([, v]) => v === max && v > 0).map(([n]) => n);
    $('r-frase').textContent = fraseActual() + '?';
    $('r-barras').replaceChildren(...filas.filter(([, v]) => v > 0).map(([n, v]) => {
      const li = el('li', ganadores.includes(n) ? 'gana' : '');
      const barra = el('span', 'barra');
      barra.style.setProperty('--v', String(v / max));
      li.append(el('span', 'quien', n), barra, el('span', 'pts', v === 1 ? '1 voto' : `${v} votos`));
      return li;
    }));
    $('r-ganador').textContent = ganadores.length === 1 ? `👑 ${ganadores[0]} se lleva la ronda` : `Empate: ${unir(ganadores)} suman un punto`;
    $('r-siguiente').textContent = partida.ronda >= partida.rondas ? 'Ver quién gana' : 'Siguiente frase';
    ganaRonda(ganadores, Object.fromEntries(votacion.votos));
    mostrar('revelar');
    sonar('fin');
  }
  $('r-siguiente').addEventListener('click', siguienteRonda);

  // ---------- Final ----------
  function final() {
    const filas = [...partida.puntos].sort((a, b) => b[1] - a[1]);
    const max = filas[0][1];
    const primeros = filas.filter(([, v]) => v === max).map(([n]) => n);
    if (max === 0) {
      $('fin-titulo').textContent = 'Sin ganador';
      $('fin-texto').textContent = 'Nadie ha sumado todavía. ¿Otra partida?';
    } else if (primeros.length === 1) {
      $('fin-titulo').textContent = `👑 ${primeros[0]}`;
      $('fin-texto').textContent = `Es la persona más probable de la mesa: se ha llevado ${rondasTexto(max)}.`;
    } else {
      $('fin-titulo').textContent = '👑 Empate en lo más alto';
      $('fin-texto').textContent = `${unir(primeros)}: ${rondasTexto(max)} por cabeza.`;
    }
    $('fin-ranking').replaceChildren(...filas.map(([n, v], i) => {
      const li = el('li', primeros.includes(n) && max > 0 ? 'tu' : '');
      li.append(el('span', 'pos', ['🥇', '🥈', '🥉'][i] || String(i + 1)), el('span', 'quien', n), el('span', 'pts', String(v)));
      return li;
    }));
    $('fin-momentos').replaceChildren(...partida.momentos.map(m => {
      const li = el('li');
      li.append(el('span', null, `¿Quién es más probable que ${m.frase}? `), el('b', null, m.ganadores.length ? m.ganadores.join(' y ') : 'Nadie'));
      return li;
    }));
    const url = location.href.split('#')[0];
    const texto = max > 0 && primeros.length === 1
      ? `Hemos jugado a «¿Quién es más probable que…?» y ${primeros[0]} se ha llevado ${rondasTexto(max)} 😂 Juega gratis 👉 ${url}`
      : `Hemos jugado a «¿Quién es más probable que…?» en la cena 😂 Juega gratis 👉 ${url}`;
    $('fin-whatsapp').href = whatsapp(texto);
    mostrar('final');
    sonar('bingo');
    if (max > 0) setTimeout(confeti, 300);
  }
  $('fin-otra').addEventListener('click', () => { mostrar('inicio'); });

  mostrar('inicio');
})();
