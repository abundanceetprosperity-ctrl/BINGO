'use strict';
// Datos de contacto y enlaces de pago de la página de venta. Rellénalos y la página los usa sola.
// Mientras estén vacíos, los botones de compra llevan a la demo gratuita.
window.TIENDA = {
  whatsapp: '', // tu número con el prefijo del país, sin «+» ni espacios. Ejemplo: '34600111222'
  email: '',    // ejemplo: 'hola@tubingo.es'
  // Enlaces de pago (Stripe Payment Links). Vacío: se pide por WhatsApp o email.
  // Para que todo vaya solo: al crear cada enlace en Stripe, en «Después del pago», elige
  // «No mostrar la página de confirmación» y redirige a tu web, a «Tu bingo» con el plan:
  //   https://abundanceetprosperity-ctrl.github.io/BINGO/tu-bingo/?plan=familia
  // (cambia «familia» por packfiestas, fiesta o empresa según el enlace). «A medida» se prepara a mano.
  pagos: {
    familia: '',
    packfiestas: '',
    fiesta: '',
    empresa: '',
    medida: ''
  }
};
