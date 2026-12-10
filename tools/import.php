<?php
// Builds the demo database from trade-data spreadsheets.
//
//   php tools/import.php <folder with .xlsx files> <output .sqlite> [--month=2026-01]
//
// Each file is recognised by its name: the country (SRI LANKA, BANGLADESH,
// PHILIPPINES, MEXICO, USA) and IMP/EXP. Every country's columns are mapped to
// the columns the ZMA platform shows. Contact details (emails, phone numbers,
// street addresses) are never read.
//
// The database is rebuilt from scratch each run. Upload the result to the server
// as zma-demo-data/zma-demo.sqlite, one folder above the website (see README).

declare(strict_types=1);
ini_set('memory_limit', '-1');
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

[$self, $src, $out] = array_pad($argv, 3, '');
$month = '2026-01';
foreach ($argv as $a) if (preg_match('/^--month=(\d{4}-\d{2})$/', $a, $m)) $month = $m[1];
if (!is_dir($src) || $out === '') {
    fwrite(STDERR, "usage: php tools/import.php <xlsx folder> <out.sqlite> [--month=YYYY-MM]\n");
    exit(1);
}

// ------------------------------------------------------------------ helpers
function s($v): string {
    if ($v === null) return '';
    $v = (string) $v;
    // Some source files hold UTF-8 that was decoded as Windows-1252 once too often ("NÃ†TTER" for "NÆTTER").
    if (preg_match('/[ÃÂ][\x{80}-\x{BF}\x{152}\x{153}\x{160}\x{161}\x{178}\x{17D}\x{17E}\x{192}\x{2C6}\x{2DC}\x{2013}-\x{2122}]/u', $v)) {
        $fixed = @mb_convert_encoding($v, 'Windows-1252', 'UTF-8');
        if ($fixed !== false && mb_check_encoding($fixed, 'UTF-8')) $v = $fixed;
    }
    return trim(preg_replace('/\s+/u', ' ', $v) ?? $v);
}
function f($v): float {
    $v = str_replace(',', '', s($v));
    return is_numeric($v) ? (float) $v : 0.0;
}
// Dates arrive as Excel serial numbers or as text.
function d($v): string {
    $v = s($v);
    if ($v === '') return '';
    if (is_numeric($v) && (float) $v > 1 && (float) $v < 2958465) return gmdate('Y-m-d', (int) round(((float) $v - 25569) * 86400));
    return preg_match('/^(\d{4}-\d{2}-\d{2})/', $v, $m) ? $m[1] : '';
}
// "101 - Custom House, Dhaka" / "5301, HOUSTON, TX" / "GT, GUATEMALA" -> the name only.
function strip_code($v): string {
    $v = s($v);
    $v = preg_replace('/^\d+\s*-\s*/', '', $v);
    $v = preg_replace('/^\d+,\s*/', '', $v);
    return preg_replace('/^[A-Z]{2},\s*/', '', $v);
}
function first_part($v): string { return s(explode('|', (string) $v)[0]); }
function hs($v): string {
    $h = preg_replace('/\D/', '', s($v));
    // Codes stored as numbers lose their leading zero (3011990 for 03011990). Philippine codes
    // are 11 digits on purpose, so only 5, 7 and 9 digits are padded.
    if (in_array(strlen($h), [5, 7, 9], true)) $h = '0' . $h;
    return $h;
}

