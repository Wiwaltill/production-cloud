# Production Cloud

Für die zusätzliche SAML-Anmeldung und die verbindliche SSO-Pflicht bei aktiver Kopplung gilt der [zentrale SAML-Leitfaden](https://github.com/Wiwaltill/sso/blob/main/integrations/saml.md). Zuerst das Portal mit PHP 8.3+ aktualisieren, anschließend dieses Tool (PHP 8.2+, OpenSSL, DOM, zlib, cURL). Bestehende Kontenzuordnungen und Rollen bleiben erhalten. Lokale Passwortanmeldungen und `local=1` sind bei aktiver Kopplung gesperrt; ohne aktive Kopplung bleibt die lokale Anmeldung verfügbar. Ein Portalausfall aktiviert keinen lokalen Zugang.

Eine deutschsprachige, selbst hostbare WebApp für Veranstaltungstechnik: Produktionen planen, technische Dokumentation zusammenführen und vergangene Aufbauten wiederverwenden. WebApp-Name, Firmenname, Logo und Akzentfarbe werden ausschließlich in der eigenen Instanz gespeichert. Das Repository bleibt neutral.

## Leitfäden für Entwicklung und Portal-Integration

Für neue Integrationen, die gemeinsame Oberfläche und beauftragte Fremdagenten gelten die zentralen Leitfäden des Produktionsportals:

- [Verbindliche Agentenübergabe und Abnahme](https://github.com/Wiwaltill/sso/blob/main/integrations/AGENT-HANDOFF.md)
- [Integrationsleitfaden](https://github.com/Wiwaltill/sso/blob/main/integrations/README.md)
- [Dienste-Menüs: Layout, Bootstrap-Beispiel und Browser-Abnahme](https://github.com/Wiwaltill/sso/blob/main/integrations/header-menus.md)
- [API-Vertrag v1](https://github.com/Wiwaltill/sso/blob/main/integrations/portal-api-v1.md)

Sie enthalten die verbindlichen Vorgaben zu SSO, Freigaben, Gestaltung, Dienste-Menüs, mobiler Bedienung, Footer, Updater und Abnahme. Vor Änderungen den aktuellen Stand lesen und mit dem Code abgleichen.

## Erste Version

- Produktionen mit Kunde, Ort, Kontakt, Zeitraum, Notizen und Status; Suche, Filter und Archiv.
- Frei benennbare Gewerke in den Einstellungen hinzufügen, umbenennen, deaktivieren und reaktivieren; vorhandene Zuordnungen bleiben erhalten.
- Unterjobs ohne Neuladen per Schnellauswahl aus konfigurierbaren Gewerk-Vorlagen anlegen und mehrere Vorlagen direkt nacheinander auswählen. Die Produktionsübersicht bleibt geöffnet; Liste, Reiter und Zähler aktualisieren sich direkt. Bereits verwendete Vorlagen werden je Produktion ausgeblendet, wiederholte Klicks erzeugen keine Duplikate. Auch das Anlegen mit optionalem Namen läuft im Hintergrund; ohne Namen gilt der Vorlagen-/Gewerkname.
- Produktionsdetails und Unterjobs ohne Neuladen bearbeiten und speichern; Anzeige, Reiter und Notizen aktualisieren sich gezielt, andere Formularentwürfe bleiben erhalten.
- Materiallisten mit Menge, Einheit und Bemerkung: Positionen ohne Neuladen hinzufügen, bearbeiten und nach Sicherheitsabfrage entfernen. Nur die betroffene Zeile und der Zähler werden aktualisiert; zusätzliche Listen als Upload.
- Technical Rider als Originaldokumente von Künstlern/Bands, insbesondere PDF, mit Vorschau und Versionshistorie. Ältere Rider-Texte bleiben als zusätzliche technische Notizen erhalten.
- Dateiablage an Produktion oder Unterjob: Hintergrund-Upload mit Fortschrittsanzeige ohne Seitenneuladen, kompaktes direkt sichtbares Feld für Drag-and-Drop oder antippen und Dateien auswählen; beide Varianten starten automatisch, beliebig viele neue Dateien auswählen und nacheinander einzeln übertragen, sofortige Anzeige bestätigter Dateien und Erhalt bereits gespeicherter Dateien bei späteren Fehlern, automatische Kategorie nach Dateityp/-name, nachträglich änderbare Namen und Kategorien, unveränderliche Versionen und Downloads.
- Kategorien für Fotos, Materiallisten, Vectorworks/Zeichnungen, Rider, grandMA-/WING-Pultfiles, Shure Wireless Workbench und Frequenzkoordinationen. Alle Dateiformate werden unverändert gespeichert; Bilder und PDFs können im Browser geöffnet werden. Proprietäre Show-/Planungsdateien werden nicht interpretiert oder konvertiert.
- Produktionen und Unterjobs nach Sicherheitsabfrage endgültig mit allen zugehörigen Inhalten löschen. Dateien anderer Produktionskopien bleiben erhalten.
- Uploads nach Sicherheitsabfrage vollständig oder als einzelne Version löschen. Die Liste aktualisiert sich ohne Neuladen; geteilte Dateien anderer Produktionen bleiben erhalten.
- Produktionen duplizieren: neue Termine, alle Unterjobs, Notizen, Rider und Materiallisten; optional jeweils aktuelle Dateien. Das Original und seine Historie bleiben erhalten. Freigaben werden nicht kopiert.
- Eigene Profilbilder unter „Mein Konto“ hochladen, ersetzen und entfernen; geschützte Auslieferung für das eigene Konto, keine zusätzliche Schemaänderung nötig.
- „Passwort vergessen“ mit 30 Minuten gültigem Einmal-Link per E-Mail, Versandlimits und Widerruf bestehender Anmeldungen. Die Absenderadresse wird unter Einstellungen konfiguriert; die HTTPS-Instanzadresse wird automatisch beim ersten Administrator-Aufruf gespeichert, auch nach Updates; Versand über PHP `mail()`. Keine Schemaänderung erforderlich.
- Optional „Angemeldet bleiben“ für 30 Tage auf eigenen Geräten; Abmelden widerruft den Gerätetoken, Passwortänderung/-reset und Kontodeaktivierung widerrufen dauerhafte Anmeldungen. Tokens werden nur gehasht in der bestehenden Datenbank gespeichert; keine Schemaänderung erforderlich.
- Administratoren, Mitarbeiter und Freelancer. Freelancer erhalten ausschließlich Lese-/Downloadzugriff auf explizit freigegebene ganze Produktionen inklusive aller Unterjobs und Versionen.
- Instanzbranding mit getrenntem WebApp-/Firmennamen, responsive Oberfläche, Druck-/PDF-Ausgabe über den Browser. Logos haben keine zusätzliche 2-MB- oder Pixelgrenze; es gilt das allgemeine Uploadlimit.

Personalplanung, Kalender, Inventarverwaltung, Aufgaben, Angebote, Rechnungen, externe Integrationen und Internationalisierung sind nicht Teil dieser Version.

## Oberfläche

Die WebApp verwendet Bootstrap 5.3.9 mit Standard-Navigation, Cards, Formularen,
Tabellen, Alerts und einem Vollbild-Modal für Fotos. Bootstrap einschließlich
Lizenz wird lokal aus `public/assets/vendor/bootstrap/` ausgeliefert; es gibt
keine CDN-Abhängigkeit und keinen Buildschritt auf Hetzner. Die kleine `app.css`
ergänzt ausschließlich Mediengrößen, Drag-and-Drop, Druckausgabe und native
Fallbacks. Logo, getrennte App-/Firmennamen und individuelle Akzentfarbe bleiben
pro Instanz erhalten. Hintergrundaktionen, Foto-Wischen und Zwei-Finger-Zoom
bleiben verfügbar.

## Voraussetzungen

- PHP **8.2 oder neuer**, Erweiterungen `pdo_mysql`, `fileinfo`, `session` und die üblichen Standard-Erweiterungen.
- MariaDB **10.6 oder neuer**, InnoDB und utf8mb4.
- Apache 2.4 oder vergleichbarer Webserver; HTTPS für produktiven Betrieb.
- SFTP oder Hosting-Dateimanager zum Hochladen der Anwendung. PHP-CLI/SSH ist optional.
- Schreibbares privates Speicherverzeichnis **außerhalb** des Document Roots.

Kein Node.js, Composer, Buildprozess oder Hintergrunddienst auf dem Server erforderlich.

## Installation auf Hetzner

Ausführliche Hinweise: [docs/installation.md](docs/installation.md).

### Empfohlen: Einrichtung im Browser

1. Repository auf den Server holen oder per SFTP hochladen. **Das Domain-Ziel muss `public/` sein**, nicht das Repository-Verzeichnis. HTTPS aktivieren.
2. Eine **leere** MariaDB-Datenbank und einen eigenen Datenbankbenutzer im Hetzner-Panel anlegen.
3. Die App öffnen. Ohne `config.local.php` führt sie automatisch zu `install.php`. Der Assistent zeigt direkt die Serverprüfung und das Eingabeformular an; eine zusätzliche Freischaltung ist nicht nötig.
4. Datenbankhost/-port/-name/-benutzer/-passwort sowie Name, E-Mail und Passwort für den ersten Administrator eingeben. Der private Speicherpfad ist vorausgefüllt.
5. **Datenbank prüfen und Installation abschließen** wählen. Nur eine leere Datenbank wird akzeptiert. Der Assistent legt Tabellen, privaten Dateispeicher und Administrator an und schreibt `config.local.php` mit Dateirechten `0600`. Passwörter werden bei Fehlern nicht ins Formular zurückgeschrieben.
6. Zur Anmeldung wechseln. Unter **Einstellungen** Logo, Firmenname und Farbe setzen; unter **Team & Freelancer** weitere Konten anlegen.

Nach Abschluss sperren die vorhandene Konfiguration und die private Abschlussmarkierung `.install.complete` den Web-Assistenten. Auch wenn die Konfiguration später fehlt, bleibt eine abgeschlossene Installation gesperrt. Bereits vorhandene Tabellen in der ausgewählten Datenbank werden niemals verändert.

**Bereits eine config.local.php vorhanden, aber die App zeigt einen Fehler?** Die [Installationshilfe](docs/installation.md) erklärt die Reparatur. Der Assistent überschreibt bestehende Konfigurationen und gefüllte Datenbanken nicht.

### Alternative: Einrichtung per SSH

1. `config.example.php` nach `config.local.php` kopieren. Datenbankzugang und privaten Speicherpfad eintragen, `secure_cookies` auf `true` belassen. Bei `/cloud` zusätzlich `base_path` auf `/cloud` setzen.
2. Im Projektverzeichnis `php bin/install.php` ausführen. Das Skript fragt Name und E-Mail ab und zeigt ein temporäres Administratorpasswort einmalig an.
3. Anmelden und temporäres Passwort ändern.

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

Siehe [docs/operations.md](docs/operations.md#bestehende-instanz-auf-den-aktuellen-stand-bringen). Dieses Update benötigt keine Schemaänderung und keine Neuinstallation: nur Programmdateien aktualisieren und private Konfiguration, Abschlussmarkierung sowie Dateispeicher erhalten. `config.local.php` und `storage/` sind ausgeschlossen und dürfen niemals ins öffentliche Repository gelangen. Die Datenbank enthält unter anderem Unternehmensname, Branding, Benutzer und Projektinformationen.

Dateiversionen werden nicht überschrieben. Beim Duplizieren werden unveränderliche Dateiblöcke geteilt und neue Dokumenteinträge erstellt, damit die Speichernutzung nicht unnötig wächst. Archivieren löscht nichts. Dokumente und einzelne Versionen können gezielt gelöscht werden. Nur nicht mehr referenzierte Dateiblöcke werden dabei entfernt. Eine vollständige Produktionslöschung und automatische Aufbewahrungsregeln sind für eine spätere Version vorgesehen.

## Prüfungen

```sh
find app public bin tests -name '*.php' -exec php -l {} \;
php tests/run.php
php tests/installer.php
php tests/integration.php
```

Die Integrationstests benötigen eine **separate leere Testdatenbank** und eine temporäre Konfiguration; siehe [tests/README.md](tests/README.md). Niemals die produktive Datenbank dafür verwenden. Die Tests überspringen keinen fehlenden Datenbankserver stillschweigend.

## Lizenz

[MIT](LICENSE)

Die Design-Einstellungen bieten getrennte Haupt- und Headerfarben mit Hex-Eingabe, Farbreglern, Farbvorschlägen und einer Header-Vorschau. Ohne gespeicherte Headerfarbe übernimmt eine bestehende Installation automatisch ihre bisherige Akzentfarbe. Die Einstellungen bleiben ausschließlich in der eigenen Datenbank.

Im Header lässt sich die Darstellung zwischen System, Hell und Dunkel umschalten. Standard ist die Systemeinstellung; Änderungen werden automatisch übernommen. Die Auswahl wird nur im jeweiligen Browser gespeichert und gilt auch für Anmeldung und Passwort-Wiederherstellung. Firmenfarben bleiben unverändert.

### Single Sign-on mit dem Produktionsportal

Production Cloud unterstützt dasselbe gekoppelte Portal-Protokoll wie der Stromplaner
(Dienst-ID, Kopplungsschlüssel, einmaliger Code mit State und SHA-256-Challenge).
Es handelt sich um die Schnittstelle des Produktionsportals, nicht um einen allgemeinen OIDC-Client.
HTTPS und die PHP-Erweiterung cURL sind erforderlich.

1. Programmdateien aktualisieren; keine Neuinstallation oder Datenbankmigration ausführen.
2. Als lokaler Administrator **System → Single Sign-on** über die öffentliche HTTPS-Adresse öffnen.
3. Im Portal unter **System → Dienste koppeln** einen eigenen Dienst für Production Cloud anlegen.
   Die in Production Cloud angezeigte Rücksprungadresse exakt übernehmen
   (bei Installation im Domain-Stamm: `https://cloud.example.org/portal-login`).
4. Portal-Adresse, Dienst-ID und den neuen Kopplungsschlüssel eintragen und SSO aktivieren.
   Den Dienstschlüssel des Stromplaners nicht wiederverwenden: dessen Rücksprungadresse ist anders.
5. Gewünschte Konten im Portal für diesen Dienst freigeben. Bei Bedarf vor der ersten Anmeldung
   einem bestehenden lokalen Konto zuordnen oder mit „Freigegebene Konten übernehmen“ importieren.

Neue Portal-Konten werden als **Freelancer ohne Produktionsfreigaben** angelegt. Ihre Rolle und
Freigaben vergibt ein Administrator in Production Cloud. Identitäten werden über Portal-Aussteller
und Konto-ID gebunden; eine gleiche E-Mail-Adresse oder ein gleicher Name bewirkt keine Zusammenführung.
Explizit zugeordnete lokale Konten behalten ihre Daten, Rolle und lokale Anmeldung. Deaktivierte Konten
werden durch SSO nicht reaktiviert. Portal-Konten ohne lokalen Zugang verwalten ihr Passwort im Portal.

Optional übernimmt die Instanz Firmenname, Hauptfarbe, Headerfarbe, Logo und die Standarddarstellung
vom Portal. Lokale Design-Einstellungen bleiben gespeichert und werden nach Abschalten der Übernahme
wieder verwendet. Portal-Design wird bei angemeldeten Besuchen höchstens alle fünf Minuten aktualisiert;
bei Nichterreichbarkeit bleibt die zuletzt bestätigte Gestaltung erhalten. Die persönliche Modusauswahl
im Browser hat Vorrang. Ein Dienste-Menü bietet nach SSO-Anmeldung die vom Portal freigegebenen Dienste an.

Schlüssel und Identitätszuordnungen liegen ausschließlich in privaten Einträgen der bestehenden
Datenbank. Sie werden weder in öffentliche Einstellungen noch ins Repository übernommen. Bestehende
Produktionen, Dateien und lokale Konten bleiben unverändert. Lokale Anmeldung bleibt ohne aktive Kopplung für vorhandene
Konten verfügbar; Logout beendet die lokale Sitzung, nicht die zentrale Portal-Sitzung.

Die SSO-Rücksprungadresse lautet `/portal-login`, passend zur automatischen Adresse des Portals. Apache leitet sie mit der mitgelieferten `public/.htaccess` intern an `portal-login.php` weiter; SAML-POST-Daten bleiben erhalten. Beim Update auch die versteckte `.htaccess` übertragen. `mod_rewrite` und die Freigabe von Rewrite-Regeln für diesen Ordner sind erforderlich. Die Datei `portal-login.php` bleibt als technischer Einstieg erhalten; im Portal ist keine Endung `.php` einzutragen. Bei Nginx eine entsprechende interne Weiterleitung von `/portal-login` auf `/portal-login.php` einrichten; bei Unterverzeichnissen den Installationspfad berücksichtigen.

#### Verhalten bei gekoppeltem SSO (wie im Stromplaner)

- Die normale Anmeldung führt bei aktivem SSO direkt zum Portal. Der lokale Zugang ist dabei gesperrt, auch mit `local=1`. Nach SSO-Fehlern erscheint eine Wiederholen-Schaltfläche ohne lokales Passwortformular.
- Solange eine Kopplung gespeichert ist, werden Konten und Profile zentral verwaltet.
  Lokales Anlegen, Aktivieren/Deaktivieren, Passwort-Reset und Profilbildänderungen sind gesperrt.
  Bestehende Konten und Bilder bleiben erhalten. Im Team lassen sich nur Rollen ändern,
  einschließlich der eigenen Admin-Rolle, sofern ein weiterer aktiver Admin vorhanden ist.
  Mindestens ein aktiver Administrator bleibt geschützt. Produktionsfreigaben bleiben wie bisher verfügbar.
- Freigegebene Portal-Konten werden beim Öffnen der Teamansicht automatisch übernommen
  (Abfragen maximal einmal pro Minute). Bei Ausfällen bleibt die bestehende Liste bedienbar.
  Portal-Nutzernamen werden anstelle interner Ersatz-E-Mail-Adressen angezeigt.
- Bei Übernahme des Portal-Firmenauftritts lässt sich ausdrücklich zwischen dem Portal-Logo
  und dem festen Production-Cloud-Logo wählen. Farben können vom Portal kommen, auf Bootstrap-Standard
  gestellt oder lokal festgelegt werden. Der Firmenname bleibt zentral. Die Auswahl besitzt eine Vorschau;
  alte lokale Logos und Gestaltungseinstellungen werden nicht gelöscht.
- Das Dienste-Menü entspricht dem Stromplaner: sichtbare Beschriftung, passende Bootstrap-Icons
  und Öffnen des Portals sowie freigegebener Dienste in neuen Tabs mit `noopener noreferrer`.

Das feste Production-Cloud-Logo ist eine lokale SVG-Gestaltung mit der Cloud-Form aus Bootstrap Icons
(Version und MIT-Lizenz unter `public/assets/vendor/bootstrap-icons/`). Es enthält keine individuellen Firmendaten.

Das Dienste-Menü enthält ausschließlich das Portal und die bestätigten freigegebenen Dienste.
Die Liste wird automatisch aktualisiert. Verbindungsstatus und Wiederherstellung stehen unter
**System → Single Sign-on → Dienste-Verbindung**. Dort lassen sich Dienste erneut abrufen oder
bei fehlenden Zugangsdaten eine neue Portal-Anmeldung starten. Abruffehler bleiben sichtbar,
ohne das Navigationsmenü mit Bedien- oder Diagnoseeinträgen zu erweitern.

Die Unterjob-Ansicht zeigt Dateien zuerst. Notizen, Bearbeitung und Materialliste sind platzsparend aufklappbar und stehen auf großen Bildschirmen neben den Dateien. Mobile Sprunglinks öffnen den gewünschten Bereich direkt; die Unterjob-Leiste scrollt horizontal. Notizen und Materialien werden beim Drucken auch aus zugeklappten Bereichen ausgegeben.

Die Produktionsübersicht und das Archiv verwenden eine kompakte, responsive Liste statt großer Projektkarten. Name, Kunde, Zeitraum, Ort, Status und Umfang sind gemeinsam sichtbar; Suche, Statusfilter, Zugriffsrechte und Seitennavigation bleiben erhalten. Die Statistik wird platzsparend als Zusammenfassung angezeigt.

Die Übersicht innerhalb einer Produktion zeigt Unterjobs ohne gestreckte Leerkarten. Details/Notizen und Unterjob-Anlage lassen sich aufklappen; Dateien folgen direkt darunter. Duplizieren, Archivieren, Löschen und Freelancer-Freigaben liegen im zugeklappten Bereich „Verwaltung & Freigaben“. Die asynchrone Bearbeitung bleibt erhalten; zugeklappte Produktionsnotizen werden beim Drucken mit ausgegeben.

### Integrierte 3D-Vorschau

MVR- und GLB-Dateien können im Dateibereich über **3D ansehen** direkt geöffnet werden. Ziehen dreht das Modell, Mausrad oder Zwei-Finger-Pinch zoomt; mit zwei Fingern lässt sich die Ansicht verschieben. Die Vorschau öffnet bildschirmfüllend, mit zusätzlichem Browser-Vollbild (sofern unterstützt) und „Ansicht zurücksetzen“.

Für Vectorworks zuerst die `.vwx`-Originaldatei und einen passenden `.mvr`- oder `.glb`-Export hochladen. Bei der Originaldatei unter **Details & Versionen → 3D-Vorschau zuordnen** den Export derselben Produktion wählen. Die Zuordnung wird ohne Seitenwechsel gespeichert und verwendet stets die neueste Exportversion. Beim Duplizieren mit Dateien werden auch die Verknüpfungen auf die Kopien übertragen. Bestehende Installationen brauchen keine Schemaänderung; Konfiguration und Uploads bleiben erhalten.

Die Vorschau verarbeitet GLB 2.0 sowie MVR-Szenen mit GLB/glTF- und älterer 3DS-Geometrie, Ebenen, Gruppen und Symbolinstanzen. MVR-Koordinaten und Einheiten werden übernommen. Eingebettete GDTF-Dateien werden ebenfalls geladen: Der gewählte DMX-Modus, Geometriebäume, Bauteiltransformationen, Modellabmessungen und Geometriereferenzen werden berücksichtigt. GLB/glTF- und 3DS-Modelle sowie einfache Grundkörper werden unterstützt. Fehlt ein lesbares Modell, zeigt der Viewer einen Hinweis und einen maßstäblichen Ersatzkörper bzw. einen orangefarbenen Platzhalter. Komplexe Standardformen ohne Modelldatei werden vereinfacht dargestellt. Dies ist eine geometrische Vorschau, keine DMX-/Lichtsimulation. Draco-, Meshopt- und KTX2-komprimierte Exporte werden mit Hinweis abgewiesen; bitte ohne diese Kompression exportieren.

Modelle werden erst beim Öffnen über die geschützte Downloadroute geladen und lokal im Browser verarbeitet. Keine externen Modell-/Textur-URLs, Cloud-Konvertierung oder zusätzlichen Serverdienste. Auf Mobilgeräten hängt die Modellgröße von verfügbarem Speicher und WebGL ab. Grenzen: 100 MB Datei, MVR einschließlich eingebetteter GDTF-Dateien zusammen maximal 256 MB entpackt / 5000 Dateien / 20000 Szenenknoten. Wiederholte Geräte teilen sich die geladenen Modelldaten. Texturen müssen im GLB eingebettet bzw. im MVR enthalten sein.

Lokal mitgelieferte Viewer-Bibliotheken: Three.js 0.170.0 (MIT, `public/assets/vendor/three/LICENSE`) und fflate 0.8.2 (MIT, `public/assets/vendor/fflate/LICENSE`). Die Three.js-Addon-Imports sind auf die lokale Moduldatei angepasst. MVR-Struktur nach [MVR 1.6](https://github.com/mvrdevelopment/spec/blob/main/mvr-spec.md).

GDTF-Geometrien folgen der [GDTF-1.2-Struktur](https://gdtf-development.com/help/developers/gdtf_1_2/file-format-definition/index.html). Die Darstellung zeigt die gespeicherte Grundstellung; dynamische Pan-/Tilt-Steuerung und Lichtsimulation sind nicht enthalten.

### Automatischer Produktionsstatus

Produktionen in Planung oder mit Bestätigung wechseln ab dem Beginn zu **In Durchführung**; ab dem Tag nach dem eingetragenen Ende zu **Abgeschlossen**. Der Endtag zählt vollständig zur Durchführung. Ohne Enddatum wird nicht automatisch abgeschlossen; ohne Beginn erfolgt kein automatischer Start. Bereits abgeschlossene und archivierte Produktionen bleiben unverändert. Die Datumsgrenzen gelten in `Europe/Berlin`, einschließlich Sommerzeit.

Die Status werden beim Öffnen der Produktionsübersicht oder einer Produktion automatisch in der Datenbank aktualisiert, auch für bestehende Installationen. Speichern und Duplizieren berücksichtigen die Termine sofort. Keine Datenbankmigration nötig. Für eine tägliche Aktualisierung ohne Seitenaufruf kann zusätzlich `php /pfad/production-cloud/bin/update-status.php` per Server-Cronjob ausgeführt werden.

### Ortssuche wie in CrewDispo

Beim Anlegen und Bearbeiten von Produktionen schlägt das Feld **Veranstaltungsort** ab drei Zeichen Orte, Veranstaltungsstätten und Adressen über Photon/OpenStreetMap vor. Auswahl per Klick oder Pfeiltasten und Enter; freier Text bleibt möglich. Die Auswahl wird im bestehenden Ortsfeld gespeichert und funktioniert mit dem asynchronen Speichern. Bereits eingetragene Orte bleiben erhalten; keine Datenbankmigration nötig.

Die Suche verwendet dieselbe standardmäßige Photon/OpenStreetMap-Suche wie CrewDispo, ohne Google-API-Schlüssel. Suchtexte werden erst nach einer kurzen Eingabepause über den eigenen Server an Photon übertragen, maximal sechs Treffer. Die Vorschlagsliste nennt OpenStreetMap als Quelle. Der Server benötigt ausgehendes HTTPS sowie PHP-cURL oder `allow_url_fopen`. Fällt die Suche aus, lässt sich der Veranstaltungsort weiterhin manuell eingeben. Zugänglich für angemeldete Mitarbeiter und Administratoren; begrenzt auf 45 Suchanfragen pro Minute und Sitzung.

Gespeicherte Veranstaltungsorte sind in der Produktionsübersicht und im Produktionskopf anklickbar. Sie öffnen Google Maps mit dem eingetragenen Ort als Navigationsziel; auf unterstützten Mobilgeräten kann die Maps-App die Navigation übernehmen. Leere Ortsangaben bleiben ohne Link.

Das Dienste-Menü übernimmt die im Produktionsportal gewählten Bootstrap-Icons vollständig, einschließlich Team, Musik, Mikrofon, Licht, Stecker, Werkzeug und weiterer Dienstsymbole. Die normalen Header-Navigationsicons behalten ihre bisherige Darstellung; unbekannte Dienstsymbole fallen auf den Globus zurück. Bereits geladene Dienstelisten benötigen für diese Darstellungskorrektur keine erneute Anmeldung.

### Lesevorschau für Dokumente

PDF, Word (`.docx`) und Excel (`.xlsx`, `.xls`) öffnen über **Ansehen** in einer bildschirmfüllenden Vorschau innerhalb der App, auch aus dem Versionsverlauf. PDF bietet Seitenwechsel, Zoom, Einpassen und Suche im vorhandenen PDF-Text; gescannte PDFs benötigen dafür eine bereits vorhandene Textebene (keine OCR). Word zeigt Absätze, einfache Formatierung, Tabellen und unterstützte eingebettete Bilder. Excel bietet Blattwechsel, horizontales Scrollen und seitenweise Zeilenanzeige. Downloads und Zugriffsrechte bleiben unverändert. Ohne JavaScript führt der Link zum geschützten Originaldownload.

Die Bibliotheken werden lokal mitgeliefert: PDF.js **6.5.438** (Apache-2.0) und SheetJS CE **0.20.3** (Apache-2.0), Lizenzen in `public/assets/vendor/pdfjs/LICENSE` und `public/assets/vendor/sheetjs/LICENSE`. Word wird als sichere Leseansicht aus OOXML aufgebaut. Keine Übertragung an Microsoft, Google oder einen Konvertierungsdienst; keine externen Office-Bilder, Makros oder Formelausführung. Excel verwendet gespeicherte Zellwerte, ohne Formeln neu zu berechnen. Komplexe Word-Seitenlayouts können vom Original abweichen; das alte `.doc`-Format bitte vorher als `.docx` speichern.

Vorschaugrenzen für Browser und Mobilgeräte: 50 MB Datei, Office-Archive maximal 128 MB entpackt / 5000 Dateien; Excel bis 10.000 Zeilen und 200 Spalten pro Blatt (100 Zeilen je Ansicht), PDF bis 2000 Seiten. Größere Originale bleiben herunterladbar. Die Vorschau benötigt keine Datenbankmigration oder zusätzliche Serverdienste. Bei Updates auch die lokalen Reader-Bibliotheken hochladen.

### Größere Upload-Auswahlen und angepinnte Jobnotizen

Die bisherige 20-Dateien-Grenze der App ist entfernt. Die Browserauswahl und Drag-and-Drop nehmen größere Stapel an und übertragen jede Datei weiterhin einzeln mit Fortschritt und Bestätigung. Das bestehende Größenlimit je Datei bleibt erhalten. Ohne JavaScript gelten zusätzlich die Mehrfachupload-Grenzen des PHP-Servers.

Nichtleere Jobnotizen erscheinen automatisch als gelber Notizzettel oben im Unterjob, einschließlich vorhandener Notizen. Änderungen beim asynchronen Speichern werden dort sofort übernommen. Längere Notizen scrollen innerhalb des Zettels; im Ausdruck wird der ganze Text ausgegeben. Bearbeitung und Materialliste bleiben separat aufklappbar.

### Mehrere Notizzettel pro Unterjob

Oberhalb der Dateien können mehrere einzelne Notizzettel mit optionalem Titel angelegt werden. Jeder Zettel hat eigene Aktionen zum Bearbeiten und Löschen; das Löschen fragt nach Bestätigung. Speichern und Entfernen erfolgen ohne Neuladen und verändern keine offenen Entwürfe anderer Zettel. Gleichzeitige Änderungen desselben Zettels werden erkannt und überschreiben neuere Texte nicht unbemerkt. Freelancer können die Notizen lesen.

Die Zettel lassen sich am Ziehgriff per Maus oder Touch umsortieren. Auf dem Handy bleibt das Scrollen außerhalb des Griffs möglich. Alternativ einen Griff fokussieren und die Pfeiltasten verwenden. Die Reihenfolge wird ohne Neuladen automatisch gespeichert und beim Duplizieren übernommen. Offene Textentwürfe bleiben erhalten; bei einem Speicherfehler wird die vorherige Reihenfolge wiederhergestellt. Zwischenzeitliche Änderungen der Zettelliste werden als Konflikt gemeldet. Die Reihenfolge liegt in den bestehenden Instanzeinstellungen, ohne zusätzliche Tabellenänderung. Dafür wird SortableJS 1.15.7 lokal mitgeliefert (MIT-Lizenz unter `public/assets/vendor/sortablejs/LICENSE`).

Beim ersten Zugriff wird die zusätzliche Tabelle `job_notes` automatisch angelegt. Bestehende Jobnotizen und weitere technische Notizen werden einmalig als eigenständige Zettel übernommen; die bisherigen Textspalten bleiben zunächst als Sicherung erhalten und werden bei Bearbeitung bzw. Löschung des jeweiligen importierten Zettels mitgeführt. Die Datenbankverbindung benötigt dafür wie beim Installer das Recht zum Anlegen von Tabellen. Kein Zurücksetzen der Installation nötig. Beim Duplizieren werden sämtliche Zettel als unabhängige Kopien übernommen, auch ohne Dateiübernahme. Beim Löschen eines Unterjobs oder einer Produktion werden ausschließlich die zugehörigen Zettel entfernt.

Jeder Notizzettel kann beim Anlegen oder direkt über die Farbpunkte am Zettel eine eigene Farbe erhalten: Gelb, Blau, Grün, Rot, Lila oder Grau. Ein Klick auf einen Farbpunkt speichert die Farbe sofort asynchron, ohne offene Textentwürfe zu speichern oder zu ersetzen. Der aktive Farbpunkt ist markiert und alle Punkte sind mit Farbnamen für Tastatur und Screenreader beschriftet. Bestehende Zettel bleiben gelb; Farben funktionieren im Hell- und Dunkelmodus und werden beim Duplizieren mitkopiert. Die Speicherung nutzt bestehende Instanzeinstellungen und erfordert keine Schemaänderung.

### Notizzettel auf Produktionsebene und direkte Bearbeitung

Auch die Produktionsübersicht hat nun eigene, oben angepinnte Notizzettel. Sie unterstützen dieselben Farben, Drag-and-Drop-Sortierung (auch Touch), Einzelbearbeitung und bestätigtes Löschen wie Unterjobs. Produktions- und Unterjob-Zettel bleiben voneinander getrennt. Bestehende Produktionsnotizen und weitere technische Notizen werden einmalig übernommen. Die zusätzliche Tabelle `production_notes` wird automatisch angelegt; vorhandene Daten bleiben erhalten. Produktionskopien übernehmen Texte, Farben und Reihenfolge als unabhängige Kopien.

„Notiz hinzufügen“ zeigt einen leeren Zettel. Titel und Text lassen sich direkt anklicken und als reiner Text bearbeiten, ohne Formularfelder oder Speicherknopf. Gespeichert wird erst beim Verlassen des ganzen Zettels (auch per Tab); der Wechsel zwischen Titel, Text und Farbe löst keinen Textspeichervorgang aus. Strg/⌘+Enter speichert ebenfalls. Oben rechts bleiben nur Farbkreis und Papierkorb; der Ziehgriff steht links. Der Papierkorb löscht weiterhin nach Bestätigung. Neue Zettel haben dieselbe kompakte Farbpalette wie vorhandene. Leere Entwürfe werden nicht gespeichert.

Speicherfehler erscheinen direkt am betroffenen Zettel mit „Erneut versuchen“. Entwürfe und Fokus bleiben auch während verzögerter Antworten erhalten. Bereits geänderte Zettel werden durch Revisionsprüfung geschützt. Wiederholte Neuanlagen verwenden eine feste Entwurfskennung und erzeugen nach verlorenen Antworten keine Duplikate. Bei ungespeicherten Änderungen warnt der Browser beim Verlassen der Seite. Erfolgreiche Aktionen zeigen keinen großen Hinweisbanner.

### Bestätigungen innerhalb der App

Sicherheitsabfragen (z. B. Löschen, Archivieren und Kontozuordnung) öffnen einen Bootstrap-Dialog innerhalb der App. Abbrechen, Escape und das Schließen des Dialogs führen keine Aktion aus; Bestätigen führt sie einmal aus. Dies gilt auch für das Absenden per Tastatur. Beim Navigieren innerhalb der App werden offene Notizänderungen zunächst gespeichert; bleibt etwas ungespeichert, fragt ebenfalls ein Bootstrap-Dialog nach. Beim direkten Schließen oder Neuladen eines Browser-Tabs bleibt die systemeigene Warnung vor ungespeicherten Änderungen bestehen: Browser erlauben dafür keinen eigenen Dialog.

## Einheitlicher Portal-Updater

Dieses Tool verwendet denselben lokal gebündelten Updater-Kern wie Produktionsportal, Stromplaner, Production Cloud, vCard CMS und Tourlabel Creator. Einmalig alle neuen Programmdateien hochladen; danach den Updater über **Updates** öffnen. Es werden ausschließlich veröffentlichte stabile GitHub-Releases aus dem eigenen festen Projekt-Repository verwendet. Ein Push auf `main` allein stellt kein installierbares Release bereit.

- **Auf Updates prüfen** lädt Release, stabile Versionsnummer, Hinweise und den zum Tag gehörenden Commit. Eine Installation lädt ausschließlich das ZIP dieses geprüften Commits. Hat sich das Release zwischen Prüfung und Installation geändert, ist eine erneute Prüfung nötig.
- **Release installieren** fragt im Portaldesign nach Bestätigung, prüft ZIP-Pfade, Größen, erforderliche Programmdateien, PHP-Mindestversion und Versionsdatei. Vor dem Austausch wird der betroffene alte Code privat gesichert. Konfiguration, Datenbanken, Uploads und lokale Backups werden nicht aus dem Release übernommen.
- Bei Schreibfehlern wird der alte Code automatisch wiederhergestellt. Ein abgebrochener Updatevorgang sperrt die normalen Seiten; Anmeldung und Updater bleiben für die Wiederherstellung erreichbar. **Vorherigen Code wiederherstellen** setzt nur den letzten beziehungsweise unterbrochenen Code-Schritt zurück, niemals Nutzdaten oder Datenbankänderungen. Code-Backups lassen sich herunterladen. Ältere Stromplaner-Backups im bisherigen Format bleiben im privaten Backup-Ordner zur manuellen Wiederherstellung erhalten.
- Versionsprüfung und Statusanzeigen funktionieren asynchron mit Meldungen und Fortschrittsanzeige. Nach Installation oder Wiederherstellung wird die Updateansicht neu geladen, damit sie den tatsächlich installierten Code verwendet. Keine Installation oder Hintergrundaktualisierung ohne ausdrückliche Bestätigung.

Voraussetzungen: PHP 8.2+, ZipArchive, HTTPS-Zugriff auf GitHub (cURL oder HTTPS-Streams) und Schreibrechte für Programmdateien und den privaten Update-Ordner. Zertifikatsprüfung bleibt aktiv. Vor produktiven Updates zusätzlich Datenbank und Nutzdaten mit dem eigenen Backup-Verfahren sichern. Beim vCard CMS wird weiterhin die vorhandene Datensicherung vor dem Codeaustausch erstellt. Neue Datenbankmigrationen werden durch eine Code-Rücksetzung nicht rückgängig gemacht.

Release-Erstellung: Die Versionsnummer im Manifest muss dem stabilen Tag entsprechen (`1.2`, `v1.2.0` und `1.2.0` werden zu `1.2.0` normalisiert). Produktionsportal, Stromplaner und Production Cloud verwenden `portal-version.json`; vCard CMS verwendet weiter `public/includes/version.json`. Ein Release muss den gemeinsamen Kern inklusive Browserdatei sowie alle app-spezifischen Einstiegspunkte enthalten. Private Laufzeitdateien gehören niemals in das Release. Die neuen Manifeste starten beim vorhandenen Stromplaner-Stand 2.0.0, bei SSO und Production Cloud als Updater-Basis bei 1.0.0; sie erklären keinen älteren, noch nicht gebündelten GitHub-Stand automatisch zum installierbaren Update.

Private Status- und Backup-Pfade liegen innerhalb des jeweiligen Projekts außerhalb von `public/`: Produktionsportal und Stromplaner standardmäßig `.portal-updater/`; Production Cloud im privaten projektinternen `storage` oder andernfalls `.portal-updater/` im Projektstamm; Tourlabel Creator und Rider Generator `storage/.portal-updater/`; vCard CMS im privaten `data/`-Ordner. Keine automatischen Geschwisterordner anlegen. Statusdateien und Backups nicht öffentlich ausliefern und bei manueller Aktualisierung erhalten.

Footer und Updates verwenden gemeinsame Vorlagen in `portal-updater/`: Copyright, GitHub und für Admins Updates. Der Footer führt keine Release-Abfragen durch und zeigt keine ungeprüfte „Aktuell“-Plakette. Die Versionsanzeige steht ausschließlich auf der Update-Seite. Der alte vCard-Updater wurde entfernt; beim ersten Update wird seine Datei ebenfalls mitgesichert und gelöscht.

### Schwebende Dokumentsteuerung und Vorschaukacheln

Die Lesevorschau für PDF, DOCX, XLSX und XLS hat eine schwebende Steuerleiste unten mittig. Oben rechts bleibt das Schließen-Icon. Seiten, Zoom, Suche, Tabellenblätter, Download und Hinweise sind in der unteren Leiste erreichbar. Das Dokument kann bis über die Leiste hinaus gescrollt werden, damit letzte Zeilen auch auf dem Handy sichtbar bleiben.

Die Dateiübersicht zeigt die erste PDF-Seite, einen Word-Inhaltsausschnitt oder die ersten acht Zeilen und fünf Spalten des ersten Excel-Blatts als anklickbare Kachel. Vorschauen entstehen ausschließlich lokal im Browser über die geschützte Datei-Adresse. Sichtbare Kacheln werden mit höchstens zwei gleichzeitigen Aufgaben geladen, auch nach asynchronen Uploads und Versionswechseln. Automatische Kacheln sind auf 10 MB je Datei und bei Office-Dateien auf 24 MB entpackten Inhalt begrenzt; Word-Kacheln zeigen Text und Tabellen ohne eingebettete Bilder. Größere oder nicht lesbare Dateien behalten einen Link zur vollständigen Lesevorschau mit deren bisherigen Limits. Originaldateien bleiben unverändert und werden nicht an externe Viewer gesendet.

Auch Foto- und 3D-Vorschau verwenden die schwebende Leiste unten mittig und oben rechts nur das Schließen-Icon. Fotos bieten dort Blättern, Zoom, Einpassen und Download; Wischen und Pinch-Zoom bleiben verfügbar. Die 3D-Leiste enthält Zoom, Zurücksetzen, Vollbild und bei Bedarf konkrete Datei-Warnungen. Die Bild- und Modellfläche bleibt oberhalb der Leiste frei; beide Ansichten unterstützen den Hell- und Dunkelmodus.

Allgemeine Bedienhinweise und Info-Schaltflächen sind aus den Dateivorschauen entfernt. Die Leisten haben feste responsive Breiten; lange Dateinamen werden gekürzt. Tatsächliche Datei-Warnungen (z. B. fehlende GDTF-Geometrien im MVR oder begrenzte Excel-Inhalte), Suchergebnisse und Fehler bleiben als kompakte Hinweise sichtbar. Lange Meldungen scrollen innerhalb eines begrenzten Bereichs und vergrößern die Leiste nicht unbegrenzt.

MVR-Dateihinweise lassen sich über das kleine Warnsymbol ausblenden und wieder öffnen. Der Hinweisbereich schwebt separat über der Steuerleiste; ihre Größe und die 3D-Ansicht bleiben dabei unverändert. Beim Öffnen einer anderen Datei werden deren Hinweise wieder angezeigt.

## Lokale Anmeldung

Bei der lokalen Anmeldung kannst du E-Mail-Adresse oder Benutzername verwenden. Einen optionalen lokalen Benutzernamen legst du unter **Profil / Mein Konto** fest (3–64 Zeichen aus a–z, 0–9, Punkt, Bindestrich oder Unterstrich). Bestehende Konten behalten ihre E-Mail-Anmeldung. Der lokale Benutzername ist unabhängig vom Portal-Konto; SSO-Konten melden sich weiterhin über das Produktionsportal an.

Laufende Datei-Uploads lassen sich direkt im Uploadfeld abbrechen. Die aktuelle Übertragung und die restliche Warteschlange stoppen; bereits bestätigte Dateien bleiben erhalten. Bei einer noch nicht bestätigten Datei kann der Server die Speicherung bereits begonnen haben. Der Abbruchhinweis fordert deshalb zur Prüfung der Dateiliste vor einem erneuten Upload auf.

WING-Snapshots (`.snap`, `.snip`) und native Wireless-Workbench-Dateien (`.shw`, `.cws`) öffnen eine lokale **Übersicht** mit Kanal-/Routing- bzw. Geräte-/Frequenzdaten. Geräteinventar und Frequenzkoordination bleiben getrennt. Funkübersichten starten mit kompakten Kanalkarten, Kennzahlen und Funkgruppen; die Tabelle bleibt umschaltbar. Suche, Bereichsauswahl und mobile Seitennavigation sind integriert. Unterstützte Varianten und Grenzen: [Show-Vorschauen](docs/show-previews.md).

## Suchmaschinen und geschützte Bereiche

Login, Einrichtung, SSO-Einstiege und interne Verwaltungsbereiche senden `X-Robots-Tag: noindex, nofollow`, auch bei Weiterleitungen und Fehlerantworten. Dies ersetzt keine Zugriffskontrolle. Keine zusätzliche Crawl-Sperre per `robots.txt` setzen, damit Suchmaschinen den Header lesen können. Bereits indexierte URLs werden erst nach erneutem Crawlen entfernt.

Mischpult-Vorschauen öffnen Channel-Strips mit statischer Faderanzeige, Kanalnamen, Quellen und Mute-Status. Neben WING werden M32-/X32-Szenen (`.scn`), einzelne Snippets (`.snp`) und Showlisten (`.shw`) unterstützt. Showlisten bieten eine durchsuchbare Auswahl ihrer Szenen und Snippets; dafür die zugehörigen `<Show>.NNN.scn`-/`.snp`-Dateien im selben Produktions- oder Unterjob-Bereich hochladen. Jeder Stand wird erst bei Auswahl geladen; die Auswahl wird pro Benutzer gespeichert. Die Szenenvorschau zeigt auch übliche REC-/PLAY-Eingangsblöcke und benannte Sends. Alle Kanäle eines Bereichs in einer horizontalen Scrollleiste halten die mobile Ansicht kompakt; die vollständige Tabelle bleibt wählbar.

In WING-Vorschauen lassen sich ausgegraute OFF-/Unbelegt-Strips über „Ausgegraute ausblenden“ vorübergehend verbergen. Die Erkennung berücksichtigt vorgelagerte Quellen, leere Bus-/Matrixketten und geschlossene Sends; nicht auflösbare Belegungen werden vorsichtig beibehalten.

Der WING-Filter erfasst auch als „Standard“ gekennzeichnete Kanäle ohne eigenen Namen, aktive Bearbeitung oder geöffneten Fader. Benannte beziehungsweise erkennbar bearbeitete Kanäle werden von dieser Standard-Heuristik nicht ausgegraut; alle ausgegrauten Einträge lassen sich jederzeit wieder einblenden.

Der Filter „Ausgegraute ausblenden“ wird im Browser gespeichert und funktioniert auch für M32/X32. Benannte, eingerichtete WING-Busse und Matrizen bleiben sichtbar; Main und DCA werden ebenfalls geprüft. DCA-Zuordnungen stammen aus den gespeicherten Tags bzw. SCN-Gruppenmasken.

## Automatische Bereinigung nach Uploads

Nach einem vollständig übertragenen und zweimal geprüften Programmstand läuft eine gedrosselte Hintergrundbereinigung. Nachweislich veralteter, unveränderter Programmcode wird außerhalb des Webroots gesichert; Nutzdaten und Konfiguration bleiben geschützt. Unbekannte Dateien werden nur privat protokolliert. Beim ersten Durchlauf entsteht zunächst die Ausgangsbasis. Das mitgelieferte `app/portal-updater/program-files.php` beim Upload mit übertragen. [Betrieb und Entwicklungsregeln](https://github.com/Wiwaltill/sso/blob/main/integrations/background-cleanup.md).

## Geführte Portal-Einrichtung

Unter **Portal verbinden – Schritt für Schritt** genügt die Portal-Adresse. Ein Portaladministrator bestätigt im neuen Tab die Verbindung und bei einem neuen Dienst die persönlichen Freigaben. Danach die Verbindung im Tool übernehmen, Kontozuordnungen und Adminrechte prüfen und SSO ausdrücklich aktivieren. Vorhandene Kopplungen, Dienst-IDs und Freigaben bleiben erhalten; die manuelle Einrichtung bleibt verfügbar. [Gemeinsamer Ablauf und Integrationsvertrag](https://github.com/Wiwaltill/sso/blob/main/integrations/guided-pairing.md).

Für Updater-Backups und Hintergrundbereinigung gelten die [gemeinsamen privaten Speicher- und Performance-Regeln](https://github.com/Wiwaltill/sso/blob/main/integrations/background-cleanup.md#privater-speicher-und-verzögerte-anlage). Lesende Zugriffe legen keine Backup-Ordner an; abgeschlossene unveränderte Programmstände werden nicht periodisch vollständig geprüft. Vorhandene Altarchive werden nicht automatisch verschoben oder gelöscht.
