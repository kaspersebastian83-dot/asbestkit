// AsbestKit 1.31.0 – Feinschliff „Vor Ort“ am Handy (Wahl Dr. S 31.12.2026): (1) ein schneller zweiter Tipp trifft nicht den nächsten Bildschirm und nimmt keine Wahl zurück,
// (2) „Rückgängig“ nach dem Löschen, Rückfragen zählen erst nach 0,7 s, (3) mehr gezählt als geplant ist gelb und lässt sich zurücknehmen,
// (4) Speichern eines Fotos ist sichtbar, auch wenn es scheitert, (5) Material in der Liste, größere ✕, lesbare Schritt-Zahl.
// node tests/vorort-feinschliff-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium', PUTZ = 'Putze / Spachtelmassen', KLEBER = 'Bituminöse Proben / Kleber';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const KOPF = {nr: '99.9007', objekt: 'Musterweg 7', datum: '2026-12-31', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
  baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []};
const liste = (n, o = {}) => ({projekt: '99.9007 Musterweg 7', listeObjekt: '99.9007 Musterweg 7', n, kopf: KOPF, e: Array.from({length: n}, (_, i) => ({id: i + 1, typ: 'a', name: ['Deckenputz', 'Wandputz neben der Tür', 'Fliesenkleber'][i % 3],
  p: 80, k: 4, km: [4], raum: ['EG Flur', '1. OG Wohnen', 'EG Bad'][i % 3], bindung: 'fest gebunden', zustand: ['intakt'], matrix: [PUTZ, PUTZ, KLEBER][i % 3]})), ...o});
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f)); });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = await playwright[name].launch();
  const fall = async (V, pruefe, o = {}) => {
    const ctx = await browser.newContext({viewport: {width: o.w || 390, height: o.h || 844}, hasTouch: true, isMobile: true, colorScheme: o.dunkel ? 'dark' : 'light', serviceWorkers: 'block'});
    await ctx.addInitScript(v => { window.__geteilt = 0; navigator.canShare = () => true; navigator.share = () => { window.__geteilt++; return new Promise(() => {}); };
      if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); if (v.v) localStorage.setItem('asbestkit-vorort-v1', JSON.stringify(v.v)); for (const k in v.ls) localStorage.setItem(k, v.ls[k]); } }, {v: V, ls: o.ls || {}});
    if (o.init) await ctx.addInitScript(o.init);
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const h = {page, V: () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1'))),
      ort: async s => { const l = page.locator(s).first(); await l.waitFor(); await l.evaluate(e => { const r = e.getBoundingClientRect(), o = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!o || !e.contains(o)) e.scrollIntoView({block: 'center'}); }); const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; },
      tipp: async s => { await page.waitForTimeout(510); await page.touchscreen.tap(...await h.ort(s)); },   // ein einzelner, überlegter Tipp
      doppel: async (s, ms = 150) => { await page.waitForTimeout(510); const o = await h.ort(s); await page.touchscreen.tap(...o); await page.waitForTimeout(ms); await page.touchscreen.tap(...o); await page.waitForTimeout(120); },
      ja: async s => { await h.tipp(s); await page.waitForTimeout(730); await page.touchscreen.tap(...await h.ort(s)); },
      auf: id => h.tipp(`#voliste .vz[data-id="${id}"] .vz-auf`), foto: (n = 1) => page.setInputFiles('input[data-foto="galerie"]', Array.from({length: n}, (_, i) => ({name: i + '.png', mimeType: 'image/png', buffer: PNG}))),
      fotos: n => page.waitForFunction(n => document.querySelectorAll('#voblatt .ak-fx').length === n, n), leiste: () => page.locator('#vogetan'),
      db: () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').getAllKeys(); q.onsuccess = () => { ok(q.result.map(k => k.replace(/.*#/, ''))); r.result.close(); }; }; }))};
    await pruefe(h); assert.deepEqual(errors, []); await ctx.close();
  };
  const faelle = {
    // (1) Doppeltipps
    'Zeile öffnen ändert keinen Raum': () => fall(liste(12), async h => { for (const id of [2, 3, 4]) { await h.doppel(`#voliste .vz[data-id="${id}"] .vz-auf`); assert.equal(await h.page.isVisible('#voblatt'), true); await h.page.keyboard.press('Escape'); }
      assert.deepEqual((await h.V()).e, liste(12).e); }),
    'Fertig teilt nichts, auch nach 0,4 s': () => fall(liste(12), async h => { for (const ms of [120, 400]) { await h.auf(3); await h.doppel('#voblatt .haupt', ms); assert.equal(await h.page.isVisible('#voblatt'), false); assert.equal(await h.page.evaluate(() => window.__geteilt), 0); }
      await h.tipp('#volabelkit'); assert.equal(await h.page.evaluate(() => window.__geteilt), 1, 'ein einzelner Tipp teilt'); }),
    'neue Einheit behält ihren Raum': () => fall(liste(12), async h => { await h.doppel('[data-neu="raum"]'); assert.equal((await h.V()).e[12].raum, 'EG Bad'); await h.page.keyboard.press('Escape');
      await h.doppel('[data-neu="a"]'); assert.equal((await h.V()).e[13].raum, undefined); }),
    'Wahl bleibt, überlegter zweiter Tipp nimmt sie weg': () => fall(liste(3), async h => { await h.auf(1); await h.doppel('[data-urm][data-w="Küche"]'); assert.equal((await h.V()).e[0].raum, 'EG Küche');
      await h.doppel('[data-o="schwach gebunden"]'); assert.equal((await h.V()).e[0].bindung, 'schwach gebunden'); await h.tipp('[data-o="schwach gebunden"]'); assert.equal((await h.V()).e[0].bindung, ''); }),
    'Weiter und + zählen schnell hintereinander': () => fall(liste(4), async h => { await h.auf(1); await h.doppel('[data-akt="weiter"]'); assert.match(await h.page.textContent('#voblatt-t'), /Einheit 3/); await h.page.keyboard.press('Escape');
      const v = liste(3); v.e[0].k = 0; v.e[0].km = [0]; await fall(v, async g => { await g.doppel('#voliste .vz[data-id="1"] .vz-plus'); assert.equal((await g.V()).e[0].k, 2); }); }),
    'Tastatur ist kein Doppeltipp': () => fall(liste(2), async h => { await h.auf(1); await h.page.focus('[data-o="unklar"]'); await h.page.keyboard.press('Enter'); await h.page.keyboard.press('Enter'); assert.equal((await h.V()).e[0].bindung, ''); }),
    'Aufkleber wird nie durch einen Doppeltipp bestätigt': () => fall((() => { const v = liste(6, {etik: {an: true, next: 13}}); let n = 0; v.e.forEach(x => { x.k = 2; x.km = [2]; x.nrs = [1, 2].map(() => ({n: ++n, mp: 0, ok: true})); }); return v; })(), async h => {
      for (const id of [2, 3, 4, 5]) { await h.doppel(`#voliste .vz[data-id="${id}"] .vz-plus`); assert.equal(await h.page.isVisible('#aknr'), true); const x = (await h.V()).e[id - 1]; assert.equal(x.nrs.length, 3); assert.equal(x.nrs[2].ok, undefined); await h.tipp('[data-nrakt="keine"]'); assert.equal((await h.V()).e[id - 1].k, 2); } }),
    // (2) Rückgängig
    'Foto': () => fall(liste(2), async h => { await h.auf(1); await h.foto(3); await h.fotos(3); await h.doppel('[data-fweg="2"]'); await h.fotos(3); await h.page.waitForTimeout(600); await h.page.touchscreen.tap(...await h.ort('[data-fweg="2"]')); await h.fotos(2);
      assert.equal(await h.leiste().locator('span').textContent(), 'Foto 2 gelöscht'); assert.deepEqual(await h.db(), ['1', '2', '3']); await h.tipp('#vogetan button'); await h.fotos(3); assert.deepEqual((await h.V()).e[0].fotos, [1, 2, 3]); assert.equal((await h.V()).weg, undefined);
      // das nächste Löschen beendet das vorige
      await h.ja('[data-fweg="1"]'); await h.fotos(2); await h.ja('[data-fweg="3"]'); await h.fotos(1); await h.page.waitForTimeout(200); assert.deepEqual(await h.db(), ['2', '3']);
      // App zu: Bild bleibt liegen, kommt nicht zurück und wird nach der Frist weggeräumt
      await h.page.reload(); await h.page.waitForTimeout(200); assert.deepEqual((await h.V()).e[0].fotos, [2]); assert.deepEqual(await h.db(), ['2', '3']);
      await h.page.evaluate(() => { const v = JSON.parse(localStorage.getItem('asbestkit-vorort-v1')); v.weg.forEach(w => { w[1] -= 11 * 60e3; }); localStorage.setItem('asbestkit-vorort-v1', JSON.stringify(v)); });
      await h.page.reload(); await h.page.waitForTimeout(300); assert.deepEqual(await h.db(), ['2']); assert.equal((await h.V()).weg, undefined); }),
    'Foto zurückholen nur mit der Tastatur': () => fall(liste(2), async h => { await h.auf(1); await h.foto(2); await h.fotos(2); const k = async (...t) => { for (const x of t) await h.page.keyboard.press(x); }, inLeiste = () => h.page.evaluate(() => !!document.activeElement.closest('#voblatt [role=dialog] #vogetan'));
      await h.page.focus('[data-fweg="1"]'); await k('Enter'); await h.page.waitForTimeout(750); await k('Enter'); await h.fotos(1); let n = 0; while (!await inLeiste() && n++ < 80) await k('Tab'); assert.ok(await inLeiste(), 'Leiste mit Tab erreichbar');
      await k('Tab'); assert.ok(await h.page.evaluate(() => !!document.activeElement.closest('#voblatt'))); await k('Shift+Tab'); assert.ok(await inLeiste()); await k('Enter'); await h.fotos(2); assert.ok(await h.page.evaluate(() => !!document.activeElement.closest('#voblatt')), 'Fokus bleibt in der Karte');
      await k('Escape'); assert.equal(await h.page.isVisible('#voblatt'), false);
      // Karte zu, Leiste noch da: sie steht wieder an der Liste
      await h.auf(1); await h.ja('[data-fweg="1"]'); await h.fotos(1); await k('Escape'); assert.equal(await h.leiste().isVisible(), true); await h.tipp('#vogetan button'); assert.deepEqual((await h.V()).e[0].fotos, [1, 2]); }),
    'Einheit samt Foto, Laborprobe und Aufkleber': () => fall((() => { const v = liste(4, {lp: [{aus: [1, 2]}, {aus: [3]}], etik: {an: true, next: 5}}); v.e.forEach((x, i) => { x.k = 1; x.km = [1]; x.nrs = [{n: i + 1, mp: 0, ...(i === 1 ? {ok: true} : {})}]; }); return v; })(), async h => {
      await h.auf(2); await h.foto(); await h.fotos(1); const vor = await h.V(); await h.doppel('.vo-weg'); assert.equal((await h.V()).e.length, 4); await h.page.waitForTimeout(600); await h.page.touchscreen.tap(...await h.ort('.vo-weg')); await h.page.waitForTimeout(100);
      assert.equal((await h.V()).e.length, 3); assert.equal(await h.leiste().locator('span').textContent(), 'Einheit 2 entfernt (mit 1 Foto)'); await h.tipp('#vogetan button');
      const v = await h.V(); assert.deepEqual(v.e, vor.e); assert.deepEqual(v.lp, vor.lp); assert.deepEqual(v.etik.weg || [], []); assert.equal(v.weg, undefined); assert.match(await h.page.textContent('#voetik'), /A5/);
      // Nummer inzwischen anderswo vergeben: die zurückgeholte Probe bekommt die nächste freie, keine Nummer doppelt
      await h.auf(4); await h.ja('.vo-weg'); await h.tipp('#voliste .vz[data-id="1"] .vz-plus'); assert.equal(await h.page.textContent('#aknr .gross'), 'A4'); await h.tipp('[data-nrakt="klebt"]'); await h.tipp('#vogetan button');
      assert.deepEqual((await h.V()).e.map(x => x.nrs.map(a => a.n)), [[1, 4], [2], [3], [5]]); }),
    'letzte Einheit, Fotos weg nach Ablauf': () => fall(liste(1), async h => { await h.auf(1); await h.foto(2); await h.fotos(2); await h.ja('.vo-weg'); assert.equal(await h.page.isVisible('#voleer'), true); assert.deepEqual(await h.db(), ['1', '2']);
      await h.page.waitForTimeout(300); assert.equal(await h.leiste().isVisible(), true); await h.leiste().waitFor({state: 'hidden', timeout: 25000}); await h.page.waitForTimeout(300); assert.deepEqual(await h.db(), []); assert.equal((await h.V()).weg, undefined); }),
    'Liste leeren samt Checkliste': () => fall(liste(3, {lp: [{aus: [1, 2]}]}), async h => { await h.auf(1); await h.foto(); await h.fotos(1); await h.page.keyboard.press('Escape'); const vor = await h.V();
      await h.doppel('#voleeren'); assert.equal((await h.V()).e.length, 3); await h.page.waitForTimeout(600); await h.page.touchscreen.tap(...await h.ort('#voleeren')); await h.page.waitForTimeout(100); assert.equal((await h.V()).e.length, 0); assert.deepEqual(await h.db(), ['1']);
      assert.equal(await h.page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('asbestkit-checkliste-v1')).s)), '{"w":{},"i":{},"k":{}}');
      await h.tipp('#vogetan button'); assert.deepEqual(await h.V(), vor); assert.deepEqual(JSON.parse(await h.page.evaluate(() => localStorage.getItem('asbestkit-checkliste-v1'))).s.w, {d1: 'p'}); await h.auf(1); await h.page.waitForSelector('#voblatt .ak-fg img[src^="blob:"]'); await h.page.keyboard.press('Escape');
      // die erste neue Eingabe beendet „Rückgängig“
      await h.ja('#voleeren'); await h.tipp('[data-neu="a"]'); assert.equal(await h.leiste().isVisible(), false); await h.page.waitForTimeout(300); assert.deepEqual(await h.db(), []); assert.equal((await h.V()).weg, undefined); },
      {ls: {'asbestkit-checkliste-v1': JSON.stringify({typ: 'w', objekt: '99.9007 Musterweg 7', s: {w: {d1: 'p'}, i: {}, k: {}}})}}),
    'Laborproben und Kürzel': () => fall(liste(5, {lp: [{aus: [1, 2]}, {aus: [3]}, {aus: [4]}]}), async h => { const lp = async () => (await h.V()).lp.map(l => l.aus.join('+')).join(' ');
      await h.doppel('[data-lpweg="1"]'); assert.equal(await lp(), '3 4', 'nur eine aufgelöst'); await h.tipp('#vogetan button'); assert.equal(await lp(), '1+2 3 4');
      await h.doppel('[data-lpakt="alleweg"]'); assert.equal(await lp(), '1+2 3 4'); await h.page.waitForTimeout(600); await h.page.touchscreen.tap(...await h.ort('[data-lpakt="alleweg"]')); assert.equal(await lp(), ''); await h.tipp('#vogetan button'); assert.equal(await lp(), '1+2 3 4');
      await h.tipp('#voprot summary'); await h.tipp('[data-kverw]'); const b = await h.page.locator('[data-kweg="0"]').boundingBox(); assert.ok(b.width >= 44 && b.height >= 44); await h.doppel('[data-kweg="0"]'); const k = () => h.page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-kuerzel-v1')).map(p => p.k).join());
      assert.equal(await k(), 'Bbb,Ccc'); await h.tipp('#vogetan button'); assert.equal(await k(), 'Aaa,Bbb,Ccc'); }, {ls: {'asbestkit-kuerzel-v1': JSON.stringify(['Aaa', 'Bbb', 'Ccc'].map(k => ({k, name: ''})))}}),
    // (3) mehr als geplant
    'mehr gezählt': () => fall(liste(12), async h => { const z = h.page.locator('#voliste .vz[data-id="3"] .vz-zahl'), p = '#voliste .vz[data-id="3"] .vz-plus'; assert.match(await z.textContent(), /^✓ 4\/4$/); await h.tipp(p); await h.tipp(p);
      assert.equal(await z.textContent(), '6/42 mehr'); assert.equal(await z.getAttribute('class'), 'vz-zahl mehr'); assert.match(await h.leiste().textContent(), /Einheit 3: Probe 6 gezählt− 1 zurück/);
      await h.doppel('#vogetan button'); assert.match(await z.textContent(), /^✓ 4\/4$/); assert.equal(await h.leiste().isVisible(), false); assert.equal((await h.V()).e[2].k, 4);
      // die Leiste liegt nie auf dem „+“, das gerade getippt wird
      for (const id of [1, 5, 9]) { await h.tipp(`#voliste .vz[data-id="${id}"] .vz-plus`); const a = await h.page.locator(`#voliste .vz[data-id="${id}"] .vz-plus`).boundingBox(), g = await h.leiste().boundingBox(); assert.ok(g.y >= a.y + a.height || g.y + g.height <= a.y, `Einheit ${id}: Leiste auf dem +`); assert.ok(g.y >= 0); }
      // ein offenes „Rückgängig“ wird nicht verdrängt
      await h.auf(12); await h.ja('.vo-weg'); await h.tipp(p); assert.match(await h.leiste().textContent(), /Einheit 12 entfernt/); }),
    // (4) Fotos speichern
    'langsames Speichern': () => fall(liste(3), async h => { await h.auf(2); await h.foto(2); const l = h.page.locator('.ak-laeuft'); await l.waitFor(); assert.equal(await l.textContent(), '2 Fotos werden gespeichert …'); assert.equal(await l.locator('img[src^="blob:"]').count(), 2);
      await h.tipp('[data-akt="weiter"]'); assert.equal(await l.count(), 0, 'andere Einheit'); await h.page.keyboard.press('Escape'); assert.match(await h.page.textContent('#voliste .vz[data-id="2"]'), /Foto wird gespeichert/);
      await h.page.waitForFunction(() => /📷 2/.test(document.querySelector('#voliste .vz[data-id="2"]').textContent)); assert.doesNotMatch(await h.page.textContent('#voliste'), /wird gespeichert/); assert.deepEqual((await h.V()).e.map(x => x.fotos), [undefined, [1, 2], undefined]); },
      {init: 'const a=IDBObjectStore.prototype.getAllKeys;IDBObjectStore.prototype.getAllKeys=function(q){const s=this,o={},t=performance.now()+2200;const h=()=>{s.count().onsuccess=()=>{if(performance.now()<t)h();else{const z=a.call(s,q);z.onsuccess=()=>{o.result=z.result;o.onsuccess()}}}};h();return o}'}),
    'Speichern scheitert': () => fall(liste(3), async h => { await h.auf(2); await h.foto(); await h.page.locator('.ak-fehl').waitFor(); assert.match(await h.page.textContent('.ak-fehl'), /1 Foto nicht gespeichert\. Ist der Speicher voll\?/); await h.foto(); await h.page.locator('.ak-fehl', {hasText: '2 Fotos'}).waitFor();
      await h.page.keyboard.press('Escape'); assert.match(await h.page.textContent('#voliste .vz[data-id="2"]'), /2 Fotos nicht gespeichert\. Speicher voll\?/); await h.auf(2); await h.page.evaluate(() => { window.__voll = false; }); await h.foto(); await h.fotos(1); assert.equal(await h.page.locator('.ak-fehl').count(), 0); },
      {init: 'window.__voll=true;const a=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(o){if(window.__voll)this.transaction.abort();else return a.call(this,o)}'}),
    // (5) Liste und Schritt-Zahl
    'Material ganz lesbar, schmales Handy, dunkel': () => fall((() => { const v = liste(3); v.e[2].k = 5; v.e[1].bindung = ''; return v; })(), async h => { const z = h.page.locator('#voliste .vz[data-id="1"] .z2'); assert.match(await z.textContent(), /Putz\s\/ Spachtel$/);
      assert.ok(await z.evaluate(e => e.scrollHeight <= e.clientHeight + 1)); assert.ok(await h.page.evaluate(() => document.documentElement.scrollWidth) <= 360);
      const k = await h.page.evaluate(() => { const L = c => { const a = c.match(/\d+/g).slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; }, s = getComputedStyle(document.querySelector('[data-schritt][aria-current] .kr')), a = [L(s.color), L(s.backgroundColor)].sort((p, q) => q - p); return (a[0] + .05) / (a[1] + .05); });
      assert.ok(k >= 4.5, 'Kontrast Schritt-Zahl ' + k); }, {w: 360, h: 640, dunkel: true})
  };
  const l = Object.entries(faelle).filter(([n]) => !process.env.FALL || n.includes(process.env.FALL)), rot = []; let i = 0;
  try { await Promise.all([1, 2, 3, 4].map(async () => { while (i < l.length) { const [n, f] = l[i++]; try { await f(); } catch (e) { rot.push(n); console.error('✗ ' + n + '\n', e); } } })); }
  finally { await browser.close(); server.close(); }
  if (rot.length) process.exit(1); console.log(`vorort-feinschliff-browser (${name}): OK (${l.length} Fälle)`);
})().catch(e => { console.error(e); process.exit(1); });
