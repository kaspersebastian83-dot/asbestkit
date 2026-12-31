// AsbestKit 1.20.0 – Pflichtfelder in „Vor Ort“ gelb wie in LabelKit: leer gelb, ausgefüllt normal, nichts blockiert.
// node tests/vorort-pflicht-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const shots = process.env.SHOTS || '';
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
    const ctx = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: name !== 'firefox', deviceScaleFactor: 1, colorScheme: 'light'});
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const gelb = loc => loc.evaluate(e => getComputedStyle(e).backgroundColor === 'rgb(255, 248, 225)');
    // Projekt-Nr. leer → gelb, ausgefüllt → normal
    assert.equal(await gelb(page.locator('#vonr')), true, 'Projekt-Nr. leer gelb');
    await page.fill('#vonr', '99.9003');
    assert.equal(await gelb(page.locator('#vonr')), false, 'Projekt-Nr. ausgefüllt normal');
    await page.fill('#vonr', '');
    assert.equal(await gelb(page.locator('#vonr')), true);
    await page.fill('#vonr', '99.9003'); await page.fill('#voobjekt', 'Musterweg 3'); await page.locator('#voobjekt').dispatchEvent('change');
    // neue Einheit: alle Pflichtfelder gelb, schon vor der Stufe
    await page.getByRole('button', {name: '+ Einheit', exact: true}).click();
    const blatt = page.locator('#voblatt');
    const pf = l => blatt.locator('.pf', {has: page.locator(`xpath=./span[1][normalize-space(text())="${l}"]`)});
    assert.match(await page.locator('#voblatt-st').textContent(), /Stufe fehlt/);
    for (const l of ['Raum / Ort', 'Bauteil / Material', 'Trefferwahrscheinlichkeit', 'Bindung', 'Zustand'])
      assert.match(await pf(l).getAttribute('class'), /\bfehlt\b/, l + ' gelb');
    assert.equal(await gelb(blatt.locator('input[data-f="raum"]')), true);
    assert.equal(await gelb(pf('Bindung')), true, 'Auswahlfeld als Fläche gelb');
    assert.doesNotMatch(await pf('Foto-Nr. (andere Kamera)').getAttribute('class'), /fehlt/, 'freiwillig bleibt normal');
    if (shots) await page.screenshot({path: path.join(shots, `pflicht-neu-${name}.png`)});
    // 1.20.0: ohne Vorschlag die 6 häufigsten Matrizes, Rest hinter „Andere Matrix wählen“
    assert.equal(await blatt.locator('[data-mxchips] .chips [data-umx]').count(), 6);
    assert.equal(await blatt.locator('[data-mxanders]').count(), 0, '„passt nichts“ erst in der offenen Liste');
    // beim Tippen geht Gelb sofort weg (Karte zeichnet nicht neu)
    await blatt.locator('input[data-f="name"]').fill('Fliesenkleber');
    // 1.18.0: Matrix-Vorschlag folgt dem Text beim Tippen; 1.20.0: groß mit „✓ Übernehmen“, Liste eingeklappt
    assert.equal(await blatt.locator('[data-umx].vorschlag').getAttribute('data-umx'), 'Putze / Spachtelmassen');
    await blatt.locator('input[data-f="name"]').fill('Bitumenkleber');
    assert.equal(await blatt.locator('[data-umx].vorschlag').getAttribute('data-umx'), 'Bituminöse Proben / Kleber');
    // 1.30.0: Rohrdämmung ist kein Asbestzement-Rohr – beide Matrizes anbieten, keine vorwählen; echte Rohre bleiben Faserzement
    const umx = () => blatt.locator('[data-mxchips] [data-umx]').evaluateAll(l => l.map(b => b.dataset.umx + (b.getAttribute('aria-pressed') === 'true' ? '!' : ''))), DI = 'Rohrisolierungen (Diatomeen-Basis)', GI = 'Rohrisolierungen (Gips-Basis)';
    for (const [t, soll] of [['Rohrdämmungen', [DI, GI]], ['Dämmung an Heizungsrohren', [DI, GI]], ['Rohrisolierung', [DI, GI]], ['Rohrisolierung Gips', [GI]], ['Rohrdämmung Kieselgur', [DI]], ['Abwasserrohr', ['Faserzementprodukte (z.B. Eternit)']]]) {
      await blatt.locator('input[data-f="name"]').fill(t); assert.deepEqual(await umx(), soll, t);
      if (shots && t === 'Rohrdämmungen') await page.screenshot({path: path.join(shots, `rohr-${name}.png`)});
    }
    await blatt.locator('input[data-f="name"]').fill('Rohrdämmungen'); await blatt.locator('[data-mxmehr]').click(); assert.deepEqual((await umx()).slice(0, 2), [DI, GI]); assert.equal((await umx()).length, 16); await blatt.locator('[data-mxzu]').click();
    await blatt.locator('[data-umx]').nth(1).click(); assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')))).e.slice(-1)[0].matrix, GI);
    await blatt.locator('[data-mxchips] button').filter({hasText: 'ändern'}).click(); await blatt.locator('[data-mxchips] [aria-pressed="true"]').click(); if (await blatt.locator('[data-mxzu]').count()) await blatt.locator('[data-mxzu]').click();
    await blatt.locator('input[data-f="name"]').fill('Fliesenkleber');
    assert.equal(await blatt.locator('[data-mxchips] .chips').count(), 0);
    assert.match(await blatt.locator('.mx-vor').textContent(), /Vorschlag aus „Fliesenkleber“Putz \/ Spachtel/);
    await blatt.locator('[data-mxmehr]').click();
    assert.equal(await blatt.locator('.chips [data-umx]').count(), 16);
    assert.equal(await blatt.locator('.chips [data-umx]').first().getAttribute('data-umx'), 'Putze / Spachtelmassen', 'Vorschlag zuerst');
    assert.equal(await blatt.locator('.chips [data-mxanders]').count(), 1);
    await blatt.locator('[data-mxzu]').click();
    assert.equal(await blatt.locator('[data-mxchips] .chips').count(), 0, 'wieder eingeklappt');
    // 1.20.0: Bauteil und Matrix in einem Feld – Text allein reicht nicht, es braucht einen Chip
    assert.match(await pf('Bauteil / Material').getAttribute('class'), /fehlt/);
    assert.equal(await blatt.locator('[data-matrixfeld] input[data-f="name"]').count(), 1, 'Textfeld im selben Feld');
    await blatt.locator('[data-p="80"]').click();
    assert.doesNotMatch(await pf('Trefferwahrscheinlichkeit').getAttribute('class'), /fehlt/);
    assert.match(await page.locator('#voblatt-st').textContent(), /Fast fertig – Raum, Bindung, Zustand und Matrix fehlen/);
    await blatt.locator('[data-uk="bindung"][data-o="fest gebunden"]').click();
    assert.equal(await gelb(pf('Bindung')), false);
    assert.equal(await gelb(pf('Zustand')), true);
    if (shots) await page.screenshot({path: path.join(shots, `pflicht-halb-${name}.png`)});
    await blatt.locator('[data-ugs="raum"][data-w="EG"]').click();
    await blatt.locator('[data-urm="raum"][data-w="Flur"]').click();
    await blatt.locator('[data-uk="zustand"][data-o="intakt"]').click();
    assert.equal(await gelb(blatt.locator('[data-matrixfeld]')), true, 'Bauteil / Material gelb ohne Chip');
    await blatt.locator('[data-umx].vorschlag').click();
    assert.match(await page.locator('#voblatt-st').textContent(), /Vollständig/);
    assert.equal(await blatt.locator('.pf.fehlt').count(), 0, 'nichts mehr gelb');
    // Chip ohne Text: Kurzname wird Bauteil (Etikett), Text bleibt freiwillig
    await blatt.locator('input[data-f="name"]').fill('');
    assert.match(await page.locator('#voblatt-st').textContent(), /Vollständig/);
    assert.match(await page.locator('#voblatt-u').textContent(), /Putz \/ Spachtel/);
    assert.match(await page.locator('.vz').first().textContent(), /Einheit 1 · Putz \/ Spachtel/);
    const V = () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')).e[0]);
    await blatt.locator('input[data-f="name"]').fill('Fliesenkleber Bad');
    assert.match(await page.locator('.vz').first().textContent(), /Einheit 1 · Fliesenkleber Bad.*Putz\s\/ Spachtel/);
    // „passt nichts …“: Material ohne passende Matrix → Text Pflicht, keine Matrix an LabelKit
    await blatt.locator('input[data-f="name"]').fill('');
    await blatt.locator('[data-mxaendern]').click();
    assert.equal(await blatt.locator('.chips [data-umx][aria-pressed="true"]').getAttribute('data-umx'), 'Putze / Spachtelmassen');
    await blatt.locator('[data-mxanders]').click();
    assert.match(await blatt.locator('[data-mxgew]').textContent(), /Passt nichtsMatrix wählst du in LabelKit/);
    assert.match(await page.locator('#voblatt-st').textContent(), /Fast fertig – Bauteil fehlt/);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.f), 'name', 'Textfeld bekommt den Fokus');
    if (shots) await page.screenshot({path: path.join(shots, `anderes-${name}.png`)});
    await blatt.locator('input[data-f="name"]').fill('Brandschutzklappe Dichtband');
    assert.match(await page.locator('#voblatt-st').textContent(), /Vollständig/);
    let x = await V(); assert.equal(x.matrix, ''); assert.equal(x.mxanders, true);
    assert.doesNotMatch(await page.locator('.vz').first().textContent(), /Putz/);
    // Einheit mit „passt nichts“, deren Text zu einer Matrix passt (wie „Deckenputz hinten“): Vorschlag bleibt sichtbar
    await blatt.locator('input[data-f="name"]').fill('Deckenputz hinten');
    assert.match(await blatt.locator('[data-mxchips] .mx-link').textContent(), /Vorschlag übernehmen: Putz \/ Spachtel/);
    await blatt.locator('[data-mxchips] .mx-link').click();
    assert.match(await blatt.locator('[data-mxgew]').textContent(), /Putz \/ Spachtel/);
    x = await V(); assert.equal(x.matrix, 'Putze / Spachtelmassen'); assert.equal('mxanders' in x, false);
    await blatt.getByRole('button', {name: '✓ Fertig'}).click();
    // Protokollkopf: Datum vorbelegt, Labor und Probenehmer leer → gelb
    await page.locator('#voprot > summary').click();
    const kopf = k => page.locator(`#voprotfelder [data-pflicht="${k}"]`);
    assert.doesNotMatch(await kopf('datum').getAttribute('class'), /fehlt/);
    assert.match(await kopf('labor').getAttribute('class'), /fehlt/);
    assert.match(await kopf('probenehmer').getAttribute('class'), /fehlt/);
    assert.equal(await gelb(page.locator('input[data-kk="labor"]')), true);
    await page.fill('input[data-kk="labor"]', 'Musterlabor');
    assert.doesNotMatch(await kopf('labor').getAttribute('class'), /fehlt/);
    await page.fill('input[data-kk="datum"]', '');
    assert.match(await kopf('datum').getAttribute('class'), /fehlt/);
    if (shots) await page.screenshot({path: path.join(shots, `pflicht-kopf-${name}.png`)});
    // Haufwerk: Bezeichnung und Volumen gelb, nur das Volumen-Eingabefeld
    await page.locator('#vokacheln [data-art="p"]').click();
    await page.getByRole('button', {name: '+ Haufwerk', exact: true}).click();
    assert.match(await pf('Bezeichnung').getAttribute('class'), /fehlt/);
    assert.equal(await gelb(blatt.locator('input[data-f="vol"]')), true);
    assert.equal(await gelb(blatt.locator('input[data-f="t"]')), false);
    await blatt.locator('input[data-f="vol"]').fill('50');
    assert.equal(await gelb(blatt.locator('input[data-f="vol"]')), false);
    assert.deepEqual(errors, []);
    console.log(`ok ${name}: Pflichtfelder gelb wie LabelKit`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