// Approximate January 2026 rates to USD, for files that mix currencies (Sri Lanka).
const FX = ['USD' => 1, 'EUR' => 1.04, 'GBP' => 1.25, 'JPY' => 0.0066, 'AUD' => 0.63, 'CNY' => 0.137, 'RMB' => 0.137,
    'INR' => 0.0116, 'LKR' => 0.0034, 'SGD' => 0.74, 'AED' => 0.2723, 'CHF' => 1.11, 'CAD' => 0.70, 'HKD' => 0.128,
    'MYR' => 0.225, 'THB' => 0.029, 'NZD' => 0.57, 'SEK' => 0.091, 'DKK' => 0.139, 'NOK' => 0.089, 'KRW' => 0.00069,
    'SAR' => 0.2666, 'QAR' => 0.2747, 'KWD' => 3.24, 'BHD' => 2.65, 'OMR' => 2.6, 'PKR' => 0.0036, 'BDT' => 0.0082,
    'TWD' => 0.031, 'IDR' => 0.000062, 'VND' => 0.000039, 'PHP' => 0.017, 'ZAR' => 0.054, 'MVR' => 0.065, 'NPR' => 0.0072, 'BRL' => 0.17, 'PLN' => 0.25, 'CNH' => 0.137, 'MXN' => 0.049, 'TRY' => 0.028, 'RUB' => 0.0105];
$fxMissing = [];
function usd(float $amount, $cur): float {
    global $fxMissing;
    $c = strtoupper(s($cur));
    if ($c === '' || $c === 'USD') return $amount;
    if (isset(FX[$c])) return $amount * FX[$c];
    $fxMissing[$c] = ($fxMissing[$c] ?? 0) + 1;
    return 0.0;
}

const US_MODE = ['10' => 'Sea', '11' => 'Sea', '12' => 'Sea', '20' => 'Rail', '21' => 'Rail', '30' => 'Road', '31' => 'Road',
    '32' => 'Road', '33' => 'Road', '34' => 'Road', '40' => 'Air', '41' => 'Air'];

