// AsbestKit 1.20.0 – Projekt-Nr. mit Komma aus älteren Fassungen wird beim Laden zum Punkt (Liste und Checkliste ziehen mit),
// Version im Kopfband, Hinweis „Neue Version – laden“. node tests/vorort-nr-komma-browser.cjs   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const kopfAuf = async p => { const k = p.locator('#vokopfknopf[aria-expanded=false]'); if (await k.isVisible()) await k.click(); };   // 1.32.0: Projekt ist zugeklappt, sobald Proben da sind
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = require('./tempo.cjs')(await playwright[name].launch());
  try {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: name !== 'firefox', deviceScaleFactor: 1, serviceWorkers: 'block'});
    const alt = {projekt: '99,9004 Musterweg 4', listeObjekt: '99,9004 Musterweg 4', n: 1, uid: 'test-komma',
      kopf: {nr: '99,9004', objekt: 'Musterweg 4', datum: '2026-12-01', auftraggeber: '', probenehmer: 'XY', labor: 'Musterlabor', anlass: [], anlassSonstiges: '', baujahr: '', baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []},
      e: [{id: 1, typ: 'a', name: 'Wandputz', raum: 'EG Flur', p: 98, bindung: 'fest gebunden', zustand: ['intakt'], k: 2}]};
    const cl = {typ: 'w', objekt: '99,9004 Musterweg 4', s: {w: {0: 'p'}, i: {}, k: {}}};
    await ctx.addInitScript(([a, c]) => { if (!sessionStorage.getItem('gesetzt')) { localStorage.setItem('asbestkit-vorort-v1', a); localStorage.setItem('asbestkit-checkliste-v1', c); sessionStorage.setItem('gesetzt', '1'); } }, [JSON.stringify(alt), JSON.stringify(cl)]);
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // neuere Fassung online vortäuschen (nur die Versionsabfrage)
    await page.route(/index\.html\?versionspruefung=\d+/, r => r.fulfill({status: 200, contentType: 'text/html', body: '<script>var VERSION="9.0.0";</script>'}));
    await page.goto(`${base}/?ansicht=vorort`);
    assert.equal(await page.inputValue('#vonr'), '99.9004', 'Komma beim Laden zum Punkt');
    assert.equal(await page.locator('#bandobjekt').textContent(), '99.9004 Musterweg 4');
    assert.equal(await page.locator('#vofremd').isVisible(), false, 'kein Objektwechsel');
    const V = await page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    assert.equal(V.kopf.nr, '99.9004'); assert.equal(V.listeObjekt, '99.9004 Musterweg 4');
    const C = await page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-checkliste-v1')));
    assert.equal(C.objekt, '99.9004 Musterweg 4', 'Checkliste zieht mit');
    assert.equal(await page.locator('#clobjekt').evaluate(e => e.hidden), true, 'Checkliste ohne Fremd-Hinweis');
    // Version sichtbar, Hinweis auf neue Fassung
    assert.equal(await page.locator('#bandver').textContent(), await page.evaluate(() => document.documentElement.innerHTML.match(/var VERSION="([\d.]+)"/)[1]));
    assert.equal(await page.locator('#bandver').isVisible(), true, 'Version am Handy sichtbar');
    await page.locator('#neuver').waitFor({state: 'visible'});
    assert.equal(await page.locator('#neuver').textContent(), 'Neue Version 9.0.0 – laden');
    assert.equal(await page.evaluate(() => [asbestkitVersionNeuer('1.17.10', '1.17.9'), asbestkitVersionNeuer('1.17.1', '1.17.1'), asbestkitVersionNeuer('1.16.9', '1.17.0')].join()), 'true,false,false');
    // Tippen mit Komma bleibt beim Punkt
    await kopfAuf(page); await page.fill('#vonr', ''); await page.locator('#vonr').pressSequentially('99,9005');
    assert.equal(await page.inputValue('#vonr'), '99.9005');
    assert.deepEqual(errors, []);
    // gleiche Fassung online → kein Hinweis
    const p2 = await ctx.newPage();
    await p2.goto(`${base}/?ansicht=vorort`); await p2.waitForTimeout(800);
    assert.equal(await p2.locator('#neuver').isVisible(), false);
    console.log(`ok ${name}: Projekt-Nr. Komma beim Laden, Version und Hinweis`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
