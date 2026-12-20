'use strict';
// Generador de cartones para imprimir. Todo se calcula en el navegador a partir del código de
// cada cartón (ver cartones-core.js), así que el bingo puede comprobarlos sin guardar nada.
const $ = id => document.getElementById(id);
const C = window.bingoCartones;
// Modo cliente (cartones.html?plan=familia&edicion=navidad&serie=K7Q): lo abre «Tu bingo» (tu-bingo/)
// para que quien ha comprado imprima sus cartones. Deja solo lo que incluye su plan (web/planes.js) y
// guarda sus ajustes aparte, para no tocar los del vendedor si lo abre en el mismo navegador.
const CLIENTE = (() => {
  const q = new URLSearchParams(location.search);
  const plan = (window.BINGO_PLANES || {})[q.get('plan')];
  const serie = (q.get('serie') || '').toUpperCase(), edicion = q.get('edicion');
  if (!plan || !/^[A-Z2-9]{3}$/.test(serie) || !(window.BINGO_EDICIONES_VENTA || []).includes(edicion)) return null;
  return {plan, serie, edicion};
})();
const AJUSTES = CLIENTE ? 'bingo-cartones:cliente:' + CLIENTE.serie : 'bingo-cartones:ajustes';
const LOGO = CLIENTE ? 'bingo-cartones:cliente-logo' : 'bingo-cartones:logo';
const MAX_LOGO = 700 * 1024;
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const catalogos = new Map();
let serie = '', logo = '', pintando = 0;
const qrs = new Map();
const QR_POR_DEFECTO = new URL('navidad/', location.href).href;
const CUPON_POR_DEFECTO = '20 % de descuento en vuestro próximo bingo con el código REPITE';

const ediciones = Object.values(window.BINGO_EDICIONES);
$('edicion').innerHTML = ediciones.map(e => `<option value="${e.id}">${esc(e.nombre)}</option>`).join('');

function leerAjustes() {
  try { return JSON.parse(localStorage.getItem(AJUSTES)) || {}; } catch { return {}; }
}
function guardarAjustes() {
  const a = ajustes();
  try { localStorage.setItem(AJUSTES, JSON.stringify({...a, serie})); } catch {}
}
function ajustes() {
  const a = {
    edicion: $('edicion').value,
    evento: $('evento').value.trim(),
    tamano: Number(document.querySelector('input[name="tamano"]:checked').value),
    cantidad: Math.floor(Number($('cantidad').value)),
    inicio: Math.floor(Number($('inicio').value)),
    presentador: $('presentador').checked,
    instrucciones: $('instrucciones').checked,
    muestra: $('muestra').checked,
    letraGrande: $('letra-grande').checked,
    qrTipo: document.querySelector('input[name="qr-tipo"]:checked')?.value || 'movil',
    qrUrl: $('qr-url').value.trim(),
    cupon: $('cupon').checked,
    cuponTexto: $('cupon-texto').value.trim(),
    diplomas: $('diplomas').checked
  };
  if (CLIENTE) {
    const p = CLIENTE.plan;
    Object.assign(a, {edicion: CLIENTE.edicion, muestra: false, cupon: false});
    if (a.qrTipo === 'venta') a.qrTipo = 'movil';
    if (!p.diplomas) a.diplomas = false;
    if (!p.tamanos.includes(a.tamano)) a.tamano = p.tamanos.includes(4) ? 4 : p.tamanos[0];
  }
  return a;
}
const enlaceValido = url => /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url);
// Enlace del cartón en el móvil: la misma web, carpeta carton/, con el código del cartón.
// Si el generador se abre desde el propio ordenador, los enlaces van a la web publicada: un QR
// con «localhost» no funcionaría en el móvil de los jugadores. Cambia WEB_PUBLICA si cambias de dominio.
const WEB_PUBLICA = 'https://cantalinea.es/';
const BASE_CARTON = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? WEB_PUBLICA : location.href;
const enlaceCarton = codigo => new URL('carton/?c=' + codigo, BASE_CARTON).href;
(function restaurar() {
  const a = leerAjustes();
  const pedida = new URLSearchParams(location.search).get('edicion');
  $('edicion').value = CLIENTE ? CLIENTE.edicion : window.BINGO_EDICIONES[pedida] ? pedida : window.BINGO_EDICIONES[a.edicion] ? a.edicion : 'navidad';
  if (typeof a.evento === 'string') $('evento').value = a.evento;
  if ([3, 4, 5].includes(a.tamano)) document.querySelector(`input[name="tamano"][value="${a.tamano}"]`).checked = true;
  if (a.cantidad) $('cantidad').value = a.cantidad;
  if (a.inicio) $('inicio').value = a.inicio;
  for (const k of ['presentador', 'instrucciones', 'muestra', 'cupon', 'diplomas']) if (typeof a[k] === 'boolean') $(k).checked = a[k];
  $('letra-grande').checked = a.letraGrande === true;
  // Antes solo había «QR a tu página de venta» (sí o no); ahora el QR puede abrir el cartón en el móvil
  const tipo = ['movil', 'venta', 'no'].includes(a.qrTipo) ? a.qrTipo : a.qr === false ? 'no' : 'movil';
  document.querySelector(`input[name="qr-tipo"][value="${tipo}"]`).checked = true;
  $('qr-url').value = typeof a.qrUrl === 'string' && a.qrUrl ? a.qrUrl : QR_POR_DEFECTO;
  $('cupon-texto').value = typeof a.cuponTexto === 'string' && a.cuponTexto ? a.cuponTexto : CUPON_POR_DEFECTO;
  serie = CLIENTE ? CLIENTE.serie : /^[A-Z2-9]{3}$/.test(a.serie || '') ? a.serie : C.nuevaSerie();
  try { logo = localStorage.getItem(LOGO) || ''; } catch {}
  if (CLIENTE) modoCliente();
  mostrarLogo();
})();