// ------------------------------------------------------------------ per-country mapping
// Each mapper gets the row keyed by header with the country suffix removed (e.g. 'hs_code')
// and returns the platform's fields.
$MAPPERS = [
    'Bangladesh|Exports' => fn($r) => ['date' => d($r['receipt_date']), 'decl' => s($r['be_number']), 'customs' => s($r['office_name']),
        'company_id' => s($r['bin']), 'company' => s($r['name']), 'partner' => s($r['city_name']), 'qty' => f($r['qty']),
        'unit' => s($r['unit']), 'hs' => hs($r['hs_code']), 'hs_desc' => s($r['tarrif_description']), 'value' => f($r['ass_value_usd']),
        'product' => s($r['item_description']), 'counterpart' => s($r['importer_exporter_name']), 'route' => ''],
    'Bangladesh|Imports' => fn($r) => ['date' => d($r['be_date']), 'decl' => s($r['be_no']), 'customs' => strip_code($r['office_code']),
        'company_id' => '', 'company' => s($r['importer_name']), 'partner' => s($r['origin_country']), 'qty' => f($r['item_quantity']),
        'unit' => s($r['item_unit']), 'hs' => hs($r['hs_code']), 'hs_desc' => s($r['tariff_description']),
        'value' => f($r['assessed_price_in_usd']) ?: f($r['declared_price_in_usd']), 'product' => s($r['commercial_description']),
        'counterpart' => s($r['exporter_name']), 'route' => ''],
    'Philippines|Imports' => fn($r) => ['date' => d($r['date']), 'decl' => s($r['bl_number']), 'customs' => s($r['port']), 'company_id' => '',
        'company' => s($r['importer']), 'partner' => s($r['origin_country']) ?: s($r['export_country']),
        'qty' => f($r['quantity']) ?: f($r['quantity_of_package']), 'unit' => s($r['quantity_unit']) ?: s($r['package_unit']),
        'hs' => hs($r['tariff_code']), 'hs_desc' => '', 'value' => f($r['cif_value_usd']), 'product' => s($r['commodity_descriptions']),
        'counterpart' => s($r['exporter']), 'route' => ''],
    'Philippines|Exports' => fn($r) => ['date' => d($r['date']), 'decl' => '', 'customs' => '', 'company_id' => '', 'company' => s($r['exporter']),
        'partner' => s($r['destination_country']), 'qty' => f($r['quantity_of_package']), 'unit' => s($r['package_unit']),
        'hs' => hs($r['tariff_code']), 'hs_desc' => '', 'value' => usd(f($r['fob_value']), $r['currency']),
        'product' => s($r['commodity_descriptions']), 'counterpart' => s($r['importer']), 'route' => ''],
    'Mexico|Imports' => fn($r) => ['date' => d($r['date']), 'decl' => '', 'customs' => s($r['port']), 'company_id' => '',
        'company' => s($r['importer_name']), 'partner' => s($r['origin_country']), 'qty' => f($r['quantity']), 'unit' => s($r['unit_of_measure']),
        'hs' => hs($r['hs_code']), 'hs_desc' => s($r['hs_code_description']), 'value' => f($r['usd_value']),
        'product' => s($r['hs_code_description']), 'counterpart' => s($r['shiper_name']), 'route' => ''],
    'Mexico|Exports' => fn($r) => ['date' => d($r['date']), 'decl' => '', 'customs' => s($r['port']), 'company_id' => '',
        'company' => s($r['exporter_name']), 'partner' => s($r['destiny_country']), 'qty' => f($r['quantity']), 'unit' => s($r['unit_of_measure']),
        'hs' => hs($r['hs_code']), 'hs_desc' => s($r['hs_code_description']), 'value' => f($r['usd_value']),
        'product' => s($r['hs_code_description']), 'counterpart' => s($r['consignee_name']), 'route' => ''],
    'Sri Lanka|Imports' => fn($r) => ['date' => d($r['date']), 'decl' => '', 'customs' => '', 'company_id' => '', 'company' => first_part($r['importer']),
        'partner' => s($r['country_of_export']), 'qty' => f($r['qty']), 'unit' => s($r['unit']), 'hs' => hs($r['hs_code']), 'hs_desc' => '',
        'value' => usd(f($r['amount']), $r['currency']), 'product' => rtrim(s($r['product_description']), ', '),
        'counterpart' => first_part($r['shipper']), 'route' => s($r['transport'])],
    'Sri Lanka|Exports' => fn($r) => ['date' => d($r['date']), 'decl' => '', 'customs' => '', 'company_id' => '', 'company' => first_part($r['exporter']),
        'partner' => s($r['country_of_import']), 'qty' => f($r['qty']), 'unit' => s($r['unit']), 'hs' => hs($r['hs_code']), 'hs_desc' => '',
        'value' => usd(f($r['amount']), $r['currency']), 'product' => rtrim(s($r['product_description']), ', '),
        'counterpart' => first_part($r['buyer_name']), 'route' => s($r['transport'])],
    'United States|Imports' => fn($r) => ['date' => d($r['actual_arrival_date']) ?: d($r['estimate_arrival_date']), 'decl' => s($r['bill_of_lading']),
        'customs' => strip_code($r['unloading_port']), 'company_id' => '', 'company' => s($r['consignee_name']), 'partner' => strip_code($r['country']),
        'qty' => f($r['quantity']), 'unit' => s($r['quantity_unit']), 'hs' => hs($r['hs_code']), 'hs_desc' => '', 'value' => f($r['cif']),
        'product' => s($r['product_desc']), 'counterpart' => s($r['shipper_name']), 'route' => US_MODE[s($r['mode_of_transportation'])] ?? ''],
    // US export records (AES) carry no HS code, no value and no buyer name.
    'United States|Exports' => fn($r) => ['date' => d($r['departure_date']) ?: d($r['record_date']), 'decl' => s($r['bill_of_lading_number']),
        'customs' => s($r['us_port']), 'company_id' => '', 'company' => s($r['shipper_name']), 'partner' => s($r['destination']),
        'qty' => f($r['item_quantity']), 'unit' => s($r['item_quantity_units']), 'hs' => '', 'hs_desc' => '', 'value' => 0.0,
        'product' => s($r['item_description']), 'counterpart' => '', 'route' => ''],
];

