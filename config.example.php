<?php
// Copy to config.local.php. Never commit your instance configuration.
return [
    'database' => [
        'dsn' => 'mysql:host=localhost;dbname=production_cloud;charset=utf8mb4',
        'user' => 'production_cloud',
        'password' => 'CHANGE_ME',
    ],
    'storage' => __DIR__ . '/storage', // Must be outside public/.
    'base_path' => '', // e.g. /cloud for https://example.com/cloud
    'secure_cookies' => true, // false ONLY for local HTTP development
    'max_upload_bytes' => 100 * 1024 * 1024,
];
