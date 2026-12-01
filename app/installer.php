<?php
declare(strict_types=1);

// This module deliberately does not load an instance configuration or connect to its database.
function setup_root(): string { return defined('PRODUCTION_CLOUD_SETUP_ROOT') ? PRODUCTION_CLOUD_SETUP_ROOT : dirname(__DIR__); }
function setup_escape(mixed $value): string { return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function setup_base_path(): string {
    $base = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/install.php'));
    if ($base === '/' || $base === '.') return '';
    if (!preg_match('~^/[a-zA-Z0-9/_-]+$~D', $base)) throw new RuntimeException('Bitte die App in einem URL-Pfad mit Buchstaben, Ziffern, Bindestrichen oder Unterstrichen installieren.');
    return $base;
}
function setup_https(): bool { return !empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off'; }
function setup_local(): bool { return in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true); }
function setup_checks(): array {
    return [
        'PHP 8.2 oder neuer' => PHP_VERSION_ID >= 80200,
        'PDO mit MariaDB-/MySQL-Treiber' => extension_loaded('pdo_mysql'),
        'Dateityperkennung (fileinfo)' => extension_loaded('fileinfo'),
        'PHP-Sitzungen' => extension_loaded('session'),
        'Privates Projektverzeichnis beschreibbar' => is_writable(setup_root()),
        'HTTPS-Verbindung (lokal auch HTTP erlaubt)' => setup_https() || setup_local(),
    ];
}
function setup_key_hash(): ?string {
    $path = setup_root() . '/setup.key';
    if (!is_file($path) || !is_readable($path) || filesize($path) > 1024) return null;
    $key = trim((string)file_get_contents($path));
    if (strlen($key) < 24 || strlen($key) > 256 || preg_match('/[\r\n\x00]/', $key)) return null;
    return hash('sha256', $key);
}
function setup_authorized(): bool {
    $hash = setup_key_hash();
    return $hash !== null && isset($_SESSION['setup_key_hash'], $_SESSION['setup_expires']) && $_SESSION['setup_expires'] > time() && hash_equals($hash, $_SESSION['setup_key_hash']);
}
function setup_value(array $values, string $key, int $max, bool $required = true): string {
    if (isset($values[$key]) && !is_string($values[$key])) throw new InvalidArgumentException('Ungültiger Formularwert.');
    $v = trim($values[$key] ?? '');
    if (($required && $v === '') || strlen($v) > $max) throw new InvalidArgumentException('Bitte alle Pflichtfelder korrekt ausfüllen.');
    return $v;
}
function setup_validate(array $values): array {
    $host = setup_value($values, 'db_host', 253);
    if (!preg_match('/^[a-zA-Z0-9.:[\]_-]+$/D', $host)) throw new InvalidArgumentException('Ungültiger Datenbankhost. Bitte nur den Hostnamen, ohne https:// oder Port, eingeben.');
    $port = setup_value($values, 'db_port', 5);
    if (!ctype_digit($port) || (int)$port < 1 || (int)$port > 65535) throw new InvalidArgumentException('Der Datenbankport muss zwischen 1 und 65535 liegen.');
    $name = setup_value($values, 'db_name', 64);
    if (!preg_match('/^[a-zA-Z0-9_$-]+$/D', $name)) throw new InvalidArgumentException('Ungültiger Datenbankname.');
    $user = setup_value($values, 'db_user', 190);
    $dbPassword = $values['db_password'] ?? '';
    if (!is_string($dbPassword) || strlen($dbPassword) > 4096) throw new InvalidArgumentException('Ungültiges Datenbankpasswort.');
    $admin = setup_value($values, 'admin_name', 150);
    $email = strtolower(setup_value($values, 'admin_email', 190));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Bitte eine gültige E-Mail-Adresse für den Administrator eingeben.');
    $password = $values['admin_password'] ?? '';
    if (!is_string($password) || strlen($password) < 12 || strlen($password) > 72) throw new InvalidArgumentException('Das Administratorpasswort muss 12 bis 72 Bytes lang sein. Umlaute benötigen mehrere Bytes.');
    if ($password !== ($values['admin_password_confirmation'] ?? '')) throw new InvalidArgumentException('Die Administratorpasswörter stimmen nicht überein.');
    $storage = setup_value($values, 'storage', 1000);
    if (!str_starts_with($storage, '/') || str_contains($storage, "\0") || str_contains($storage, '://')) throw new InvalidArgumentException('Bitte einen absoluten privaten Speicherpfad eingeben.');
    return [
        'config' => ['database' => ['dsn' => "mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", 'user' => $user, 'password' => $dbPassword], 'storage' => $storage, 'base_path' => setup_base_path(), 'secure_cookies' => setup_https(), 'max_upload_bytes' => 100 * 1024 * 1024],
        'admin' => ['name' => $admin, 'email' => $email, 'password' => $password],
    ];
}
function setup_database(array $configuration): PDO {
    $c = $configuration['database'];
    try {
        return new PDO($c['dsn'], $c['user'], $c['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_TIMEOUT => 5]);
    } catch (PDOException $e) {
        // Never put a PDO message, DSN or credential into the browser or a setup log.
        throw new RuntimeException('Datenbankverbindung fehlgeschlagen. Bitte Host, Port, Datenbankname, Benutzer und Passwort im Hetzner-Panel prüfen.');
    }
}
function setup_storage(string $path): string {
    $public = realpath(setup_root() . '/public');
    if (!$public) throw new RuntimeException('Das öffentliche Verzeichnis public/ wurde nicht gefunden. Bitte die Projektstruktur beibehalten.');
    // Resolve the closest existing parent before creating anything; this catches symlinks too.
    $ancestor = $path;
    while (!file_exists($ancestor) && dirname($ancestor) !== $ancestor) $ancestor = dirname($ancestor);
    $resolved = realpath($ancestor);
    if ($resolved === false || str_starts_with($resolved . '/', $public . '/')) throw new InvalidArgumentException('Der Dateispeicher muss außerhalb von public/ liegen.');
    if (!is_dir($path) && !@mkdir($path, 0700, true)) throw new RuntimeException('Der private Dateispeicher konnte nicht angelegt werden. Bitte Pfad und Schreibrechte prüfen.');
    $real = realpath($path);
    if (!$real || str_starts_with($real . '/', $public . '/') || !is_writable($real)) throw new InvalidArgumentException('Der Dateispeicher muss privat und für PHP beschreibbar sein.');
    $probe = @tempnam($real, '.write-check-');
    if (!$probe) throw new RuntimeException('Schreibprüfung für den privaten Dateispeicher fehlgeschlagen.');
    unlink($probe);
    return $real;
}
function setup_install(array $values): void {
    $data = setup_validate($values);
    foreach (setup_checks() as $label => $ok) if (!$ok) throw new RuntimeException('Voraussetzung fehlt: ' . $label);
    $root = setup_root();
    $guard = @fopen($root . '/.install.guard', 'c');
    if (!$guard) throw new RuntimeException('Installationssperre konnte nicht erstellt werden. Bitte Schreibrechte des Projektverzeichnisses prüfen.');
    @chmod($root . '/.install.guard', 0600);
    $temporary = null; $databaseReady = false;
    try {
        if (!flock($guard, LOCK_EX | LOCK_NB)) throw new RuntimeException('Eine Installation läuft bereits. Bitte kurz warten.');
        if (file_exists($root . '/config.local.php')) throw new RuntimeException('Eine Konfiguration ist bereits vorhanden. Sie wird nicht überschrieben.');
        $pdo = setup_database($data['config']);
        if ($pdo->query('SHOW TABLES')->fetch()) throw new InvalidArgumentException('Die ausgewählte Datenbank ist nicht leer. Bitte eine eigene leere Datenbank verwenden. Bestehende Tabellen werden nicht verändert.');
        $data['config']['storage'] = setup_storage($data['config']['storage']);
        $temporary = $root . '/.install-config-' . bin2hex(random_bytes(12)) . '.php';
        $handle = @fopen($temporary, 'x');
        if (!$handle) throw new RuntimeException('Private Konfiguration konnte nicht vorbereitet werden. Bitte Schreibrechte prüfen.');
        chmod($temporary, 0600);
        $content = "<?php\n// Private instance configuration. Never commit this file.\nreturn " . var_export($data['config'], true) . ";\n";
        try {
            if (fwrite($handle, $content) !== strlen($content) || !fflush($handle)) throw new RuntimeException('Private Konfiguration konnte nicht vollständig geschrieben werden.');
        } finally { fclose($handle); }
        $schema = file_get_contents($root . '/database/schema.sql');
        if ($schema === false) throw new RuntimeException('Datenbankschema fehlt. Bitte alle Projektdateien hochladen.');
        try {
            foreach (explode(';', $schema) as $sql) if (trim($sql) !== '') $pdo->exec($sql);
            $pdo->beginTransaction();
            $statement = $pdo->prepare('INSERT INTO users (name, email, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 0)');
            $statement->execute([$data['admin']['name'], $data['admin']['email'], password_hash($data['admin']['password'], PASSWORD_DEFAULT), 'admin']);
            $pdo->commit();
            $databaseReady = true;
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw new RuntimeException('Das Datenbankschema konnte nicht vollständig angelegt werden. Bitte CREATE-, INDEX- und REFERENCES-Rechte prüfen. Falls Tabellen angelegt wurden, vor dem erneuten Versuch eine leere Datenbank bereitstellen.');
        }
        if (!@rename($temporary, $root . '/config.local.php')) throw new RuntimeException('Die Datenbank wurde eingerichtet, die Konfiguration konnte aber nicht aktiviert werden. Bitte Schreibrechte prüfen und die private .install-config-Datei per SFTP als config.local.php sichern. Nicht erneut in dieselbe Datenbank installieren.');
        $temporary = null;
        @unlink($root . '/setup.key');
    } finally {
        // Keep a fully prepared configuration if activation failed after DB setup.
        if ($temporary && !$databaseReady && is_file($temporary)) unlink($temporary);
        flock($guard, LOCK_UN); fclose($guard);
    }
}
