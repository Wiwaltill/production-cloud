# Installation bei Hetzner

## Domain und Verzeichnisse

Beispielstruktur:

```text
/home/account/production-cloud/
  config.local.php
  app/
  bin/
  database/
  storage/          privat, PHP muss schreiben dürfen
  public/           einziges Domain-Ziel
    index.php
    assets/
```

Im Hetzner-Panel das Zielverzeichnis der gewünschten (Sub-)Domain auf `production-cloud/public` setzen und HTTPS aktivieren. Wenn das Paket keine Änderung des Domain-Ziels ermöglicht, muss das Projekt entsprechend außerhalb des bestehenden Webroots abgelegt und nur der Inhalt von `public/` öffentlich bereitgestellt werden; dabei müssen die drei `require`-Pfade in `index.php` und die Berechnung des öffentlichen Pfads in `app/core.php` zur tatsächlichen Struktur passen. Empfohlen wird unverändert die oben gezeigte Struktur.

Die Anwendung wird hier bewusst als PHP-/MariaDB-App geliefert. Es wird kein zusätzlicher Hostingdienst angelegt. Die konkrete Verfügbarkeit von SSH, PHP-Versionen und PHP-Einstellungen hängt vom eigenen Hostingpaket ab. Ohne PHP-CLI kann das Schema über phpMyAdmin importiert werden, der initiale Benutzer muss aber über ein einmalig ausgeführtes vertrauenswürdiges CLI-Skript mit `password_hash` erstellt werden. Kein öffentlich erreichbares Setup-Skript anlegen.

## Datenbank

Eine leere MariaDB-Datenbank und eigenen Benutzer anlegen. Hostname, Datenbankname und Zugang in `config.local.php` eintragen. Das Installationsskript benötigt CREATE-/INDEX-/REFERENCES-Rechte. Im Betrieb werden SELECT, INSERT, UPDATE und DELETE benötigt. Die Anwendung darf keine Administrationsrechte auf fremde Datenbanken haben.

```php
<?php
return [
    'database' => [
        'dsn' => 'mysql:host=DATENBANKHOST;dbname=DATENBANKNAME;charset=utf8mb4',
        'user' => 'DATENBANKBENUTZER',
        'password' => 'DEIN_PRIVATES_PASSWORT',
    ],
    'storage' => '/home/account/production-cloud/storage',
    'base_path' => '',
    'secure_cookies' => true,
    'max_upload_bytes' => 100 * 1024 * 1024,
];
```

Die Konfiguration nie in Tickets, Screenshots oder Commits veröffentlichen. Dateirechte auf das Nötige beschränken, zum Beispiel `chmod 600 config.local.php`. Der PHP-Prozess muss die Konfiguration lesen und den Speicher lesen/schreiben können. Nicht pauschal `777` verwenden.

## Erstinstallation

```sh
php -v
php -m
php bin/install.php
```

Eine verfügbare PHP-8.2+-CLI auswählen. Installationspasswort sicher aufbewahren, sofort anmelden und ändern. Danach zweiten Administrator als Ausfallreserve anlegen. Es ist kein SMTP-Dienst nötig.

## Funktionstest nach Installation

1. Als Administrator anmelden, eigenes Passwort ändern, Firmenprofil setzen.
2. Produktion „Weihnachtsmarkt 2026“ mit drei Unterjobs „Dach“, „Beschallung“ und „Licht“ anlegen.
3. Unter Dach Materialposition und Vectorworks-Datei hochladen; unter Licht grandMA-Datei und unter Beschallung WING-/Shure-Dateien ablegen. Ein PDF als Rider hochladen und einen Rider-Text speichern.
4. Neue Version eines Dokuments hochladen; beide Downloads überprüfen. Bild/PDF in neuem Tab öffnen.
5. Freelancer anlegen und genau diese Produktion freigeben. In separater Browsersitzung anmelden und Passwort ändern. Lesezugriff prüfen; andere Produktionen dürfen auch per direkter URL nicht erreichbar sein.
6. Produktion mit optionalen Dateien für das Folgejahr duplizieren. Prüfen, dass Original und Historie erhalten bleiben und keine Freelancer-Freigabe übernommen wurde.
7. Original archivieren, im Archiv suchen, wieder aktivieren.
8. Eine Datei mit etwa 50 MB hochladen und herunterladen. Wenn sie abgewiesen wird, PHP-, Webserver- und App-Limit sowie freien Speicher prüfen.
9. Zugriff auf `/config.local.php`, `/storage/` und `/app/` unter der öffentlichen Domain darf keine privaten Dateien offenlegen. Bei korrekt eingestelltem Document Root existieren diese URLs dort nicht.

## Webserver und Uploads

Die PHP-`.user.ini` liegt unter `public/`. Für Nginx zusätzlich `client_max_body_size 115m` am passenden Server setzen. Bei Apache kann das Hostingpanel weitere Request-Limits vorgeben. Für große Uploads auch PHP-/Proxy-Timeouts prüfen. Private Dateien werden über PHP gestreamt, ohne sie komplett in den Arbeitsspeicher zu laden.
