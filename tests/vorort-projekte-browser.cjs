// AsbestKit 1.26.0 – jedes Projekt hat seine eigene Liste (Einheiten, Protokoll, Checkliste, Fotos). Beim Wechseln geht nichts verloren.
// node tests/vorort-projekte-browser.cjs [chromium|firefox|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const VK = 'asbestkit-vorort-v1', CK = 'asbestkit-checkliste-v1', PK = 'asbestkit-liste:';
const kopf = o => Object.assign({nr: '', objekt: '', datum: '2026-12-01', auftraggeber: 'Musterverwaltung', probenehmer: 'XY', labor: 'Musterlabor', anlass: [], anlassSonstiges: '', baujahr: '1970', baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []}, o);
// Stand aus 1.25.0: eine Liste ohne Kennung
const ALT = {projekt: '99.9001 Musterweg 1', listeObjekt: '99.9001 Musterweg 1', n: 2, uid: 'ak-test-aaaaa', kopf: kopf({nr: '99.9001', objekt: 'Musterweg 1'}),
  e: [1, 2].map(id => ({id, typ: 'a', name: 'Wandputz ' + id, raum: 'EG Flur', p: 98, bindung: 'fest gebunden', zustand: ['intakt'], k: 2, matrix: 'Putze / Spachtelmassen'}))};