function identify(string $file): ?array {
    $n = strtoupper($file);
    $country = str_contains($n, 'SRI LANKA') ? 'Sri Lanka' : (str_contains($n, 'BANGLADESH') ? 'Bangladesh'
        : (str_contains($n, 'PHILIPPINES') ? 'Philippines' : (str_contains($n, 'MEXICO') ? 'Mexico'
        : (preg_match('/\bUSA\b/', $n) ? 'United States' : null))));
    if (!$country) return null;
    // The month comes from the name too, e.g. "DEC 2025" or "JAN 2026"; otherwise --month.
    $months = ['JAN' => 1, 'FEB' => 2, 'MAR' => 3, 'APR' => 4, 'MAY' => 5, 'JUN' => 6, 'JUL' => 7, 'AUG' => 8,
        'SEP' => 9, 'OCT' => 10, 'NOV' => 11, 'DEC' => 12];
    $month = preg_match('/\b(' . implode('|', array_keys($months)) . ')[A-Z]*\s*(\d{4})\b/', $n, $m)
        ? sprintf('%s-%02d', $m[2], $months[$m[1]]) : null;
    return [$country, str_contains($n, 'EXP') ? 'Exports' : 'Imports', $month];
}

// ------------------------------------------------------------------ streaming .xlsx reader
function sheet_path(string $file): string {
    $zip = new ZipArchive();
    if ($zip->open($file) !== true) throw new RuntimeException("cannot open $file");
    $wb = $zip->getFromName('xl/workbook.xml');
    $rels = $zip->getFromName('xl/_rels/workbook.xml.rels');
    $zip->close();
    if (preg_match('/<sheet\b[^>]*\br:id="([^"]+)"/', (string) $wb, $m)
        && preg_match('/<Relationship\b[^>]*Id="' . preg_quote($m[1], '/') . '"[^>]*Target="([^"]+)"/', (string) $rels, $t)) {
        $target = ltrim($t[1], '/');
        return str_starts_with($target, 'xl/') ? $target : 'xl/' . $target;
    }
    return 'xl/worksheets/sheet1.xml';
}

function shared_strings(string $file): array {
    $out = [];
    $xr = new XMLReader();
    if (!@$xr->open('zip://' . $file . '#xl/sharedStrings.xml')) return $out;
    while ($xr->read()) {
        if ($xr->nodeType === XMLReader::ELEMENT && $xr->localName === 'si') $out[] = $xr->readString();
    }
    $xr->close();
    return $out;
}

function col_index(string $ref): int {
    $n = 0;
    for ($i = 0, $l = strlen($ref); $i < $l; $i++) {
        $c = ord($ref[$i]);
        if ($c < 65 || $c > 90) break;
        $n = $n * 26 + ($c - 64);
    }
    return $n - 1;
}

function rows(string $file): Generator {
    $shared = shared_strings($file);
    $xr = new XMLReader();
    $xr->open('zip://' . $file . '#' . sheet_path($file));
    $row = null; $col = 0; $type = '';
    while ($xr->read()) {
        if ($xr->nodeType === XMLReader::ELEMENT) {
            switch ($xr->localName) {
                case 'row': $row = []; break;
                case 'c':
                    $col = col_index((string) $xr->getAttribute('r'));
                    $type = (string) $xr->getAttribute('t');
                    break;
                case 'v':
                    $v = $xr->readString();
                    $row[$col] = $type === 's' ? ($shared[(int) $v] ?? '') : ($type === 'b' ? ($v === '1' ? 'TRUE' : 'FALSE') : $v);
                    break;
                case 'is': $row[$col] = $xr->readString(); break;
            }
        } elseif ($xr->nodeType === XMLReader::END_ELEMENT && $xr->localName === 'row' && $row !== null) {
            yield $row;
            $row = null;
        }
    }
    $xr->close();
}

// ------------------------------------------------------------------ build
// Columns stored per row. HS descriptions are stored once per code in their own tables.
$FIELDS = ['date', 'decl', 'customs', 'company_id', 'company', 'partner', 'qty', 'unit', 'hs', 'hs6', 'value', 'product',
    'counterpart', 'route'];
