<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed.'], JSON_UNESCAPED_UNICODE);
    exit;
}

// Read secret strictly from server environment or an untracked local file on CoreServer:
//   <?php return 'YOUR_TURNSTILE_SECRET_KEY';
$secret = getenv('TURNSTILE_SECRET_KEY');
if (!is_string($secret) || trim($secret) === '') {
    $localSecretFile = __DIR__ . '/turnstile-secret.local.php';
    if (is_file($localSecretFile)) {
        $loaded = require $localSecretFile;
        if (is_string($loaded)) {
            $secret = $loaded;
        }
    }
}
$secret = is_string($secret) ? trim($secret) : '';

if ($secret === '') {
    http_response_code(503);
    echo json_encode(['ok' => false, 'error' => 'Turnstile secret key is not configured.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawBody = file_get_contents('php://input');
$data = is_string($rawBody) ? json_decode($rawBody, true) : null;
$token = is_array($data) && is_string($data['token'] ?? null) ? trim($data['token']) : '';

if ($token === '' || strlen($token) > 2048) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Missing or invalid Turnstile token.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$postFields = http_build_query([
    'secret' => $secret,
    'response' => $token,
    'remoteip' => $_SERVER['HTTP_CF_CONNECTING_IP'] ?? ($_SERVER['REMOTE_ADDR'] ?? ''),
]);

$responseBody = false;
if (function_exists('curl_init')) {
    $ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    if ($ch !== false) {
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $postFields,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 8,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        ]);
        $res = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($res !== false && $status >= 200 && $status < 300) {
            $responseBody = $res;
        }
    }
} else {
    $ctx = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
            'content' => $postFields,
            'timeout' => 8,
        ],
    ]);
    $responseBody = @file_get_contents('https://challenges.cloudflare.com/turnstile/v0/siteverify', false, $ctx);
}

if (!is_string($responseBody) || $responseBody === '') {
    http_response_code(502);
    echo json_encode(['ok' => false, 'error' => 'Turnstile verification service unavailable.'], JSON_UNESCAPED_UNICODE);
    exit;
}

$result = json_decode($responseBody, true);
$ok = is_array($result) && !empty($result['success']);

if (!$ok) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Turnstile verification failed.'], JSON_UNESCAPED_UNICODE);
    exit;
}

echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