function modoCliente() {
  const p = CLIENTE.plan;
  document.body.classList.add('modo-cliente');
  $('titulo').textContent = 'Tus cartones para imprimir';
  $('intro').textContent = `Plan ${p.nombre}: hasta ${p.cartones} cartones. Escribe el nombre de tu fiesta, elige el tamaño y pulsa «Imprimir o guardar en PDF». Cuando alguien cante línea o bingo, escribe en el bingo el código de su cartón y sabrás al momento si es verdad.`;
  for (const id of ['campo-edicion', 'campo-serie', 'campo-muestra', 'qr-venta', 'campo-cupon']) $(id).hidden = true;
  $('leyenda-extras').textContent = 'Extras';
  if (!p.logo) { $('campo-logo').hidden = true; logo = ''; }
  if (!p.diplomas) $('campo-diplomas').hidden = true;
  for (const r of document.querySelectorAll('input[name="tamano"]')) if (!p.tamanos.includes(Number(r.value))) r.closest('label').hidden = true;
  const elegido = document.querySelector('input[name="tamano"]:checked');
  if (!p.tamanos.includes(Number(elegido.value))) document.querySelector(`input[name="tamano"][value="${p.tamanos.includes(4) ? 4 : p.tamanos[0]}"]`).checked = true;
  if (document.querySelector('input[name="qr-tipo"]:checked').value === 'venta') document.querySelector('input[name="qr-tipo"][value="movil"]').checked = true;
  $('cantidad').max = $('inicio').max = p.cartones;
  if (Number($('cantidad').value) > p.cartones) $('cantidad').value = p.cartones;
}

function mostrarLogo() {
  $('logo-preview').hidden = $('logo-clear').hidden = !logo;
  if (logo) $('logo-preview').src = logo; else $('logo-preview').removeAttribute('src');
}

async function catalogo(ed) {
  if (!catalogos.has(ed.id)) {
    const r = await fetch(ed.catalogo, {cache: 'no-cache'});
    if (!r.ok) throw new Error('No se ha podido cargar la lista de canciones.');
    catalogos.set(ed.id, await r.json());
  }
  return catalogos.get(ed.id);
}

// Código QR en SVG (web/qr.js). Si algo falla, el cartón sale sin QR.
// El del móvil va con corrección L: el enlace es largo y así el código sale con módulos más grandes.
function qrSvg(texto, nivel = 'M') {
  if (!texto) return '';
  const clave = nivel + texto;
  if (!qrs.has(clave)) qrs.set(clave, window.bingoQR ? window.bingoQR.svg(texto, nivel) : '');
  return qrs.get(clave);
}

function cabecera(ed, a) {
  return `<header class="c-head">
    <div class="c-brand"><span class="c-word">Canta<span>línea</span></span><small>${esc(ed.disco)}</small></div>
    ${a.evento ? `<div class="c-event">${esc(a.evento)}</div>` : '<div class="c-event c-lema">' + esc(ed.lema.charAt(0) + ed.lema.slice(1).toLowerCase()) + '</div>'}
    ${logo ? `<img class="c-logo" src="${esc(logo)}" alt="">` : ''}
  </header>`;
}

