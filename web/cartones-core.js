'use strict';
// Cartones con código. Cada cartón se calcula a partir de su código (edición, tamaño, serie y
// número), así que el bingo puede comprobarlo sin haber guardado nada: basta con escribir el
// código impreso en el cartón. Formato: N4K7Q-12 → edición N, 4×4, serie K7Q, cartón 12.
// Los cartones impresos van del 1 al 300. Los que cada invitado saca en su móvil con el QR de la
// sala (carton/?sala=N4K7Q) van del 10000 en adelante: la web los reparte en orden (api/carton.php),
// así que dos invitados nunca sacan el mismo número. Solo si el móvil no puede preguntarlo, sortea
// uno entre el 50000 y el 99999, lejos de los repartidos.
// Ningún cartón se repite: dentro de una serie no hay dos con las mismas canciones (ver numeros).
(function () {
  const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin I, O, 0 ni 1 para no confundirlos
  const TAMANOS = {3: 9, 4: 16, 5: 24}; // 5×5 lleva una casilla libre en el centro
  const MAX_CARTONES = 300;
  const MOVIL = {desde: 10000, azar: 50000, hasta: 99999};

  function hash(texto) { // FNV-1a de 32 bits
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function aleatorio(semilla) { // mulberry32: rápido y siempre igual para la misma semilla
    let a = semilla >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sorteo(letra, tamano, serie, indice, total, intento) {
    const cuantas = TAMANOS[tamano];
    const rnd = aleatorio(hash(`${letra}|${tamano}|${serie}|${indice}` + (intento ? `|${intento}` : '')));
    const bolsa = Array.from({length: total}, (_, i) => i + 1);
    for (let i = 0; i < cuantas; i++) {
      const j = i + Math.floor(rnd() * (total - i));
      [bolsa[i], bolsa[j]] = [bolsa[j], bolsa[i]];
    }
    return bolsa.slice(0, cuantas);
  }
  const valido = i => Number.isInteger(i) && (i >= 1 && i <= MAX_CARTONES || i >= MOVIL.desde && i <= MOVIL.hasta);
  const siguiente = i => i === MAX_CARTONES ? MOVIL.desde : i + 1;
  // Los cartones de cada serie se calculan en fila (del 1 al 300 y luego del 10000 en adelante) y cada
  // uno se compara con todos los anteriores: si saliera con las mismas canciones que otro, aunque fuera
  // en otro orden, se vuelve a sortear. Así ningún cartón se repite, y cada código sigue dando
  // siempre el mismo cartón (al imprimirlo, en el móvil y al comprobarlo en el bingo).
  const series = new Map();
  function unico(letra, tamano, serie, indice, total) {
    const clave = `${letra}|${tamano}|${serie}|${total}`;
    let s = series.get(clave);
    if (!s || indice < s.proximo && !s.hechos.has(indice)) {
      s = {vistos: new Set(), hechos: new Map(), proximo: 1};
      series.set(clave, s);
    }
    // La firma de un cartón es la misma para las mismas canciones en cualquier orden: con hasta
    // 52 canciones, un número con un bit por canción; con más, la lista ordenada.
    const firmaDe = total <= 52 ? nums => nums.reduce((f, n) => f + 2 ** (n - 1), 0)
      : nums => nums.slice().sort((a, b) => a - b).join(',');
    while (!s.hechos.has(indice)) {
      const i = s.proximo;
      let nums, firma;
      for (let intento = 0; ; intento++) {
        nums = sorteo(letra, tamano, serie, i, total, intento);
        firma = firmaDe(nums);
        if (!s.vistos.has(firma) || intento >= 100) break;
      }
      s.vistos.add(firma);
      if (i <= MAX_CARTONES || i === indice) s.hechos.set(i, nums); // de los del móvil, solo el pedido
      s.proximo = siguiente(i);
    }
    return s.hechos.get(indice).slice();
  }
  // Devuelve los números del cartón fila a fila. 0 es la casilla libre.
  function numeros(letra, tamano, serie, indice, total) {
    const cuantas = TAMANOS[tamano];
    if (!cuantas || total < cuantas) throw new Error('Tamaño de cartón no válido.');
    const elegidos = valido(indice) ? unico(letra, tamano, serie, indice, total) : sorteo(letra, tamano, serie, indice, total, 0);
    if (tamano === 5) elegidos.splice(12, 0, 0);
    return elegidos;
  }
  const codigo = (letra, tamano, serie, indice) => `${letra}${tamano}${serie}-${indice}`;
  function leerCodigo(texto) {
    const limpio = String(texto || '').toUpperCase().replace(/[\s_.·]/g, '');
    const m = limpio.match(/^([A-Z])([345])([A-Z2-9]{3})-?(\d{1,5})$/);
    if (!m) return null;
    const indice = Number(m[4]);
    if (!(indice >= 1 && indice <= MAX_CARTONES || indice >= MOVIL.desde && indice <= MOVIL.hasta)) return null;
    return {letra: m[1], tamano: Number(m[2]), serie: m[3], indice};
  }
  // El QR de la sala lleva la edición, el tamaño y la serie, sin número de cartón: N4K7Q
  const sala = (letra, tamano, serie) => `${letra}${tamano}${serie}`;
  function leerSala(texto) {
    const m = String(texto || '').toUpperCase().replace(/[\s_.·-]/g, '').match(/^([A-Z])([345])([A-Z2-9]{3})$/);
    return m ? {letra: m[1], tamano: Number(m[2]), serie: m[3]} : null;
  }
  // Solo si no se puede preguntar a la web: del 50000 al 99999, lejos de los que reparte en orden
  function numeroMovil() {
    const x = crypto.getRandomValues(new Uint32Array(1))[0];
    return MOVIL.azar + x % (MOVIL.hasta - MOVIL.azar + 1);
  }
  function nuevaSerie() {
    const b = crypto.getRandomValues(new Uint8Array(3));
    return Array.from(b, x => ALFABETO[x % ALFABETO.length]).join('');
  }
  // Líneas completas (filas, columnas y diagonales) con lo que ya ha sonado.
  function lineas(nums, tamano, sonado) {
    const ok = i => nums[i] === 0 || sonado.has(nums[i]);
    const todas = [];
    for (let f = 0; f < tamano; f++) todas.push({nombre: `fila ${f + 1}`, celdas: Array.from({length: tamano}, (_, c) => f * tamano + c)});
    for (let c = 0; c < tamano; c++) todas.push({nombre: `columna ${c + 1}`, celdas: Array.from({length: tamano}, (_, f) => f * tamano + c)});
    todas.push({nombre: 'diagonal', celdas: Array.from({length: tamano}, (_, i) => i * tamano + i)});
    todas.push({nombre: 'diagonal', celdas: Array.from({length: tamano}, (_, i) => i * tamano + tamano - 1 - i)});
    return todas.filter(l => l.celdas.every(ok));
  }
  window.bingoCartones = {numeros, codigo, leerCodigo, nuevaSerie, lineas, sala, leerSala, numeroMovil, TAMANOS, MAX_CARTONES, MOVIL};
})();
