'use strict';
// Versión para navegador (GitHub Pages): funciona sin server.py.
// Los audios se guardan en IndexedDB y la partida en localStorage, solo en este navegador.
// Nada se sube a internet.
const $ = id => document.getElementById(id);
const audio = $('audio');
// Cada edición (clásica, Navidad…) guarda sus canciones y partidas por separado.
const EDICION = window.bingoEdicion();
const GAME_KEY = `${EDICION.almacen}:partida`;
const ARCHIVE_KEY = `${EDICION.almacen}:partidas`;
const DB_NAME = EDICION.almacen, STORE = 'canciones', INFO = 'info';
const EXTENSIONS = ['.mp3', '.m4a', '.wav', '.ogg', '.flac', '.aac', '.aiff', '.aif'];
const MAX_BYTES = 150 * 1024 * 1024, MAX_ARCHIVED = 30;
const FORMAT_ERROR = 'Este navegador no puede reproducir el archivo de esta canción. Prueba con un MP3: quítala en «Añadir canciones» y añádela de nuevo.';
let catalog = [], songs = new Map(), files = new Map();
let state = null, tracks = [], busy = false, activePlayback = null, recording = false, audioUrl = null;
let selected = new Set(), importQueue = [], importInFlight = false, importing = false, forcedImportNumber = null;
let toastTimer, lastVolume = 0.75, fadeTimer = 0, reveal = null, shownHistory = -1, card = null;
let boardCells = null, boardLit = null;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = n => String(n).padStart(2, '0');
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const time = sec => !Number.isFinite(sec) ? '0:00' : `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;
const heard = () => new Set((state?.history || []).map(x => x.number));
// Durante el sorteo, la canción nueva no aparece en el registro ni en el tablero hasta que se revela.
const visibleHistory = () => (state?.history || []).filter(x => !reveal || x.number !== reveal.number);
const remaining = () => tracks.filter(x => x.available && !heard().has(x.number));
const currentTrack = () => tracks.find(x => x.number === state?.current);
const availableCount = () => tracks.filter(x => x.available).length;
const melodiaCount = () => tracks.filter(x => x.melodia).length;
const extOf = name => (name.match(/\.[^./\\]+$/) || [''])[0].toLowerCase();

// ---- Melodías incluidas (web/melodias.js): canciones tradicionales que suenan sin audios ----
// Sirven para probar el bingo nada más abrirlo. Si se añade el audio propio, suena el propio.
const MELODIAS_KEY = `${EDICION.almacen}:melodias`, MELODIA = 'Melodía incluida';
const sintetizadas = new Map(); // número → {name, addedAt, blob}, creadas una sola vez por sesión
let sinteWorker = null;
function melodiasActivas() { try { return localStorage.getItem(MELODIAS_KEY) !== 'no'; } catch { return true; } }
function partituraDe(number) {
  const song = songs.get(number);
  return song && window.bingoSinte && window.bingoMelodias?.[norm(song.title)] || null;
}
const melodiaDe = number => melodiasActivas() ? partituraDe(number) : null;
const conSonido = number => files.has(number) || !!melodiaDe(number);
// El audio de una canción: el del usuario o, si no hay, su melodía incluida. Si la melodía aún no
// está preparada se crea aquí mismo, sin esperar, para que Safari acepte el play() del clic.
function sonidoDe(number) {
  const own = files.get(number);
  if (own) return own;
  const mel = melodiaDe(number);
  if (!mel) return null;
  if (!sintetizadas.get(number)) sintetizadas.set(number, {name: MELODIA, addedAt: 'melodia', blob: window.bingoSinte.wav(mel)});
  return sintetizadas.get(number);
}
// Prepara en segundo plano las melodías que pueden salir, para que el sorteo no espere.
function prepararMelodias() {
  if (!window.Worker) return;
  const faltan = catalog.filter(s => !files.has(s.number) && !sintetizadas.has(s.number) && melodiaDe(s.number));
  if (!faltan.length) return;
  if (!sinteWorker) {
    try { sinteWorker = new Worker('web/sintetizador.js'); } catch { return; }
    sinteWorker.onmessage = e => {
      const {clave, wav} = e.data || {};
      if (wav && songs.has(clave) && !sintetizadas.get(clave)) sintetizadas.set(clave, {name: MELODIA, addedAt: 'melodia', blob: new Blob([wav], {type: 'audio/wav'})});
    };
    sinteWorker.onerror = () => { sinteWorker = null; };
  }
  for (const s of faltan) sinteWorker.postMessage({clave: s.number, melodia: melodiaDe(s.number)});
  // Cada melodía se pide una vez; si el worker falla, se crea al sortearla.
  faltan.forEach(s => sintetizadas.has(s.number) || sintetizadas.set(s.number, null));
}

function toast(message) {
  clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500);
}
function error(message) { $('banner').textContent = message; $('banner').hidden = false; }
function clearError() { $('banner').hidden = true; }

// ---- Almacenamiento de audios (IndexedDB) ----
// Dos almacenes: «canciones» guarda el audio y «info» sus datos (nombre, fecha). Así se
// comprueba qué hay sin volver a leer los audios, que se leen una sola vez por sesión.
let dbPromise = null;
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('Este navegador no permite guardar canciones. Usa Chrome, Edge, Firefox o Safari actualizados.')); return; }
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result, tx = req.transaction;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, {keyPath: 'number'});
        if (!db.objectStoreNames.contains(INFO)) {
          const info = db.createObjectStore(INFO, {keyPath: 'number'});
          tx.objectStore(STORE).openCursor().onsuccess = e => {
            const cursor = e.target.result; if (!cursor) return;
            const r = cursor.value;
            info.put({number: r.number, name: r.name, type: r.type || '', size: r.size || 0, addedAt: r.addedAt || new Date().toISOString()});
            cursor.continue();
          };
        }
      };
      req.onsuccess = () => { const db = req.result; db.onversionchange = () => db.close(); resolve(db); };
      req.onerror = () => reject(new Error('No se puede abrir el almacenamiento del navegador. Si es una ventana privada, abre Cantalínea en una ventana normal.'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}
async function dbRun(mode, operation) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE, INFO], mode);
    let req;
    try { req = operation(tx); }
    catch (e) { try { tx.abort(); } catch {} reject(e); return; }
    tx.oncomplete = () => resolve(req?.result);
    tx.onabort = () => reject(tx.error || req?.error || new Error('Operación cancelada.'));
  });
}
function storageError(e) {
  const err = new Error(e?.message || 'No se ha podido guardar la canción en este navegador.');
  if (e?.name === 'QuotaExceededError') { err.message = 'No queda espacio para más canciones en este navegador. Libera espacio en el dispositivo o usa archivos MP3 más pequeños.'; err.quota = true; }
  if (e?.name === 'ConstraintError') { err.message = 'Esta canción ya tiene un archivo. Quítalo primero si quieres cambiarlo.'; err.exists = true; }
  return err;
}
async function loadFiles() {
  const infos = await dbRun('readonly', tx => tx.objectStore(INFO).getAll());
  const next = new Map();
  for (const info of infos) {
    if (!songs.has(info.number)) continue;
    const cached = files.get(info.number);
    if (cached && cached.addedAt === info.addedAt) { next.set(info.number, cached); continue; }
    const r = await dbRun('readonly', tx => tx.objectStore(STORE).get(info.number));
    const blob = r?.blob instanceof Blob ? r.blob : r?.data ? new Blob([r.data], {type: info.type || ''}) : null;
    if (blob && blob.size > 0) next.set(info.number, {name: info.name, addedAt: info.addedAt, blob});
  }
  files = next;
}
async function saveFile(number, file, addedAt) {
  const info = {number, name: file.name, type: file.type || '', size: file.size, addedAt};
  const write = audio => dbRun('readwrite', tx => { tx.objectStore(STORE).add(audio); return tx.objectStore(INFO).add(info); });
  try { await write({number, blob: file}); }
  catch (e) {
    if (e?.name === 'QuotaExceededError' || e?.name === 'ConstraintError') throw storageError(e);
    // Algunos navegadores (p. ej. Safari en ventana privada) no guardan archivos: se guarda el contenido.
    try { await write({number, data: await file.arrayBuffer()}); }
    catch (e2) { throw storageError(e2); }
  }
}
let persistAsked = false;
function askPersistence() {
  if (persistAsked || !navigator.storage?.persist) return;
  persistAsked = true; navigator.storage.persist().catch(() => {});
}

// ---- Partida (localStorage) ----
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function newGame() { return {id: uuid(), startedAt: new Date().toISOString(), history: [], current: null, revision: 0}; }
function writeGame(game) {
  try { localStorage.setItem(GAME_KEY, JSON.stringify(game)); }
  catch { throw new Error('No se ha podido guardar la partida en este navegador. Comprueba que no sea una ventana privada.'); }
}
function readGame() {
  try {
    const game = JSON.parse(localStorage.getItem(GAME_KEY));
    if (game && typeof game.id === 'string' && Array.isArray(game.history)) return game;
  } catch {}
  const game = newGame(); writeGame(game); return game;
}
function archiveGame(game) {
  let archived = [];
  try { archived = JSON.parse(localStorage.getItem(ARCHIVE_KEY)) || []; } catch {}
  archived = [...archived.filter(g => g?.id !== game.id), game].slice(-MAX_ARCHIVED);
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archived)); } catch {}
}
function randomItem(list) {
  // Sorteo uniforme con el generador criptográfico del navegador.
  const limit = Math.floor(0x100000000 / list.length) * list.length, buf = new Uint32Array(1);
  do crypto.getRandomValues(buf); while (buf[0] >= limit);
  return list[buf[0] % list.length];
}
function accept(game) {
  const differentGame = state && state.id !== game.id;
  if (reveal && (differentGame || game.current !== reveal.number)) cancelReveal();
  if (differentGame) { stopAudio(); selected.clear(); }
  state = game;
  tracks = catalog.map(s => {
    const own = files.get(s.number), melodia = !own && !!melodiaDe(s.number);
    return {...s, propia: !!own, melodia, available: !!own || melodia, filename: own?.name || null};
  });
  render();
}
async function refresh() {
  await loadFiles();
  accept(readGame());
  prepararMelodias();
}
function command(action, fields = {}) {
  let game = readGame();
  if (game.id !== state.id) { accept(game); throw new Error('La partida ha cambiado en otra pestaña. Revisa el registro y vuelve a intentarlo.'); }
  if (action === 'next') {
    const played = new Set(game.history.map(x => x.number));
    const left = catalog.map(s => s.number).filter(n => conSonido(n) && !played.has(n));
    if (!left.length) throw new Error('Ya han sonado todas las canciones disponibles.');
    game.current = randomItem(left);
  } else if (action === 'heard') {
    const number = fields.number;
    if (number !== game.current || !songs.has(number)) throw new Error('Esta canción ya no es la canción actual.');
    if (!game.history.some(x => x.number === number)) game.history.push({...songs.get(number), heardAt: new Date().toISOString(), order: game.history.length + 1});
  } else if (action === 'new') {
    if (game.history.length) archiveGame(game);
    game = newGame();
  } else throw new Error('Acción no reconocida.');
  game.revision += 1;
  writeGame(game); accept(game);
}

// ---- Pantalla principal ----
function setBusy(value) { busy = value; renderControls(); }
function renderControls() {
  if (!state) return;
  const left = remaining().length, noSongs = availableCount() === 0;
  $('draw').disabled = busy || recording || (!noSongs && left === 0);
  $('draw-label').textContent = busy ? 'Preparando…' : noSongs ? 'Añadir canciones' : left === 0 ? 'Todas han sonado' : state.history.length || state.current ? 'Siguiente al azar' : 'Empezar bingo';
  const demo = !files.size && melodiaCount() > 0;
  $('draw-note').textContent = noSongs ? 'Elige tus audios. Se quedan en este navegador.' : left === 0 ? 'Puedes añadir más canciones o empezar una nueva partida.' : demo ? `Demo con ${melodiaCount()} melodías incluidas. Añade tus audios para jugar con las 50.` : 'Una canción al azar. Ninguna repetida.';
  $('play-toggle').disabled = busy || !currentTrack()?.available;
  $('export').disabled = !state.history.length;
  $('confirm-new').disabled = busy || recording;
  $('new-game').disabled = busy || recording;
  $('verify-open').disabled = busy || recording;
  $('draw').classList.toggle('invite', !busy && !noSongs && !state.history.length && !state.current);
}
function render() {
  if (!state) return;
  const available = availableCount(), visible = visibleHistory().length, hiddenNow = state.history.length - visible;
  $('library-badge').textContent = `${available}/50`;
  setStat('stat-played', pad(visible));
  setStat('stat-left', pad(remaining().length + hiddenNow));
  setStat('stat-available', pad(available));
  $('history-count').textContent = visible;
  const melodias = melodiaCount();
  $('library-summary').textContent = melodias
    ? `${available - melodias} con tu audio · ${melodias} con melodía incluida · ${50 - available} por añadir. El orden corresponde a tu PDF.`
    : `${available} disponibles · ${50 - available} por añadir. El orden corresponde a tu PDF.`;
  const track = currentTrack();
  if (reveal) {
    // Durante el sorteo, el disco y el título los controla la animación.
  } else if (track) {
    if ($('song-title').dataset.number !== String(track.number)) showSong(track, false);
  } else {
    delete $('song-title').dataset.number; $('song-title').removeAttribute('aria-label');
    $('song-title').innerHTML = `${esc(EDICION.portada[0])}<br>${esc(EDICION.portada[1])}`;
    $('song-artist').textContent = available ? `${available} canciones. Una sorpresa en cada turno.` : 'Añade tus canciones para empezar.';
    $('disc-caption').textContent = 'BINGO'; $('disc-number').textContent = '♪';
  }
  const started = new Date(state.startedAt);
  $('session-label').textContent = visible
    ? `Partida del ${started.toLocaleDateString('es-ES')} · ${visible} canciones registradas`
    : 'Partida nueva · Todo preparado';
  renderControls(); renderHistory(); renderBoard(); updatePlaybackUI();
  if ($('library-dialog').open) renderLibrary();
}
function updatePlaybackUI() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('is-playing', playing);
  $('play-toggle').innerHTML = icon(playing ? 'pause' : 'play');
  $('play-toggle').setAttribute('aria-label', playing ? 'Pausar canción' : 'Reproducir canción');
  $('playback-status').textContent = reveal ? 'SORTEANDO…' : !state?.current ? 'LISTO PARA JUGAR' : !currentTrack()?.available ? 'FALTA EL ARCHIVO DE ESTA CANCIÓN' : audio.ended ? 'CANCIÓN TERMINADA' : playing ? 'SONANDO AHORA' : 'EN PAUSA · LISTA PARA SONAR';
}
function renderHistory() {
  const list = $('history-list'), query = norm($('history-search').value), visible = visibleHistory();
  if (!visible.length) {
    shownHistory = 0;
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon('note')}</div><h3>La primera está por llegar</h3><p>Pulsa «Empezar bingo». Aquí aparecerán las canciones que vayan sonando.</p><span class="empty-dots"><i></i><i></i><i></i></span></div>`;
    return;
  }
  const grew = shownHistory >= 0 && visible.length > shownHistory;
  shownHistory = visible.length;
  const newest = visible[visible.length - 1]?.number;
  const items = visible.slice().reverse().filter(s => norm(`${s.title} ${s.artist} ${pad(s.number)}`).includes(query));
  list.innerHTML = items.length ? items.map(s => `<div class="history-row${s.number === state.current ? ' current' : ''}${grew && s.number === newest ? ' enter' : ''}"><div class="history-number" title="Número en el PDF">${pad(s.number)}</div><div class="history-track"><strong>${esc(s.title)}</strong><small>${esc(s.artist)}</small></div><div class="history-meta"><span class="heard-check">✓</span>Turno ${pad(s.order)} · ${new Date(s.heardAt).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</div></div>`).join('') : '<p class="no-match">No aparece en las canciones que han sonado.</p>';
}

