'use strict';
// Sala de juegos: cuenta atrás de las fiestas, juego destacado según la fecha,
// filtros por plan y aparición suave de las tarjetas al bajar. Sin este archivo la página funciona igual.
(function () {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const anio = hoy.getFullYear(), mes = hoy.getMonth() + 1, dia = hoy.getDate();
  const enFiestas = mes === 12 || (mes === 1 && dia <= 6);

  // ---- Cuenta atrás: Nochebuena, Nochevieja y Reyes ----
  const cuenta = document.getElementById('cuenta');
  if (cuenta && enFiestas) {
    const fiestas = mes === 12 ? [[anio, 12, 24, 'Nochebuena'], [anio, 12, 31, 'Nochevieja'], [anio + 1, 1, 6, 'Reyes']] : [[anio, 1, 6, 'Reyes']];
    for (const [a, m, d, nombre] of fiestas) {
      const dias = Math.round((new Date(a, m - 1, d) - hoy) / 86400000);
      if (dias < 0) continue;
      cuenta.textContent = dias === 0 ? `¡Hoy es ${nombre}!` : dias === 1 ? `Mañana es ${nombre}` : `Faltan ${dias} días para ${nombre}`;
      cuenta.hidden = false;
      break;
    }
  }

  // ---- Juego destacado según la fecha ----
  const fase = mes === 12 && dia <= 23 ? ['amigo', 'Para estos días']
    : mes === 12 && dia <= 25 ? ['cena', 'Para la cena de Navidad']
    : mes === 12 ? ['campanadas', 'Para Nochevieja']
    : mes === 1 && dia <= 6 ? ['reto', 'Para Reyes']
    : ['amigo', 'Destacado'];
  const cinta = document.getElementById('cinta'), elegido = document.querySelector(`.juego[data-juego="${fase[0]}"]`);
  if (cinta && elegido) {
    const antes = document.querySelector('.juego.destacado');
    if (antes !== elegido) {
      antes?.classList.remove('destacado');
      elegido.classList.add('destacado');
      elegido.querySelector('.juego-arte').append(cinta);
      elegido.querySelector('img')?.removeAttribute('loading');
    }
    cinta.textContent = fase[1];
  }

  // ---- Filtros por plan ----
  const barra = document.getElementById('planes'), aviso = document.getElementById('planes-aviso');
  const juegos = [...document.querySelectorAll('.juego')];
  if (barra) {
    barra.hidden = false;
    barra.addEventListener('click', e => {
      const boton = e.target.closest('button[data-plan]');
      if (!boton) return;
      for (const b of barra.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === boton));
      const plan = boton.dataset.plan;
      let n = 0;
      for (const j of juegos) {
        const vale = plan === 'todos' || j.dataset.planes.split(' ').includes(plan);
        j.hidden = !vale;
        if (vale) { n++; j.classList.remove('oculto'); }
      }
      if (aviso) aviso.textContent = plan === 'todos' ? '' : `${n} ${n === 1 ? 'juego' : 'juegos'} ${boton.dataset.texto}`;
    });
  }

  // ---- Aparecer al bajar (solo lo que todavía no se ve) ----
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver(entradas => {
      for (const e of entradas) if (e.isIntersecting) { e.target.classList.remove('oculto'); io.unobserve(e.target); }
    }, {rootMargin: '0px 0px -6% 0px'});
    for (const el of document.querySelectorAll('.revela')) {
      if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('oculto'); io.observe(el); }
    }
  }
})();