function carton(ed, a, canciones, indice) {
  const nums = C.numeros(ed.letra, a.tamano, serie, indice, canciones.length);
  const codigo = C.codigo(ed.letra, a.tamano, serie, indice);
  const celdas = nums.map(n => {
    if (n === 0) return '<div class="c-cell free"><span>★</span><small>Casilla libre</small></div>';
    const s = canciones[n - 1];
    const largo = s.title.length > 34 ? ' xlong' : s.title.length > 22 ? ' long' : '';
    return `<div class="c-cell${largo}"><b>${pad(n)}</b><strong>${esc(s.title)}</strong><small>${esc(s.artist)}</small></div>`;
  }).join('');
  return `<article class="carton size-${a.tamano}${a.letraGrande ? ' grande' : ''}${a.muestra ? ' muestra' : ''}" data-codigo="${codigo}">
    ${cabecera(ed, a)}
    <div class="c-grid">${celdas}</div>
    <footer class="c-foot"><span>Tacha cada canción cuando suene. ¿Línea o bingo? ¡Grítalo!</span><span class="c-code">Cartón n.º ${indice} · Código <b>${codigo}</b></span>${qrCarton(a, codigo)}</footer>
  </article>`;
}

function qrCarton(a, codigo) {
  if (a.qrTipo === 'movil') return `<span class="c-qr movil"><small>Escanéame y tacha<br>en el móvil</small>${qrSvg(enlaceCarton(codigo), 'L')}</span>`;
  if (a.qrTipo === 'venta') return `<span class="c-qr"><small>¿Quieres este bingo<br>para tu fiesta?</small>${qrSvg(a.qrUrl)}</span>`;
  return '';
}

function hojaPresentador(ed, a, canciones, desde, hasta) {
  const app = new URL(`./?edicion=${ed.id}`, location.href).href;
  return `<section class="sheet doc presenter">
    <div class="doc-head">${cabecera(ed, a)}</div>
    <h2>Hoja del presentador</h2>
    <p class="doc-meta">Serie <b>${serie}</b> · Cartones ${desde}–${hasta} · ${a.tamano}×${a.tamano} · ${canciones.length} canciones</p>
    <ol class="song-list">${canciones.map(s => `<li><span class="box"></span><b>${pad(s.number)}</b> ${esc(s.title)} <small>${esc(s.artist)}</small></li>`).join('')}</ol>
    <div class="doc-steps">
      <p><b>Antes de empezar:</b> abre <span class="url">${esc(app)}</span> en el ordenador conectado a los altavoces y añade las canciones (archivos de audio con el número delante: «07 - ${esc(canciones[6]?.title || 'Canción')}.mp3»).</p>
      <p><b>Durante la partida:</b> pulsa «Siguiente al azar». Cuando alguien cante línea o bingo, pulsa «¡Bingo! Comprobar cartón» y escribe el código de abajo del cartón.</p>
      ${a.qrTipo === 'movil' ? '<p><b>Papel o móvil:</b> cada jugador puede tachar en el papel o escanear el QR de su cartón y tachar tocando las canciones en el móvil. Para comprobar, lo mismo: el código del cartón, que también sale en el móvil.</p>' : ''}
    </div>
    ${cupon(a, '¿Os ha gustado? Para la próxima fiesta')}
  </section>`;
}

function cupon(a, titulo) {
  if (!a.cupon || !a.cuponTexto) return '';
  const venta = enlaceValido(a.qrUrl);
  return `<div class="coupon"><div><b>${esc(titulo)}</b><span>${esc(a.cuponTexto)}</span>${venta ? `<span class="url">${esc(a.qrUrl)}</span>` : ''}</div>${venta ? qrSvg(a.qrUrl) : ''}</div>`;
}