// ---- Tablero: las 50 canciones, encendidas a medida que suenan ----
function renderBoard() {
  const board = $('board');
  if (!boardCells) {
    board.replaceChildren(...catalog.map(s => {
      const c = document.createElement('span');
      c.className = 'cell'; c.textContent = pad(s.number); c.title = `${pad(s.number)} · ${s.title}`;
      return c;
    }));
    boardCells = [...board.children];
  }
  const lit = new Set(visibleHistory().map(x => x.number)), now = reveal ? null : state.current;
  catalog.forEach((s, i) => {
    const c = boardCells[i], on = lit.has(s.number);
    c.classList.toggle('on', on);
    c.classList.toggle('now', s.number === now);
    c.classList.toggle('off', !on && !conSonido(s.number));
    if (boardLit && on && !boardLit.has(s.number)) { c.classList.remove('land'); void c.offsetWidth; c.classList.add('land'); }
  });
  boardLit = lit;
  board.setAttribute('aria-label', lit.size ? `Tablero: han sonado ${lit.size} de ${catalog.length} canciones` : 'Tablero: todavía no ha sonado ninguna canción');
}
// El número sale del disco y vuela hasta su casilla del tablero.
function flyToBoard(number) {
  const index = catalog.findIndex(s => s.number === number), cell = boardCells?.[index], from = document.querySelector('.disc-label');
  if (reduceMotion() || document.hidden || !cell || !from || !cell.animate) return;
  const a = from.getBoundingClientRect(), b = cell.getBoundingClientRect();
  if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
  const size = Math.max(56, a.width * 1.05), ball = document.createElement('div');
  ball.className = 'flying-number'; ball.textContent = pad(number); ball.setAttribute('aria-hidden', 'true');
  ball.style.width = ball.style.height = `${size}px`; ball.style.fontSize = `${size * 0.4}px`;
  ball.style.left = `${a.left + a.width / 2 - size / 2}px`; ball.style.top = `${a.top + a.height / 2 - size / 2}px`;
  document.body.append(ball);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  cell.classList.add('awaiting');
  const anim = ball.animate([
    {transform: 'translate(0, 0) scale(.4) rotate(0deg)', opacity: 0},
    {transform: 'translate(0, -70px) scale(1.3) rotate(-25deg)', opacity: 1, offset: 0.3},
    {transform: `translate(${dx}px, ${dy}px) scale(${b.width / size}) rotate(335deg)`, opacity: 1}
  ], {duration: 1150, easing: 'cubic-bezier(.55,0,.2,1)', fill: 'forwards'});
  const done = () => { ball.remove(); cell.classList.remove('awaiting', 'land'); void cell.offsetWidth; cell.classList.add('land'); };
  anim.onfinish = done; anim.oncancel = done;
}

