<?php
// The demo page. Visitors fill in a short sign-up form with a 5-digit code, then confirm their
// email with a 6-digit code we send them. That starts a demo session of DEMO_MINUTES (lib.php).
// Each verified sign-up is saved in the leads table and emailed to support@zma.app.
declare(strict_types=1);
require __DIR__ . '/lib.php';
require dirname(__DIR__) . '/mailer.php';
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
demo_session();

function h($s): string { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function new_code(): string { return $_SESSION['captcha'] = (string) random_int(10000, 99999); }

// ---------------------------------------------------------------- the 5-digit code, as a picture
if (isset($_GET['code'])) {
    header('Content-Type: image/svg+xml');
    $code = (string) ($_SESSION['captcha'] ?? new_code());
    session_write_close();
    $w = 170; $hgt = 56;
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' . $w . '" height="' . $hgt . '" viewBox="0 0 ' . $w . ' ' . $hgt . '">';
    $svg .= '<rect width="100%" height="100%" rx="8" fill="#eef0fb"/>';
    for ($i = 0; $i < 7; $i++) {
        $svg .= sprintf('<path d="M%d %d Q%d %d %d %d" stroke="#%s" stroke-width="%.1f" fill="none" opacity=".6"/>',
            random_int(0, 40), random_int(5, 51), random_int(40, 130), random_int(0, 56), random_int(130, 170), random_int(5, 51),
            ['9a97e8', 'b6b4ef', '7b78d8', 'c3c8de'][random_int(0, 3)], random_int(10, 22) / 10);
    }
    for ($i = 0; $i < 40; $i++) {
        $svg .= sprintf('<circle cx="%d" cy="%d" r="%.1f" fill="#8e8cf4" opacity=".5"/>', random_int(0, $w), random_int(0, $hgt), random_int(5, 15) / 10);
    }
    foreach (str_split($code) as $i => $digit) {
        $x = 20 + $i * 29 + random_int(-3, 3);
        $y = 38 + random_int(-5, 5);
        $svg .= sprintf('<text x="%d" y="%d" transform="rotate(%d %d %d) skewX(%d)" font-family="Georgia, serif" font-size="%d" font-weight="700" fill="#%s">%s</text>',
            $x, $y, random_int(-24, 24), $x, $y, random_int(-12, 12), random_int(27, 34), ['1f2a5a', '2b2890', '3a36b5', '0d3b45'][random_int(0, 3)], $digit);
    }
    echo $svg . '<path d="M0 ' . random_int(20, 36) . ' C60 ' . random_int(0, 56) . ' 110 ' . random_int(0, 56) . ' 170 ' . random_int(20, 36) . '" stroke="#4f4be1" stroke-width="1.3" fill="none" opacity=".7"/></svg>';
    exit;
}

// ---------------------------------------------------------------- the sign-up form
const OTP_MINUTES = 10;      // an emailed code is valid this long
const OTP_TRIES = 5;         // wrong codes allowed before starting over
const OTP_RESENDS = 3;       // new codes per sign-up
const OTP_RESEND_WAIT = 60;  // seconds between codes

$errors = $_SESSION['flash'] ?? [];
unset($_SESSION['flash']);
$old = ($_SESSION['old'] ?? []) + ['name' => '', 'company' => '', 'email' => '', 'phone' => '', 'country' => ''];

function back(array $errors = []): void {   // post/redirect/get, so a reload never re-sends a form
    if ($errors) $_SESSION['flash'] = $errors;
    header('Location: ./', true, 303);
    exit;
}

// Emails a fresh 6-digit code to the person signing up.
function send_otp(array &$pending): bool {
    $cfg = mail_config();
    if (!$cfg) { error_log('ZMA demo: zma-mail.php missing, cannot send sign-up codes'); return false; }
    $otp = (string) random_int(100000, 999999);
    try {
        smtp_send(['from_name' => 'ZMA'] + $cfg, "Your ZMA demo code: $otp",
            "Hello {$pending['fields']['name']},\n\nYour code for the ZMA demo is: $otp\n\nIt works for " . OTP_MINUTES .
            " minutes. If you didn't ask for it, you can ignore this email.\n\nZMA\nhttps://zmaglobal.app", '', '', $pending['fields']['email']);
    } catch (Throwable $e) {
        error_log('ZMA demo: sign-up code not sent: ' . $e->getMessage());
        return false;
    }
    $pending['otp'] = hash('sha256', $otp . session_id());
    // Local testing only: with the environment variable ZMA_DEMO_SHOW_CODE=1 the code is also shown
    // on the page. Never set it on the live server.
    if (getenv('ZMA_DEMO_SHOW_CODE') === '1') $pending['test_code'] = $otp;
    $pending['expires'] = time() + OTP_MINUTES * 60;
    $pending['sent_at'] = time();
    $pending['tries'] = 0;
    return true;
}

// A verified sign-up: store it, email it to us, open the demo.
function start_demo(array $f): void {
    $db = demo_db();
    if (!$db) back(['The demo is being updated. Please try again shortly.']);
    try {
        $db->exec('CREATE TABLE IF NOT EXISTS ' . t('leads') . " (`id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            `created_at` DATETIME NOT NULL, `name` VARCHAR(100) NOT NULL, `company` VARCHAR(150) NOT NULL, `email` VARCHAR(200) NOT NULL,
            `phone` VARCHAR(40) NOT NULL DEFAULT '', `country` VARCHAR(80) NOT NULL DEFAULT '', `ip` VARCHAR(45) NOT NULL DEFAULT '',
            `user_agent` VARCHAR(255) NOT NULL DEFAULT '', KEY `i_email` (`email`), KEY `i_created` (`created_at`))
            ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
        // Has this email signed up before? (The column compares without regard to upper/lower case.)
        $q = $db->prepare('SELECT COUNT(*) AS n, MIN(created_at) AS first, MAX(created_at) AS last FROM ' . t('leads') . ' WHERE email = ?');
        $q->execute([$f['email']]);
        $before = $q->fetch() ?: ['n' => 0];
        $q = $db->prepare('INSERT INTO ' . t('leads') . ' (created_at, name, company, email, phone, country, ip, user_agent)
            VALUES (UTC_TIMESTAMP(), ?, ?, ?, ?, ?, ?, ?)');
        $q->execute([$f['name'], $f['company'], $f['email'], $f['phone'], $f['country'], $ip,
            mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255)]);
    } catch (Throwable $e) {
        error_log('ZMA demo sign-up: ' . $e->getMessage());
        back(['Something went wrong on our side. Please try again.']);
    }
    // The lead email is a courtesy: if it fails, the person still gets the demo and the lead is in the table.
    if ($cfg = mail_config()) {
        try {
            // A returning email is flagged in the subject and the first line, so it isn't counted as a new lead.
            $times = (int) $before['n'];
            $nth = $times + 1;
            $ordinal = $nth . (in_array($nth % 100, [11, 12, 13], true) ? 'th' : ([1 => 'st', 2 => 'nd', 3 => 'rd'][$nth % 10] ?? 'th'));
            $subject = $times
                ? "REPEAT demo sign-up ($ordinal time, not a new lead): " . ($f['company'] ?: $f['name'])
                : 'New demo sign-up: ' . ($f['company'] ?: $f['name']);
            $intro = $times
                ? "REPEAT SIGN-UP - not a new lead. This email has used the demo before: this is the $ordinal time.\n" .
                  "First sign-up: {$before['first']} UTC. Previous one: {$before['last']} UTC.\n\n"
                : "Someone signed up for the free demo and confirmed their email. This is a new lead.\n\n";
            smtp_send(['from_name' => 'ZMA website'] + $cfg, $subject, $intro .
                "Name: {$f['name']}\nCompany: {$f['company']}\nEmail: {$f['email']} (verified)\nPhone / WhatsApp: " . ($f['phone'] ?: '-') .
                "\nCountry: " . ($f['country'] ?: '-') . "\nWhen: " . gmdate('Y-m-d H:i') . " UTC\nIP: $ip\n\nReply to this email to write to them directly.",
                $f['email'], $f['name']);
        } catch (Throwable $e) {
            error_log('ZMA demo: lead email not sent: ' . $e->getMessage());
        }
    }
    session_regenerate_id(true);
    unset($_SESSION['pending'], $_SESSION['old']);
    $_SESSION['demo_started'] = time();
    $_SESSION['demo_user'] = ['name' => $f['name'], 'company' => $f['company'], 'email' => $f['email'], 'country' => $f['country']];
    back();
}

if (isset($_GET['change'])) { unset($_SESSION['pending']); back(); }

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $post = fn($k, $max) => is_string($_POST[$k] ?? null) ? mb_substr(trim(preg_replace('/\s+/u', ' ', $_POST[$k])), 0, $max) : '';
    if (!hash_equals((string) ($_SESSION['token'] ?? ''), $post('token', 64))) back(['Your session timed out. Please try again.']);
    $step = $post('step', 10);
    $pending = $_SESSION['pending'] ?? null;

    if ($step === 'verify' || $step === 'resend') {
        if (!$pending) back(['Please fill in the form again.']);
        if ($step === 'resend') {
            if (time() - $pending['sent_at'] < OTP_RESEND_WAIT) back(['Please wait a minute before asking for a new code.']);
            if (($pending['resends'] ?? 0) >= OTP_RESENDS) back(['No more codes for this sign-up. Please check your spam folder, or use a different email.']);
            if (!rate_ok('otp', 6, 3600)) back(['Too many codes from your connection. Please try again in an hour.']);
            $pending['resends'] = ($pending['resends'] ?? 0) + 1;
            if (!send_otp($pending)) back(['We could not send an email to that address. Please check it, or try again shortly.']);
            $_SESSION['pending'] = $pending;
            back(['We sent you a new code.']);
        }
        if (time() > $pending['expires']) back(['That code has expired. Ask for a new one below.']);
        $pending['tries']++;
        $entered = preg_replace('/\D/', '', $post('otp', 12));
        if (!hash_equals($pending['otp'], hash('sha256', $entered . session_id()))) {
            if ($pending['tries'] >= OTP_TRIES) { unset($_SESSION['pending']); back(['Too many wrong codes. Please fill in the form again.']); }
            $_SESSION['pending'] = $pending;
            back(['That code is not right. Please check the email and try again.']);
        }
        start_demo($pending['fields']);
    }

    // Step 1: the details form with the picture code.
    $fields = ['name' => $post('name', 100), 'company' => $post('company', 150), 'email' => $post('email', 200),
        'phone' => $post('phone', 40), 'country' => $post('country', 80)];
    $_SESSION['old'] = $fields;
    $expected = (string) ($_SESSION['captcha'] ?? '');
    unset($_SESSION['captcha']);   // every picture code works once
    if ($post('website', 100) !== '') back(['Please try again.']);   // bots fill in the hidden field
    if (!rate_ok('signup', 10, 3600)) back(['Too many attempts from your connection. Please try again in an hour.']);
    $errs = [];
    if (mb_strlen($fields['name']) < 2) $errs[] = 'Please enter your name.';
    if ($fields['company'] === '') $errs[] = 'Please enter your company.';
    if (!filter_var($fields['email'], FILTER_VALIDATE_EMAIL)) $errs[] = 'Please enter a valid email address.';
    if ($expected === '' || !hash_equals($expected, $post('code', 10))) $errs[] = 'The 5-digit code didn\'t match. Please type the new one below.';
    if ($errs) back($errs);
    if (!rate_ok('otp', 6, 3600)) back(['Too many codes from your connection. Please try again in an hour.']);
    $pending = ['fields' => $fields, 'resends' => 0];
    if (!send_otp($pending)) back(['We could not send an email to that address. Please check it, or try again shortly.']);
    $_SESSION['pending'] = $pending;
    back();
}

