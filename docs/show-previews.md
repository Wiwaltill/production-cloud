# WING, M32/X32 und Wireless Workbench: Dateivorschauen

Die Schaltfläche **Übersicht** öffnet den vorhandenen In-App-Viewer. Das funktioniert an Produktion und Unterjob, auch für ältere Dateiversionen. Kleine Tabellenminiaturen erscheinen in der Dateiübersicht. Die Verarbeitung erfolgt im Browser über den geschützten Download derselben Instanz; es werden keine Dateien an andere Dienste übertragen. Das Original und seine Versionen werden nicht verändert. Eine Datenbankmigration ist nicht nötig.

## Unterstützte Inhalte

- **WING `.snap` / `.snip`:** JSON-Snapshots mit `type: snapshot.…` bzw. `snippet.…` und `ae_data`. Kanal-, Aux-, Bus-, Main-, Matrix- und DCA-Listen mit Namen, Eingangsquelle, Quellenname, Quellenmodus, Mute, Fader sowie aktivierten Main-/Bus-Sends. Automatische Quellennamen und individuell aktivierte Alternativquellen werden berücksichtigt. Snippets zeigen einen Hinweis auf ihren unvollständigen Umfang. Fehlende Werte werden nicht ergänzt oder erraten.
- **WWB `.shw`:** natives XML mit Wurzel `show`. Das gespeicherte Geräteinventar enthält Kanalname, Hersteller, Modell, Band, Zone, Frequenz und Gruppe/Kanal. Inventarkanäle ohne gesetzte Frequenz bleiben sichtbar.
- **WWB `.cws`:** natives XML mit Wurzel `coord_workspace_ex_root`. Frequenzkoordination aus `mic_channels/freq_entry` erscheinen als eigener Bereich. Eine SHW kann Inventar und Frequenzkoordination enthalten; diese werden ausdrücklich getrennt. Aus der Koordination werden keine Belegung, Reserve-Zuordnung oder Kompatibilitätsaussagen abgeleitet.

Frequenzen werden in MHz angezeigt. WWB-Inventarfrequenzen sind in diesem XML-Format in kHz gespeichert. Bei der Frequenzkoordination wird das `units`-Attribut (`khz`, `mhz`, `hz`) ausgewertet, bei fehlendem Attribut kHz verwendet. Andere Einheiten werden als unbekannt markiert.

Die Übersicht ist ein gespeicherter Dateistand, keine Verbindung zum Pult oder zu Funkgeräten. Suche und Bereichsauswahl filtern lokal; jeweils 100 Einträge pro Seite begrenzen den Umfang der mobilen Ansicht.

## Grenzen

Die erste Version unterstützt die oben beschriebenen strukturierten Varianten, keine vollständigen WING-Showpakete und keine WWB-Show-Packs/ZIPs, Scandatenbanken oder nicht dokumentierte `.shw`-Varianten. Show-Packs müssen zuvor entpackt und die enthaltene SHW separat hochgeladen werden. Softwareversionen können andere Strukturen enthalten. Nicht lesbare oder nicht unterstützte Varianten zeigen eine Fehlermeldung im Viewer; der Originaldownload bleibt verfügbar.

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

## Belegung und gespeicherter Filter

**Ausgegraute ausblenden** gilt für WING und M32/X32, für alle Bereiche der Vorschau und für die Tabelle. Die Wahl bleibt im Browser über weitere Dateien und Seitenaufrufe erhalten (`production-cloud-hide-inactive`). Bei gesperrtem Browserspeicher funktioniert die Bedienung weiter; innerhalb der geöffneten Seite wird die Wahl im Speicher behalten. Der Filter verändert keine Datei. Zähler zeigen sichtbare und gesamte Einträge, der Schalter bleibt auch bei einer leeren Ergebnisliste bedienbar.

### WING

- Eine Quelle `OFF` wird ausgegraut; die gespeicherte globale Main-/Alt-Auswahl wird berücksichtigt.
- Benannte oder erkennbar eingerichtete Busse, Mains und Matrizen bleiben sichtbar, auch ohne aktuelle Feeds oder bei geschlossenem Fader. Die Ansicht beschreibt die gespeicherte Konfiguration, keine laufende Signalbelegung.
- Unbenannte, unbearbeitete und nicht zugewiesene Busse, Mains und Matrizen gelten als „Unbelegt“. Eingerichtete vorgelagerte Gruppen werden bei der Routinganalyse mit berücksichtigt. Ein bloßer Output-Patch allein beweist keine Einrichtung.
- DCA-Belegung wird anhand der reservierten Tags `#D1` bis `#D16` an Kanälen, Aux, Bussen, Main und Matrizen bestimmt. Leere DCAs werden ausgegraut; zugewiesene Namen sind im Strip aufklappbar. Andere Tags wie `#D17` oder `#Drums` zählen nicht als DCA-Zuordnung.
- Standardkanäle werden reversibel als **Standard** markiert: ohne eigenen Kanal-/Quellenname, mit geschlossenem Fader und neutralem Pan/Trim, ohne aktive Bearbeitung, eigene Tags/Farben/Icons oder nutzbare Sends. Benannte oder erkennbar bearbeitete Kanäle werden von dieser Standard-Heuristik nicht ausgegraut. Eindeutige OFF-Zustände bleiben davon unabhängig.

Leere Signalwegketten, OFF-User-Signale und normale Sends auf −∞ werden berücksichtigt; bei GROUP-Sends gilt der gespeicherte Sendpegel nicht. Aus unvollständigen Snapshots oder Snippets wird keine leere Bus-/Matrix-/DCAbelegung abgeleitet. Unbekannte Quellen werden vorsichtig beibehalten. Es gibt keine Garantie, dass alle Parameter eines als Standard markierten Kanals exakt dem Werkszustand entsprechen.

### M32/X32

Die SCN-Vorschau unterstützt den gleichen Filter. Eingänge mit Source-Slot 0 sind OFF. Unbenannte Kanäle mit geschlossenem Fader, neutralem Preamp/Pan und ausgeschalteter Bearbeitung bzw. ohne nutzbare Sends werden als Standard erkannt. Namen, aktive Bearbeitung und DCA-Zuweisungen erhalten einen Kanal. Geschlossene Standard-Sends erzeugen keine Busbelegung. Benannte oder bearbeitete Busse, Matrizen und Main bleiben sichtbar; nicht zugewiesene Standardgruppen werden ausgegraut. DCA-Zuordnungen werden aus `/…/grp` bzw. `/…/grp/dca` als Acht-Bit-Masken gelesen. Sind Zuordnungen in einem fragmentarischen Export unbekannt, wird daraus keine leere DCA abgeleitet.

