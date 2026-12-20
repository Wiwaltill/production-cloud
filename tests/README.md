# Tests

`php tests/run.php` prüft Validierung, Rollenregeln, Dateinamen und CSRF ohne Datenbank.

`php tests/integration.php` erstellt automatisch eine isolierte temporäre SQLite-Datenbank (benötigt `pdo_sqlite`). Die produktive Konfiguration wird nicht gelesen oder verändert. Geprüft werden Produktionszugriff, Widerruf, Freelancer-Isolation, Unterjobzuordnung, Duplizieren mit/ohne Dateien, Material-/Riderübernahme, Versionserhalt und gerenderte Seiten. SQLite ist ausschließlich eine Testfixture, kein unterstütztes Produktionsbackend. Der Einstellungs-Upsert wird für beide Datenbanktreiber geprüft; MariaDB-spezifische Sperren bleiben dem separaten MariaDB-Lauf vorbehalten. Der GitHub-Workflow führt die SQLite-Fixture zusätzlich ohne Instanzkonfiguration aus.

Für denselben Test gegen MariaDB eine separate **leere** Datenbank mit Namen `…_test` anlegen und `TEST_MYSQL_DSN`, `TEST_MYSQL_USER` und `TEST_MYSQL_PASSWORD` über die Umgebung setzen. Dann `php tests/integration.php` starten. Das Skript verweigert nichtleere Datenbanken und verwendet niemals `config.local.php`. Nach einem MariaDB-Test bleiben die Testtabellen zur Inspektion erhalten; ausschließlich die ausdrücklich angelegte Testdatenbank anschließend löschen oder vor einem weiteren Lauf neu anlegen.

Für die tatsächlichen Web-/Upload- und Berechtigungsabläufe nach Installation zusätzlich die Checkliste in `docs/installation.md` durchgehen. Die Integrationstests simulieren keinen echten HTTP-Dateiupload.

Mit `TEST_HTTP=1` werden beim MariaDB-Lauf zusätzlich echte HTTP-Anfragen gegen einen temporären PHP-Entwicklungsserver ausgeführt: CSRF, Login, binärer 50-MiB-Upload, neue Version, Download alter Versionen, fremde Unterjobs, Freelancer-Schreibsperre, Widerruf, erzwungener Passwortwechsel und Sessioninvalidierung. Dafür werden `proc_open` und lokale Sockets benötigt. Der GitHub-Workflow führt diesen Lauf mit PHP 8.2 und MariaDB 10.11 aus. Testzugänge und Passwörter sind ausschließlich synthetische Fixtures.


`php tests/installer.php` prüft die Installer-Validierung ohne Datenbank. `php tests/installer-http.php` benötigt zusätzlich `TEST_INSTALL_MYSQL_DSN` mit einer **separaten leeren** MariaDB-Testdatenbank mit Endung `_test`; Benutzer und Passwort kommen aus `TEST_MYSQL_USER` / `TEST_MYSQL_PASSWORD`. Der Test verwendet ein temporäres Projektverzeichnis und verändert die Instanzkonfiguration nicht. Er prüft automatische Weiterleitung, direkt verfügbares Datenbankformular ohne Freischaltung, CSRF-Schutz, falsche Zugangsdaten, Ablehnung vorhandener Tabellen und öffentlichen Speichers, komplette Einrichtung, Konfigurationsrechte, Installersperre mit und ohne Konfiguration und Anmeldung des neuen Administrators. Testtabellen bleiben wie bei den übrigen MariaDB-Tests zur Inspektion erhalten. Der GitHub-Workflow stellt dafür einen zweiten isolierten MariaDB-Service bereit.

Der MariaDB-Prüflauf vergleicht außerdem alle bestehenden Tabellen vor und nach erneutem Anwenden des idempotenten Schemas sowie die private Konfiguration und Upload-Prüfsummen. Der HTTP-Test lädt ein echtes PNG mit 5000 Pixeln Breite und mehr als 2 MiB hoch, prüft den unveränderten Download, getrennte WebApp-/Firmennamen, ältere Einstellungsformulare und den Erhalt aller Produktionsdaten bei Brandingänderungen.


