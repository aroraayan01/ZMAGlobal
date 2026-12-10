<?php
// MySQL settings for the demo (demo/). Copy this file to zma-demo-db.php ONE FOLDER ABOVE the
// website folder (next to zma-mail.php), fill in the database details, set permissions to 600.
// Never upload it into the website itself.
return [
    'host'   => 'localhost',
    'port'   => 3306,
    'name'   => 'DATABASE-NAME',       // the database the zma-demo-XX.sql.gz files were imported into
    'user'   => 'DATABASE-USER',
    'pass'   => 'DATABASE-PASSWORD',
    'prefix' => 'zma_demo_',           // table prefix used by the import files

    // Optional: where the demo keeps its small cache and rate-limit files. Defaults to a
    // zma-demo-cache folder next to this file; the web server must be able to write there.
    // 'cache_dir' => '/home/USER/zma-demo-cache',
];
