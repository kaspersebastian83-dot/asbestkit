# AsbestKit

Schulungstool zur Probenplanung für Asbest nach Brandereignissen und für Schadstoffkataster.

- **Vor Ort (Handy):** je Asbest-Einheit (Standardumfang) oder Haufwerk (LAGA PN 98, Staffel wie im LabelKit-Probenrechner) die Probenzahl bestimmen und beim Entnehmen mitzählen; Liste teilen oder kopieren. Als App installierbar und offline nutzbar, startet installiert direkt in „Vor Ort“.
- **Fallszenarien:** je Material entscheiden (beproben, ohne Probe einstufen, nicht beproben), Trefferwahrscheinlichkeit wählen, Probenzahl eintragen, Rückmeldung lesen.
- **Probenzahl-Rechner (Handy):** Stufe antippen, Einzel- und Mischproben ablesen, entnommene Proben mitzählen, als Einheit nach „Vor Ort“ übernehmen.
- **Gefährdungsbeurteilung:** Vorlage für die Probenahme an asbestverdächtigen Materialien. Büro-Grundvorlage vorausgefüllt, je Objekt ergänzen, drucken oder als PDF speichern. Der Entwurf bleibt nur im Browser.
- **Merkblatt:** Ablauf, Regeln für Mischproben, Quellen.

Eine einzelne Datei (`index.html`) ohne externe Abhängigkeiten, dazu `manifest.webmanifest`, `sw.js` und Icons für die Offline-App. Gespeichert wird nur im Browser: welche Fälle bearbeitet wurden (keine Ergebnisse je Person), die Vor-Ort-Liste und der Entwurf der Gefährdungsbeurteilung.

## Fachlicher Stand

In den Fallszenarien gilt als richtige Probenzahl der Standardumfang aus der GVSS-Tabelle (98 % → 2, 80 % → 4, 50 % → 8, 20 % → 13 Einzelproben, bis 1.000 m²). Der Rechner zeigt daneben das Rechenmodell 1 − (1 − p)ⁿ, ohne Rundung verglichen und mit mindestens zwei Einzelproben je Einheit.

Die Stufen 98, 80, 50 und 20 % und die Vergleichswerte stammen aus der GVSS-Expertenempfehlung (11/2025, nach VDI 6202 Blatt 3). Die Zuordnung der Stufen zu den Situationen in den Fällen und das Rechenmodell sind ein Büroansatz für die Schulung. Für Gutachten gilt der Volltext der VDI 6202 Blatt 3.

Die Fälle sind erfunden und enthalten keine Kundendaten.

## Versionen

