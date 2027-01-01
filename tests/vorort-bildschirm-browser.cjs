// AsbestKit 1.32.0 – alle Bildschirmgrößen (Wahl Dr. S 01.01.2027): (1) Liste weiter oben, Projekt als eine Zeile, (2) offener Reiter immer im Bild,
// (3) Karte am quer gehaltenen Handy, (4) Probenzahl beim Zusammenstellen ganz lesbar, (5) langer Raumname schiebt die Seite nicht hinaus.
// node tests/vorort-bildschirm-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium', P = 'Putze / Spachtelmassen';
const E = (id, raum) => ({id, typ: 'a', name: 'Wandputz neben der Tür zum Treppenhaus', p: 80, k: 2, km: [2], raum, bindung: 'fest gebunden', zustand: ['intakt'], matrix: P});
const LANG = '1. OG Wohnung Mitte links, Kinderzimmer Nordseite', ORT = '99.9008 Musterweg 8, Musterstadt';
const liste = (kopf = {}) => ({projekt: ORT, listeObjekt: ORT, n: 8, e: [1, 2, 3, 4, 5, 6, 7, 8].map(i => E(i, i === 8 ? LANG : 'EG Flur')),
  kopf: {nr: '99.9008', objekt: 'Musterweg 8, Musterstadt', datum: '2027-01-01', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
    baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: [], ...kopf}});
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f)); });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = require('./tempo.cjs')(await playwright[name].launch()), errors = [], adr = `http://127.0.0.1:${server.address().port}/`;
  const auf = async (w, h, V, pfad = '?ansicht=vorort', park) => {
    const ctx = await browser.newContext({viewport: {width: w, height: h}, hasTouch: w < 1000, isMobile: w < 1000});
    await ctx.addInitScript(([v, park]) => { if (!sessionStorage.getItem('s')) { sessionStorage.setItem('s', '1'); if (v) localStorage.setItem('asbestkit-vorort-v1', v); if (park) localStorage.setItem(...park); } }, [V && JSON.stringify(V), park]);
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.goto(adr + pfad); await p.waitForTimeout(150); return p; };
  const zu = p => p.evaluate(() => !document.querySelector('.kopfz').offsetParent && !!document.getElementById('vokopfzeile').offsetParent);
  const sichtbar = p => p.evaluate(() => { const f = document.querySelector('.vofuss').getBoundingClientRect().top; return [...document.querySelectorAll('.vz')].filter(z => z.getBoundingClientRect().bottom <= f).length; });
  try {
    // 1) Liste weiter oben
    for (const [w, h, n] of [[360, 740, 1], [390, 844, 2], [1366, 768, 3]]) { const p = await auf(w, h, liste()); assert.equal(await zu(p), true); assert.ok(await sichtbar(p) >= n, `${w}: mindestens ${n} Einheiten zu sehen`); await p.context().close(); }
    let p = await auf(390, 844, liste());
    assert.match(await p.textContent('#vokopfzeile'), /99\.9008 Musterweg 8, Musterstadt\s*ändern/);
    await p.click('#vokopfknopf'); assert.equal(await zu(p), false); assert.equal(await p.textContent('#vokopfknopf'), 'fertig'); assert.ok(await p.locator('#voprojekte').isVisible());
    await p.click('#vokopfknopf'); assert.equal(await zu(p), true);
    // Anderes Objekt getippt: Frage sichtbar, Felder bleiben offen, bis sie beantwortet ist
    await p.click('#vokopfknopf'); await p.fill('#voobjekt', 'Anderer Weg 1'); await p.locator('#voobjekt').dispatchEvent('change');
    assert.ok(await p.locator('#vofremd').isVisible()); assert.ok(await p.locator('#voobjekt').isVisible()); assert.equal(await p.locator('#vokopfzeile').isVisible(), false);
    await p.click('#vofremd [data-fo=gleich]'); assert.ok(await p.locator('#voobjekt').isVisible(), 'klappt nicht von selbst unter dem Finger zu'); assert.match(await p.textContent('#vokopfzeile'), /Anderer Weg 1/);
    // Karte öffnen klappt zu, die Liste dahinter verrutscht nicht
    const lage = () => p.evaluate(() => document.querySelector('.vz[data-id="6"]').getBoundingClientRect().top);
    await p.evaluate(() => document.querySelector('.vz[data-id="6"]').scrollIntoView({block: 'center'})); await p.waitForTimeout(150); const vorher = await lage();
    await p.click('.vz[data-id="6"] .vz-auf'); await p.waitForTimeout(150); await p.click('#voblatt .haupt'); await p.waitForTimeout(150);
    assert.equal(await zu(p), true); assert.ok(Math.abs(await lage() - vorher) < 3, `Liste verrutscht: ${vorher} → ${await lage()}`);
    // Projekt-Nr. oder Objekt fehlt, oder noch keine Probe: Felder offen
    for (const V of [liste({nr: ''}), liste({objekt: ''}), {...liste(), e: []}, null]) { const q = await auf(390, 844, V && {...V, projekt: '', listeObjekt: ''}); assert.ok(await q.locator('#vonr').isVisible()); assert.equal(await q.locator('#vokopfzeile').isVisible(), false); await q.context().close(); }
    // Neue Liste: nach der ersten Probe eine Zeile
    const n = await auf(390, 844, null); await n.fill('#vonr', '99.9009'); await n.fill('#voobjekt', 'Musterweg 9'); await n.locator('#voobjekt').dispatchEvent('change');
    assert.ok(await n.locator('#voobjekt').isVisible()); await n.click('#voneu [data-neu=a]'); await n.click('#voblatt .haupt'); assert.equal(await zu(n), true);
    // Abgelegte Projekte stehen in der Zeile
    const a = await auf(390, 844, liste(), '?ansicht=vorort', ['asbestkit-liste:alt', JSON.stringify({v: liste({nr: '99.9001'}), c: null, zeit: '2026-12-01'})]);
    assert.match(await a.textContent('#vokopfzeile'), /1 anderes Projekt/); await a.context().close();

    // 2) Offener Reiter im Bild, Rand zeigt weitere
    const r = await auf(390, 844, liste(), '?ansicht=gb');
    const reiter = q => q.evaluate(() => { const t = document.querySelector('.tabs'), b = t.querySelector('[aria-selected=true]').getBoundingClientRect(), k = t.getBoundingClientRect(); return {drin: b.left >= k.left - 1 && b.right <= k.right + 1, l: t.classList.contains('mehr-l'), r: t.classList.contains('mehr-r')}; });
    assert.deepEqual(await reiter(r), {drin: true, l: true, r: true}); await r.goto(adr); await r.waitForTimeout(150); assert.equal((await reiter(r)).drin, true, 'nach dem Neustart');
    await r.click('#tabbtn-faelle'); await r.waitForTimeout(700); assert.deepEqual(await reiter(r), {drin: true, l: true, r: false});
    assert.deepEqual(await reiter(p), {drin: true, l: false, r: true});
    const pc = await auf(1366, 768, liste()); assert.deepEqual(await reiter(pc), {drin: true, l: false, r: false});

    // 3) Handy quer
    for (const [w, h] of [[844, 390], [740, 360]]) { const q = await auf(w, h, liste()); await q.evaluate(() => document.querySelector('.vz-auf').click()); await q.waitForTimeout(100);
      const m = await q.evaluate(() => { const o = s => document.querySelector(s).getBoundingClientRect(); return {breit: o('.blatt-in').width, hoch: o('.blatt-koerper').height, y: [...document.querySelectorAll('.blatt-fuss .btn')].map(b => Math.round(b.getBoundingClientRect().bottom))}; });
      assert.equal(m.breit, w); assert.ok(m.hoch > h * .6, 'mehr als 60 % der Höhe für den Inhalt: ' + m.hoch); assert.equal(new Set(m.y).size, 1, 'Knöpfe in einer Zeile'); await q.context().close(); }

    // 4) + 5) nichts abgeschnitten, nichts ragt hinaus
    for (const w of [320, 344, 360, 390, 412]) { const q = await auf(w, 800, liste());
      assert.equal(await q.evaluate(() => document.documentElement.scrollWidth), w, 'langer Raumname bei ' + w);
      await q.click('#volpoben [data-lpakt=auf]');
      assert.ok(await q.evaluate(() => [...document.querySelectorAll('.lp-ep .t small')].every(s => s.scrollWidth <= s.clientWidth && /\d Einzelprobe/.test(s.textContent) && getComputedStyle(s).textOverflow !== 'ellipsis')), 'Probenzahl ganz da bei ' + w);
      assert.equal(await q.evaluate(() => document.documentElement.scrollWidth), w); await q.context().close(); }
    assert.deepEqual(errors, []);
    console.log('Bildschirmgrößen 1.32.0: in Ordnung (' + name + ')');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
