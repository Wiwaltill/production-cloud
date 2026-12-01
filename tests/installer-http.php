<?php
declare(strict_types=1);
$dsn = getenv('TEST_INSTALL_MYSQL_DSN') ?: '';
if (!preg_match('/^mysql:.*dbname=[a-zA-Z0-9_]*_test(?:;|$)/', $dsn)) throw new RuntimeException('TEST_INSTALL_MYSQL_DSN must name a separate disposable *_test database.');
$pdo = new PDO($dsn, getenv('TEST_MYSQL_USER') ?: '', getenv('TEST_MYSQL_PASSWORD') ?: '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
if ($pdo->query('SHOW TABLES')->fetch()) throw new RuntimeException('Installer test database must be empty. Nothing changed.');
$root = sys_get_temp_dir() . '/production-cloud-installer-' . bin2hex(random_bytes(6));
mkdir($root . '/public', 0700, true); mkdir($root . '/database', 0700);
copy(dirname(__DIR__) . '/database/schema.sql', $root . '/database/schema.sql');
$socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr); $address = stream_socket_get_name($socket, false); fclose($socket);
$env = getenv(); $env['PRODUCTION_CLOUD_TEST_SETUP_ROOT'] = $root; $env['PRODUCTION_CLOUD_TEST_HTTP_CONFIG'] = $root . '/config.local.php';
$log = $root . '/http.log';
$server = proc_open([PHP_BINARY, '-S', $address, '-t', dirname(__DIR__) . '/public', __DIR__ . '/http-router.php'], [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, dirname(__DIR__), $env);
if (!is_resource($server)) throw new RuntimeException('Could not start installer HTTP server.'); fclose($pipes[0]);
$count = 0;
function installer_http_check(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException('FAIL: ' . $label); $count++; echo 'PASS: ' . $label . "\n"; }
$cookies = [];
$request = function (string $path, ?array $form = null) use ($address, &$cookies): array {
    $headers = ['Cookie: ' . implode('; ', array_map(fn($k, $v) => $k . '=' . $v, array_keys($cookies), $cookies))];
    if ($form !== null) $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    $context = stream_context_create(['http' => ['method' => $form === null ? 'GET' : 'POST', 'content' => $form === null ? '' : http_build_query($form), 'header' => implode("\r\n", $headers), 'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 20]]);
    $body = file_get_contents('http://' . $address . $path, false, $context);
    if ($body === false) throw new RuntimeException('Installer HTTP request failed.');
    foreach ($http_response_header as $h) if (preg_match('/^Set-Cookie:\s*([^=]+)=([^;]*)/i', $h, $m)) $cookies[$m[1]] = $m[2];
    preg_match('/HTTP\/\S+ (\d+)/', $http_response_header[0], $status);
    return ['status' => (int)$status[1], 'body' => $body];
};
$token = function (string $body): string { if (!preg_match('/name="csrf" value="([a-f0-9]+)"/', $body, $m)) throw new RuntimeException('No CSRF token.'); return $m[1]; };
try {
    for ($i = 0; $i < 50; $i++) { $probe = @stream_socket_client('tcp://' . $address, $errno, $errstr, .1); if ($probe) { fclose($probe); break; } usleep(100000); }
    $r = $request('/index.php'); installer_http_check($r['status'] === 303, 'Unconfigured index redirects to installer');
    $r = $request('/install.php'); installer_http_check(str_contains($r['body'], 'Serverprüfung') && str_contains($r['body'], 'setup.key fehlt'), 'Installer explains prerequisites and missing setup key'); $csrf = $token($r['body']);
    $r = $request('/install.php', ['action' => 'install', 'csrf' => $csrf]); installer_http_check($r['status'] === 403 && !file_exists($root . '/config.local.php'), 'Setup cannot run without owner key');
    $key = bin2hex(random_bytes(24)); file_put_contents($root . '/setup.key', $key);
    $r = $request('/install.php', ['action' => 'unlock', 'csrf' => 'wrong', 'setup_key' => $key]); installer_http_check($r['status'] === 403, 'Installer rejects invalid CSRF');
    $r = $request('/install.php', ['action' => 'unlock', 'csrf' => $csrf, 'setup_key' => 'wrong-key']); installer_http_check($r['status'] === 403, 'Installer rejects wrong owner key');
    $r = $request('/install.php', ['action' => 'unlock', 'csrf' => $csrf, 'setup_key' => $key]); installer_http_check($r['status'] === 200 && str_contains($r['body'], 'Datenbankpasswort'), 'Owner key unlocks database form'); $csrf = $token($r['body']);
    installer_http_check(!str_contains($r['body'], $key), 'Setup key never echoed into form');
    preg_match('/host=([^;]+)/', $dsn, $host); preg_match('/port=([^;]+)/', $dsn, $port); preg_match('/dbname=([^;]+)/', $dsn, $database);
    $form = ['action' => 'install', 'csrf' => $csrf, 'db_host' => $host[1], 'db_port' => $port[1] ?? '3306', 'db_name' => $database[1], 'db_user' => getenv('TEST_MYSQL_USER'), 'db_password' => getenv('TEST_MYSQL_PASSWORD'), 'admin_name' => 'Setup Admin', 'admin_email' => 'setup@example.invalid', 'admin_password' => 'installer-test-passphrase', 'admin_password_confirmation' => 'installer-test-passphrase', 'storage' => $root . '/storage'];
    // Rotating the local owner key invalidates the unlocked browser session.
    file_put_contents($root . '/setup.key', bin2hex(random_bytes(24)));
    $r = $request('/install.php', $form); installer_http_check($r['status'] === 403, 'Rotated setup key invalidates setup session');
    file_put_contents($root . '/setup.key', $key);
    $r = $request('/install.php', array_replace($form, ['db_password' => 'incorrect-database-secret'])); installer_http_check($r['status'] === 422 && str_contains($r['body'], 'Datenbankverbindung fehlgeschlagen'), 'Wrong database credentials receive actionable error');
    installer_http_check(!str_contains($r['body'], 'incorrect-database-secret') && !str_contains($r['body'], 'installer-test-passphrase'), 'Database and admin passwords not echoed on error');
    $pdo->exec('CREATE TABLE installer_existing_data (id INT)');
    $r = $request('/install.php', $form); installer_http_check($r['status'] === 422 && str_contains($r['body'], 'nicht leer'), 'Nonempty database is refused');
    installer_http_check((int)$pdo->query('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()')->fetchColumn() === 1, 'Existing database tables are untouched');
    $pdo->exec('DROP TABLE installer_existing_data');
    $r = $request('/install.php', array_replace($form, ['storage' => $root . '/public/uploads'])); installer_http_check($r['status'] === 422 && !file_exists($root . '/config.local.php'), 'Public upload storage is refused before configuration is written');
    $r = $request('/install.php', $form); installer_http_check($r['status'] === 200 && str_contains($r['body'], 'Installation abgeschlossen'), 'Web installer completes real MariaDB installation');
    installer_http_check(file_exists($root . '/config.local.php') && !file_exists($root . '/setup.key'), 'Private config written and setup key removed');
    $config = require $root . '/config.local.php'; installer_http_check($config['storage'] === realpath($root . '/storage') && $config['base_path'] === '', 'Storage and base path configured correctly');
    installer_http_check((fileperms($root . '/config.local.php') & 0777) === 0600, 'Private config is owner-readable only');
    $admin = $pdo->query('SELECT * FROM users')->fetch(PDO::FETCH_ASSOC);
    installer_http_check($admin['role'] === 'admin' && password_verify('installer-test-passphrase', $admin['password_hash']) && (int)$admin['must_change_password'] === 0, 'First administrator receives chosen hashed password');
    $checksum = hash_file('sha256', $root . '/config.local.php');
    foreach ([null, $form] as $post) { $r = $request('/install.php', $post); installer_http_check(str_contains($r['body'], 'Assistent gesperrt') && hash_file('sha256', $root . '/config.local.php') === $checksum, 'Completed installer cannot overwrite existing configuration'); }
    $r = $request('/index.php'); installer_http_check($r['status'] === 200 && str_contains($r['body'], 'Willkommen zurück'), 'Installed application reaches login');
    $r = $request('/index.php', ['action' => 'login', 'csrf' => $token($r['body']), 'email' => 'setup@example.invalid', 'password' => 'installer-test-passphrase']); installer_http_check($r['status'] === 303, 'New administrator can sign in');
    $r = $request('/index.php'); installer_http_check($r['status'] === 200 && str_contains($r['body'], 'Produktionen im Blick.'), 'Freshly installed administrator reaches workspace');
    echo "\n$count installer HTTP checks passed (MariaDB).\n";
} catch (Throwable $e) {
    if (is_file($log)) fwrite(STDERR, file_get_contents($log)); throw $e;
} finally {
    proc_terminate($server); proc_close($server);
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST);
    foreach ($files as $f) { if ($f->isDir()) rmdir($f->getPathname()); else unlink($f->getPathname()); } rmdir($root);
}
