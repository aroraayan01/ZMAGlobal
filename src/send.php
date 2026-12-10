<?php
// Website enquiry form: emails each enquiry from support@zma.app to support@zma.app
// through the zma.app mail server, and keeps a copy in a CSV file.
//
// Settings, including the mailbox password, live in zma-mail.php OUTSIDE the
// website folder (one level up), never in here. See zma-mail.sample.php in the repo.

declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function reply(array $out, int $status = 200): void {
    http_response_code($status);
    echo json_encode($out);
    exit;
}

require __DIR__ . '/mailer.php';
$cfg = mail_config();
if (!$cfg) reply(['ok' => false, 'error' => 'not_configured'], 500);

if ($_SERVER['REQUEST_METHOD'] === 'GET') reply(['ok' => true, 'service' => 'ZMA website form']);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') reply(['ok' => false, 'error' => 'method'], 405);

// Only this site's own pages may post here.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== strtok($_SERVER['HTTP_HOST'] ?? '', ':')) {
    reply(['ok' => false, 'error' => 'origin'], 403);
}

$raw = file_get_contents('php://input', false, null, 0, 20000);
$data = json_decode((string) $raw, true);
if (!is_array($data)) $data = $_POST;

// Bots fill in the hidden "website" field. Pretend it worked and drop it.
if (!empty($data['website'])) reply(['ok' => true]);

// Real people take more than a few seconds to fill in the form.
$started = (float) ($data['started'] ?? 0);
if ($started <= 0 || microtime(true) * 1000 - $started < 3000) reply(['ok' => false, 'error' => 'too_fast']);

// key => [label, max length, required]
$fields = [
    'name'      => ['Name', 100, true],
    'company'   => ['Company', 150, false],
    'email'     => ['Email', 200, true],
    'phone'     => ['Phone / WhatsApp', 40, false],
    'product'   => ['Product', 200, false],
    'side'      => ['Looking for', 40, false],
    'countries' => ['Countries', 300, false],
    'message'   => ['Message', 3000, false],
];
$clean = [];
foreach ($fields as $key => [$label, $max, $required]) {
    $v = is_scalar($data[$key] ?? null) ? (string) $data[$key] : '';
    $v = trim(mb_substr(str_replace(["\r\n", "\r"], "\n", $v), 0, $max));
    if ($key !== 'message') $v = preg_replace('/\s+/u', ' ', $v); // one line only
    if ($required && $v === '') reply(['ok' => false, 'error' => 'missing_' . $key]);
    $clean[$key] = $v;
}
if (!filter_var($clean['email'], FILTER_VALIDATE_EMAIL)) reply(['ok' => false, 'error' => 'bad_email']);

// Rate limits and the enquiry log live outside the website folder too.
$dataDir = $cfg['data_dir'] ?? dirname(__DIR__) . '/zma-form-data';
if (!is_dir($dataDir) && !@mkdir($dataDir, 0700, true)) reply(['ok' => false, 'error' => 'server'], 500);

if (!within_limits($dataDir . '/limits.json', strtolower($clean['email']),
        (int) ($cfg['max_per_email_per_hour'] ?? 3), (int) ($cfg['max_per_hour'] ?? 60))) {
    reply(['ok' => false, 'error' => 'rate_limited']);
}

save_row($dataDir . '/enquiries.csv', $fields, $clean);

$who = $clean['company'] !== '' ? $clean['company'] : $clean['name'];
$body = '';
foreach ($fields as $key => [$label]) $body .= $label . ': ' . ($clean[$key] !== '' ? $clean[$key] : '-') . "\n";
$body .= "\nReply to this email to answer " . $clean['name'] . " directly.\n";

try {
    smtp_send($cfg, 'New enquiry: ' . $who, $body, $clean['email'], $clean['name']);
} catch (Throwable $e) {
    error_log('ZMA form: email not sent: ' . $e->getMessage());
    reply(['ok' => false, 'error' => 'mail'], 502);
}
reply(['ok' => true]);


function within_limits(string $file, string $email, int $perEmail, int $perHour): bool {
    $fh = fopen($file, 'c+');
    if (!$fh) return true; // never lose an enquiry over the limiter itself
    flock($fh, LOCK_EX);
    $state = json_decode(stream_get_contents($fh) ?: '{}', true) ?: [];
    $now = time();
    foreach ($state as $k => $times) {
        $state[$k] = array_values(array_filter($times, fn($t) => $t > $now - 3600));
        if (!$state[$k]) unset($state[$k]);
    }
    $key = 'email:' . hash('sha256', $email);
    $ok = count($state['all'] ?? []) < $perHour && count($state[$key] ?? []) < $perEmail;
    if ($ok) { $state['all'][] = $now; $state[$key][] = $now; }
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, json_encode($state));
    flock($fh, LOCK_UN);
    fclose($fh);
    return $ok;
}

function save_row(string $file, array $fields, array $clean): void {
    $new = !is_file($file);
    $fh = @fopen($file, 'a');
    if (!$fh) return;
    flock($fh, LOCK_EX);
    if ($new) fputcsv($fh, array_merge(['Received'], array_column($fields, 0)), ',', '"', '');
    // A leading = + - @ would make a spreadsheet run the cell as a formula.
    // Plain phone numbers such as +1 302 956 9173 are left alone.
    $row = array_map(fn($v) => preg_match('/^[=+\-@\t]/', $v) && !preg_match('/^\+[\d\s().\-]+$/', $v) ? "'" . $v : $v,
        array_values($clean));
    fputcsv($fh, array_merge([gmdate('Y-m-d H:i:s') . ' UTC'], $row), ',', '"', '');
    flock($fh, LOCK_UN);
    fclose($fh);
}
