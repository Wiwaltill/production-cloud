# Betrieb und Weiterentwicklung

## Backups

Konsistent sichern:

1. MariaDB-Datenbank (z. B. konsistenter InnoDB-Dump).
2. Gesamten privaten Speicher aus `config.local.php`.
3. Private Konfiguration und die eingesetzte Codeversion. Temporäre setup.key-Dateien nach abgeschlossener Installation entfernen.

Für einen konsistenten Stand Schreibzugriffe/Uploads während der Sicherung unterbinden oder einen abgestimmten Snapshot verwenden. Datenbank und Dateien gemeinsam wiederherstellen und die Wiederherstellung regelmäßig auf einer getrennten Instanz erproben. Datenbankdump nicht im öffentlichen Webroot speichern. Aufbewahrung und Zugriff auf Backups müssen zu den enthaltenen Kunden-/Personendaten passen.

## Updates

Vor einem Update Backup anlegen. Geprüfte Codeversion deployen; private Konfiguration und Speicher erhalten. `php bin/install.php` kann fehlende Tabellen hinzufügen, verändert aber keine bestehenden Tabellen. Künftige Schemaänderungen benötigen explizite Migrationen. Dateiversionen werden unveränderlich gespeichert und unter keinen Umständen manuell umnummeriert.

Benutzerkonten werden deaktiviert statt gelöscht, damit die Uploadhistorie erhalten bleibt. Die erste Version bietet keine endgültige Produktions-/Dateilöschung. Ersetzte Logos und verwaiste Dateiblöcke werden vorsorglich behalten. Deshalb regelmäßig Speicherbedarf kontrollieren. Diese Dateien sind nicht öffentlich erreichbar; eine spätere, referenzgeprüfte Aufbewahrungsfunktion kann sie bereinigen.

## Berechtigungen und Zugriff

Mitarbeiter haben globalen Bearbeitungszugriff. Für externe Personen immer die Freelancer-Rolle verwenden und explizit Produktionen freigeben. Durch Rollenwechsel kann sich der sichtbare Datenumfang erheblich ändern. Bereits heruntergeladene Dokumente können durch Entziehen einer Freigabe nicht zurückgerufen werden.

In der Datenbank liegen ausschließlich Passwort-Hashes. Temporäre Passwörter werden einmalig angezeigt. Passwortwechsel und Zurücksetzen invalidieren bisherige Sitzungen beim nächsten Request. Ein deaktivierter Benutzer wird sofort beim nächsten Request abgewiesen. Die App verwendet keine externen Fonts, CDNs, Analytik oder eingebetteten Dienste.

Fehlanmeldungen werden pro E-Mail und Quell-IP begrenzt. Hinter einem Proxy zählt dessen IP, sofern der Webserver REMOTE_ADDR nicht vertrauenswürdig auflöst. Ungeprüfte Forwarded-Header werden nicht verwendet. Alte Rate-Limit-Einträge werden bei Anmeldungen bereinigt; eine zusätzliche regelmäßige Datenbankbereinigung kann bei Bedarf eingerichtet werden.

## Technische Grenzen

- Frequenzkoordinationen und Workbench-Projekte werden archiviert und versioniert; die App berechnet keine Funkfrequenzen und bearbeitet keine proprietären Dateien.
- Ein Dateiupload pro Formular. Kein resumierbarer oder Chunk-Upload.
- Keine Malware-Prüfung integriert. Die App führt Uploads nicht aus; Originaldateien bleiben Downloadmaterial.
- Vorschau für PNG, JPG, GIF, WebP und PDF über den Browser. HTML, SVG und andere Formate werden als Anhang ausgeliefert.
- Druck-/PDF-Ausgabe nutzt den Browserdruck der geöffneten Produktions-/Unterjobseite, keinen separaten PDF-Renderer.
- Kein Mailversand, SSO, 2FA, öffentliches Teilen oder externe Anbindung in Version 1.
- Termine sind reine Kalendertage ohne Zeitzonen; technische Zeitstempel richten sich nach dem Server.

## Mögliche nächste Schritte

Englische Übersetzung, Verknüpfungen zu bestehenden Planungs-/Inventarwerkzeugen, Unterjobfreigaben, SSO/2FA, Aufbewahrung/Löschung, dedizierter PDF-Export und CSV-Import. Diese Erweiterungen sind nicht Bestandteil der ersten Version.