const DIPLOMAS = [
  ['Bingo de oro', 'Por cantar el primer ¡bingo! de la noche'],
  ['Línea ganadora', 'Por completar la primera línea'],
  ['Mejor voz de la noche', 'Por cantar el estribillo con más arte'],
  ['Casi lo canto', 'Por quedarse a una sola canción del bingo']
];
function diploma(ed, a, [titulo, motivo]) {
  return `<article class="diploma">
    ${cabecera(ed, a)}
    <div class="d-body">
      <div class="d-seal" aria-hidden="true">★</div>
      <p class="d-kicker">Diploma</p>
      <h2>${esc(titulo)}</h2>
      <p class="d-sub">${esc(motivo)}</p>
      <div class="d-lines"><span>Para</span><i></i><span>Fecha</span><i></i></div>
    </div>
    ${cupon(a, 'Tu regalo')}
  </article>`;
}
function hojasDiplomas(ed, a) {
  const hojas = [];
  for (let i = 0; i < DIPLOMAS.length; i += 2) {
    hojas.push(`<section class="sheet diplomas">${diploma(ed, a, DIPLOMAS[i])}<div class="cut" aria-hidden="true"></div>${diploma(ed, a, DIPLOMAS[i + 1])}</section>`);
  }
  return hojas;
}

function hojaInstrucciones(ed, a) {
  return `<section class="sheet doc rules">
    <div class="doc-head">${cabecera(ed, a)}</div>
    <h2>Cómo se juega</h2>
    <ol class="steps">
      <li><div><b>Cada jugador recibe un cartón.</b> Tiene canciones en vez de números.</div></li>
      <li><div><b>Suena una canción al azar.</b> Si está en tu cartón, táchala. ¡Atento, que a veces solo suena un trocito!${a.qrTipo === 'movil' ? ' ¿Prefieres el móvil? Escanea el QR de tu cartón y tacha tocando la canción.' : ''}</div></li>
      <li><div><b>¿Fila, columna o diagonal completa?</b> Grita <em>«¡LÍNEA!»</em>.</div></li>
      <li><div><b>¿Todo el cartón tachado?</b> Grita <em>«¡BINGO!»</em> y enseña el código de abajo del cartón: el presentador lo comprueba en un segundo.</div></li>
    </ol>
    <div class="prizes"><h3>Premios de hoy</h3><div class="prize"><span>Línea</span><i></i></div><div class="prize"><span>Bingo</span><i></i></div><div class="prize"><span>Sorpresa</span><i></i></div></div>
    <div class="ideas">
      <h3>Ideas para que sea inolvidable</h3>
      <ul>
        <li>Premios pequeños para cada línea y uno especial para el bingo (turrón, una botella, un día libre…).</li>
        <li>Ronda relámpago: con el cartón 3×3 la partida dura unos 15 minutos.</li>
        <li>Si alguien canta la canción entera mientras suena, ¡aplauso obligatorio!</li>
      </ul>
    </div>
  </section>`;
}

