// AsbestKit 1.24.0 – Probenliste (Excel und „Liste teilen“): eine Zeile je Einheit mit vollständiger Probenbezeichnung, ohne Einzelproben;
// mit Laborproben von Hand samt Spalte „Laborprobe“ und den Laborproben am Ende.
// node tests/vorort-probenliste-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const V0 = {projekt: '99.9003 Musterweg 3', e: [
  {id: 1, typ: 'a', name: 'Wandputz', p: 50, k: 0, raum: 'EG Flur', bindung: 'fest gebunden', zustand: ['intakt'], matrix: 'Putze / Spachtelmassen', foto: '7', bem: 'Teilfläche; "hinten"'},
  {id: 2, typ: 'a', name: '', matrix: 'Fußbodenplatten (Flexplatten)', p: 98, k: 2, km: [2], raum: '1. OG Bad', bindung: 'fest gebunden', zustand: ['beschädigt', 'verdeckt']},
  {id: 3, typ: 'a', name: 'ohne Stufe', raum: 'KG', bindung: '', zustand: [], foto: '12'},
  {id: 4, typ: 'p', name: 'Haufwerk Hof', vol: '50 m³', k: 4, km: [1, 3]}],
  n: 4, listeObjekt: '99.9003 Musterweg 3',
  kopf: {nr: '99.9003', objekt: 'Musterweg 3', datum: '2026-12-16', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
    baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []}};