Die Erkennung bleibt eine Übersicht der gespeicherten Konfiguration, keine Messung angeschlossener Instrumente oder Live-Audiosignale. Alle Einträge lassen sich jederzeit wieder einblenden. WING-Dateien sind auf 512 Strips je Bereich begrenzt; innerhalb eines Bereichs gibt es keine Strip-Seitennavigation. Tabellen und Funkkarten behalten ihre Seitennavigation.

Formatreferenz für WING-DCA-Tags: [WING Remote Protocols](https://mediadl.musictribe.com/download/software/behringer/WING/WING%20Remote%20Protocols.pdf). In automatischen Tests werden ausschließlich eigene synthetische Fixtures verwendet. Private Beispieldateien werden nicht veröffentlicht.

### EQ-Kurven in den Channel-Strips

WING-Standard-EQs und die parametrischen M32-/X32-EQs erscheinen als kompakte SVG-Kurve direkt im Strip. Die Frequenzachse reicht logarithmisch von 20 Hz bis 20 kHz; der sichtbare Pegelbereich beträgt ±18 dB. Bei ausgeschaltetem EQ zeigt eine gestrichelte graue Linie die gespeicherten Einstellungen. Die Bandwerte stehen zusätzlich im SVG-Titel. Fehlende Banddaten erzeugen keine erfundene Kurve; unbekannte Modelle, Bandtypen, WING-Tilt und abweichender paralleler EQ-Mix werden als nicht darstellbar gekennzeichnet.

Die Darstellung ist eine Näherung aus den gespeicherten Frequenz-, Gain- und Q-Werten mit üblichen Biquad-Filtern bei 48 kHz. Sie ist keine exakte Emulation der herstellerspezifischen DSP-Algorithmen. Der separate Eingangs-Low-Cut wird wie unten beschrieben ergänzt. Bei WING/M32 sind High-Cut außerhalb des EQ-Blocks, grafische EQs und dynamische EQ-Anteile nicht Bestandteil dieser Kurve. M32-EQ-Bandtypen PEQ, LShv, HShv, LCut und HCut werden unterstützt. Die Originaldatei bleibt unverändert und auf der eigenen Instanz.

Ein Klick oder Antippen auf die kleine Kurve öffnet eine vergrößerte Ansicht innerhalb der App. Farbige Einzelbandkurven und Frequenzmarkierungen ergänzen die Gesamtkurve. Darunter stehen Bandkennung (einschließlich LF/HF bei WING), Filtertyp, Frequenz in Hz, Gain in dB und Q. Auch ausgeschaltete EQs lassen sich prüfen. Bei Cut-Filtern ist Gain nicht anwendbar und erscheint als „–“. Das Schließen per Kreuz oder Escape führt zur bestehenden Showvorschau zurück; die Ansicht ist rein lesend. Die Detailansicht unterstützt Tastaturfokus und kleine Mobilbildschirme.

### Kompressor und Gate

Die WING- und M32-Strips zeigen gespeicherte Dynamik-/Gate-Einstellungen als kompakte Schaltflächen mit Status, Modell/Modus, Threshold, Ratio bzw. Range und Attack/Release, soweit vorhanden. Anklicken oder Antippen öffnet die vollständigen gespeicherten Parameter in derselben Detailansicht wie beim EQ. Einstellungen, Sidechain, Filter und WING-Crossover werden gruppiert. Auch deaktivierte Prozessoren bleiben einsehbar; fehlende Werte werden nicht mit Standardwerten ergänzt. Es werden keine Live-Pegel oder Gain-Reduction-Messungen simuliert und keine Dateien geändert.

WING liest sämtliche skalaren Werte aus `dyn`, `gate`, `dynsc`, `gatesc` und `dynxo`, einschließlich modellspezifischer Unterfelder. Bei mehr als 256 Parametern oder mehr als acht Verschachtelungsebenen wird die gekürzte Vorschau ausdrücklich gekennzeichnet. M32 liest die positionalen Dynamik-/Gate-Zeilen und alle zugehörigen Unterzeilen. Main-/Matrix-Dynamik hat keinen Sidechain-Quellenplatz und wird deshalb mit dem separaten Feldlayout gelesen. Knee bleibt der gespeicherte Wert ohne erfundene dB-Einheit; unbekannte Modelle und Filtercodes bleiben als Originalkennung erhalten. Sidechain-Quelle `0` wird als Self angezeigt, andere Quellen bleiben ihr gespeicherter Index. Zusätzliche unbekannte SCN-Werte bleiben unter ihrem Feldpfad verfügbar. Grundlage: [SCN-Feldbeschreibung für Gate und Dynamik](https://github.com/phierceweb/x32scene/blob/main/docs/format.md#gate).

### Statische Dynamik-Kennlinien

Kompressor und Gate zeigen eine kleine SVG-Ein-/Ausgangskennlinie im Strip und dieselbe Kennlinie vergrößert über den gespeicherten Werten. Die gestrichelte graue Linie ist die 1:1-Referenz, die gelbe Linie markiert den Threshold. Bei ausgeschaltetem Prozessor bleibt die gespeicherte Kennlinie gestrichelt sichtbar. Bei unbekanntem Status wird dieser ausdrücklich so bezeichnet. Es werden nur Rohwerte zur Berechnung verwendet, keine lokalisierten Anzeigetexte.

Unterstützt werden WING `COMP` und `GATE` (auch Gate-Modelle im Aux-Dynamik-Slot) sowie M32 `COMP` und dessen Gate-Modi `GATE`, `EXP2`, `EXP3`, `EXP4`. Das Verhältnis `1:N` im WING-Gate wird als Expansion unterhalb des Thresholds bis zur Range-Grenze dargestellt; `gate` als harter Pegelsprung. Gain und Mix werden berücksichtigt, parallele Wege werden linear in Amplitude summiert. Fehlende/ungültige Pflichtwerte, andere Modelle und M32-Auto-Gain zeigen einen Hinweis anstelle einer erfundenen Kennlinie; sämtliche gespeicherten Parameter bleiben zugänglich.

Die Darstellung ist ausdrücklich eine idealisierte statische Näherung. Der gespeicherte Kompressor-Knee-Index beeinflusst die Übergangskurve wie unten beschrieben. Attack/Hold/Release, Hysterese, Accent, Detektor, Sidechain, Crossover und herstellerspezifische DSP-Eigenschaften werden nicht simuliert. Sie ist keine Live-Anzeige und keine exakte Emulation der Konsole. Werte außerhalb des sichtbaren Plotbereichs werden grafisch abgeschnitten; die unveränderten Zahlen stehen darunter. Format und Verhältnis des WING Gate/Expanders: [WING-Bedienungsanleitung, Dynamics](https://cdn-media.empowertribe.com/25951c6f808c0a79abc407c07d5639d1/User-Manual_WING-series_2025-10-20.pdf#page=104).


### Knee im Kompressor

Für WING `COMP` und M32-Kompressoren wird die gespeicherte ganzzahlige Knee-Stufe 0–5 gelesen. Knee 0 zeichnet die bisherige harte Kennlinie; höhere Werte verbreitern einen stetigen quadratischen Übergang zwischen 1:1 und der eingestellten Ratio. Übergänge und erste Ableitung passen an beiden Enden zusammen. Gain und der lineare Amplituden-Mix werden danach angewendet. Der Übergangsbereich ist leicht hinterlegt, die kleine und große Ansicht verwenden dieselbe Berechnung. Gate-Kennlinien werden dadurch nicht verändert. Fehlende, nicht ganzzahlige oder ungültige Knee-Werte erzeugen einen Hinweis statt einer erfundenen Einstellung.

**Keine Pultkalibrierung:** Die [WING-Protokollbeschreibung](https://mediadl.musictribe.com/download/software/behringer/WING/WING%20Remote%20Protocols.pdf#page=152) dokumentiert einen Index 0–5, keine Umrechnung in eine physikalische Knee-Breite. Eine exakte Zuordnung zur Kurvenbreite der Konsole wurde nicht verifiziert. Die Vorschau verwendet deshalb ausdrücklich eine eigene Darstellungsregel: 4 dB Übergangsbreite je Stufe, symmetrisch um den Threshold, maximal 20 dB bei Stufe 5. Das ist keine Herstellerangabe. In der Parameterliste bleibt der unveränderte Knee-Index ohne dB-Einheit erhalten; die Detailansicht kennzeichnet Soft-Knee ausdrücklich als nicht pultkalibrierte Näherung. Der numerische Kurvenausgang und die genaue Übergangsbreite können vom Pult abweichen.


### M32 AUX-/USB-Rückwege und Mixbus-Standardnamen

Für unbenutzte AUX 1–6 wird das eigene Kanalformat geprüft: zweifeldiger Preamp (Trim/Polarität), EQ, Fader, Pan, Sends und DCA-Zuordnung. Dynamics und Low-Cut fehlen bei diesen Wegen und werden nicht vorausgesetzt. Nur unbenannte/generisch benannte Wege mit unveränderter AUX-Quelle, flachem ausgeschaltetem EQ, neutralem Preamp, Fader −∞, Pan Mitte und ohne nutzbare Sends oder DCA-Zuweisung gelten als Standard. Benannte, bearbeitete, anders geroutete oder gespeiste Wege bleiben erhalten.

Die USB-Wiedergaberückwege AUX 7/8 werden bei Quellwert `0` in den unterstützten SCN-Exporten als USB L/R angezeigt und nicht als Quelle OFF ausgegraut. Ausdrücklich eingetragene andere Quellen und der gespeicherte Mute-Zustand bleiben erhalten. USB-Verfügbarkeit bedeutet keine Aussage über aktuell laufende Wiedergabe. Quelle `0` in regulären Kanälen oder AUX 1–6 bleibt OFF.

`MixBus N` und `Mix Bus N` gelten wie `Bus N` als generische Namen. Ohne nutzbare Eingangssends oder aktivierte Bearbeitung werden solche Busse als unbelegt markiert. Sends mit Pegel −∞ zählen außerhalb des GRP-Modus nicht als Belegung. Eigene Busnamen sowie nutzbare Sends oder aktivierte Bearbeitung bleiben geschützt. Die Darstellung und der Filter stimmen zwischen Strips und Tabelle überein.


### Unbelegte M32-FX-Returns

FX-Returns werden als unbelegt ausgegraut und über denselben Schalter wie die übrigen Strips ausgeblendet. Die Erkennung verlangt ein vollständig lesbares Send-Routing aller 32 Kanäle, acht AUX- und acht FX-Returns zu den betreffenden Quellbussen. Beide Eingänge des zugehörigen bekannten FX-Slots müssen auf nachweislich ungespeiste `MIX1`–`MIX16` zeigen. Ein gespeister Eingang schützt beide Stereo-Returns. Benannte Quellbusse oder deren Masterfader allein gelten nicht als Eingangssignal.

Der Return selbst muss unverändert aussehen: leerer/generischer Name, Fader 0 dB oder −∞, normaler Stereo-Pan (links/rechts), ausgeschalteter flacher vierbandiger EQ, Main-LR-Standardzuweisung, keine DCA-Zuordnung und keine nutzbaren eigenen Sends. Dafür werden keine bei FX-Returns nicht vorhandenen Preamp- oder Dynamics-Felder vorausgesetzt. Eigene Namen, veränderte Bearbeitung oder Pegel/Pan und Zuweisungen bleiben sichtbar. Fehlende Daten, unbekannte Effektmodelle sowie Insert- oder Main/Center-Quellen bleiben vorsichtshalber sichtbar. Es handelt sich um eine Prüfung der gespeicherten Konfiguration, keine Live-Audiomessung.

Native FX-Typen und das Quellbusformat sind im [X32/M32-OSC-Protokoll, Effects](https://x32ram.com/wp-content/uploads/download-files/X32-OSC.pdf#page=41) beschrieben. Beim Bewerten von Sends wird der Tap-Modus gerader Wege vom ungeraden Partner übernommen; GRP-Zuweisungen werden daher auf beiden Seiten erhalten. Leere Returns erzeugen keine künstliche Main-Belegung. Kleine/große Vorschau, EQs und Quelldateien bleiben erhalten; Strips, Tabelle und Ausblendfilter nutzen denselben Status.

### Panorama, Eingangs-Gain und Trim

Die Strips zeigen das gespeicherte Panorama als kompakte Links–Mitte–Rechts-Leiste mit Positionspunkt und Zahlenwert. −100 steht ganz links, 0 in der Mitte, +100 ganz rechts. Fehlende oder ungültige Werte erhalten keinen erfundenen Mittelpunkt. Die Anzeige ist rein lesend.

Gain und Trim stehen getrennt oberhalb der Pan-Anzeige. Gain bezeichnet den gespeicherten analogen Vorverstärker der ausgewählten physischen Quelle, Trim die digitale Kanalkorrektur. WING nutzt `io.in.<Gruppe>.<Eingang>.g` für LCL und AES50 A/B/C und berücksichtigt dieselbe Main-/Alt-Auswahl wie die Quellenanzeige. M32 löst zunächst den Kanal-Quellslot über den aktiven REC-/PLAY-Routingblock auf: Local 1–32 → Headamp 000–031, AES50-A 1–48 → 032–079, AES50-B 1–48 → 080–127. Der Wert stammt aus `/headamp/NNN`, nicht aus `/ch/NN/preamp`. Geteilte physische Quellen zeigen denselben Gain, während ihr Trim separat bleibt.

Digitale USB-/Card-/FX-/Bus-Quellen bekommen keinen erfundenen analogen Gain. Nicht aufgelöste User-In-Routings werden nicht einer zufälligen Headamp-Nummer zugeordnet. Ist die analoge Quelle bekannt, aber ihr Gain fehlt im Export, erscheint „–“. Gespeicherte 0 dB bleiben dagegen als 0 dB sichtbar. Es werden Dateiwerte angezeigt, keine Live-Pegel abgefragt. Quellen und Format: [WING Input/Output Settings](https://cdn-media.empowertribe.com/2106004e217b8eb2639d93672823eef5/WING_Remote-Protocols-3.1-03.pdf#page=40), [X32/M32 Headamps](https://tostibroeders.nl/wp-content/uploads/2020/02/X32-OSC.pdf#page=43).

### 48V und Phasenumkehr

Unter Gain/Trim erscheinen kompakte, rein lesende Statusmarkierungen: `48V an/aus` und `Ø an/aus`. Aktive Phantomspeisung ist rot hervorgehoben, aktive Kanal-Polaritätsumkehr gelb. Fehlende oder ungültige Schaltwerte erscheinen als „–“, nicht als „aus“. Digitale Quellen ohne analogen Vorverstärker bekommen keine erfundene 48V-Anzeige.

M32 liest Phantom aus dem zweiten Wert des tatsächlich gerouteten `/headamp/NNN` und Kanal-Invert aus dem zweiten Wert von `/ch/NN/preamp` bzw. `/auxin/NN/preamp`. Der Low-Cut-Wert wird nicht dafür verwendet. Die Hardware-Quelle wird wie beim Gain aufgelöst, unabhängig von Kanalnummer, Mute oder Trim.

WING liest Phantom (`vph`) von derselben Main-/Alt-Eingangsquelle wie den Gain. Der Kanal-Invert-Schalter `in.set.inv` bleibt von der Quellenpolarität `io.in.<Gruppe>.<Eingang>.pol` getrennt. Ist die Quellenpolarität zusätzlich invertiert, erscheint ein eigenes `Ø SRC an`; eine normale Quellenpolarität benötigt kein zusätzliches Badge. Damit werden zwei aktivierte Invert-Schalter nicht zu einem vermeintlich ausgeschalteten Kanalschalter verrechnet. Die Markierungen zeigen gespeicherte Polaritätsschalter, keine gemessene frequenzabhängige Phasenlage und keine Live-Zustände der angeschlossenen Konsole.

Feldreferenzen: [WING Input/Output und Channel Input Settings](https://cdn-media.empowertribe.com/2106004e217b8eb2639d93672823eef5/WING_Remote-Protocols-3.1-03.pdf#page=47), [X32/M32 Headamp-Phantom und Kanal-Invert](https://tostibroeders.nl/wp-content/uploads/2020/02/X32-OSC.pdf#page=43).


### Low-Cut im Strip und in der EQ-Vorschau

Ein gespeicherter Low-Cut erhält eine kompakte Status-/Frequenzzeile (`LC an/aus`, Hz) im Strip. Die EQ-Großansicht zeigt zusätzlich einen LC-Eintrag mit Flankensteilheit, Frequenz und Status. WING liest `flt.lc`, `flt.lcf` und `flt.lcs` (6/12/18/24 dB/Okt); M32 liest aus dem Kanal-Preamp den dritten Wert als HPF-Schalter, den vierten als Flanke (12/18/24 dB/Okt) und den fünften als Frequenz. Zweifeldige AUX-Preamps und FX-Returns erhalten keinen erfundenen Low-Cut.

Die Gesamtlinie addiert die Filterwirkung eines aktiven Low-Cuts zur aktiven EQ-Kurve in dB. Bei ausgeschaltetem EQ und aktivem Low-Cut bleibt der Hochpass als aktive, durchgezogene Kurve sichtbar; die gespeicherte EQ-Einstellung ist dann nur eine gestrichelte Referenz. Ein ausgeschalteter Low-Cut verändert die aktive Gesamtlinie nicht. Seine gespeicherten Werte und die gestrichelte Einzelkurve bleiben in der Großansicht verfügbar. Ohne gespeicherte EQ-Bänder kann der Low-Cut allein dargestellt und geöffnet werden. Fehlende/ungültige Frequenz oder Flanke bei eingeschaltetem Low-Cut erzeugen einen Hinweis statt einer erfundenen Gesamtlinie; unbekannte Schaltzustände werden ausdrücklich gekennzeichnet.

Der Hochpass wird als Butterworth-Näherung bei 48 kHz aus Frequenz und Flankensteilheit berechnet. Das ist keine verifizierte Emulation des Hersteller-DSP. Der sichtbare Plotbereich bleibt ±18 dB; außerhalb verlaufende Kurven werden sauber abgeschnitten statt zu einer scheinbaren flachen Untergrenze verbogen. Formatreferenzen: [WING Low-Cut-Felder](https://cdn.mediavalet.com/aunsw/musictribe/M7u1XZvRGkWxJAVwCKE5BA/7qQ-l43rn0SEnqyb5ZcETg/Original/WING%20Remote%20Protocols_V3.0.6-30.pdf#page=47), [M32-Preamp-Feldfolge](https://github.com/phierceweb/x32scene/blob/main/docs/format.md#preamp-digital--not-the-head-amp).

## Yamaha DM7 und CL/QL

Die Endungen `.dm7f` und `.clf` werden als Pultfiles kategorisiert. Sie öffnen
sich über dieselbe geschützte Downloadroute und im selben Vorschaufenster wie
WING und M32, einschließlich lokaler Miniaturvorschau, Suche, Tabellenansicht
und Channel-Strips. Es werden keine Dateien an Konvertierungsdienste gesendet.

Die automatische Yamaha-Kachelvorschau liest nur die ersten sechs Kanalzeilen
des aktuellen Stands (ohne Szenenauswertung, EQ- oder Dynamikbänke). Auswertung
und vollständige Lesevorschau laufen in einem lokalen Modul-Web-Worker, damit
Dateiklicks und die Seite während des Ladens bedienbar bleiben. Schließen oder
Entfernen einer Datei beendet den zugehörigen Worker; automatische Kacheln haben
15 Sekunden, geöffnete Vorschauen 60 Sekunden Zeitlimit. Dateien verlassen die
Instanz dabei nicht. Beim Öffnen wird ausschließlich der aktuelle Stand vollständig ausgewertet; die
Szenenliste wird aus dem Containerindex aufgebaut. Weitere Szenen werden erst bei
Auswahl im selben Worker gelesen. Bereits geladene Szenen bleiben während der
geöffneten Vorschau im Speicher. Die Szenennamen stehen schon vor der Auswahl bereit: DM7 liest ausschließlich das
`SceneInfo`-Titelfeld der Szenencontainer, CL/QL die 16 Titelbytes der validierten
MEMAPI-Blöcke. DM7-Container werden dafür mit den vorhandenen Größenlimits
entpackt; Mixing-, EQ- und Dynamikdaten werden nicht ausgewertet. Fehlende,
unlesbare oder über dem Metadatenbudget liegende Namen behalten eine neutrale
Szenenbezeichnung. Eine beschädigte optionale Namensangabe blockiert die Startansicht nicht. Ein Fehler einer ungewählten Szene verhindert die aktuelle Ansicht
nicht. Wechsel während des Ladens übernehmen keine verspäteten Ergebnisse;
Die zuletzt erfolgreich angezeigte Yamaha-Szene wird pro Download/Dateiversion
lokal im Browser gemerkt. Der Speicher verwendet einen Hash der Downloadadresse
und die Szenenkennung: DM7-Bank plus Dateiname, QL-Szenen-ID bzw. Blockposition
bei nicht indizierten Dateien. Namen und Listenpositionen bestimmen die Auswahl
nicht. Beim Wiederöffnen liest der Worker direkt die gespeicherte Szene;
der aktuelle Stand wird nicht vorher zusätzlich ausgewertet. Fehlende oder
unlesbare gespeicherte Szenen fallen auf den ersten verfügbaren Stand zurück.
Abgebrochene/fehlgeschlagene Wechsel überschreiben die letzte erfolgreiche
Auswahl nicht. Der Speicher ist auf 128 Dateien begrenzt; gesperrter oder voller
Browserspeicher verhindert die Vorschau nicht. Andere Browser/Geräte haben ihren
eigenen Auswahlstand.

Die Szenenauswahl hat ein Suchfeld für Nummer und Name. Mehrere Wörter werden
kombiniert; Groß-/Kleinschreibung und Akzente werden ignoriert. Nummern lassen
sich auch mit Dezimalkomma oder führenden Nullen suchen. Tippen filtert nur die
Auswahl und lädt keine Szenendaten. Enter öffnet den ersten Treffer, Escape
löscht zunächst die Suche. Ohne Treffer bleibt die aktuelle Vorschau erhalten;
die native Auswahl bleibt auch auf dem Handy nutzbar.
DM7-Originalnummern werden aus `SceneList/Bank/Info` anhand des exakten Dateinamens
und der Bank UserA/UserB zugeordnet. Die gespeicherte Schreibweise einschließlich
Unterszenen (z. B. `14.50`) bleibt erhalten; die Auswahl wird je Bank numerisch
sortiert. Bei QL liefert der validierte Szenenindex die Originalnummer, auch bei
Nummernlücken. Ohne eindeutige Zuordnung steht ausdrücklich „Nummer unbekannt“;
eine laufende Position wird nicht als Szenennummer ausgegeben.
Schließen beendet den Worker und entfernt den Zwischenspeicher. Beim Öffnen erscheint ein Bootstrap-Fortschrittsbalken: Empfangene Bytes werden bei bekannter Dateilänge gemessen; sonst bleibt die Ladephase unbestimmt. Download-Prozentwerte beziehen sich nur auf den Download. Szenenliste/Metadaten,
Vorbereitung und Aufbau der Ansicht haben einen laufenden Balken ohne erfundene
Prozentwerte. Die Kanalauswertung meldet tatsächlich verarbeitete Kanäle als
`x von y` und Prozentwert dieser Phase. So erscheint 100 % nicht als vermeintlich
fertige Gesamtvorschau, während noch die Darstellung aufgebaut wird. Auch beim Nachladen einer Szene erscheint eine Ladeanzeige. Nach dem Aufbau der Vorschau verschwindet der Balken; Ladefehler ersetzen ihn durch einen In-App-Hinweis.

### Verlässlich dargestellter Umfang

- DM7: Kanalnummern, Namen, gespeicherte Farben, Kanal-On/Mute und
  Kanalpolarität, soweit die entsprechenden Felder vorhanden sind. Die
  ausgewählte Eingangs-Patchbank wird gelesen; bestätigte Quellbereiche erscheinen als Dante, OMNI IN, AES/EBU IN oder USB IN mit Portnummer. Unbekannte Kennungen bleiben als **Patch-Code** sichtbar. OMNI-Eingänge werden zusätzlich für die Zuordnung
  des lokalen Vorverstärkers ausgewertet.
- DM7: Eingänge, Mix-Busse, Matrizen, Stereo und DCAs entsprechend den im
  Dateischema deklarierten Arrays. Das ist der gespeicherte Parameterspeicher,
  keine automatische Bestimmung des physischen Pultmodells oder der Belegung.
- DM7: Aktueller Stand und eingebettete `.dm7s`-Szenen sind getrennt auswählbar.
  Szenentitel stammen aus `SceneInfo/Info/Title`. Die Auswahl verwendet die
  Originalnummern der Szenenliste einschließlich Bank und Unterszenen; fehlt eine
  eindeutige Zuordnung, wird die Nummer ausdrücklich als unbekannt bezeichnet. Journaldateien
  mit `.old` werden nicht als aktueller Stand interpretiert.
- CL/QL: Namen und Eingangsquellcodes aus dem bestätigten MEMAPI-Profil. Sichere
  Codebereiche werden als Dante oder Local bezeichnet; andere Codes bleiben
  sichtbar als **Quellcode**, ohne erfundene Portzuordnung. Jeder gefundene
  Kanalspeicherblock ist separat auswählbar. Seine gespeicherte Bezeichnung ist
  sichtbar. Ein gültiger Containerindex kennzeichnet den aktuellen Stand
  (0xfffe) und die Szenennummern; der aktuelle Stand wird zuerst geöffnet.
  Ohne bestätigten Index heißen die Einträge nur Speicherblock.
- CL/QL: 72 gespeicherte Mono- und 16 Stereo-Kanalslots. Diese gemeinsame
  Speicherstruktur ist nicht mit der physisch nutzbaren Kanalzahl eines QL1
  gleichzusetzen. Das konkrete Modell wird aus diesem Profil nicht sicher erkannt.

### DSP-Werte bei Yamaha DM7

DM7 liest Fader-Level als vorzeichenbehaftete 16-Bit-Werte in 0,01 dB
(`-32768` = −∞), `Input/Gain` als **digitalen** Gain in 0,01 dB und
Pan/Balance als vorzeichenbehaftete 8-Bit-Werte von L63 bis R63. Das Diagramm
normalisiert nur die Position; die Beschriftung behält den nativen Wertebereich.
Lokaler analoger Gain und 48V werden ausschließlich bei bestätigtem OMNI-Patch
(0x01401000 bis 0x0140101f) aus `Process/Omni/InputPort/HeadAmp` gelesen.
Dante-/Remote-Headamps werden nicht aus Kanalnummern hergeleitet.

Die EQ-Leseansicht zeigt alle gespeicherten Bänke mit Frequenz (0,1 Hz), Gain
(0,01 dB), Q (0,001), Shelf-Typ, Bypass und Attenuator. `Setup/InputChannel/ActorMode/On`
bestimmt, ob `PEQ/Select` (A/B) oder `ActorSelect` gilt. Ohne bestätigten Modus
wird keine wirksame Eingangsbank behauptet. Die Bankauswahl im Detailfenster
ändert ausschließlich die Leseansicht. Die Kurve für vollständige PRECISE-/LEGACY-
Bänke ist ausdrücklich eine allgemeine PEQ-Näherung bei 48 kHz, kein Yamaha-DSP-
Nachbau. Der gespeicherte EQ-Attenuator wird wie unten beschrieben ergänzt; andere EQ-Modelle zeigen
nur ihre Parameter. Schema-Typen, Breiten und Wertebereiche werden vor jeder
Umrechnung geprüft. Unbekannte oder ungültige Werte bleiben leer.

Der DM7-EQ-Attenuator (`PEQ/Bank/Attenuator/Gain`, vorzeichenbehaftetes i16,
0,01 dB) erscheint direkt am EQ im Channel Strip. Die Gesamtlinie der kleinen
und großen Vorschau addiert den gespeicherten Wert in dB zu den aktiven
EQ-Bändern und Low-/High-Cuts. Der separate Eingangspegel vor dem EQ bleibt
in der Vorschau auch bei ausgeschalteten EQ-Bändern berücksichtigt. Die
Großansicht zeigt zusätzlich eine gestrichelte horizontale ATT-Referenzlinie.
Bankwechsel verwenden den jeweiligen ATT-Wert; ohne bestätigte aktive Bank
bleiben die Werte ausschließlich in der gespeicherten Bankansicht sichtbar.
Unlesbare oder ungültige ATT-Werte werden als unbekannt behandelt und erzeugen
keine erfundene Gesamtlinie. Der Plot bleibt auf ±18 dB begrenzt und schneidet
außerhalb liegende Verläufe ab. CL/QL-Kurven bleiben von dieser Erweiterung unberührt.

Der kanalbezogene Low-Cut stammt aus `HPF[Bank]`: Status als boolesches Feld,
Frequenz als u32 in 0,1 Hz (20–2000 Hz), Flanke als u8 mit 6/12/18/24 dB/Okt.
Die Auswahl folgt derselben gespeicherten EQ-Bank einschließlich Actor-Modus.
Channel-Strips zeigen Status und Frequenz; die EQ-Detailansicht zeigt zusätzlich
die Flanke pro Bank. Kleine und große EQ-Kurven berücksichtigen einen aktiven
Low-Cut unabhängig vom EQ-Schalter als Butterworth-Näherung bei 48 kHz.
Ein ausgeschalteter Low-Cut verändert den aktiven Gesamtverlauf nicht und bleibt
in der Detailansicht als gespeicherte Referenz sichtbar. Fehlende oder ungültige
Filterdaten werden nicht durch Standardwerte ersetzt. Bei unbekannter aktiver
Bank bleiben die Filterwerte nur in der gespeicherten Bankansicht verfügbar.
Der kanalbezogene High-Cut wird analog aus `LPF[Bank]` gelesen (0,1 Hz,
20–20000 Hz; 6 oder 12 dB/Okt). Status und Frequenz stehen als `HC` im Strip,
die Flanke zusätzlich in der EQ-Großansicht. Aktive Low- und High-Cuts werden
in dB zum Gesamtverlauf addiert, auch bei ausgeschaltetem EQ. Der High-Cut
verwendet eine Butterworth-Tiefpassnäherung bei 48 kHz; ausgeschaltet bleibt er
als gestrichelte Referenz mit Frequenzmarkierung in der Großansicht sichtbar.
Unbekannte oder ungültige Filterwerte erzeugen keine erfundene aktive Kurve.
Port-HPF wird damit nicht zusätzlich simuliert.

DM7-Dynamik liest die gespeicherten DYN-Slots mit allen Bänken, Status, Modell,
Mix und Sidechain-Feldern. A/B- oder Actor-Auswahl folgt dem gespeicherten Setup;
ohne bestätigten Modus wird keine aktive Eingangsbank behauptet. Die anklickbare
Detailansicht zeigt die Bänke getrennt und verändert ausschließlich die Vorschau.
GATE, Legacy Comp (`PM Comp`) und Comp 260 (`Classic Comp`) erhalten statische
Kennlinien mit Threshold, Range bzw. Ratio, Knee, Out Gain und Mix. Attack,
Hold, Decay und Release werden mit den modellspezifischen Einheiten dargestellt:
Gate Hold/Decay und Legacy-Release aus Mikrosekunden; Comp-260-Attack aus
Mikrosekunden, Release aus Zehntelmillisekunden. Knee verwendet dieselbe ausdrücklich
angenäherte Darstellung wie die übrigen Pulte, keine VCM-Emulation. Andere Modelle
und unbestätigte Ratio-Codes bleiben ohne erfundene Kennlinie mit Rohwerten sichtbar.

CL/QL-Profil 7 liest die Eingangs-Fader als BE-u16 bei Offset 2586 (96 Slots)
mit der editorgeprüften stückweisen 0–1023-Skalierung und Kanal-On als Bitmaske
bei 2382. Lokaler Headamp-Gain (u8 minus 6 dB, ab 1377) und 48V (Maske ab 1373)
werden über den tatsächlichen Local-Patch zugeordnet. Dante und unbekannte
Quellen erhalten keinen erfundenen Gain. Die Werte sind gespeicherte Portwerte,
keine Aussage über aktuell angeschlossene Hardware.

CL/QL-Pan und EQ werden wie unten beschrieben gelesen. Digitaler Gain
sowie Yamaha-Low-Cut bleiben mangels vollständig bestätigter Zuordnung
ausgeblendet. Auch aus Standardnamen wird
kein Belegungsstatus abgeleitet. Unbekannte Anzeigen werden vollständig
weggelassen, ohne neutrale Ersatzkurven oder erfundene 0-dB-Werte.

### Pan und EQ bei CL/QL-Profil 7

`ql-dsp.mjs` liest ausschließlich die Mono- und Stereo-Eingangsslots des bereits
validierten MEMAPI-Profils 7. Alle Offsets beziehen sich auf den Blockanfang:

- Pan: i8 bei 2490 + Slot, L63 bis R63, Diagrammposition normalisiert auf ±100.
  Stereo-Eingänge tragen die neutrale Beschriftung „Pan/Balance“.
- EQ-On: Bitmaske bei 6920. Die vier Bandtabellen beginnen bei 7160 + 396 × Band:
  Q-Index i8 bei +Slot, Frequenzindex u8 bei +96 + Slot und Gain i16 BE in 0,1 dB
  bei +192 + 2 × Slot. Die Anzeige folgt den diskreten Yamaha-Frequenz- und
  Q-Stufen; es wird keine logarithmische Interpolation als gespeicherter Wert ausgegeben.
- LOW/HIGH-Typ: u8 bei 6932 bzw. 7028 + Slot (Bell, Shelf oder Filter).
- Modell: u8 bei 38284 + Slot (0 PRECISE, 1 AGGRESSIVE, 2 SMOOTH, 3 LEGACY).
  LEGACY-Typ I/II folgt der Maske bei 6908. Band-Bypass folgt den vier Masken
  bei 38572 + 12 × Band. PRECISE-Shelf-Q folgt den separaten Stufenindizes
  bei 38380 bzw. 38476 + Slot. LEGACY-Shelves haben keinen einstellbaren Q-Wert.

Die Channel Strips zeigen Pan und eine anklickbare EQ-Lesevorschau. Die Detailansicht
enthält die vier Bänder mit Frequenz, Gain, Q, Typ und Bypass; bei QL gibt es keine
zusätzliche Bankauswahl. PRECISE und LEGACY erhalten bei vollständig bestätigten
Bandwerten dieselbe allgemeine PEQ-Näherung wie DM7. LEGACY-Shelves verwenden eine
feste mathematische Shelf-Form; diese ist kein gespeicherter Q-Wert und erscheint
nicht als solcher in der Tabelle. Filter ohne bestätigte Flanke, unbekannte Modelle
und unzulässige Stufen liefern keine Ersatzkurve. AGGRESSIVE und SMOOTH zeigen
weiterhin ihre Parameter. ATT, HPF und LPF bleiben aus der Näherung ausgeschlossen.

Die Zuordnung wurde mit der Parametermetadatenstruktur und den numerischen
Anzeigetabellen des lokal installierten QL Editors 5.8.1 sowie gezielten Editor-
Testkopien abgeglichen. In die Tests gehen selbst konstruierte Speicherblöcke ein;
Editorbestandteile und private Showdateien werden nicht mitgeliefert.

### Gate und Kompressor bei CL/QL-Profil 7

DYN1 und DYN2 erscheinen als getrennte anklickbare Schaltflächen in nativer
Reihenfolge. Die Leseansicht zeigt Status, Modell, Threshold, Attack und je nach
Modell Range/Hold/Decay oder Ratio/Out Gain/Knee/Release. Sidechain-Quelle,
Filterstatus, Frequenz und Q stehen in einer eigenen Gruppe. Nicht bestätigte
Quell- und Filtertypzuordnungen bleiben als Code sichtbar; die gespeicherten
Rohfelder bleiben zusätzlich vollständig zugänglich. Andere Dynamikmodelle
werden mit Namen und Rohwerten angezeigt, ohne eine Ersatzkennlinie zu erzeugen.

`ql-dynamics.mjs` liest die InputDynamics1-Tabelle ab 3704; DYN2 liegt jeweils
1500 Bytes später. Masken enthalten ein Bit pro Slot, u8/i8-Tabellen einen Wert
pro Slot, i16-Tabellen zwei Bytes BE pro Slot:

| Feld DYN1 | Offset | Einheit |
| --- | --- | --- |
| On, Typ, AutoOn, LeftSideChain | 3704, 3716, 3812, 3824 | Maske, u8, Maske, Maske |
| Key In, Filter On/Typ/Frequenz/Q | 3836, 3932, 3944, 4040, 4136 | Code, Maske, Code, Frequenz-/Q-Stufe |
| Attack, Range, Hold, Decay | 4232, 4328, 4424, 4520 | u8 ms, i8 dB, Zeitindex, Zeitindex |
| Ratio, Gain, Knee, Threshold | 4616, 4712, 4808, 4904 | Ratio-Stufe, u8 0,1 dB, Index 0–5, i16 0,1 dB |

Die Ratio-Stufen reichen von 1:1 bis ∞:1. Gate-Range −70 repräsentiert die native
Stellung −∞; endliche Range wird negativ angezeigt und als positive Absenkung
in der Kennlinie verwendet. Die Kennlinie unterstützt GATE und COMPRESSOR,
auch COMPRESSOR im DYN1-Slot, einschließlich Limiter-Ratio ∞:1. Geschlossene
Gates mit Range −∞ werden am unteren Plotrand abgeschnitten, ohne ungültige
SVG-Koordinaten zu erzeugen. AutoOn ist nicht statisch verifiziert und unterdrückt
daher die Kennlinie. Ungültige Pflichtwerte erzeugen keine Standardwerte.

Zeitindizes werden mit den numerischen Anzeigestufen des QL Editors 5.8.1 für
44,1 und 48 kHz ausgewertet (`ql-dynamics-time.mjs`). Beide Referenzen stehen
explizit in der Detailansicht; die originale Clock-Zuordnung wird noch nicht
behauptet. Die Anzeige interpoliert keine exakten DSP-Zeiten aus gerundeten
Editorwerten. Attack ist direkt als Millisekundenwert gespeichert.

Die Kurven verwenden dieselbe idealisierte statische Darstellung wie WING/M32,
mit festem seriellen Signalweg (QL hat hier keinen Mix-Regler). Knee 0 ist hart;
Knee 1–5 folgt der oben erklärten, **nicht pultkalibrierten** Konvention von 4 dB
Übergangsbreite je Stufe. Zeitverhalten, Sidechain, Link und Live-Gain-Reduction
werden nicht simuliert. Die Originaldatei bleibt unverändert.

Die Speicherfelder wurden mit den Parametermetadaten des installierten Editors
und gezielten QL-Testkopien verglichen. Bedeutung und Bereiche der Regler:
[Yamaha QL Editor, Dynamics](https://data.yamaha.com/download/files/2106902#page=38)
und [QL-Dynamikparameter](https://data.yamaha.com/files/download/other_assets/5/392925/ql5_en_rm_a0.pdf).

### Format und Grenzen

`yamaha-scenes.mjs` enthält ausschließlich lesende Parser. MBDF-Dateien müssen
als DM7 gekennzeichnet sein. Die ProjectFile-Einträge enthalten komprimierte
Backup-/Scene-Container; die Dekomprimierung erfolgt mit `DecompressionStream` im
Browser. MMSXLIT führt seine Feldbeschreibung mit: COL0 enthält ab Byte 28 die
Längen der direkten PR-Beschreibungen und der untergeordneten COL-Beschreibungen,
anschließend Wertoffset, Elementgröße und Anzahl. PR-Felder mit Breite 0 sind
gepackte Bits; mehrbyteige Felder beginnen an Bytegrenzen. Die Beschreibungslängen,
Arraygrenzen, Datengrößen und eindeutigen Feldnamen werden geprüft.

Das unterstützte CLF-Profil hat den Headerwert 1 (LE), eine Headergröße von 40
(BE) und gerahmte MEMAPI-Blöcke mit 20 Headerbytes und exakt `0x9a1c` Datenbytes.
Die Namen liegen relativ zum Block bei `0x7238`, vier Bytes je Slot plus vier
weitere Bytes im zweiten Streifen 384 Bytes später. Die Quellcodes beginnen bei
`0x712b`. Es werden keine absoluten Dateioffsets verwendet. Abweichende Profile
werden abgewiesen, statt an vermuteten Positionen Werte zu lesen.

Grenzen: 8 MB Ausgangsdatei, 4 MB je entpacktem Block, 32 MB insgesamt,
128 Speicherstände, 10.000 Schemaknoten und 32 Verschachtelungsebenen. Fehlerhafte
oder nicht unterstützte Varianten zeigen einen Hinweis mit weiterhin verfügbarem
Originaldownload. Die Originaldatei wird nie verändert. Tests verwenden selbst
konstruierte Daten; private Pultdateien werden nicht veröffentlicht. Für einen
zusätzlichen lokalen Browsertest kann `YAMAHA_FILE_DIR` auf einen privaten Ordner
mit `.dm7f`-/`.clf`-Dateien gesetzt werden.

Formatvergleich: [dm3-tools MBDF-Beschreibung](https://github.com/nospi/dm3-tools/blob/main/src/dm3tools/mbdf.py)
und [Songbook CL/QL-Beobachtungen](https://github.com/stoatworks-labs/songbook/blob/main/src-tauri/crates/songbook-yamaha/src/clf.rs).
Die hier verwendeten DM7-Schemalängen und die relativen CLF-Blockpositionen wurden
an den lokal bereitgestellten Beispielen geprüft; ein DM3-Parser oder absolute
Offsets einer anderen CLF-Version werden nicht ungeprüft übernommen.

Ergänzende Wertreferenzen: [editorgeprüfte CL/QL- und DM7-Zuordnungen](https://github.com/michaelkeithlewis/show-file-skills/blob/main/yamaha/references/FORMAT.md)
und [DM7-Feldmap mit Nachweisstatus](https://github.com/michaelkeithlewis/show-file-skills/blob/main/yamaha/references/dm7-fields.md).
Die Implementierung ist unabhängig und ausschließlich lesend. Skalierungen wurden
zusätzlich gegen die lokal bereitgestellten Dateien und die Editoranzeige geprüft.


### Gespeicherte Szenenauswahl

Die zuletzt erfolgreich angezeigte Yamaha-Szene wird pro angemeldetem Benutzer
und unveränderlicher Dateiversion in der Instanzdatenbank gespeichert. Beim
nächsten Öffnen gilt sie auch auf einem anderen Gerät. Andere Benutzer und neue
Dateiversionen haben eine eigene Auswahl. Ein Öffnen allein überschreibt keine
auf einem anderen Gerät gespeicherte Wahl. Ist der Server nicht erreichbar,
bleibt die Vorschau mit einem Hinweis nutzbar; eine geräteübergreifende
Speicherung kann dann nicht zugesichert werden.

WING-SNAP/SNIP und M32/X32-SCN sind einzelne Speicherstände beziehungsweise
Ausschnitte. Sie öffnen direkt als Channel-Strips und zeigen den gespeicherten
Stand an. Sie enthalten keine zusätzliche Szenenliste wie eine Yamaha-Showdatei.
Mehrere separat hochgeladene Snapshots bleiben separate Dateivorschauen;
WING-Showarchive werden bislang nicht gelesen. M32-/X32-SHW-Showlisten werden wie nachfolgend beschrieben unterstützt.


### M32-/X32-Showlisten und Snippets

Native `.shw`-Dateien sind Textindizes mit `show`, `cue/NNN`, `scene/NNN`
und `snippet/NNN`. Die gleiche Endung wird auch von Wireless Workbench verwendet;
die Vorschau unterscheidet den M32-Versionskopf vom WWB-XML anhand des Inhalts.
Szenenplätze und Snippetplätze bleiben getrennt. Cue-Nummern, Namen,
Szenen-/Snippet-Verweise und der gespeicherte Skip-Status erscheinen in der
Showübersicht. Die durchsuchbare Auswahl enthält die originalen Speicherplätze.

Die Showliste zusammen mit ihren Begleitdateien `<Dateiname>.NNN.scn` und
`<Dateiname>.NNN.snp` unverändert in denselben Produktions- oder Unterjob-Bereich
hochladen. Es wird jeweils die neueste Version eines passenden Dokuments
verwendet. Mehrdeutige oder fehlende Begleitdateien ergeben einen Hinweis statt
einer geratenen Zuordnung. Dateien anderer Produktionen oder anderer Unterjobs
werden nicht zugeordnet. Es werden ausschließlich geschützte Downloadadressen
der eigenen Instanz aufgerufen, keine Dateipfade oder Netzadressen aus der Show.
ZIP-Archive werden nicht automatisch als M32-Showpakete entpackt.

Beim Öffnen wird zunächst nur die Showliste gelesen. Ein gespeicherter Stand
wird erst bei Auswahl geladen und in der offenen Vorschau zwischengespeichert.
Die zuletzt erfolgreich gewählte Szene oder das Snippet wird pro Benutzer und
Show-Dateiversion gespeichert und beim nächsten Öffnen direkt geladen. Fehlt
die Begleitdatei inzwischen, bleibt die Showübersicht erreichbar.

Snippets enthalten häufig nur einzelne OSC-Blätter (z. B. Kanal-Mute). Nur
unterstützte gespeicherte Werte werden als Channel-Strips angezeigt; fehlende
Fader-, Gain- und Quellenwerte bleiben unbekannt. Die Vorschau simuliert keine
Cue-Abfolge und keinen durch Scene-Safes oder Snippet-Scope beeinflussten
Pultzustand. Die Cue-Liste dokumentiert ihre Verweise, Szenen und Snippets werden
separat als gespeicherte Stände betrachtet.

Grenzen: 1 MB / 2500 Zeilen für die Showliste, höchstens 512 passende
Begleitdateien; pro Szenen-/Snippetdatei gelten die SCN-Grenzen. Rein lesend;
Originaldateien werden nicht geändert.

Formatprüfung anhand der öffentlich bereitgestellten
[X32-Show mit 16 Cues und Snippets](https://github.com/simoneves/X32/tree/master/examples/acc_2018)
und des [Show-/Szenen-/Snippet-Beispiels](https://github.com/phierceweb/x32scene/tree/main/tests/fixtures).
Ergänzende [SHW-Formatbeschreibung](https://github.com/phierceweb/x32scene/blob/main/docs/format.md).
Die heruntergeladenen Originale werden nur lokal geprüft und nicht mitgeliefert;
automatisierte Tests verwenden eigene synthetische Fixtures. Für WING-SHOW liegt
noch kein öffentliches, unabhängig prüfbares Mehrszenen-Beispiel vor.
