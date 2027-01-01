// AsbestKit 1.16.0 – „Sichern (ZIP)“: Übergabedatei, Liste und alle Fotos als eine ZIP-Datei (Download), zählt nicht als übergeben/geteilt.
// node tests/vorort-sichern-browser.cjs [chromium|webkit]   (nur erfundene Werte – das Repo ist öffentlich)
const assert = require('node:assert/strict');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');
const playwright = require('playwright');
const name = process.argv[2] || 'chromium';
const V0 = {projekt: '99.9002 Musterweg 1', e: [{id: 1, typ: 'a', name: 'Wandputz', p: 80, k: 4, raum: 'EG Flur', bindung: 'fest gebunden', zustand: ['intakt']},
  {id: 2, typ: 'a', name: 'Fliesenkleber', p: 50, k: 0, raum: '1. OG Bad', bindung: 'fest gebunden', zustand: ['intakt']}], n: 2, listeObjekt: '99.9002 Musterweg 1',
  kopf: {nr: '99.9002', objekt: 'Musterweg 1', datum: '2026-12-15', auftraggeber: '', probenehmer: 'Abc', labor: 'Testlabor', anlass: [], anlassSonstiges: '', baujahr: '',
    baujahrUnbekannt: false, schutz: [], entnahme: [], entnahmeSonstiges: '', verpackung: [], versiegelt: false, lage: []}};
const kopfAuf = async p => { const k = p.locator('#vokopfknopf[aria-expanded=false]'); if (await k.isVisible()) await k.click(); };   // 1.32.0: Projekt ist zugeklappt, sobald Proben da sind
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
    const ctx = await browser.newContext({acceptDownloads: true, viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 1});
    await ctx.addInitScript(v => { if (!sessionStorage.getItem('start')) { sessionStorage.setItem('start', '1'); localStorage.setItem('asbestkit-vorort-v1', v); } }, JSON.stringify(V0));
    // Teilen abfangen: Dateinamen, Typen und den Inhalt der JSON merken
    await ctx.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = async d => { window.__geteilt = await Promise.all((d.files || []).map(async f => ({name: f.name, type: f.type, size: f.size, text: f.type === 'application/json' ? await f.text() : ''}))); };
    });
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/?ansicht=vorort`);
    const V = () => page.evaluate(() => JSON.parse(localStorage.getItem('asbestkit-vorort-v1')));
    const dbAnzahl = () => page.evaluate(() => new Promise(ok => { const r = indexedDB.open('asbestkit-fotos', 1); r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').count(); q.onsuccess = () => { ok(q.result); r.result.close(); }; }; }));
    // echtes kleines JPEG im Browser malen
    const jpg = async farbe => Buffer.from(await page.evaluate(f => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, 64, 48); return c.toDataURL('image/jpeg', .8).split(',')[1]; }, farbe), 'base64');
    const bild = async (n, farbe) => ({name: n, mimeType: 'image/jpeg', buffer: await jpg(farbe)});

    const blatt = page.locator('#voblatt');
    // zwei Fotos an Einheit 1, eins an Einheit 2
    await page.locator('.vz').first().locator('.vz-auf').click();
    await blatt.locator('input[data-foto="galerie"]').setInputFiles([await bild('a.jpg', '#a39b8f'), await bild('b.jpg', '#c9c2b5')]);
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto img[src^="blob:"]').length === 2);
    await page.keyboard.press('Escape');
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('input[data-foto="kamera"]').setInputFiles(await bild('image.jpg', '#6d655b'));
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto img[src^="blob:"]').length === 1);
    await page.keyboard.press('Escape');
    const knopf = page.locator('#vosichern');
    // Objektwechsel offen (Codex #17): keine Sicherung unter fremder Projekt-Nr.
    await kopfAuf(page); await page.fill('#voobjekt', 'Anderer Weg 2'); await page.locator('#voobjekt').dispatchEvent('change');
    let dlFremd = false; const merk = () => { dlFremd = true; }; page.on('download', merk);
    await knopf.click(); assert.match(await knopf.textContent(), /Erst Objekt klären/);
    await page.waitForTimeout(500); assert.equal(dlFremd, false); page.off('download', merk);
    await kopfAuf(page); await page.fill('#voobjekt', 'Musterweg 1'); await page.locator('#voobjekt').dispatchEvent('change');
    await page.waitForTimeout(2700);
    assert.equal(await knopf.isVisible(), true);
    const kb = await knopf.boundingBox(); assert.ok(kb.height >= 40, 'Knopf groß genug');
    // Foto kommt während der Sicherung dazu (Codex #17): gemerkt wird der Stand beim Start
    await page.evaluate(() => { const ab = Blob.prototype.arrayBuffer; window.__abAlt = ab; Blob.prototype.arrayBuffer = function () { const r = ab.call(this); return new Promise(ok => setTimeout(() => ok(r), 2500)); }; });
    const warten = page.waitForEvent('download', {timeout: 15000}); await knopf.click();
    await page.locator('.vz').nth(1).locator('.vz-auf').click();
    await blatt.locator('input[data-foto="kamera"]').setInputFiles(await bild('image.jpg', '#4d453b'));
    await page.waitForFunction(() => document.querySelectorAll('#voblatt .ak-foto img[src^="blob:"]').length === 2);
    await page.keyboard.press('Escape');
    const dl = await warten;
    await page.evaluate(() => { Blob.prototype.arrayBuffer = window.__abAlt; });
    assert.match(dl.suggestedFilename(), /^99\.9002_AsbestKit_Sicherung_\d{4}-\d{2}-\d{2}_\d{4}\.zip$/);
    const ziel = path.join(require('node:os').tmpdir(), 'ak-sicherung-test.zip'); await dl.saveAs(ziel);
    // mit Python prüfen: gültiges ZIP, Inhalte, JSON wie die Übergabe
    const py = require('node:child_process').execFileSync('python3', ['-I', '-c', `
