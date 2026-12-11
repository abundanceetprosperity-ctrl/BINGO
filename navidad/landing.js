'use strict';
(function () {
  const t = window.TIENDA || {}, pagos = t.pagos || {};
  const numero = String(t.whatsapp || '').replace(/\D/g, '');
  const email = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t.email || '') ? t.email : '';
  const nombres = {familia: 'Familia', fiesta: 'Fiesta o empresa', medida: 'A medida'};
  const whatsapp = texto => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  const correo = (asunto, texto) => `mailto:${email}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto)}`;
  const externo = (a, url) => { a.href = url; if (/^https?:/.test(url)) { a.target = '_blank'; a.rel = 'noopener'; } };

  // Cuenta atrás hasta Nochebuena (y después, hasta Reyes)
  const hoy = new Date(), y = hoy.getFullYear(), dia = 86400000;
  const inicio = new Date(y, hoy.getMonth(), hoy.getDate());
  const nochebuena = new Date(y, 11, 24), reyes = hoy.getMonth() === 0 ? new Date(y, 0, 6) : new Date(y + 1, 0, 6);
  const cuenta = document.getElementById('cuenta-atras');
  const dias = f => Math.round((f - inicio) / dia);
  if (hoy.getMonth() >= 10 && dias(nochebuena) > 1) cuenta.textContent = `Quedan ${dias(nochebuena)} días para Nochebuena`;
  else if (dias(nochebuena) === 1) cuenta.textContent = '¡Mañana es Nochebuena!';
  else if (dias(nochebuena) === 0) cuenta.textContent = '¡Hoy es Nochebuena!';
  else if (dias(reyes) > 0 && dias(reyes) < 14) cuenta.textContent = `Quedan ${dias(reyes)} días para Reyes`;

  // Botones de compra
  const hayContacto = Boolean(numero || email);
  document.querySelectorAll('[data-plan]').forEach(a => {
    const plan = a.dataset.plan, texto = `Hola, quiero el bingo musical de Navidad (plan ${nombres[plan]}).`;
    if (/^https:\/\//.test(pagos[plan] || '')) externo(a, pagos[plan]);
    else if (numero) externo(a, whatsapp(texto));
    else if (email) a.href = correo(`Bingo de Navidad · plan ${nombres[plan]}`, texto);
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
