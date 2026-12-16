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

  console.log(failures ? failures + ' FAILURES' : 'All interaction tests passed!');
  process.exitCode = failures ? 1 : 0;
}

main().catch(err => { console.error(err); process.exitCode = 1; });
