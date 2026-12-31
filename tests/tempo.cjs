// Tests tippen schneller als ein Mensch. Seit 1.31.0 zählt ein zweiter Tipp an derselben Stelle binnen 0,5 s als Doppeltipp und ein „ja“ auf eine Rückfrage erst
// nach 0,7 s. Damit die übrigen Tests ihre Klicks wie einzelne Tipps meinen: tempo(browser) lässt vor jedem Klick einen Tastendruck einfließen
// (beendet den Doppeltipp) und wartet, bis eine offene Rückfrage beantwortet werden darf. Doppeltipps selbst prüft tests/vorort-feinschliff-browser.cjs.
let fertig = false;
const warte = async page => {
  const ms = await page.evaluate(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Shift'}));
    return Math.max(0, ...[...document.querySelectorAll('[data-sicher="1"][data-seit]')].map(b => 720 - (performance.now() - b.dataset.seit)));
  }).catch(() => 0);
  if (ms) await page.waitForTimeout(ms);
};
module.exports = browser => {
  const nc = browser.newContext.bind(browser);
  browser.newContext = async (...a) => {
    const c = await nc(...a), np = c.newPage.bind(c);
    c.newPage = async () => {
      const p = await np();
      if (!fertig) { fertig = true;
        const P = Object.getPrototypeOf(p), L = Object.getPrototypeOf(p.locator('body'));
        for (const [o, seite] of [[P, x => x], [L, x => x.page()]]) for (const k of ['click', 'tap']) { const alt = o[k]; o[k] = async function (...b) { await warte(seite(this)); return alt.apply(this, b); }; } }
      return p;
    };
    return c;
  };
  return browser;
};
