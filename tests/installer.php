<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/installer.php';
$count = 0;
function test_setup(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException('FAIL: ' . $label); $count++; echo 'PASS: ' . $label . "\n"; }
function invalid_setup(callable $fn, string $label): void { try { $fn(); } catch (InvalidArgumentException $e) { test_setup(true, $label); return; } test_setup(false, $label); }
$_SERVER['SCRIPT_NAME'] = '/cloud/install.php';
$_SERVER['HTTPS'] = 'on';
$input = ['db_host' => 'mysql.example.invalid', 'db_port' => '3306', 'db_name' => 'production_test', 'db_user' => 'test-user', 'db_password' => 'database-test-only', 'admin_name' => 'Test Admin', 'admin_email' => 'admin@example.invalid', 'admin_password' => 'installer-test-passphrase', 'admin_password_confirmation' => 'installer-test-passphrase', 'storage' => '/tmp/production-private-storage'];
$result = setup_validate($input);
test_setup($result['config']['base_path'] === '/cloud', 'Setup detects subdirectory path');
test_setup($result['config']['secure_cookies'] === true, 'HTTPS enables secure instance cookies');
test_setup($result['config']['max_upload_bytes'] === 104857600, 'Setup configures 100 MiB upload limit');
test_setup($result['admin']['email'] === 'admin@example.invalid', 'Admin credentials validated');
foreach (['db_host' => 'localhost;dbname=other', 'db_port' => '70000', 'db_name' => 'db;charset=latin1', 'admin_email' => 'invalid', 'admin_password_confirmation' => 'different', 'storage' => 'public/uploads'] as $key => $value) invalid_setup(fn() => setup_validate(array_replace($input, [$key => $value])), 'Invalid setup field rejected: ' . $key);
invalid_setup(fn() => setup_validate(array_replace($input, ['admin_password' => str_repeat('a', 73)])), 'Overlong admin password rejected');
invalid_setup(fn() => setup_validate(array_replace($input, ['db_user' => ['malformed']])), 'Array-shaped form field rejected');
$_SERVER['SCRIPT_NAME'] = '/install.php'; test_setup(setup_base_path() === '', 'Setup detects domain-root installation');
$_SERVER['HTTPS'] = 'off'; $_SERVER['REMOTE_ADDR'] = '203.0.113.1'; test_setup(!setup_https() && !setup_local(), 'Internet HTTP is not trusted');
$_SERVER['REMOTE_ADDR'] = '127.0.0.1'; test_setup(setup_local(), 'Local HTTP remains testable');
test_setup(setup_escape('<secret>') === '&lt;secret&gt;', 'Setup output is HTML escaped');
echo "\n$count installer checks passed.\n";
