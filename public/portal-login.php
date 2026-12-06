<?php
declare(strict_types=1);
// Dedicated callback without query parameters; no web-server rewrite is required.
define('PRODUCTION_CLOUD_PORTAL_CALLBACK', true);
require __DIR__ . '/index.php';
