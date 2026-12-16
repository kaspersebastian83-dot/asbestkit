// AsbestKit 1.25.0 – „Proben für den Auftrag“: ein Beutel mit genau einer Einzelprobe ist eine Probe (Etikett, wird untersucht),
// keine „Mischprobe aus Probe n“ dahinter (Rückmeldung Dr. S 16.12.2026). Mischproben nur aus mindestens zwei Einzelproben.
// So legt LabelKit ab 5.17.0 die Proben an. Die Übergabe-Datei (Fassung 1) bleibt unverändert.
// node tests/vorort-eine-probe-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const P = 'Putze / Spachtelmassen', B = 'Bituminöse Proben / Kleber';
const E = (id, n, raum, matrix, o = {}) => Object.assign({id, typ: 'a', name: n, p: 80, k: 1, km: [1], raum, bindung: 'fest gebunden', zustand: ['intakt'], matrix}, o);
const kopf = {nr: '99.9008', objekt: 'Musterweg 8', datum: '2026-12-16', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
  baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []};
const V = (e, o = {}) => Object.assign({projekt: '99.9008 Musterweg 8', listeObjekt: '99.9008 Musterweg 8', n: e.length, e, kopf}, o);
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = await playwright[name].launch();
  const errors = [];
  // Die App läuft in einer Funktion (V ist von außen nicht erreichbar): je Fall ein frischer Kontext mit vorbereitetem Speicher
  const fall = async (v, pruefe) => {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', s); } }, JSON.stringify(v));
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const datei = async () => { await page.evaluate(() => { window.__geteilt = null; navigator.canShare = () => true; navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(f => f.text())); }; });
      await page.locator('#volabelkit').click(); await page.waitForFunction(() => window.__geteilt); return JSON.parse((await page.evaluate(() => window.__geteilt))[0]); };
    await pruefe({page, datei, zeilen: () => page.locator('#voauftragliste li').allTextContents(), info: () => page.textContent('#volkinfo')});
    await ctx.close();
  };
  try {
    // 1) Je Einheit eine Probe entnommen (Plan bei 80 % wären 4): drei Proben, keine Mischprobe
    await fall(V([E(1, 'Wandputz', 'EG Flur', P), E(2, 'Deckenputz', 'EG Küche', P), E(3, 'Fliesenkleber', 'EG Bad', B)]), async ({page, datei, zeilen, info}) => {
      assert.equal(await page.textContent('#voauftrag summary'), 'Proben für den Auftrag (3)');
      const z = await zeilen();
      assert.deepEqual(z, ['Probe 1Wandputz · eine Probe Etikett, wird untersucht', 'Probe 2Deckenputz · eine Probe Etikett, wird untersucht', 'Probe 3Fliesenkleber · eine Probe Etikett, wird untersucht']);
      assert.equal(await page.locator('#voauftragliste li.mp').count(), 0, 'keine Mischprobe');
      assert.equal(await page.locator('#voauftragliste li.ez').count(), 3);
      assert.match(await info(), /^3 Asbest-Einheiten → 3 Proben im Auftrag \(jede wird untersucht, keine Mischproben\)\./);
      assert.doesNotMatch(await info(), /Mischprobe aus|zurückgestellt/);
      // die Datei bleibt, wie sie war (Fassung 1, Beutel-Zähler)
      const d = await datei();
      assert.equal(d.fassung, 1); assert.equal(d.laborproben, undefined); assert.equal(d.app, 'AsbestKit 1.25.0');
      assert.deepEqual(d.einheiten.map(e => [e.entnommen, e.jeMischprobe, e.einzelproben, e.mischproben]), [[1, [1], 4, 1], [1, [1], 4, 1], [1, [1], 4, 1]]);
    });

    // 2) Gemischt: eine Einheit mit 4 gezählten Einzelproben bleibt Mischprobe, die anderen sind einzelne Proben
    await fall(V([E(1, 'Wandputz', 'EG Flur', P), E(2, 'Deckenputz', 'EG Küche', P, {k: 4, km: [4]}), E(3, 'Fliesenkleber', 'EG Bad', B)]), async ({page, zeilen, info}) => {
      assert.equal(await page.textContent('#voauftrag summary'), 'Proben für den Auftrag (7)');
      const z = await zeilen();
      assert.equal(z[0], 'Probe 1Wandputz · eine Probe Etikett, wird untersucht');
      assert.equal(z[1], 'Probe 2–5Deckenputz · 4 Einzelproben Etikett, zurückgestellt');
      assert.equal(z[2], 'Probe 6Mischprobe aus Proben 2–5 ohne Etikett, wird untersucht');
      assert.equal(z[3], 'Probe 7Fliesenkleber · eine Probe Etikett, wird untersucht');
      assert.match(await info(), /^3 Asbest-Einheiten → 2 Proben ohne Mischprobe, 4 Einzelproben und 1 Mischprobe im Auftrag \(untersucht wird je Mischprobe, die Einzelproben werden zurückgestellt; eine Probe ohne Mischprobe wird selbst untersucht\)\./);
    });

    // 3) Noch nichts gezählt: es gilt die Planzahl (80 % = 4 Einzelproben → Mischprobe). Zwei Beutel, davon einer mit einer Probe: „(1/2)“
    await fall(V([E(1, 'Wandputz', 'EG Flur', P, {k: 0, km: [0]}), E(2, 'Rohrdämmung', 'KG Heizung', 'Rohrisolierungen (Gips-Basis)', {p: 50, k: 5, km: [1, 4]})]), async ({zeilen, info}) => {
      const z = await zeilen();
      assert.equal(z[0], 'Probe 1–4Wandputz · 4 Einzelproben Etikett, zurückgestellt');
      assert.equal(z[1], 'Probe 5Mischprobe aus Proben 1–4 ohne Etikett, wird untersucht · Einzelproben nach Plan, noch nicht gezählt');
      assert.equal(z[2], 'Probe 6Rohrdämmung · eine Probe (1/2) Etikett, wird untersucht');
      assert.equal(z[3], 'Probe 7–10Rohrdämmung · 4 Einzelproben Etikett, zurückgestellt');
      assert.equal(z[4], 'Probe 11Mischprobe aus Proben 7–10 (2/2) ohne Etikett, wird untersucht');
      assert.match(await info(), /^2 Asbest-Einheiten → 1 Probe ohne Mischprobe, 8 Einzelproben und 2 Mischproben im Auftrag/);
    });

    // 4) Laborproben von Hand: zwei Einheiten mit je einer Probe bilden eine Mischprobe; eine Laborprobe aus nur einer Probe ist diese Probe;
    //    die Einheit ohne Laborprobe ist eine einzelne Probe
    await fall(V([E(1, 'Wandputz', 'EG Flur', P), E(2, 'Wandputz', 'EG Küche', P), E(3, 'Fliesenkleber', 'EG Bad', B), E(4, 'Fensterkitt', 'OG Zimmer', 'Kitte / Dichtmassen')], {lp: [{aus: [1, 2]}, {aus: [3]}]}), async ({page, datei, zeilen, info}) => {
      const z = await zeilen();
      assert.equal(z[0], 'Probe 1Wandputz · Einzelprobe Etikett, zurückgestellt · Laborprobe 1');
      assert.equal(z[1], 'Probe 2Wandputz · Einzelprobe Etikett, zurückgestellt · Laborprobe 1');
      assert.equal(z[2], 'Probe 3Fliesenkleber · eine Probe Etikett, wird untersucht · Laborprobe 2');
      assert.equal(z[3], 'Probe 4Fensterkitt · eine Probe Etikett, wird untersucht');
      assert.equal(z[4], 'Probe 5Laborprobe 1: Mischprobe aus Proben 1, 2 ohne Etikett, wird untersucht');
      assert.equal(z.length, 5, 'keine Mischprobe für die Laborprobe aus einer Probe');
      assert.match(await info(), /^4 Asbest-Einheiten → 2 Proben ohne Mischprobe, 2 Einzelproben, 1 Laborprobe von Hand \(Mischprobe am Ende der Liste\) im Auftrag\. Die Einzelproben werden zurückgestellt, eine Probe ohne Mischprobe wird selbst untersucht\./);
      const d = await datei();   // die Zuordnung geht unverändert mit
      assert.deepEqual(d.laborproben, [{nr: 1, aus: [{einheit: 1, ep: 1}, {einheit: 2, ep: 1}]}, {nr: 2, aus: [{einheit: 3, ep: 1}]}]);
      // in der Karte der Einheit steht dieselbe Vorschau
      await page.locator('#voliste .vz[data-id="4"]').click();
      assert.match(await page.locator('.pf', {hasText: 'Im Laborauftrag'}).textContent(), /Probe 4eine Probe Etikett, wird untersucht/);
    });
    assert.deepEqual(errors, []);
    console.log('vorort-eine-probe-browser: ok (' + name + ')');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