$access = demo_access();
$signedIn = $access['state'] === 'active';
$pending = !$signedIn ? ($_SESSION['pending'] ?? null) : null;
if (!$signedIn) {
    $_SESSION['token'] ??= bin2hex(random_bytes(16));
    if (!$pending) new_code();
}
$user = $_SESSION['demo_user'] ?? ['name' => 'Demo User', 'company' => 'Demo Company', 'email' => '', 'country' => ''];
$initials = strtoupper(implode('', array_map(fn($w) => mb_substr($w, 0, 1), array_slice(preg_split('/\s+/u', trim($user['name'])) ?: ['D'], 0, 2)))) ?: 'DU';
if ($signedIn) {
    $config = demo_config() + ['seconds_left' => $access['left'], 'user' => $user];
    $json = json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
}
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="google-site-verification" content="15F5r8Kg8kAbePR0CAn-RvKZuE_4OfWw5cv-rRMtPUc">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#ffffff">
<title>ZMA | Demo account</title>
<link rel="icon" type="image/png" href="../assets/icon.png">
<link rel="stylesheet" href="demo.css">
</head>
<body>

<div class="strip">You're using a free demo account with one month of data.<a href="../index.html#contact">Get the Global Plan</a></div>

<header class="top">
  <div class="top-in">
    <a class="logo" href="../index.html" title="ZMA home"><img src="../img/zma-logo.png" alt="ZMA" width="137" height="50"></a>
    <div class="top-right">
      <a class="pill wa" href="https://wa.me/13029569173" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
        <span class="lbl">WhatsApp</span>
      </a>
