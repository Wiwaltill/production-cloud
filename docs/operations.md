# Betrieb und Weiterentwicklung

## Backups

Konsistent sichern:

1. MariaDB-Datenbank (z. B. konsistenter InnoDB-Dump).
2. Gesamten privaten Speicher aus `config.local.php`.
3. Private Konfiguration, Abschlussmarkierung `.install.complete` und die eingesetzte Codeversion.

Für einen konsistenten Stand Schreibzugriffe/Uploads während der Sicherung unterbinden oder einen abgestimmten Snapshot verwenden. Datenbank und Dateien gemeinsam wiederherstellen und die Wiederherstellung regelmäßig auf einer getrennten Instanz erproben. Datenbankdump nicht im öffentlichen Webroot speichern. Aufbewahrung und Zugriff auf Backups müssen zu den enthaltenen Kunden-/Personendaten passen.

## Updates

Vor einem Update Backup anlegen. Geprüfte Codeversion deployen; private Konfiguration, Abschlussmarkierung und Speicher erhalten. `php bin/install.php` kann fehlende Tabellen hinzufügen, verändert aber keine bestehenden Tabellen. Künftige Schemaänderungen benötigen explizite Migrationen. Dateiversionen werden unveränderlich gespeichert und unter keinen Umständen manuell umnummeriert.

Benutzerkonten werden deaktiviert statt gelöscht, damit die Uploadhistorie erhalten bleibt. Dokumente und einzelne Versionen können endgültig gelöscht werden; eine vollständige Produktionslöschung ist nicht vorgesehen. Ersetzte Logos und verwaiste Dateiblöcke werden vorsorglich behalten. Deshalb regelmäßig Speicherbedarf kontrollieren. Diese Dateien sind nicht öffentlich erreichbar; eine spätere, referenzgeprüfte Aufbewahrungsfunktion kann sie bereinigen.

## Berechtigungen und Zugriff

Mitarbeiter haben globalen Bearbeitungszugriff. Für externe Personen immer die Freelancer-Rolle verwenden und explizit Produktionen freigeben. Durch Rollenwechsel kann sich der sichtbare Datenumfang erheblich ändern. Bereits heruntergeladene Dokumente können durch Entziehen einer Freigabe nicht zurückgerufen werden.

In der Datenbank liegen ausschließlich Passwort-Hashes. Temporäre Passwörter werden einmalig angezeigt. Passwortwechsel und Zurücksetzen invalidieren bisherige Sitzungen beim nächsten Request. Ein deaktivierter Benutzer wird sofort beim nächsten Request abgewiesen. Die App verwendet keine externen Fonts, CDNs, Analytik oder eingebetteten Dienste.

Fehlanmeldungen werden pro E-Mail und Quell-IP begrenzt. Hinter einem Proxy zählt dessen IP, sofern der Webserver REMOTE_ADDR nicht vertrauenswürdig auflöst. Ungeprüfte Forwarded-Header werden nicht verwendet. Alte Rate-Limit-Einträge werden bei Anmeldungen bereinigt; eine zusätzliche regelmäßige Datenbankbereinigung kann bei Bedarf eingerichtet werden.

## Technische Grenzen

- Frequenzkoordinationen und Workbench-Projekte werden archiviert und versioniert; die App berechnet keine Funkfrequenzen und bearbeitet keine proprietären Dateien.
- Bis zu 20 neue Dokumente je Upload; für eine neue Version genau eine Datei. Kein resumierbarer oder Chunk-Upload. Die maximale Anfragegröße des Servers gilt zusätzlich zur Dateigröße.
- Keine Malware-Prüfung integriert. Die App führt Uploads nicht aus; Originaldateien bleiben Downloadmaterial.
- Vorschau für PNG, JPG, GIF, WebP und PDF über den Browser. HTML, SVG und andere Formate werden als Anhang ausgeliefert.
- Druck-/PDF-Ausgabe nutzt den Browserdruck der geöffneten Produktions-/Unterjobseite, keinen separaten PDF-Renderer.
- Kein Mailversand, SSO, 2FA, öffentliches Teilen oder externe Anbindung in Version 1.
- Termine sind reine Kalendertage ohne Zeitzonen; technische Zeitstempel richten sich nach dem Server.

## Mögliche nächste Schritte

Englische Übersetzung, Verknüpfungen zu bestehenden Planungs-/Inventarwerkzeugen, Unterjobfreigaben, SSO/2FA, Aufbewahrung/Löschung, dedizierter PDF-Export und CSV-Import. Diese Erweiterungen sind nicht Bestandteil der ersten Version.

## Bestehende Instanz auf den aktuellen Stand bringen

Dieses Update trennt WebApp- und Firmennamen und erweitert Logo-Uploads. Es benötigt **keine Änderung am Datenbankschema** und keine Neuinstallation. Vorhandene Firmenangaben, Logos, Benutzer, Produktionen, Unterjobs, Freigaben, Rider, Materiallisten und Dateiversionen werden weiterverwendet. Der neue WebApp-Name lautet zunächst „Production Cloud“; ein bereits gespeicherter Firmenname wird unverändert übernommen.