// ---- Espectáculo: sorteo con suspenso, título letra a letra y contadores ----
function setStat(id, value) {
  const el = $(id);
  if (el.textContent !== value) {
    el.textContent = value;
    if (el.dataset.ready) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }
  el.dataset.ready = '1';
}
function showSong(track, animate) {
  const h1 = $('song-title'), artist = $('song-artist');
  h1.classList.remove('teaser'); artist.classList.remove('teaser', 'arrive');
  h1.dataset.number = String(track.number);
  $('disc-caption').textContent = 'CANCIÓN'; $('disc-number').textContent = pad(track.number);
  artist.textContent = track.melodia ? `${track.artist} · ${MELODIA.toLowerCase()}` : track.artist;
  if (!animate) { h1.removeAttribute('aria-label'); h1.textContent = track.title; return; }
  h1.textContent = ''; h1.setAttribute('aria-label', track.title);
  let i = 0;
  track.title.split(' ').forEach((word, index) => {
    if (index) h1.append(' ');
    const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
    for (const ch of word) {
      const c = document.createElement('span'); c.className = 'ch'; c.textContent = ch;
      c.style.setProperty('--i', i++); w.append(c);
    }
    h1.append(w);
  });
  void artist.offsetWidth; artist.classList.add('arrive');
}
function cancelReveal() {
  if (!reveal) return;
  clearTimeout(reveal.timer); reveal = null;
  document.body.classList.remove('revealing');
  $('song-title').classList.remove('teaser'); $('song-artist').classList.remove('teaser');
}
function startReveal(track) {
  cancelReveal();
  if (!track) return;
  if (reduceMotion() || document.hidden) { showSong(track, false); return; }
  const pool = tracks.filter(t => t.available).map(t => t.number), h1 = $('song-title'), artist = $('song-artist');
  h1.dataset.number = String(track.number); h1.removeAttribute('aria-label');
  h1.textContent = '¿Qué sonará?'; h1.classList.add('teaser');
  artist.classList.remove('arrive'); artist.classList.add('teaser');
  artist.textContent = `Sorteando entre ${remaining().length} canciones…`;
  $('disc-caption').textContent = 'SORTEANDO';
  document.body.classList.add('revealing');
  reveal = {number: track.number, timer: 0};
  let delay = 40, elapsed = 0, last = 0;
  const roll = () => {
    if (elapsed >= 1250) { finishReveal(); return; }
    let n; do n = pool[Math.floor(Math.random() * pool.length)]; while (pool.length > 1 && n === last);
    last = n; $('disc-number').textContent = pad(n);
    elapsed += delay; delay = Math.min(220, delay * 1.16);
    reveal.timer = setTimeout(roll, delay);
  };
  roll(); updatePlaybackUI();
}
function finishReveal() {
  const number = reveal?.number; cancelReveal();
  const track = tracks.find(t => t.number === number);
  if (track && state?.current === number) { showSong(track, true); window.espectaculo?.burst(); }
  render();
  if (track && state?.current === number && heard().has(number)) flyToBoard(number);
}
// La canción nueva entra con un fundido corto. Mover el volumen o silenciar lo cancela.
function stopFade() { clearInterval(fadeTimer); fadeTimer = 0; }
function fadeIn() {
  stopFade();
  const target = Number($('volume').value);
  if (!target || document.hidden) { audio.volume = target; return; }
  const start = performance.now(); audio.volume = 0;
  fadeTimer = setInterval(() => {
    const k = Math.min(1, (performance.now() - start) / 1100);
    audio.volume = target * (1 - (1 - k) * (1 - k));
    if (k >= 1) stopFade();
  }, 40);
}

