'use strict';
// Preguntas de «¿Cuánto me conoces?».
// «yo» es lo que lee quien crea el test; «el» lo que leen sus amigos ({n} es su nombre).
// Las respuestas no llevan persona («Quedarse en casa»), para que sirvan a los dos.
// IMPORTANTE: los enlaces ya compartidos guardan el número de cada pregunta y la posición de
// su respuesta. No cambies el «id» ni el orden de las respuestas de una pregunta que ya existe:
// añade las nuevas al final, con un número nuevo (hasta 255).
window.CONOCES_PREGUNTAS = [
  {"id": 1, "yo": "¿Qué no puede faltar en tu cena de Navidad?", "el": "¿Qué no puede faltar en la cena de Navidad de {n}?", "op": ["Langostinos", "Cordero o cochinillo", "Turrón y polvorones", "Jamón del bueno"]},
  {"id": 2, "yo": "¿Cómo te comes las uvas en Nochevieja?", "el": "¿Cómo se come {n} las uvas en Nochevieja?", "op": ["Todas a tiempo", "Siempre sobran tres", "Peladas y sin pepitas", "Gominolas en vez de uvas"]},
  {"id": 3, "yo": "¿Qué turrón eliges?", "el": "¿Qué turrón elige {n}?", "op": ["Duro, de Alicante", "Blando, de Jijona", "De chocolate", "Ninguno: polvorones"]},
  {"id": 4, "yo": "¿Cuándo abres los regalos?", "el": "¿Cuándo abre {n} los regalos?", "op": ["En Nochebuena", "El día de Navidad", "El día de Reyes", "Nada más verlos"]},
  {"id": 5, "yo": "¿Qué villancico cantas con más ganas?", "el": "¿Qué villancico canta {n} con más ganas?", "op": ["Los peces en el río", "Campana sobre campana", "Noche de paz", "Ninguno: playback total"]},
  {"id": 6, "yo": "En la cena familiar, ¿qué papel te toca?", "el": "En la cena familiar, ¿qué papel le toca a {n}?", "op": ["Quien cocina", "Quien pone la mesa", "Quien cuenta anécdotas", "Quien llega para el postre"]},
  {"id": 7, "yo": "¿Qué regalo te hace más ilusión?", "el": "¿Qué regalo le hace más ilusión a {n}?", "op": ["Un viaje", "Ropa o perfume", "Algo de tecnología", "Algo hecho a mano"]},
  {"id": 8, "yo": "¿Cómo envuelves los regalos?", "el": "¿Cómo envuelve {n} los regalos?", "op": ["Perfectos y con lazo", "Mucho celo y poca maña", "En una bolsa de regalo", "Envueltos en la tienda"]},
  {"id": 9, "yo": "¿Qué plan de domingo prefieres?", "el": "¿Qué plan de domingo prefiere {n}?", "op": ["Sofá, manta y peli", "Comida larga en familia", "Excursión o deporte", "Dormir hasta mediodía"]},
  {"id": 10, "yo": "¿Cuál es tu comida favorita?", "el": "¿Cuál es la comida favorita de {n}?", "op": ["Paella", "Tortilla de patatas", "Pizza o pasta", "Sushi"]},
  {"id": 11, "yo": "¿Qué desayunas casi siempre?", "el": "¿Qué desayuna {n} casi siempre?", "op": ["Café con tostada", "Leche con cacao", "Fruta o yogur", "Nada hasta mediodía"]},
  {"id": 12, "yo": "¿Qué superpoder elegirías?", "el": "¿Qué superpoder elegiría {n}?", "op": ["Volar", "Ser invisible", "Teletransportarse", "Leer la mente"]},
  {"id": 13, "yo": "Si te toca el Gordo de Navidad, ¿qué haces primero?", "el": "Si a {n} le toca el Gordo de Navidad, ¿qué hace primero?", "op": ["Dejar el trabajo", "Dar la vuelta al mundo", "Comprar una casa", "Repartirlo con la familia"]},
  {"id": 14, "yo": "¿Cuál es tu estación del año favorita?", "el": "¿Cuál es la estación del año favorita de {n}?", "op": ["Primavera", "Verano", "Otoño", "Invierno"]},
  {"id": 15, "yo": "¿Qué prefieres para las vacaciones?", "el": "¿Qué prefiere {n} para las vacaciones?", "op": ["Playa", "Montaña", "Una ciudad nueva", "Quedarse en casa"]},
  {"id": 16, "yo": "¿Qué te da más miedo?", "el": "¿Qué le da más miedo a {n}?", "op": ["Las arañas", "Las alturas", "Hablar en público", "Quedarse sin batería"]},
  {"id": 17, "yo": "¿Con qué animal te identificas?", "el": "¿Con qué animal se identifica {n}?", "op": ["Gato", "Perro", "Búho", "Perezoso"]},
  {"id": 18, "yo": "¿Qué te pone de mal humor?", "el": "¿Qué pone de mal humor a {n}?", "op": ["Tener hambre", "Madrugar", "Llegar tarde", "Las interrupciones"]},
  {"id": 19, "yo": "¿A qué hora te vas a dormir en Nochevieja?", "el": "¿A qué hora se va a dormir {n} en Nochevieja?", "op": ["Antes de las uvas", "Justo después de las uvas", "Sobre las tres", "Cuando sale el sol"]},
  {"id": 20, "yo": "¿Qué tipo de película eliges?", "el": "¿Qué tipo de película elige {n}?", "op": ["Comedia", "Terror", "Romántica", "Acción o aventuras"]},
  {"id": 21, "yo": "¿Cómo eres con el móvil?", "el": "¿Cómo es {n} con el móvil?", "op": ["Siempre en la mano", "Siempre perdido por casa", "Siempre sin batería", "Siempre en silencio"]},
  {"id": 22, "yo": "¿Qué haces cuando suena una canción que te encanta?", "el": "¿Qué hace {n} cuando suena una canción que le encanta?", "op": ["Cantarla a pleno pulmón", "Bailar aunque nadie mire", "Subir el volumen", "Seguir el ritmo con el pie"]},
  {"id": 23, "yo": "¿Cuál es tu postre favorito?", "el": "¿Cuál es el postre favorito de {n}?", "op": ["Roscón de Reyes", "Flan o natillas", "Tarta de chocolate", "Helado"]},
  {"id": 24, "yo": "¿Cómo prefieres el roscón?", "el": "¿Cómo prefiere {n} el roscón?", "op": ["Con nata", "Con trufa", "Sin relleno", "Sin roscón, gracias"]},
  {"id": 25, "yo": "Si te sale el haba en el roscón…", "el": "Si a {n} le sale el haba en el roscón…", "op": ["Confesar y pagar el roscón", "Esconderla con disimulo", "Tragársela sin querer", "Echar la culpa a otro"]},
  {"id": 26, "yo": "¿A qué Rey Mago le escribes la carta?", "el": "¿A qué Rey Mago le escribe {n} la carta?", "op": ["Melchor", "Gaspar", "Baltasar", "A Papá Noel, que llega antes"]},
  {"id": 27, "yo": "¿Qué haces con un día libre por sorpresa?", "el": "¿Qué hace {n} con un día libre por sorpresa?", "op": ["Dormir", "Quedar con amigos", "Los recados pendientes", "Una escapada"]},
  {"id": 28, "yo": "¿Cuál sería tu trabajo soñado?", "el": "¿Cuál sería el trabajo soñado de {n}?", "op": ["Viajar por el mundo", "Tener un restaurante", "Algo artístico", "Probar colchones"]},
  {"id": 29, "yo": "¿Qué llevas siempre encima?", "el": "¿Qué lleva {n} siempre encima?", "op": ["Pañuelos", "Algo de comer", "El cargador del móvil", "Nada más que el móvil"]},
  {"id": 30, "yo": "¿Cómo te gusta celebrar tu cumpleaños?", "el": "¿Cómo le gusta celebrar su cumpleaños a {n}?", "op": ["Fiesta por todo lo alto", "Cena tranquila", "Una escapada", "Sin celebrarlo"]},
  {"id": 31, "yo": "En el grupo de WhatsApp de la familia, ¿qué haces?", "el": "En el grupo de WhatsApp de la familia, ¿qué hace {n}?", "op": ["Leerlo todo", "Mandar memes y stickers", "Silenciarlo", "Audios de cinco minutos"]},
  {"id": 32, "yo": "¿Con qué brindas a las doce?", "el": "¿Con qué brinda {n} a las doce?", "op": ["Cava", "Sidra", "Vino", "Refresco o zumo"]},
  {"id": 33, "yo": "¿Cómo eres de puntual?", "el": "¿Cómo es {n} de puntual?", "op": ["Antes de la hora", "Justo a la hora", "Diez minutos tarde", "«Ya voy», desde la ducha"]},
  {"id": 34, "yo": "¿Qué tradición navideña te gusta más?", "el": "¿Qué tradición navideña le gusta más a {n}?", "op": ["Montar el belén o el árbol", "La lotería de Navidad", "La cabalgata de Reyes", "Las comidas en familia"]},
  {"id": 35, "yo": "¿Qué te sale mejor en la cocina?", "el": "¿Qué le sale mejor a {n} en la cocina?", "op": ["La tortilla de patatas", "Los postres", "Los arroces", "Pedir a domicilio"]},
  {"id": 36, "yo": "Jugando a las cartas o al parchís…", "el": "Jugando a las cartas o al parchís, {n} suele…", "op": ["Ganar y celebrarlo", "Perder con deportividad", "Hacer alguna trampilla", "Enfadarse y dejarlo"]},
  {"id": 37, "yo": "¿Qué música te pone a bailar?", "el": "¿Qué música pone a bailar a {n}?", "op": ["Los 80 y los 90", "Reguetón", "Pop español", "Rumba o flamenquito"]},
  {"id": 38, "yo": "¿Qué es lo que menos te gusta de la Navidad?", "el": "¿Qué es lo que menos le gusta a {n} de la Navidad?", "op": ["Las compras y las colas", "Los kilos de más", "Recoger después de la cena", "Que se acabe"]},
  {"id": 39, "yo": "¿Cuál es tu mayor manía?", "el": "¿Cuál es la mayor manía de {n}?", "op": ["Todo en su sitio", "Mirar dos veces si la puerta está cerrada", "Comer siempre lo mismo", "El volumen en número par"]},
  {"id": 40, "yo": "¿Qué haces en una boda cuando empieza la música?", "el": "¿Qué hace {n} en una boda cuando empieza la música?", "op": ["Abrir la pista", "Bailar solo las lentas", "Quedarse en la barra", "Grabarlo todo con el móvil"]}
];