<?php if ($signedIn): ?>
      <a class="pill" href="#/saved" id="nav-saved">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
        <span class="lbl">Saved Parameters</span>
      </a>
      <a class="pill" href="#/" id="nav-back" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12H4m6-6-6 6 6 6"/></svg>
        <span class="lbl">Back to Search Engine</span>
      </a>
<?php endif; ?>
      <span class="pill" title="Language">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.6 5.7 3.6 9s-1.1 6.3-3.6 9c-2.5-2.7-3.6-5.7-3.6-9S9.5 5.7 12 3z"/></svg>
        <b>EN</b>
      </span>
<?php if ($signedIn): ?>
      <span class="sep"></span>
      <div class="user">
        <button class="user-btn" type="button" id="user-btn" aria-haspopup="true" aria-expanded="false">
          <span class="avatar"><?= h($initials) ?></span>
          <span class="user-name"><?= h($user['name']) ?><small><?= h($user['company']) ?></small></span>
        </button>
        <div class="menu" id="user-menu" hidden>
          <div class="email"><?= h($user['email']) ?></div>
          <a href="#/profile">Go to Profile</a>
          <hr>
          <a href="../index.html#contact">Get full access</a>
          <a href="../index.html">Exit demo</a>
        </div>
      </div>
<?php endif; ?>
    </div>
  </div>
