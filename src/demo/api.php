<?php
// Demo search API. Read-only; answers only for the countries, operations and month in the
// demo database. Visitors get summaries and at most 100 rows at a time, and can page through
// the first MAX_ROWS rows of any search.
//
//   GET api.php?action=search&country=Mexico&op=Imports&criteria=HS+Code&chips[]=8427
//   GET api.php?action=data&...same...&page=0&size=10&sort=date&dir=asc&col=partner&q=china
//
// From the command line, `php api.php warm` pre-computes the default search for every
// country so the first visitor doesn't wait.

declare(strict_types=1);
require __DIR__ . '/lib.php';

const MAX_ROWS = 1000;             // rows a visitor can page through per search
const RANK_LIMIT = 300;            // rows in each ranking table
const REQUESTS_PER_5_MIN = 150;    // per visitor IP
const CRITERIA = [
    'Imports' => ['HS Code' => 'hs', 'Importer' => 'company', 'Country of Origin' => 'partner', 'Supplier or Brand' => 'counterpart'],
    'Exports' => ['HS Code' => 'hs', 'Exporter' => 'company', 'Country of Destination' => 'partner', 'Buyer' => 'counterpart'],
];
const DATA_FIELDS = ['date', 'decl', 'customs', 'company_id', 'company', 'partner', 'qty', 'unit', 'hs', 'hs_desc', 'value',
    'product', 'counterpart', 'route', 'hs6', 'hs6_desc'];

$cli = PHP_SAPI === 'cli';
if (!$cli) {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');
}

function out(array $data, int $status = 200): void {
    if (PHP_SAPI !== 'cli') http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $error, int $status = 400): void { out(['ok' => false, 'error' => $error], $status); }

$db = demo_db();
if (!$db) fail('no_data', 503);
$config = demo_config();
$cacheDir = dirname(demo_db_path()) . '/cache';
if (!is_dir($cacheDir)) @mkdir($cacheDir, 0700, true);

// ------------------------------------------------------------------ CLI: warm the cache
if ($cli) {
    if (($argv[1] ?? '') !== 'warm') { fwrite(STDERR, "usage: php api.php warm\n"); exit(1); }
    foreach ($config['countries'] as $country => $ops) {
        foreach ($ops as $op) {
            $t = microtime(true);
            search(['country' => $country, 'op' => $op, 'criteria' => 'HS Code', 'chips' => []]);
            printf("%s %s: %.1fs\n", $country, $op, microtime(true) - $t);
        }
    }
    exit;
}

// ------------------------------------------------------------------ rate limit (per IP, file based)
function rate_ok(string $dir): bool {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $file = $dir . '/rate-' . substr(hash('sha256', $ip), 0, 16);
    $now = time();
    $fh = @fopen($file, 'c+');
    if (!$fh) return true;
    flock($fh, LOCK_EX);
    $hits = array_filter(json_decode(stream_get_contents($fh) ?: '[]', true) ?: [], fn($t) => $t > $now - 300);
    $ok = count($hits) < REQUESTS_PER_5_MIN;
    if ($ok) $hits[] = $now;
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode(array_values($hits)));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $ok;
}
if (!rate_ok($cacheDir)) fail('rate_limited', 429);

// ------------------------------------------------------------------ input
// A query value as a string; anything else (e.g. ?q[]=x) counts as empty.
function g(string $k, string $default = ''): string { $v = $_GET[$k] ?? $default; return is_string($v) ? $v : $default; }

function params(array $config): array {
    $country = g('country');
    $op = g('op');
    if (!in_array($op, $config['countries'][$country] ?? [], true)) fail('locked', 403);
    $criteria = g('criteria', 'HS Code');
    if (!isset(CRITERIA[$op][$criteria])) $criteria = 'HS Code';
    $chips = $_GET['chips'] ?? [];
    if (!is_array($chips)) $chips = [$chips];
    $chips = array_slice(array_values(array_unique(array_filter(array_map(
        fn($c) => is_string($c) ? mb_substr(trim($c), 0, 80) : '', $chips), fn($c) => $c !== ''))), 0, 10);
    return ['country' => $country, 'op' => $op, 'criteria' => $criteria, 'chips' => $chips];
}

function like(string $s): string { return '%' . strtr($s, ['\\' => '\\\\', '%' => '\\%', '_' => '\\_']) . '%'; }

