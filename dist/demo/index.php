<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-cache');
header('X-Robots-Tag: noindex');
$config = demo_config();
$json = json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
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
      <a class="pill" href="#/saved" id="nav-saved">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3h12v18l-6-4-6 4z"/></svg>
        <span class="lbl">Saved Parameters</span>
      </a>
      <a class="pill" href="#/" id="nav-back" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 12H4m6-6-6 6 6 6"/></svg>
        <span class="lbl">Back to Search Engine</span>
      </a>
      <span class="pill" title="Language">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.6 5.7 3.6 9s-1.1 6.3-3.6 9c-2.5-2.7-3.6-5.7-3.6-9S9.5 5.7 12 3z"/></svg>
        <b>EN</b>
      </span>
      <span class="sep"></span>
      <div class="user">
        <button class="user-btn" type="button" id="user-btn" aria-haspopup="true" aria-expanded="false">
          <span class="avatar">DU</span>
          <span class="user-name">Demo User<small>Demo Company</small></span>
        </button>
        <div class="menu" id="user-menu" hidden>
          <div class="email">demo@zmaglobal.app</div>
          <a href="#/profile">Go to Profile</a>
          <hr>
          <a href="../index.html#contact">Get full access</a>
          <a href="../index.html">Exit demo</a>
        </div>
      </div>
    </div>
  </div>
</header>

<main id="app"><div class="spinner" aria-label="Loading"></div></main>

<noscript><p class="empty">The demo needs JavaScript.</p></noscript>
<script type="application/json" id="demo-config"><?= $json ?></script>
<script src="demo.js"></script>
</body>
</html>
