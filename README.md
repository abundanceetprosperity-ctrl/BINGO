# Cantalínea · El bingo musical

Reproductor de bingo musical en español. Sortea canciones sin repetir, registra las que empiezan a reproducirse y comprueba las canciones de un cartón ganador.

**Marca: «Cantalínea», el bingo musical.** Es el nombre del bingo y de toda la web; los juegos gratis van dentro, como regalo. Sale en el logo de la página de venta (`navidad/`) y de los juegos (`juegos/`), con «BINGO MUSICAL» debajo, en la pantalla del bingo, en el cartón del móvil, en «Tu bingo», en el cartel del QR, en los cartones impresos y en el generador, además de en los títulos de las pestañas y en `og:site_name`. Los gritos del juego («¡LÍNEA!», «¡BINGO!») no cambian. La web está en **`https://cantalinea.es`** (dominio y alojamiento en Hostinger); ver «Publicar en cantalinea.es». Las direcciones de los QR de los cartones (`WEB_PUBLICA` en `web/cartones.js`), las de `og:image` y la de `navidad/tienda.js` ya apuntan allí.

## Qué incluye

- Catálogo de 50 canciones, con los números y el orden de la lista del presentador.
- Reproducción aleatoria, pausa, avance, volumen y siguiente canción automática opcional.
- Historial lateral con título, artista, número del catálogo, turno y hora.
- Comprobación de cartones por números o por selección de títulos.
- Importación de los audios que falten, conservando el archivo original.
- Guardado de la partida, exportación del registro y archivo de partidas anteriores.

Los audios y las partidas se guardan en el ordenador. Este repositorio contiene el programa y los títulos del catálogo; no incluye canciones ni registros personales.

## Publicar en cantalinea.es (Hostinger)

La web de `cantalinea.es` es la rama `bingo` de este repositorio, copiada en la carpeta `public_html` del alojamiento con la herramienta **Git** de Hostinger. No hace falta dar contraseñas a nadie: el repositorio es público y Hostinger lo descarga solo.

0. Si el dominio sale como «aparcado» (Parked Domain), primero crea el sitio: en hPanel, **Sitios web → Añadir sitio web → Sitio web con PHP/HTML personalizado** (vacío, sin WordPress ni creador de webs, que no admiten Git) y elige `cantalinea.es`.
1. En hPanel, entra en **Sitios web → cantalinea.es → Administrador de archivos** y deja vacía la carpeta `public_html` (Hostinger pone ahí una página de bienvenida, `default.php`). Git solo instala en una carpeta vacía.
2. En **Avanzado → Git** (o buscando «Git» con la lupa del menú), según lo que muestre el panel. Así se hizo la primera vez: **Conéctate con GitHub**, con acceso solo al repositorio `BINGO`, rama `bingo`, destino `public_html`.
   - **Conectar con GitHub:** autoriza solo el repositorio `BINGO`, elige la rama `bingo` y deja la carpeta en `public_html`. La implementación automática viene activada: cada vez que se sube algo a la rama `bingo`, Hostinger lo publica.
   - **Formulario «Crear un nuevo repositorio»:** dirección `https://github.com/abundanceetprosperity-ctrl/BINGO.git`, rama `bingo` y la carpeta de instalación vacía (así va a `public_html`). Pulsa **Crear** y después **Implementar** (Deploy).
3. Solo con el formulario: para que cada cambio se publique solo, pulsa **Implementación automática** y copia la dirección del webhook. En GitHub, en el repositorio, entra en **Settings → Webhooks → Add webhook**, pega esa dirección en «Payload URL» y guarda.
4. En **Seguridad → SSL**, comprueba que el certificado de `cantalinea.es` está activo y activa **Forzar HTTPS**.

`.htaccess` (solo lo lee Hostinger) hace que la portada abra la página de venta y que no se sirvan el historial de git, el programa de escritorio, las pruebas ni los archivos de trabajo (`.py`, `.md`, `.txt`, `assets/`, `fuentes/`…), que están en el repositorio pero no son parte de la web.

## Versión web (GitHub Pages)

La rama `bingo` incluye una versión que funciona en el navegador, sin instalar nada: `index.html` en la raíz del repositorio. Se publica en `https://cantalinea.es/` (Hostinger) y, como copia, en `https://abundanceetprosperity-ctrl.github.io/BINGO/` mientras GitHub Pages use esa rama. En `cantalinea.es`, la portada sin nada detrás abre la página de venta; el bingo se abre con `?edicion=` (`clasica`, `navidad`, `nochevieja` o `reyes`).

