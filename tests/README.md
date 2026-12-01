# Tests

`php tests/run.php` prüft Validierung, Rollenregeln, Dateinamen und CSRF ohne Datenbank.

`php tests/integration.php` erstellt automatisch eine isolierte temporäre SQLite-Datenbank (benötigt `pdo_sqlite`). Die produktive Konfiguration wird nicht gelesen oder verändert. Geprüft werden Produktionszugriff, Widerruf, Freelancer-Isolation, Unterjobzuordnung, Duplizieren mit/ohne Dateien, Material-/Riderübernahme, Versionserhalt und gerenderte Seiten. SQLite ist ausschließlich eine Testfixture, kein unterstütztes Produktionsbackend. MariaDB-spezifische Sperren und Upserts sind damit nicht verifiziert.

Für denselben Test gegen MariaDB eine separate **leere** Datenbank mit Namen `…_test` anlegen und `TEST_MYSQL_DSN`, `TEST_MYSQL_USER` und `TEST_MYSQL_PASSWORD` über die Umgebung setzen. Dann `php tests/integration.php` starten. Das Skript verweigert nichtleere Datenbanken und verwendet niemals `config.local.php`. Nach einem MariaDB-Test bleiben die Testtabellen zur Inspektion erhalten; ausschließlich die ausdrücklich angelegte Testdatenbank anschließend löschen oder vor einem weiteren Lauf neu anlegen.

Für die tatsächlichen Web-/Upload- und Berechtigungsabläufe nach Installation zusätzlich die Checkliste in `docs/installation.md` durchgehen. Die Integrationstests simulieren keinen echten HTTP-Dateiupload.

Mit `TEST_HTTP=1` werden beim MariaDB-Lauf zusätzlich echte HTTP-Anfragen gegen einen temporären PHP-Entwicklungsserver ausgeführt: CSRF, Login, binärer 50-MiB-Upload, neue Version, Download alter Versionen, fremde Unterjobs, Freelancer-Schreibsperre, Widerruf, erzwungener Passwortwechsel und Sessioninvalidierung. Dafür werden `proc_open` und lokale Sockets benötigt. Der GitHub-Workflow führt diesen Lauf mit PHP 8.2 und MariaDB 10.11 aus. Testzugänge und Passwörter sind ausschließlich synthetische Fixtures.
