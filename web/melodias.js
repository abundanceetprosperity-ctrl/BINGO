'use strict';
// Melodías tradicionales (de dominio público) para que la demo suene sin añadir audios.
// web/sintetizador.js las convierte en audio en el navegador. Se buscan por el título del
// catálogo, sin acentos ni signos (como norm() en navegador.js), así que sirven en cualquier
// edición que tenga esa canción.
//
// Formato: «notas» va compás a compás, separados por «|». Cada nota es «nombre+octava/pulsos»
// (G4/1.5 = sol de la cuarta octava durante pulso y medio; R = silencio). El primer compás puede
// ser una anacrusa: entonces el último compás completa su duración. «acordes» lleva un acorde
// por compás («-» = sin acorde; «C,G7» reparte el compás entre los dos).
// estilo: marcha (bajo-acorde), vals (bajo-acorde-acorde), seisocho, nana o himno (acordes tenidos).
window.bingoMelodias = {
  "nochedepaz": {
    "tempo": 92, "compas": 3, "estilo": "nana", "repetir": 1,
    "notas": "G4/1.5 A4/.5 G4/1 | E4/3 | G4/1.5 A4/.5 G4/1 | E4/3 | D5/2 D5/1 | B4/3 | C5/2 C5/1 | G4/3 | A4/2 A4/1 | C5/1.5 B4/.5 A4/1 | G4/1.5 A4/.5 G4/1 | E4/3 | A4/2 A4/1 | C5/1.5 B4/.5 A4/1 | G4/1.5 A4/.5 G4/1 | E4/3 | D5/2 D5/1 | F5/1.5 D5/.5 B4/1 | C5/3 | E5/3 | C5/1.5 G4/.5 E4/1 | G4/1.5 F4/.5 D4/1 | C4/3 | R/3",
    "acordes": "C C C C G7 G7 C C F F C C F F C C G7 G7 C C C G7 C C"
  },
  "adestefideles": {
    "tempo": 92, "compas": 4, "estilo": "himno", "repetir": 1,
    "notas": "G4/1 | G4/2 D4/1 G4/1 | A4/2 D4/2 | B4/1 A4/1 B4/1 C5/1 | B4/2 A4/1 G4/1 | G4/2 F#4/1 E4/1 | F#4/1 G4/1 A4/1 B4/1 | F#4/2 E4/1.5 D4/.5 | D4/3 R/1 | D5/2 C5/1 B4/1 | C5/2 B4/2 | A4/1 B4/1 G4/1 A4/1 | F#4/1.5 E4/.5 D4/1 G4/1 | G4/1 F#4/1 G4/1 A4/1 | G4/2 D4/1 B4/1 | B4/1 A4/1 B4/1 C5/1 | B4/2 A4/1 B4/1 | C5/1 B4/1 A4/1 G4/1 | F#4/2 G4/1 C5/1 | B4/2 A4/1.5 G4/.5 | G4/3",
    "acordes": "- G D G,D,G,C G/2,D,G G/2,D,Em D,G,D,G D/2,A7 D G/2,D7,G C,G D,G,C,D D/3,G G,D,G,D G G,D,G,C G/2,D,G C,G,D,Em D/2,G,C G/2,D G"
  },
  "jinglebells": {
    "tempo": 150, "compas": 4, "estilo": "marcha", "repetir": 2,
    "notas": "E4/1 E4/1 E4/2 | E4/1 E4/1 E4/2 | E4/1 G4/1 C4/1.5 D4/.5 | E4/4 | F4/1 F4/1 F4/1.5 F4/.5 | F4/1 E4/1 E4/1 E4/.5 E4/.5 | E4/1 D4/1 D4/1 E4/1 | D4/2 G4/2 | E4/1 E4/1 E4/2 | E4/1 E4/1 E4/2 | E4/1 G4/1 C4/1.5 D4/.5 | E4/4 | F4/1 F4/1 F4/1.5 F4/.5 | F4/1 E4/1 E4/1 E4/.5 E4/.5 | G4/1 G4/1 F4/1 D4/1 | C4/4",
    "acordes": "C C C C F F/1,C D7 G7 C C C C F F/1,C G7 C"
  },
  "wewishyouamerrychristmas": {
    "tempo": 150, "compas": 3, "estilo": "vals", "repetir": 4,
    "notas": "D4/1 | G4/1 G4/.5 A4/.5 G4/.5 F#4/.5 | E4/1 E4/1 E4/1 | A4/1 A4/.5 B4/.5 A4/.5 G4/.5 | F#4/1 D4/1 D4/1 | B4/1 B4/.5 C5/.5 B4/.5 A4/.5 | G4/1 E4/1 D4/.5 D4/.5 | E4/1 A4/1 F#4/1 | G4/2",
    "acordes": "- G C A7 D B7 Em C/1,D G"
  },
  "estrellitadondeestas": {
    "tempo": 104, "compas": 4, "estilo": "marcha", "repetir": 2,
    "notas": "C4/1 C4/1 G4/1 G4/1 | A4/1 A4/1 G4/2 | F4/1 F4/1 E4/1 E4/1 | D4/1 D4/1 C4/2 | G4/1 G4/1 F4/1 F4/1 | E4/1 E4/1 D4/2 | G4/1 G4/1 F4/1 F4/1 | E4/1 E4/1 D4/2 | C4/1 C4/1 G4/1 G4/1 | A4/1 A4/1 G4/2 | F4/1 F4/1 E4/1 E4/1 | D4/1 D4/1 C4/2",
    "acordes": "C F,C F,C G,C C,F C,G C,F C,G C F,C F,C G,C"
  },
  "enlagranjademitio": {
    "tempo": 126, "compas": 4, "estilo": "marcha", "repetir": 3,
    "notas": "G4/1 G4/1 G4/1 D4/1 | E4/1 E4/1 D4/2 | B4/1 B4/1 A4/1 A4/1 | G4/3 D4/1 | G4/1 G4/1 G4/1 D4/1 | E4/1 E4/1 D4/2 | B4/1 B4/1 A4/1 A4/1 | G4/4",
    "acordes": "G C,G G,D G G C,G G,D G"
  },
  "witziwitziarana": {
    "tempo": 120, "compas": 3, "estilo": "seisocho", "repetir": 2,
    "notas": "G3/.5 | C4/1 C4/.5 C4/1 D4/.5 | E4/1.5 E4/1.5 | E4/1 D4/.5 C4/1 D4/.5 | E4/1.5 C4/1.5 | E4/1.5 E4/1 F4/.5 | G4/3 | G4/1 F4/.5 E4/1 F4/.5 | G4/1.5 E4/1.5 | C4/1.5 C4/1 D4/.5 | E4/3 | E4/1 D4/.5 C4/1 D4/.5 | E4/1.5 C4/.5 G3/.5 G3/.5 | C4/1 C4/.5 C4/1 D4/.5 | E4/1.5 E4/1.5 | E4/1 D4/.5 C4/1 D4/.5 | E4/1.5 C4/1",
    "acordes": "- C C C/2.5,G7 C C C G7 C C C C/2.5,G7 C C C C/2.5,G7 C"
  }
};
