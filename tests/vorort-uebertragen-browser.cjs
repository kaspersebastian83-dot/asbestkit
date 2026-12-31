// AsbestKit 1.22.0 – „Daten kopieren“ in einem Browser, „Daten einfügen“ im anderen (Chrome am iPhone → Safari).
// node tests/vorort-uebertragen-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const kopf = (nr, objekt) => ({nr, objekt, datum: '2026-12-16', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: ['nach Brandereignis'], anlassSonstiges: '', baujahr: '',
  baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []});
const QUELLE = {projekt: '99.9004 Musterweg 4', uid: 'ak-test-abcde', fotoN: 3, fotosGeteilt: [1], e: [
  {id: 1, typ: 'a', name: 'Wandputz', p: 50, k: 0, raum: 'EG Flur', bindung: 'fest gebunden', zustand: ['intakt'], matrix: 'Putze / Spachtelmassen', fotos: [3, 1], foto: 'manuell'},
  {id: 2, typ: 'a', name: '', matrix: 'Fußbodenplatten (Flexplatten)', p: 98, k: 2, km: [2], raum: '1. OG Bad', bindung: 'fest gebunden', zustand: ['intakt']},
  {id: 3, typ: 'p', name: 'Haufwerk Hof', vol: '50', k: 4, km: [1, 3]}],
  n: 3, listeObjekt: '99.9004 Musterweg 4', kopf: kopf('99.9004', 'Musterweg 4')};