- Pulsa **Añadir canciones** y elige tus audios, o **Añadir una carpeta** para añadirlos todos a la vez. Los archivos que empiezan por su número del PDF (`05 - Uptown Funk.mp3`) se asignan solos; para los demás, el reproductor pregunta qué canción es.
- **Melodías incluidas:** en las ediciones de Navidad y Reyes, las canciones tradicionales de dominio público (Noche de paz, Adeste fideles, Jingle Bells, We Wish You a Merry Christmas, Los peces en el río, Hacia Belén va una burra, Fum, fum, fum, Riu riu chiu, Estrellita, En la granja de mi tío, Mambrú se fue a la guerra y Witzi witzi araña) suenan como caja de música sin añadir audios, para probar el bingo nada más abrirlo. Las notas, sacadas de partituras de dominio público, están en `web/melodias.js` (un compás puede llevar su propia medida, como `[3]`, si la canción cambia de compás) y `web/sintetizador.js` las convierte en audio en el propio navegador. Si se añade el audio de una de ellas, suena ese. Se pueden desactivar en la biblioteca.
- Las canciones se guardan solo en ese navegador y en ese dispositivo (IndexedDB). No se suben a internet ni al repositorio. En otro navegador u otro dispositivo hay que añadirlas de nuevo, y también si se borran los datos del sitio. Si Chrome pregunta si quieres «subir» los archivos de una carpeta, acepta: solo los lee el navegador.
- Safari borra los datos de un sitio si pasan unas semanas sin abrirlo. En iPhone o iPad, usa **Compartir → Añadir a pantalla de inicio** para conservarlos, y ten los audios a mano por si hay que añadirlos otra vez.
- Abrir la página necesita internet. Una vez abierta, el sorteo y la música funcionan con las canciones guardadas.
- La partida, el registro y las partidas archivadas se guardan en el navegador (localStorage). **Guardar registro** descarga el listado igual que la versión de escritorio.
- **Tablero y modo TV:** el panel de la derecha muestra un tablero con las 50 canciones que se encienden a medida que suenan; al revelar cada canción, su número sale volando del disco a su casilla. **Modo TV** pone el bingo a pantalla completa con el disco, el título y el tablero en grande para proyectarlo. Atajos de teclado: Espacio sortea la siguiente, P pausa, B abre «Comprobar cartón» y F entra o sale del modo TV.
- Es un espectáculo: cada sorteo hace girar los números en el disco antes de revelar la canción, el disco gira con su brazo apoyado mientras suena, un anillo de barras sigue la música y, cuando un cartón tiene bingo, hay confeti, sello y fanfarria. Si el sistema tiene activado «reducir movimiento», las animaciones se desactivan.
- El sorteo, la siguiente automática y la comprobación de cartones funcionan igual. **Quitar** permite cambiar un audio asignado por error. Los archivos ocultos y los `._nombre` que macOS deja en las memorias USB se ignoran.

### Ediciones de fiestas, cartones con código y página de venta