async function pintar() {
  const turno = ++pintando;
  const a = ajustes(), ed = window.bingoEdicion(a.edicion);
  $('form-error').textContent = '';
  document.body.dataset.edicion = ed.id;
  if (document.activeElement !== $('serie')) $('serie').value = serie;
  if ($('serie').value.toUpperCase() !== serie) {
    $('form-error').textContent = 'La serie son 3 caracteres: letras (sin I ni O) y números del 2 al 9.';
    return;
  }
  guardarAjustes();
  $('qr-campo').hidden = !(a.qrTipo === 'venta' || a.cupon);
  $('cupon-campo').hidden = !a.cupon;
  if ((a.qrTipo === 'venta' || a.cupon && a.qrUrl) && !enlaceValido(a.qrUrl)) {
    $('form-error').textContent = 'El enlace de tu página de venta tiene que ser una dirección completa, que empiece por https://';
    return;
  }
  if (!(a.cantidad >= 1 && a.cantidad <= C.MAX_CARTONES) || !(a.inicio >= 1)) {
    $('form-error').textContent = `Elige entre 1 y ${C.MAX_CARTONES} cartones, empezando en el 1 o más.`;
    return;
  }
  const hasta = a.inicio + a.cantidad - 1;
  if (CLIENTE && hasta > CLIENTE.plan.cartones) {
    $('form-error').textContent = `Tu plan incluye ${CLIENTE.plan.cartones} cartones: del 1 al ${CLIENTE.plan.cartones}.`;
    return;
  }
  if (hasta > C.MAX_CARTONES) {
    $('form-error').textContent = `Una serie llega hasta el cartón ${C.MAX_CARTONES}. Para más, crea una serie nueva.`;
    return;
  }
  let canciones;
  try { canciones = await catalogo(ed); }
  catch (e) { $('estado').textContent = e.message; $('estado').hidden = false; return; }
  if (turno !== pintando) return;
  const partes = [];
  if (a.instrucciones) partes.push(hojaInstrucciones(ed, a));
  // Dos cartones por hoja A4; con letra grande, uno por hoja
  for (let i = a.inicio; i <= hasta; i += a.letraGrande ? 1 : 2) {
    // Un cartón suelto ocupa media hoja, como al imprimir dos: debajo queda el hueco tras la línea de corte
    const corte = '<div class="cut" aria-hidden="true"></div>';
    const segundo = a.letraGrande ? '' : corte + (i + 1 <= hasta ? carton(ed, a, canciones, i + 1) : '<div class="hueco" aria-hidden="true"></div>');
    partes.push(`<section class="sheet cards">${carton(ed, a, canciones, i)}${segundo}</section>`);
  }
  if (a.presentador) partes.push(hojaPresentador(ed, a, canciones, a.inicio, hasta));
  if (a.diplomas) partes.push(...hojasDiplomas(ed, a));
  $('hojas').innerHTML = partes.join('');
  if (a.letraGrande) ajustarLetraGrande();
  $('estado').hidden = true;
  const hojas = partes.length;
  $('resumen').textContent = `${a.cantidad} ${a.cantidad === 1 ? 'cartón' : 'cartones'} (n.º ${a.inicio}–${hasta}) · ${hojas} hoja${hojas === 1 ? '' : 's'} A4 · códigos ${C.codigo(ed.letra, a.tamano, serie, a.inicio)} a ${C.codigo(ed.letra, a.tamano, serie, hasta)}`;
  document.title = `Cartones ${ed.letra}${a.tamano}${serie} ${a.inicio}-${hasta} · Cantalínea`;
  ultimo = {ed, a, desde: a.inicio, hasta};
  if (!$('enlaces').hidden) pintarEnlaces();
}

// Letra grande: el título de cada casilla empieza con la letra más grande (cartones.css) y solo se
// reduce si alguna palabra no cabe a lo ancho o el título no cabe a lo alto. Todas las casillas de
// una tirada miden lo mismo, así que cada canción se mide una vez, a tamaño real (sin el zoom de la
// vista previa) y con un 6 % menos de ancho: al imprimir, la letra sale un poco más ancha que en pantalla.
function ajustarLetraGrande() {
  const hojas = $('hojas'), medidas = new Map();
  hojas.classList.add('midiendo');
  for (const celda of hojas.querySelectorAll('.carton.grande .c-cell:not(.free)')) {
    const titulo = celda.querySelector('strong'), clave = celda.querySelector('b').textContent;
    if (medidas.has(clave)) { titulo.style.fontSize = medidas.get(clave); continue; }
    const inicial = parseFloat(getComputedStyle(titulo).fontSize), minimo = inicial * .5;
    titulo.style.width = '94%';
    const cabe = enteras => {
      titulo.classList.toggle('sin-partir', enteras);
      return celda.scrollHeight <= celda.clientHeight + 1 && (!enteras || titulo.scrollWidth <= titulo.clientWidth + 1);
    };
    const busca = enteras => {
      let tam = inicial;
      titulo.style.fontSize = tam + 'px';
      while (tam > minimo && !cabe(enteras)) { tam = Math.max(minimo, tam - 1); titulo.style.fontSize = tam + 'px'; }
      return cabe(enteras);
    };
    // Una palabra que no cabe ni con la letra más pequeña (p. ej. «Supercalifragilisticoespialidoso») se parte
    if (!busca(true)) busca(false);
    titulo.classList.remove('sin-partir');
    titulo.style.removeProperty('width');
    medidas.set(clave, titulo.style.fontSize);
  }
  hojas.classList.remove('midiendo');
}

