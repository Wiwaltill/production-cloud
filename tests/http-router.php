<?php
declare(strict_types=1);
// Only for the explicitly launched isolated CLI test server.
if (PHP_SAPI !== 'cli-server' || !getenv('PRODUCTION_CLOUD_TEST_HTTP_CONFIG')) { http_response_code(404); exit; }
if (($_SERVER['HTTP_X_TEST_HTTPS'] ?? '') === '1') $_SERVER['HTTPS'] = 'on';
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/install.php' && getenv('PRODUCTION_CLOUD_TEST_SETUP_ROOT')) {
    define('PRODUCTION_CLOUD_SETUP_ROOT', getenv('PRODUCTION_CLOUD_TEST_SETUP_ROOT'));
    require dirname(__DIR__) . '/public/install.php';
    return true;
}
if (str_starts_with($path, '/assets/') && is_file(dirname(__DIR__) . '/public' . $path)) return false;
define('PRODUCTION_CLOUD_CONFIG', getenv('PRODUCTION_CLOUD_TEST_HTTP_CONFIG'));
if (in_array($path, ['/portal-login', '/portal-login/', '/portal-login.php'], true)) { require dirname(__DIR__) . '/public/portal-login.php'; return true; }
require dirname(__DIR__) . '/public/index.php';