- **Edición Navidad:** `https://cantalinea.es/?edicion=navidad`. Tiene su propia lista de 50 canciones (`catalogos/navidad.json`: villancicos y éxitos navideños), aspecto rojo y dorado, nieve, y campanas de «Jingle Bells» al cantar línea o bingo. Guarda canciones y partidas aparte de la edición clásica. Las ediciones se definen en `web/ediciones.js`.
- **Ediciones Nochevieja y Reyes:** `?edicion=nochevieja` (éxitos de fiesta, negro y dorado, burbujas de cava y campanadas; códigos con V) y `?edicion=reyes` (canciones infantiles y de películas, azul real y oro, cielo estrellado y fanfarria; códigos con R). Sus listas están en `catalogos/nochevieja.json` y `catalogos/reyes.json`. El selector de la barra inferior cambia de edición; cada una guarda sus canciones y su partida aparte.
- **Cartones con código:** cada cartón impreso lleva un código como `N4K7Q-12` (edición N, 4×4, serie K7Q, cartón 12). En **¡Bingo! Comprobar cartón**, escribe el código: el bingo reconstruye el cartón y marca si tiene línea (fila, columna o diagonal) o bingo. Los cartones se calculan a partir del código (`web/cartones-core.js`), así que no hace falta guardar nada.
- **Cartón en el móvil:** `carton/?c=N4K7Q-12` abre ese cartón en el móvil, con las mismas canciones y en el mismo orden que el impreso. El jugador tacha **a mano**, tocando cada canción cuando suena (no se marca solo); lo tachado se queda guardado en su móvil. Si completa una fila, columna o diagonal, el móvil le recuerda que grite «¡LÍNEA!» o «¡BINGO!» y enseñe el código, que el presentador comprueba como siempre. Tiene dos vistas, con el botón «Cartón / Lista»: la cuadrícula, como el papel, y una **lista con letra grande**, fila por fila, con un minimapa del cartón arriba. En el móvil, los cartones de 4×4 y 5×5 se abren en lista y los de 3×3 en cuadrícula; cada móvil recuerda la vista que elige el jugador para cada tamaño. En la lista, los botones «Tamaño de la letra» la ponen normal (21 px), grande (26 px) o muy grande (31 px), pensado para quien no ve bien de cerca; en la cuadrícula del 4×4 y del 5×5 hay un botón «Ver las canciones con letra grande» que abre la lista. Sin código (o con uno mal escrito), la página pide que lo escriba. Con el **QR de la sala** (`carton/?sala=N4K7Q`: edición, tamaño y serie, sin número) a cada móvil le toca su propio cartón, con un número de 5 cifras al azar (del 10000 al 99999, para no coincidir con los impresos, del 1 al 300); se queda guardado en ese móvil, así que al volver a escanear sale el mismo. Sin servidor no se puede garantizar que dos invitados no saquen el mismo, pero es muy raro: con 30 invitados, una vez de cada 200 fiestas. El bingo comprueba estos códigos igual que los impresos. El código también vale detrás de `#` (`carton/#N4K7Q-12`). Los enlaces del generador apuntan a `https://cantalinea.es/` si el generador se abre desde el propio ordenador; si cambias de dominio, cambia `WEB_PUBLICA` en `web/cartones.js`.
- **Generador de cartones:** `cartones.html` (`https://cantalinea.es/cartones.html`). Elige edición, nombre del evento, logo, tamaño (3×3, 4×4 o 5×5), cuántos cartones y desde qué número, y pulsa **Imprimir o guardar en PDF** (A4, dos cartones por hoja). Con **Letra grande** sale un cartón por hoja y los títulos casi al doble de tamaño (22 pt en el 4×4, 16 pt en el 5×5 y 32 pt en el 3×3), para personas mayores o con poca vista; si un título no cabe, solo ese se hace un poco más pequeño, sin partir las palabras. Añade, si quieres, la hoja del presentador y la hoja «Cómo se juega», o la marca de agua «MUESTRA» para fotos y anuncios. En «Código QR en cada cartón» eliges qué abre el QR: **el cartón en el móvil** (lo normal), tu página de venta o nada. En «Para vender más»: el enlace de tu página de venta, un **cupón** para el próximo bingo en la hoja del presentador y **diplomas** para los ganadores (Bingo de oro, Línea ganadora, Mejor voz y Casi lo canto). El QR se genera en el navegador con `web/vendor/qrcode.js` (qrcode-generator de Kazuhiko Arase, licencia MIT). Guarda la serie de cada cliente: con la misma serie salen los mismos cartones. Con **Enviar los cartones al móvil** sale un enlace por cartón, con botón de WhatsApp y de copiar, para jugar sin imprimir o por videollamada. Es la herramienta del vendedor: ninguna página pública la enlaza (la sala de juegos manda a la página de venta) y lleva `noindex` para que no salga en buscadores.
- **Página de venta:** `navidad/` (`https://cantalinea.es/navidad/`). Antes de anunciarla, rellena `navidad/tienda.js` con tu WhatsApp, tu email y, si los tienes, los enlaces de pago de cada plan (Familia, Pack Fiestas, Fiesta o empresa, Pack Empresa completo y A medida). Mientras esté vacío, los botones de compra llevan a la demo. Revisa también los precios y los compromisos de entrega de `navidad/index.html`.
- **Venta automática («Tu bingo»):** `tu-bingo/`. Al crear cada enlace de pago en Stripe, en «Después del pago» elige «No mostrar la página de confirmación» y redirige a `https://cantalinea.es/tu-bingo/?plan=familia` (o `packfiestas`, `fiesta`, `empresa`). Al pagar, el cliente llega a su página: la primera vez se crea su serie y la dirección pasa a ser su enlace personal (`tu-bingo/?plan=familia&s=K7Q&e=navidad`), que puede guardar, copiar o enviarse por WhatsApp o email y abrir en cualquier aparato. Elige su edición (o sus dos, en el Pack Empresa; el Pack Fiestas trae las tres) y, para cada una, tiene el botón del bingo, el **QR de la sala** (en pantalla grande para la tele o en un cartel A4 para imprimir), el enlace para invitados a distancia y sus cartones de papel en el generador en **modo cliente** (`cartones.html?plan=…&edicion=…&serie=…`), que solo deja lo que incluye su plan (cartones, tamaños, logo y diplomas, definidos en `web/planes.js`) y guarda sus ajustes aparte de los tuyos. Tú no envías nada. Sin servidor no se puede comprobar el pago: quien tenga el enlace de «Tu bingo» o el del generador puede usarlo sin pagar. Para evitarlo hace falta un servidor que reciba el aviso de pago de Stripe y cree un enlace por compra. Si cambias un plan en `navidad/index.html`, cámbialo también en `web/planes.js`.
- **Portada en 3D:** la página de venta abre con una escena 3D (la tele con el bingo, cartones reales con fichas, un disco, bolas y luces) dibujada en el navegador con three.js (licencia MIT). Se carga después de la página, solo si el navegador tiene WebGL 2 y no pide ahorrar datos; se para cuando no se ve y, en equipos lentos, baja la calidad o se queda quieta. Si no se puede, se ve la foto `navidad/img/escena.jpg` de la misma escena. El código está en `fuentes/escena-navidad.js` y se compila en `navidad/escena.js` con `npm install` y `npm run escena` (Node solo hace falta para esto). Los cartones de la escena (`carton-a.jpg`, `carton-b.jpg`, `carton-c.jpg`) son cartones reales del generador que solo llevan villancicos tradicionales.
- **Fotos de los juegos:** las imágenes de `juegos/img/` (amigo, cena, quien, reto, intro, conoces, campanadas) salen de un estudio 3D hecho también con three.js: `fuentes/estudio-juegos.js` monta cada escena (mesa de terciopelo o de nogal, luces de árbol desenfocadas, reflejos y profundidad de campo) y `fuentes/fotos-juegos.js` las fotografía a 2400×1500 y las guarda a 1200×750. Para rehacerlas: `npm install`, `npm i -D playwright`, `npx playwright install chromium`, `npm run estudio` y `npm run fotos-juegos` (o solo una: `node fuentes/fotos-juegos.js reto`). Todo el texto y los dibujos de las escenas se generan ahí mismo, sin fotos ni modelos de terceros.

