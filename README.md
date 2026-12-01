# Production Cloud

Eine deutschsprachige, selbst hostbare WebApp für Veranstaltungstechnik: Produktionen planen, technische Dokumentation zusammenführen und vergangene Aufbauten wiederverwenden. Firmenname, Logo und Akzentfarbe werden ausschließlich in der eigenen Instanz gespeichert. Das Repository bleibt neutral.

## Erste Version

- Produktionen mit Kunde, Ort, Kontakt, Zeitraum, Notizen und Status; Suche, Filter und Archiv.
- Unterjobs für Dach/Rigging, Beschallung, Licht, Video und Funk/Frequenzen.
- Bearbeitbare Materiallisten mit Menge, Einheit und Bemerkung; zusätzliche Listen als Upload.
- Technical Rider als bearbeitbarer Text sowie als hochgeladenes Dokument.
- Dateiablage an Produktion oder Unterjob, unveränderliche Versionen, Historie und Downloads.
- Kategorien für Fotos, Materiallisten, Vectorworks/Zeichnungen, Rider, grandMA-/WING-Pultfiles, Shure Wireless Workbench und Frequenzkoordinationen. Alle Dateiformate werden unverändert gespeichert; Bilder und PDFs können im Browser geöffnet werden. Proprietäre Show-/Planungsdateien werden nicht interpretiert oder konvertiert.
- Produktionen duplizieren: neue Termine, alle Unterjobs, Notizen, Rider und Materiallisten; optional jeweils aktuelle Dateien. Das Original und seine Historie bleiben erhalten. Freigaben werden nicht kopiert.
- Administratoren, Mitarbeiter und Freelancer. Freelancer erhalten ausschließlich Lese-/Downloadzugriff auf explizit freigegebene ganze Produktionen inklusive aller Unterjobs und Versionen.
- Instanzbranding, responsive Oberfläche, Druck-/PDF-Ausgabe über den Browser.

Personalplanung, Kalender, Inventarverwaltung, Aufgaben, Angebote, Rechnungen, externe Integrationen und Internationalisierung sind nicht Teil dieser Version.

## Voraussetzungen

- PHP **8.2 oder neuer**, Erweiterungen `pdo_mysql`, `fileinfo`, `session` und die üblichen Standard-Erweiterungen.
- MariaDB **10.6 oder neuer**, InnoDB und utf8mb4.
- Apache 2.4 oder vergleichbarer Webserver; HTTPS für produktiven Betrieb.
- PHP-CLI und SSH/Hosting-Konsole für die einmalige Installation.
- Schreibbares privates Speicherverzeichnis **außerhalb** des Document Roots.

Kein Node.js, Composer, Buildprozess oder Hintergrunddienst auf dem Server erforderlich.

## Installation auf Hetzner

Ausführliche Hinweise: [docs/installation.md](docs/installation.md).

1. Repository per Git auf den Server holen oder Dateien per SFTP hochladen. **Das Domain-Ziel muss `public/` sein**, nicht das Repository-Verzeichnis.
2. MariaDB-Datenbank und einen eigenen Datenbankbenutzer anlegen.
3. `config.example.php` nach `config.local.php` kopieren. Datenbankzugang und privaten Speicherpfad eintragen. `secure_cookies` auf `true` belassen. Bei Installation unter `/cloud` zusätzlich `base_path` auf `/cloud` setzen.
4. Über SSH im Projektverzeichnis ausführen:

   ```sh
   php bin/install.php
   ```

   Das Skript legt das Schema an, fragt Name und E-Mail für den ersten Administrator ab und zeigt ein zufälliges temporäres Passwort genau einmal an. Es ist wiederholbar; vorhandene Benutzer werden nicht überschrieben.
5. HTTPS-Adresse öffnen, anmelden und temporäres Passwort ändern.
6. Unter **Einstellungen** Logo, Firmenname und Farbe setzen; unter **Team & Freelancer** persönliche Zugänge anlegen.

