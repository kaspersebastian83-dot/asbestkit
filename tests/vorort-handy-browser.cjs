// AsbestKit 1.12.0 – „Vor Ort“ im LabelKit-Aussehen am Handy: Liste, Mitzählen, Bearbeiten-Karte, Übergabedatei unverändert.
// node tests/vorort-handy-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const shots = process.env.SHOTS || '';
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
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: name !== 'firefox', deviceScaleFactor: 1, acceptDownloads: true});
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const V = () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    // leer: Fußleiste weg, Leer-Hinweis da, Schritt 1 aktiv
    assert.equal(await page.locator('#vofuss').isVisible(), false);
    assert.equal(await page.locator('#voleer').isVisible(), true);
    assert.equal(await page.locator('#voschritte [data-schritt="1"]').getAttribute('aria-current'), 'step');
    // 1.16.1: Zahlentastatur hat nur das Komma → wird zum Punkt, Cursor bleibt
    await page.locator('#vonr').click(); await page.keyboard.type('99,90'); await page.keyboard.type('02');
    assert.equal(await page.inputValue('#vonr'), '99.9002');
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1'))).kopf.nr, '99.9002');
    await page.fill('#vonr', '99.9002'); await page.fill('#voobjekt', 'Musterweg 1'); await page.locator('#voobjekt').dispatchEvent('change');
    assert.equal(await page.locator('#bandobjekt').textContent(), '99.9002 Musterweg 1');
    // + Einheit öffnet die Karte
    await page.getByRole('button', {name: '+ Einheit', exact: true}).click();
    const blatt = page.locator('#voblatt');
    assert.equal(await blatt.isVisible(), true);
    assert.equal(await page.locator('#voblatt-t').textContent(), 'Einheit 1 bearbeiten');
    assert.match(await page.locator('#voblatt-st').textContent(), /Stufe fehlt/);
    await blatt.locator('[data-ugs="raum"][data-w="EG"]').click();
    await blatt.locator('[data-urm="raum"][data-w="Flur"]').click();
    await blatt.locator('input[data-f="name"]').fill('Wandputz');
    assert.match(await page.locator('#voblatt-u').textContent(), /Wandputz/);
    await blatt.locator('[data-p="80"]').click();
    await blatt.locator('[data-uk="bindung"][data-o="fest gebunden"]').click();
    assert.match(await page.locator('#voblatt-st').textContent(), /Fast fertig – Zustand und Matrix fehlen/);
    await blatt.locator('[data-uk="zustand"][data-o="brandbeaufschlagt"]').click();
    assert.match(await page.locator('#voblatt-st').textContent(), /Fast fertig – Matrix fehlt/);
    // 1.18.0/1.20.0: Matrix-Vorschlag aus dem Text, nur angeboten; ohne Chip fehlt die Matrix
    assert.equal(await blatt.locator('[data-umx].vorschlag').getAttribute('data-umx'), 'Putze / Spachtelmassen');
    assert.equal(await blatt.locator('[data-mxgew]').count(), 0, 'nie vorgewählt');
    // 1.20.0: Vorschlag groß mit „✓ Übernehmen“, übrige Matrizes eingeklappt; nach der Wahl eine Zeile mit „ändern“
    assert.match(await blatt.locator('.mx-vor').textContent(), /Vorschlag aus „Wandputz“Putz \/ Spachtel✓ Übernehmen/);
    assert.equal(await blatt.locator('[data-mxchips] .chips').count(), 0, 'Rest eingeklappt');
    await blatt.locator('[data-umx].vorschlag').click();
    assert.match(await blatt.locator('[data-mxgew]').textContent(), /✓Putz \/ SpachtelPutze \/ Spachtelmassenändern/);
    assert.equal(await blatt.locator('[data-mxchips] [data-umx]').count(), 0, 'nach der Wahl nur eine Zeile');
    assert.match(await page.locator('#voblatt-st').textContent(), /Vollständig/);
    await blatt.locator('.zaehler [data-akt="plus"]').click();
    if (shots) await page.screenshot({path: path.join(shots, `karte-${name}.png`)});
    // Fertig schließt, Liste zeigt die Zeile grün
    await blatt.getByRole('button', {name: '✓ Fertig'}).click();
    assert.equal(await blatt.isVisible(), false);
    const z1 = page.locator('.vz').first();
    assert.match(await z1.getAttribute('class'), /s-g/);
    assert.match(await z1.textContent(), /Einheit 1 · Wandputz/);
    assert.match(await z1.textContent(), /EG Flur · 80 % · fest · brandbeaufschlagt · Putz\s\/ Spachtel/);
    assert.match(await z1.textContent(), /1\/4/);
    // Mitzählen direkt in der Liste
    await z1.locator('.vz-plus').click(); await z1.locator('.vz-plus').click(); await z1.locator('.vz-plus').click();
    assert.match(await page.locator('.vz').first().textContent(), /✓ 4\/4/);
    // zweite Einheit im selben Raum, offen lassen → gelbe Pille
    await page.getByRole('button', {name: /gleicher Raum/}).click();
    assert.equal(await blatt.locator('input[data-f="raum"]').inputValue(), 'EG Flur');
    await blatt.locator('input[data-f="name"]').fill('Fliesenkleber');
    await blatt.locator('[data-p="50"]').click();
    // Zurück springt zu Einheit 1, Weiter wieder zu 2
    await blatt.getByRole('button', {name: '← Zurück'}).click();
    assert.equal(await page.locator('#voblatt-t').textContent(), 'Einheit 1 bearbeiten');
    await blatt.getByRole('button', {name: 'Weiter →'}).click();
    assert.equal(await page.locator('#voblatt-t').textContent(), 'Einheit 2 bearbeiten');
    // Zurück-Taste des Handys (Verlauf) schließt die Karte
    await page.goBack();
    await page.waitForFunction(() => document.getElementById('voblatt').hidden);
    assert.equal(await page.locator('#tab-vorort').isVisible(), true, 'bleibt in Vor Ort');
    assert.equal(await page.locator('#vooffen').textContent(), '1 offen →');
    assert.match(await page.locator('.vo-kachel[data-art="a"]').textContent(), /2\s*1 offen/);
    assert.match(await page.locator('.vz').nth(1).textContent(), /Bindung, Zustand und Matrix fehlen/);
    assert.match(await page.locator('.vz').nth(1).textContent(), /0\/8/);
    if (shots) await page.screenshot({path: path.join(shots, `liste-${name}.png`)});
    // 1.13.0 Zähler je Mischprobe: 8 Einzelproben → 2 Beutel à 4; „+“ in der Liste füllt den nächsten offenen Beutel
    const z2 = () => page.locator('.vz').nth(1);
    for (let i = 0; i < 5; i++) await z2().locator('.vz-plus').click();
    assert.match(await z2().locator('.vz-zahl').textContent(), /^5\/8✓ · 1\/4$/);
    await z2().locator('.vz-auf').click();
    assert.match(await blatt.locator('.vo-verpack').textContent(), /Jede Einzelprobe einzeln verpacken\. Gemischt wird im Labor/);
    assert.equal(await page.locator('#voverpack').isVisible(), true);
    const zb = blatt.locator('.zaehler.zb');
    assert.equal(await zb.count(), 2);
    assert.match(await zb.nth(0).textContent(), /Mischprobe 1✓ 4 von 4/);
    assert.match(await zb.nth(1).textContent(), /Mischprobe 2.*1 von 4/);
    await zb.nth(1).locator('[data-akt="plus"]').click();
    await zb.nth(0).locator('[data-akt="minus"]').click();
    assert.match(await blatt.locator('.zaehler.zb').nth(0).textContent(), /3 von 4/);
    assert.match(await blatt.locator('.zaehler.zb').nth(1).textContent(), /2 von 4/);
    let st = (await V()).e.find(x => x.name === 'Fliesenkleber');
    assert.deepEqual(st.km, [3, 2]); assert.equal(st.k, 5);
    // Stufe ändern: 98 % = 2 Einzelproben, 1 Beutel – Stand bleibt als Summe erhalten
    await blatt.locator('[data-p="98"]').click();
    assert.equal(await blatt.locator('.zaehler.zb').count(), 0);
    assert.match(await blatt.locator('.zaehler .stand').textContent(), /^5 von 2 · 3 mehr/);
    await blatt.locator('[data-p="50"]').click();
    st = (await V()).e.find(x => x.name === 'Fliesenkleber');
    assert.equal(st.k, 5); assert.equal(st.km.reduce((a, b) => a + b, 0), 5);
    for (let i = 0; i < 5; i++) await blatt.locator('.zaehler.zb').nth(1).locator('[data-akt="minus"]').click();
    for (let i = 0; i < 5; i++) await blatt.locator('.zaehler.zb').nth(0).locator('[data-akt="minus"]').click();
    assert.equal((await V()).e.find(x => x.name === 'Fliesenkleber').k, 0);
    if (shots) await page.screenshot({path: path.join(shots, `beutel-${name}.png`)});
    await page.keyboard.press('Escape');
    // Pille öffnet die offene Einheit
    await page.locator('#vooffen').click();
    assert.equal(await page.locator('#voblatt-t').textContent(), 'Einheit 2 bearbeiten');
    await blatt.locator('[data-akt="zu"].bx').click();
    // Haufwerk PN 98 über die Kachel
    await page.locator('.vo-kachel[data-art="p"]').click();
    assert.equal(await page.locator('.vz').count(), 0);
    await page.getByRole('button', {name: '+ Haufwerk', exact: true}).click();
    await blatt.locator('input[data-f="name"]').fill('Haufwerk A');
    await blatt.locator('input[data-f="vol"]').fill('120');
    assert.equal(await blatt.locator('input[data-f="vol"]').inputValue(), '120');
    assert.match(await blatt.textContent(), /20Einzelproben/);
    // 1.29.2: Sammelprobenkonzept nach LAGA PN 98 Tab. 2 mit Probenbildung – bis 700 m³ kein Hinweis, 11 bis 900 m³, 12 bis 1200 m³, dann + 1 je 300 m³
    for (const [vol, red, bildung] of [['700', null], ['750', '11', 'Labor, die übrigen 2 zusammen als 1 Sammelprobe.'],
      ['900', '11', 'Labor, 3 weitere zusammen als 1 Sammelprobe.'], ['1000', '12', '1 Sammelprobe, die letzte allein.'], ['1100', '12', '1 Sammelprobe, die letzten 2 zusammen als 1 Sammelprobe.'],
      ['1200', '12', '6 weitere zu je 3 als 2 Sammelproben.'], ['1300', '13', '2 Sammelproben, die letzte allein.']]) {
      await blatt.locator('input[data-f="vol"]').fill(vol);
      const text = await blatt.textContent(), m = text.match(/Sammelprobenkonzept nach Tabelle 2 \(bei nachgewiesener Homogenität\): (\d+) Laborproben/);
      assert.equal(m && m[1], red, vol + ' m³');
      assert.equal(text.includes('Probenbildung:'), !!bildung, vol + ' m³'); if (bildung) assert.ok(text.includes(bildung), vol + ' m³: ' + bildung);
      assert.equal(text.includes('Tabelle 2 hat Zeilen bis 1.200 m³'), +vol > 1200, '1.29.3: Hinweis erst über 1200 m³, ' + vol + ' m³');
    }
    await blatt.locator('input[data-f="vol"]').fill('120');
    await page.keyboard.press('Escape');
    assert.match(await page.locator('.vz').first().textContent(), /120 m³ → 20 Einzel-, 5 Mischproben/);
    // Protokollkopf: Schritt 2 wird fertig mit Datum, Probenehmer, Labor
    await page.locator('#voschritte [data-schritt="2"]').click();
    assert.equal(await page.locator('#voprot').evaluate(d => d.open), true);
    await page.locator('#voprotfelder input[data-kk="probenehmer"]').fill('Abc');
    await page.locator('#voprotfelder input[data-kk="labor"]').fill('Testlabor');
    assert.match(await page.locator('#voprotstand').textContent(), /✓ Datum, Probenehmer, Labor/);
    // 1.13.0: „Einzelproben einzeln verpackt“ (LabelKit 5.10.1) ist nicht vorgewählt, erst bewusstes Abhaken geht in die Übergabe
    const einzeln = page.locator('#voprotfelder button[data-kk="verpackung"][data-o="Einzelproben einzeln verpackt"]');
    assert.equal(await einzeln.getAttribute('aria-pressed'), 'false');
    await einzeln.click();
    assert.equal(await page.locator('#voprotfelder button[data-kk="verpackung"][data-o="Einzelproben einzeln verpackt"]').getAttribute('aria-pressed'), 'true');
    // Übergabe: Format unverändert (Fassung 1), Felder wie bisher
    await page.locator('.vo-kachel[data-art="a"]').click();
    // 1.20.0: Einheit 2 als „passt nichts …“ (Material ohne passende Matrix) – Text bleibt Bauteil, kein Feld matrix
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('[data-mxmehr]').click();
    await blatt.locator('[data-mxanders]').click();
    await blatt.getByRole('button', {name: '✓ Fertig'}).click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { navigator.canShare = undefined; document.getElementById('volabelkit').click(); })]);
    assert.equal(dl.suggestedFilename(), '99.9002_AsbestKit_Probenahme.json');
    const d = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    assert.equal(d.format, 'asbestkit-probenahme'); assert.equal(d.fassung, 1);
    assert.deepEqual(Object.keys(d), ['format', 'fassung', 'id', 'erstellt', 'app', 'kopf', 'einheiten']);
    assert.equal(d.einheiten.length, 2);
    assert.deepEqual(d.einheiten[0], {id: d.einheiten[0].id, bauteil: 'Wandputz', raum: 'EG Flur', bindung: 'fest gebunden', zustand: ['brandbeaufschlagt'], foto: '', analog: '', bemerkung: '', stufe: 80, einzelproben: 4, mischproben: 1, entnommen: 4, jeMischprobe: [4], matrix: 'Putze / Spachtelmassen'});
    assert.equal('matrix' in d.einheiten[1], false, 'ohne Wahl kein Feld matrix');
    assert.equal(d.einheiten[1].bauteil, 'Fliesenkleber');
    assert.equal(d.einheiten[1].mischproben, 2); assert.equal(d.einheiten[1].jeMischprobe.length, 2);   // 1.15.0: Beutel-Zähler als Zusatzfeld
    // 1.25.0: Proben für den Auftrag – jede gezählte Probe für sich, keine Mischprobe von selbst; nicht gezählt = eine Probe (mit Hinweis)
    assert.equal(d.einheiten[0].entnommen, 4); assert.equal(d.einheiten[1].entnommen, 0);
    assert.equal(await page.locator('#voauftrag summary').textContent(), 'Proben für den Auftrag (5)');
    const zeilen = await page.locator('#voauftragliste li').allTextContents();
    assert.deepEqual(zeilen, ['Probe 1–4Wandputz · 4 Proben Etikett, werden einzeln untersucht', 'Probe 5Fliesenkleber · eine Probe Etikett, wird untersucht · noch nicht gezählt']);
    assert.match(await page.locator('#volkinfo').textContent(), /→ 5 Proben im Auftrag \(jede wird untersucht\)\..*Nicht gezählt: Fliesenkleber/);
    assert.equal(d.kopf.probenehmer, 'Abc'); assert.equal(d.kopf.labor, 'Testlabor'); assert.equal(d.app, 'AsbestKit 1.31.0');
    assert.deepEqual(d.kopf.verpackung, ['Einzelproben einzeln verpackt']);
    assert.equal(await page.locator('#voschritte [data-schritt="3"] .kr').textContent(), '✓');
    // nach einer Änderung ist die Datei veraltet: Schritt 3 wieder offen (Codex #13)
    await page.locator('.vz').first().locator('.vz-plus').click();
    assert.equal(await page.locator('#voschritte [data-schritt="3"] .kr').textContent(), '3');
    assert.match(await page.locator('#volkinfo').textContent(), /seitdem geändert/);
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('.zaehler [data-akt="minus"]').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#voschritte [data-schritt="3"] .kr').textContent(), '✓', 'gleicher Stand wie übergeben');
    // Entfernen in der Karte mit Rückfrage
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('[data-akt="weg"]').click();
    assert.equal((await V()).e.length, 3);
    await blatt.locator('[data-akt="weg"]').click();
    assert.equal(await blatt.isVisible(), false);
    assert.equal((await V()).e.filter(x => x.typ === 'a').length, 1);
    // Antippflächen: Mitzähl-Knopf und Kacheln mindestens 44 px
    const plus = await page.locator('.vz-plus').first().boundingBox();
    assert.ok(plus.width >= 44 && plus.height >= 44);
    const breite = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(breite <= 390, 'kein waagerechtes Scrollen: ' + breite);
    // „Liste leeren“ (neues Objekt): Verpackung bleibt, „Einzelproben einzeln verpackt“ muss neu abgehakt werden
    await page.evaluate(async () => { const b = document.getElementById('voleeren'); b.click(); await new Promise(ok => setTimeout(ok, 720)); b.click(); });
    assert.deepEqual((await V()).kopf.verpackung, []);
    // alter Protokollkopf ohne das Häkchen: beim Laden wird nichts nachgetragen
    await page.evaluate(() => { const k = 'asbestkit-vorort-v1', v = JSON.parse(localStorage.getItem(k)); v.kopf.verpackung = ['PE-Beutel, doppelt']; localStorage.setItem(k, JSON.stringify(v)); });
    await page.reload();
    assert.deepEqual((await V()).kopf.verpackung, ['PE-Beutel, doppelt']);
    await page.evaluate(async () => { const b = document.getElementById('voleeren'); b.click(); await new Promise(ok => setTimeout(ok, 720)); b.click(); });
    assert.deepEqual((await V()).kopf.verpackung, ['PE-Beutel, doppelt'], 'andere Verpackung bleibt nach „Liste leeren“');
    // 1.29.4: Liste ein paar Tage vorher angelegt, noch leer → die erste Probe bekommt das heutige Datum; ein von Hand gewähltes Datum bleibt
    const c3 = await browser.newContext({viewport: {width: 360, height: 740}, hasTouch: true, isMobile: true, locale: 'de-DE'}), p3 = await c3.newPage();
    p3.on('pageerror', e => errors.push(e.message));
    const V3 = () => p3.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    await p3.clock.install({time: new Date('2026-11-02T09:00:00')});
    await p3.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    await p3.fill('#vonr', '99.9004'); await p3.locator('#vonr').blur();
    assert.equal((await V3()).kopf.datum, '2026-11-02');
    await p3.clock.setSystemTime(new Date('2026-11-05T09:00:00'));   // Seite blieb offen
    await p3.locator('#voneu button').first().click();
    assert.equal((await V3()).kopf.datum, '2026-11-05'); assert.equal(await p3.locator('#voprot input[type=date]').inputValue(), '2026-11-05');
    await p3.keyboard.press('Escape');
    await p3.clock.setSystemTime(new Date('2026-11-06T09:00:00')); await p3.reload();
    assert.equal((await V3()).kopf.datum, '2026-11-05', 'mit Einträgen bleibt das Datum');
    await p3.evaluate(async () => { const b = document.getElementById('voleeren'); b.click(); await new Promise(ok => setTimeout(ok, 720)); b.click(); });
    await p3.evaluate(() => { document.getElementById('voprot').open = true; });
    await p3.locator('#voprot input[type=date]').fill('2026-11-04'); await p3.locator('#voprot input[type=date]').blur();
    await p3.reload(); assert.equal((await V3()).kopf.datum, '2026-11-04', 'von Hand gewählt bleibt');
    // 1.29.4: auch bei 360 px drei Schritte in einer Zeile und kein waagerechtes Scrollen im Rechner
    assert.equal(await p3.evaluate(() => new Set([...document.querySelectorAll('#voschritte button')].map(b => b.offsetTop)).size), 1);
    await p3.click('#tabbtn-rechner'); await p3.evaluate(() => document.querySelectorAll('#tab-rechner details').forEach(d => { d.open = true; }));
    assert.ok(await p3.evaluate(() => document.documentElement.scrollWidth) <= 360);
    assert.ok(await p3.evaluate(() => { const t = document.getElementById('rgvss'); return t.scrollWidth <= t.parentElement.clientWidth && t.getBoundingClientRect().right <= t.parentElement.getBoundingClientRect().right + 1; }), 'Tabelle passt in die Karte');
    // 1.29.4: LabelKit nimmt höchstens 40 untersuchte Proben – vorher sagen
    await p3.evaluate(() => { const k = 'asbestkit-vorort-v1', v = JSON.parse(localStorage.getItem(k)); v.e = [{id: 1, typ: 'a', name: 'Putz', p: 20, k: 41}]; v.n = 1; v.listeObjekt = v.projekt; localStorage.setItem(k, JSON.stringify(v)); });
    await p3.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    assert.match(await p3.locator('#volkinfo').textContent(), /Mehr als 40 untersuchte Proben \(41\)/);
    await c3.close();
    assert.deepEqual(errors, []);
    console.log(`vorort-handy-browser (${name}): OK`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
