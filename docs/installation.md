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

Für die empfohlene Web-Installation ist kein SSH nötig. SFTP oder der Hosting-Dateimanager genügen zum Hochladen. Der Installer verwendet ausschließlich die im eigenen Browser eingegebenen Zugangsdaten und schreibt eine private Konfigurationsdatei; er schickt nichts an GitHub.

## Web-Installationsassistent

1. Domain auf `public/` richten und HTTPS aktivieren. Noch keine `config.local.php` aus dem Beispiel erstellen.
2. Im Hetzner-Panel eine leere MariaDB-Datenbank und einen eigenen Datenbankbenutzer anlegen. Host, Port (meist 3306), Datenbankname, Benutzer und Passwort bereithalten.
3. `https://DEINE-DOMAIN/install.php` öffnen. Ohne Konfiguration führt auch die Startseite automatisch dorthin. Die Serverprüfung und das Datenbankformular sind direkt verfügbar.
4. Datenbankzugang und persönliches Administratorkonto ausfüllen. Den Speicherpfad unter „Privaten Dateispeicher festlegen“ nur bei Bedarf ändern.
5. Installation abschließen und zur Anmeldung wechseln. Dein selbst gewähltes Administratorpasswort gilt sofort; es ist kein zusätzlicher temporärer Passwortwechsel nötig.

Der Assistent prüft die Verbindung, verweigert nichtleere Datenbanken, legt das Schema an, hasht das Administratorpasswort und schreibt die private `config.local.php`. Nach Erfolg ist der Assistent durch die Konfiguration und die private Abschlussmarkierung `.install.complete` gesperrt. Die Markierung bleibt auch beim Verlust der Konfiguration bestehen und verhindert eine erneute Einrichtung. Auch ältere Instanzen ohne Markierung sind durch ihre vorhandene Konfigurationsdatei geschützt.

Die Konfiguration wird nicht im Browser zum Herunterladen angeboten. Datenbank- und Administratorpasswörter werden weder in URLs noch bei Fehlern im Formular ausgegeben. HTTPS ist außerhalb lokaler Entwicklungsumgebungen Pflicht. Das Projektverzeichnis muss für die Installation beschreibbar sein; ansonsten den CLI-Weg verwenden.

### Bereits vorhandene Konfiguration und die allgemeine Fehlermeldung

„Die Anwendung ist derzeit nicht verfügbar“ kann unter anderem eine fehlende/falsche Konfiguration, eine unerreichbare Datenbank, fehlende Tabellen oder einen nicht beschreibbaren Dateispeicher bedeuten. Die Nachricht allein benennt die Ursache nicht. Der Link **Installationshilfe** auf der Fehlerseite führt zum Assistenten.

- **Noch keine echten Daten angelegt:** Die bestehende `config.local.php` zuerst per SFTP privat sichern, dann z. B. in `config.local.backup.php` umbenennen. Seite neu laden und den Web-Assistenten mit einer leeren Datenbank durchführen. Die Sicherung niemals in `public/` ablegen oder auf GitHub veröffentlichen.
- **Bereits produktiv genutzte Instanz:** Konfiguration, Abschlussmarkierung `.install.complete` und Datenbestand erhalten. Bei fehlender Konfiguration diese aus dem privaten Backup wiederherstellen. DB-Zugang, PHP-Erweiterungen, Speicherpfad/-rechte und PHP-Fehlerprotokoll prüfen; die vorhandene Konfiguration reparieren. Nicht neu installieren.
- **Abgebrochene Schemaerstellung:** MariaDB-DDL ist nicht vollständig transaktional. Tabellen können nach einem Rechte-/Verbindungsfehler bereits existieren. Der Assistent verweigert den erneuten Lauf in diese nichtleere Datenbank. Nach Prüfung ausschließlich die Tabellen der fehlgeschlagenen Erstinstallation entfernen oder eine neue leere Datenbank verwenden. Er löscht niemals automatisch bestehende Tabellen.
- **Datenbank fertig, Konfiguration konnte nicht aktiviert werden:** Der Assistent behält eine private `.install-config-….php` im Projektverzeichnis. Diese Datei per SFTP als `config.local.php` sichern, Rechte prüfen und anschließend die Anwendung öffnen. Nicht mit denselben Tabellen neu installieren.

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

