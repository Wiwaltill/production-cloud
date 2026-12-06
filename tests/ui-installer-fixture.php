<?php
declare(strict_types=1);
// Render the setup screen with a fresh disposable root, never a real install.
$directory = getenv('TEST_UI_OUTPUT');
if (!$directory || !is_dir($directory)) exit;
$root = sys_get_temp_dir() . '/production-cloud-ui-install-' . bin2hex(random_bytes(6));
mkdir($root, 0700);
define('PRODUCTION_CLOUD_SETUP_ROOT', $root);
$_SERVER['HTTPS'] = 'on'; $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
$_SERVER['SCRIPT_NAME'] = '/install.php'; $_SERVER['REQUEST_METHOD'] = 'GET';
try {
    ob_start(); require dirname(__DIR__) . '/public/install.php';
    file_put_contents($directory . '/install.html', ob_get_clean());
} finally { rmdir($root); }
