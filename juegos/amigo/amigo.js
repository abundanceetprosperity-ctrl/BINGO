'use strict';
// Sorteo del amigo invisible. Quien organiza escribe los nombres (y, si quiere, parejas que no se
// pueden tocar), hace el sorteo y envía a cada persona su propio enlace. Cada enlace lleva dentro,
// disfrazado, solo el resultado de esa persona (#a=…): no hay servidor y la pantalla de quien
// organiza nunca enseña las parejas. Si están juntos, también se puede pasar el móvil.
(function () {
  const $ = id => document.getElementById(id);
  const J = window.Juegos, {el, boton, barajar, sonar, confeti, whatsapp, leer, guardar, limpiar} = J;
  const MIN = 3, MAX = 40, VERSION = 1;
  const CLAVE_SORTEO = 'amigo-sorteo', CLAVE_EXCLUIR = 'amigo-excluir', CLAVE_DATOS = 'amigo-datos';
  J.botonSonido($('sonido'));

  const pantallas = ['inicio', 'enviar', 'papelitos', 'sobre', 'error'];
  function mostrar(nombre, foco) {
    pantallas.forEach(p => { $('pantalla-' + p).hidden = p !== nombre; });
    document.body.dataset.pantalla = nombre;
    window.scrollTo(0, 0);
    const destino = foco || $('pantalla-' + nombre).querySelector('[tabindex="-1"]');
    if (destino) destino.focus({preventScroll: true});
  }

  // ---------- Enlace de cada persona ----------
  const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const nuevoCodigo = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => LETRAS[b & 31]).join('');
  const largo = s => [...s].length;
  function sellarSobre(d) {
    return J.sellar([VERSION, ...J.textosABytes([d.codigo, d.de, d.para, d.titulo, d.presupuesto, d.fecha])]);
  }
  function abrirSobre(texto) {
    const bytes = J.abrirSello(texto);
    if (!bytes || bytes[0] !== VERSION) return null;
    let t;
    try { t = J.bytesATextos(bytes, 1); } catch (e) { return null; }
    if (!t || t.length !== 6) return null;
    const [codigo, de, para, titulo, presupuesto, fecha] = t;
    if (!/^[A-Z2-9]{4}$/.test(codigo) || !de || !para || de === para || largo(de) > 20 || largo(para) > 20
      || largo(titulo) > 40 || largo(presupuesto) > 20 || (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha))) return null;
    return {codigo, de, para, titulo, presupuesto, fecha};
  }
  const enlaceDe = sello => location.href.split('#')[0] + '#a=' + sello;
  function fechaBonita(f) {
    if (!f) return '';
    const [y, m, d] = f.split('-').map(Number), x = new Date(y, m - 1, d);
    return isNaN(x) ? '' : x.toLocaleDateString('es-ES', {weekday: 'long', day: 'numeric', month: 'long'});
  }

  // ---------- El sorteo ----------
  // Cada persona regala a otra distinta, nadie a sí misma ni a quien tiene prohibido. Prueba en orden
  // al azar y, si se atasca, vuelve atrás; si no hay ninguna forma posible, devuelve null.
  function sortear(n, prohibido) {
    const orden = barajar([...Array(n).keys()]), destino = new Array(n), usado = new Array(n).fill(false);
    let pasos = 0;
    function paso(k) {
      if (k === n) return true;
      if (++pasos > 200000) throw new Error('demasiado');
      const g = orden[k];
      for (const r of barajar([...Array(n).keys()])) {
        if (usado[r] || r === g || prohibido(g, r)) continue;
        usado[r] = true; destino[g] = r;
        if (paso(k + 1)) return true;
        usado[r] = false;
      }
      return false;
    }
    try { return paso(0) ? destino : null; } catch (e) { return null; }
  }

  // ---------- Preparar ----------
  let sorteo = leer(CLAVE_SORTEO, null);
  if (!sorteo || !Array.isArray(sorteo.enlaces) || !sorteo.enlaces.length) sorteo = null;
  else { sorteo.enviados = Array.isArray(sorteo.enviados) ? sorteo.enviados : []; sorteo.vistos = Array.isArray(sorteo.vistos) ? sorteo.vistos : []; }

  const datos = leer(CLAVE_DATOS, {}) || {};
  $('titulo').value = datos.titulo || '';
  $('presupuesto').value = datos.presupuesto || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha || '')) $('fecha').value = datos.fecha;
  const leerDatos = () => ({titulo: limpiar($('titulo').value).slice(0, 40), presupuesto: limpiar($('presupuesto').value).slice(0, 20),
    fecha: /^\d{4}-\d{2}-\d{2}$/.test($('fecha').value) ? $('fecha').value : ''});
  ['titulo', 'presupuesto', 'fecha'].forEach(id => $(id).addEventListener('input', () => guardar(CLAVE_DATOS, leerDatos())));

  let excluir = leer(CLAVE_EXCLUIR, []);
  excluir = Array.isArray(excluir) ? excluir.filter(p => Array.isArray(p) && p.length === 2 && p.every(x => typeof x === 'string')) : [];
  let nombres = [];
  J.jugadores({form: $('form-jugador'), input: $('jugador-nombre'), lista: $('jugadores-lista'), error: $('jugador-error'), max: MAX,
    clave: 'amigo-participantes', alCambiar: ns => { nombres = ns; pintarExcluir(); comprobar(); }});

  function pintarExcluir() {
    const quedan = excluir.filter(([a, b]) => nombres.includes(a) && nombres.includes(b));
    if (quedan.length !== excluir.length) { excluir = quedan; guardar(CLAVE_EXCLUIR, excluir); }
    for (const id of ['ex-a', 'ex-b']) {
      const s = $(id), antes = s.value;
      s.replaceChildren(...nombres.map(n => { const o = el('option', null, n); o.value = n; return o; }));
      if (nombres.includes(antes)) s.value = antes;
    }
    if (nombres.length > 1 && $('ex-a').value === $('ex-b').value) $('ex-b').value = nombres.find(n => n !== $('ex-a').value);
    $('ex-lista').replaceChildren(...excluir.map(([a, b], i) => {
      const li = el('li', 'chip'), x = boton('chip-x', '×', () => { excluir.splice(i, 1); guardar(CLAVE_EXCLUIR, excluir); pintarExcluir(); });
      x.setAttribute('aria-label', `Quitar ${a} y ${b}`);
      li.append(el('span', null, `${a} y ${b}`), x);
      return li;
    }));
    $('ex-anadir').disabled = nombres.length < 2;
  }
  $('ex-anadir').addEventListener('click', () => {
    const a = $('ex-a').value, b = $('ex-b').value;
    $('sorteo-error').textContent = '';
    if (!a || !b || a === b) { $('sorteo-error').textContent = 'Elige dos personas distintas.'; return; }
    if (!excluir.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) { excluir.push([a, b]); guardar(CLAVE_EXCLUIR, excluir); }
    sonar('clic'); pintarExcluir();
  });
  if (excluir.length) $('excluir-caja').open = true;

  function comprobar() {
    const n = nombres.length;
    $('jugadores-aviso').textContent = n < MIN ? `Añade al menos ${MIN} personas${n ? ` (faltan ${MIN - n})` : ''}.` : `${n} personas en el sorteo.`;
    $('sortear').disabled = n < MIN;
  }

  $('sortear').addEventListener('click', () => {
    $('sorteo-error').textContent = '';
    if (nombres.length < MIN) return;
    if (sorteo && (sorteo.enviados.length || sorteo.vistos.length)
      && !confirm(`Ya hay un sorteo hecho (código ${sorteo.codigo}) y se ha enviado algún enlace. Si haces otro, avisa de que valen solo los enlaces nuevos. ¿Hacer otro sorteo?`)) return;
    const ns = nombres.slice(), pos = new Map(ns.map((n, i) => [n, i]));
    const prohibidas = new Set(excluir.flatMap(([a, b]) => [`${pos.get(a)}>${pos.get(b)}`, `${pos.get(b)}>${pos.get(a)}`]));
    const destino = sortear(ns.length, (g, r) => prohibidas.has(`${g}>${r}`));
    if (!destino) {
      $('sorteo-error').textContent = 'Con las parejas que no se pueden tocar no hay forma de hacer el sorteo. Quita alguna o añade más personas.';
      sonar('mal'); return;
    }
    const d = leerDatos(), codigo = nuevoCodigo();
    guardar(CLAVE_DATOS, d);
    sorteo = {codigo, titulo: d.titulo, enlaces: ns.map((n, i) => ({nombre: n, sello: sellarSobre({codigo, de: n, para: ns[destino[i]], ...d})})), enviados: [], vistos: []};
    guardar(CLAVE_SORTEO, sorteo);
    sonar('bingo'); confeti(120);
    pintarEnvios();
  });
  $('ver-sorteo').addEventListener('click', () => { sonar('clic'); pintarEnvios(); });

  // ---------- Enviar los enlaces ----------
  function pintarEnvios() {
    $('env-codigo').textContent = sorteo.codigo;
    const titulo = sorteo.titulo || 'Amigo invisible';
    $('envios').replaceChildren(...sorteo.enlaces.map(e => {
      const url = enlaceDe(e.sello), li = el('li');
      li.dataset.nombre = e.nombre;
      const texto = `🎁 ${titulo}: ${e.nombre}, ya está hecho el sorteo del amigo invisible. Este enlace es solo para ti, no lo reenvíes. Ábrelo para ver a quién le regalas 👉 ${url}`;
      const wa = el('a', 'btn small whatsapp', 'WhatsApp');
      wa.href = whatsapp(texto); wa.target = '_blank'; wa.rel = 'noopener';
      wa.setAttribute('aria-label', `Enviar a ${e.nombre} por WhatsApp`);
      wa.addEventListener('click', () => marcarEnviado(e.nombre));
      const cp = boton('btn small ghost', 'Copiar enlace', async () => {
        const ok = await J.copiar(url);
        cp.textContent = ok ? '¡Copiado!' : 'No se ha podido copiar';
        if (ok) marcarEnviado(e.nombre);
      });
      cp.setAttribute('aria-label', `Copiar el enlace de ${e.nombre}`);
      const acciones = el('div', 'env-acciones');
      acciones.append(wa, cp);
      li.append(el('b', 'env-nombre', e.nombre), el('span', 'env-estado'), acciones);
      return li;
    }));
    pintarEnviados();
    mostrar('enviar');
  }
  function marcarEnviado(nombre) {
    if (!sorteo.enviados.includes(nombre)) { sorteo.enviados.push(nombre); guardar(CLAVE_SORTEO, sorteo); }
    pintarEnviados();
  }
  function pintarEnviados() {
    for (const li of $('envios').children) {
      const hecho = sorteo.enviados.includes(li.dataset.nombre);
      li.classList.toggle('enviado', hecho);
      li.querySelector('.env-estado').textContent = hecho ? '✓ Enviado' : '';
    }
    const n = sorteo.enviados.length, total = sorteo.enlaces.length;
    $('env-progreso').textContent = n >= total ? '¡Todos los enlaces enviados! Ahora, a por los regalos 🎁'
      : `${n} de ${total} enlaces enviados. Ojo: no abras los de los demás o verás a quién le regalan.`;
  }
  $('env-nuevo').addEventListener('click', () => { $('ver-sorteo').hidden = false; mostrar('inicio'); });

  // ---------- Pasar el móvil ----------
  function pintarPapelitos() {
    $('pap-nombres').replaceChildren(...sorteo.enlaces.map(e => {
      const visto = sorteo.vistos.includes(e.nombre);
      const b = boton('btn nombre-boton' + (visto ? ' visto' : ''), visto ? `${e.nombre} ✓` : e.nombre, () => {
        const s = abrirSobre(e.sello);
        if (s) { sonar('clic'); verSobre(s, 'papel'); }
      });
      if (visto) b.setAttribute('aria-label', `${e.nombre}, ya lo ha visto`);
      return b;
    }));
    const n = sorteo.vistos.length, total = sorteo.enlaces.length;
    $('pap-progreso').textContent = n >= total ? '¡Ya lo habéis visto todos! A por los regalos 🎁' : `${n} de ${total} ya lo han visto.`;
    mostrar('papelitos');
  }
  $('ir-papelitos').addEventListener('click', () => { sonar('clic'); pintarPapelitos(); });
  $('pap-volver').addEventListener('click', pintarEnvios);

  // ---------- El sobre ----------
  let sobre = null, modo = 'enlace', revelar = 0;
  function verSobre(s, m) {
    sobre = s; modo = m;
    clearTimeout(revelar);
    const enlace = modo === 'enlace';
    $('sob-evento').textContent = sobre.titulo || 'Amigo invisible';
    $('sob-hola').textContent = enlace ? `Hola, ${sobre.de} 👋` : `¿Eres ${sobre.de}?`;
    $('sob-texto').textContent = enlace
      ? `Ya está hecho el sorteo y este sobre es solo para ti. Si no eres ${sobre.de}, no lo abras: es un secreto.`
      : `Que no mire nadie más. Si no eres ${sobre.de}, devuelve el móvil.`;
    $('sob-abrir').textContent = enlace ? 'Abrir mi sobre' : `Soy ${sobre.de}: abrir`;
    $('sob-quien-dibujo').textContent = '';
    $('sob-quien').textContent = '';
    $('sobre').classList.remove('abierto');
    $('sob-cerrado').hidden = false;
    $('sob-abierto').hidden = true;
    $('sob-ocultar').hidden = enlace;
    $('sob-organizar').hidden = !enlace;
    mostrar('sobre');
  }
  $('sob-abrir').addEventListener('click', () => {
    $('sob-quien-dibujo').textContent = sobre.para;
    $('sobre').classList.add('abierto');
    $('sob-cerrado').hidden = true;
    sonar('ya');
    revelar = setTimeout(() => {
      $('sob-quien').textContent = sobre.para;
      const filas = [];
      if (sobre.presupuesto) filas.push(['💶', `Presupuesto: ${sobre.presupuesto}`]);
      if (sobre.fecha && fechaBonita(sobre.fecha)) filas.push(['📅', `Intercambio: ${fechaBonita(sobre.fecha)}`]);
      filas.push(['🔖', `Sorteo ${sobre.codigo}`]);
      $('sob-datos').replaceChildren(...filas.map(([icono, texto]) => { const li = el('li'); li.append(el('span', null, icono), ' ', texto); return li; }));
      $('sob-abierto').hidden = false;
      sonar('bingo');
      confeti(140);
      (modo === 'papel' ? $('sob-ocultar') : $('sob-quien')).focus({preventScroll: true});
    }, J.reducido ? 0 : 1100);
  });
  $('sob-quien').tabIndex = -1;
  $('sob-ocultar').addEventListener('click', () => {
    if (!sorteo.vistos.includes(sobre.de)) { sorteo.vistos.push(sobre.de); guardar(CLAVE_SORTEO, sorteo); }
    $('sob-quien').textContent = ''; $('sob-quien-dibujo').textContent = '';
    sonar('clic');
    pintarPapelitos();
  });

  // ---------- Arranque ----------
  addEventListener('hashchange', () => location.reload());
  if (location.hash.startsWith('#a=')) {
    const s = abrirSobre(location.hash.slice(3));
    if (s) verSobre(s, 'enlace'); else mostrar('error');
  } else {
    $('ver-sorteo').hidden = !sorteo;
    mostrar('inicio');
  }
})();
