<?php
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'none'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
require dirname(__DIR__) . '/app/installer.php';
$checks = setup_checks(); $error = null; $success = false; $authorized = false; $values = [];
$configured = file_exists(setup_root() . '/config.local.php');
$transport = setup_https() || setup_local();
if (!$configured && $transport && extension_loaded('session')) {
    session_name('production_cloud_setup');
    session_start(['use_strict_mode' => 1, 'cookie_httponly' => 1, 'cookie_secure' => setup_https(), 'cookie_samesite' => 'Strict']);
    $_SESSION['setup_csrf'] ??= bin2hex(random_bytes(32));
    $authorized = setup_authorized();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        try {
            if (!is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['setup_csrf'], $_POST['csrf'])) { http_response_code(403); throw new InvalidArgumentException('Sitzung abgelaufen. Bitte die Seite neu laden.'); }
            $action = $_POST['action'] ?? '';
            if ($action === 'unlock') {
                $hash = setup_key_hash(); $key = $_POST['setup_key'] ?? '';
                if (!$hash || !is_string($key) || !hash_equals($hash, hash('sha256', trim($key)))) { http_response_code(403); throw new InvalidArgumentException('Der Einrichtungsschlüssel ist ungültig. Bitte den Inhalt der privaten Datei setup.key prüfen.'); }
                session_regenerate_id(true);
                $_SESSION['setup_key_hash'] = $hash; $_SESSION['setup_expires'] = time() + 1800;
                $_SESSION['setup_csrf'] = bin2hex(random_bytes(32)); $authorized = true;
            } elseif ($action === 'install') {
                if (!$authorized) { http_response_code(403); throw new InvalidArgumentException('Bitte zuerst den Einrichtungsschlüssel eingeben.'); }
                $values = $_POST;
                setup_install($values);
                $_SESSION = []; session_regenerate_id(true);
                $success = true; $configured = true; $authorized = false;
            } else throw new InvalidArgumentException('Unbekannte Installationsaktion.');
        } catch (InvalidArgumentException | RuntimeException $e) {
            if (http_response_code() < 400) http_response_code(422);
            $error = $e->getMessage();
        } catch (Throwable $e) {
            http_response_code(500);
            $error = 'Die Einrichtung konnte nicht abgeschlossen werden. Bitte PHP-Erweiterungen, Dateirechte und Serverprotokoll prüfen.';
            error_log('Production Cloud setup failed (' . get_class($e) . ').');
        }
    }
}
function setup_field(string $name, string $label, string $default = '', string $type = 'text', string $autocomplete = 'off'): void {
    global $values;
    $v = $type === 'password' ? '' : (is_string($values[$name] ?? null) ? $values[$name] : $default);
    echo '<label>' . setup_escape($label) . '<input name="' . setup_escape($name) . '" type="' . setup_escape($type) . '" value="' . setup_escape($v) . '" required autocomplete="' . setup_escape($autocomplete) . '"></label>';
}
?>
<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Installation · Production Cloud</title><link rel="stylesheet" href="assets/app.css"><link rel="stylesheet" href="assets/install.css"></head><body class="setup-page"><main class="setup-shell"><header class="setup-heading"><p class="eyebrow">PRODUCTION CLOUD · EINRICHTUNG</p><h1>Deine Cloud beginnt hier.</h1><p class="muted">Server prüfen, Datenbank verbinden und deinen ersten Zugang anlegen.</p></header>
<?php if ($error): ?><div class="notice error" role="alert"><?= setup_escape($error) ?></div><?php endif ?>
<?php if ($success): ?><section class="panel"><p class="eyebrow">BEREIT FÜR DIE ERSTE PRODUKTION</p><h2>Installation abgeschlossen</h2><p>Datenbank, privater Dateispeicher und Administratorkonto sind eingerichtet. Melde dich mit der eingegebenen E-Mail-Adresse und deinem Passwort an.</p><p class="muted">Der Installationsassistent ist jetzt gesperrt. Die Datei setup.key wurde nach Möglichkeit entfernt; falls sie noch vorhanden ist, bitte per SFTP löschen.</p><a class="button primary" href="index.php">Zur Anmeldung</a></section>
<?php elseif ($configured): ?><section class="panel"><h2>Konfiguration vorhanden · Assistent gesperrt</h2><p>Eine bestehende <code>config.local.php</code> wird niemals durch den Web-Assistenten überschrieben.</p><a class="button primary" href="index.php">Zur Anwendung</a><details class="editor"><summary>Die Anwendung zeigt weiterhin einen Fehler?</summary><p>Prüfe in deiner privaten Konfiguration die Datenbankzugänge und den Speicherpfad. Nach einer manuellen Konfiguration muss außerdem das Datenbankschema installiert sein.</p><p>Ist dies eine noch nicht abgeschlossene Erstinstallation, sichere <code>config.local.php</code> außerhalb von <code>public/</code> und benenne sie per SFTP beispielsweise in <code>config.local.backup.php</code> um. Lade diese Seite anschließend erneut und verwende eine leere Datenbank.</p><p>Bei einer bereits genutzten Instanz Datenbank und Uploads erhalten und die vorhandene Konfiguration reparieren. Keine Neuinstallation in die bestehende Datenbank durchführen.</p></details></section>
<?php else: ?>
<section class="panel"><h2>1. Serverprüfung</h2><ul class="setup-checks"><?php foreach ($checks as $label => $ok): ?><li><span class="setup-result <?= $ok ? 'ok' : 'missing' ?>"><?= $ok ? 'Bereit' : 'Fehlt' ?></span><span><?= setup_escape($label) ?></span></li><?php endforeach ?></ul><p class="fine">App-Limit nach Einrichtung: 100 MiB je Datei. PHP und Webserver müssen entsprechend große Uploads erlauben. Die mitgelieferte .user.ini setzt die PHP-Limits auf 110/115 MiB.</p></section>
<?php if (!$transport): ?><section class="panel"><h2>Bitte zuerst HTTPS aktivieren</h2><p>Öffne diese Seite über HTTPS. Datenbank- und Administratorpasswörter dürfen nicht über eine unverschlüsselte Internetverbindung eingegeben werden.</p></section>
<?php elseif (!$authorized): ?><section class="panel"><h2>2. Einrichtung freischalten</h2><p>Lege einmalig per SFTP oder Hetzner-Dateimanager eine Datei <code>setup.key</code> im privaten Projektverzeichnis an, direkt neben <code>config.example.php</code>. Trage darin einen zufälligen Einrichtungsschlüssel mit mindestens 24 Zeichen ein – nur den Schlüssel, keinen PHP-Code. Verwende dafür ein eigenes, zufälliges Passwort aus deinem Passwortmanager.</p><p class="muted">Die Datei liegt außerhalb von public/. So kannst ausschließlich du die Erstinstallation freischalten.</p><?php if (setup_key_hash() === null): ?><div class="notice">Die Datei setup.key fehlt, ist nicht lesbar oder enthält keinen gültigen Schlüssel mit 24 bis 256 Zeichen. Nach dem Anlegen die Seite neu laden.</div><?php endif ?><?php if (extension_loaded('session')): ?><form method="post"><input type="hidden" name="action" value="unlock"><input type="hidden" name="csrf" value="<?= setup_escape($_SESSION['setup_csrf']) ?>"><?php setup_field('setup_key', 'Einrichtungsschlüssel', type: 'password'); ?><button class="button primary">Einrichtung freischalten</button></form><?php endif ?></section>
<?php else: ?><section class="panel"><h2>2. Datenbank verbinden</h2><p class="muted">Die Zugangsdaten findest du im Hetzner-Panel. Verwende eine eigene leere MariaDB-Datenbank. Der Assistent legt die Tabellen an; bestehende Tabellen werden nicht überschrieben.</p><form method="post"><input type="hidden" name="action" value="install"><input type="hidden" name="csrf" value="<?= setup_escape($_SESSION['setup_csrf']) ?>"><div class="form-grid"><?php setup_field('db_host', 'Datenbankhost', 'localhost'); setup_field('db_port', 'Port', '3306', 'number'); setup_field('db_name', 'Datenbankname'); setup_field('db_user', 'Datenbankbenutzer'); ?></div><?php setup_field('db_password', 'Datenbankpasswort', type: 'password'); ?><hr><h2>3. Dein Administratorkonto</h2><div class="form-grid"><?php setup_field('admin_name', 'Dein Name', autocomplete: 'name'); setup_field('admin_email', 'Deine E-Mail-Adresse', type: 'email', autocomplete: 'username'); setup_field('admin_password', 'Passwort · 12 bis 72 Bytes', type: 'password', autocomplete: 'new-password'); setup_field('admin_password_confirmation', 'Passwort wiederholen', type: 'password', autocomplete: 'new-password'); ?></div><details class="editor"><summary>Privaten Dateispeicher festlegen</summary><?php setup_field('storage', 'Absoluter Speicherpfad außerhalb von public/', setup_root() . '/storage'); ?><p class="fine">Standardmäßig legt der Assistent storage/ im privaten Projektverzeichnis an. Bei eingeschränkten Hostingrechten einen anderen privaten, für PHP beschreibbaren Pfad wählen.</p></details><div class="notice">Deine Zugangsdaten bleiben in der privaten config.local.php dieser Instanz. Sie werden nicht an GitHub oder andere Dienste übertragen.</div><button class="button primary" <?= in_array(false, $checks, true) ? 'disabled' : '' ?>>Datenbank prüfen und Installation abschließen</button><p class="fine">Die Freischaltung gilt 30 Minuten. Nach Fehlern müssen Passwörter erneut eingegeben werden.</p></form></section><?php endif ?>
<?php endif ?><footer class="fine">Production Cloud · Selbst gehostet. Deine Daten bleiben auf deinem Server.</footer></main></body></html>
