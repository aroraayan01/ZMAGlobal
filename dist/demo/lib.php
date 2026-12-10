<?php
// Shared by index.php and api.php: settings, the MySQL connection, the demo session.
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

const DEMO_MINUTES = 60;   // how long one demo session lasts after the sign-up (1 hour)

// Settings live OUTSIDE the website folder, next to zma-mail.php:
//   /home/USER/zma-demo-db.php   (site in /home/USER/public_html)
// ZMA_DEMO_CONFIG overrides the location.
function demo_settings(): array {
    static $s = null;
    if ($s !== null) return $s;
    $file = getenv('ZMA_DEMO_CONFIG') ?: dirname(__DIR__, 2) . '/zma-demo-db.php';
    $s = is_file($file) ? (require $file) : [];
    $s += ['host' => 'localhost', 'port' => 3306, 'name' => '', 'user' => '', 'pass' => '', 'prefix' => 'zma_demo_',
        'cache_dir' => dirname($file) . '/zma-demo-cache'];
    return $s;
}

// Table name with the configured prefix, e.g. t('records') -> `zma_demo_records`.
function t(string $name): string { return '`' . demo_settings()['prefix'] . $name . '`'; }

function demo_db(): ?PDO {
    static $db = false;
    if ($db !== false) return $db;
    $s = demo_settings();
    if ($s['name'] === '' || $s['user'] === '') return $db = null;
    try {
        $db = new PDO("mysql:host={$s['host']};port={$s['port']};dbname={$s['name']};charset=utf8mb4", $s['user'], $s['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
    } catch (Throwable $e) {
        error_log('ZMA demo: database connection failed: ' . $e->getMessage());
        $db = null;
    }
    return $db;
}

// What the demo gives away: the month and, per country, the operations and the columns it has.
function demo_config(): array {
    $empty = ['month' => '', 'countries' => [], 'fields' => [], 'examples' => [], 'months' => []];
    $db = demo_db();
    if (!$db) return $empty;
    try {
        $month = (string) $db->query('SELECT v FROM ' . t('meta') . " WHERE k = 'month'")->fetchColumn();
        $countries = $fields = $examples = $months = [];
        foreach ($db->query('SELECT * FROM ' . t('coverage') . ' WHERE `rows` > 0 ORDER BY country, op') as $r) {
            $countries[$r['country']][] = $r['op'];
            $fields[$r['country'] . '|' . $r['op']] = json_decode($r['fields'], true) ?: [];
            if ($r['top_hs'] !== '') $examples[$r['country'] . '|' . $r['op']] = $r['top_hs'];
            // Each country/operation covers its own month (e.g. US exports: December).
            $months[$r['country'] . '|' . $r['op']] = ($r['month'] ?? '') !== '' ? $r['month'] : $month;
        }
        return ['month' => $month, 'countries' => $countries, 'fields' => $fields, 'examples' => $examples, 'months' => $months];
    } catch (Throwable $e) {
        error_log('ZMA demo: ' . $e->getMessage());
        return $empty;
    }
}

function demo_cache_dir(): string {
    $dir = demo_settings()['cache_dir'];
    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    return $dir;
}

// ---------------------------------------------------------------- the demo session
// Access is granted by the sign-up form (index.php) and lasts DEMO_MINUTES from then.
function demo_session(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('zmademo');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

// 'none' (never signed up), 'active' or 'expired', plus the seconds left.
function demo_access(): array {
    demo_session();
    $started = (int) ($_SESSION['demo_started'] ?? 0);
    if (!$started) return ['state' => 'none', 'left' => 0];
    $left = $started + DEMO_MINUTES * 60 - time();
    return $left > 0 ? ['state' => 'active', 'left' => $left] : ['state' => 'expired', 'left' => 0];
}

// A small per-IP limiter shared by the sign-up form and the API.
function rate_ok(string $bucket, int $max, int $seconds): bool {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $file = demo_cache_dir() . '/rate-' . $bucket . '-' . substr(hash('sha256', $ip), 0, 16);
    $now = time();
    $fh = @fopen($file, 'c+');
    if (!$fh) return true;
    flock($fh, LOCK_EX);
    $hits = array_filter(json_decode(stream_get_contents($fh) ?: '[]', true) ?: [], fn($t) => $t > $now - $seconds);
    $ok = count($hits) < $max;
    if ($ok) $hits[] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode(array_values($hits)));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $ok;
}
