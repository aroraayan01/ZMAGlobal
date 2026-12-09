<?php
// Settings for send.php. Copy this file to zma-mail.php ONE FOLDER ABOVE the website
// folder (e.g. /home/USER/zma-mail.php when the site is in /home/USER/public_html),
// then put the support@zma.app mailbox password in it. Never upload it into the site.
return [
    'smtp_host'   => 'server198.web-hosting.com', // the zma.app mail server
    'smtp_port'   => 465,
    'smtp_secure' => 'ssl',                        // 'ssl' for 465, 'tls' for 587
    'smtp_user'   => 'support@zma.app',
    'smtp_pass'   => 'PUT-THE-MAILBOX-PASSWORD-HERE',

    'from'        => 'support@zma.app',
    'from_name'   => 'ZMA website',
    'to'          => 'support@zma.app',

    // Optional. Defaults to a zma-form-data folder next to this file.
    // 'data_dir' => '/home/USER/zma-form-data',
    // 'max_per_email_per_hour' => 3,
    // 'max_per_hour' => 60,
];