## Alternative: Erstinstallation per SSH

```sh
php -v
php -m
php bin/install.php
```

Eine verfügbare PHP-8.2+-CLI auswählen. Installationspasswort sicher aufbewahren, sofort anmelden und ändern. Danach zweiten Administrator als Ausfallreserve anlegen. Es ist kein SMTP-Dienst nötig.

## Funktionstest nach Installation

1. Als Administrator anmelden, eigenes Passwort ändern, Firmenprofil setzen.
2. Produktion „Weihnachtsmarkt 2026“ anlegen und über die Schnellauswahl drei Unterjobs „Dach“, „Beschallung“ und „Licht“ ohne eigenen Namen erstellen.
3. Unter Dach Materialposition und Vectorworks-Datei hochladen; unter Licht grandMA-Datei und unter Beschallung WING-/Shure-Dateien ablegen. Ein Künstler-PDF wie „Band_Technical_Rider.pdf“ auf den zugeklappten Uploadbereich ziehen. Der Upload startet direkt mit automatischer Kategorisierung. Anschließend Kategorie bei Bedarf am Dokument ändern.
4. Neue Version eines Dokuments hochladen; beide Downloads überprüfen. Bild/PDF in neuem Tab öffnen.
5. Freelancer anlegen und genau diese Produktion freigeben. In separater Browsersitzung anmelden und Passwort ändern. Lesezugriff prüfen; andere Produktionen dürfen auch per direkter URL nicht erreichbar sein.
6. Produktion mit optionalen Dateien für das Folgejahr duplizieren. Prüfen, dass Original und Historie erhalten bleiben und keine Freelancer-Freigabe übernommen wurde.
7. Original archivieren, im Archiv suchen, wieder aktivieren.
8. Eine Datei mit etwa 50 MB hochladen und herunterladen. Wenn sie abgewiesen wird, PHP-, Webserver- und App-Limit sowie freien Speicher prüfen.
9. Zugriff auf `/config.local.php`, `/storage/` und `/app/` unter der öffentlichen Domain darf keine privaten Dateien offenlegen. Bei korrekt eingestelltem Document Root existieren diese URLs dort nicht.

## Webserver und Uploads

Die PHP-`.user.ini` liegt unter `public/`. Für Nginx zusätzlich `client_max_body_size 115m` am passenden Server setzen. Bei Apache kann das Hostingpanel weitere Request-Limits vorgeben. Für große Uploads auch PHP-/Proxy-Timeouts prüfen. Private Dateien werden über PHP gestreamt, ohne sie komplett in den Arbeitsspeicher zu laden.

## Passwort vergessen per E-Mail

Nach dem Aktualisieren der Programmdateien die App einmal als Administrator über ihre normale Domain öffnen. Eine fehlende Instanzadresse wird dabei automatisch als HTTPS-Adresse mit dem konfigurierten Installationspfad gespeichert. Das funktioniert bei neuen und bestehenden Installationen; eine bereits gültige Adresse bleibt erhalten. Dafür gibt es kein Eingabefeld mehr.

Unter **Einstellungen → E-Mail für Passwort-Rücksetzung** ist nur die **Absenderadresse** einzutragen: eine für den Webserver beziehungsweise das Hosting freigegebene E-Mail-Adresse deiner Domain. Bereits gespeicherte Absenderadressen bleiben erhalten.

Die automatische Erkennung findet ausschließlich bei einem authentifizierten Administrator-Aufruf statt. Anschließende Passwort-Anfragen verwenden die gespeicherte Adresse, nicht den Host ihrer eigenen Anfrage. Anonyme Aufrufe und Forwarded-Header können die Instanzadresse nicht festlegen oder überschreiben.

