'use strict';
const $ = id => document.getElementById(id);
const audio = $('audio');
let state = null, tracks = [], busy = false, activePlayback = null, recording = false;
let selected = new Set(), importQueue = [], forcedImportNumber = null, importInFlight = false;
let toastTimer, lastVolume = 0.75;
const pad = n => String(n).padStart(2, '0');
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const time = sec => !Number.isFinite(sec) ? '0:00' : `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;
const heard = () => new Set((state?.history || []).map(x => x.number));
const remaining = () => tracks.filter(x => x.available && !heard().has(x.number));
const currentTrack = () => tracks.find(x => x.number === state?.current);

function toast(message) {
  clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
}
function error(message) { $('banner').textContent = message; $('banner').hidden = false; }
function clearError() { $('banner').hidden = true; }
async function request(path, options = {}) {
  const response = await fetch(path, {cache:'no-store', ...options});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No se ha podido completar la operación.');
  return data;
}
function accept(data) {
  const differentGame = state && state.id !== data.game.id;
  if (differentGame) { audio.pause(); activePlayback = null; selected.clear(); }
  state = data.game; tracks = data.tracks;
  $('library-location').textContent = `Carpeta de canciones: ${data.musicFolder}`;
  render();
}
async function refresh() { accept(await request('/api/state')); }
async function command(action, fields = {}) {
  const gameId = state.id;
  const data = await request('/api/game', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({action, gameId, ...fields})});
  accept(data);
}
function setBusy(value) { busy = value; renderControls(); }
function renderControls() {
  if (!state) return;
  const left = remaining().length;
  $('draw').disabled = busy || recording || left === 0;
  $('draw-label').textContent = busy ? 'Preparando…' : left === 0 ? 'Todas han sonado' : state.history.length || state.current ? 'Siguiente al azar' : 'Empezar bingo';
  $('draw-note').textContent = left === 0 ? 'Puedes añadir más canciones o empezar una nueva partida.' : 'Una canción al azar. Ninguna repetida.';
  $('play-toggle').disabled = busy || !currentTrack()?.available;
  $('export').disabled = !state.history.length;
  $('confirm-new').disabled = busy || recording;
  $('new-game').disabled = busy || recording;
  $('verify-open').disabled = busy || recording;
}
function render() {
  if (!state) return;
  const available = tracks.filter(x => x.available).length;
  $('library-badge').textContent = `${available}/50`;
  $('stat-played').textContent = pad(state.history.length);
  $('stat-left').textContent = pad(remaining().length);
  $('stat-available').textContent = pad(available);
  $('history-count').textContent = state.history.length;
  $('library-summary').textContent = `${available} disponibles · ${50 - available} por añadir. El orden corresponde a tu PDF.`;
  const track = currentTrack();
  if (track) {
    $('song-title').textContent = track.title;
    $('song-artist').textContent = track.artist;
    $('disc-caption').textContent = 'CANCIÓN';
    $('disc-number').textContent = pad(track.number);
  } else {
    $('song-title').innerHTML = 'Que empiece<br>la música.';
    $('song-artist').textContent = `${available} canciones. Una sorpresa en cada turno.`;
    $('disc-caption').textContent = 'BINGO'; $('disc-number').textContent = '♪';
  }
  const started = new Date(state.startedAt);
  $('session-label').textContent = state.history.length
    ? `Partida del ${started.toLocaleDateString('es-ES')} · ${state.history.length} canciones registradas`
    : 'Partida nueva · Todo preparado';
  renderControls(); renderHistory(); updatePlaybackUI();
  if ($('library-dialog').open) renderLibrary();
}
function updatePlaybackUI() {
  const playing = !audio.paused && !audio.ended;
  document.body.classList.toggle('is-playing', playing);
  $('play-toggle').innerHTML = icon(playing ? 'pause' : 'play');
  $('play-toggle').setAttribute('aria-label', playing ? 'Pausar canción' : 'Reproducir canción');
  $('playback-status').textContent = !state?.current ? 'LISTO PARA JUGAR' : audio.ended ? 'CANCIÓN TERMINADA' : playing ? 'SONANDO AHORA' : 'EN PAUSA · LISTA PARA SONAR';
}
function renderHistory() {
  const list = $('history-list'), query = norm($('history-search').value);
  if (!state.history.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-icon">${icon('note')}</div><h3>La primera está por llegar</h3><p>Pulsa «Empezar bingo». Aquí aparecerán las canciones que vayan sonando.</p><span class="empty-dots"><i></i><i></i><i></i></span></div>`;
    return;
  }
  const items = state.history.slice().reverse().filter(s => norm(`${s.title} ${s.artist} ${pad(s.number)}`).includes(query));
  list.innerHTML = items.length ? items.map(s => `<div class="history-row${s.number === state.current ? ' current' : ''}"><div class="history-number" title="Número en el PDF">${pad(s.number)}</div><div class="history-track"><strong>${esc(s.title)}</strong><small>${esc(s.artist)}</small></div><div class="history-meta"><span class="heard-check">✓</span>Turno ${pad(s.order)} · ${new Date(s.heardAt).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}</div></div>`).join('') : '<p class="no-match">No aparece en las canciones que han sonado.</p>';
}
async function playCurrent() {
  const track = currentTrack();
  if (!track?.available) { error('El archivo de esta canción no está disponible. Añádelo desde la biblioteca.'); return; }
  if (!activePlayback || activePlayback.number !== track.number || activePlayback.gameId !== state.id) {
    activePlayback = {number:track.number, gameId:state.id};
    audio.src = `/media/${track.number}`;
    $('time-current').textContent = '0:00'; $('time-total').textContent = '0:00'; $('seek').value = 0;
  }
  try { await audio.play(); clearError(); }
  catch { error('Pulsa el botón de reproducir para iniciar el audio. Si no suena, comprueba el archivo en la biblioteca.'); updatePlaybackUI(); }
}
async function drawNext() {
  if (busy || recording || !remaining().length) return;
  setBusy(true); audio.pause(); clearError();
  try { await command('next'); await playCurrent(); }
  catch(e) { error(e.message); }
  finally { setBusy(false); }
}
$('draw').addEventListener('click', drawNext);
$('play-toggle').addEventListener('click', async () => {
  if (!audio.paused && !audio.ended) audio.pause();
  else await playCurrent();
});
audio.addEventListener('playing', async () => {
  updatePlaybackUI();
  const started = activePlayback;
  if (!started || started.gameId !== state.id || heard().has(started.number) || recording) return;
  recording = true; renderControls(); $('save-status').textContent = 'Guardando…';
  try {
    await command('heard', {number:started.number});
    $('save-status').textContent = 'Partida guardada';
  } catch(e) {
    audio.pause(); $('save-status').textContent = 'Registro pendiente';
    error(`No se ha podido anotar la canción: ${e.message} Pulsa reproducir para volver a intentarlo.`);
  } finally { recording = false; renderControls(); }
});
audio.addEventListener('pause', updatePlaybackUI);
audio.addEventListener('ended', () => {
  updatePlaybackUI();
  if ($('auto-next').checked && !$('verify-dialog').open && !$('new-dialog').open && !$('library-dialog').open) drawNext();
});
audio.addEventListener('error', () => { if (activePlayback) error('No se puede reproducir este archivo. Prueba otro formato o comprueba que la canción se abre en tu ordenador.'); updatePlaybackUI(); });
audio.addEventListener('loadedmetadata', () => { $('time-total').textContent = time(audio.duration); $('seek').disabled = !Number.isFinite(audio.duration); });
audio.addEventListener('timeupdate', () => {
  $('time-current').textContent = time(audio.currentTime);
  if (Number.isFinite(audio.duration) && audio.duration > 0) $('seek').value = Math.round(audio.currentTime / audio.duration * 1000);
});
$('seek').addEventListener('input', () => { if (Number.isFinite(audio.duration)) audio.currentTime = Number($('seek').value) / 1000 * audio.duration; });
audio.volume = 0.75;
$('volume').addEventListener('input', () => { audio.volume = Number($('volume').value); if (audio.volume > 0) lastVolume = audio.volume; $('mute').setAttribute('aria-label', audio.volume ? 'Silenciar' : 'Activar sonido'); });
$('mute').addEventListener('click', () => { audio.volume = audio.volume ? 0 : lastVolume; $('volume').value = audio.volume; $('mute').setAttribute('aria-label', audio.volume ? 'Silenciar' : 'Activar sonido'); });
$('history-search').addEventListener('input', renderHistory);