// ---- Reproducción ----
function setSource(blob) {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = blob ? URL.createObjectURL(blob) : null;
  if (audioUrl) audio.src = audioUrl; else { audio.removeAttribute('src'); audio.load(); }
}
function stopAudio() {
  audio.pause(); activePlayback = null; setSource(null);
  $('time-current').textContent = '0:00'; $('time-total').textContent = '0:00'; $('seek').value = 0; $('seek').disabled = true;
}
async function playCurrent({fade = false} = {}) {
  const track = currentTrack();
  let file = null;
  try { file = track && sonidoDe(track.number); }
  catch { error('No se ha podido preparar la melodía incluida. Añade tu audio de esta canción desde «Añadir canciones».'); return; }
  if (!file) { error('El archivo de esta canción no está en este navegador. Añádelo desde «Añadir canciones».'); return; }
  // Todo hasta audio.play() es síncrono para que Safari lo acepte como respuesta al clic.
  if (!activePlayback || activePlayback.number !== track.number || activePlayback.gameId !== state.id || activePlayback.addedAt !== file.addedAt) {
    activePlayback = {number: track.number, gameId: state.id, addedAt: file.addedAt};
    setSource(file.blob);
    $('time-current').textContent = '0:00'; $('time-total').textContent = '0:00'; $('seek').value = 0;
    if (fade) fadeIn();
  }
  try { await audio.play(); clearError(); }
  catch (e) {
    if (e?.name === 'AbortError') return;
    error(e?.name === 'NotSupportedError' ? FORMAT_ERROR : 'Pulsa el botón de reproducir para iniciar el audio. Si no suena, comprueba el archivo en la biblioteca.');
    updatePlaybackUI();
  }
}
async function drawNext() {
  if (busy || recording) return;
  if (!availableCount()) { openLibrary(); return; }
  if (!remaining().length) return;
  audio.pause(); clearError();
  window.espectaculo?.unlock();
  try { command('next'); } catch (e) { error(e.message); return; }
  startReveal(currentTrack());
  await playCurrent({fade: true});
}
$('draw').addEventListener('click', drawNext);
$('play-toggle').addEventListener('click', async () => {
  if (!audio.paused && !audio.ended) audio.pause();
  else { window.espectaculo?.unlock(); await playCurrent(); }
});
audio.addEventListener('playing', () => {
  updatePlaybackUI();
  const started = activePlayback;
  if (!started || started.gameId !== state.id || heard().has(started.number) || recording) return;
  recording = true; renderControls();
  try {
    command('heard', {number: started.number});
    $('save-status').textContent = 'Partida guardada';
  } catch (e) {
    audio.pause(); $('save-status').textContent = 'Registro pendiente';
    error(`No se ha podido anotar la canción: ${e.message} Pulsa reproducir para volver a intentarlo.`);
  } finally { recording = false; renderControls(); }
});
audio.addEventListener('pause', updatePlaybackUI);
audio.addEventListener('ended', () => {
  updatePlaybackUI();
  if ($('auto-next').checked && !$('verify-dialog').open && !$('new-dialog').open && !$('library-dialog').open && !$('assign-dialog').open) drawNext();
});
audio.addEventListener('error', () => { if (activePlayback) error(FORMAT_ERROR); updatePlaybackUI(); });
audio.addEventListener('loadedmetadata', () => { $('time-total').textContent = time(audio.duration); $('seek').disabled = !Number.isFinite(audio.duration); });
audio.addEventListener('timeupdate', () => {
  $('time-current').textContent = time(audio.currentTime);
  if (Number.isFinite(audio.duration) && audio.duration > 0) $('seek').value = Math.round(audio.currentTime / audio.duration * 1000);
});
$('seek').addEventListener('input', () => { if (Number.isFinite(audio.duration)) audio.currentTime = Number($('seek').value) / 1000 * audio.duration; });
audio.volume = 0.75;
$('volume').addEventListener('input', () => { stopFade(); audio.volume = Number($('volume').value); if (audio.volume > 0) lastVolume = audio.volume; $('mute').setAttribute('aria-label', audio.volume ? 'Silenciar' : 'Activar sonido'); });
$('mute').addEventListener('click', () => { stopFade(); audio.volume = audio.volume ? 0 : lastVolume; $('volume').value = audio.volume; $('mute').setAttribute('aria-label', audio.volume ? 'Silenciar' : 'Activar sonido'); });
$('history-search').addEventListener('input', renderHistory);

