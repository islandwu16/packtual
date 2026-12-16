/* jsdom interaction simulation for the single-file build.
   Run: NODE_PATH=<dir with jsdom> node test/interaction-test.cjs [path-to-single.html] */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const htmlPath = process.argv[2] || path.join(__dirname, '..', 'dist', 'packtual-single.html');
const html = fs.readFileSync(htmlPath, 'utf8');

let failures = 0;
const ok = (name, cond) => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name);
  if (!cond) failures++;
};
const tick = () => new Promise(r => setTimeout(r, 30));

async function main() {
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.com/', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  await tick();

  ok('default stat reads 3 / 7 WARNINGS',
    d.getElementById('checksCount').textContent === '3 / 7' &&
    d.getElementById('checksLabel').textContent === 'WARNINGS');
  ok('7 check rows', d.querySelectorAll('.check-row').length === 7);
  ok('budget stat 188,900', d.getElementById('statBudget').textContent.includes('188,900'));

  // Edit mode: floating status bar visible + live text
  d.getElementById('editBtn').click();
  ok('edit mode on', d.body.classList.contains('editing'));
  ok('fab shows 3 alerts · 4 passed', d.getElementById('checksFabText').textContent === '3 alerts · 4 passed');

  // Item text/area inline editing exists
  ok('item text inputs present', d.querySelectorAll('[data-act="edit-item-text"]').length > 0);
  ok('item area inputs present', d.querySelectorAll('[data-act="edit-item-area"]').length > 0);

  // Add a 09:00 item to Jan 24 (day idx 4) -> must sort before 10:00, not append at bottom
  const form = d.querySelector('form[data-act="add-item"][data-d="4"]');
  form.querySelector('[name="time"]').value = '09:00';
  form.querySelector('[name="text"]').value = 'Early bakery run';
  form.querySelector('[name="area"]').value = 'Umeda';
  form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  const day4Texts = [...d.querySelectorAll('#panel-itinerary .day[data-day-index="4"] .item-text-input')].map(i => i.value);
  ok('new 09:00 item sorted first', day4Texts[0] === 'Early bakery run');

  // Bookings: add a venue closed Tuesdays on a Tuesday -> closed-day warning
  const actForm = d.querySelector('form[data-act="add-activity"]');
  ok('add-activity form present', !!actForm);
  actForm.querySelector('[name="name"]').value = 'Test Museum';
  actForm.querySelector('[name="date"]').value = '2027-01-26'; // Tuesday
  actForm.querySelector('[name="closed"]').value = '2';
  actForm.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
  ok('closed-day warning from Bookings venue', /Test Museum is closed on Tuesdays/.test(d.getElementById('checksList').textContent));

  // Partial JSON import must not white-screen and must keep rendering
  d.getElementById('menuBtn').click();
  d.getElementById('jsonBox').value = JSON.stringify({ meta: { title: 'Half Trip' }, days: [{ date: '2027-03-01', items: [{ time: '09:00', text: 'Flight to Tokyo' }] }] });
  d.getElementById('importJsonBtn').click();
  ok('partial import renders (no white screen)', d.querySelectorAll('.check-row').length === 7 &&
    d.getElementById('coverRoute').textContent.includes('Half Trip'));
  const saved = JSON.parse(w.localStorage.getItem('packtual_state_v3'));
  ok('partial import persisted normalized', Array.isArray(saved.legs) && Array.isArray(saved.checklist) && !!saved.budget);

  // Paste plain-text plan
  d.getElementById('menuBtn').click();
  d.getElementById('pasteExampleBtn').click();
  ok('paste example loaded', d.getElementById('pasteBox').value.includes('2027-03-01'));
  d.getElementById('pasteApplyBtn').click();
  ok('pasted plan applied + checks run', d.getElementById('coverRoute').textContent.includes('Kyoto Long Weekend') &&
    d.querySelectorAll('.check-row').length === 7);

  // Share link generation
  d.getElementById('menuBtn').click();
  d.getElementById('shareBtn').click();
  await tick(); await tick();
  const shareUrl = d.getElementById('shareBox').value;
  ok('share link built with #plan=', shareUrl.includes('#plan='));
  console.log('     share link length:', shareUrl.length);

  // Open the share link in a fresh page -> same plan restored
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', url: shareUrl.replace('example.com', 'example.com'), pretendToBeVisual: true });
  await tick(); await tick(); await tick();
  ok('shared plan restored from hash',
    dom2.window.document.getElementById('coverRoute').textContent.includes('Kyoto Long Weekend'));

  // Bad hash must not break the page
  const dom3 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.com/#plan=z.garbage!!!', pretendToBeVisual: true });
  await tick(); await tick();
  ok('bad hash falls back to sample', dom3.window.document.querySelectorAll('.check-row').length === 7);

  // Flight leg map: quick-add flights on sample, open Jan 30 leg -> no transit, no Home Airport
  const dom4 = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.com/', pretendToBeVisual: true });
  const w4 = dom4.window, d4 = w4.document;
  await tick();
  d4.getElementById('editBtn').click();
  const qBtn = d4.querySelector('[data-act="quick-add-flight"]');
  ok('quick-add-flight offered', !!qBtn);
  if (qBtn) {
    qBtn.click();
    const legBtns = [...d4.querySelectorAll('.leg[data-leg]')];
    const homeLeg = legBtns.find(b => /Flight home/.test(b.textContent));
    ok('flight-home leg added', !!homeLeg);
    if (homeLeg) {
      homeLeg.click();
      const frameSrc = d4.getElementById('mapFrame').src;
      const openHref = d4.getElementById('mapOpen').href;
      ok('flight map locates Narita, no transit route',
        /Narita/.test(decodeURIComponent(frameSrc)) && !/travelmode=transit/.test(openHref) &&
        !/Home%20Airport|Home Airport/.test(frameSrc + openHref));
    }
  }

  // --- Round-3: focus survives re-render while editing ---
  const timeInput = d4.querySelector('[data-act="edit-item-time"][data-d="0"][data-i="0"]');
  timeInput.focus();
  timeInput.value = '10:45';
  timeInput.dispatchEvent(new w4.Event('change', { bubbles: true }));
  ok('focus restored to edited time field after re-render',
    d4.activeElement && d4.activeElement.dataset.act === 'edit-item-time' &&
    d4.activeElement.dataset.d === '0' && d4.activeElement.value === '10:45');

  // Invalid time is flagged, not silently turned into Flex
  const badInput = d4.querySelector('[data-act="edit-item-time"][data-d="0"][data-i="0"]');
  badInput.focus();
  badInput.value = '14.30';
  badInput.dispatchEvent(new w4.Event('change', { bubbles: true }));
  ok('invalid time 14.30 flagged with toast',
    badInput.classList.contains('invalid') && /valid time/.test(d4.getElementById('toast').textContent));

  // Tabs: arrow-key navigation + roving tabindex
  const tabItin = d4.getElementById('tab-itinerary');
  tabItin.focus();
  tabItin.dispatchEvent(new w4.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  ok('ArrowRight moves to Transport tab',
    d4.getElementById('panel-transport').classList.contains('on') &&
    d4.activeElement.id === 'tab-transport' && tabItin.tabIndex === -1 &&
    d4.getElementById('tab-transport').getAttribute('aria-controls') === 'panel-transport');
  d4.getElementById('tab-transport').dispatchEvent(
    new w4.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
  ok('ArrowLeft returns to Itinerary', d4.getElementById('panel-itinerary').classList.contains('on'));

  // Modal: autofocus, Esc close, focus returns to trigger
  d4.getElementById('menuBtn').click();
  ok('menu modal autofocuses close button',
    d4.getElementById('menuModal').classList.contains('on') &&
    d4.activeElement.id === 'menuClose');
  d4.dispatchEvent(new w4.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  ok('Esc closes modal and returns focus',
    !d4.getElementById('menuModal').classList.contains('on') &&
    d4.activeElement.id === 'menuBtn');

  // Reset asks first and can be undone
  w4.confirm = () => true;
  const legsBefore = d4.querySelectorAll('.leg[data-leg]').length;
  d4.getElementById('resetBtnInline').click();
  ok('reset shows undo banner', d4.getElementById('undoBanner').style.display === 'flex');
  d4.getElementById('undoBtn').click();
  ok('undo restores pre-reset trip',
    d4.getElementById('undoBanner').style.display === 'none' &&
    d4.querySelectorAll('.leg[data-leg]').length === legsBefore);

  // DRIFT route marker follows scroll position across city segments
  const dayEls = [...d4.querySelectorAll('#panel-itinerary .day')];
  const anchor = w4.innerHeight * 0.38;
  function mockScrollToDay(idx, frac) {
    dayEls.forEach((el, i) => {
      const top = anchor - frac * 400 + (i - idx) * 420;
      el.getBoundingClientRect = () => ({ top, bottom: top + 400, height: 400, left: 0, right: 400, width: 400 });
    });
    w4.dispatchEvent(new w4.Event('scroll'));
  }
  mockScrollToDay(0, 0);
  await tick(); await tick();
  const xSapporo = parseFloat(d4.getElementById('routeMarkerImg').style.left);
  mockScrollToDay(6, 0);
  await tick(); await tick();
  const xKyoto = parseFloat(d4.getElementById('routeMarkerImg').style.left);
  mockScrollToDay(4, 0.5);
  await tick(); await tick();
  const xMid = parseFloat(d4.getElementById('routeMarkerImg').style.left);
  console.log('     DRIFT x: Sapporo', xSapporo, 'mid', xMid, 'Kyoto', xKyoto);
  ok('DRIFT moves with scroll (Sapporo 6 -> mid 50 -> Kyoto 62)',
    Math.abs(xSapporo - 6) < 0.6 && Math.abs(xMid - 50) < 0.6 && Math.abs(xKyoto - 62) < 0.6);

  console.log(failures ? failures + ' FAILURES' : 'All interaction tests passed!');
  process.exitCode = failures ? 1 : 0;
}

main().catch(err => { console.error(err); process.exitCode = 1; });