Die Anwendung verwendet URL-Queryparameter und benötigt keine Rewrite-Regeln. Die `.htaccess` im Projektwurzelverzeichnis sperrt direkten Webzugriff auf interne Dateien. Diejenige unter `public/` erlaubt den eigentlichen Einstieg. Der korrekte Document Root ist trotzdem zwingend erforderlich; bei Nginx greifen `.htaccess`-Dateien nicht.

### Uploadgröße

Standardmäßig erlaubt die App **100 MiB pro Datei**, ausreichend für etwa 50 MB große grandMA-Shows. `public/.user.ini` setzt `upload_max_filesize=110M` und `post_max_size=115M`. Je nach Hetzner-Paket müssen diese Werte zusätzlich im Hostingpanel gesetzt werden. Auch das Webserver-/Proxy-Limit muss passen. PHP übernimmt `.user.ini` teilweise erst nach einigen Minuten.

Uploadlimits sind kein Speicherplatzkontingent. Genügend freien Speicher bereitstellen und überwachen. Es gibt keinen automatischen Upload zu GitHub.

## Lokale Entwicklung

Mit lokal installiertem PHP und MariaDB:

```sh
cp config.example.php config.local.php
# Datenbank und Speicher konfigurieren; secure_cookies nur lokal auf false setzen.
php bin/install.php
php -S 127.0.0.1:8080 -t public
```

Dann `http://127.0.0.1:8080` aufrufen. Beispieldaten werden nicht automatisch angelegt; produktive Instanzen starten leer.

## Berechtigungen

| Rolle | Produktionen lesen | Inhalte bearbeiten | Benutzer, Freigaben und Branding |
| --- | --- | --- | --- |
| Administrator | Alle | Ja | Ja |
| Mitarbeiter | Alle | Ja | Nein |
| Freelancer | Nur explizit freigegebene | Nein | Nein |

Freigaben gelten für **die gesamte Produktion** und alle Versionen. Eine Unterjob- oder Einzeldateifreigabe sowie öffentliche Downloadlinks sind nicht implementiert. Auch archivierte Produktionen bleiben für bisher berechtigte Nutzer sichtbar. Freigaben können jederzeit entzogen und Zugänge deaktiviert werden.

Passwörter werden gehasht, Zugänge starten mit erzwungenem Passwortwechsel. Ein Administrator kann für andere Konten ein neues temporäres Passwort erzeugen. Das setzt bestehende Sitzungen beim nächsten Request außer Kraft. Es gibt keinen E-Mail-Versand; temporäre Passwörter über einen sicheren Kanal weitergeben. Bei zwei Stunden Inaktivität läuft eine Sitzung ab. Fehlversuche werden serverseitig begrenzt. Alle schreibenden Formulare verwenden CSRF-Tokens, SQL-Zugriffe vorbereitete Anweisungen. Uploads erhalten zufällige interne Namen und werden ausschließlich nach Zugriffsprüfung ausgeliefert. SVG-/HTML-Uploads werden nur als Download ausgeliefert.

## Daten, Backups und Updates

Siehe [docs/operations.md](docs/operations.md). `config.local.php` und `storage/` sind ausgeschlossen und dürfen niemals ins öffentliche Repository gelangen. Die Datenbank enthält unter anderem Unternehmensname, Branding, Benutzer und Projektinformationen.

Dateiversionen werden nicht überschrieben. Beim Duplizieren werden unveränderliche Dateiblöcke geteilt und neue Dokumenteinträge erstellt, damit die Speichernutzung nicht unnötig wächst. Archivieren löscht nichts. Eine Lösch-/Aufbewahrungsverwaltung ist für eine spätere Version vorgesehen.

## Prüfungen

```sh
find app public bin tests -name '*.php' -exec php -l {} \;
php tests/run.php
php tests/integration.php
```

Die Integrationstests benötigen eine **separate leere Testdatenbank** und eine temporäre Konfiguration; siehe [tests/README.md](tests/README.md). Niemals die produktive Datenbank dafür verwenden. Die Tests überspringen keinen fehlenden Datenbankserver stillschweigend.

## Lizenz

[MIT](LICENSE)
