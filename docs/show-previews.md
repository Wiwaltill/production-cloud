# WING, M32/X32 und Wireless Workbench: Dateivorschauen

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

`node --test tests/show-overview.test.mjs` prüft WING-Quellen, Routing, fehlende Werte und Dateigrenzen. `node tests/browser-shows.mjs` prüft JSON-/XML-Vorschau, Frequenzeinheiten, Trennung von Inventar und Koordination, Suche, Seitennavigation, Miniaturen, Fehlerbehandlung und Desktop-/Mobilansicht. Die PHP-Integration prüft die geschützten Vorschau- und Miniaturverknüpfungen aller unterstützten Erweiterungen.

Die Funk-Leseansicht startet mit kompakten Kanalkarten, Kennzahlen und direkter Bereichsauswahl. Funkdaten werden nach Zone, Modell bzw. Serie, Band und Modus gruppiert; Frequenzen sind hervorgehoben. WING- und M32-Szenen verwenden die unten beschriebenen Channel-Strips. Die vollständige Tabelle bleibt über „Tabelle“ erreichbar. Suche und Seitennavigation funktionieren in beiden Darstellungen.

## Channel-Strips und M32/X32-Szenen

Mischpultdateien öffnen schmale Channel-Strips mit allen Kanälen eines Bereichs nebeneinander. Die Liste lässt sich horizontal scrollen, auf dem Handy durch Wischen; Pfeile zum Wechseln zwischen Bänken gibt es nicht. Sichtbar sind Kanalname, Quelle, Mute-Status, Pan, gespeicherter Faderwert und – sofern vorhanden – EQ/Dynamik/Gate sowie digitaler Trim. Routingdetails sind pro Strip aufklappbar. Die Fadergrafik ist statisch, ohne Signalpegel oder Verbindung zum Pult. Die Tabelle bleibt als Detailansicht erhalten. Die WWB-Funkansicht behält ihre Karten.

M32-/X32-`.scn`-Szenen werden als Text mit Versionskopf (`#2.7#`, `#4.0#` etc.) gelesen. Unterstützt sind Kanal-, Aux-, FX-Return-, Bus-, Matrix-, Main- und DCA-Abschnitte, konfigurierte Namen/Farben, gespeicherte dB-Werte einschließlich `-oo`, der invertierte ON-/Mute-Zustand und aktivierte Sends. Unicode und CRLF werden unterstützt. Die Grenzen sind 8 MB, 10.000 Zeilen und 16.384 Zeichen je Zeile.

Eingangs-Slots werden anhand des gespeicherten REC-/PLAY-Schalters und der IN-/PLAY-Routingblöcke für Local, AES50-A/B, Card und Aux aufgelöst. User-In-Zuweisungen bleiben ausdrücklich als `User In …` bezeichnet; fehlt eine Routingbank, erscheint der Slot mit einem entsprechenden Hinweis. Analoger Gain und Phantomspannung werden nicht aus dem Kanal-Preamp abgeleitet: dieser enthält digitalen Trim. Headamp- und vollständige User-In-/Output-Patch-Auflösung gehören noch nicht zu dieser Vorschau. Die Darstellung ist ein gespeicherter Stand, keine Prüfung der Recall-Safes oder des aktuellen Pultzustands.

Formatreferenzen: [Patrick-Gilles Maillot: X32/M32](https://sites.google.com/site/patrickmaillot/x32), [SCN-Feldbeschreibung](https://github.com/phierceweb/x32scene/blob/main/docs/format.md), [Routingreferenz](https://github.com/phierceweb/x32scene/blob/main/docs/routing.md). Es werden eigene synthetische Szenen zum Testen verwendet; keine Showdateien Dritter werden ausgeliefert.

Bei WING werden eindeutig auf `OFF` geschaltete Eingänge ausgegraut. Die gespeicherte globale Main-/Alt-Auswahl wird berücksichtigt. In vollständigen Snapshots gelten Busse und Matrizen ohne aktivierte eingehende Sends und ohne eingeschalteten Direkteingang als „Unbelegt“. Mute und heruntergezogene Fader bedeuten keine fehlende Belegung. Aus unvollständigen Snapshots oder Snippets wird keine leere Bus-/Matrixbelegung abgeleitet. Ausgegraute Strips bleiben sichtbar und lesbar; die Tabelle kennzeichnet sie ebenfalls. WING-Dateien sind auf 512 Strips je Bereich begrenzt; es gibt innerhalb dieses Bereichs keine Strip-Seitennavigation. Tabellen und Funkkarten behalten ihre Seitennavigation.

Die Belegungsanzeige bezieht sich auf eingehende Zuweisungen. Ein Output-Patch oder die Auswahl eines Busses als Quelle eines anderen Kanals liefert diesem Bus selbst kein Signal und zählt dafür nicht als Belegung. Ein eingeschalteter Direkteingang einer Matrix wird berücksichtigt.

## Belegungsfilter

Der WING-Schalter **Ausgegraute ausblenden** blendet ausgegraute OFF-/Unbelegt-/Standard-Einträge aus und wieder ein. Er gilt für alle Bereiche der geöffneten Vorschau und auch für die Tabelle. Zähler zeigen bei aktivem Filter sichtbare und gesamte Einträge; eine vollständig ausgeblendete Liste lässt sich über denselben Schalter wiederherstellen. Der Filter verändert keine Datei und ist beim nächsten Öffnen zunächst ausgeschaltet.

Die Belegungsanalyse verfolgt in vollständigen Snapshots die gespeicherten Signalwege: OFF-Eingänge, explizit fehlende Quellenslots und OFF-User-Signale liefern keinen Eingang; eine leere oder lediglich zyklische Bus-/Matrixkette gilt nicht als belegt. Normale Sends auf −∞ liefern keinen Feed; bei GROUP-Sends wird der gespeicherte Sendpegel ignoriert. Mute und der eigene Kanal-Fader allein machen einen Kanal weiterhin nicht unbelegt. Unbekannte oder nicht vollständig auflösbare Quellen werden vorsichtig beibehalten. Das ist keine Messung angeschlossener Instrumente: physisch gepatchte, aber tatsächlich unbenutzte Eingänge lassen sich aus einer Datei allein nicht sicher erkennen.

Unbenutzte Standardkanäle werden zusätzlich als **Standard** markiert und ebenfalls vom Schalter erfasst. Diese reversible Erkennung gilt nur für vollständige WING-Snapshots: kein eigener Kanal-/Quellenname (auch generische CH-/Input-Bezeichnungen werden erkannt), Fader ganz geschlossen, Pan/Trim neutral, nicht gemutet, keine aktive EQ-/Dynamik-/Gate-/Filter-/Insert-Bearbeitung, keine erkennbar veränderten EQ-Gains oder Quellen-Gain-/Phantomeinstellungen, keine eigenen Tags/Farben/Icons und keine aktiv genutzten Bus-/Matrix-Sends. Die übliche Main-1-Zuweisung allein gilt als Standard. Benannte oder erkennbar bearbeitete Kanäle werden von dieser Standard-Heuristik nicht ausgegraut; eindeutige OFF-/Unbelegt-Zustände bleiben davon unabhängig. Dies ist eine nachvollziehbare Filterheuristik, keine Garantie, dass sämtliche gespeicherten Parameter dem Werkszustand entsprechen. Über den Schalter lassen sich jederzeit alle Daten wieder einblenden.