</header>

<?php if ($signedIn): ?>
<main id="app"><div class="spinner" aria-label="Loading"></div></main>
<noscript><p class="empty">The demo needs JavaScript.</p></noscript>
<script type="application/json" id="demo-config"><?= $json ?></script>
<script src="demo.js"></script>
<?php elseif ($pending): ?>
<main class="gate-wrap">
  <div class="card gate">
    <h1>Check your email</h1>
    <p class="hint">We sent a 6-digit code to <b><?= h($pending['fields']['email']) ?></b>. Type it below to open the demo. It works for <?= OTP_MINUTES ?> minutes.</p>
<?php if (getenv('ZMA_DEMO_SHOW_CODE') === '1' && !empty($pending['test_code'])): ?>
    <p class="gate-ended">Test mode (this computer only): the code is <b><?= h($pending['test_code']) ?></b></p>
<?php endif; ?>
<?php if ($errors): ?>
    <div class="err" role="alert"><?= implode('<br>', array_map('h', array_unique($errors))) ?></div>
<?php endif; ?>
    <form method="post" action="./" class="otp-form" autocomplete="off">
      <div class="field"><label for="g-otp">Code from the email</label>
        <input class="control otp" id="g-otp" name="otp" inputmode="numeric" pattern="\d{6}" maxlength="6" required autocomplete="one-time-code" autofocus></div>
      <input type="hidden" name="step" value="verify">
      <input type="hidden" name="token" value="<?= h($_SESSION['token']) ?>">
      <button class="btn btn-primary" type="submit">Verify and open the demo</button>
    </form>
    <form method="post" action="./" class="otp-more">
      <input type="hidden" name="step" value="resend">
      <input type="hidden" name="token" value="<?= h($_SESSION['token']) ?>">
      <span>Didn't get it? Check your spam folder, or</span> <button class="linkish" type="submit">send a new code</button>
      <span>·</span> <a href="./?change=1">use a different email</a>
    </form>
  </div>