// ---- Comprobar cartón: compara con el registro de la partida, no con los archivos ----
function renderVerifier() {
  const q = norm($('verify-search').value);
  const visible = tracks.filter(t => norm(`${t.title} ${t.artist} ${pad(t.number)}`).includes(q));
  $('verify-tracks').innerHTML = visible.map(t => `<label class="verify-track"><input type="checkbox" data-number="${t.number}" ${selected.has(t.number) ? 'checked' : ''}><span class="verify-n">${pad(t.number)}</span><span><strong>${esc(t.title)}</strong><small>${esc(t.artist)}</small></span></label>`).join('') || '<p class="no-match">No se ha encontrado esa canción.</p>';
  $('selection-count').textContent = `${selected.size} seleccionada${selected.size === 1 ? '' : 's'}`;
  $('check-card').disabled = selected.size === 0;
}
function invalidateResult() { $('verify-result').hidden = true; }
function forgetCard() { card = null; }
function applyNumbers() {
  const raw = $('card-numbers').value.trim();
  const values = raw ? raw.split(/[\s,;]+/) : [];
  if (values.some(n => !/^\d{1,2}$/.test(n) || Number(n) < 1 || Number(n) > 50)) {
    $('number-error').textContent = 'Escribe números del 01 al 50, separados por comas o espacios.';
    return false;
  }
  const next = new Set(values.map(Number));
  if (card && (next.size !== card.set.size || [...next].some(n => !card.set.has(n)))) forgetCard();
  selected = next; $('number-error').textContent = ''; invalidateResult(); renderVerifier(); return true;
}
function applyCode() {
  const parsed = window.bingoCartones?.leerCodigo($('card-code').value);
  $('code-error').textContent = '';
  if (!parsed) { $('code-error').textContent = 'Escribe el código tal como aparece abajo del cartón, por ejemplo N4K7Q-12.'; return false; }
  if (parsed.letra !== EDICION.letra) {
    const otra = window.bingoEdicionPorLetra(parsed.letra);
    if (otra) $('code-error').innerHTML = `Este cartón es de la ${esc(otra.nombre)}. <a href="?edicion=${esc(otra.id)}">Abrir esa edición</a> para comprobarlo.`;
    else $('code-error').textContent = 'Este código no corresponde a ninguna edición del bingo.';
    return false;
  }
  const nums = window.bingoCartones.numeros(parsed.letra, parsed.tamano, parsed.serie, parsed.indice, catalog.length);
  card = {...parsed, nums, set: new Set(nums.filter(Boolean)), code: window.bingoCartones.codigo(parsed.letra, parsed.tamano, parsed.serie, parsed.indice)};
  $('card-code').value = card.code;
  selected = new Set(card.set);
  $('card-numbers').value = [...selected].sort((a, b) => a - b).map(pad).join(', ');
  $('number-error').textContent = ''; invalidateResult(); renderVerifier();
  return true;
}
function cardResult(played) {
  const complete = window.bingoCartones.lineas(card.nums, card.tamano, played);
  const winning = new Set(complete.flatMap(l => l.celdas));
  const missing = card.nums.filter(n => n && !played.has(n)).map(n => songs.get(n));
  const names = [...new Set(complete.map(l => l.nombre))];
  const win = !missing.length ? 'bingo' : complete.length ? 'linea' : '';
  const grid = `<div class="mini-card size-${card.tamano}" role="img" aria-label="Cartón ${esc(card.code)}">${card.nums.map((n, i) => {
    const on = n === 0 || played.has(n);
    return `<div class="mc${n === 0 ? ' free' : ''}${on ? ' on' : ''}${winning.has(i) ? ' win' : ''}"><b>${n ? pad(n) : '★'}</b><span>${n ? esc(songs.get(n).title) : 'Libre'}</span></div>`;
  }).join('')}</div>`;
  const title = win === 'bingo' ? '¡BINGO! Cartón completo' : win === 'linea' ? `¡LÍNEA! (${esc(names.join(', '))})` : `Faltan ${missing.length} para el bingo`;
  const text = win === 'bingo' ? `Todas las canciones del cartón ${esc(card.code)} han sonado.`
    : win === 'linea' ? `El cartón ${esc(card.code)} tiene línea. Para el bingo faltan ${missing.length}.`
    : `El cartón ${esc(card.code)} todavía no tiene ninguna línea completa.`;
  const legend = `<p class="mc-legend"><span><i class="on"></i>Ha sonado</span>${complete.length ? '<span><i class="win"></i>Línea completa</span>' : ''}${missing.length ? '<span><i></i>Falta por sonar</span>' : ''}</p>`;
  return {win, html: `<h3>${title}</h3><p>${text}</p>${grid}${legend}`};
}
async function checkCard() {
  if (!card && (!applyNumbers() || !selected.size)) return;
  try { await refresh(); } catch (e) { error(e.message); return; }
  const played = heard(), result = $('verify-result');
  let win;
  if (card) {
    const r = cardResult(played); win = r.win; result.innerHTML = r.html;
  } else {
    const chosen = tracks.filter(t => selected.has(t.number)), missing = chosen.filter(t => !played.has(t.number));
    win = missing.length ? '' : 'bingo';
    result.innerHTML = `<h3>${missing.length ? `Falta${missing.length === 1 ? '' : 'n'} ${missing.length} por sonar` : '¡Todas han sonado!'}</h3><p>${missing.length ? 'Este cartón todavía no tiene todas sus canciones registradas.' : `Las ${chosen.length} canciones seleccionadas están en el registro de esta partida.`}</p><ul>${chosen.map(t => `<li class="${played.has(t.number) ? '' : 'missing'}">${played.has(t.number) ? '✓' : '○'} ${pad(t.number)} · ${esc(t.title)} ${played.has(t.number) ? '· Ha sonado' : '· NO ha sonado'}</li>`).join('')}</ul>`;
  }
  result.classList.toggle('invalid', !win); result.classList.toggle('win', Boolean(win)); result.classList.remove('shake');
  result.hidden = false;
  if (win) {
    result.insertAdjacentHTML('afterbegin', `<div class="bingo-stamp" aria-hidden="true">${win === 'linea' ? '¡LÍNEA!' : '¡BINGO!'}</div>`);
    window.espectaculo?.celebrate(Number($('volume').value), win);
  } else { void result.offsetWidth; result.classList.add('shake'); }
  result.scrollIntoView({block: 'nearest', behavior: 'smooth'});
}
$('verify-open').addEventListener('click', async () => {
  audio.pause(); clearError();
  try { await refresh(); } catch (e) { error(e.message); return; }
  invalidateResult(); renderVerifier(); $('verify-dialog').showModal();
});
$('verify-search').addEventListener('input', renderVerifier);
$('apply-numbers').addEventListener('click', applyNumbers);
$('apply-code').addEventListener('click', () => { if (applyCode()) checkCard(); });
$('card-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (applyCode()) checkCard(); } });
$('card-code').addEventListener('input', () => { $('code-error').textContent = ''; });
$('card-numbers').addEventListener('input', () => { forgetCard(); invalidateResult(); $('number-error').textContent = ''; $('check-card').disabled = !selected.size && !$('card-numbers').value.trim(); });
$('card-numbers').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyNumbers(); } });
$('verify-tracks').addEventListener('change', e => {
  const n = Number(e.target.dataset.number); if (!n) return;
  forgetCard(); $('card-code').value = '';
  if (e.target.checked) selected.add(n); else selected.delete(n);
  $('card-numbers').value = [...selected].sort((a, b) => a - b).map(pad).join(', ');
  $('number-error').textContent = ''; invalidateResult(); renderVerifier();
});
$('clear-card').addEventListener('click', () => { forgetCard(); $('card-code').value = ''; $('code-error').textContent = ''; selected.clear(); $('card-numbers').value = ''; $('number-error').textContent = ''; invalidateResult(); renderVerifier(); });
$('check-card').addEventListener('click', checkCard);

