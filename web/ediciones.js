'use strict';
// Ediciones del bingo. Cada una tiene su catálogo, su aspecto y sus propios datos guardados
// (canciones y partidas), así que cambiar de edición no mezcla nada.
// Se elige con ?edicion=navidad (o nochevieja, reyes) en la dirección; sin ella se abre la clásica.
window.BINGO_EDICIONES = {
  clasica: {
    id: 'clasica', letra: 'C', nombre: 'Edición clásica', catalogo: 'catalog.json', tema: '',
    almacen: 'bingo-musical', lema: 'QUE SUENE LA FIESTA', disco: 'EDICIÓN MUSICAL',
    portada: ['Que empiece', 'la música.'], titulo: 'Cantalínea · Que suene la fiesta'
  },
  navidad: {
    id: 'navidad', letra: 'N', nombre: 'Edición Navidad', catalogo: 'catalogos/navidad.json', tema: 'tema-navidad',
    almacen: 'bingo-musical-navidad', lema: 'QUE SUENE LA NAVIDAD', disco: 'EDICIÓN NAVIDAD',
    portada: ['Que empiece', 'la Navidad.'], titulo: 'Cantalínea · Edición Navidad'
  },
  nochevieja: {
    id: 'nochevieja', letra: 'V', nombre: 'Edición Nochevieja', catalogo: 'catalogos/nochevieja.json', tema: 'tema-nochevieja',
    almacen: 'bingo-musical-nochevieja', lema: 'QUE SUENE EL AÑO NUEVO', disco: 'EDICIÓN NOCHEVIEJA',
    portada: ['Que empiece', 'el año nuevo.'], titulo: 'Cantalínea · Edición Nochevieja'
  },
  reyes: {
    id: 'reyes', letra: 'R', nombre: 'Edición Reyes', catalogo: 'catalogos/reyes.json', tema: 'tema-reyes',
    almacen: 'bingo-musical-reyes', lema: 'QUE SUENE LA MAGIA', disco: 'EDICIÓN REYES',
    portada: ['Que empiece', 'la magia.'], titulo: 'Cantalínea · Edición Reyes'
  }
};
window.bingoEdicion = function (id) {
  const pedido = id || new URLSearchParams(location.search).get('edicion');
  return window.BINGO_EDICIONES[pedido] || window.BINGO_EDICIONES.clasica;
};
window.bingoEdicionPorLetra = letra => Object.values(window.BINGO_EDICIONES).find(e => e.letra === letra) || null;
(function () {
  const tema = window.bingoEdicion().tema;
  if (tema) document.documentElement.classList.add(tema);
})();
