import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRESETS } = require('../src/data.js');
const { parseMins, isValidISO, runPlanChecks } = require('../src/checks.js');
const { normalizeTrip, parsePlainTextPlan, encodeShare, decodeShare, insertItemSorted, resortDayItems } = require('../src/trip.js');

// 1. Time parser validation
assert.equal(parseMins('00:00'), 0);
assert.equal(parseMins('23:59'), 1439);
assert.equal(parseMins('24:00'), null);
assert.equal(parseMins('25:99'), null);
assert.equal(parseMins('Morning'), null);

// 2. ISO date validation
assert.equal(isValidISO('2027-01-20'), true);
assert.equal(isValidISO('2027-02-30'), false);
assert.equal(isValidISO('not-a-date'), false);

// 3. Default Japan Winter Route: 3 warns, 4 passes
const japanChecks = runPlanChecks(PRESETS.japan);
assert.equal(japanChecks.length, 7);
assert.equal(japanChecks.filter(r => r.level === 'warn').length, 3);
assert.equal(japanChecks.filter(r => r.level === 'pass').length, 4);
assert.equal(japanChecks.find(r => r.tag === 'Overloaded day').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Missing leg').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Tight transfer').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Lodging').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Backtracking').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Closed days').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Budget').title, 'Budget settles to ¥188,900');

// 4. Stress-test preset: all 7 rules trigger warn
const stressChecks = runPlanChecks(PRESETS.stress);
assert.equal(stressChecks.length, 7);
assert.equal(stressChecks.filter(r => r.level === 'warn').length, 7);

// 5. Out-of-order / multi-year date safety (must not hang)
const wild = JSON.parse(JSON.stringify(PRESETS.stress));
wild.days[0].date = '2020-01-01';
wild.days[2].date = '2027-02-03';
const wildChecks = runPlanChecks(wild);
assert.equal(wildChecks.find(r => r.tag === 'Lodging').level, 'warn');

// 6. Moving Ghibli day to Tuesday triggers closed-day conflict without duplicate entries
const moved = JSON.parse(JSON.stringify(PRESETS.japan));
moved.days[8].date = '2027-01-26'; // Tuesday
const movedChecks = runPlanChecks(moved);
const closedCheck = movedChecks.find(r => r.tag === 'Closed days');
assert.equal(closedCheck.level, 'warn');
assert.ok(closedCheck.detail.includes('Ghibli'));


// 7. Partial import normalization: missing budget/checklist/legs/meta.cities never crash
const partial = normalizeTrip({ meta: { title: 'Half a trip' }, days: [{ date: '2027-03-01', items: [{ time: '09:00', text: 'Flight to Tokyo' }] }] });
assert.deepEqual(partial.legs, []);
assert.deepEqual(partial.bookings, []);
assert.deepEqual(partial.checklist, []);
assert.deepEqual(partial.budget.items, []);
assert.ok(partial.meta.cities.length >= 1);
assert.ok(partial.meta.routeStops.length >= 1);
assert.equal(runPlanChecks(partial).length, 7);
const garbage = normalizeTrip({ days: 'nope', budget: 42, checklist: [null, 'Passport', { text: 'Charger' }] });
assert.equal(garbage.days.length, 1);
assert.equal(garbage.checklist.length, 2);
assert.equal(runPlanChecks(garbage).length, 7);
assert.equal(runPlanChecks(normalizeTrip(null)).length, 7);

// 8. Plain-text plan parsing + checks run on the result
const { trip: pasted } = parsePlainTextPlan([
  '# Kyoto Long Weekend',
  '2027-03-01',
  '09:00 Flight to Osaka @ Kansai Airport',
  '13:00 Check in @ Kyoto Station',
  '2027-03-02',
  '14:00 Museum (closed Tue) @ Central Kyoto',
  '10:00 Arashiyama bamboo grove @ Arashiyama',
  'Budget cap: 80000'
].join('\n'));
assert.equal(pasted.meta.title, 'Kyoto Long Weekend');
assert.equal(pasted.days.length, 2);
assert.equal(pasted.meta.budgetCap, 80000);
// out-of-order timed lines are sorted on insert
assert.deepEqual(pasted.days[1].items.map(i => i.time), ['10:00', '14:00']);
assert.deepEqual(pasted.days[1].items[1].closedWeekdays, [2]);
assert.equal(pasted.days[0].items[0].type, 'flight');
const pastedChecks = runPlanChecks(pasted);
assert.equal(pastedChecks.length, 7);
// 2027-03-02 is a Tuesday, so the museum closure must warn
assert.equal(pastedChecks.find(r => r.tag === 'Closed days').level, 'warn');
assert.throws(() => parsePlainTextPlan('   \n  '));

// 9. Item ordering helpers
const items = [{ time: '09:00', text: 'A' }, { time: 'Afternoon', text: 'B' }, { time: '20:30', text: 'C' }];
insertItemSorted(items, { time: '12:00', text: 'D' });
assert.deepEqual(items.map(i => i.text), ['A', 'B', 'D', 'C']);
const day = { items: [{ time: '20:30', text: 'C' }, { time: 'Morning', text: 'B' }, { time: '09:00', text: 'A' }] };
resortDayItems(day);
assert.deepEqual(day.items.map(i => i.text), ['A', 'B', 'C']);

// 10. Share-link round trip (compressed, zero backend)
const payload = await encodeShare(PRESETS.japan);
assert.ok(payload.startsWith('z.') || payload.startsWith('j.'));
const restored = await decodeShare(payload);
assert.equal(restored.meta.title, 'Japan Winter Route');
assert.equal(restored.days.length, 11);
assert.equal(runPlanChecks(restored).filter(r => r.level === 'warn').length, 3);
assert.ok(payload.length < JSON.stringify(PRESETS.japan).length, 'share payload should compress');
await assert.rejects(() => decodeShare('z.not-valid-base64!!!'));
await assert.rejects(() => decodeShare('garbage'));

console.log('All Plan Checks unit tests passed!');