// ---- Biblioteca: los audios se copian a este navegador, nunca a internet ----
function renderLibrary() {
  $('library-list').innerHTML = tracks.map(t => `<div class="library-row"><span class="track-n">${pad(t.number)}</span><div class="track-info"><strong>${esc(t.title)}</strong><small>${esc(t.artist)} · ${esc(t.language)}${t.filename ? ` · ${esc(t.filename)}` : ''}</small></div>${t.propia ? `<span class="ready-tag">${icon('check')}Lista</span><button class="text-button remove-one" data-remove="${t.number}" aria-label="Quitar ${esc(t.title)}"${importing ? ' disabled' : ''}>Quitar</button>` : `${t.melodia ? `<span class="ready-tag melody-tag">${icon('note')}${MELODIA}</span>` : ''}<button class="button subtle add-one" data-add="${t.number}" aria-label="Añadir ${t.melodia ? 'tu audio de ' : ''}${esc(t.title)}"${importing ? ' disabled' : ''}>Añadir</button>`}</div>`).join('');
  const conPartitura = catalog.filter(t => partituraDe(t.number)).length;
  $('melodias-opcion').hidden = !conPartitura;
  $('melodias').checked = melodiasActivas();
  $('melodias-texto').textContent = `${conPartitura} canciones tradicionales suenan como caja de música, sin añadir audios. Si añades tu audio de una de ellas, suena el tuyo.`;
  $('import-many').disabled = importing; $('import-folder').disabled = importing;
  $('remove-all').hidden = !files.size; $('remove-all').disabled = importing;
  renderStorageInfo();
}
async function renderStorageInfo() {
  let text = 'Las canciones se guardan solo en este navegador y en este dispositivo; no se suben a internet. En otro navegador u otro dispositivo tendrás que añadirlas de nuevo. Safari puede borrarlas si pasan varias semanas sin abrir Cantalínea.';
  try {
    const {usage} = await navigator.storage.estimate();
    if (usage) text += ` Espacio usado: ${Math.max(1, Math.round(usage / 1048576))} MB.`;
  } catch {}
  $('library-location').textContent = text;
}
function focusLibraryButton(selector) {
  if (!$('library-dialog').open) return;
  renderLibrary(); $('library-list').querySelector(selector)?.focus();
}
function setImporting(value) {
  importing = value;
  if ($('library-dialog').open) renderLibrary();
}
async function openLibrary() {
  try { await refresh(); } catch (e) { error(e.message); }
  renderLibrary(); if (!$('library-dialog').open) $('library-dialog').showModal();
}
$('library-open').addEventListener('click', openLibrary);
$('melodias').addEventListener('change', () => {
  try { if ($('melodias').checked) localStorage.removeItem(MELODIAS_KEY); else localStorage.setItem(MELODIAS_KEY, 'no'); } catch {}
  if (!$('melodias').checked && activePlayback?.addedAt === 'melodia') stopAudio();
  if (state) accept(state);
  prepararMelodias();
  toast($('melodias').checked ? 'Melodías incluidas activadas' : 'Melodías incluidas desactivadas');
});
$('import-many').addEventListener('click', () => { forcedImportNumber = null; $('file-input').multiple = true; $('file-input').value = ''; $('file-input').click(); });
$('import-folder').addEventListener('click', () => { $('folder-input').value = ''; $('folder-input').click(); });
$('file-input').addEventListener('change', () => {
  const chosen = Array.from($('file-input').files), number = forcedImportNumber;
  forcedImportNumber = null;
  if (number && chosen.length) addForTrack(number, chosen[0]); else importFiles(chosen);
});
$('folder-input').addEventListener('change', () => importFiles(Array.from($('folder-input').files)));
$('library-list').addEventListener('click', async e => {
  const add = e.target.closest('[data-add]');
  if (add) { forcedImportNumber = Number(add.dataset.add); $('file-input').multiple = false; $('file-input').value = ''; $('file-input').click(); return; }
  const remove = e.target.closest('[data-remove]'); if (!remove || importing) return;
  const number = Number(remove.dataset.remove), song = songs.get(number);
  if (!confirm(`¿Quitar «${song.title}» de este navegador? Podrás añadirla de nuevo. El registro de la partida no cambia.`)) return;
  if (activePlayback?.number === number) stopAudio();
  try {
    await dbRun('readwrite', tx => { tx.objectStore(STORE).delete(number); return tx.objectStore(INFO).delete(number); });
    await refresh(); focusLibraryButton(`[data-add="${number}"]`); toast(`${pad(number)} · ${song.title} quitada`);
  } catch (e) { error(storageError(e).message); }
});
$('remove-all').addEventListener('click', async () => {
  if (importing || !files.size) return;
  const count = files.size;
  if (!confirm(`¿Quitar tus ${count} canci${count === 1 ? 'ón' : 'ones'} de este navegador? Podrás añadirlas de nuevo. El registro de la partida no cambia.`)) return;
  if (activePlayback && activePlayback.addedAt !== 'melodia') stopAudio();
  try {
    await dbRun('readwrite', tx => { tx.objectStore(STORE).clear(); return tx.objectStore(INFO).clear(); });
    await refresh(); focusLibraryButton('#import-many');
    toast(`${count} canci${count === 1 ? 'ón quitada' : 'ones quitadas'}`);
  } catch (e) { error(storageError(e).message); }
});
async function addForTrack(number, file) {
  if (importing) return;
  setImporting(true);
  try { await addFile(number, file); askPersistence(); await refresh(); toast(`${pad(number)} · ${songs.get(number).title} añadida`); }
  catch (e) { await refresh().catch(() => {}); toast(e.message); }
  finally { setImporting(false); focusLibraryButton(`[data-remove="${number}"], [data-add="${number}"]`); }
}
// Se ignoran los archivos ocultos y los «._nombre» que macOS deja en memorias USB.
const isAudioFile = file => !file.name.startsWith('.') && !/(^|\/)__MACOSX\//.test(file.webkitRelativePath || '')
  && (EXTENSIONS.includes(extOf(file.name)) || file.type.startsWith('audio/'));
