'use strict';
// «Tu bingo» (tu-bingo/): la página adonde lleva el pago. Cada enlace de pago de Stripe redirige a
// tu-bingo/?plan=familia (o packfiestas, fiesta, empresa). La primera vez se crea la serie del cliente
// y se añade a la dirección (?plan=familia&s=K7Q&e=navidad): esa dirección es la llave de su bingo y
// vale en cualquier móvil u ordenador. Desde aquí tiene el bingo, el QR para que cada invitado saque su
// cartón en el móvil (y el cartel para imprimirlo) y el generador de cartones de papel en modo cliente.
// Sin servidor: quien tenga el enlace puede usarlo, aunque no haya pagado (ver README).
(function () {
  const $ = id => document.getElementById(id);
  const C = window.bingoCartones;
  const PLANES = window.BINGO_PLANES, VENTA = window.BINGO_EDICIONES_VENTA, EDS = window.BINGO_EDICIONES;
  const GUARDADO = 'bingo-mio', TAMANO = 'bingo-mio:tamano';
  const DESCRIPCION = {navidad: 'Villancicos y éxitos navideños', nochevieja: '50 éxitos para bailar', reyes: 'Canciones infantiles y de películas'};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento: vale el enlace */ } };
  const corto = ed => ed.nombre.replace(/^Edición /, '');
  const esSerie = s => /^[A-Z2-9]{3}$/.test(s || '');
  const esPlan = p => Object.prototype.hasOwnProperty.call(PLANES, p || '');

  // ¿De quién es este bingo? 1) el enlace guardado (con serie); 2) recién pagado (solo el plan): si este
  // navegador ya tiene un bingo de ese plan es el mismo, porque ha vuelto a la página del pago; si no, uno
  // nuevo; 3) sin nada en la dirección: el último bingo abierto en este navegador.
  const q = new URLSearchParams(location.search);
  const planPedido = esPlan(q.get('plan')) ? q.get('plan') : null;
  const antes = leer(GUARDADO);
  const antesValido = antes && esPlan(antes.plan) && esSerie(antes.s);
  let mio = null;
  if (planPedido && esSerie((q.get('s') || '').toUpperCase())) mio = {plan: planPedido, s: q.get('s').toUpperCase(), e: (q.get('e') || '').split(',')};
  else if (planPedido) mio = antesValido && antes.plan === planPedido ? antes : {plan: planPedido, s: C.nuevaSerie(), e: []};
  else if (antesValido) mio = antes;
  if (!mio) { $('sin-bingo').hidden = false; return; }

  const plan = PLANES[mio.plan];
  const todas = plan.ediciones >= VENTA.length;
  mio.e = todas ? [...VENTA] : VENTA.filter(id => (mio.e || []).includes(id)).slice(0, plan.ediciones);
  let tamano = Number(leer(TAMANO));
  if (!plan.tamanos.includes(tamano)) tamano = plan.tamanos.includes(4) ? 4 : plan.tamanos[0];

  function enlace() {
    const u = new URL(location.href);
    u.search = ''; u.hash = '';
    u.searchParams.set('plan', mio.plan);
    u.searchParams.set('s', mio.s);
    if (!todas && mio.e.length) u.searchParams.set('e', mio.e.join(','));
    return u.href;
  }
  function recordar() {
    guardar(GUARDADO, mio);
    const url = enlace();
    history.replaceState(null, '', url);
    $('enlace').value = url;
    $('por-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent('Mi bingo musical: ' + url);
    $('por-email').href = 'mailto:?subject=' + encodeURIComponent('Mi bingo musical') + '&body=' + encodeURIComponent(url + '\n\nGuárdalo: es la llave de tu bingo.');
  }

  async function copiar(texto) {
    try { await navigator.clipboard.writeText(texto); return true; } catch { /* sin permiso: a la antigua */ }
    const t = document.createElement('textarea');
    t.value = texto; t.readOnly = true; t.className = 'fuera';
    document.body.appendChild(t); t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* no se pudo */ }
    t.remove();
    return ok;
  }
  let esperaCopiado;
  $('copiar').addEventListener('click', async () => {
    const ok = await copiar(enlace());
    $('copiado').textContent = ok ? 'Copiado' : 'Mantén pulsado el enlace para copiarlo';
    clearTimeout(esperaCopiado); esperaCopiado = setTimeout(() => { $('copiado').textContent = ''; }, 2500);
  });
  $('enlace').addEventListener('focus', e => e.target.select());

  function hola() {
    const nombres = mio.e.map(id => corto(EDS[id])).join(', ');
    $('plan-nombre').textContent = 'Plan ' + plan.nombre;
    $('plan-nombre').hidden = false;
    $('hola-texto').textContent = `Plan ${plan.nombre}${nombres ? ' · ' + nombres : ''}. Tus invitados sacan su cartón en el móvil con un QR, todos los que haga falta. Y si los quieres en papel, imprimes hasta ${plan.cartones} cartones${plan.ediciones > 1 ? ' de cada edición' : ''}.`;
  }

  // Elegir las ediciones del plan (una vez: después ya no se ofrece cambiarlas)
  const marcadas = new Set();
  function elegir() {
    const falta = mio.e.length < plan.ediciones;
    $('elegir').hidden = !falta;
    if (!falta) return;
    const una = plan.ediciones === 1;
    $('elegir-titulo').textContent = una ? 'Elige tu edición' : `Elige tus ${plan.ediciones} ediciones`;
    $('elegir-texto').textContent = una ? 'Tu plan incluye una edición del bingo. Elígela bien: después no se puede cambiar.'
      : `Tu plan incluye ${plan.ediciones} ediciones del bingo. Elígelas bien: después no se pueden cambiar.`;
    $('opciones').replaceChildren(...VENTA.map(id => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'opcion ' + EDS[id].tema; b.dataset.id = id;
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `<b>${esc(corto(EDS[id]))}</b><small>${esc(DESCRIPCION[id])}</small>`;
      b.addEventListener('click', () => {
        if (marcadas.has(id)) marcadas.delete(id);
        else { if (una) marcadas.clear(); if (marcadas.size < plan.ediciones) marcadas.add(id); }
        for (const o of $('opciones').children) o.setAttribute('aria-pressed', marcadas.has(o.dataset.id));
        $('confirmar').disabled = marcadas.size !== plan.ediciones;
      });
      return b;
    }));
  }
  $('confirmar').addEventListener('click', () => {
    const lista = VENTA.filter(id => marcadas.has(id));
    if (lista.length !== plan.ediciones) return;
    if (!confirm(`Te quedas con: ${lista.map(id => corto(EDS[id])).join(' y ')}. Después no se puede cambiar. ¿Seguimos?`)) return;
    mio.e = lista;
    recordar(); pintar();
    $('ediciones').scrollIntoView({behavior: 'smooth', block: 'start'});
  });

  function pintarTamanos() {
    $('tamano').hidden = !mio.e.length;
    $('tamano-nota').textContent = 'Con 3×3 las partidas son rápidas; con 4×4, la clásica' + (plan.tamanos.includes(5) ? '; con 5×5, más largas.' : '.');
    $('tamanos').replaceChildren(...plan.tamanos.map(t => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = `${t}×${t}`;
      b.setAttribute('aria-pressed', t === tamano);
      b.addEventListener('click', () => { tamano = t; guardar(TAMANO, t); pintarTamanos(); pintarEdiciones(); });
      return b;
    }));
  }

  const enlaceSala = ed => new URL('../carton/?sala=' + C.sala(ed.letra, tamano, mio.s), location.href).href;
  function pintarEdiciones() {
    $('ediciones').replaceChildren(...mio.e.map(id => {
      const ed = EDS[id], sala = enlaceSala(ed);
      const papel = new URL(`../cartones.html?plan=${mio.plan}&edicion=${id}&serie=${mio.s}`, location.href).href;
      const a = document.createElement('article');
      a.className = 'tarjeta edicion ' + ed.tema;
      a.dataset.edicion = id;
      a.innerHTML = `<h2>${esc(ed.nombre)}</h2>
        <ol class="pasos">
          <li><h3>Pon el bingo en la pantalla</h3>
            <p>En el portátil conectado a la tele o a los altavoces. Añade tus MP3 de las 50 canciones de la lista (se quedan guardadas en ese portátil) y pulsa «Empezar». Solo salen las que añadas, así que conviene tenerlas todas.</p>
            <a class="boton" href="../?edicion=${esc(id)}">Abrir el bingo</a></li>
          <li><h3>Tus invitados sacan su cartón en el móvil</h3>
            <p>Cada uno escanea este código con la cámara del móvil y le sale su propio cartón de ${tamano}×${tamano}, distinto al de los demás. Lo tacha tocando cada canción cuando suena.</p>
            <div class="qr-caja">${window.bingoQR.svg(sala, 'M')}</div>
            <div class="botones">
              <button type="button" class="boton" data-pantalla>Mostrar en pantalla grande</button>
              <button type="button" class="boton suave" data-cartel>Imprimir el cartel</button>
              <button type="button" class="boton suave" data-copiar>Copiar el enlace para invitados</button>
            </div>
            <p class="nota">¿Alguien juega a distancia? Envíale ese enlace por WhatsApp y comparte la pantalla del bingo en la videollamada.</p></li>
          <li><h3>¿Mejor en papel?</h3>
            <p>Hasta ${plan.cartones} cartones con el nombre de tu fiesta, en PDF para imprimir en A4. También con letra grande, para quien no ve bien de cerca.</p>
            <a class="boton suave" href="${esc(papel)}">Preparar los cartones de papel</a></li>
        </ol>`;
      a.querySelector('[data-pantalla]').addEventListener('click', () => pantalla(ed, sala));
      a.querySelector('[data-cartel]').addEventListener('click', () => cartel(ed, sala));
      const boton = a.querySelector('[data-copiar]');
      boton.addEventListener('click', async () => {
        const ok = await copiar(sala);
        boton.textContent = ok ? '¡Copiado!' : 'No se ha podido copiar';
        setTimeout(() => { boton.textContent = 'Copiar el enlace para invitados'; }, 2200);
      });
      return a;
    }));
  }

  // QR en grande, para la tele: los invitados lo escanean desde el sofá
  function pantalla(ed, sala) {
    $('pantalla').className = 'pantalla ' + ed.tema;
    $('pantalla-qr').innerHTML = window.bingoQR.svg(sala, 'M');
    $('pantalla-texto').textContent = `${ed.nombre} · Abre la cámara del móvil y apunta al código: te saldrá tu cartón.`;
    $('pantalla').hidden = false;
    $('cerrar-pantalla').focus();
    try { Promise.resolve($('pantalla').requestFullscreen?.()).catch(() => {}); } catch { /* sin pantalla completa */ }
  }
  function cerrarPantalla() {
    $('pantalla').hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  $('cerrar-pantalla').addEventListener('click', cerrarPantalla);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('pantalla').hidden) cerrarPantalla(); });

  // Cartel A4 para la mesa o la puerta: solo se ve al imprimir
  function cartel(ed, sala) {
    $('cartel').className = 'cartel ' + ed.tema;
    $('cartel').innerHTML = `<header><span class="palabra">Canta<span>línea</span></span><small>${esc(ed.disco)}</small></header>
      <h1>Escanea y juega</h1>
      <div class="cartel-qr">${window.bingoQR.svg(sala, 'M')}</div>
      <ol>
        <li>Abre la cámara del móvil y apunta al código.</li>
        <li>Te sale tu cartón: es solo tuyo.</li>
        <li>Toca cada canción cuando suene para tacharla.</li>
        <li>¿Línea o bingo? ¡Grítalo y enseña tu código!</li>
      </ol>`;
    window.print();
  }

  const T = window.TIENDA || {};
  const whatsapp = String(T.whatsapp || '').replace(/\D/g, '');
  if (whatsapp || T.email) {
    const ayuda = `Hola, tengo el bingo musical (plan ${plan.nombre}, serie ${mio.s}) y necesito ayuda.`;
    $('contacto-enlace').href = whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(ayuda)}` : `mailto:${T.email}?subject=${encodeURIComponent('Ayuda con mi bingo')}&body=${encodeURIComponent(ayuda)}`;
    $('contacto-enlace').textContent = whatsapp ? 'Escríbenos por WhatsApp' : 'Escríbenos un email';
    $('contacto').hidden = false;
  }

  function pintar() { hola(); elegir(); pintarTamanos(); pintarEdiciones(); }
  recordar();
  pintar();
  $('mio').hidden = false;
})();