const ZIEL = {projekt: '99.9005 Anderer Weg 5', e: [{id: 1, typ: 'a', name: 'alt', p: 50, k: 0, raum: 'KG'}], n: 1, listeObjekt: '99.9005 Anderer Weg 5', kopf: kopf('99.9005', 'Anderer Weg 5')};
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const url = `http://127.0.0.1:${server.address().port}/?ansicht=vorort`;
  const browser = require('./tempo.cjs')(await playwright[name].launch());
  const geraet = async v => {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(v => {
      if (v && !sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', v); }
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async t => { window.__kopiert = t; }, readText: async () => { throw new Error('nein'); }}, configurable: true});
    }, v && JSON.stringify(v));
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); return {ctx, page, errors};
  };
  try {
    // 1) Quelle (z. B. Chrome): Daten kopieren → Zwischenablage und sichtbares Feld
    const A = await geraet(QUELLE);
    await A.page.click('#vouebertrag > summary');
    await A.page.click('#vouekopieren');
    await A.page.waitForFunction(() => window.__kopiert);
    const text = await A.page.evaluate(() => window.__kopiert);
    assert.match(text, /^AsbestKit-Übertragung 1 · 99\.9004 Musterweg 4 · 3 Einträge\n\{/);
    assert.equal(await A.page.inputValue('#vouetext'), text);
    assert.match(await A.page.textContent('#vouemeld'), /Kopiert ✓/);
    assert.equal(await A.page.isVisible('#vouebernehmen'), false);
    assert.deepEqual(A.errors, []);

    // 2) leerer Zielbrowser: Bereich auch ohne Einträge erreichbar, falscher Text wird abgelehnt
    const B = await geraet(null);
    assert.equal(await B.page.isVisible('#voende'), false);
    await B.page.click('#vouebertrag > summary');
    await B.page.click('#voueeinfuegen');
    await B.page.fill('#vouetext', 'irgendwas {kaputt}');
    await B.page.click('#vouebernehmen');
    assert.match(await B.page.textContent('#vouemeld'), /kein AsbestKit-Übertragungstext/);
    await B.page.fill('#vouetext', text);
    await B.page.click('#vouebernehmen');
    assert.match(await B.page.textContent('#vouemeld'), /Übernommen ✓ 2 Einheiten, 1 Haufwerk\. 2 Fotos sind im anderen Browser geblieben/);
    const vb = JSON.parse(await B.page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1')));
    assert.equal(vb.e.length, 3); assert.equal(vb.uid, 'ak-test-abcde'); assert.equal(vb.kopf.nr, '99.9004');
    assert.equal(vb.e[0].foto, '1, 3; manuell'); assert.equal(vb.e[0].fotos, undefined); assert.deepEqual(vb.fotosGeteilt, []);
    assert.equal(vb.e[0].matrix, 'Putze / Spachtelmassen'); assert.deepEqual(vb.e[2].km, [1, 3]);
    assert.equal(await B.page.inputValue('#vonr'), '99.9004'); assert.equal(await B.page.inputValue('#voobjekt'), 'Musterweg 4');
    assert.equal(await B.page.isVisible('#voende'), true); assert.equal(await B.page.isVisible('#vofremd'), false);
    assert.equal(await B.page.locator('#voliste .ve').count(), 2);
    assert.equal(await B.page.isVisible('#vouetext'), false);
    // Übergabe an LabelKit bleibt Fassung 1 mit den Foto-Nummern im Feld foto
    await B.page.evaluate(() => { navigator.canShare = () => true; navigator.share = async d => { window.__d = JSON.parse(await d.files[0].text()); }; });
    await B.page.click('#volabelkit');
    await B.page.waitForFunction(() => window.__d);
    const d = await B.page.evaluate(() => window.__d);
    assert.equal(d.fassung, 1); assert.equal(d.einheiten[0].foto, '1, 3; manuell');
    assert.deepEqual(B.errors, []);

    // 3) Ziel mit eigener Liste: erst zweites Tippen ersetzt
    const C = await geraet(ZIEL);
    await C.page.click('#vouebertrag > summary');
    await C.page.click('#voueeinfuegen');
    await C.page.fill('#vouetext', 'Notiz davor\n' + text + '\n');
    await C.page.click('#vouebernehmen');
    assert.match(await C.page.textContent('#vouebernehmen'), /Ersetzt die 1 Eintrag hier – nochmal tippen/);
    assert.equal(JSON.parse(await C.page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1'))).kopf.nr, '99.9005');
    await C.page.click('#vouebernehmen');
    const vc = JSON.parse(await C.page.evaluate(() => localStorage.getItem('asbestkit-vorort-v1')));
    assert.equal(vc.kopf.nr, '99.9004'); assert.equal(vc.e.length, 3);
    assert.deepEqual(C.errors, []);

    // 3b) Klammern im Objektnamen stehen auch in der Kopfzeile (Codex #29)
    const Q2 = JSON.parse(JSON.stringify(QUELLE)); Q2.kopf.objekt = 'Halle {Nord}'; Q2.projekt = Q2.listeObjekt = '99.9004 Halle {Nord}';
    const D = await geraet(Q2); await D.page.click('#vouebertrag > summary'); await D.page.click('#vouekopieren');
    await D.page.waitForFunction(() => window.__kopiert); const text2 = await D.page.evaluate(() => window.__kopiert);
    assert.match(text2, /^AsbestKit-Übertragung 1 · 99\.9004 Halle \{Nord\} ·/);
    await C.page.click('#voueeinfuegen'); await C.page.fill('#vouetext', text2); await C.page.click('#vouebernehmen'); await C.page.click('#vouebernehmen');
    assert.match(await C.page.textContent('#vouemeld'), /Übernommen ✓/);
    assert.equal(await C.page.inputValue('#voobjekt'), 'Halle {Nord}');
    assert.deepEqual(D.errors, []);

    // 4) leere Liste: nichts zu kopieren
    await B.page.evaluate(() => { localStorage.setItem('asbestkit-vorort-v1', JSON.stringify({projekt: '', e: [], n: 0})); });
    await B.page.reload(); await B.page.click('#vouebertrag > summary'); await B.page.evaluate(() => { window.__kopiert = null; });
    await B.page.click('#vouekopieren');
    assert.match(await B.page.textContent('#vouemeld'), /noch nichts/); assert.equal(await B.page.evaluate(() => window.__kopiert), null);
    console.log(`ok ${name}: Übertragen zwischen Browsern`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
