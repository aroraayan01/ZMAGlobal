<?php
// Turns the database built by tools/import.php into MySQL import files for phpMyAdmin.
//
//   php tools/export-mysql.php <zma-demo.sqlite> <output folder> [--rows=300000] [--prefix=zma_demo_]
//
// Writes zma-demo-01.sql.gz, zma-demo-02.sql.gz, ... Import them IN ORDER with phpMyAdmin
// (Import tab, one file at a time) or with the mysql command line. Each part is small
// enough for phpMyAdmin's usual upload limit. Part 01 creates the tables (dropping old
// demo tables first); the last part adds the indexes.

declare(strict_types=1);
ini_set('memory_limit', '-1');
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

[$self, $src, $outDir] = array_pad($argv, 3, '');
$rowsPerPart = 300000;
$prefix = 'zma_demo_';
foreach ($argv as $a) {
    if (preg_match('/^--rows=(\d+)$/', $a, $m)) $rowsPerPart = max(10000, (int) $m[1]);
    if (preg_match('/^--prefix=([a-z0-9_]*)$/i', $a, $m)) $prefix = $m[1];
}
if (!is_file($src) || $outDir === '') { fwrite(STDERR, "usage: php tools/export-mysql.php <db.sqlite> <out folder> [--rows=N] [--prefix=P]\n"); exit(1); }
if (!is_dir($outDir)) mkdir($outDir, 0777, true);
foreach (glob($outDir . '/zma-demo-*.sql.gz') as $old) unlink($old);

$db = new PDO('sqlite:' . $src, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

// MySQL string literal (backslash escaping, the MySQL default).
function q($v): string {
    if ($v === null) return 'NULL';
    if (is_int($v) || is_float($v)) return is_finite((float) $v) ? (string) $v : '0';
    return "'" . strtr((string) $v, ["\\" => "\\\\", "'" => "\\'", "\0" => "\\0", "\n" => "\\n", "\r" => "\\r", "\x1a" => "\\Z"]) . "'";
}

$T = fn(string $name) => '`' . $prefix . $name . '`';
$head = "-- ZMA demo data. Import the parts in order.\nSET NAMES utf8mb4;\nSET foreign_key_checks = 0;\nSET unique_checks = 0;\nSET autocommit = 0;\n";
$tail = "COMMIT;\n";

$part = 0; $gz = null; $rowsInPart = 0;
function open_part(): void {
    global $part, $gz, $outDir, $head, $rowsInPart;
    if ($gz) { global $tail; gzwrite($gz, $tail); gzclose($gz); }
    $part++;
    $gz = gzopen(sprintf('%s/zma-demo-%02d.sql.gz', $outDir, $part), 'wb6');
    gzwrite($gz, $head);
    $rowsInPart = 0;
}
// Writes rows as multi-row INSERTs of 500.
function dump(string $table, array $cols, iterable $rows, bool $split): void {
    global $gz, $rowsInPart, $rowsPerPart;
    $buf = [];
    $flush = function () use (&$buf, $table, $cols) {
        global $gz;
        if (!$buf) return;
        gzwrite($gz, "INSERT INTO $table (`" . implode('`, `', $cols) . "`) VALUES\n" . implode(",\n", $buf) . ";\n");
        $buf = [];
    };
    foreach ($rows as $r) {
        if ($split && $rowsInPart >= $rowsPerPart) { $flush(); gzwrite($gz, "COMMIT;\n"); open_part(); }
        $buf[] = '(' . implode(',', array_map('q', $r)) . ')';
        $rowsInPart++;
        if (count($buf) >= 500) $flush();
    }
    $flush();
}

open_part();
$charset = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
gzwrite($gz, implode("\n", [
    "DROP TABLE IF EXISTS {$T('records')}, {$T('hs_descs')}, {$T('hs6_descs')}, {$T('coverage')}, {$T('meta')};",
    "CREATE TABLE {$T('meta')} (`k` VARCHAR(40) NOT NULL PRIMARY KEY, `v` VARCHAR(255) NOT NULL) $charset;",
    "CREATE TABLE {$T('coverage')} (`country` VARCHAR(40) NOT NULL, `op` VARCHAR(10) NOT NULL, `rows` INT UNSIGNED NOT NULL,
      `fields` VARCHAR(500) NOT NULL, `top_hs` VARCHAR(16) NOT NULL DEFAULT '', `month` VARCHAR(7) NOT NULL DEFAULT '',
      PRIMARY KEY (`country`, `op`)) $charset;",
    // Sign-ups from the demo form. Kept across re-imports (CREATE IF NOT EXISTS, never dropped).
    "CREATE TABLE IF NOT EXISTS {$T('leads')} (`id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, `created_at` DATETIME NOT NULL,
      `name` VARCHAR(100) NOT NULL, `company` VARCHAR(150) NOT NULL, `email` VARCHAR(200) NOT NULL, `phone` VARCHAR(40) NOT NULL DEFAULT '',
      `country` VARCHAR(80) NOT NULL DEFAULT '', `ip` VARCHAR(45) NOT NULL DEFAULT '', `user_agent` VARCHAR(255) NOT NULL DEFAULT '',
      KEY `i_email` (`email`), KEY `i_created` (`created_at`)) $charset;",
    "CREATE TABLE {$T('hs_descs')} (`country` VARCHAR(40) NOT NULL, `op` VARCHAR(10) NOT NULL, `hs` VARCHAR(16) NOT NULL,
      `d` VARCHAR(300) NOT NULL, PRIMARY KEY (`country`, `op`, `hs`)) $charset;",
    "CREATE TABLE {$T('hs6_descs')} (`hs6` VARCHAR(6) NOT NULL PRIMARY KEY, `d` VARCHAR(300) NOT NULL) $charset;",
    // Secondary indexes are added in the last part: loading is much faster without them.
    "CREATE TABLE {$T('records')} (`id` INT UNSIGNED NOT NULL PRIMARY KEY, `country` VARCHAR(40) NOT NULL, `op` VARCHAR(10) NOT NULL,
      `date` VARCHAR(10) NOT NULL DEFAULT '', `decl` VARCHAR(40) NOT NULL DEFAULT '', `customs` VARCHAR(150) NOT NULL DEFAULT '',
      `company_id` VARCHAR(40) NOT NULL DEFAULT '', `company` VARCHAR(255) NOT NULL DEFAULT '', `partner` VARCHAR(100) NOT NULL DEFAULT '',
      `qty` DOUBLE NOT NULL DEFAULT 0, `unit` VARCHAR(40) NOT NULL DEFAULT '', `hs` VARCHAR(16) NOT NULL DEFAULT '', `hs6` VARCHAR(6) NOT NULL DEFAULT '',
      `value` DOUBLE NOT NULL DEFAULT 0, `product` VARCHAR(300) NOT NULL DEFAULT '', `counterpart` VARCHAR(255) NOT NULL DEFAULT '',
      `route` VARCHAR(20) NOT NULL DEFAULT '') $charset;",
    '',
]));