- **1.10.0** (12.12.2026): Probenzahl-Rechner fürs Handy neu gebaut. Stufe antippen (vier große Kacheln), Einzel- und Mischproben stehen groß darunter. „Schon entnommen, alle negativ?“ zählt mit − und + und zeigt die Aussagesicherheit der bisherigen Proben und wie viele noch fehlen. „Als Einheit nach Vor Ort“ übernimmt Bauteil, Stufe und Zählerstand. Eigene Trefferwahrscheinlichkeit, Sicherheit je Probe und die Erklärung sind eingeklappt. Stufe und Zähler bleiben auf dem Gerät (`asbestkit-rechner-v1`).
- **1.9.1** (08.12.2026): Reiter in neuer Reihenfolge: Vor Ort, Probenzahl-Rechner, Checkliste, Gefährdungsbeurteilung, Merkblatt, Fallszenarien. Beim ersten Öffnen startet die App in „Vor Ort“, danach im zuletzt benutzten Reiter.
- **1.9.0** (08.12.2026): Probenehmer per Kürzel antippen. Die Kürzel lädt man einmal aus der Mitarbeiterliste der Projektzentrale (`_Spektron-Mitarbeiter.json` im Archivordner, nur aktive Personen, Kürzel wie am Ende der Projektordner) oder trägt sie von Hand ein. Sie bleiben nur auf dem Gerät (`asbestkit-kuerzel-v1`), im öffentlichen Code stehen keine Namen. Am Büro-PC wird „Ich bin …“ der Projektzentrale vorbelegt. Die Gefährdungsbeurteilung schlägt dieselben Kürzel vor. Handy-Durchsicht: Eingabefelder mit 16 px (iPhone zoomt beim Antippen nicht mehr hinein), Antippflächen mindestens 40 px, größere Haken in der Gefährdungsbeurteilung. Der Rechner meldet einen eigenen Wert außerhalb 1 bis 99. Der PN-98-Hinweis „Laborproben reduzierbar“ erscheint nur noch, wenn er wirklich weniger Laborproben nennt.
- **1.8.0** (08.12.2026): Protokoll fürs Handy, weniger tippen. Raum aus Geschoss und Raumart antippen oder „wie“ einen schon benutzten Raum der Liste übernehmen. Foto-Nr. mit Zahlentastatur und Vorschlag „nächste“. „Gleiches Material auch in“ und Bemerkung (unter Belag, mehrschichtig, verdeckt …) per Antippen, Freitext bleibt möglich. Im Kopf schlagen Labor, Probenehmer und Auftraggeber die zuletzt benutzten Werte vor, die auch „Liste leeren“ übersteht. „Sonstiges“ erscheint erst nach Antippen, Auftraggeber und Baujahr sind eingeklappt (optional, auch im Büro in LabelKit ergänzbar).
- **1.7.0** (08.12.2026): Probenahmeprotokoll für LabelKit. „Vor Ort“ hat Projekt-Nr. und Objekt getrennt und einen aufklappbaren Protokollkopf (Datum, Auftraggeber, Probenehmer, Labor, Anlass, Baujahr, Schutz, Entnahme, Verpackung, Lage, versiegelt – wie der LabelKit-Feldbogen „Materialprobe Asbest“). Jede Asbest-Einheit hat „Angaben fürs Protokoll“ (Raum, Bindung, Zustand, Foto-Nr., gleiches Material auch in, Bemerkung). „Probenahme an LabelKit“ teilt bzw. speichert `<Nr>_AsbestKit_Probenahme.json` (Format `asbestkit-probenahme`, Fassung 1); LabelKit übernimmt daraus Feldprotokoll und je Mischprobe eine Asbestprobe. Die Vor-Ort-Liste merkt sich ihr Objekt und fragt beim Wechsel „Liste leeren“ oder „nur umbenannt“. „Liste leeren“ behält Probenehmer, Labor, Schutz, Entnahme und Verpackung.
- **1.6.1** (08.12.2026): Häkchen der Checkliste gehören zum Objekt aus „Vor Ort“. Steht dort ein anderes Objekt, fragt die Checkliste „neu beginnen“ oder „Häkchen behalten“ und übernimmt bis dahin nichts nach „Vor Ort“. „Liste leeren“ leert auch die Checkliste.
- **1.6.0** (08.12.2026): neuer Reiter „Checkliste“: typische Asbest-Fundstellen je Gebäudetyp (Wohngebäude, Industrie, Krankenhaus/öffentliche Einrichtung) zum Abhaken (Probe, kein Verdacht, nicht vorhanden), druckbar, Fundstellen mit „Probe“ lassen sich als Asbest-Einheiten nach „Vor Ort“ übernehmen.
- **1.5.0** (08.12.2026): Vor Ort fürs Handy überarbeitet: Ergebnis als zwei Kacheln (Einzelproben, Mischproben), Zähler − Stand +, „Entfernen“ oben in der Karte, PN-98-Eingabe in sauberen Zeilen, Grundlage einklappbar, Kopf mit Reitern bleibt beim Scrollen oben und respektiert die iPhone-Statusleiste.
- **1.4.0** (08.12.2026): Reiter „Vor Ort“ fürs Handy (Asbest-Einheiten und Haufwerke nach PN 98 mit Zähler), installierbare Offline-App, Start im zuletzt benutzten Reiter.
- **1.3.0** (08.12.2026): neuer Reiter „Gefährdungsbeurteilung“ (Vorlage Probenahme, druckbar), Hinweis im Merkblatt.
- **1.2.0** (08.12.2026): Probenzahl-Rechner erklärend neu gegliedert: Material als Karte mit Beispielen wählen, Ergebnis in Worten (Proben, Mischproben, wie oft Asbest übersehen würde), Balken je Probenzahl, Prüfung bereits genommener Proben, Rechenweg zum Aufklappen.
- **1.1.0** (08.12.2026): Fälle werten nach Standardumfang, Rechner ohne Rundungsfehler und mit Mindestzahl 2, feste Punktzahl je Fall, Sonderprobe als eigene Auswahl, sichtbarer Tastaturfokus und Pfeiltasten in den Reitern, Speicherschlüssel `asbestkit-v1` (alter Stand wird übernommen).
- **1.0.0**: erste Fassung.