### Sala de juegos

- **Sala de juegos:** `juegos/` (`https://cantalinea.es/juegos/`). Reúne los siete juegos gratis, el bingo musical y los cartones personalizados. Arriba, una guirnalda de luces, la cuenta atrás para Nochebuena, Nochevieja o Reyes y un collage de los juegos. Cada juego tiene su tarjeta con una foto 3D de objetos reales sobre la mesa (`juegos/img/`: el sobre de Lucía con los regalos, el cartón de la cena con la vela y la copa, la ruleta, el vinilo con el cronómetro, el móvil con el turrón, el despertador con las uvas…); los filtros («En la mesa», «En la tele», «Por WhatsApp», «Con niños», «Con amigos») muestran solo los que encajan con el plan, y el juego destacado cambia con la fecha: el amigo invisible hasta el 23 de diciembre, el Bingo de la cena el 24 y 25, las campanadas hasta Nochevieja y Verdad o reto hasta Reyes. La lógica está en `juegos/sala.js` y el aspecto en `juegos/sala.css`; sin JavaScript se ven todos los juegos y el amigo invisible destacado. El bingo la enlaza con «Más juegos» (arriba en el ordenador, abajo en el móvil) y la página de venta, con «Juegos gratis».
- **¿Cuánto me conoces?:** `juegos/conoces/`. Gratis, para atraer visitas. Quien crea el test escribe su nombre y contesta 10 preguntas sobre sí (puede cambiar las que no le gusten). Después envía el enlace por WhatsApp o pasa el móvil. Cada amigo pone su nombre, adivina las respuestas, ve su nota y entra en un ranking. El resultado invita a mandar la nota por WhatsApp, a crear un test propio y a ver el bingo de Navidad. No hay servidor: las respuestas viajan dentro del enlace (`#t=…`), un poco disfrazadas, y el ranking se guarda en el dispositivo donde se juega.
- **Preguntas:** `juegos/conoces/preguntas.js`. Cada pregunta tiene un número, el texto para quien crea el test (`yo`), el texto para sus amigos (`el`, con `{n}` en lugar del nombre) y cuatro respuestas. Los enlaces ya enviados guardan el número de cada pregunta y la posición de su respuesta: no cambies ni el número ni el orden de las respuestas de una pregunta que ya existe. Las nuevas van al final, con un número nuevo.
- **Bingo de la cena:** `juegos/cena/`. Cada uno abre en su móvil un cartón de 4×4 con frases típicas de la cena («¿Y los novios?», alguien se duerme en el sofá…) y las toca cuando pasan. Avisa de línea (fila, columna o diagonal) y de bingo, y el cartón se guarda en el móvil. Se pueden añadir hasta 12 frases de la familia: viajan en el enlace de invitación (`#f=…`) y cada cartón lleva hasta 5. También imprime cartones distintos, dos por folio A4. Las frases están en `juegos/cena/frases.js`.
- **¿Quién es más probable que…?:** `juegos/quien/`. Sale una frase y todos señalan a la vez (con cuenta atrás) o votan en secreto pasando el móvil. Ranking y momentos al final. Frases en `juegos/quien/frases.js`.
- **Verdad o reto:** `juegos/reto/`. Una ruleta con los nombres elige a quién le toca; esa persona elige verdad, reto o que decida la suerte. Nivel familiar o atrevido. Cartas en `juegos/reto/cartas.js`.
- **Adivina la intro:** `juegos/intro/`. Suena el principio de una canción y los equipos compiten: 3 puntos si la aciertan con 5 segundos, 2 con 10 y 1 con 15. Usa las canciones que el bingo ya guardó en ese navegador (cada edición por separado). Si no hay, se pueden elegir archivos solo para esa partida.
- **Sorteo del amigo invisible:** `juegos/amigo/`. Quien organiza escribe de 3 a 40 nombres, marca las parejas que no pueden tocarse entre sí y, si quiere, el presupuesto y el día del intercambio. Después envía a cada persona su enlace por WhatsApp (o lo copia), o pasa el móvil para que cada uno vea el suyo. Nadie ve las parejas, ni siquiera quien organiza: cada enlace lleva solo a quién le regala esa persona, un poco disfrazado (`#a=…`). Quien recibe el enlace abre su sobre y no se guarda nada en su móvil.
- **Campanadas para los peques:** `juegos/campanadas/`. Para poner en la tele: se elige la hora (o «ahora mismo»), lo que se come (uvas, gominolas, fresas o palomitas) y el ritmo (cada 3 o 5 segundos). Suenan los cuartos y doce campanadas con doce uvas en pantalla, y al final, «¡Feliz año!» con fuegos artificiales. Mantiene la pantalla encendida si el navegador lo permite.
- **Piezas comunes:** `juegos/comun.js` (guardado, sonidos, confeti, lista de jugadores, copiar y el disfraz de los enlaces) y `juegos/juegos.css`. Los jugadores que se escriben en un juego aparecen en los demás.