Profilbildtests prüfen Upload, Anzeige, Ersetzen und Entfernen für Administratoren und Freelancer, Anmeldung/CSRF, fremde Konto-IDs, ungültige Bilddateien und den Erhalt bestehender Nutzer-/Produktionsdaten und Uploads. Vorhandene Konten funktionieren ohne neue Spalten oder Tabellen.


`node --test tests/upload-tools.test.mjs` prüft die gemeinsamen Kategoriebeispiele sowie Dateiauswahl über Drag-and-Drop, Einzeldatei-/Gruppenlimits und den nativen Fallback. Der MariaDB-HTTP-Lauf prüft konfigurierbare Unterjob-Vorlagen, optionale Namen, den Erhalt älterer Rider-Notizen, Künstler-PDFs, automatische Kategorien pro Datei, nachträgliche Änderungen, Versions-/Unterjobgrenzen und vollständig abgelehnte ungültige Gruppen. Browser und PHP nutzen dieselbe Regeldatei `public/assets/category-rules.json` und dieselben Testbeispiele.


Gewerktests prüfen Umbenennen mit stabiler Zuordnung, eigene Gewerke und Vorlagen, Deaktivierung/Reaktivierung, neue und bestehende Jobs mit inaktiven Gewerken sowie die Administratorberechtigung. Bestehende Jobnamen und Datenbankzuordnungen werden auf Erhalt geprüft.


Direktuploadtests prüfen den zunächst zugeklappten gemeinsamen Bereich, automatischen Uploadstart mit Kategorie `auto`, doppelte Drops während des Starts, ungültige Gruppen und den manuellen Fallback. Rider bleiben eine normale Dokumentkategorie; auch ältere Rider-Links erzeugen keinen separaten oder PDF-beschränkten Upload.


Hintergrund-Uploadtests prüfen JSON statt Weiterleitung, neue Dateien und Versionen, bereichsspezifische Zähler, abgelaufene/fehlende Anmeldung, CSRF, Validierung und Rechte. JavaScript-Tests prüfen XHR/FormData, Fortschritt, Verbindungsfehler und die gezielte Aktualisierung betroffener Dateikarten bei erhaltenen fremden Formularentwürfen.


Löschtests prüfen vollständige Dokumente, einzelne/letzte Versionen, Bestätigungsfelder, CSRF, POST-Pflicht, Job-/Dokumentgrenzen und die Freelancer-Schreibsperre. Sie duplizieren eine Produktion, löschen das Original und überprüfen Download und Prüfsummen der Kopie sowie die physische Bereinigung erst nach der letzten Referenz. Weitere Tests prüfen fortlaufende Versionsnummern und gezielte Listenaktualisierung inklusive Leerzustand ohne Verlust fremder Entwürfe.

SSO: `run.php` prüft State, Verifier, Ablauf und Kopplungsbindung. Die MariaDB-Integration prüft private Identitäten, Freelancer-Standardrechte, explizite Kontozuordnung, deaktivierte Konten und bestehende Daten. `portal-http.php` prüft reale Start- und Fehler-Rücksprünge sowie die lokale Anmeldung ohne Kontakt zu einem echten Portal. Der isolierte CLI-Testrouter kann HTTPS simulieren; die produktive Anwendung übernimmt dafür keine Forwarded-Header.

`node tests/apache-callback.mjs` prüft mit Docker und einem echten Apache die ausgelieferte `.htaccess`: `/portal-login` wird ohne externen Redirect auf die PHP-Datei abgebildet; Code und State bleiben im Domain-Stamm und im Unterverzeichnis erhalten.

Die SSO-Prüfungen decken zusätzlich die Rollenbeschränkung bei gespeicherter Kopplung, den Schutz
des letzten Admins, eigene Rollenänderungen, schreibgeschützte Profile, die Standardweiterleitung
zum Portal und den lokalen Ausweichzugang ab. Die Browser-Fixtures `portal-brand`, `portal-team`
und `portal-profile` prüfen Logoquellen, Farbmodi und gekoppelte Ansichten ohne echte Portal-Daten.
