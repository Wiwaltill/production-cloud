<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/core.php';
require dirname(__DIR__) . '/app/installer.php';
try {
    $configFile = dirname(__DIR__) . '/config.local.php';
    if (!is_file($configFile)) throw new RuntimeException('Bitte zuerst config.example.php nach config.local.php kopieren und anpassen.');
    $c = require $configFile;
    if (!is_dir($c['storage']) && !mkdir($c['storage'], 0700, true)) throw new RuntimeException('Speicherverzeichnis konnte nicht erstellt werden.');
    $pdo = db();
    foreach (explode(';', file_get_contents(dirname(__DIR__) . '/database/schema.sql')) as $sql) if (trim($sql) !== '') $pdo->exec($sql);
    echo "Datenbankschema ist bereit.\n";
    if (one('SELECT id FROM users LIMIT 1')) { setup_mark_complete(); echo "Benutzer existieren bereits. Kein neuer Administrator angelegt.\n"; exit; }
    $name = trim(readline('Name des Administrators: '));
    $email = trim(readline('E-Mail: '));
    if ($name === '' || strlen($name) > 150 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) throw new RuntimeException('Name oder E-Mail ungültig.');
    // Generate a temporary password instead of exposing typed secrets in terminal history.
    $password = bin2hex(random_bytes(12));
    query('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [$name, strtolower($email), password_hash($password, PASSWORD_DEFAULT), 'admin']);
    setup_mark_complete();
    echo "Administrator angelegt. Temporäres Passwort (nur jetzt sichtbar): " . $password . "\nBeim ersten Login muss das Passwort geändert werden.\n";
} catch (Throwable $e) { fwrite(STDERR, 'Installation fehlgeschlagen: ' . $e->getMessage() . "\n"); exit(1); }
