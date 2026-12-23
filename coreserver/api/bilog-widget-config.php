<?php
declare(strict_types=1);

$allowedOrigins = [
    'https://bilog.csmarin.com',
    'https://hub.csmarin.com',
    'https://csm-hub.ai.studio',
    'https://ais-dev-nnepheeweok5qygh3iety3-816525149063.asia-southeast1.run.app',
    'https://ais-pre-nnepheeweok5qygh3iety3-816525149063.asia-southeast1.run.app',
    'http://localhost:3000',
];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (is_string($origin) && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=300');
header('X-Content-Type-Options: nosniff');

echo json_encode([
    'projectId' => 'yttriferous-contact-lds98',
    'appId' => '1:786704679540:web:6f17b98ffab70814018721',
    'apiKey' => 'AIzaSyA6GXJJxi6QwETiQ7cwjXgmFdsqR3k0qdM',
    'authDomain' => 'yttriferous-contact-lds98.firebaseapp.com',
    'firestoreDatabaseId' => 'ai-studio-9918daf8-9ec1-48d9-a468-5a0bcbdd6ed2',
    'storageBucket' => 'yttriferous-contact-lds98.firebasestorage.app',
    'messagingSenderId' => '786704679540',
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