dump($T('meta'), ['k', 'v'], $db->query('SELECT k, v FROM meta')->fetchAll(PDO::FETCH_NUM), false);
$hasMonth = in_array('month', array_column($db->query('PRAGMA table_info(coverage)')->fetchAll(PDO::FETCH_ASSOC), 'name'), true);
dump($T('coverage'), ['country', 'op', 'rows', 'fields', 'top_hs', 'month'],
    $db->query('SELECT country, op, rows, fields, COALESCE(top_hs, \'\'), ' . ($hasMonth ? 'COALESCE(month, \'\')' : "''") . ' FROM coverage')->fetchAll(PDO::FETCH_NUM), false);
dump($T('hs_descs'), ['country', 'op', 'hs', 'd'], $db->query('SELECT country, op, hs, d FROM hs_descs')->fetchAll(PDO::FETCH_NUM), false);
dump($T('hs6_descs'), ['hs6', 'd'], $db->query('SELECT hs6, d FROM hs6_descs')->fetchAll(PDO::FETCH_NUM), false);

$cols = ['id', 'country', 'op', 'date', 'decl', 'customs', 'company_id', 'company', 'partner', 'qty', 'unit', 'hs', 'hs6', 'value',
    'product', 'counterpart', 'route'];
$st = $db->query('SELECT ' . implode(', ', $cols) . ' FROM records ORDER BY id');
$st->setFetchMode(PDO::FETCH_NUM);
$total = 0;
$gen = (function () use ($st, &$total) { foreach ($st as $r) { $total++; if ($total % 200000 === 0) echo "  $total rows\r"; yield $r; } })();
dump($T('records'), $cols, $gen, true);

gzwrite($gz, "COMMIT;\n-- Indexes for the demo's searches.\n" .
    // hs: HS-code searches; date: the data table; company/partner/counterpart: name searches
    // (MySQL checks the LIKE on the index alone); FULLTEXT: keyword searches on product.
    "ALTER TABLE {$T('records')} ADD INDEX `i_hs` (`country`, `op`, `hs`), ADD INDEX `i_date` (`country`, `op`, `date`),\n" .
    "  ADD INDEX `i_company` (`country`, `op`, `company`), ADD INDEX `i_partner` (`country`, `op`, `partner`),\n" .
    "  ADD INDEX `i_counterpart` (`country`, `op`, `counterpart`);\n" .
    "ALTER TABLE {$T('records')} ADD FULLTEXT INDEX `ft_product` (`product`);\n" .
    "ANALYZE TABLE {$T('records')};\n");
gzclose($gz);
$gz = null;

$sizes = array_map(fn($f) => sprintf('%s %.1f MB', basename($f), filesize($f) / 1e6), glob($outDir . '/zma-demo-*.sql.gz'));
echo "\n$total rows in $part parts:\n  " . implode("\n  ", $sizes) . "\n";