// WHERE clause for a search.
// "HS description contains text": descriptions live in their own tables, once per code.
function desc_match(array $p, string $text, array &$args, bool $sixOnly = false): string {
    $args[] = like($text);
    $six = "hs6 IN (SELECT hs6 FROM hs6_descs WHERE d LIKE ? ESCAPE '\\')";
    if ($sixOnly) return $six;
    array_push($args, $p['country'], $p['op'], like($text));
    return "($six OR hs IN (SELECT hs FROM hs_descs WHERE country = ? AND op = ? AND d LIKE ? ESCAPE '\\'))";
}

// WHERE clause for a search.
function where(array $p): array {
    $sql = 'country = ? AND op = ?';
    $args = [$p['country'], $p['op']];
    if ($p['chips']) {
        $field = CRITERIA[$p['op']][$p['criteria']];
        $or = [];
        foreach ($p['chips'] as $chip) {
            if ($field === 'hs' && preg_match('/^\d{2,12}$/', $chip)) {
                $or[] = 'hs GLOB ?';           // prefix match that can use the index
                $args[] = $chip . '*';
            } elseif ($field === 'hs') {
                $or[] = '(' . desc_match($p, $chip, $args) . " OR product LIKE ? ESCAPE '\\')";
                $args[] = like($chip);
            } else {
                $or[] = "$field LIKE ? ESCAPE '\\'";
                $args[] = like($chip);
            }
        }
        $sql .= ' AND (' . implode(' OR ', $or) . ')';
    }
    return [$sql, $args];
}

// Descriptions for a list of HS codes: the country's own wording, else the 6-digit one.
function descs_for(array $p, array $codes): array {
    if (!$codes) return [];
    $db = demo_db();
    $out = [];
    foreach (array_chunk($codes, 400) as $chunk) {
        $in = rtrim(str_repeat('?, ', count($chunk)), ', ');
        $q = $db->prepare("SELECT hs, d FROM hs_descs WHERE country = ? AND op = ? AND hs IN ($in)");
        $q->execute(array_merge([$p['country'], $p['op']], $chunk));
        foreach ($q->fetchAll() as $r) $out[$r['hs']] = $r['d'];
        $six = array_values(array_unique(array_map(fn($c) => substr((string) $c, 0, 6), array_diff($chunk, array_keys($out)))));
        if ($six) {
            $q = $db->prepare('SELECT hs6, d FROM hs6_descs WHERE hs6 IN (' . rtrim(str_repeat('?, ', count($six)), ', ') . ')');
            $q->execute($six);
            $map = array_column($q->fetchAll(), 'd', 'hs6');
            foreach ($chunk as $c) if (!isset($out[$c]) && isset($map[substr((string) $c, 0, 6)])) $out[$c] = $map[substr((string) $c, 0, 6)];
        }
    }
    return $out;
}

function cached(string $key, callable $make) {
    global $cacheDir;
    $file = $cacheDir . '/q-' . sha1($key . '|' . filemtime(demo_db_path())) . '.json';
    if (is_file($file)) {
        $hit = json_decode((string) file_get_contents($file), true);
        if (is_array($hit)) return $hit;
    }
    $value = $make();
    @file_put_contents($file, json_encode($value, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), LOCK_EX);
    return $value;
}

