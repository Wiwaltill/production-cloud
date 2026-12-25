<?php
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; script-src 'none'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
require dirname(__DIR__) . '/app/installer.php';
$checks = setup_checks(); $error = null; $success = false; $values = [];
$configured = setup_completed();
$transport = setup_https() || setup_local();
if (!$configured && $transport && extension_loaded('session')) {
    session_name('production_cloud_setup');
    session_start(['use_strict_mode' => 1, 'cookie_httponly' => 1, 'cookie_secure' => setup_https(), 'cookie_samesite' => 'Strict']);
    $_SESSION['setup_csrf'] ??= bin2hex(random_bytes(32));
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        try {
            if (!is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['setup_csrf'], $_POST['csrf'])) { http_response_code(403); throw new InvalidArgumentException('Sitzung abgelaufen. Bitte die Seite neu laden.'); }
            $action = $_POST['action'] ?? '';
            if ($action === 'install') {
                $values = $_POST;
                setup_install($values);
                $_SESSION = []; session_regenerate_id(true);
                $success = true; $configured = true;
            } else throw new InvalidArgumentException('Unbekannte Installationsaktion.');
        } catch (InvalidArgumentException | RuntimeException $e) {
            $configured = setup_completed();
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
    echo '<label class="form-label d-block mb-3">' . setup_escape($label) . '<input class="form-control" name="' . setup_escape($name) . '" type="' . setup_escape($type) . '" value="' . setup_escape($v) . '" required autocomplete="' . setup_escape($autocomplete) . '"></label>';
}
?>
<!doctype html><html lang="de"><head><link rel="stylesheet" href="assets/suite-ui.css?v=1"><script src="assets/suite-ui.js?v=1" defer></script><link rel="stylesheet" href="assets/password-visibility.css?v=2"><script src="assets/password-visibility.js?v=2" defer></script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Einrichtung · Production Cloud</title><link rel="icon" type="image/svg+xml" href="assets/production-cloud-favicon.svg?v=1"><link rel="stylesheet" href="assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="assets/app.css"></head><body class="bg-body-tertiary"><main class="container py-4 col-12 col-lg-8"><header class="mb-4"><p class="small text-body-secondary mb-2">PRODUCTION CLOUD · EINRICHTUNG</p><h1 class="h2">Deine Cloud beginnt hier.</h1><p class="text-body-secondary">Server prüfen, Datenbank verbinden und deinen ersten Zugang anlegen.</p></header>
<?php if ($error): ?><div class="alert alert-danger" role="alert"><?= setup_escape($error) ?></div><?php endif ?>
<?php if ($success): ?><section class="card card-body mb-4"><p class="small text-body-secondary mb-2">BEREIT FÜR DIE ERSTE PRODUKTION</p><h2 class="h5">Installation abgeschlossen</h2><p>Datenbank, privater Dateispeicher und Administratorkonto sind eingerichtet. Melde dich mit der eingegebenen E-Mail-Adresse und deinem Passwort an.</p><p class="text-body-secondary">Der Installationsassistent ist jetzt dauerhaft gesperrt. Deine bestehende Installation kann nicht erneut eingerichtet werden.</p><a class="btn btn-primary" href="index.php">Zur Anmeldung</a></section>
<?php elseif ($configured): ?><section class="card card-body mb-4"><h2 class="h5">Installation bereits eingerichtet · Assistent gesperrt</h2><p>Eine Konfiguration oder Abschlussmarkierung ist bereits vorhanden. Der Web-Assistent kann diese Installation nicht überschreiben.</p><a class="btn btn-primary" href="index.php">Zur Anwendung</a><details class="border-top mt-3 pt-3"><summary class="text-primary small">Die Anwendung zeigt weiterhin einen Fehler?</summary><p>Prüfe in deiner privaten Konfiguration die Datenbankzugänge und den Speicherpfad. Nach einer manuellen Konfiguration muss außerdem das Datenbankschema installiert sein.</p><?php if (!file_exists(setup_root() . '/.install.complete')): ?><p>Ist dies eine noch nicht abgeschlossene Erstinstallation, sichere <code>config.local.php</code> außerhalb von <code>public/</code> und benenne sie per SFTP beispielsweise in <code>config.local.backup.php</code> um. Lade diese Seite anschließend erneut und verwende eine leere Datenbank.</p><?php else: ?><p>Die Abschlussmarkierung <code>.install.complete</code> bleibt auch ohne Konfigurationsdatei erhalten. Falls <code>config.local.php</code> fehlt, stelle die private Konfiguration aus deinem Backup wieder her.</p><?php endif ?><p>Bei einer bereits genutzten Instanz Datenbank und Uploads erhalten und die vorhandene Konfiguration reparieren. Keine Neuinstallation in die bestehende Datenbank durchführen.</p></details></section>
<?php else: ?>
<section class="card card-body mb-4"><h2 class="h5">1. Serverprüfung</h2><ul class="list-group list-group-flush mb-3"><?php foreach ($checks as $label => $ok): ?><li class="list-group-item d-flex align-items-start gap-3"><span class="badge <?= $ok ? 'text-bg-success' : 'text-bg-danger' ?>"><?= $ok ? 'Bereit' : 'Fehlt' ?></span><span><?= setup_escape($label) ?></span></li><?php endforeach ?></ul><p class="small text-body-secondary">App-Limit nach Einrichtung: 100 MiB je Datei. PHP und Webserver müssen entsprechend große Uploads erlauben. Die mitgelieferte .user.ini setzt die PHP-Limits auf 110/115 MiB.</p></section>
<?php if (!$transport): ?><section class="card card-body mb-4"><h2 class="h5">Bitte zuerst HTTPS aktivieren</h2><p>Öffne diese Seite über HTTPS. Datenbank- und Administratorpasswörter dürfen nicht über eine unverschlüsselte Internetverbindung eingegeben werden.</p></section>
<?php else: ?><section class="card card-body mb-4"><h2 class="h5">2. Datenbank verbinden</h2><p class="text-body-secondary">Die Zugangsdaten findest du im Hetzner-Panel. Verwende eine eigene leere MariaDB-Datenbank. Der Assistent legt die Tabellen an; bestehende Tabellen werden nicht überschrieben.</p><form method="post"><input type="hidden" name="action" value="install"><input type="hidden" name="csrf" value="<?= setup_escape($_SESSION['setup_csrf'] ?? '') ?>"><div class="row row-cols-1 row-cols-md-2 g-3 mb-3"><?php setup_field('db_host', 'Datenbankhost', 'localhost'); setup_field('db_port', 'Port', '3306', 'number'); setup_field('db_name', 'Datenbankname'); setup_field('db_user', 'Datenbankbenutzer'); ?></div><?php setup_field('db_password', 'Datenbankpasswort', type: 'password'); ?><hr><h2 class="h5">3. Dein Administratorkonto</h2><div class="row row-cols-1 row-cols-md-2 g-3 mb-3"><?php setup_field('admin_name', 'Dein Name', autocomplete: 'name'); setup_field('admin_email', 'Deine E-Mail-Adresse', type: 'email', autocomplete: 'username'); setup_field('admin_password', 'Passwort · 12 bis 72 Bytes', type: 'password', autocomplete: 'new-password'); setup_field('admin_password_confirmation', 'Passwort wiederholen', type: 'password', autocomplete: 'new-password'); ?></div><details class="border-top mt-3 pt-3"><summary class="text-primary small">Privaten Dateispeicher festlegen</summary><?php setup_field('storage', 'Absoluter Speicherpfad außerhalb von public/', setup_root() . '/storage'); ?><p class="small text-body-secondary">Standardmäßig legt der Assistent storage/ im privaten Projektverzeichnis an. Bei eingeschränkten Hostingrechten einen anderen privaten, für PHP beschreibbaren Pfad wählen.</p></details><div class="alert alert-info">Deine Zugangsdaten bleiben in der privaten config.local.php dieser Instanz. Sie werden nicht an GitHub oder andere Dienste übertragen.</div><button class="btn btn-primary" <?= in_array(false, $checks, true) ? 'disabled' : '' ?>>Datenbank prüfen und Installation abschließen</button><p class="small text-body-secondary">Nach Fehlern müssen Passwörter erneut eingegeben werden.</p></form></section><?php endif ?>
<?php endif ?><footer class="small text-body-secondary">Production Cloud · Selbst gehostet. Deine Daten bleiben auf deinem Server.</footer></main></body></html>