const kopfAuf = async p => { const k = p.locator('#vokopfknopf[aria-expanded=false]'); if (await k.isVisible()) await k.click(); };   // 1.32.0: Projekt ist zugeklappt, sobald Proben da sind
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = require('./tempo.cjs')(await playwright[name].launch());
  try {
    const ctx = await browser.newContext({acceptDownloads: true, viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(v => { if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', v); } }, JSON.stringify(V0));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const knopf = page.locator('#voprobenliste');
    assert.equal(await knopf.isVisible(), true);
    assert.ok((await knopf.boundingBox()).height >= 40, 'Knopf groß genug');
    const vorher = await page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1'));

    // 1) ohne Teilen-Menü: Download der CSV
    const warten = page.waitForEvent('download', {timeout: 10000}); await knopf.click(); const dl = await warten;
    assert.match(dl.suggestedFilename(), /^99\.9003_AsbestKit_Probenliste_\d{4}-\d{2}-\d{2}\.csv$/);
    const roh = fs.readFileSync(await dl.path());
    assert.deepEqual([...roh.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 mit BOM für Excel');
    const zeilen = roh.toString('utf8').slice(1).split('\r\n').filter(Boolean);
    assert.equal(zeilen[0], 'Einheit;Probenbezeichnung;Zustand;Matrix (Labor);Probenahmedatum;Foto;Bemerkung');
    const z = zeilen.slice(1);
    // eine Zeile je Einheit mit Stufe (Einheit 3 ohne Stufe fehlt), Nummer wie in der Liste
    assert.deepEqual(z.map(l => l.split(';')[0]), ['Einheit 1', 'Einheit 2']);
    assert.equal(z[0], 'Einheit 1;EG Flur, Wandputz, fest gebunden;intakt;Putze / Spachtelmassen;16.12.2026;7;"Teilfläche; ""hinten"""');
    // ohne Text steht der Kurzname der Matrix in der Bezeichnung (wie auf dem Etikett)
    assert.match(z[1], /^Einheit 2;1\. OG Bad, [^;]+, fest gebunden;beschädigt, verdeckt;Fußbodenplatten \(Flexplatten\);16\.12\.2026;;$/);
    const alles = zeilen.join('\n');
    assert.doesNotMatch(alles, /Mischprobe|MP \d|ohne Stufe|Haufwerk|Rückstellung/);
    // Export ändert nichts an der Liste und zählt nicht als Übergabe
    assert.equal(await page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1')), vorher);
    await page.waitForFunction(() => /Probenliste gespeichert/.test(document.getElementById('voprobenliste').textContent));

    // 2) mit Teilen-Menü (Handy): eine CSV-Datei wird geteilt
    await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(async f => ({name: f.name, type: f.type, text: await f.text()}))); }; });
    await knopf.click();
    await page.waitForFunction(() => window.__geteilt);
    const g = await page.evaluate(() => window.__geteilt);
    assert.equal(g.length, 1); assert.equal(g[0].type, 'text/csv'); assert.match(g[0].name, /_Probenliste_.*\.csv$/);
    assert.match(g[0].text, /Einheit 2;/); assert.doesNotMatch(g[0].text, /Mischprobe/);

    // 2b) Teilen schlägt fehl (nicht „Abbrechen“): Datei wird gespeichert statt still nichts zu tun
    await page.waitForTimeout(2700);
    await page.evaluate(() => { navigator.share = async () => { throw new DOMException('nein', 'NotAllowedError'); }; });
    const w2 = page.waitForEvent('download', {timeout: 10000}); await knopf.click(); await w2;
    assert.match(await page.textContent('#vofotohinweis'), /Teilen ging in diesem Browser nicht \(NotAllowedError\).*Safari/);
    // 2c) Abbrechen im Teilen-Menü: nichts speichern
    await page.waitForTimeout(2700);
    await page.evaluate(() => { navigator.share = async () => { throw new DOMException('weg', 'AbortError'); }; });
    let dlAbbruch = false; const merkA = () => { dlAbbruch = true; }; page.on('download', merkA);
    await knopf.click(); await page.waitForTimeout(600); assert.equal(dlAbbruch, false); page.off('download', merkA);
    await page.evaluate(() => { navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(async f => ({name: f.name, type: f.type, text: await f.text()}))); }; });

    // 2d) „Liste teilen / kopieren“: dieselbe Probenliste als Text (Tabulator), ohne Mischproben
    await page.evaluate(() => { navigator.share = async d => { window.__text = d.text; }; });
    await page.locator('#voteilen').click();
    await page.waitForFunction(() => window.__text);
    const tx = (await page.evaluate(() => window.__text)).split('\n');
    assert.equal(tx[0], 'Probenliste 99.9003 Musterweg 3 (16.12.2026)');
    assert.equal(tx[1], 'Einheit\tProbenbezeichnung\tZustand\tMatrix (Labor)\tProbenahmedatum\tFoto\tBemerkung');
    assert.equal(tx.length, 4);
    assert.equal(tx[2], 'Einheit 1\tEG Flur, Wandputz, fest gebunden\tintakt\tPutze / Spachtelmassen\t16.12.2026\t7\tTeilfläche; "hinten"');
    assert.match(tx[3], /^Einheit 2\t1\. OG Bad, /);
    assert.doesNotMatch(tx.join('\n'), /Mischprobe|MP \d|Einzelproben|ohne Stufe|Haufwerk/);
    await page.evaluate(() => { navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(async f => ({name: f.name, type: f.type, text: await f.text()}))); }; });

    // 2e) Chrome am iPhone (CriOS, 1.22.0): Liste als Text in die Zwischenablage und ins Feld, kein Tab, kein Teilen, kein Download
    await page.waitForTimeout(2700);
    await page.evaluate(() => { window.__geteilt = null; window.__offen = null; window.__kopiert = null; Object.defineProperty(navigator, 'userAgent', {get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/131.0 Mobile/15E148 Safari/604.1', configurable: true}); window.open = u => { window.__offen = u; return {}; };
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => { window.__kopiert = t; }}, configurable: true}); });
    let dlC = false; const merkC = () => { dlC = true; }; page.on('download', merkC);
    await knopf.click();
    await page.waitForFunction(() => window.__kopiert);
    assert.equal(await page.evaluate(() => window.__offen), null); assert.equal(await page.evaluate(() => window.__geteilt), null);
    const kop = await page.evaluate(() => window.__kopiert);
    assert.match(kop, /^Probenliste 99\.9003 Musterweg 3/); assert.match(kop, /\nEinheit 1\tEG Flur, Wandputz, fest gebunden\t/);
    assert.equal(await page.inputValue('#vouetext'), kop); assert.equal(await page.isVisible('#vouetext'), true);
    assert.match(await page.textContent('#vofotohinweis'), /Chrome am iPhone.*kopiert/);
    assert.match(await knopf.textContent(), /Liste kopiert/);
    await page.waitForTimeout(400); assert.equal(dlC, false); page.off('download', merkC);
    await page.evaluate(() => { delete navigator.userAgent; });

    // 2f) ZIP-Sicherung: Liste.txt = Probenliste, Einheiten ohne Stufe und Haufwerke PN 98 in eigener Datei (Codex #27)
    await page.waitForTimeout(2700);
    const wz = page.waitForEvent('download', {timeout: 15000}); await page.locator('#vosichern').click(); const dz = await wz;
    const zp = require('node:child_process').execFileSync('python3', ['-I', '-c', `
import zipfile,sys,json
z=zipfile.ZipFile(sys.argv[1]);n=z.namelist()
print(json.dumps({"n":n,"liste":z.read(n[1]).decode(),"hw":z.read(n[3]).decode() if len(n)>3 else ""}))`, await dz.path()]).toString();
    const zj = JSON.parse(zp);
    assert.deepEqual(zj.n, ['99.9003_AsbestKit_Probenahme.json', '99.9003_AsbestKit_Liste.txt', '99.9003_AsbestKit_Probenliste.csv', '99.9003_AsbestKit_Weitere_Eintraege.txt']);
    assert.match(zj.liste, /^Probenliste /); assert.doesNotMatch(zj.liste, /Mischprobe|Haufwerk/);
    assert.match(zj.hw, /Haufwerk Hof: PN 98, 50 m³ → \d+ Einzelproben, \d+ Mischproben\/Laborproben, entnommen 4\/\d+ \(MP 1: 1\/\d+, MP 2: 3\/\d+/); assert.match(zj.hw, /Einheit 3: KG, ohne Stufe, Foto 12 – Asbest, Stufe offen \(Fotos: …_E3_Foto_…\)/);

    // 3) Objektwechsel offen: keine Probenliste unter fremder Projekt-Nr.
    await page.evaluate(() => { window.__geteilt = null; });
    await kopfAuf(page); await page.fill('#voobjekt', 'Anderer Weg 9'); await page.locator('#voobjekt').dispatchEvent('change');
    await page.waitForTimeout(2700);
    await knopf.click(); assert.match(await knopf.textContent(), /Erst Objekt klären/);
    await page.waitForTimeout(300); assert.equal(await page.evaluate(() => window.__geteilt), null);
    // 3b) 1.22.1: die Frage steht jetzt bei den Knöpfen (sichtbar im Bild, kein Sprung nach ganz oben), Antwort dort gibt den Export frei
    const f2 = page.locator('#vofremd2');
    assert.equal(await f2.isVisible(), true); assert.match(await f2.textContent(), /Noch nichts geteilt oder gespeichert\..*99\.9003 Musterweg 3.*99\.9003 Anderer Weg 9/);
    const bb = await f2.boundingBox(); assert.ok(bb.y >= 0 && bb.y + bb.height <= 844, 'Frage im sichtbaren Bereich');
    assert.ok(await page.evaluate(() => window.scrollY) > 200, 'nicht nach ganz oben gesprungen');
    // „Gleiches Objekt“ ist der hervorgehobene Knopf; „Anderes Objekt“ löscht seit 1.26.0 nichts mehr (tests/vorort-projekte-browser.cjs)
    assert.equal(await f2.locator('button.btn:not(.ghost)').getAttribute('data-fo'), 'gleich');
    assert.match(await f2.locator('button[data-fo="neu"]').textContent(), /Anderes Objekt: eigene Liste/);
    assert.match(await f2.textContent(), /bleibt die bisherige Liste mit Fotos/);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')).e.length), 4);
    await f2.locator('button[data-fo="gleich"]').click();
    assert.equal(await f2.isVisible(), false); assert.equal(await page.locator('#vofremd').isVisible(), false);
    await knopf.click(); await page.waitForFunction(() => window.__geteilt);
    assert.match((await page.evaluate(() => window.__geteilt))[0].text, /Einheit 1;/);
    await page.evaluate(() => { const v = JSON.parse(localStorage.getItem('asbestkit-vorort-v1')); window.__lo = v.listeObjekt; });
    assert.equal(await page.evaluate(() => window.__lo), '99.9003 Anderer Weg 9');

    // 4) Übergabedatei an LabelKit unverändert (Fassung 1, Einheiten mit Stufe, Mischproben-Angaben bleiben dort)
    await kopfAuf(page); await page.fill('#voobjekt', 'Musterweg 3'); await page.locator('#voobjekt').dispatchEvent('change');
    await page.locator('#vofremd button[data-fo="gleich"]').click();   // zurück umbenannt (3b hat die Liste dem anderen Namen zugeordnet); das Tippen verlässt dabei das Objekt-Feld und darf nicht verloren gehen
    await page.waitForTimeout(2700);
    await page.evaluate(() => { window.__geteilt = null; });
    await page.locator('#volabelkit').click();
    await page.waitForFunction(() => window.__geteilt);
    const d = JSON.parse((await page.evaluate(() => window.__geteilt))[0].text);
    assert.equal(d.format, 'asbestkit-probenahme'); assert.equal(d.fassung, 1);
    assert.deepEqual(d.einheiten.map(e => [e.id, e.einzelproben, e.mischproben]), [[1, 8, 2], [2, 2, 1]]);

    // 5) leere Liste
    const leeren = page.locator('#voleeren'); await leeren.click(); await leeren.click();
    await page.waitForTimeout(300);
    if (await knopf.isVisible()) { await knopf.click(); assert.match(await knopf.textContent(), /Keine Asbest-Einheit mit Stufe/); }
    assert.deepEqual(errors, []);

    // 6) PC (Maus, kein Touch): auch wenn der Browser Teilen kann (Chrome/Edge unter Windows), wird gespeichert
    const pc = await browser.newContext({acceptDownloads: true, viewport: {width: 1280, height: 900}, deviceScaleFactor: 1});
    await pc.addInitScript(v => { localStorage.setItem('asbestkit-vorort-v1', v); navigator.canShare = () => true; navigator.share = async () => { window.__pcGeteilt = true; }; }, JSON.stringify(V0));
    const pp = await pc.newPage(); pp.on('pageerror', e => errors.push(e.message));
    await pp.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const w3 = pp.waitForEvent('download', {timeout: 10000}); await pp.locator('#voprobenliste').click(); const d3 = await w3;
    assert.match(d3.suggestedFilename(), /_Probenliste_.*\.csv$/); assert.equal(await pp.evaluate(() => window.__pcGeteilt), undefined);
    await pc.close();

    // 7) 1.24.0 (Wunsch Dr. S 16.12.2026): Laborproben von Hand stehen in allen Probenlisten – Spalte „Laborprobe“ je Einheit und
    //    am Ende je Laborprobe eine Zeile. Ohne Laborproben (oben) bleibt die Liste, wie sie war.
    const mitLp = async (lp, aendern) => {
      const v = JSON.parse(JSON.stringify(V0));
      v.e.push({id: 5, typ: 'a', name: 'Deckenputz', p: 50, k: 0, raum: 'EG Küche', bindung: 'fest gebunden', zustand: ['intakt'], matrix: 'Putze / Spachtelmassen'},
        {id: 6, typ: 'a', name: 'Wandputz', p: 50, k: 0, raum: 'EG Flur', bindung: 'schwach gebunden', zustand: ['beschädigt'], matrix: 'Putze / Spachtelmassen'});
      v.n = 6; v.lp = lp; if (aendern) aendern(v);
      const c = await browser.newContext({acceptDownloads: true, viewport: {width: 1280, height: 900}, deviceScaleFactor: 1});
      await c.addInitScript(w => { localStorage.setItem('asbestkit-vorort-v1', w); navigator.share = async d => { window.__text = d.text; }; }, JSON.stringify(v));
      const q = await c.newPage(); q.on('pageerror', e => errors.push(e.message));
      await q.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
      const w = q.waitForEvent('download', {timeout: 10000}); await q.locator('#voprobenliste').click();
      const csv = fs.readFileSync(await (await w).path()).toString('utf8').slice(1).split('\r\n').filter(Boolean);
      await q.locator('#voteilen').click(); await q.waitForFunction(() => window.__text);
      return {c, q, csv, text: await q.evaluate(() => window.__text)};
    };
    // Einheit 3 hat keine Stufe: Sie steht nicht in der Liste, ihre Laborprobe zählt nicht. Nummern wie in der Liste (Einheit 4, 5 = ids 5, 6).
    const l1 = await mitLp([{aus: [1, 5, 6]}, {aus: [2]}, {aus: [3]}]);
    assert.equal(l1.csv[0], 'Einheit;Laborprobe;Probenbezeichnung;Zustand;Matrix (Labor);Probenahmedatum;Foto;Bemerkung');
    assert.deepEqual(l1.csv.slice(1).map(l => l.split(';').slice(0, 2)), [['Einheit 1', 'Laborprobe 1'], ['Einheit 2', 'Laborprobe 2'], ['Einheit 4', 'Laborprobe 1'], ['Einheit 5', 'Laborprobe 1'], ['Laborprobe 1', ''], ['Laborprobe 2', '']]);
    // kurze Bezeichnung (Dr. S: „Mischprobe aus Einheiten reicht“), Zustand nur, wenn bei allen gleich; keine Einzelproben, keine Anzahlen
    assert.equal(l1.csv[5], 'Laborprobe 1;;Mischprobe aus Einheiten 1, 4, 5;;Putze / Spachtelmassen;16.12.2026;;');
    assert.match(l1.csv[6], /^Laborprobe 2;;Mischprobe aus Einheit 2;beschädigt, verdeckt;Fußbodenplatten \(Flexplatten\);16\.12\.2026;;$/);
    assert.doesNotMatch(l1.csv.join('\n'), /Einzelprobe|MP \d|ohne Stufe|Haufwerk/);
    // „Liste teilen / kopieren“ und die ZIP-Sicherung nehmen dieselben Zeilen
    const tx2 = l1.text.split('\n');
    assert.equal(tx2[1], 'Einheit\tLaborprobe\tProbenbezeichnung\tZustand\tMatrix (Labor)\tProbenahmedatum\tFoto\tBemerkung');
    assert.equal(tx2.length, 8); assert.match(tx2[2], /^Einheit 1\tLaborprobe 1\tEG Flur, Wandputz, fest gebunden\t/); assert.match(tx2[6], /^Laborprobe 1\t\tMischprobe aus Einheiten 1, 4, 5\t/);
    const wz2 = l1.q.waitForEvent('download', {timeout: 15000}); await l1.q.locator('#vosichern').click(); const dz2 = await wz2;
    const zj2 = JSON.parse(require('node:child_process').execFileSync('python3', ['-I', '-c', `
import zipfile,sys,json
z=zipfile.ZipFile(sys.argv[1]);n=z.namelist()
print(json.dumps({"liste":z.read(n[1]).decode(),"csv":z.read(n[2]).decode()}))`, await dz2.path()]).toString());
    assert.equal(zj2.liste, l1.text); assert.match(zj2.csv, /\r\nLaborprobe 2;;Mischprobe aus Einheit 2;/);
    await l1.c.close();
    // Einheit ohne Laborprobe: leere Zelle. Gleicher Zustand steht an der Laborprobe.
    const l2 = await mitLp([{aus: [1, 5]}]);
    assert.deepEqual(l2.csv.slice(1).map(l => l.split(';').slice(0, 2)), [['Einheit 1', 'Laborprobe 1'], ['Einheit 2', ''], ['Einheit 4', 'Laborprobe 1'], ['Einheit 5', ''], ['Laborprobe 1', '']]);
    assert.match(l2.csv[5], /^Laborprobe 1;;Mischprobe aus Einheiten 1, 4;intakt;/);
    await l2.c.close();
    // Codex #31: gleicher Zustand in anderer Reihenfolge angetippt zählt als gleich
    const l2b = await mitLp([{aus: [1, 5]}], v => { v.e[0].zustand = ['intakt', 'verdeckt']; v.e[4].zustand = ['verdeckt', 'intakt']; });
    assert.match(l2b.csv[5], /^Laborprobe 1;;Mischprobe aus Einheiten 1, 4;intakt, verdeckt;/);
    await l2b.c.close();
    // 1.29.4: Foto-Nr. „3-5“ wird in Excel kein Datum, „- …“ keine Formel; Einheit ohne Namen heißt wie in der Liste, auch nach dem Löschen
    const l4 = await mitLp([], v => { v.e[0].foto = '3-5'; v.e[0].bem = '- feucht'; v.e[0].id = 9; v.e[0].name = ''; v.e[0].matrix = ''; });
    assert.match(l4.csv[1], /^Einheit 1;EG Flur, Asbest-Einheit 1, fest gebunden;.*;3–5;'- feucht$/);
    await l4.c.close();
    // keine Laborprobe: Liste ohne die Spalte
    const l3 = await mitLp([]);
    assert.equal(l3.csv[0], 'Einheit;Probenbezeichnung;Zustand;Matrix (Labor);Probenahmedatum;Foto;Bemerkung'); assert.equal(l3.csv.length, 5);
    await l3.c.close();
    assert.deepEqual(errors, []);
    console.log(`ok – Probenliste (${name})`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
