'use strict';
// Código QR en SVG con qrcode-generator (web/vendor/qrcode.js, licencia MIT): cada fila de módulos
// oscuros es un trazo, así se ve nítido a cualquier tamaño, en pantalla y en papel. Si algo falla,
// devuelve '' y la página sigue sin QR.
window.bingoQR = {
  svg(texto, nivel = 'M') {
    if (!texto || !window.qrcode) return '';
    try {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      const q = qrcode(0, nivel);
      q.addData(texto); q.make();
      const n = q.getModuleCount();
      let d = '';
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n;) {
          if (!q.isDark(r, c)) { c++; continue; }
          let k = c;
          while (k < n && q.isDark(r, k)) k++;
          d += `M${c} ${r}h${k - c}v1h${c - k}z`;
          c = k;
        }
      }
      const etiqueta = String(texto).replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
      return `<svg class="qr" viewBox="-1 -1 ${n + 2} ${n + 2}" role="img" aria-label="Código QR: ${etiqueta}"><rect x="-1" y="-1" width="${n + 2}" height="${n + 2}" fill="#fff"/><path d="${d}" fill="#101725" shape-rendering="crispEdges"/></svg>`;
    } catch { return ''; }
  }
};
