<?php
// Sends mail through the support@zma.app mailbox (settings in zma-mail.php, one folder above the
// website). Used by send.php (contact form) and demo/ (sign-up codes and lead emails).
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

// The mail settings, or null if zma-mail.php is missing.
function mail_config(): ?array {
    $file = getenv('ZMA_MAIL_CONFIG') ?: dirname(__DIR__) . '/zma-mail.php';
    return is_file($file) ? (require $file) : null;
}

// A plain SMTP client: SSL on 465 or STARTTLS on 587, AUTH LOGIN, one message.
// $to defaults to the configured inbox (support@zma.app); pass it to write to someone else.
function smtp_send(array $cfg, string $subject, string $body, string $replyTo = '', string $replyName = '', ?string $to = null): void {
    $host = $cfg['smtp_host'];
    $port = (int) ($cfg['smtp_port'] ?? 465);
    $secure = $cfg['smtp_secure'] ?? 'ssl';
    $from = $cfg['from'];
    $to ??= $cfg['to'];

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
    $secret = false; // true while the login is being sent, so it never reaches the error log
    $cmd = function (?string $line, int ...$expect) use ($s, $read, &$secret): string {
        if ($line !== null) fwrite($s, $line . "\r\n");
        [$code, $text] = $read();
        if (!in_array($code, $expect, true)) {
            $shown = $secret ? 'AUTH' : (string) $line;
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
    $secret = true;
    $cmd('AUTH LOGIN', 334);
    $cmd(base64_encode($cfg['smtp_user']), 334);
    $cmd(base64_encode($cfg['smtp_pass']), 235);
    $secret = false;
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
        'Subject: ' . $enc($subject),
        'Message-ID: <' . bin2hex(random_bytes(12)) . "@$domain>",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if ($replyTo !== '') $headers[] = 'Reply-To: ' . ($replyName !== '' ? $quoteName($replyName) . ' ' : '') . "<$replyTo>";
    fwrite($s, implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($body), 76, "\r\n") . ".\r\n");
    $cmd(null, 250);
    fwrite($s, "QUIT\r\n");
    fclose($s);
}