import zipfile,json,sys
z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None
n=z.namelist();d=json.loads(z.read(n[0]).decode());t=z.read(n[1]).decode()
print(json.dumps({"n":n,"format":d["format"],"fassung":d["fassung"],"fotos":[e["foto"] for e in d["einheiten"]],"txt":"Wandputz" in t and "Mischprobe" not in t and t.startswith("Probenliste"),"jpg":[z.read(x)[:2].hex() for x in n[3:]]}))`, ziel]).toString();
    const z = JSON.parse(py);
    const uid5 = (await V()).uid.slice(-5);
    assert.deepEqual(z.n, ['99.9002_AsbestKit_Probenahme.json', '99.9002_AsbestKit_Liste.txt', '99.9002_AsbestKit_Probenliste.csv',
      `Fotos/99.9002_AsbestKit_${uid5}_E1_Foto_01.jpg`, `Fotos/99.9002_AsbestKit_${uid5}_E1_Foto_02.jpg`, `Fotos/99.9002_AsbestKit_${uid5}_E2_Foto_03.jpg`]);
    assert.equal(z.format, 'asbestkit-probenahme'); assert.equal(z.fassung, 1); assert.deepEqual(z.fotos, ['1, 2', '3']); assert.equal(z.txt, true);
    assert.deepEqual(z.jpg, ['ffd8', 'ffd8', 'ffd8']);
    await page.waitForFunction(() => /Gesichert: Datei, Liste und 3 Fotos/.test(document.getElementById('vosichern').textContent));
    // Sicherung ist keine Übergabe: Erinnerung bleibt, nichts als geteilt gemerkt
    // das Foto 4 kam erst während der Sicherung → nicht in der ZIP, „bitte neu sichern“
    let v = await V(); assert.ok(v.gesichert); assert.equal(v.fotoN, 4); assert.equal(v.gesichertN, 3); assert.equal(v.uebergeben, undefined); assert.equal(v.fotosGeteilt, undefined);
    let info = await page.textContent('#volkinfo');
    assert.match(info, /Gesichert \(ZIP\): .*seitdem neue Fotos – bitte neu sichern/); assert.match(info, /noch nicht geteilt|nur auf diesem Gerät/);
    // neu sichern → aktuell
    await page.waitForTimeout(2700);
    const [dl2] = await Promise.all([page.waitForEvent('download'), knopf.click()]);
    await page.waitForFunction(() => /4 Fotos/.test(document.getElementById('vosichern').textContent));
    v = await V(); assert.equal(v.gesichertN, 4); info = await page.textContent('#volkinfo');
    assert.match(info, /Gesichert \(ZIP\): /); assert.doesNotMatch(info, /neu sichern/);
    // Liste leeren nimmt die Sicherungs-Angabe mit
    await page.locator('#voleeren').click(); await page.locator('#voleeren').click();
    v = await V(); assert.equal(v.gesichert, undefined);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
    assert.deepEqual(errors, []);
    console.log(`vorort-sichern-browser (${name}): OK`);
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