const PRODUCT_MAX = 250;   // characters of product description kept

@unlink($out);
$db = new PDO('sqlite:' . $out);
$db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$db->exec('PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF; PRAGMA temp_store=MEMORY; PRAGMA page_size=8192');
$db->exec('CREATE TABLE records (id INTEGER PRIMARY KEY, country TEXT, op TEXT, date TEXT, decl TEXT, customs TEXT, company_id TEXT,
    company TEXT, partner TEXT, qty REAL, unit TEXT, hs TEXT, hs6 TEXT, value REAL, product TEXT, counterpart TEXT, route TEXT)');
$db->exec('CREATE TABLE hs_descs (country TEXT, op TEXT, hs TEXT, d TEXT, PRIMARY KEY (country, op, hs)) WITHOUT ROWID');
$db->exec('CREATE TABLE hs6_descs (hs6 TEXT PRIMARY KEY, d TEXT) WITHOUT ROWID');
$db->exec('CREATE TABLE coverage (country TEXT, op TEXT, rows INTEGER, fields TEXT, top_hs TEXT, month TEXT, PRIMARY KEY (country, op))');
$db->exec('CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT)');
$ins = $db->prepare('INSERT INTO records (country, op, ' . implode(', ', $FIELDS) . ') VALUES (?, ?, ' . rtrim(str_repeat('?, ', count($FIELDS)), ', ') . ')');

$files = glob(rtrim($src, '/\\') . '/*.xlsx');
sort($files);
$coverage = [];
$descs = [];    // "country|op" => [hs => description from that country's own files]
$hs6map = [];   // hs6 => English description (from Mexico's files, which have one for every code)
foreach ($files as $file) {
    $id = identify(basename($file));
    if (!$id || !isset($MAPPERS[$id[0] . '|' . $id[1]])) { echo 'skipped (not recognised): ', basename($file), "\n"; continue; }
    [$country, $op, $fileMonth] = $id;
    $fileMonth ??= $month;
    $map = $MAPPERS[$country . '|' . $op];
    $t0 = microtime(true);
    $keys = null; $n = 0; $skipped = 0; $filled = array_fill_keys(array_merge($FIELDS, ['hs_desc']), 0);
    $db->beginTransaction();
    foreach (rows($file) as $raw) {
        if ($keys === null) {
            // Header row: drop the country suffix, e.g. "hs_code_bangladesh_imp" -> "hs_code".
            $keys = [];
            foreach ($raw as $i => $h) {
                $k = preg_replace('/_(bangladesh|philippines|mexico|sri_lanka|usa)(_(imp|exp|im|ex|import|export))*$/i', '', s($h));
                $keys[$i] = strtolower($k);
            }
            continue;
        }
        $r = [];
        foreach ($keys as $i => $k) if ($k !== '' && !isset($r[$k])) $r[$k] = $raw[$i] ?? null;
        $r = new class($r) implements ArrayAccess {
            public function __construct(private array $a) {}
            public function offsetExists($o): bool { return true; }
            public function offsetGet($o): mixed { return $this->a[$o] ?? null; }
            public function offsetSet($o, $v): void {}
            public function offsetUnset($o): void {}
        };
        $rec = $map($r);
        if ($rec['company'] === '' && $rec['hs'] === '') { $skipped++; continue; }
        $rec['hs6'] = substr($rec['hs'], 0, 6);
        $rec['product'] = mb_substr($rec['product'], 0, PRODUCT_MAX);
        if ($rec['hs'] !== '' && ($rec['hs_desc'] ?? '') !== '') {
            $descs["$country|$op"][$rec['hs']] ??= $rec['hs_desc'];
            if ($country === 'Mexico') $hs6map[$rec['hs6']] ??= $rec['hs_desc'];
        }
        foreach ($filled as $k => $_) if (($rec[$k] ?? '') !== '' && ($rec[$k] ?? 0) !== 0.0) $filled[$k]++;
        $ins->execute(array_merge([$country, $op], array_map(fn($k) => $rec[$k] ?? '', $FIELDS)));
        if (++$n % 50000 === 0) { $db->commit(); $db->beginTransaction(); echo "  $country $op: $n rows\r"; }
    }
    $db->commit();
    // Several files can feed one country/operation (e.g. a month of US imports split in two).
    $key = $country . '|' . $op;
    if (isset($coverage[$key])) {
        $coverage[$key][2] += $n;
        foreach ($filled as $k => $c) $coverage[$key][3][$k] += $c;
        if ($coverage[$key][4] !== $fileMonth) echo "  note: $key has files for {$coverage[$key][4]} and $fileMonth; using {$coverage[$key][4]}\n";
    } else {
        $coverage[$key] = [$country, $op, $n, $filled, $fileMonth];
    }
    printf("%s %s %s: %d rows, %d skipped, %d with no value, %.0fs\n", $country, $op, $fileMonth, $n, $skipped, $n - $filled['value'], microtime(true) - $t0);
}