async function looksLikeAudio(file) {
  // Reconoce los contenedores de audio habituales sin modificar el archivo.
  const head = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const starts = sig => sig.every((b, i) => head[i] === b);
  if ([[73, 68, 51], [82, 73, 70, 70], [102, 76, 97, 67], [79, 103, 103, 83], [70, 79, 82, 77]].some(starts)) return true;
  for (let i = 0; i < Math.min(head.length, 32) - 3; i++) if (head[i] === 102 && head[i + 1] === 116 && head[i + 2] === 121 && head[i + 3] === 112) return true;
  for (let i = 0; i < head.length - 1; i++) if (head[i] === 255 && (head[i + 1] & 224) === 224) return true;
  return false;
}
async function addFile(number, file) {
  if (!songs.has(number)) throw new Error('Selecciona una canción del listado.');
  if (files.has(number)) throw storageError({name: 'ConstraintError'});
  if (file.size <= 128 || file.size > MAX_BYTES) throw new Error(`${file.name}: elige un audio de hasta 150 MB.`);
  if (!await looksLikeAudio(file)) throw new Error(`${file.name} no parece contener audio. Elige un MP3, M4A, WAV, FLAC, OGG, AAC o AIFF.`);
  const addedAt = new Date().toISOString();
  await saveFile(number, file, addedAt);
  files.set(number, {name: file.name, addedAt, blob: file});
}
function numberFromName(name) {
  const match = name.match(/^(\d{1,2})\s*[-_. ]/), n = match && Number(match[1]);
  return n >= 1 && n <= 50 ? n : null;
}
function titleMatches(name) {
  const base = norm(name.replace(/\.[^.]+$/, ''));
  return catalog.filter(t => base.includes(norm(t.title)));
}
function autoNumber(file) {
  // Solo se asigna sin preguntar si el número del nombre no contradice el título.
  const n = numberFromName(file.name), byTitle = titleMatches(file.name);
  if (!n) return null;
  return !byTitle.length || byTitle.some(t => t.number === n) ? n : null;
}
function guessTrack(file) {
  const byTitle = titleMatches(file.name);
  return byTitle.length === 1 ? byTitle[0].number : numberFromName(file.name);
}
async function importFiles(list) {
  if (importing || importInFlight) { toast('Espera a que terminen de guardarse las canciones.'); return; }
  const candidates = list.filter(isAudioFile).sort((a, b) => a.name.localeCompare(b.name, 'es', {numeric: true}));
  if (!candidates.length) { if (list.length) toast('No se ha encontrado ningún archivo de audio.'); return; }
  setImporting(true);
  const ask = [], problems = []; let added = 0, skipped = 0;
  try {
    await refresh();
    $('library-summary').textContent = 'Guardando canciones…';
    for (const file of candidates) {
      const n = autoNumber(file);
      if (!n) { ask.push(file); continue; }
      if (files.has(n)) { skipped++; continue; }
      try { await addFile(n, file); added++; }
      catch (e) {
        if (e.exists) { skipped++; continue; }
        problems.push(e.message);
        if (e.quota) break;
      }
    }
  } catch (e) { problems.push(e.message); }
  finally { setImporting(false); }
  try { await refresh(); } catch {}
  if (added) askPersistence();
  if (problems.length) error(problems.slice(0, 3).join(' '));
  const parts = [];
  if (added) parts.push(`${added} canci${added === 1 ? 'ón añadida' : 'ones añadidas'}`);
  if (skipped) parts.push(`${skipped} ya estaba${skipped === 1 ? '' : 'n'}`);
  if (ask.length && !tracks.some(t => !t.propia)) parts.push('Las 50 canciones ya están preparadas');
  if (parts.length) toast(parts.join(' · '));
  importQueue = tracks.some(t => !t.propia) ? ask : [];
  showNextImport();
}
function showNextImport() {
  if (!importQueue.length) { if ($('assign-dialog').open) $('assign-dialog').close(); return; }
  const file = importQueue[0], guess = guessTrack(file);
  const missing = tracks.filter(t => !t.propia);
  if (!missing.length) { importQueue = []; if ($('assign-dialog').open) $('assign-dialog').close(); toast('Las 50 canciones ya están preparadas'); return; }
  $('import-filename').textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB${importQueue.length > 1 ? ` · ${importQueue.length} archivos por revisar` : ''}`;
  $('assign-track').innerHTML = '<option value="">Elige la canción que contiene el archivo</option>' + missing.map(t => `<option value="${t.number}">${pad(t.number)} · ${esc(t.title)} — ${esc(t.artist)}</option>`).join('');
  $('assign-track').value = missing.some(t => t.number === guess) ? String(guess) : '';
  $('assign-confirm').disabled = !$('assign-track').value;
  $('assign-confirm').textContent = 'Añadir canción';
  if (!$('assign-dialog').open) $('assign-dialog').showModal();
}
$('assign-track').addEventListener('change', () => { $('assign-confirm').disabled = !$('assign-track').value || importInFlight; });
$('assign-skip').addEventListener('click', () => { if (importInFlight) return; importQueue.shift(); showNextImport(); });
$('assign-confirm').addEventListener('click', async () => {
  if (importInFlight || !importQueue.length || !$('assign-track').value) return;
  const file = importQueue[0], number = Number($('assign-track').value);
  importInFlight = true; $('assign-confirm').disabled = true; $('assign-confirm').textContent = 'Guardando…'; $('assign-skip').disabled = true;
  try {
    await addFile(number, file); askPersistence(); await refresh();
    toast(`${pad(number)} · ${songs.get(number).title} añadida`);
    importQueue.shift();
  } catch (e) { toast(e.message); }
  finally { importInFlight = false; $('assign-skip').disabled = false; showNextImport(); }
});
$('assign-dialog').addEventListener('cancel', e => { if (importInFlight) e.preventDefault(); else importQueue = []; });
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.close === 'assign-dialog') { if (importInFlight) return; importQueue = []; }
  $(button.dataset.close).close();
}));

// ---- Nueva partida y registro ----
$('new-game').addEventListener('click', () => { audio.pause(); $('new-dialog').showModal(); });
$('confirm-new').addEventListener('click', () => {
  if (busy || recording) return;
  cancelReveal(); stopFade(); stopAudio();
  try {
    command('new'); selected.clear(); forgetCard(); $('card-numbers').value = ''; $('card-code').value = ''; $('history-search').value = '';
    $('save-status').textContent = 'Guardado automático'; render(); $('new-dialog').close(); clearError(); toast('Nueva partida preparada');
  } catch (e) { error(e.message); }
});
$('export').addEventListener('click', () => {
  const text = [`BINGO MUSICAL - ${EDICION.nombre.toUpperCase()} - REGISTRO DE LA PARTIDA`, `Inicio: ${new Date(state.startedAt).toLocaleString('es-ES')}`, `Partida: ${state.id}`, `Canciones que han sonado: ${state.history.length}`, '', ...state.history.map(t => `Turno ${pad(t.order)} | PDF ${pad(t.number)} | ${t.title} | ${t.artist} | ${new Date(t.heardAt).toLocaleTimeString('es-ES')}`)].join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text], {type: 'text/plain;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = `BINGO - Registro ${new Date(state.startedAt).toISOString().slice(0, 10)} - ${state.id.slice(0, 8)}.txt`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Registro preparado para guardar');
});

// Pantalla completa, para proyectar el bingo.
if (document.fullscreenEnabled) {
  const fs = $('fullscreen');
  fs.hidden = false;
  fs.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen().catch(() => toast('No se ha podido activar la pantalla completa.'));
  });
  // Modo TV: a pantalla completa, el disco y el tablero se ven grandes para proyectarlos.
  document.addEventListener('fullscreenchange', () => {
    const on = Boolean(document.fullscreenElement);
    document.body.classList.toggle('tv', on);
    fs.innerHTML = `${icon(on ? 'shrink' : 'tv')}<span id="fullscreen-label">${on ? 'Salir del modo TV' : 'Modo TV'}</span>`;
    fs.title = on ? 'Salir de la pantalla completa (tecla F)' : 'Pantalla completa para proyectar (tecla F)';
    if (on && document.activeElement === fs) fs.blur(); // así la barra espaciadora sortea y no sale del modo TV
  });
}

// Atajos de teclado: Espacio sortea, P pausa, B comprueba un cartón y F activa el modo TV.
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (document.querySelector('dialog[open]') || e.target.closest?.('input, select, textarea, button, a, [contenteditable]')) return;
  const key = e.key.toLowerCase(), press = id => { if (!$(id).disabled && !$(id).hidden) $(id).click(); };
  if (key === ' ' || key === 'enter') { e.preventDefault(); press('draw'); }
  else if (key === 'p') { e.preventDefault(); press('play-toggle'); }
  else if (key === 'b') { e.preventDefault(); press('verify-open'); }
  else if (key === 'f') { e.preventDefault(); press('fullscreen'); }
});

// Al abrir de nuevo, la partida guardada se muestra y la música queda en pausa.
window.addEventListener('storage', e => {
  if (e.key !== GAME_KEY || !state || recording) return;
  try {
    const game = readGame();
    if (activePlayback && (game.id !== activePlayback.gameId || game.current !== activePlayback.number)) stopAudio();
    accept(game);
  } catch {}
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state && !busy && !recording && !importing && !importInFlight && audio.paused) refresh().catch(() => {});
});
function applyEdition() {
  document.title = EDICION.titulo;
  $('brand-sub').textContent = EDICION.lema;
  $('disc-edition').textContent = EDICION.disco;
  const picker = $('edition-switch');
  picker.innerHTML = Object.values(window.BINGO_EDICIONES).map(e => `<option value="${esc(e.id)}"${e.id === EDICION.id ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('');
  picker.addEventListener('change', () => { location.search = `?edicion=${encodeURIComponent(picker.value)}`; });
}
applyEdition();
(async function start() {
  try {
    const response = await fetch(EDICION.catalogo, {cache: 'no-cache'});
    if (!response.ok) throw new Error();
    catalog = await response.json();
  } catch {
    error('No se ha podido cargar la lista de canciones. Comprueba la conexión y recarga la página.');
    return;
  }
  songs = new Map(catalog.map(s => [s.number, s]));
  try { await refresh(); }
  catch (e) {
    files = new Map();
    try { accept(readGame()); } catch {}
    error(e.message);
  }
})();