// The card checker compares the current game's recorded songs, not the available files.
function renderVerifier() {
  const q = norm($('verify-search').value);
  const visible = tracks.filter(t => norm(`${t.title} ${t.artist} ${pad(t.number)}`).includes(q));
  $('verify-tracks').innerHTML = visible.map(t => `<label class="verify-track"><input type="checkbox" data-number="${t.number}" ${selected.has(t.number) ? 'checked' : ''}><span class="verify-n">${pad(t.number)}</span><span><strong>${esc(t.title)}</strong><small>${esc(t.artist)}</small></span></label>`).join('') || '<p class="no-match">No se ha encontrado esa canción.</p>';
  $('selection-count').textContent = `${selected.size} seleccionada${selected.size === 1 ? '' : 's'}`;
  $('check-card').disabled = selected.size === 0;
}
function invalidateResult() { $('verify-result').hidden = true; }
function applyNumbers() {
  const raw = $('card-numbers').value.trim();
  const values = raw ? raw.split(/[\s,;]+/) : [];
  if (values.some(n => !/^\d{1,2}$/.test(n) || Number(n) < 1 || Number(n) > 50)) {
    $('number-error').textContent = 'Escribe números del 01 al 50, separados por comas o espacios.';
    return false;
  }
  selected = new Set(values.map(Number)); $('number-error').textContent = ''; invalidateResult(); renderVerifier(); return true;
}
$('verify-open').addEventListener('click', async () => {
  audio.pause(); clearError();
  try { await refresh(); } catch(e) { error(e.message); return; }
  invalidateResult(); renderVerifier(); $('verify-dialog').showModal();
});
$('verify-search').addEventListener('input', renderVerifier);
$('apply-numbers').addEventListener('click', applyNumbers);
$('card-numbers').addEventListener('input', () => { invalidateResult(); $('number-error').textContent = ''; });
$('card-numbers').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyNumbers(); } });
$('verify-tracks').addEventListener('change', e => {
  const n = Number(e.target.dataset.number); if (!n) return;
  if (e.target.checked) selected.add(n); else selected.delete(n);
  $('card-numbers').value = [...selected].sort((a,b) => a-b).map(pad).join(', ');
  $('number-error').textContent = ''; invalidateResult(); renderVerifier();
});
$('clear-card').addEventListener('click', () => { selected.clear(); $('card-numbers').value = ''; $('number-error').textContent = ''; invalidateResult(); renderVerifier(); });
$('check-card').addEventListener('click', async () => {
  // Apply any numbers edited since the last selection before validating.
  if (!applyNumbers() || !selected.size) return;
  try { await refresh(); } catch(e) { error(e.message); return; }
  const played = heard(), chosen = tracks.filter(t => selected.has(t.number));
  const missing = chosen.filter(t => !played.has(t.number));
  const result = $('verify-result'); result.classList.toggle('invalid', missing.length > 0);
  result.innerHTML = `<h3>${missing.length ? `Falta${missing.length === 1 ? '' : 'n'} ${missing.length} por sonar` : '¡Todas han sonado!'}</h3><p>${missing.length ? 'Este cartón todavía no tiene todas sus canciones registradas.' : `Las ${chosen.length} canciones seleccionadas están en el registro de esta partida.`}</p><ul>${chosen.map(t => `<li class="${played.has(t.number) ? '' : 'missing'}">${played.has(t.number) ? '✓' : '○'} ${pad(t.number)} · ${esc(t.title)} ${played.has(t.number) ? '· Ha sonado' : '· NO ha sonado'}</li>`).join('')}</ul>`;
  result.hidden = false; result.scrollIntoView({block:'nearest',behavior:'smooth'});
});

