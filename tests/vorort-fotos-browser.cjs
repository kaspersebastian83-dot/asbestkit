// AsbestKit 1.14.0 – Fotos je Asbest-Einheit in „Vor Ort“: aufnehmen bzw. aus der Galerie, Vorschau, löschen, groß zeigen,
// bleiben nach Neuladen, gehen mit „An LabelKit →“ als eigene Dateien mit (Übergabedatei Fassung 1, „foto“ = Nummern), „Liste leeren“ löscht sie.
// node tests/vorort-fotos-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const V0 = {projekt: '99.9002 Musterweg 1', e: [{id: 1, typ: 'a', name: 'Wandputz', p: 80, k: 4, raum: 'EG Flur', bindung: 'fest gebunden', zustand: ['intakt']},
  {id: 2, typ: 'a', name: 'Fliesenkleber', p: 50, k: 0, raum: '1. OG Bad', bindung: 'fest gebunden', zustand: ['intakt']}], n: 2, listeObjekt: '99.9002 Musterweg 1',
  kopf: {nr: '99.9002', objekt: 'Musterweg 1', datum: '2026-12-15', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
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
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(v => { if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', v); } }, JSON.stringify(V0));
    // Teilen abfangen: Dateinamen, Typen und den Inhalt der JSON merken
    await ctx.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async d => { window.__geteilt = await Promise.all((d.files || []).map(async f => ({name: f.name, type: f.type, size: f.size, text: f.type === 'application/json' ? await f.text() : ''}))); };
    });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const V = () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    const dbAnzahl = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').count(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; }));
    // echtes kleines JPEG im Browser malen
    const jpg = async farbe => Buffer.from(await page.evaluate(f => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, 64, 48); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, farbe), 'base64');
    const bild = async (n, farbe) => ({name: n, mimeType: 'image/jpeg', buffer: await jpg(farbe)});

    await page.locator('.vz').first().locator('.vz-auf').click();
    const blatt = page.locator('#voblatt');
    assert.match(await blatt.locator('.ak-kamera').textContent(), /Foto aufnehmen/);
    assert.equal(await blatt.locator('input[data-foto="kamera"]').getAttribute('capture'), 'environment');
    const kb = await blatt.locator('.ak-kamera').boundingBox(); assert.ok(kb.height >= 48, 'Kamera-Knopf groß genug');
    // aufnehmen
    await blatt.locator('input[data-foto="kamera"]').setInputFiles(await bild('image.jpg', '#8a8273'));
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto .ak-fg img[src^="blob:"]').length === 1);
    assert.match(await blatt.locator('.ak-foto b').first().textContent(), /Foto 1/);
    let v = await V(); assert.deepEqual(v.e[0].fotos, [1]); assert.equal(v.fotoN, 1); assert.match(v.uid, /^ak-/);
    // zwei aus der Galerie
    await blatt.locator('input[data-foto="galerie"]').setInputFiles([await bild('a.jpg', '#a39b8f'), await bild('b.jpg', '#c9c2b5')]);
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto .ak-fg img[src^="blob:"]').length === 3);
    assert.match(await blatt.locator('.tipp', {hasText: 'Foto-Nr.'}).first().textContent(), /Foto-Nr\. 1, 2, 3 von selbst/);
    assert.equal(await dbAnzahl(), 3);
    // groß zeigen, Esc schließt nur das Foto
    await blatt.locator('[data-fgross="2"]').click();
    assert.equal(await page.locator('#akgross').isVisible(), true);
    assert.match(await page.locator('#akgross b').textContent(), /Einheit 1 · Foto 2/);
    await page.waitForFunction(() => /^blob:/.test(document.querySelector('#akgross img').getAttribute('src') || ''));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#akgross').isVisible(), false); assert.equal(await blatt.isVisible(), true);
    // löschen mit Rückfrage
    await blatt.locator('[data-fweg="2"]').click();
    assert.match(await blatt.locator('[data-fweg="2"]').textContent(), /Löschen\?/);
    assert.equal((await V()).e[0].fotos.length, 3);
    await blatt.locator('[data-fweg="2"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto').length === 2);
    assert.deepEqual((await V()).e[0].fotos, [1, 3]);
    await page.waitForFunction(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').count(); q.onsuccess = () => { ok(q.result === 2); r.result.close(); }; }; }));
    await page.keyboard.press('Escape');
    // Liste zeigt die Zahl
    assert.match(await page.locator('.vz').first().locator('.ak-badge').textContent(), /📷 2/);
    // Einheit 2: ein Foto
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('input[data-foto="kamera"]').setInputFiles(await bild('image.jpg', '#6d655b'));
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto .ak-fg img[src^="blob:"]').length === 1);
    assert.deepEqual((await V()).e[1].fotos, [4]);
    await page.keyboard.press('Escape');
    // nach dem Neuladen sind die Fotos noch da
    await page.reload();
    await page.locator('.vz').first().locator('.vz-auf').click();
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto .ak-fg img[src^="blob:"]').length === 2);
    await page.keyboard.press('Escape');
    assert.match(await page.locator('#volkinfo').textContent(), /3 Fotos gehen mit/);
    assert.match(await page.locator('#volkinfo').textContent(), /nur auf diesem Gerät/);
    // 1.29.4: Zurück-Taste schließt zuerst das große Foto, die Karte bleibt offen
    await page.locator('.vz').first().locator('.vz-auf').click();
    await page.locator('#voblatt img[data-fkey]').first().click();
    assert.equal(await page.locator('#akgross').isVisible(), true);
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.getElementById('akgross').hidden);
    assert.equal(await blatt.isVisible(), true, 'Karte noch offen');
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => document.getElementById('voblatt').hidden);
    // Doppeltipp auf Teilen (InvalidStateError) und Abbrechen: nichts gespeichert, nichts übergeben
    for (const art of ['InvalidStateError', 'AbortError']) {
      await page.evaluate(a => { window.__echt = window.__echt || navigator.share; navigator.share = async () => { throw new DOMException('x', a); }; }, art);
      await page.locator('#volabelkit').click(); await page.waitForTimeout(150);
      assert.equal((await V()).uebergeben, undefined, art);
    }
    // Teilen geht nicht (Android teilt keine .json, oder zu groß; Codex #15): 1.29.4 speichert die Datei und sagt, wohin damit. „Nur Datei teilen“ schickt die JSON allein
    await page.evaluate(() => { navigator.share = async () => { throw new DOMException('zu groß', 'NotAllowedError'); }; });
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#volabelkit').click()]);
    assert.equal(dl.suggestedFilename(), '99.9002_AsbestKit_Probenahme.json');
    assert.equal(JSON.parse(fs.readFileSync(await dl.path(), 'utf8')).einheiten.length, 2);
    await page.waitForFunction(() => /Downloads.*OneDrive.*Fotos fehlen noch/.test((document.getElementById('vofotohinweis') || {}).textContent || ''));
    assert.match(await page.locator('#volkinfo').textContent(), /nur auf diesem Gerät/, 'Fotos gelten nicht als geteilt');
    await page.evaluate(() => { navigator.share = window.__echt; });
    await page.locator('#vodatei').click();
    await page.waitForFunction(() => window.__geteilt);
    assert.deepEqual((await page.evaluate(() => window.__geteilt)).map(f => f.name), ['99.9002_AsbestKit_Probenahme.json']);
    await page.waitForFunction(() => !document.getElementById('vofotohinweis'));
    assert.match(await page.locator('#volkinfo').textContent(), /nur auf diesem Gerät/, 'Fotos noch nicht geteilt: Erinnerung bleibt');
    await page.evaluate(() => { window.__geteilt = null; });
    // An LabelKit: JSON + 3 Fotos in einem Rutsch
    await page.locator('#volabelkit').click();
    await page.waitForFunction(() => window.__geteilt);
    const g = await page.evaluate(() => window.__geteilt);
    v = await V(); const k = v.uid.slice(-5);
    assert.deepEqual(g.map(f => f.name), ['99.9002_AsbestKit_Probenahme.json', `99.9002_AsbestKit_${k}_E1_Foto_01.jpg`, `99.9002_AsbestKit_${k}_E1_Foto_03.jpg`, `99.9002_AsbestKit_${k}_E2_Foto_04.jpg`]);
    assert.ok(g.slice(1).every(f => f.type === 'image/jpeg' && f.size > 100));
    const d = JSON.parse(g[0].text);
    assert.equal(d.fassung, 1); assert.deepEqual(Object.keys(d), ['format', 'fassung', 'id', 'erstellt', 'app', 'kopf', 'einheiten']); assert.equal(d.id, v.uid);
    assert.deepEqual(Object.keys(d.einheiten[0]), ['id', 'bauteil', 'raum', 'bindung', 'zustand', 'foto', 'analog', 'bemerkung', 'stufe', 'einzelproben', 'mischproben', 'entnommen', 'jeMischprobe']);
    assert.equal(d.einheiten[0].foto, '1, 3'); assert.equal(d.einheiten[1].foto, '4'); assert.equal(d.app, 'AsbestKit 1.32.0');
    await page.waitForFunction(() => document.querySelector('#voschritte [data-schritt="3"] .kr').textContent === '✓');
    assert.doesNotMatch(await page.locator('#volkinfo').textContent(), /nur auf diesem Gerät/);
    // Codex #15: Foto einer Einheit ohne Stufe geht nicht mit → Erinnerung nennt genau dieses Foto, „Nur Fotos teilen“ nimmt es mit
    await page.getByRole('button', {name: '+ Einheit', exact: true}).click();
    await blatt.locator('input[data-foto="kamera"]').setInputFiles(await bild('image.jpg', '#334455'));
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto .ak-fg img[src^="blob:"]').length === 1);
    await page.keyboard.press('Escape');
    assert.match(await page.locator('#volkinfo').textContent(), /1 Foto ist noch nicht geteilt und nur auf diesem Gerät/);
    await page.evaluate(() => { window.__geteilt = null; }); await page.locator('#vofotos').click(); await page.waitForFunction(() => window.__geteilt);
    assert.equal((await page.evaluate(() => window.__geteilt)).length, 4);
    await page.waitForFunction(() => !/nur auf diesem Gerät/.test(document.getElementById('volkinfo').textContent));
    await page.locator('.vz').nth(2).locator('.vz-auf').click(); await blatt.locator('[data-akt="weg"]').click(); await blatt.locator('[data-akt="weg"]').click();
    // von Hand eingetragene Foto-Nr. (andere Kamera) kommt dazu
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('input[data-f="foto"]').fill('IMG 7');
    await page.keyboard.press('Escape');
    // Objektwechsel offen (Codex #15): auch „Nur Fotos teilen“ ist gesperrt
    await kopfAuf(page); await page.fill('#voobjekt', 'Anderer Weg 2'); await page.locator('#voobjekt').dispatchEvent('change');
    await page.evaluate(() => { window.__geteilt = null; });
    await page.locator('#vofotos').click();
    assert.match(await page.locator('#vofotos').textContent(), /Erst Objekt klären/);
    assert.equal(await page.evaluate(() => window.__geteilt), null);
    await kopfAuf(page); await page.fill('#voobjekt', 'Musterweg 1'); await page.locator('#voobjekt').dispatchEvent('change');
    await page.waitForTimeout(2700);
    // nur Fotos teilen
    await page.evaluate(() => { window.__geteilt = null; });
    assert.equal(await page.locator('#vofotos').textContent(), 'Nur Fotos teilen (3)');
    await page.locator('#vofotos').click();
    await page.waitForFunction(() => window.__geteilt);
    assert.equal((await page.evaluate(() => window.__geteilt)).length, 3);
    await page.evaluate(() => { window.__geteilt = null; }); await page.locator('#volabelkit').click(); await page.waitForFunction(() => window.__geteilt);
    assert.equal(JSON.parse((await page.evaluate(() => window.__geteilt))[0].text).einheiten[0].foto, '1, 3; IMG 7');
    // ohne Teilen-Menü (Download): erst als geteilt merken, wenn alle Fotos heruntergeladen sind (Codex #15)
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('input[data-foto="galerie"]').setInputFiles(await bild('neu.jpg', '#aa3300'));
    await page.waitForFunction(() => /1 Foto ist noch nicht geteilt/.test(document.getElementById('volkinfo').textContent));
    await page.keyboard.press('Escape');
    const nNeu = (await V()).fotoN, downloads = [];
    page.on('download', d => downloads.push(d.suggestedFilename()));
    await page.evaluate(() => { navigator.canShare = () => false; });
    await page.locator('#vofotos').click();
    assert.equal(await page.locator('#vofotos').textContent(), 'Fotos werden gespeichert …');
    assert.ok(!((await V()).fotosGeteilt || []).includes(nNeu), 'noch nicht als geteilt gemerkt, solange Downloads laufen');
    await page.waitForFunction(() => !/nur auf diesem Gerät/.test(document.getElementById('volkinfo').textContent));
    assert.equal(downloads.length, 4);
    assert.ok((await V()).fotosGeteilt.includes(nNeu));
    assert.equal(await page.locator('#vofotos').textContent(), 'Nur Fotos teilen (4)');
    await page.evaluate(() => { navigator.canShare = () => true; });
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('.ak-fx').last().click(); await blatt.locator('.ak-fx').last().click();
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto').length === 2);
    await page.keyboard.press('Escape');
    // Codex #15: zweiter Tab hat schon die nächste Nummer belegt → nichts überschreiben, nächste freie Nummer nehmen
    const vt = await V(), fremd = vt.uid + '#' + (vt.fotoN + 1);
    await page.evaluate(k => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').put({key: k, nr: 0, blob: new Blob(['x']), typ: 'image/jpeg'}); t.oncomplete = () => { r.result.close(); ok(); }; }; }), fremd);
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('input[data-foto="galerie"]').setInputFiles(await bild('tab.jpg', '#00aa33'));
    await page.waitForFunction(n => (JSON.parse(localStorage.getItem('asbestkit-vorort-v1')).fotoN === n), vt.fotoN + 2);
    assert.equal(await page.evaluate(k => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').get(k); q.onsuccess = () => { ok(q.result.nr); r.result.close(); }; }; }), fremd), 0, 'Foto des anderen Tabs bleibt');
    await page.evaluate(k => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').delete(k); t.oncomplete = () => { r.result.close(); ok(); }; }; }), fremd);
    await blatt.locator('.ak-fx').last().click(); await blatt.locator('.ak-fx').last().click();
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto').length === 2);
    await page.keyboard.press('Escape');
    // Einheit entfernen löscht ihre Fotos
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('[data-akt="weg"]').click(); await blatt.locator('[data-akt="weg"]').click();
    await page.waitForFunction(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').count(); q.onsuccess = () => { ok(q.result === 2); r.result.close(); }; }; }));
    // Liste leeren fragt mit Fotozahl und löscht alle Fotos
    // Codex #15: Liste geleert, während die Downloads noch laufen → die neue Liste erbt kein „geteilt“
    await page.evaluate(() => { navigator.canShare = () => false; });
    await page.locator('#vofotos').click();
    await page.locator('#voleeren').click();
    assert.equal(await page.locator('#voleeren').textContent(), 'Wirklich alles leeren, auch 2 Fotos?');
    // Codex #15: Fotos einer anderen Liste (anderer Tab) bleiben beim Leeren erhalten
    await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').put({key: 'ak-anders#1', nr: 1, blob: new Blob(['x']), typ: 'image/jpeg'}); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
    await page.locator('#voleeren').click();
    // 1.31.0: Solange „Rückgängig“ möglich ist, bleiben die Fotos liegen; die erste neue Eingabe beendet das
    assert.equal(await dbAnzahl(), 4); await page.locator('#vonr').fill('99.9003'); assert.equal(await page.locator('#vogetan').isVisible(), false);
    await page.waitForTimeout(1200);
    assert.equal(await dbAnzahl(), 1, 'nur die Fotos dieser Liste gelöscht');
    await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const t = r.result.transaction('fotos', 'readwrite'); t.objectStore('fotos').delete('ak-anders#1'); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
    assert.equal((await V()).fotosGeteilt, undefined);
    assert.equal((await V()).uebergeben, undefined);
    await page.waitForFunction(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').count(); q.onsuccess = () => { ok(q.result === 0); r.result.close(); }; }; }));
    v = await V(); assert.equal(v.uid, undefined); assert.equal(v.fotoN, undefined);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    assert.equal(await dbAnzahl(), 0);
    // 1.29.4: Chrome am iPhone (CriOS) speichert keine Dateien – nichts als übergeben oder gesichert merken
    const c2 = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/131.0 Mobile/15E148 Safari/604.1'});
    await c2.addInitScript(v => { localStorage.setItem('asbestkit-vorort-v1', v); navigator.canShare = () => false; }, JSON.stringify(V0));
    const p2 = await c2.newPage(); p2.on('pageerror', e => errors.push(e.message));
    await p2.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    for (const id of ['#volabelkit', '#vosichern']) {
      await p2.evaluate(() => { const h = document.getElementById('vofotohinweis'); if (h) h.remove(); });
      await p2.locator(id).click(); await p2.waitForFunction(() => /Chrome am iPhone.*Safari/.test((document.getElementById('vofotohinweis') || {}).textContent || ''));
      const w = await p2.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1'))); assert.equal(w.uebergeben, undefined); assert.equal(w.gesichert, undefined);
      assert.equal(await p2.locator(id).isEnabled(), true);
    }
    await c2.close();
    assert.deepEqual(errors, []);
    console.log(`vorort-fotos-browser (${name}): OK`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
