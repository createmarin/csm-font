<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

const TIMETREE_ALIAS = 'bilog_csm';
const CACHE_TTL_SEC = 60;

$force = isset($_GET['refresh']) && $_GET['refresh'] === '1';
header('Cache-Control: ' . ($force ? 'no-store' : 'public, max-age=30'));

$cacheFile = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'csm_hub_bilog_upcoming.json';

function sanitize_https_url($raw): string {
    if (!is_string($raw)) {
        return '';
    }
    $trimmed = trim($raw);
    return preg_match('/^https:\/\/[^\s]+$/i', $trimmed) === 1 ? $trimmed : '';
}

function mb_slice(string $str, int $max): string {
    if (function_exists('mb_substr')) {
        return mb_substr($str, 0, $max, 'UTF-8');
    }
    return substr($str, 0, $max);
}

function http_get_json(string $url): ?array {
    $userAgent = 'Mozilla/5.0 (compatible; CSM-Hub/1.0; +https://hub.csmarin.com/)';
    $headers = [
        'User-Agent: ' . $userAgent,
        'X-Timetreea: web/2.1.0/ja',
        'Accept: application/json',
    ];
    $body = false;

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_USERAGENT => $userAgent,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_ENCODING => '',
                CURLOPT_TIMEOUT => 8,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_SSL_VERIFYPEER => true,
            ]);
            $res = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($res !== false && $status >= 200 && $status < 300) {
                $body = $res;
            }
        }
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method' => 'GET',
                'header' => implode("\r\n", $headers) . "\r\n",
                'timeout' => 8,
            ],
        ]);
        $res = @file_get_contents($url, false, $ctx);
        if ($res !== false) {
            $body = $res;
        }
    }

    if (!is_string($body) || $body === '') {
        return null;
    }

    $decoded = json_decode($body, true);
    return is_array($decoded) ? $decoded : null;
}

function read_cache(string $file): ?array {
    if (!is_file($file)) {
        return null;
    }
    $raw = @file_get_contents($file);
    if (!is_string($raw) || $raw === '') {
        return null;
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : null;
}

$cached = read_cache($cacheFile);
$nowMs = (int) round(microtime(true) * 1000);

if (!$force && $cached !== null && isset($cached['fetchedAt']) && ($nowMs - (int) $cached['fetchedAt']) < CACHE_TTL_SEC * 1000) {
    $upcoming = is_array($cached['upcoming'] ?? null) ? $cached['upcoming'] : [];
    echo json_encode([
        'next' => $upcoming[0] ?? null,
        'upcoming' => $upcoming,
        'calendarOverview' => (string) ($cached['calendarOverview'] ?? ''),
        'fetchedAt' => (int) $cached['fetchedAt'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$from = $nowMs - 24 * 60 * 60 * 1000;
$to = $nowMs + 90 * 24 * 60 * 60 * 1000;

$eventsUrl = sprintf(
    'https://timetreeapp.com/api/v2/public_calendars/%s/public_events?from=%d&to=%d&limit=50',
    TIMETREE_ALIAS,
    $from,
    $to
);
$calendarUrl = sprintf(
    'https://timetreeapp.com/api/v2/public_calendars/%s',
    TIMETREE_ALIAS
);

$eventsData = http_get_json($eventsUrl);
if ($eventsData === null) {
    if ($cached !== null) {
        $upcoming = is_array($cached['upcoming'] ?? null) ? $cached['upcoming'] : [];
        echo json_encode([
            'next' => $upcoming[0] ?? null,
            'upcoming' => $upcoming,
            'calendarOverview' => (string) ($cached['calendarOverview'] ?? ''),
            'fetchedAt' => (int) ($cached['fetchedAt'] ?? $nowMs),
            'stale' => true,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    http_response_code(502);
    echo json_encode([
        'next' => null,
        'upcoming' => [],
        'calendarOverview' => '',
        'error' => 'TimeTreeカレンダーの予定を取得できませんでした。',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$calendarOverview = (string) ($cached['calendarOverview'] ?? '');
$calendarData = http_get_json($calendarUrl);
if (is_array($calendarData['public_calendar'] ?? null) && is_string($calendarData['public_calendar']['overview'] ?? null)) {
    $calendarOverview = trim(str_replace("\r\n", "\n", $calendarData['public_calendar']['overview']));
}

$jst = new DateTimeZone('Asia/Tokyo');
$utc = new DateTimeZone('UTC');
$todayJst = (new DateTimeImmutable('now', $jst))->format('Y-m-d');

$rawEvents = is_array($eventsData['public_events'] ?? null) ? $eventsData['public_events'] : [];
$parsed = [];

foreach ($rawEvents as $ev) {
    if (!is_array($ev) || !is_string($ev['title'] ?? null) || !is_numeric($ev['start_at'] ?? null)) {
        continue;
    }
    if (isset($ev['status']) && (int) $ev['status'] !== 1) {
        continue;
    }

    $title = trim($ev['title']);
    if ($title === '') {
        continue;
    }

    // Skip generic recurring placeholder
    if (is_array($ev['recurrences'] ?? null) && count($ev['recurrences']) > 0 && $title === 'Bilog記事更新予定') {
        continue;
    }

    $startAtSec = (int) floor(((float) $ev['start_at']) / 1000);
    $dt = (new DateTimeImmutable('@' . $startAtSec))->setTimezone(!empty($ev['all_day']) ? $utc : $jst);

    $publishDate = $dt->format('Y-m-d');
    $publishTime = !empty($ev['all_day']) ? '18:00' : $dt->format('H:i');

    if ($publishDate < $todayJst) {
        continue;
    }

    $labelName = '';
    if (is_array($ev['public_calendar_label'] ?? null) && is_string($ev['public_calendar_label']['name'] ?? null)) {
        $labelName = mb_slice(trim($ev['public_calendar_label']['name']), 40);
    }

    $parsed[] = [
        'id' => (string) ($ev['id'] ?? ($publishDate . '-' . $title)),
        'title' => mb_slice($title, 120),
        'publishDate' => $publishDate,
        'publishTime' => $publishTime,
        'headline' => is_string($ev['headline'] ?? null) ? mb_slice(trim($ev['headline']), 200) : '',
        'note' => is_string($ev['note'] ?? null) ? mb_slice(trim($ev['note']), 600) : '',
        'overview' => is_string($ev['overview'] ?? null) ? mb_slice(trim($ev['overview']), 600) : '',
        'labelName' => $labelName,
        'linkUrl' => sanitize_https_url($ev['link_url'] ?? null),
        'url' => sanitize_https_url($ev['url'] ?? null),
    ];
}

usort($parsed, static function (array $a, array $b): int {
    return strcmp($a['publishDate'] . 'T' . $a['publishTime'], $b['publishDate'] . 'T' . $b['publishTime']);
});

$payload = [
    'fetchedAt' => $nowMs,
    'upcoming' => $parsed,
    'calendarOverview' => $calendarOverview,
];
@file_put_contents($cacheFile, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);

echo json_encode([
    'next' => $parsed[0] ?? null,
    'upcoming' => $parsed,
    'calendarOverview' => $calendarOverview,
    'fetchedAt' => $nowMs,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