Die Anwendung verwendet PHP `mail()` und den lokalen Maildienst des Webservers. PHP muss diese Funktion erlauben und der Hosting-Mailversand muss eingerichtet sein. SMTP-Zugangsdaten werden von dieser Version nicht verwendet. Bei Zustellproblemen Absenderfreigabe, Hosting-Mailprotokolle sowie SPF/DKIM der Domain prüfen. Die erfolgreiche Übergabe an `mail()` bestätigt noch keine Zustellung ins Postfach.

Danach steht im Anmeldedialog **Passwort vergessen?** zur Verfügung. Ohne Versandkonfiguration weist die Seite auf den Administrator hin. Teste den Ablauf einmal mit deinem eigenen Konto. Anfragen für unbekannte oder deaktivierte Konten und begrenzte Anfragen erhalten dieselbe Bestätigung. Maximal drei Anforderungen pro Adresse beziehungsweise zehn pro IP innerhalb von 15 Minuten werden bearbeitet.

Rücksetzlinks gelten 30 Minuten. Eine neue Anforderung ersetzt den vorherigen Link, ohne das bestehende Passwort zu verändern. Erst das Speichern des neuen Passworts verbraucht den Link und widerruft bestehende Sitzungen sowie dauerhafte Anmeldungen. Ein Scanner-Aufruf des Links allein verbraucht ihn nicht. Auch Passwortänderungen, Administrator-Resets und Kontodeaktivierungen entwerten offene Rücksetzlinks.

Versandkonfiguration und gehashte Rücksetz-Tokens liegen in der bestehenden Datenbank. Keine Neuinstallation oder Datenbankmigration ausführen; vorhandene Produktionen und Dateien bleiben erhalten. Die HTTP-Tests verwenden ausschließlich einen lokalen Mailfänger und versenden keine echten E-Mails.

### Mehrere Dateien und Uploadfehler

Bei mehreren ausgewählten Dateien sendet die WebApp jede Datei in einer eigenen Anfrage und zeigt bestätigte Dateien sofort an. Dadurch wird die Auswahl nicht gemeinsam an `post_max_size` oder dem Gesamtlimit einer Webserver-Anfrage gemessen. Die Grenzen für eine einzelne Datei gelten weiterhin. Ohne JavaScript wird das Formular als gemeinsame Anfrage übertragen.

Bei einem Fehler stoppt die Warteschlange. Bereits bestätigte Dateien bleiben gespeichert; die Dateiauswahl enthält nur die nicht bestätigte Datei und die noch nicht gestarteten Dateien. Unbestätigte Anfragen werden nicht automatisch wiederholt, da bei einem Verbindungsabbruch eine Speicherung bereits stattgefunden haben kann. Vor einem erneuten Versuch die Dateiliste prüfen. Nicht auswertbare Serverantworten nennen ihren HTTP-Status; bei HTTP 500 das PHP-/Serverprotokoll, bei HTTP 403 die Hosting-Sicherheitsregeln und bei HTTP 413 das Webserver-Uploadlimit prüfen.

## Update auf die Bootstrap-Oberfläche

Alle aktuellen Programmdateien hochladen, insbesondere `app/views.php`,
`app/core.php`, `public/index.php`, `public/install.php` und **den vollständigen
Ordner `public/assets/` einschließlich `vendor/bootstrap/`**. Die alte
`public/assets/install.css` wird nicht mehr verwendet und kann entfernt werden.
Danach den Browser einmal mit geleertem Cache neu laden.

Die Bootstrap-Dateien werden vom eigenen Server geladen. PHP und MariaDB bleiben
unverändert die Laufzeit; Node.js, npm, Composer oder ein CDN werden auf Hetzner
nicht benötigt. Vorhandene private Konfiguration, Datenbank und Uploads behalten.
Keine Neuinstallation und keine Schemaänderung erforderlich.