const HAKEN = {typ: 'w', objekt: '99.9001 Musterweg 1', s: {w: {d1: 'p', b1: 'k'}, i: {}, k: {}}};
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const url = `http://127.0.0.1:${server.address().port}/?ansicht=vorort`;
  const browser = require('./tempo.cjs')(await playwright[name].launch()), errors = [];
  const neu = async (v, c) => {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: name !== 'firefox', deviceScaleFactor: 1, serviceWorkers: 'block'});
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); await page.goto(url);
    if (v) { await page.evaluate(([a, b, v, c]) => { localStorage.setItem(a, v); localStorage.setItem(b, c); }, [VK, CK, JSON.stringify(v), JSON.stringify(c || {})]); await page.reload(); }
    return page;
  };
  const V = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), VK), C = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), CK);
  const ab = p => p.evaluate(k => Object.keys(localStorage).filter(x => x.startsWith(k)).map(x => JSON.parse(localStorage.getItem(x))), PK);
  const nach = async (p, tun) => { await Promise.all([p.waitForEvent('load'), tun()]); await p.locator('#voproben').waitFor(); };
  const kopfAuf = async p => { const k = p.locator('#vokopfknopf[aria-expanded=false]'); if (await k.isVisible()) await k.click(); };   // AsbestKit ab 1.32.0: Projekt ist zugeklappt, sobald Proben da sind
  const tippe = async (p, id, t) => { await kopfAuf(p); await p.fill(id, t); await p.locator(id).dispatchEvent('change'); };
  try {
    // 1) Liste aus 1.25.0 bleibt, wie sie ist, und bekommt nur eine Kennung
    const p = await neu(ALT, HAKEN);
    let v = await V(p); assert.match(v.lid, /^l-/); const {lid, ...rest} = v; assert.deepEqual(rest, ALT);
    await p.locator('.vz').first().locator('.vz-auf').click();
    await p.locator('input[data-foto="galerie"]').setInputFiles({name: 'a.png', mimeType: 'image/png', buffer: PNG});
    await p.waitForFunction(k => (JSON.parse(localStorage.getItem(k)).e[0].fotos || []).length === 1, VK); await p.keyboard.press('Escape');

    // 2) „+ Neues Projekt“: leere Liste, Probenehmer und Labor bleiben, das alte liegt daneben
    assert.equal(await p.locator('#voprojekte summary').textContent(), 'Anderes Projekt anfangen');
    await kopfAuf(p); await p.locator('#voprojekte summary').click(); await nach(p, () => p.locator('#voneuprojekt').click());
    v = await V(p); assert.equal(v.e.length, 0); assert.equal(v.kopf.nr, ''); assert.equal(v.kopf.probenehmer, 'XY'); assert.equal(v.kopf.auftraggeber, ''); assert.notEqual(v.lid, lid);
    assert.deepEqual((await C(p)).s.w, {});
    assert.equal(await p.locator('#voprojekte summary').textContent(), 'Andere Projekte (1)');
    let l = await ab(p); assert.equal(l.length, 1); assert.equal(l[0].v.e.length, 2); assert.deepEqual(l[0].c, HAKEN);
    await tippe(p, '#vonr', '99,9002'); await p.locator('#voneu button').first().click(); await p.keyboard.press('Escape');

    // 3) zurück zum ersten: Einheiten, Protokoll, Checkliste und Foto sind wieder da
    await kopfAuf(p); await p.locator('#voprojekte summary').click(); assert.match(await p.locator('#voprojektliste').textContent(), /99\.9001 Musterweg 1.*2 Einheiten, 1 Foto, Checkliste/);
    await nach(p, () => p.locator('#voprojektliste .auf').click());
    v = await V(p); assert.equal(v.lid, lid); assert.equal(v.e.length, 2); assert.equal(v.kopf.auftraggeber, 'Musterverwaltung'); assert.deepEqual((await C(p)).s, HAKEN.s);
    await p.locator('.vz').first().locator('.vz-auf').click(); await p.waitForFunction(() => { const i = document.querySelector('img[data-fkey]'); return i && i.src.startsWith('blob:'); }); await p.keyboard.press('Escape');
    l = await ab(p); assert.equal(l.length, 1); assert.equal(l[0].v.kopf.nr, '99.9002');

    // 4) andere Nummer über die Liste getippt: „öffnen“ statt löschen, die alte behält ihren Namen
    await tippe(p, '#vonr', '99.9002');
    assert.match(await p.locator('#vofremd button[data-fo="neu"]').textContent(), /99\.9002 öffnen \(1 Einheit\)/);
    await nach(p, () => p.locator('#vofremd button[data-fo="neu"]').click());
    assert.equal((await V(p)).e.length, 1); l = await ab(p); assert.equal(l.length, 1); assert.equal(l[0].v.projekt, '99.9001 Musterweg 1'); assert.equal(l[0].v.kopf.objekt, 'Musterweg 1'); assert.equal(l[0].v.e.length, 2);
    await tippe(p, '#vonr', '99.9003'); await tippe(p, '#voobjekt', 'Musterweg 3');
    await nach(p, () => p.locator('#vofremd button[data-fo="neu"]').click());
    v = await V(p); assert.equal(v.projekt, '99.9003 Musterweg 3'); assert.equal(v.e.length, 0); assert.equal(await p.locator('#vofremd').isVisible(), false);
    l = await ab(p); assert.deepEqual(l.map(x => x.v.kopf.nr).sort(), ['99.9001', '99.9002']);

    // 5) leere Liste, Nummer eines vorhandenen Projekts: wird angeboten, das leere bleibt nicht als Dublette liegen
    await tippe(p, '#vonr', '99.9001'); assert.match(await p.locator('#vofremd').textContent(), /Zu 99\.9001 gibt es hier schon eine Liste: 2 Einheiten, 1 Foto, Checkliste/);
    await nach(p, () => p.locator('#vofremd button[data-fo="da"]').click());
    assert.equal((await V(p)).lid, lid); assert.deepEqual((await ab(p)).map(x => x.v.kopf.nr), ['99.9002']);

    // 6) „Liste leeren“ gilt nur für die offene
    await p.locator('#voleeren').click(); await p.locator('#voleeren').click();
    assert.equal((await V(p)).e.length, 0); assert.equal((await V(p)).lid, lid); assert.equal((await ab(p))[0].v.e.length, 1);

    // 7) Speicher voll: Wechsel bricht ab, beide Listen unverändert
    await p.locator('#voneu button').first().click(); await p.keyboard.press('Escape');
    const vorher = await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
    await p.evaluate(k => { const s = Storage.prototype.setItem; let n = 0; Storage.prototype.setItem = function (a, b) { if (a === k && ++n > 1) throw new DOMException('voll', 'QuotaExceededError'); return s.call(this, a, b); }; }, VK);
    await kopfAuf(p); if (!await p.locator('#voprojektliste .auf').isVisible()) await p.locator('#voprojekte summary').click();
    await p.locator('#voprojektliste .auf').click();
    assert.match(await p.locator('#vowmeld').textContent(), /Es ist nichts verloren/);
    assert.equal(await p.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), vorher);
    await p.context().close();

    // 8) zwei Tabs: wechselt einer, zieht der andere nach und überschreibt nichts
    const a = await neu(ALT, HAKEN), b = await a.context().newPage(); b.on('pageerror', e => errors.push(e.message)); await b.goto(url);
    await kopfAuf(b); await b.locator('#voprojekte summary').click();
    await Promise.all([a.waitForEvent('load'), nach(b, () => b.locator('#voneuprojekt').click())]);
    assert.equal(await a.locator('.vz').count(), 0); assert.equal((await ab(a))[0].v.e.length, 2);
    // … auch wenn die Nachricht ausbleibt: die Eingabe landet bei der abgelegten Liste, nicht in der offenen
    await b.evaluate(k => { const o = Object.keys(localStorage).find(x => x.startsWith(k)); window.__o = o; }, PK);
    await a.evaluate(([v]) => { const d = JSON.parse(localStorage.getItem(v)); d.lid = 'l-anders'; localStorage.setItem(v, JSON.stringify(d)); }, [VK]);
    await Promise.all([a.waitForEvent('load'), a.locator('#voneu button').first().click()]);
    v = await V(a); assert.equal(v.lid, 'l-anders'); assert.equal(v.e.length, 0); assert.deepEqual((await ab(a)).map(x => x.v.e.length).sort(), [1, 2]);
    await a.context().close();

    // 9) Checkliste vor den Einträgen: „neu beginnen“ legt die Häkchen als eigenes Projekt ab
    const c = await neu(Object.assign({}, ALT, {e: [], n: 0, uid: undefined}), HAKEN);
    await tippe(c, '#vonr', '99.9005'); await tippe(c, '#voobjekt', ''); await c.locator('#tabbtn-cl').click();
    await Promise.all([c.waitForEvent('load'), c.locator('#clobjekt button[data-o="neu"]').click()]);
    assert.deepEqual((await C(c)).s.w, {}); assert.equal((await V(c)).kopf.nr, '99.9005'); l = await ab(c); assert.equal(l.length, 1); assert.equal(l[0].v.projekt, '99.9001 Musterweg 1'); assert.deepEqual(l[0].c.s, HAKEN.s);
    await c.context().close();

    // 10) Frage zum Objekt noch offen (oben schon 99.9002) und beim Umschalten „Ja“ zu 99.9007: die Liste wird unter 99.9001 abgelegt, nicht unter 99.9002 (Codex #33)
    const d = await neu(ALT, HAKEN); await tippe(d, '#vonr', '99.9002');
    assert.match(await d.evaluate(() => asbestkitWechsel.hinweis('99.9007')), /Hier ist es 99\.9001 Musterweg 1 \(2 Einheiten, bleibt gespeichert\)/);
    await Promise.all([d.waitForEvent('load'), d.evaluate(() => { asbestkitWechsel.oeffnen('99.9007'); })]); await d.locator('#voproben').waitFor();
    assert.equal((await V(d)).kopf.nr, '99.9007'); l = await ab(d); assert.equal(l.length, 1); assert.equal(l[0].v.projekt, '99.9001 Musterweg 1'); assert.equal(l[0].v.kopf.nr, '99.9001'); assert.equal(l[0].v.kopf.objekt, 'Musterweg 1');
    // zurück, Nummer oben gelöscht: „Ja“ zu einem anderen Projekt nummeriert die Einträge nicht um, „Ja“ zu ihrem eigenen stellt den Kopf wieder her
    await Promise.all([d.waitForEvent('load'), d.evaluate(() => { asbestkitWechsel.oeffnen('99.9001'); })]); await d.locator('#voproben').waitFor(); assert.equal((await V(d)).e.length, 2);
    await tippe(d, '#vonr', ''); await d.evaluate(() => { asbestkitWechsel.oeffnen('99.9001'); }); assert.equal((await V(d)).projekt, '99.9001 Musterweg 1'); assert.equal(await d.locator('#vofremd').isVisible(), false); assert.equal((await ab(d)).length, 0);
    await tippe(d, '#vonr', ''); await Promise.all([d.waitForEvent('load'), d.evaluate(() => { asbestkitWechsel.oeffnen('99.9008'); })]); await d.locator('#voproben').waitFor();
    assert.equal((await V(d)).e.length, 0); assert.equal((await ab(d))[0].v.projekt, '99.9001 Musterweg 1');
    // 11) Einträge noch 99.9001, oben und Häkchen schon 99.9002: Wechsel zu einem dritten Projekt mit eigener Checkliste verliert die Häkchen von 99.9002 nicht (Codex #33)
    const H2 = {typ: HAKEN.typ, objekt: '99.9002 Musterweg 2', s: {w: Object.assign({}, HAKEN.s.w), i: {}, k: {}}}, H3 = Object.assign({}, HAKEN, {objekt: '99.9003 Musterweg 3'});
    const leer = (nr, o) => ({projekt: nr + ' ' + o, listeObjekt: nr + ' ' + o, e: [], n: 0, kopf: Object.assign({}, ALT.kopf, {nr, objekt: o}), verlauf: {}});
    for (const fall of ['eigene', 'vorhandene', 'neu', 'selbst']) {
      const f = await neu(ALT, HAKEN);
      await f.evaluate(([ck, pk, h2, h3, l2, l3, fall]) => { const z = '2026-01-02T10:00:00.000Z';
        localStorage.setItem(pk + 'l-3', JSON.stringify({v: Object.assign(l3, {lid: 'l-3'}), c: h3, zeit: z}));
        if (fall === 'vorhandene' || fall === 'selbst') localStorage.setItem(pk + 'l-2', JSON.stringify({v: Object.assign(l2, {lid: 'l-2'}), c: null, zeit: z}));
        localStorage.setItem(ck, JSON.stringify(h2)); }, [CK, PK, H2, H3, leer('99.9002', 'Musterweg 2'), leer('99.9003', 'Musterweg 3'), fall]);
      await f.reload(); await f.locator('#voproben').waitFor(); await tippe(f, '#vonr', '99.9002'); await tippe(f, '#voobjekt', 'Musterweg 2');
      const ziel = {neu: '99.9007', selbst: '99.9002'}[fall] || '99.9003';
      await Promise.all([f.waitForEvent('load'), f.evaluate(z => { asbestkitWechsel.oeffnen(z); }, ziel)]); await f.locator('#voproben').waitFor();
      l = await ab(f); const von = n => l.filter(x => x.v.projekt.startsWith(n));
      assert.equal((await V(f)).kopf.nr, ziel, fall); assert.equal(von('99.9001').length, 1); assert.equal(von('99.9001')[0].v.e.length, 2);
      if (fall === 'selbst') { assert.equal(von('99.9002').length, 0); assert.deepEqual((await C(f)).s, H2.s); }
      else { assert.equal(von('99.9002').length, 1, fall); assert.deepEqual(von('99.9002')[0].c, H2); assert.deepEqual((await C(f)).s.w, fall === 'neu' ? {} : H3.s.w); }
      await f.context().close();
    }
    // 12) nur das Protokoll ausgefüllt (Anlass, Entnahme, Labor …), noch keine Einträge: bleibt beim Wechsel erhalten, auch bei gleicher oder ohne Nummer; unberührte Listen werden nicht abgelegt (Codex #33)
    for (const [feld, wert] of [['anlassSonstiges', 'Wasserschaden'], ['entnahmeSonstiges', 'Bohrkern'], ['entnahme', ['Bruchstück']], ['labor', 'Anderes Labor'], ['datum', '2026-12-05'], ['versiegelt', true]]) {
      const g = await neu(Object.assign({}, ALT, {e: [], n: 0, uid: undefined, kopf: kopf({auftraggeber: '', baujahr: ''}), projekt: '', listeObjekt: ''}));
      await g.evaluate(() => { asbestkitWechsel.oeffnen('99.9004'); }); await Promise.all([g.waitForEvent('load'), g.evaluate(() => { asbestkitWechsel.oeffnen('99.9005'); })]); await g.locator('#voproben').waitFor();
      await g.evaluate(([vk, f, w]) => { const v = JSON.parse(localStorage.getItem(vk)); v.kopf[f] = w; localStorage.setItem(vk, JSON.stringify(v)); }, [VK, feld, wert]); await g.reload(); await g.locator('#voproben').waitFor();
      await Promise.all([g.waitForEvent('load'), g.evaluate(() => { asbestkitWechsel.oeffnen('99.9006'); })]); await g.locator('#voproben').waitFor();
      l = (await ab(g)).filter(x => x.v.kopf.nr === '99.9005'); assert.equal(l.length, 1, feld); assert.deepEqual(l[0].v.kopf[feld], wert);
      // 99.9006 ist unberührt: zurück zu 99.9005 ohne Rest, das Protokoll ist wieder da
      await Promise.all([g.waitForEvent('load'), g.evaluate(() => { asbestkitWechsel.oeffnen('99.9005'); })]); await g.locator('#voproben').waitFor();
      assert.deepEqual((await V(g)).kopf[feld], wert); assert.equal((await ab(g)).filter(x => x.v.kopf.nr === '99.9006').length, 0);
      await g.context().close();
    }
    const h = await neu(); await tippe(h, '#voobjekt', 'Musterweg 9'); await h.locator('#tabbtn-cl').click(); await h.evaluate(() => document.querySelector('#tabbtn-vorort').click());
    await h.evaluate(() => { document.querySelector('#voprojekte').open = true; document.querySelector('#voprojekte').hidden = false; });
    await Promise.all([h.waitForEvent('load'), h.locator('#voneuprojekt').click()]); await h.locator('#voproben').waitFor();
    l = await ab(h); assert.equal(l.length, 1); assert.equal(l[0].v.kopf.objekt, 'Musterweg 9'); await h.context().close();
    // 12) 1.30.0: Solange die Objekt-Frage offen ist, kommt nichts Neues in die alte Liste. Die Frage steht bei „+ Einheit“, nach der Antwort geht es von selbst weiter
    const F3 = '#vofremd3', nn = async x => (await V(x)).e.map(e => e.name);
    for (const weg of ['einheit', 'haufwerk', 'rechner', 'checkliste']) for (const wahl of ['gleich', 'neu']) {
      const m = weg + '/' + wahl, q = await neu(ALT, {}); await tippe(q, '#vonr', '99.9002');
      assert.equal(await q.locator(F3).isVisible(), false, m + ': Frage erst nach dem Tippen');
      if (weg === 'einheit') await q.locator('#voneu [data-neu="a"]').click();
      if (weg === 'haufwerk') { await q.locator('#vokacheln [data-art="p"]').click(); await q.locator('#voneu [data-neu="p"]').click(); }
      if (weg === 'rechner') { await q.locator('#tabbtn-rechner').click(); await q.fill('#rname', 'Estrich Keller'); await q.locator('#rvorort').click(); }
      if (weg === 'checkliste') { await q.locator('#tabbtn-cl').click(); await q.locator('#tab-cl [data-typ="w"]').click(); await q.locator('#clliste .pkt button').first().click(); await q.locator('#clvorort').click(); }
      assert.equal(await q.locator(F3).isVisible(), true, m); assert.match(await q.locator(F3).textContent(), /^Noch keine Probe angelegt\. Die Liste gehört zu 99\.9001 Musterweg 1, oben steht jetzt 99\.9002 Musterweg 1\./);
      assert.equal((await V(q)).e.length, 2, m + ': nichts angelegt');
      if (process.env.SHOTS && m === 'einheit/gleich') await q.screenshot({path: path.join(process.env.SHOTS, 'frage-' + name + '.png')});
      const wb = q.locator(F3 + ' button[data-fo="' + wahl + '"]'); if (wahl === 'neu') await nach(q, () => wb.click()); else await wb.click();
      v = await V(q); assert.equal(v.listeObjekt, '99.9002 Musterweg 1', m); assert.equal(v.e.length, wahl === 'neu' ? 1 : 3, m); assert.equal(await q.locator(F3).isVisible(), false, m);
      const x = v.e[v.e.length - 1]; assert.equal(x.typ, weg === 'haufwerk' ? 'p' : 'a', m); if (weg === 'rechner') assert.equal(x.name, 'Estrich Keller', m); if (weg === 'checkliste') assert.ok(x.name, m);
      l = await ab(q); assert.equal(l.length, wahl === 'neu' ? 1 : 0, m); if (wahl === 'neu') { assert.equal(l[0].v.projekt, '99.9001 Musterweg 1'); assert.equal(l[0].v.e.length, 2); }
      await q.reload(); await q.locator('#voproben').waitFor(); assert.equal((await V(q)).e.length, v.e.length, m + ': beim Neuladen nicht noch einmal'); await q.context().close();
    }
    // Nummer wieder zurückgesetzt: Frage weg, auch später kommt nichts nach. Ein Projektwechsel über die Liste nimmt die offene Probe nicht mit
    const z = await neu(ALT, {}); await tippe(z, '#vonr', '99.9002'); await z.locator('#voneu [data-neu="a"]').click(); await tippe(z, '#vonr', '99.9001');
    assert.equal(await z.locator(F3).isVisible(), false); assert.deepEqual(await nn(z), ['Wandputz 1', 'Wandputz 2']);
    await tippe(z, '#vonr', '99.9002'); await z.locator('#voneu [data-neu="a"]').click(); await kopfAuf(z); await z.locator('#voprojekte summary').click(); await nach(z, () => z.locator('#voneuprojekt').click());
    assert.equal((await V(z)).e.length, 0); await z.context().close();
    const br = await d.evaluate(() => document.documentElement.scrollWidth); assert.ok(br <= 390, 'kein waagerechtes Scrollen: ' + br);
    assert.deepEqual(errors, []);
    console.log(`vorort-projekte-browser (${name}): OK`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
