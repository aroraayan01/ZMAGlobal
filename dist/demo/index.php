<?php
// The demo page. Visitors fill in a short sign-up form with a 5-digit code first; that starts a
// demo session of DEMO_MINUTES (see lib.php). Sign-ups are saved in the leads table.
declare(strict_types=1);
require __DIR__ . '/lib.php';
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
$errors = [];
$old = ['name' => '', 'company' => '', 'email' => '', 'phone' => '', 'country' => ''];
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $post = fn($k, $max) => is_string($_POST[$k] ?? null) ? mb_substr(trim(preg_replace('/\s+/u', ' ', $_POST[$k])), 0, $max) : '';
    $old = ['name' => $post('name', 100), 'company' => $post('company', 150), 'email' => $post('email', 200),
        'phone' => $post('phone', 40), 'country' => $post('country', 80)];
    $code = $post('code', 10);
    $expected = (string) ($_SESSION['captcha'] ?? '');
    unset($_SESSION['captcha']);   // every code works once

    if (!hash_equals((string) ($_SESSION['token'] ?? ''), $post('token', 64))) $errors[] = 'Your session timed out. Please try again.';
    elseif ($post('website', 100) !== '') $errors[] = 'Please try again.';   // bots fill in the hidden field
    elseif (!rate_ok('signup', 10, 3600)) $errors[] = 'Too many attempts from your connection. Please try again in an hour.';
    else {
        if (mb_strlen($old['name']) < 2) $errors[] = 'Please enter your name.';
        if ($old['company'] === '') $errors[] = 'Please enter your company.';
        if (!filter_var($old['email'], FILTER_VALIDATE_EMAIL)) $errors[] = 'Please enter a valid email address.';
        if ($expected === '' || !hash_equals($expected, $code)) $errors[] = 'The code didn\'t match. Please type the new code below.';
    }
    if (!$errors) {
        $db = demo_db();
        if (!$db) {
            $errors[] = 'The demo is being updated. Please try again shortly.';
        } else {
            try {
                $db->exec('CREATE TABLE IF NOT EXISTS ' . t('leads') . " (`id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                    `created_at` DATETIME NOT NULL, `name` VARCHAR(100) NOT NULL, `company` VARCHAR(150) NOT NULL, `email` VARCHAR(200) NOT NULL,
                    `phone` VARCHAR(40) NOT NULL DEFAULT '', `country` VARCHAR(80) NOT NULL DEFAULT '', `ip` VARCHAR(45) NOT NULL DEFAULT '',
                    `user_agent` VARCHAR(255) NOT NULL DEFAULT '', KEY `i_email` (`email`), KEY `i_created` (`created_at`))
                    ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
                $q = $db->prepare('INSERT INTO ' . t('leads') . ' (created_at, name, company, email, phone, country, ip, user_agent)
                    VALUES (UTC_TIMESTAMP(), ?, ?, ?, ?, ?, ?, ?)');
                $q->execute([$old['name'], $old['company'], $old['email'], $old['phone'], $old['country'],
                    substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45), mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255)]);
                session_regenerate_id(true);
                $_SESSION['demo_started'] = time();
                $_SESSION['demo_user'] = ['name' => $old['name'], 'company' => $old['company'], 'email' => $old['email'], 'country' => $old['country']];
                header('Location: ./', true, 303);
                exit;
            } catch (Throwable $e) {
                error_log('ZMA demo sign-up: ' . $e->getMessage());
                $errors[] = 'Something went wrong on our side. Please try again.';
            }
        }
    }
}

$access = demo_access();
$signedIn = $access['state'] === 'active';
if (!$signedIn) {
    $_SESSION['token'] ??= bin2hex(random_bytes(16));
    new_code();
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
<?php else: ?>
<main class="gate-wrap">
  <form class="card gate" method="post" action="./" autocomplete="on" novalidate>
<?php if ($access['state'] === 'expired' && !$errors): ?>
    <p class="gate-ended">Your demo session has ended. Fill in the form again to start a new one, or <a href="../index.html#contact">talk to us about the Global Plan</a>.</p>
<?php endif; ?>
    <h1>Try the ZMA demo</h1>
    <p class="hint">Search real trade records free for one month of data. Tell us who you are and we'll open the demo for you.</p>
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
    <div class="actions"><button class="btn btn-primary" type="submit">Start the demo</button></div>
    <p class="gate-legal">We'll use these details to follow up about ZMA. See our <a href="../privacy.html">Privacy Policy</a>.</p>
  </form>
</main>
<?php endif; ?>
</body>
</html>
