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

$configFile = getenv('ZMA_MAIL_CONFIG') ?: dirname(__DIR__) . '/zma-mail.php';
if (!is_file($configFile)) reply(['ok' => false, 'error' => 'not_configured'], 500);
$cfg = require $configFile;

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

// A plain SMTP client: SSL on 465 or STARTTLS on 587, AUTH LOGIN, one message.
function smtp_send(array $cfg, string $subject, string $body, string $replyTo, string $replyName): void {
    $host = $cfg['smtp_host'];
    $port = (int) ($cfg['smtp_port'] ?? 465);
    $secure = $cfg['smtp_secure'] ?? 'ssl';
    $from = $cfg['from'];
    $to = $cfg['to'];

    $ctx = stream_context_create(['ssl' => ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true]]);
    $s = @stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . $host . ':' . $port, $errno, $errstr, 20,
        STREAM_CLIENT_CONNECT, $ctx);
    if (!$s) throw new RuntimeException("connect $host:$port failed: $errstr");
    stream_set_timeout($s, 20);

    $read = function () use ($s): array {
        $text = '';
        while (($line = fgets($s, 1024)) !== false) {
            $text .= $line;
            if (strlen($line) < 4 || $line[3] !== '-') break;
        }
        return [(int) substr($text, 0, 3), trim($text)];
    };
    $cmd = function (?string $line, int ...$expect) use ($s, $read): string {
        if ($line !== null) fwrite($s, $line . "\r\n");
        [$code, $text] = $read();
        if (!in_array($code, $expect, true)) {
            $shown = $line !== null && str_starts_with($line, 'AUTH') ? 'AUTH' : (string) $line;
            throw new RuntimeException("SMTP '$shown' got: $text");
        }
        return $text;
    };

    $helo = $cfg['helo'] ?? (parse_url('//' . ($_SERVER['HTTP_HOST'] ?? 'localhost'), PHP_URL_HOST) ?: 'localhost');
    $cmd(null, 220);
    $cmd("EHLO $helo", 250);
    if ($secure === 'tls') {
        $cmd('STARTTLS', 220);
        if (!stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
            throw new RuntimeException('STARTTLS failed');
        }
        $cmd("EHLO $helo", 250);
    }
    $cmd('AUTH LOGIN', 334);
    $cmd(base64_encode($cfg['smtp_user']), 334);
    $cmd(base64_encode($cfg['smtp_pass']), 235);
    $cmd("MAIL FROM:<$from>", 250);
    $cmd("RCPT TO:<$to>", 250, 251);
    $cmd('DATA', 354);

    $enc = fn(string $t) => preg_match('/[^\x20-\x7e]/', $t) ? '=?UTF-8?B?' . base64_encode($t) . '?=' : $t;
    $quoteName = fn(string $t) => preg_match('/[^\x20-\x7e]/', $t) ? $enc($t) : '"' . addcslashes($t, '"\\') . '"';
    $domain = substr(strrchr($from, '@'), 1);
    $headers = [
        'Date: ' . date('r'),
        'From: ' . $quoteName($cfg['from_name'] ?? 'ZMA website') . " <$from>",
        "To: <$to>",
        'Reply-To: ' . $quoteName($replyName) . " <$replyTo>",
        'Subject: ' . $enc($subject),
        'Message-ID: <' . bin2hex(random_bytes(12)) . "@$domain>",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    fwrite($s, implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($body), 76, "\r\n") . ".\r\n");
    $cmd(null, 250);
    fwrite($s, "QUIT\r\n");
    fclose($s);
}