</main>
<?php else: ?>
<main class="gate-wrap">
  <form class="card gate" method="post" action="./" autocomplete="on" novalidate>
<?php if ($access['state'] === 'expired' && !$errors): ?>
    <p class="gate-ended">Your demo session has ended. Fill in the form again to start a new one, or <a href="../index.html#contact">talk to us about the Global Plan</a>.</p>
<?php endif; ?>
    <h1>Try the ZMA demo</h1>
    <p class="hint">Search real trade records free for one month of data. Tell us who you are and we'll email you a code to open it.</p>
<?php if ($errors): ?>
    <div class="err" role="alert"><?= implode('<br>', array_map('h', array_unique($errors))) ?></div>
<?php endif; ?>
    <div class="gate-grid">
      <div class="field"><label for="g-name">Full name</label><input class="control" id="g-name" name="name" required maxlength="100" autocomplete="name" value="<?= h($old['name']) ?>"></div>
      <div class="field"><label for="g-company">Company</label><input class="control" id="g-company" name="company" required maxlength="150" autocomplete="organization" value="<?= h($old['company']) ?>"></div>
      <div class="field"><label for="g-email">Work email</label><input class="control" id="g-email" name="email" type="email" required maxlength="200" autocomplete="email" value="<?= h($old['email']) ?>"></div>
      <div class="field"><label for="g-phone">Phone / WhatsApp <span class="opt">optional</span></label><input class="control" id="g-phone" name="phone" type="tel" maxlength="40" autocomplete="tel" value="<?= h($old['phone']) ?>"></div>
      <div class="field full"><label for="g-country">Country <span class="opt">optional</span></label><input class="control" id="g-country" name="country" maxlength="80" autocomplete="country-name" value="<?= h($old['country']) ?>"></div>
    </div>
    <div class="code-row">
      <img src="./?code=<?= random_int(1, 999999) ?>" width="170" height="56" alt="A 5-digit code">
      <div class="field"><label for="g-code">Type the 5-digit code</label><input class="control" id="g-code" name="code" inputmode="numeric" pattern="\d{5}" maxlength="5" required autocomplete="off"></div>
    </div>
    <p class="code-new">Can't read it? <a href="./">Get a new code</a></p>
    <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
    <input type="hidden" name="token" value="<?= h($_SESSION['token']) ?>">
    <input type="hidden" name="step" value="details">
    <div class="actions"><button class="btn btn-primary" type="submit">Email me a code</button></div>
    <p class="gate-legal">We'll use these details to follow up about ZMA. See our <a href="../privacy.html">Privacy Policy</a>.</p>
  </form>
</main>
<?php endif; ?>
<a class="wa-float" href="https://wa.me/13029569173" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg></a>
</body>
</html>