1. Datenbank, private Konfiguration und den vollständigen Dateispeicher sichern.
2. Auf dem Server ausschließlich die versionierten Programmdateien aktualisieren, per `git pull --ff-only origin main` oder durch Überschreiben der Programmdateien per SFTP. Beim SFTP-Abgleich keine Funktion verwenden, die Dateien löscht, die nur auf dem Server existieren.
3. **config.local.php, .install.complete und storage/ beziehungsweise den konfigurierten privaten Speicherpfad behalten.** Das Projektverzeichnis nicht löschen und neu hochladen. Diese privaten Daten sind absichtlich nicht im Repository enthalten.
4. Kein Installationsskript erneut ausführen, keine neue Datenbank anlegen und kein Schema importieren. Die App verbindet sich nach dem Update mit derselben vorhandenen Datenbank.
5. Anmelden, vorhandene Produktion mit einem älteren Dateidownload prüfen und unter Einstellungen die beiden Namen bei Bedarf unabhängig voneinander setzen.

Die App liest neue Einstellungen mit neutralen Standardwerten, ohne alte Daten umzuschreiben. Ein bereits vor dem Update geöffnetes Einstellungsformular behält beim Speichern den neuen WebApp-Namen bei. Zukünftige Schemaänderungen müssen als ausdrückliche, datenerhaltende Migrationen mit dokumentiertem Updateweg umgesetzt und gegen vorhandene Daten getestet werden; eine Neuinstallation ist kein Updateverfahren.

## Persönliche Profilbilder

Alle Benutzerrollen können unter **Mein Konto** ein eigenes Profilbild hochladen, ersetzen und entfernen. PNG, JPG und WebP werden ohne zusätzliche Pixelgrenze innerhalb des allgemeinen Uploadlimits angenommen. Das Bild erscheint rund in der Navigation und im eigenen Konto; ohne Bild bleibt der Initialen-Avatar sichtbar.

Die Originaldateien liegen im bestehenden privaten Dateispeicher, die Zuordnung zum Konto in der vorhandenen Einstellungsablage. Dafür ist keine Schemaänderung und keine Neuinstallation nötig. Profilbilder werden nur nach Anmeldung und ausschließlich für das eigene Konto ausgeliefert; eine frei erreichbare Profilbild-URL gibt es nicht. Freelancer können ihr persönliches Bild ändern, erhalten dadurch aber keine Bearbeitungsrechte an Produktionen.

Ersetzen und Entfernen ändern die Zuordnung; bisherige Dateiblöcke werden wie bei Firmenlogos vorsorglich behalten. Datenbank und vollständiger Dateispeicher bleiben deshalb gemeinsam Teil des Backups.


## Gewerk-Vorlagen, Künstler-Rider und Dateiablage

Administratoren pflegen die **Gewerk-Vorlagen** unter Einstellungen. Name und zugehöriges Gewerk können geändert, Vorlagen ergänzt oder entfernt werden. Bei einer Produktion legt ein Klick auf eine Vorlage den Unterjob mit deren Namen an; im erweiterten Formular kann optional ein eigener Name angegeben werden. Vorlagenänderungen benennen bestehende Jobs nicht um.

Technical Rider sind hochgeladene Dokumente, die beispielsweise von einem Künstler oder einer Band geliefert werden. Sie verwenden denselben Datei-Upload und dieselbe automatische Kategorisierung wie alle anderen Dokumente; ein eigener Rider-Slot ist nicht vorgesehen. Bestehende Texte aus dem früheren Rider-Feld bleiben als weitere technische Notizen sichtbar und editierbar, werden beim Duplizieren mitgenommen und bei älteren Formularen nicht gelöscht.

Der gemeinsame Uploadbereich ist zunächst zugeklappt. Dateien auf diesen Bereich ziehen startet unmittelbar den normalen Upload mit automatischer Kategorisierung, auch für Rider-PDFs. Für eine manuelle Dateiauswahl oder eigene Angaben kann der Bereich aufgeklappt werden. Neue Dateien können einzeln oder in Gruppen bis 20 Dateien hinzugefügt werden. Jede Datei bekommt einen eigenen Dokumenteintrag. Namen werden standardmäßig aus Dateinamen übernommen. Die automatische Kategorisierung verwendet Dateityp, bekannte Endungen und Begriffe im Dateinamen; uneindeutige Dateien landen bei „Weitere Dokumente“. Browser-Vorschlag und Server verwenden dieselben Regeln. Bei manueller Dateiauswahl hat ein ausgewählter manueller Wert Vorrang; beim direkten Ablegen wird automatisch zugeordnet. Namen und Kategorien lassen sich später am Dokument ändern, ohne Dateien oder Versionshistorie zu ersetzen. Neue Versionen behalten die korrigierte Kategorie.

