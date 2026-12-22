# WING und Wireless Workbench: Dateivorschauen

Die Schaltfläche **Übersicht** öffnet den vorhandenen In-App-Viewer. Das funktioniert an Produktion und Unterjob, auch für ältere Dateiversionen. Kleine Tabellenminiaturen erscheinen in der Dateiübersicht. Die Verarbeitung erfolgt im Browser über den geschützten Download derselben Instanz; es werden keine Dateien an andere Dienste übertragen. Das Original und seine Versionen werden nicht verändert. Eine Datenbankmigration ist nicht nötig.

## Unterstützte Inhalte

- **WING `.snap` / `.snip`:** JSON-Snapshots mit `type: snapshot.…` bzw. `snippet.…` und `ae_data`. Kanal-, Aux-, Bus-, Main-, Matrix- und DCA-Listen mit Namen, Eingangsquelle, Quellenname, Quellenmodus, Mute, Fader sowie aktivierten Main-/Bus-Sends. Automatische Quellennamen und individuell aktivierte Alternativquellen werden berücksichtigt. Snippets zeigen einen Hinweis auf ihren unvollständigen Umfang. Fehlende Werte werden nicht ergänzt oder erraten.
- **WWB `.shw`:** natives XML mit Wurzel `show`. Das gespeicherte Geräteinventar enthält Kanalname, Hersteller, Modell, Band, Zone, Frequenz und Gruppe/Kanal. Inventarkanäle ohne gesetzte Frequenz bleiben sichtbar.
- **WWB `.cws`:** natives XML mit Wurzel `coord_workspace_ex_root`. Frequenzkoordination aus `mic_channels/freq_entry` erscheinen als eigener Bereich. Eine SHW kann Inventar und Frequenzkoordination enthalten; diese werden ausdrücklich getrennt. Aus der Koordination werden keine Belegung, Reserve-Zuordnung oder Kompatibilitätsaussagen abgeleitet.

Frequenzen werden in MHz angezeigt. WWB-Inventarfrequenzen sind in diesem XML-Format in kHz gespeichert. Bei der Frequenzkoordination wird das `units`-Attribut (`khz`, `mhz`, `hz`) ausgewertet, bei fehlendem Attribut kHz verwendet. Andere Einheiten werden als unbekannt markiert.

Die Übersicht ist ein gespeicherter Dateistand, keine Verbindung zum Pult oder zu Funkgeräten. Suche und Bereichsauswahl filtern lokal; jeweils 100 Einträge pro Seite begrenzen den Umfang der mobilen Ansicht.

## Grenzen

Die erste Version unterstützt die oben beschriebenen strukturierten Varianten, keine vollständigen WING-Showpakete und keine WWB-Show-Packs/ZIPs, Scandatenbanken oder fremden `.shw`-Formate. Show-Packs müssen zuvor entpackt und die enthaltene SHW separat hochgeladen werden. Softwareversionen können andere Strukturen enthalten. Nicht lesbare oder nicht unterstützte Varianten zeigen eine Fehlermeldung im Viewer; der Originaldownload bleibt verfügbar.

Pro Vorschau gelten 8 MB, maximal 64 Strukturebenen, 250.000 JSON-Werte bzw. 100.000 XML-Elemente und 5.000 WWB-Einträge je Bereich. XML-Entities und DTDs werden abgewiesen. Aus Dateiinhalten wird ausschließlich Text erzeugt; URLs, HTML oder Skripte werden nicht ausgeführt. Es werden nur synthetische Fixtures im Repository gespeichert.

## Formatgrundlagen

- [WING Remote Protocols, Appendix: Snapshot and JSON Data Structure](https://mediadl.musictribe.com/download/software/behringer/WING/WING%20Remote%20Protocols.pdf)
- [WING-Werkzeuge und Beispiel eines nativen JSON-Snippets](https://sites.google.com/site/patrickmaillot/wing)
- [Shure: Show Files und Show Packs](https://content-files.shure.com/Pubs/wireless-workbench-7/en-US/en-US/c_13190c3a-f9b1-40e5-9465-8c55df03dec4.html)
- Strukturvergleich: [WING-Snapshot-Beispiel](https://github.com/andreidevs/wing-scene-generator/blob/main/fixtures/baseline.snap) und [dokumentierte WWB-XML-Feldstruktur](https://github.com/stoatworks-labs/wsm-wwb-bridge/blob/main/wsm_wwb_bridge/wwb_xml.py). Eigene Parser und eigene synthetische Testdateien; keine Herstellerprogramme oder fremden Showdateien werden ausgeliefert.

## Prüfungen

`node --test tests/show-overview.test.mjs` prüft WING-Quellen, Routing, fehlende Werte und Dateigrenzen. `node tests/browser-shows.mjs` prüft JSON-/XML-Vorschau, Frequenzeinheiten, Trennung von Inventar und Koordination, Suche, Seitennavigation, Miniaturen, Fehlerbehandlung und Desktop-/Mobilansicht. Die PHP-Integration prüft die geschützten Vorschau- und Miniaturverknüpfungen aller vier Erweiterungen.

Die Leseansicht startet mit kompakten Kanalkarten, Kennzahlen und direkter Bereichsauswahl. Funkdaten werden nach Zone, Modell bzw. Serie, Band und Modus gruppiert; Frequenzen sind hervorgehoben. WING-Karten zeigen Quelle, Mute-Status, Fader und aktive Sends. Die vollständige Tabelle bleibt über „Tabelle“ erreichbar. Suche und Seitennavigation funktionieren in beiden Darstellungen.
