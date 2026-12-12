'use strict';
(function () {
  const t = window.TIENDA || {}, pagos = t.pagos || {};
  const numero = String(t.whatsapp || '').replace(/\D/g, '');
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.email || '') ? t.email : '';
  const nombres = {familia: 'Familia', packfiestas: 'Pack Fiestas', fiesta: 'Fiesta o empresa', empresa: 'Pack Empresa completo', medida: 'A medida'};
  const whatsapp = texto => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  const correo = (asunto, texto) => `mailto:${email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
  const externo = (a, url) => { a.href = url; if (/^https?:/.test(url)) { a.target = '_blank'; a.rel = 'noopener'; } };

  // Cuenta atrás hasta la próxima fiesta: Nochebuena, Nochevieja y Reyes
  const hoy = new Date(), y = hoy.getFullYear(), dia = 86400000;
  const inicio = new Date(y, hoy.getMonth(), hoy.getDate());
  const dias = f => Math.round((f - inicio) / dia);
  const fiestas = hoy.getMonth() === 0 ? [['Reyes', new Date(y, 0, 6)]] : [['Nochebuena', new Date(y, 11, 24)], ['Nochevieja', new Date(y, 11, 31)]];
  const proxima = hoy.getMonth() >= 10 || hoy.getMonth() === 0 ? fiestas.find(([, f]) => dias(f) >= 0) : null;
  const cuenta = document.getElementById('cuenta-atras');
  if (proxima) {
    const [nombre, fecha] = proxima, n = dias(fecha);
    cuenta.textContent = n === 0 ? `¡Hoy es ${nombre}!` : n === 1 ? `¡Mañana es ${nombre}!` : `Quedan ${n} días para ${nombre}`;
  }

  // Botones de compra
  const hayContacto = Boolean(numero || email);
  document.querySelectorAll('[data-plan]').forEach(a => {
    const plan = a.dataset.plan, texto = `Hola, quiero el bingo musical (${nombres[plan]}).`;
    if (/^https:\/\//.test(pagos[plan] || '')) externo(a, pagos[plan]);
    else if (numero) externo(a, whatsapp(texto));
    else if (email) a.href = correo(`Bingo musical · ${nombres[plan]}`, texto);
    else if (!pagos[plan]) { a.href = '../?edicion=navidad'; a.textContent = 'Probar la demo gratis'; }
  });
  if (numero) {
    const w = document.getElementById('contacto-whatsapp');
    externo(w, whatsapp('Hola, quiero información sobre el bingo musical de Navidad.')); w.hidden = false;
  }
  if (email) {
    const e = document.getElementById('contacto-email');
    e.href = correo('Bingo musical de Navidad', 'Hola, quiero información sobre el bingo musical de Navidad.'); e.hidden = false;
  }
  if (!hayContacto) document.documentElement.classList.add('sin-contacto');
})();

// Portada en 3D: la tele con el bingo, los cartones y las luces. Solo se carga si el navegador
// tiene WebGL 2 y no pide ahorrar datos; si no, se queda la foto de la misma escena.
(function () {
  const caja = document.querySelector('[data-escena]');
  if (!caja || navigator.connection?.saveData) return;
  try {
    const prueba = document.createElement('canvas').getContext('webgl2');
    if (!prueba) return;
    prueba.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { return; }
  const empezar = () => import('./escena.js').then(m => m.iniciar(caja)).catch(() => {});
  const cuandoPueda = () => ('requestIdleCallback' in window ? requestIdleCallback(empezar, {timeout: 2000}) : setTimeout(empezar, 400));
  if (document.readyState === 'complete') cuandoPueda(); else addEventListener('load', cuandoPueda, {once: true});
})();