// ---- Enviar los cartones al móvil: un enlace por cartón, para WhatsApp o para copiar ----
let ultimo = null;
function mensaje(a, i, url) {
  return `Tu cartón${a.evento ? ` para «${a.evento}»` : ''} del bingo musical (n.º ${i}): ${url}\nToca cada canción cuando suene para tacharla.`;
}
function pintarEnlaces() {
  if (!ultimo) return;
  const {ed, a, desde, hasta} = ultimo, filas = [];
  for (let i = desde; i <= hasta; i++) {
    const codigo = C.codigo(ed.letra, a.tamano, serie, i), url = enlaceCarton(codigo);
    filas.push(`<li><span><b>Cartón ${i}</b><small>${codigo}</small></span><button type="button" data-copiar="${esc(url)}">Copiar</button><a href="https://wa.me/?text=${encodeURIComponent(mensaje(a, i, url))}" target="_blank" rel="noopener">WhatsApp</a></li>`);
  }
  $('lista-enlaces').innerHTML = filas.join('');
}
async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); }
  catch {
    const t = document.createElement('textarea');
    t.value = texto; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); } finally { t.remove(); }
  }
  $('copiado').textContent = 'Copiado';
  clearTimeout(copiar.espera);
  copiar.espera = setTimeout(() => { $('copiado').textContent = ''; }, 2000);
}
$('ver-enlaces').addEventListener('click', () => {
  const abrir = $('enlaces').hidden;
  $('enlaces').hidden = !abrir;
  $('ver-enlaces').setAttribute('aria-expanded', abrir);
  if (abrir) pintarEnlaces();
});
$('lista-enlaces').addEventListener('click', e => {
  const b = e.target.closest('[data-copiar]');
  if (b) copiar(b.dataset.copiar);
});
$('copiar-todos').addEventListener('click', () => {
  if (!ultimo) return;
  const {ed, a, desde, hasta} = ultimo, lineas = [];
  for (let i = desde; i <= hasta; i++) { const codigo = C.codigo(ed.letra, a.tamano, serie, i); lineas.push(`Cartón ${i} (${codigo}): ${enlaceCarton(codigo)}`); }
  copiar(lineas.join('\n'));
});

let espera;
const pintarPronto = () => { clearTimeout(espera); espera = setTimeout(pintar, 180); };
$('form').addEventListener('input', pintarPronto);
$('form').addEventListener('change', pintarPronto);
$('form').addEventListener('submit', e => e.preventDefault());
$('serie').addEventListener('input', () => {
  const v = $('serie').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z2-9]{3}$/.test(v) && !/[IO]/.test(v)) serie = v;
});
$('serie').addEventListener('blur', () => { $('serie').value = serie; pintarPronto(); });
$('nueva-serie').addEventListener('click', () => {
  if (!confirm('¿Crear una serie nueva? Los cartones que ya imprimiste con la serie ' + serie + ' siguen valiendo; solo cambian los que imprimas a partir de ahora.')) return;
  serie = C.nuevaSerie(); $('inicio').value = 1; pintar();
});
$('logo-file').addEventListener('change', () => {
  const f = $('logo-file').files[0];
  $('logo-file').value = '';
  $('logo-error').textContent = '';
  if (!f) return;
  if (!f.type.startsWith('image/')) { $('logo-error').textContent = 'Elige una imagen (PNG, JPG, WEBP o SVG).'; return; }
  if (f.size > MAX_LOGO) { $('logo-error').textContent = 'La imagen es muy grande. Usa una de menos de 700 KB.'; return; }
  const r = new FileReader();
  r.onload = () => {
    logo = String(r.result);
    try { localStorage.setItem(LOGO, logo); } catch { $('logo-error').textContent = 'El logo se usará ahora, pero no se ha podido guardar para la próxima vez.'; }
    mostrarLogo(); pintar();
  };
  r.onerror = () => { $('logo-error').textContent = 'No se ha podido leer la imagen.'; };
  r.readAsDataURL(f);
});
$('logo-clear').addEventListener('click', () => {
  logo = '';
  try { localStorage.removeItem(LOGO); } catch {}
  mostrarLogo(); pintar();
});
$('imprimir').addEventListener('click', async () => {
  clearTimeout(espera);
  await pintar();
  if (!$('form-error').textContent) window.print();
});

// En el móvil el formulario va encima de las hojas: el botón fijo salta al primer cartón
// y, cuando ya se ven los cartones, vuelve a los ajustes.
let viendoCartones = false;
const irCartones = $('ir-cartones');
new IntersectionObserver(([e]) => {
  viendoCartones = e.isIntersecting;
  irCartones.textContent = viendoCartones ? '↑ Cambiar ajustes' : 'Ver los cartones ↓';
}, {rootMargin: '0px 0px -55% 0px'}).observe(document.querySelector('.preview-area'));
irCartones.addEventListener('click', () => {
  const destino = viendoCartones ? document.querySelector('.panel')
    : $('hojas').querySelector('.sheet.cards') || $('hojas');
  destino.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
});
pintar();
