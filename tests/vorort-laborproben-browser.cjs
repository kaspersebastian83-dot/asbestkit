// AsbestKit 1.23.0 – Laborproben von Hand: Häkchen in der Liste setzen und einer Laborprobe zuweisen (Variante A, Wahl Dr. S 16.12.2026).
// Alle Einzelproben dieser Einheiten bilden zusammen eine Mischprobe; Einheiten ohne Laborprobe: jede Probe für sich (1.25.0, keine Mischprobe von selbst).
// node tests/vorort-laborproben-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const P = 'Putze / Spachtelmassen', B = 'Bituminöse Proben / Kleber';
const E = (id, n, raum, matrix, o = {}) => Object.assign({id, typ: 'a', name: n, p: 98, k: 1, km: [1], raum, bindung: 'fest gebunden', zustand: ['intakt'], matrix}, o);
const V0 = {projekt: '99.9006 Musterweg 6', listeObjekt: '99.9006 Musterweg 6', n: 6,
  e: [E(1, 'Wandputz', 'EG Flur', P), E(2, 'Wandputz', 'EG Küche', P), E(3, 'Wandputz', 'EG Bad', P), E(4, 'Fliesenkleber', '1. OG Bad', B, {k: 2, km: [2]}),
    E(5, 'Fliesenkleber', '1. OG WC', B, {k: 2, km: [2]}), E(6, 'Rohrdämmung', 'KG Heizung', 'Rohrisolierungen (Gips-Basis)', {p: 50, k: 8, km: [4, 4]})],
  kopf: {nr: '99.9006', objekt: 'Musterweg 6', datum: '2026-12-16', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
    baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []}};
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
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const gespeichert = () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    const datei = async () => { await page.evaluate(() => { window.__geteilt = null; navigator.canShare = () => true; navigator.share = async d => { window.__geteilt = await Promise.all(d.files.map(f => f.text())); }; });
      await page.locator('#volabelkit').click(); await page.waitForFunction(() => window.__geteilt); return JSON.parse((await page.evaluate(() => window.__geteilt))[0]); };

    // 1) Ohne Zuordnung: wie bisher, Übergabe ohne laborproben. Der Einstieg steht sichtbar direkt über der Liste.
    assert.match(await page.textContent('#volpoben'), /Laborproben zusammenstellen\s*Einheiten ankreuzen/);
    const oben = await page.evaluate(() => [document.getElementById('volpoben').getBoundingClientRect().bottom, document.getElementById('voliste').getBoundingClientRect().top]);
    assert.ok(oben[0] <= oben[1], 'Knopf über der Liste');
    assert.equal(await page.textContent('#volp'), '');
    let d = await datei();
    assert.equal(d.laborproben, undefined); assert.equal(d.fassung, 1);

    // 2) Häkchen direkt in der Liste: Zeilen werden zu Häkchen, die Fußleiste zeigt, was läuft
    await page.click('#volpoben [data-lpakt=auf]');
    assert.equal(await page.locator('#voliste [data-lpe]').count(), 6);
    assert.equal(await page.locator('#voliste .vz-plus').count(), 0, 'keine Zähler, solange die Häkchen an sind');
    assert.ok(await page.locator('[data-lpe="6"]').isEnabled(), 'Einheit mit 8 Einzelproben ist wählbar (nur Hinweis)');
    assert.equal(await page.locator('#vofussin').isVisible(), false);
    assert.match(await page.textContent('#volpleiste'), /Einheiten ankreuzen\s*für Laborprobe 1\s*Fertig/);
    for (const id of [1, 2, 3]) await page.click(`[data-lpe="${id}"]`);
    assert.equal(await page.locator('[data-lpe="2"]').getAttribute('aria-pressed'), 'true');
    assert.match(await page.textContent('#volpleiste'), /3 gewählt\s*3 Einzelproben/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nichts ragt seitlich hinaus');
    await page.click('#volpleiste [data-lpakt=neu]');
    assert.deepEqual((await gespeichert()).lp, [{aus: [1, 2, 3]}]);
    assert.match(await page.textContent('.lp-karte[data-lp="1"]'), /aus Einheiten 1, 2, 3 · Wandputz · 3 Einzelproben/);
    assert.match(await page.textContent('#voliste .vz[data-id="1"]'), /LP 1/); assert.match(await page.textContent('#voliste .vz[data-id="4"]'), /einzeln/);

    // 3) Regeln: andere Matrix gesperrt; mehr als 5 Einzelproben geht, mit Hinweis (Wahl Dr. S 16.12.2026)
    await page.click('[data-lpe="4"]'); await page.click('#volpleiste [data-lpakt=ziele]');
    assert.ok(await page.locator('[data-lpziel="1"]').isDisabled());
    assert.match(await page.locator('[data-lpziel="1"]').getAttribute('title'), /nur aus gleicher Matrix/);
    await page.click('[data-lpe="5"]');   // 4 + 5 = 4 Einzelproben → neue Laborprobe 2
    await page.click('#volpleiste [data-lpakt=neu]');
    assert.deepEqual((await gespeichert()).lp, [{aus: [1, 2, 3]}, {aus: [4, 5]}]);
    await page.click('[data-lpe="1"]'); await page.click('[data-lpe="6"]'); await page.click('#volpleiste [data-lpakt=neu]');   // Putz + Rohr: Meldung, nichts geändert
    assert.match(await page.textContent('#volpleiste [role=alert]'), /Eine Laborprobe nur aus gleicher Matrix \(Putz \/ Spachtel, Rohr, Gips\)/);
    assert.deepEqual((await gespeichert()).lp, [{aus: [1, 2, 3]}, {aus: [4, 5]}]);
    await page.click('#volpleiste [data-lpakt=abwahl]');
    assert.match(await page.textContent('#volpleiste'), /für Laborprobe 3\s*Fertig/);
    await page.click('#volpleiste [data-lpakt=zu]');   // Fertig: Liste wieder mit Zählern, Laborprobe an der Zeile
    assert.equal(await page.locator('#vofussin').isVisible(), true); assert.equal(await page.locator('#voliste .vz-plus').count(), 6);
    assert.match(await page.textContent('#voliste .vz[data-id="1"] .z2'), /^LP 1 /);
    assert.match(await page.textContent('#volpoben'), /2 Laborproben von Hand – antippen zum Ändern/);

    // 4) Vorschau „Proben für den Auftrag“: Laborproben am Ende
    const auftrag = await page.$$eval('#voauftragliste li', l => l.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    assert.match(auftrag[0], /^Probe 1\s*Wandputz · Einzelprobe Etikett, zurückgestellt · Laborprobe 1$/);
    assert.match(auftrag[auftrag.length - 2], /^Probe 16\s*Laborprobe 1: Mischprobe aus Proben 1–3/);
    assert.match(auftrag[auftrag.length - 1], /^Probe 17\s*Laborprobe 2: Mischprobe aus Proben 4–7/);
    assert.ok(auftrag.some(t => /^Probe 8–15\s*Rohrdämmung · 8 Proben Etikett, werden einzeln untersucht$/.test(t)), 'Einheit 6 ohne Laborprobe: jede Probe für sich');
    assert.equal(auftrag.filter(t => /Mischprobe/.test(t)).length, 2, 'Mischproben nur für die zwei Laborproben');
    assert.match(await page.textContent('#volkinfo'), /6 Asbest-Einheiten → 8 Proben ohne Laborprobe, 7 Einzelproben, 2 Laborproben \(Mischprobe am Ende der Liste\) im Auftrag/);

    // 5) Übergabe: Zusatzfeld mit allen Einzelproben der Einheiten
    d = await datei();
    assert.deepEqual(d.laborproben, [{nr: 1, aus: [{einheit: 1, ep: 1}, {einheit: 2, ep: 1}, {einheit: 3, ep: 1}]},
      {nr: 2, aus: [{einheit: 4, ep: 1}, {einheit: 4, ep: 2}, {einheit: 5, ep: 1}, {einheit: 5, ep: 2}]}]);
    assert.deepEqual(d.einheiten.map(e => e.mischproben), [1, 1, 1, 1, 1, 2]);   // Einheiten selbst unverändert

    // 5b) Mehr als 5 Einzelproben (Einheit 4 jetzt 4 → Laborprobe 2 hat 6): Hinweis, Übergabe geht
    const aendern = async f => { await page.evaluate(f => { const v = JSON.parse(localStorage.getItem('asbestkit-vorort-v1')); new Function('x', f)(v.e.find(y => y.id === 4));
      localStorage.setItem('asbestkit-vorort-v1', JSON.stringify(v)); }, f); await page.reload(); };
    await aendern('x.k = 4; x.km = [4];');
    assert.match(await page.textContent('#volkinfo'), /Mehr als 5 Einzelproben: Laborprobe 2 \(6\)/);
    assert.match(await page.textContent('.lp-karte[data-lp="2"]'), /Mehr als 5 Einzelproben in einer Mischprobe/);
    assert.equal(await page.locator('.lp-karte.fehler').count(), 0);
    d = await datei(); assert.equal(d.laborproben[1].aus.length, 6);
    // 5c) Codex #28: später verschiedene Matrix – Übergabe gesperrt, Hinweis, Karte rot
    await aendern("x.matrix = 'Putze / Spachtelmassen'; x.k = 2; x.km = [2];");
    await page.evaluate(() => { window.__geteilt = null; navigator.canShare = () => true; navigator.share = async d => { window.__geteilt = 1; }; });
    assert.match(await page.textContent('#volkinfo'), /Laborprobe 2 hat verschiedene Matrix/);
    assert.ok(await page.locator('.lp-karte.fehler[data-lp="2"]').count());
    await page.locator('#volabelkit').click();
    assert.match(await page.textContent('#volabelkit'), /Erst Laborprobe 2 korrigieren/);
    await page.waitForTimeout(200); assert.equal(await page.evaluate(() => window.__geteilt), null);
    await aendern("x.matrix = 'Bituminöse Proben / Kleber';");

    // 6) Auflösen, „Alle auflösen“ zurück zu „jede Probe für sich“
    await page.click('[data-lpweg="2"]');
    assert.deepEqual((await gespeichert()).lp, [{aus: [1, 2, 3]}]);
    await page.click('[data-lpakt=alleweg]'); await page.click('[data-lpakt=alleweg]');
    assert.deepEqual((await gespeichert()).lp, []);
    d = await datei(); assert.equal(d.laborproben, undefined);
    // 7) Haufwerk-Ansicht: Häkchen aus, Knopf weg
    await page.click('#volpoben [data-lpakt=auf]'); await page.click('#vokacheln [data-art=p]');
    assert.equal(await page.locator('#volpleiste').isVisible(), false); assert.equal(await page.textContent('#volpoben'), '');
    await page.click('#vokacheln [data-art=a]'); assert.equal(await page.locator('#voliste .vz-plus').count(), 6);

    assert.deepEqual(errors, []);
    console.log('vorort-laborproben-browser: ok (' + name + ')');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
