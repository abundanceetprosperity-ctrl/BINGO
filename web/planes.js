'use strict';
// Planes de la página de venta (navidad/). «Tu bingo» (tu-bingo/), adonde lleva el pago, y el generador
// en modo cliente (cartones.html?plan=…) miran aquí qué incluye cada compra. Si cambias un plan en
// navidad/index.html, cámbialo también aquí. «A medida» no está: se prepara a mano.
window.BINGO_PLANES = {
  familia: {nombre: 'Familia', ediciones: 1, cartones: 30, tamanos: [3, 4], logo: false, diplomas: false},
  packfiestas: {nombre: 'Pack Fiestas', ediciones: 3, cartones: 30, tamanos: [3, 4], logo: false, diplomas: true},
  fiesta: {nombre: 'Fiesta o empresa', ediciones: 1, cartones: 100, tamanos: [3, 4, 5], logo: true, diplomas: false},
  empresa: {nombre: 'Pack Empresa completo', ediciones: 2, cartones: 100, tamanos: [3, 4, 5], logo: true, diplomas: true}
};
// Ediciones que se venden (la clásica no)
window.BINGO_EDICIONES_VENTA = ['navidad', 'nochevieja', 'reyes'];