Para activarla: en GitHub, **Settings → Pages → Build and deployment → Source: Deploy from a branch**, elige la rama `bingo` y la carpeta `/ (root)`, y pulsa **Save**.

Para probarla en tu ordenador, abre una terminal en la carpeta del repositorio, ejecuta `python3 -m http.server 8000` y abre `http://127.0.0.1:8000/`. Abrir `index.html` con doble clic no funciona, porque el navegador bloquea la lectura de `catalog.json`.

## Instalación

Necesitas Python 3.9 o posterior y un navegador moderno. El programa utiliza únicamente la biblioteca estándar de Python: no requiere `pip` ni una compilación.

1. Descarga el repositorio y descomprímelo en una carpeta permanente, o clónalo con Git.
2. Abre una terminal en esa carpeta y ejecuta:

   ```sh
   python3 launch.py
   ```

3. El reproductor se abrirá en `http://127.0.0.1:18427`.
4. Pulsa **Añadir canciones → Añadir archivos de audio** y asigna cada archivo al título correspondiente.

En Windows, si `python3` no está disponible, utiliza `py -3 launch.py`.

### Acceso en el Escritorio de macOS

Desde la carpeta del programa, ejecuta una vez:

```sh
python3 install_macos.py
```

Después abre **BINGO.app** en el Escritorio con doble clic. El acceso utiliza la ubicación actual del programa; si lo mueves, vuelve a ejecutar el instalador.

## Canciones

Por defecto, BINGO utiliza la carpeta `BINGO` del Escritorio (`~/Desktop/BINGO`) y la crea si aún no existe. Puedes importar audios desde el reproductor o copiar archivos numerados a esa carpeta y pulsar **Actualizar carpeta**.

