<?php
declare(strict_types=1);
// Only for the explicitly launched isolated CLI test server.
if (PHP_SAPI !== 'cli-server' || !getenv('PRODUCTION_CLOUD_TEST_HTTP_CONFIG')) { http_response_code(404); exit; }
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/assets/') && is_file(dirname(__DIR__) . '/public' . $path)) return false;
define('PRODUCTION_CLOUD_CONFIG', getenv('PRODUCTION_CLOUD_TEST_HTTP_CONFIG'));
require dirname(__DIR__) . '/public/index.php';
