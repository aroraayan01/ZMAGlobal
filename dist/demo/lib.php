<?php
// Shared by index.php and api.php. Opens the demo database and says what it contains.
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

// The database lives OUTSIDE the website folder, next to zma-mail.php:
//   /home/USER/zma-demo-data/zma-demo.sqlite   (site in /home/USER/public_html)
// It is built with tools/import.php. ZMA_DEMO_DB overrides the location.
function demo_db_path(): string {
    return getenv('ZMA_DEMO_DB') ?: dirname(__DIR__, 2) . '/zma-demo-data/zma-demo.sqlite';
}

function demo_db(): ?PDO {
    static $db = false;
    if ($db !== false) return $db;
    $path = demo_db_path();
    if (!is_file($path)) return $db = null;
    $db = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA query_only = 1; PRAGMA cache_size = -64000; PRAGMA temp_store = MEMORY; PRAGMA mmap_size = 268435456');
    return $db;
}

// What the demo gives away: the month and, per country, the operations and the columns it has.
function demo_config(): array {
    $db = demo_db();
    if (!$db) return ['month' => '', 'countries' => [], 'fields' => [], 'examples' => []];
    $month = (string) $db->query("SELECT v FROM meta WHERE k = 'month'")->fetchColumn();
    $countries = $fields = $examples = [];
    $hasTop = in_array('top_hs', array_column($db->query('PRAGMA table_info(coverage)')->fetchAll(), 'name'), true);
    foreach ($db->query('SELECT * FROM coverage WHERE rows > 0 ORDER BY country, op') as $r) {
        $countries[$r['country']][] = $r['op'];
        $fields[$r['country'] . '|' . $r['op']] = json_decode($r['fields'], true) ?: [];
        if ($hasTop && $r['top_hs'] !== '') $examples[$r['country'] . '|' . $r['op']] = $r['top_hs'];
    }
    return ['month' => $month, 'countries' => $countries, 'fields' => $fields, 'examples' => $examples];
}
