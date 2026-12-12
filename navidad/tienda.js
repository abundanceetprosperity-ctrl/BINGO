'use strict';
// Datos de contacto y enlaces de pago de la página de venta. Rellénalos y la página los usa sola.
// Mientras estén vacíos, los botones de compra llevan a la demo gratuita.
window.TIENDA = {
  whatsapp: '', // tu número con el prefijo del país, sin «+» ni espacios. Ejemplo: '34600111222'
  email: '',    // ejemplo: 'hola@tubingo.es'
  pagos: {      // enlaces de pago (Stripe Payment Links, PayPal.me…). Vacío: se pide por WhatsApp o email.
    familia: '',
    packfiestas: '',
    fiesta: '',
    empresa: '',
    medida: ''
  }
};