// Adding audio copies it into the user's existing BINGO folder, never into a cloud account.
function renderLibrary() {
  $('library-list').innerHTML = tracks.map(t => `<div class="library-row"><span class="track-n">${pad(t.number)}</span><div class="track-info"><strong>${esc(t.title)}</strong><small>${esc(t.artist)} · ${esc(t.language)}</small></div>${t.available ? `<span class="ready-tag">${icon('check')}Lista</span>` : `<button class="button subtle add-one" data-add="${t.number}">Añadir</button>`}</div>`).join('');
}
$('library-open').addEventListener('click', async () => {
  try { await refresh(); renderLibrary(); $('library-dialog').showModal(); }
  catch(e) { error(e.message); }
});
$('refresh-library').addEventListener('click', async () => { try { await refresh(); toast('Biblioteca actualizada'); } catch(e) { error(e.message); } });
$('import-many').addEventListener('click', () => { forcedImportNumber = null; $('file-input').multiple = true; $('file-input').value = ''; $('file-input').click(); });
$('library-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-add]'); if (!btn) return;
  forcedImportNumber = Number(btn.dataset.add); $('file-input').multiple = false; $('file-input').value = ''; $('file-input').click();
});
function guessTrack(file) {
  if (forcedImportNumber) return forcedImportNumber;
  const basename = file.name.replace(/\.[^.]+$/, '');
  const byTitle = tracks.filter(t => norm(basename).includes(norm(t.title)));
  if (byTitle.length === 1) return byTitle[0].number;
  const leading = basename.match(/^(\d{1,2})\s*[-_. ]/);
  return leading && Number(leading[1]) >= 1 && Number(leading[1]) <= 50 ? Number(leading[1]) : null;
}
function showNextImport() {
  if (!importQueue.length) { if ($('assign-dialog').open) $('assign-dialog').close(); forcedImportNumber = null; return; }
  const file = importQueue[0], guess = guessTrack(file);
  const missing = tracks.filter(t => !t.available);
  if (!missing.length) { importQueue = []; $('assign-dialog').close(); toast('Las 50 canciones ya están preparadas'); return; }
  $('import-filename').textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB${importQueue.length > 1 ? ` · ${importQueue.length} archivos por revisar` : ''}`;
  $('assign-track').innerHTML = '<option value="">Elige la canción que contiene el archivo</option>' + missing.map(t => `<option value="${t.number}">${pad(t.number)} · ${esc(t.title)} — ${esc(t.artist)}</option>`).join('');
  $('assign-track').value = missing.some(t => t.number === guess) ? String(guess) : '';
  $('assign-confirm').disabled = !$('assign-track').value;
  $('assign-confirm').textContent = 'Añadir canción';
  if (!$('assign-dialog').open) $('assign-dialog').showModal();
}
$('file-input').addEventListener('change', () => { importQueue = Array.from($('file-input').files); showNextImport(); });
$('assign-track').addEventListener('change', () => { $('assign-confirm').disabled = !$('assign-track').value || importInFlight; });
$('assign-skip').addEventListener('click', () => { if (importInFlight) return; importQueue.shift(); forcedImportNumber = null; showNextImport(); });
$('assign-confirm').addEventListener('click', async () => {
  if (importInFlight || !importQueue.length || !$('assign-track').value) return;
  const file = importQueue[0], number = Number($('assign-track').value), ext = '.' + file.name.split('.').pop().toLowerCase();
  importInFlight = true; $('assign-confirm').disabled = true; $('assign-confirm').textContent = 'Guardando…'; $('assign-skip').disabled = true;
  try {
    const data = await request(`/api/import?number=${number}&ext=${encodeURIComponent(ext)}`, {method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file});
    accept(data); toast(`${pad(number)} · ${tracks.find(t => t.number === number).title} añadida`);
    importQueue.shift(); forcedImportNumber = null;
  } catch(e) { toast(e.message); }
  finally { importInFlight = false; $('assign-skip').disabled = false; showNextImport(); }
});
$('assign-dialog').addEventListener('cancel', e => { if (importInFlight) e.preventDefault(); else importQueue = []; });
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.close === 'assign-dialog') { if (importInFlight) return; importQueue = []; }
  $(button.dataset.close).close();
}));

$('new-game').addEventListener('click', () => { audio.pause(); $('new-dialog').showModal(); });
$('confirm-new').addEventListener('click', async () => {
  if (busy || recording) return;
  setBusy(true); audio.pause(); activePlayback = null; audio.removeAttribute('src'); audio.load();
  try {
    await command('new'); selected.clear(); $('card-numbers').value = ''; $('history-search').value = '';
    $('time-current').textContent = '0:00'; $('time-total').textContent = '0:00'; $('seek').value = 0; $('seek').disabled = true;
    $('save-status').textContent = 'Guardado automático'; render(); $('new-dialog').close(); clearError(); toast('Nueva partida preparada');
  } catch(e) { error(e.message); }
  finally { setBusy(false); }
});
$('export').addEventListener('click', () => {
  const text = ['BINGO MUSICAL - REGISTRO DE LA PARTIDA', `Inicio: ${new Date(state.startedAt).toLocaleString('es-ES')}`, `Partida: ${state.id}`, `Canciones que han sonado: ${state.history.length}`, '', ...state.history.map(t => `Turno ${pad(t.order)} | PDF ${pad(t.number)} | ${t.title} | ${t.artist} | ${new Date(t.heardAt).toLocaleTimeString('es-ES')}`)].join('\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + text],{type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a'); link.href = url; link.download = `BINGO - Registro ${new Date(state.startedAt).toISOString().slice(0,10)} - ${state.id.slice(0,8)}.txt`; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Registro preparado para guardar');
});

// Do not resume audio automatically on reopening. Keep the saved game visible.
refresh().catch(() => { $('draw').disabled = true; error('No se puede conectar con BINGO. Cierra esta pestaña y abre de nuevo la aplicación BINGO.'); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !recording && audio.paused) refresh().catch(() => {}); });