Für ein Dateiversions-Update bleibt es bei genau einer Datei. Ungültige Mehrfachuploads werden vor dem Speichern geprüft; bei Fehlern beim Speichern wird die ganze Gruppe zurückgerollt. Große Dateien einzeln senden, da PHP/Webserver die Gesamtgröße einer Anfrage zusätzlich begrenzen. `.user.ini` lässt PHP bis zu 100 Dateiteile entgegennehmen; die Anwendung begrenzt auf 20, damit zu große Gruppen nicht unbemerkt nur teilweise übernommen werden.

Diese Erweiterungen verwenden die vorhandenen Tabellen und die private Instanzeinstellung für Gewerk-Vorlagen. Keine Neuinstallation und kein Schemaimport erforderlich. Programmdateien aktualisieren und private Konfiguration, Abschlussmarkierung sowie Dateispeicher erhalten.


## Eigene Gewerke

Unter **Einstellungen → Gewerke** können Administratoren die Gewerkauswahl selbst umbenennen und ergänzen. Ein Gewerk behält dabei seine interne Zuordnung: Bestehende Unterjobs zeigen die aktualisierte Gewerkbezeichnung, ihre eigenen Namen werden nicht verändert. Neue Gewerke stehen nach dem Speichern in Unterjobs und Gewerk-Vorlagen zur Verfügung.

Nicht mehr benötigte Gewerke werden über **Aktiv** deaktiviert. Sie verschwinden aus der Auswahl für neue Unterjobs; zugehörige Vorlagen werden aus der Schnellauswahl ausgeblendet. Bestehende Unterjobs bleiben lesbar und bearbeitbar, und ihre Zuordnung bleibt erhalten. Reaktivieren macht die Auswahl und die gespeicherten Vorlagen wieder verfügbar. Vorlagennamen und individuelle Unterjobnamen sind unabhängig vom Gewerknamen. Mindestens ein Gewerk muss aktiv bleiben.

Die Definitionen werden in der vorhandenen privaten Einstellungsablage gespeichert. Es sind weder Schemaänderung noch Neuinstallation erforderlich. Vorhandene Installationen ohne eigene Definitionen verwenden weiterhin ihre bisherigen Standardgewerke.


## Hintergrund-Uploads

Datei-Uploads und neue Dateiversionen werden bei aktiviertem JavaScript im Hintergrund übertragen. Die Fortschrittsanzeige unterscheidet zwischen Übertragung und anschließendem Speichern auf dem Server. Nach Erfolg werden nur die betroffenen Dateikarten und der Dokumentzähler aktualisiert; andere Formulare und ungespeicherte Eingaben bleiben auf der Seite erhalten. Das gilt sowohl für direkt abgelegte Dateien als auch für den Upload über die Dateiauswahl.

CSRF-, Rollen-, Projekt-/Unterjobprüfungen, Größenlimits und automatische Kategorisierung gelten unverändert. Fehler werden direkt im Dateibereich angezeigt, die Auswahl bleibt für einen manuellen Wiederholungsversuch erhalten. Bei einem Verbindungsabbruch wird nicht automatisch erneut hochgeladen, da der Server die Datei bereits gespeichert haben könnte; in diesem Fall erst die Dateiliste prüfen. Ohne unterstütztes JavaScript bleibt der bisherige Formular-Upload mit Seitenwechsel als Fallback nutzbar. Es ist keine Schemaänderung oder Neuinstallation erforderlich.


## Uploads löschen

Administratoren und Mitarbeiter können an einer Datei **Dokument löschen** wählen, um das gesamte Dokument mit allen Versionen zu entfernen. Im Versionsverlauf gibt es zusätzlich **Version löschen**. Wird die letzte Version gelöscht, wird auch das leere Dokument entfernt. Beide Aktionen verlangen eine Sicherheitsabfrage und aktualisieren die Liste bei aktiviertem JavaScript ohne Seitenneuladen. Freelancer haben weiterhin ausschließlich Leserechte an Produktionsdateien.

Die Aktion ist endgültig; die Anwendung besitzt dafür keinen Papierkorb. Gelöschte Download-Links funktionieren nicht mehr. Frühere Backups werden nicht nachträglich verändert. Unterjobs, Produktionen, andere Dokumente, Firmenlogos und Profilbilder werden durch diese Aktionen nicht gelöscht.

Duplizierte Produktionen teilen unveränderliche Dateiblöcke. Nach dem Löschen der Datenbankeinträge prüft die Anwendung deshalb sämtliche verbliebenen Versions- und Einstellungsreferenzen. Nur unreferenzierte Dateiblöcke werden aus dem privaten Speicher entfernt. Duplizieren und diese Referenzbereinigung verwenden eine gemeinsame Dateisperre, damit parallele Kopien keine fehlenden Dateien erhalten. Eine fehlgeschlagene Speicherbereinigung kann einen privaten verwaisten Block hinterlassen und wird protokolliert; referenzierte Dateien werden nicht entfernt.

Die Nummern verbleibender Versionen werden nicht verändert. Nach dem Löschen der höchsten Version erhält der nächste Upload eine höhere Nummer statt eine gelöschte wiederzuverwenden. Der Versionszähler verwendet die bestehende private Einstellungsablage; für dieses Update ist kein Schemaimport oder Neuinstallation erforderlich.
