// AsbestKit 1.28.1 – Gefährdungsbeurteilung aus einem anderen Projekt: Hinweis und Nachfrage vor dem Drucken, nichts wird umbenannt.
// node tests/gb-projekt-browser.cjs [chromium|firefox|webkit]   SHOTS=<Ordner> für Bilder   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium', GK = 'asbestkit-gb-v1';
(async () => {
  const root = path.join(__dirname, '..');
  const server = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
    const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
    r.writeHead(200, {'content-type': p.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); r.end(fs.readFileSync(f));
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const browser = require('./tempo.cjs')(await playwright[name].launch()), errors = [];
  try {
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: name !== 'firefox', deviceScaleFactor: 2, serviceWorkers: 'block'});
    await ctx.addInitScript(() => { window.__druck = 0; window.print = () => { window.__druck++; }; });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const kopfAuf = async p => { const k = p.locator('#vokopfknopf[aria-expanded=false]'); if (await k.isVisible()) await k.click(); };   // AsbestKit ab 1.32.0: Projekt ist zugeklappt, sobald Proben da sind
    const tippe = async (id, t) => { await kopfAuf(p); await p.fill(id, t); await p.locator(id).dispatchEvent('change'); };
    const gb = k => p.locator(`#tab-gb input[data-gb="${k}"]`), kasten = p.locator('#gbfremd'), druck = p.locator('#gbdruck');
    const gedruckt = () => p.evaluate(() => window.__druck), entwurf = () => p.evaluate(k => localStorage.getItem(k), GK);
    const bild = async n => { if (process.env.SHOTS) await p.screenshot({path: path.join(process.env.SHOTS, n)}); };
    const STD = 'Drucken / als PDF speichern';

    // 1) gleiches Projekt: kein Hinweis, ein Tipp druckt
    await tippe('#vonr', '99.9001'); await tippe('#voobjekt', 'Musterweg 1');
    await p.locator('#voneu button').first().click(); await p.keyboard.press('Escape');
    await p.click('#tabbtn-gb'); assert.equal(await kasten.isVisible(), false);
    assert.equal(await gb('projekt').inputValue(), '99.9001', '1.30.0: Kopf kommt aus „Vor Ort“'); await gb('p_helm').check();   // von Hand geändert: folgt dem Projekt nicht mehr
    await gb('projekt').fill('99.9001'); await gb('objekt').fill('Musterweg 1');
    assert.equal(await kasten.isVisible(), false); await druck.click(); assert.equal(await gedruckt(), 1);
    // Komma statt Punkt oder Objekt im selben Feld ist dasselbe Projekt
    for (const t of ['99,9001', '99.9001 Musterweg 1', '99.9001, Musterweg 1']) { await gb('projekt').fill(t); assert.equal(await kasten.isVisible(), false, t); }
    // andere Nummer, die gleich anfängt, ist ein anderes
    await gb('projekt').fill('99.90012'); assert.equal(await kasten.isVisible(), true); await gb('projekt').fill('99.9001');
    const vorher = await entwurf();

    // 2) Wechsel zu einem neuen Projekt: ohne Nummer nichts zu vergleichen, mit Nummer kommt der Hinweis
    await p.click('#tabbtn-vorort'); await kopfAuf(p); await p.locator('#voprojekte summary').click();
    await Promise.all([p.waitForEvent('load'), p.locator('#voneuprojekt').click()]); await p.locator('#voproben').waitFor();
    await p.click('#tabbtn-gb'); assert.equal(await kasten.isVisible(), false); await p.click('#tabbtn-vorort');
    await tippe('#vonr', '99.9002'); await tippe('#voobjekt', 'Musterweg 2'); await p.click('#tabbtn-gb');
    assert.equal(await kasten.textContent(), 'Diese Beurteilung ist für 99.9001 Musterweg 1. Offen ist gerade das Projekt 99.9002 Musterweg 2. Wird sie noch gebraucht, bitte erst als PDF speichern. Danach „Neue Beurteilung“ wählen.');
    await bild('1-hinweis.png');

    // 3) Drucken fragt einmal nach, der zweite Tipp druckt; der Entwurf bleibt genau, wie er war
    await druck.click(); assert.equal(await gedruckt(), 0); assert.equal(await druck.textContent(), 'Beurteilung für 99.9001 drucken? Nochmal tippen'); await bild('2-nachfrage.png');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nichts ragt seitlich heraus');
    await druck.click(); assert.equal(await gedruckt(), 1); assert.equal(await druck.textContent(), STD);
    assert.equal(await entwurf(), vorher);
    // im Ausdruck steht der Hinweis nicht
    await p.emulateMedia({media: 'print'}); assert.equal(await kasten.isVisible(), false); await p.emulateMedia({media: 'screen'});

    // 4) direkt im Reiter gestartet (Neuladen): Hinweis ist sofort da
    await p.goto(p.url().split('?')[0] + '?ansicht=gb'); assert.equal(await kasten.isVisible(), true); assert.equal(await entwurf(), vorher);

    // 5) offene Nachfrage verfällt, wenn die Nummer passt; „Neue Beurteilung“ räumt den Hinweis weg
    await druck.click(); await gb('projekt').fill('99.9002'); assert.equal(await kasten.isVisible(), false); assert.equal(await druck.textContent(), STD);
    await gb('projekt').fill('99.9001'); assert.equal(await kasten.isVisible(), true);
    await p.click('#gbneu'); await p.click('#gbneu'); assert.equal(await kasten.isVisible(), false); 
    // 1.30.0: … und beginnt mit den Angaben aus „Vor Ort“; Anlass und Risikobereich bleiben offen
    assert.deepEqual([await gb('projekt').inputValue(), await gb('objekt').inputValue()], ['99.9002', 'Musterweg 2']);
    assert.match(await gb('datum').inputValue(), /^\d\d\.\d\d\.\d{4}$/);
    assert.equal(await p.locator('#tab-gb input[type="radio"]:checked').count(), 0);

    // 6) zurück im ersten Projekt passt dessen Beurteilung wieder
    await gb('projekt').fill('99.9001'); assert.equal(await kasten.isVisible(), true);
    await p.click('#tabbtn-vorort'); await kopfAuf(p); await p.locator('#voprojekte summary').click();
    await Promise.all([p.waitForEvent('load'), p.locator('#voprojektliste .auf').first().click()]);
    await p.click('#tabbtn-gb'); assert.equal(await p.evaluate(() => window.asbestkitNr()), '99.9001'); assert.equal(await kasten.isVisible(), false);

    // 7) 1.29.4: Anlass „Brand“ setzt vier Haken; bei anderem Anlass gehen genau diese wieder weg, von Hand gesetzte bleiben
    const an = () => p.evaluate(() => ['g_brand', 'g_statik', 'p_helm', 't_sonder'].map(k => document.querySelector(`#tab-gb input[data-gb="${k}"]`).checked));
    const anlass = w => p.locator(`#tab-gb input[data-gb="anlass"][value="${w}"]`), andere = await p.evaluate(() => [...document.querySelectorAll('#tab-gb input[data-gb="anlass"]')].map(e => e.value).filter(v => v !== 'brand')[0]);
    await gb('p_helm').check(); await anlass('brand').check(); assert.deepEqual(await an(), [true, true, true, true]);
    await anlass(andere).check(); assert.deepEqual(await an(), [false, false, true, false]);
    // 8) 1.29.4: Maßnahmen stehen am Handy ganz da, nicht nach zwei Zeilen abgeschnitten
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#tab-gb textarea')].filter(t => t.offsetParent && t.scrollHeight > t.clientHeight + 1).map(t => t.dataset.gb)), []);
    // 9) 1.30.0: Baujahr und Probenehmer kommen mit; ohne eigene Eingaben folgt die Beurteilung dem Projekt, mit eigener Eingabe bleibt sie
    const kopf = k => p.evaluate(k => { const v = JSON.parse(localStorage.getItem('asbestkit-vorort-v1')); Object.assign(v.kopf, k); localStorage.setItem('asbestkit-vorort-v1', JSON.stringify(v)); }, k);
    const lies = () => Promise.all(['projekt', 'objekt', 'baujahr', 'datum', 'probenehmer'].map(f => gb(f).inputValue()));
    await kopf({baujahr: '1972', probenehmer: 'XY', datum: '2026-12-01'}); await p.reload(); await p.click('#gbneu'); await p.click('#gbneu');
    assert.deepEqual(await lies(), ['99.9001', 'Musterweg 1', '1972', '01.12.2026', 'XY']); await bild('3-neu.png');
    await kopf({baujahr: '', baujahrUnbekannt: true}); await p.reload(); assert.equal(await gb('baujahr').inputValue(), 'unbekannt');
    await p.click('#tabbtn-vorort'); await tippe('#voobjekt', 'Musterweg 1a'); await p.click('#tabbtn-gb'); assert.equal(await gb('objekt').inputValue(), 'Musterweg 1a');
    await gb('objekt').fill('Musterweg 1b'); await p.click('#tabbtn-vorort'); await tippe('#voobjekt', 'Musterweg 1c'); await p.click('#tabbtn-gb'); assert.equal(await gb('objekt').inputValue(), 'Musterweg 1b');
    assert.deepEqual(errors, []);
    console.log('ok gb-projekt', name);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