// ------------------------------------------------------------------ search: cards + rankings
function search(array $p): array {
    global $config;
    return cached('search|' . json_encode($p), function () use ($p, $config) {
        $db = demo_db();
        [$w, $args] = where($p);
        $q = $db->prepare("SELECT COUNT(*) AS total, COALESCE(SUM(value), 0) AS value, COUNT(DISTINCT NULLIF(decl, '')) AS decl,
            COUNT(DISTINCT company) AS companies, COUNT(DISTINCT NULLIF(partner, '')) AS partners FROM records WHERE $w");
        $q->execute($args);
        $c = $q->fetch();
        $fields = $config['fields'][$p['country'] . '|' . $p['op']] ?? [];
        $rank = [];
        foreach (['hs' => 'hs', 'company' => 'company', 'partner' => 'partner', 'customs' => 'customs'] as $key => $col) {
            if ($key !== 'hs' && !in_array($col, $fields, true)) continue;
            $q = $db->prepare("SELECT $col AS label, SUM(value) AS v, COUNT(*) AS n FROM records WHERE $w AND $col <> ''
                GROUP BY $col ORDER BY v DESC, n DESC");
            $q->execute($args);
            $all = $q->fetchAll();
            $top = array_slice($all, 0, RANK_LIMIT);
            $d = $key === 'hs' ? descs_for($p, array_column($top, 'label')) : [];
            $rank[$key] = [
                'count' => count($all),
                'rows' => array_map(fn($r) => ['label' => $r['label'], 'value' => round((float) $r['v'], 2), 'n' => (int) $r['n'],
                    'desc' => $d[$r['label']] ?? ''], $top),
                // top 10 + everything else, for the chart
                'others' => round(array_sum(array_map(fn($r) => (float) $r['v'], array_slice($all, 10))), 2),
            ];
        }
        return ['ok' => true, 'fields' => $fields, 'cards' => [
            'total' => (int) $c['total'], 'value' => round((float) $c['value'], 2), 'declarations' => (int) $c['decl'],
            'companies' => (int) $c['companies'], 'destinations' => (int) $c['partners'],
        ], 'ranking' => $rank, 'max_rows' => MAX_ROWS];
    });
}

// ------------------------------------------------------------------ data: one page of rows
function data(array $p): array {
    global $config;
    $fields = $config['fields'][$p['country'] . '|' . $p['op']] ?? [];
    $show = array_values(array_intersect(DATA_FIELDS, $fields));
    $size = (int) g('size', '10');
    if (!in_array($size, [10, 20, 50, 100], true)) $size = 10;
    $sort = in_array(g('sort'), $show, true) ? g('sort') : 'date';
    if (!in_array($sort, $show, true)) $sort = 'id';
    $dir = g('dir') === 'desc' ? 'DESC' : 'ASC';
    $col = in_array(g('col'), $show, true) ? g('col') : '';
    $text = mb_substr(trim(g('q')), 0, 80);

    [$w, $args] = where($p);
    if ($text !== '') {
        $cols = $col !== '' ? [$col] : array_values(array_diff($show, ['qty', 'value']));
        $or = [];
        foreach ($cols as $c) {
            if ($c === 'hs_desc') $or[] = desc_match($p, $text, $args);
            elseif ($c === 'hs6_desc') $or[] = desc_match($p, $text, $args, true);
            else { $or[] = "$c LIKE ? ESCAPE '\\'"; $args[] = like($text); }
        }
        $w .= ' AND (' . implode(' OR ', $or) . ')';
    }
    $db = demo_db();
    // A visitor can see the first MAX_ROWS rows of a search (in date order); sorting and
    // paging happen inside that set, which keeps every page fast.
    $first = "SELECT * FROM records WHERE $w ORDER BY date, id LIMIT " . MAX_ROWS;
    $q = $db->prepare("SELECT COUNT(*) FROM (SELECT 1 FROM records WHERE $w LIMIT " . (MAX_ROWS + 1) . ')');
    $q->execute($args);
    $total = (int) $q->fetchColumn();
    $pages = max(1, (int) ceil(min($total, MAX_ROWS) / $size));
    $page = max(0, min((int) g('page', '0'), $pages - 1));
    $select = array_map(fn($c) => match ($c) {
        'hs_desc' => "COALESCE(h.d, h6.d, '') AS hs_desc",
        'hs6_desc' => "COALESCE(h6.d, '') AS hs6_desc",
        default => "r.$c AS $c",
    }, $show);
    $q = $db->prepare('SELECT ' . implode(', ', $select) . " FROM ($first) r
        LEFT JOIN hs_descs h ON h.country = r.country AND h.op = r.op AND h.hs = r.hs
        LEFT JOIN hs6_descs h6 ON h6.hs6 = r.hs6
        ORDER BY " . ($sort === 'id' ? 'r.id' : $sort) . " $dir, r.id LIMIT $size OFFSET " . ($page * $size));
    $q->execute($args);
    return ['ok' => true, 'columns' => $show, 'rows' => $q->fetchAll(PDO::FETCH_NUM), 'page' => $page, 'size' => $size,
        'total' => min($total, MAX_ROWS), 'more' => $total > MAX_ROWS];
}

$action = g('action');
try {
    if ($action === 'search') out(search(params($config)));
    if ($action === 'data') out(data(params($config)));
    fail('unknown_action');
} catch (Throwable $e) {
    error_log('ZMA demo api: ' . $e->getMessage());
    fail('server', 500);
}