Ejemplos de nombres:

```text
01 - Happy - Pharrell Williams.mp3
05 - Uptown Funk - Mark Ronson ft. Bruno Mars.mp3
08 - Dancing Queen - ABBA.mp3
```

El número inicial identifica la canción en `catalog.json`. Los títulos mantienen el orden de la lista del presentador; el sorteo usa un orden aleatorio. Solo participan las canciones cuyo archivo está disponible. Puedes empezar con 25 y añadir las otras 25 más adelante.

Se admiten MP3, M4A, WAV, OGG, FLAC, AAC y AIFF, hasta 150 MB por archivo. La reproducción de cada formato depende del navegador; MP3 es la opción más sencilla. La importación no sustituye canciones que ya tengan un archivo.

## Jugar y comprobar un bingo

1. Pulsa **Empezar bingo**. Cada canción queda registrada cuando comienza a reproducirse.
2. Pulsa **Siguiente al azar** cuando quieras continuar, o activa **Siguiente automática**.
3. Cuando alguien cante bingo, pulsa **¡Bingo! Comprobar cartón**. La música se pausa.
4. Introduce los números del cartón o marca sus títulos (en la versión web también puedes escribir el código del cartón impreso). La comprobación muestra cuáles han sonado y cuáles faltan.

La comprobación verifica las canciones seleccionadas. El presentador debe comprobar también las líneas o el patrón que exijan las reglas de la partida. El registro indica el inicio de la reproducción, incluso si el dispositivo estaba silenciado; no certifica que toda la canción se haya escuchado.

## Guardado y funcionamiento local

La partida se guarda en `data/partida.json`. **Nueva partida** archiva la anterior en `data/partidas/`. **Guardar registro** descarga un listado legible. Al recargar el reproductor, se recupera el registro y la música queda pausada.

El servidor escucha solo en el propio ordenador. No necesita internet después de la instalación. Esta versión de escritorio se ejecuta localmente; la versión para GitHub Pages es `index.html` (ver **Versión web**).

Para utilizar otras carpetas o detener el servidor con `Ctrl+C`, inicia el servidor en primer plano:

```sh
python3 server.py --music "/ruta/a/tus/canciones" --data "/ruta/a/tus/partidas" --port 18428
```

En ese caso abre `http://127.0.0.1:18428`. `launch.py` inicia el servidor habitual en segundo plano, en el puerto 18427.

## Desarrollo y comprobaciones

```sh
python3 -m unittest -v
node --check web/app.js
node --check web/navegador.js
node --check web/espectaculo.js
node --check web/melodias.js
node --check web/sintetizador.js
node --check web/ediciones.js
node --check web/cartones-core.js
node --check web/cartones.js
node --check web/carton.js
node --check web/qr.js
node --check web/planes.js
node --check web/tu-bingo.js
node --check navidad/landing.js
node --check juegos/comun.js
node --check juegos/conoces/conoces.js
node --check juegos/quien/quien.js
node --check juegos/reto/reto.js
node --check juegos/intro/intro.js
node --check juegos/cena/cena.js
node --check juegos/amigo/amigo.js
node --check juegos/campanadas/campanadas.js
```

Node solo se utiliza en la comprobación opcional de sintaxis JavaScript. Las pruebas utilizan archivos temporales y verifican el sorteo sin repetición, el registro al reproducir, la recuperación, el archivo de partidas, la importación y la lectura parcial de audio.

Archivos principales: `server.py` (servidor y guardado), `web/` (interfaz), `catalog.json` (catálogo), `launch.py` (inicio) e `install_macos.py` (acceso para macOS). La versión web usa `index.html`, `web/navegador.js`, `web/espectaculo.js` (efectos), `web/melodias.js` y `web/sintetizador.js` (melodías incluidas), `web/ediciones.js` (ediciones), `web/cartones-core.js` (códigos de cartón) y `web/navegador.css`, y comparte `web/style.css`, `web/icon.svg` y `catalog.json` con la de escritorio. El generador de cartones es `cartones.html` con `web/cartones.js` y `web/cartones.css`; el cartón en el móvil, `carton/index.html` con `web/carton.js` y `web/carton.css`; «Tu bingo», `tu-bingo/index.html` con `web/tu-bingo.js`, `web/tu-bingo.css` y `web/planes.js` (planes); el QR de los dos, `web/qr.js`; la página de venta está en `navidad/`, y la sala de juegos, con un juego por carpeta, en `juegos/`.
