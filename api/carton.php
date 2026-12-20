<?php
// Reparte los cartones del móvil de cada fiesta en orden: 10000, 10001, 10002…
// Cada invitado que escanea el QR de la sala (carton/?sala=N3AGL) pide aquí su número, así que dos
// invitados nunca sacan el mismo cartón. Solo se guarda, por cada QR de sala, el último número
// repartido: ningún dato de nadie. Si el móvil no puede preguntar, sortea uno del 50000 al 99999.
declare(strict_types=1);

const DESDE = 10000;
const HASTA = 49999;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function responde(int $estado, array $datos): void
{
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

// Los contadores van fuera de la carpeta de la web (no se pueden descargar y no se borran al
// publicar una versión nueva). Solo si ahí no se puede escribir, van en api/datos, que no se sirve.
function carpeta(): ?string
{
    $raiz = rtrim((string)($_SERVER['DOCUMENT_ROOT'] ?? ''), '/');
    $opciones = [];
    if ($raiz !== '') $opciones[] = dirname($raiz) . '/cantalinea-datos/salas';
    $opciones[] = __DIR__ . '/datos/salas';
    foreach ($opciones as $dir) {
        if ((is_dir($dir) || @mkdir($dir, 0700, true)) && is_writable($dir)) return $dir;
    }
    return null;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    responde(405, ['error' => 'Solo se puede pedir con POST.']);
}
// Edición (C, N, V o R), tamaño (3, 4 o 5) y serie (3 caracteres sin I, O, 0 ni 1): N3AGL
$sala = strtoupper(trim((string)($_POST['sala'] ?? '')));
if (!preg_match('/^[CNVR][345][A-HJ-NP-Z2-9]{3}$/', $sala)) responde(400, ['error' => 'QR de sala no válido.']);

$dir = carpeta();
$f = $dir ? @fopen($dir . '/' . $sala . '.txt', 'c+') : false;
if (!$f || !flock($f, LOCK_EX)) responde(503, ['error' => 'Ahora no se puede repartir el cartón.']);

$ultimo = (int)trim((string)stream_get_contents($f));
$n = $ultimo >= DESDE ? $ultimo + 1 : DESDE;
if ($n > HASTA) {
    flock($f, LOCK_UN);
    fclose($f);
    responde(409, ['error' => 'Ya se han repartido todos los cartones de esta sala.']);
}
ftruncate($f, 0);
rewind($f);
fwrite($f, (string)$n);
fflush($f);
flock($f, LOCK_UN);
fclose($f);
responde(200, ['n' => $n]);
