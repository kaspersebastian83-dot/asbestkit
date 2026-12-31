// AsbestKit 1.29.0 – feste Nummern und Aufkleber am Beutel (Wahl Dr. S 24.12.2026). Je Liste einschaltbar; aus = alles wie bisher (Fassung 1).
// An: „+“ vergibt sofort die feste Nummer A<n>, sie verschiebt sich nicht mehr. Verworfene Nummern kommen nicht wieder. Übergabe Fassung 2 mit „nummern“.
// node tests/vorort-aufkleber-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const P = 'Putze / Spachtelmassen';
const E = (id, n, raum, o = {}) => Object.assign({id, typ: 'a', name: n, p: 80, k: 0, raum, bindung: 'fest gebunden', zustand: ['intakt'], matrix: P}, o);
const kopf = {nr: '99.9010', objekt: 'Musterweg 10', datum: '2026-12-24', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
  baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []};
const V = (e, o = {}) => Object.assign({projekt: '99.9010 Musterweg 10', listeObjekt: '99.9010 Musterweg 10', n: e.length, e, kopf}, o);
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = require('./tempo.cjs')(await playwright[name].launch());
  const errors = [];
  const fall = async (v, pruefe) => {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(s => { if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', s); } }, JSON.stringify(v));
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const blatt = page.locator('#aknr'), akt = a => blatt.locator(`[data-nrakt="${a}"]`).click();
    const h = {page, blatt, akt,
      plus: id => page.locator(`#voliste .vz[data-id="${id}"] [data-akt="plus"]`).click(),
      gross: () => blatt.locator('.gross').textContent(),
      ein: async n => { await page.locator('#voetik button').click(); if (n) await blatt.locator('input').fill(String(n)); await akt('einok'); },
      nimm: async id => { await h.plus(id); const g = await h.gross(); await akt('klebt'); return g; },
      nrs: id => page.locator(`#voliste .vz[data-id="${id}"] .nrc`).allTextContents(),
      stand: () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1'))),
      datei: async () => { await page.evaluate(() => { window.__geteilt = null; navigator.canShare = () => true; navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(f => f.text())); }; });
        await page.locator('#volabelkit').click(); await page.waitForFunction(() => window.__geteilt); return JSON.parse((await page.evaluate(() => window.__geteilt))[0]); }};
    await pruefe(h);
    await ctx.close();
  };
  const drei = () => V([E(1, 'Wandputz', 'EG Flur'), E(2, 'Deckenputz', 'EG Küche'), E(3, 'Fliesenkleber', 'EG Bad')]);
  try {
    // 1) Ausgeschaltet: kein Blatt, keine Nummern, Fassung 1 – wie bisher
    await fall(drei(), async h => {
      assert.match(await h.page.textContent('#voetik'), /Aufkleber am Beutel benutzen/);
      await h.plus(1); assert.equal(await h.blatt.isVisible(), false);
      const d = await h.datei(); assert.equal(d.fassung, 1); assert.equal(d.nummern, undefined);
      assert.equal((await h.stand()).e[0].nrs, undefined);
    });

    // 2) Eingeschaltet: Nummer sofort fest; eine Probe mehr in Einheit 1 verschiebt die anderen nicht (vorher 1,2 | 3 | 4)
    await fall(drei(), async h => {
      await h.ein();
      assert.match(await h.page.textContent('#voetik'), /Nächster Aufkleber: A1/);
      assert.deepEqual([await h.nimm(1), await h.nimm(2), await h.nimm(3), await h.nimm(1)], ['A1', 'A2', 'A3', 'A4']);
      assert.deepEqual(await h.nrs(1), ['A1', 'A4']); assert.deepEqual(await h.nrs(2), ['A2']); assert.deepEqual(await h.nrs(3), ['A3']);
      assert.deepEqual(await h.page.locator('#voauftragliste li .pn').allTextContents(), ['Probe A1', 'Probe A4', 'Probe A2', 'Probe A3']);
      const d = await h.datei(); assert.equal(d.fassung, 2);
      assert.deepEqual(d.nummern, [{einheit: 1, ep: 1, nr: 'A1', geklebt: true}, {einheit: 1, ep: 2, nr: 'A4', geklebt: true}, {einheit: 2, ep: 1, nr: 'A2', geklebt: true}, {einheit: 3, ep: 1, nr: 'A3', geklebt: true}]);
      assert.deepEqual(d.einheiten.map(e => e.entnommen), [2, 1, 1]);
      await h.page.reload(); assert.deepEqual(await h.nrs(1), ['A1', 'A4'], 'bleibt nach dem Neuladen');
    });

    // 3) Doch keine Probe (nie geklebt): Nummer kommt wieder. Schließen ohne Tipp: Nummer bleibt, Aufkleber gilt als offen – nie von selbst bestätigt
    await fall(drei(), async h => {
      await h.ein();
      await h.plus(1); await h.akt('keine'); assert.deepEqual(await h.nrs(1), []); assert.match(await h.page.textContent('#voliste .vz[data-id="1"] .vz-zahl'), /0\/4/);
      await h.plus(2); assert.equal(await h.gross(), 'A1'); await h.akt('zu');
      assert.deepEqual(await h.nrs(2), ['A1 aufkleben']);
      assert.match(await h.page.textContent('#volkinfo'), /Aufkleber noch nicht bestätigt: A1\./);
      assert.equal((await h.datei()).nummern[0].geklebt, false);
      // Nachholen in der Karte
      await h.page.locator('#voliste .vz[data-id="2"] .vz-auf').click(); await h.page.locator('#voblatt [data-nr="1"]').click(); await h.akt('klebt');
      assert.equal(await h.page.textContent('#voblatt [data-nr="1"]'), 'A1 ✓');
    });

    // 4) Geklebte Probe verwerfen: Rückfrage, Nummer wird nie neu vergeben und lässt sich auch von Hand nicht eintippen
    await fall(drei(), async h => {
      await h.ein(); await h.nimm(1); await h.nimm(1); await h.nimm(2);
      await h.page.locator('#voliste .vz[data-id="1"] .vz-auf').click(); await h.page.locator('#voblatt [data-akt="minus"]').click();
      await h.blatt.locator('[data-nrwahl="2"]').click(); assert.match(await h.blatt.textContent(), /A2 wird danach nicht neu vergeben/);
      await h.akt('keine');
      await h.page.locator('#voblatt [data-akt="zu"]').first().click();
      assert.deepEqual(await h.nrs(1), ['A1']); assert.deepEqual(await h.nrs(2), ['A3']);
      await h.plus(3); assert.equal(await h.gross(), 'A4');
      await h.akt('andere'); await h.blatt.locator('input').fill('2'); await h.akt('andereok'); assert.match(await h.blatt.locator('[role=alert]').textContent(), /A2 wurde schon benutzt/);
      await h.blatt.locator('input').fill('3'); await h.akt('andereok'); assert.match(await h.blatt.locator('[role=alert]').textContent(), /A3 gehört schon zu Einheit 2 \(Deckenputz\)/);
      await h.blatt.locator('input').fill('A7'); await h.akt('andereok'); assert.deepEqual(await h.nrs(3), ['A7']);
      assert.equal(await h.nimm(3), 'A8', 'weiter hinter dem genommenen Aufkleber');
      // Einheit entfernen: ihre Nummern bleiben verbraucht
      await h.page.locator('#voliste .vz[data-id="3"] .vz-auf').click(); const weg = h.page.locator('#voblatt [data-akt="weg"]'); await weg.click(); await weg.click();
      assert.equal(await h.nimm(1), 'A9'); assert.deepEqual((await h.stand()).etik.weg.sort(), [2, 7, 8]);
    });

    // 5) Zweiter Termin ab A21, mehrere Mischproben des Plans, danach kleinere Stufe: jede Nummer bleibt bei ihrer Probe
    await fall(V([E(1, 'Wandputz', 'EG Flur', {p: 50}), E(2, 'Deckenputz', 'EG Küche')]), async h => {
      await h.ein(21);
      const karte = h.page.locator('#voblatt');
      await h.page.locator('#voliste .vz[data-id="1"] .vz-auf').click();
      for (const mp of [1, 0, 1]) { await karte.locator(`[data-akt="plus"][data-mp="${mp}"]`).click(); await h.akt('klebt'); }
      await karte.locator('[data-akt="zu"]').first().click();
      let d = await h.datei(); assert.deepEqual(d.einheiten[0].jeMischprobe, [1, 2]); assert.deepEqual(d.nummern.map(a => a.nr), ['A22', 'A21', 'A23']);
      await h.page.locator('#voliste .vz[data-id="1"] .vz-auf').click(); await karte.locator('[data-p="80"]').click(); await karte.locator('[data-akt="zu"]').first().click();
      d = await h.datei(); assert.deepEqual(d.einheiten[0].jeMischprobe, [3]); assert.deepEqual(d.nummern.map(a => [a.ep, a.nr]).sort(), [[1, 'A21'], [2, 'A22'], [3, 'A23']]);
      // eine nicht gezählte Einheit hat keine Nummer; die Vorschau zählt dahinter weiter
      assert.deepEqual((await h.page.locator('#voauftragliste li .pn').allTextContents()).slice(-1), ['Probe A24']);
    });

    // 6) Einschalten, wenn schon gezählt ist: Nummern in der Reihenfolge der Liste, Aufkleber offen. Ausschalten fragt nach und stellt den alten Weg her
    await fall(V([E(1, 'Wandputz', 'EG Flur', {k: 2, km: [2]}), E(2, 'Deckenputz', 'EG Küche', {k: 1, km: [1]})]), async h => {
      await h.page.locator('#voetik button').click(); assert.match(await h.blatt.textContent(), /Die 3 schon gezählten Proben bekommen auch eine Nummer/); await h.akt('einok');
      assert.deepEqual(await h.nrs(1), ['A1 aufkleben', 'A2 aufkleben']); assert.deepEqual(await h.nrs(2), ['A3 aufkleben']);
      await h.page.locator('#voetik button').click(); await h.akt('aus'); assert.match(await h.blatt.textContent(), /passen dann nicht mehr/); await h.akt('aus');
      const d = await h.datei(); assert.equal(d.fassung, 1); assert.deepEqual(d.einheiten.map(e => e.entnommen), [2, 1]);
    });

    // 6b) Nach der Übergabe hat im Büro auch die Mischprobe eine Nummer (A3): dieser Aufkleber wird beim zweiten Termin übersprungen
    await fall(V([E(1, 'Wandputz', 'EG Flur'), E(2, 'Deckenputz', 'EG Küche'), E(3, 'Fliesenkleber', 'EG Bad')], {lp: [{aus: [1, 2]}]}), async h => {
      await h.ein(); await h.nimm(1); await h.nimm(2);
      const nrs = () => h.page.locator('#voauftragliste li .pn').allTextContents(); assert.deepEqual(await nrs(), ['Probe A1', 'Probe A2', 'Probe A3', 'Probe A4']);
      await h.datei(); assert.deepEqual((await h.stand()).etik.lk, {u3: 3, l1: 4});
      await h.plus(3); assert.equal(await h.gross(), 'A5');
      await h.akt('andere'); await h.blatt.locator('input').fill('4'); await h.akt('andereok'); assert.match(await h.blatt.locator('[role=alert]').textContent(), /A4 hat im Laborauftrag schon eine Probe ohne Aufkleber/);
      await h.akt('zurueck'); await h.akt('klebt'); assert.deepEqual(await nrs(), ['Probe A1', 'Probe A2', 'Probe A5', 'Probe A4']);
    });

    // 6c) Stufe kleiner (50 → 80 %), weiterzählen, Stufe wieder größer: Aufkleber und Zähler bleiben in derselben Mischprobe (Codex #38)
    await fall(V([E(1, 'Wandputz', 'EG Flur', {k: 1, km: [0, 1], nrs: [{n: 1, mp: 1, ok: true}]})], {etik: {an: true, next: 2, weg: [], raus: [], lk: {}}}), async h => {
      assert.equal(await h.nimm(1), 'A2');
      await h.page.locator('#voliste .vz[data-id="1"] .vz-auf').click(); await h.page.locator('#voblatt [data-p="50"]').click();
      await h.page.locator('#voblatt [data-nr="1"]').click(); await h.akt('keine'); await h.akt('keine');
      const x = (await h.stand()).e[0]; assert.deepEqual([x.k, x.nrs.map(e => e.n)], [1, [2]], 'Zähler und Aufkleber passen zusammen');
      await h.page.locator('#voblatt .bx').first().click(); const d = await h.datei(); assert.equal(d.einheiten[0].entnommen, d.nummern.length);
    });

    // 7) Probenliste: Spalte „Aufkleber“ nur mit Nummern; Laborprobe aus A-Nummern
    await fall(V([E(1, 'Wandputz', 'EG Flur'), E(2, 'Deckenputz', 'EG Küche')], {lp: [{aus: [1, 2]}]}), async h => {
      await h.ein(); await h.nimm(1); await h.nimm(2); await h.nimm(1);
      assert.match(await h.page.textContent('#voauftragliste li.mp'), /Probe A4Laborprobe 1: Mischprobe aus Proben A1–A3/);
      await h.page.evaluate(() => { navigator.share = async d => { window.__text = d.text; }; });
      await h.page.locator('#voteilen').click(); await h.page.waitForFunction(() => window.__text);
      const z = (await h.page.evaluate(() => window.__text)).split('\n').slice(1).map(l => l.split('\t'));
      assert.deepEqual(z[0].slice(0, 4), ['Einheit', 'Laborprobe', 'Aufkleber', 'Probenbezeichnung']);
      assert.deepEqual(z[1].slice(0, 3), ['Einheit 1', 'Laborprobe 1', 'A1, A3']); assert.equal(z[3][3], 'Mischprobe aus Einheiten 1, 2'); assert.ok(z.every(l => l.length === z[0].length), 'gleich viele Spalten');
    });
    assert.deepEqual(errors, []);
    console.log('vorort-aufkleber-browser: ok (' + name + ')');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