echo "writing HS descriptions...\n";
$db->beginTransaction();
$q = $db->prepare('INSERT INTO hs_descs VALUES (?, ?, ?, ?)');
foreach ($descs as $key => $codes) {
    [$country, $op] = explode('|', $key);
    foreach ($codes as $hs => $d) $q->execute([$country, $op, (string) $hs, $d]);
}
$q = $db->prepare('INSERT INTO hs6_descs VALUES (?, ?)');
foreach ($hs6map as $hs6 => $d) $q->execute([(string) $hs6, $d]);
$db->commit();

echo "indexing...\n";
// The searches filter by country + operation and either an HS prefix or the date order.
$db->exec('CREATE INDEX i_hs ON records (country, op, hs)');
$db->exec('CREATE INDEX i_date ON records (country, op, date)');

// Which platform columns each country/operation has (shown if at least 1% of rows fill them).
// top_hs: the most common 6-digit code, used for the demo's example searches.
$cov = $db->prepare('INSERT INTO coverage VALUES (?, ?, ?, ?, ?, ?)');
$monthCount = [];
foreach ($coverage as [$country, $op, $n, $filled, $covMonth]) {
    $monthCount[$covMonth] = ($monthCount[$covMonth] ?? 0) + 1;
    $have = array_keys(array_filter($filled, fn($c) => $n && $c / $n >= 0.01));
    $where = 'country = ' . $db->quote($country) . ' AND op = ' . $db->quote($op);
    $with6 = (int) $db->query("SELECT COUNT(*) FROM records r JOIN hs6_descs h ON h.hs6 = r.hs6 WHERE $where")->fetchColumn();
    if ($n && $with6 / $n >= 0.01) { $have[] = 'hs6_desc'; $have[] = 'hs_desc'; }
    $top = (string) $db->query("SELECT hs6 FROM records WHERE $where AND hs6 <> '' GROUP BY hs6 ORDER BY COUNT(*) DESC LIMIT 1")->fetchColumn();
    $cov->execute([$country, $op, $n, json_encode(array_values(array_unique($have))), $top, $covMonth]);
}
// The month most countries cover; each country/operation also has its own in coverage.month.
arsort($monthCount);
$db->prepare('INSERT INTO meta VALUES (?, ?)')->execute(['month', (string) (array_key_first($monthCount) ?? $month)]);
$db->prepare('INSERT INTO meta VALUES (?, ?)')->execute(['built', gmdate('c')]);
$db->exec('ANALYZE');
$db = null;
$tmp = new PDO('sqlite:' . $out);
$tmp->exec('VACUUM');
$tmp = null;

if ($fxMissing) echo 'currencies with no rate (value set to 0): ', json_encode($fxMissing), "\n";
printf("done: %s (%.0f MB)\n", $out, filesize($out) / 1e6);
