import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRESETS } = require('../src/data.js');
const { parseMins, isValidISO, runPlanChecks } = require('../src/checks.js');
const { normalizeTrip, parsePlainTextPlan, encodeShare, decodeShare, insertItemSorted, resortDayItems, routeProgressX } = require('../src/trip.js');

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

// 3. Default Japan Winter Route: 3 warns, 6 passes
const japanChecks = runPlanChecks(PRESETS.japan);
assert.equal(japanChecks.length, 9);
assert.equal(japanChecks.filter(r => r.level === 'warn').length, 3);
assert.equal(japanChecks.filter(r => r.level === 'pass').length, 6);
assert.equal(japanChecks.find(r => r.tag === 'Overloaded day').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Missing leg').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Tight transfer').level, 'warn');
assert.equal(japanChecks.find(r => r.tag === 'Lodging').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Backtracking').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Closed days').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Budget').title, 'Budget settles to ¥188,900');
assert.equal(japanChecks.find(r => r.tag === 'Last train').level, 'pass');
assert.equal(japanChecks.find(r => r.tag === 'Luggage').level, 'pass');

// 4. Stress-test preset: all 9 rules trigger warn
const stressChecks = runPlanChecks(PRESETS.stress);
assert.equal(stressChecks.length, 9);
assert.equal(stressChecks.filter(r => r.level === 'warn').length, 9);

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
assert.equal(runPlanChecks(partial).length, 9);
const garbage = normalizeTrip({ days: 'nope', budget: 42, checklist: [null, 'Passport', { text: 'Charger' }] });
assert.equal(garbage.days.length, 1);
assert.equal(garbage.checklist.length, 2);
assert.equal(runPlanChecks(garbage).length, 9);
assert.equal(runPlanChecks(normalizeTrip(null)).length, 9);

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
assert.equal(pastedChecks.length, 9);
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

// 11. Round-3 audit case A: same venue on two dates — every record is checked.
// Itinerary puts Ghibli on Monday (open), Bookings puts it on Tuesday (closed).
const twoDates = normalizeTrip({
  meta: { title: 'Two dates' },
  days: [
    { date: '2027-01-25', title: 'Mon', items: [{ time: '11:00', text: 'Ghibli Museum entry', type: 'timed_entry', closedWeekdays: [2] }] },
    { date: '2027-01-26', title: 'Tue', items: [{ time: '10:00', text: 'Asakusa walk' }] }
  ],
  bookings: [{ kind: 'activity', name: 'Ghibli Museum, Mitaka', date: '2027-01-26', time: '11:00', closedWeekdays: [2] }]
});
const twoDatesClosed = runPlanChecks(twoDates).find(r => r.tag === 'Closed days');
assert.equal(twoDatesClosed.level, 'warn', 'Tuesday booking must warn even though Monday itinerary record passed');
assert.ok(twoDatesClosed.detail.includes('Jan 26'));

// 12. Round-3 audit case B: budget cap of 0 is a real cap, null means unset.
const capZero = normalizeTrip({
  meta: { title: 'Cap zero', budgetCap: 0 },
  days: [{ date: '2027-03-01', items: [{ time: '09:00', text: 'Walk' }] }],
  budget: { items: [{ label: 'Everything', amount: 70700 }] }
});
assert.equal(capZero.meta.budgetCap, 0, 'normalizeTrip must keep cap 0');
assert.equal(runPlanChecks(capZero).find(r => r.tag === 'Budget').level, 'warn');
const capUnset = normalizeTrip({
  meta: { title: 'No cap', budgetCap: null },
  days: [{ date: '2027-03-01', items: [{ time: '09:00', text: 'Walk' }] }],
  budget: { items: [{ label: 'Everything', amount: 70700 }] }
});
assert.equal(capUnset.meta.budgetCap, null);
assert.equal(runPlanChecks(capUnset).find(r => r.tag === 'Budget').level, 'pass');
assert.equal(parsePlainTextPlan('2027-03-01\n09:00 Walk\nBudget cap: 0').trip.meta.budgetCap, 0);

// 13. Round-3 audit case C: two flights in one day need two Flight legs.
const twoFlights = normalizeTrip({
  meta: { title: 'Two flights' },
  days: [{ date: '2027-03-01', items: [
    { time: '08:00', text: 'Flight to Osaka', type: 'flight' },
    { time: '18:00', text: 'Flight to Sapporo', type: 'flight' }
  ] }],
  legs: [{ dayDate: '2027-03-01', mode: 'flight', title: 'Tokyo → Osaka', origin: 'Tokyo', destination: 'Osaka' }]
});
const twoFlightsCheck = runPlanChecks(twoFlights).find(r => r.tag === 'Missing leg');
assert.equal(twoFlightsCheck.level, 'warn', 'one leg must not cover two flights');
assert.ok(twoFlightsCheck.detail.includes('needs 1 more flight leg'));
twoFlights.legs.push({ dayDate: '2027-03-01', mode: 'flight', title: 'Osaka → Sapporo', origin: 'Osaka', destination: 'Sapporo' });
assert.equal(runPlanChecks(twoFlights).find(r => r.tag === 'Missing leg').level, 'pass');

// 14. Round-3 audit case D: cross-midnight span is 1h, not 23h.
const nightOwl = normalizeTrip({
  meta: { title: 'Night owl' },
  days: [{ date: '2027-03-01', items: [
    { time: '23:30', text: 'Late ramen' },
    { time: '00:30', text: 'Night bus departs', type: 'night_bus' }
  ] }],
  legs: [{ dayDate: '2027-03-01', mode: 'night_bus', title: 'Night bus', origin: 'A', destination: 'B' }]
});
const nightLoad = runPlanChecks(nightOwl).find(r => r.tag === 'Day load' || r.tag === 'Overloaded day');
assert.equal(nightLoad.level, 'pass');
assert.ok(nightLoad.detail.includes('Longest timed span is 1h'), 'span was: ' + nightLoad.detail);
// ...while a genuinely overloaded cross-midnight day still warns.
const marathon = normalizeTrip({
  meta: { title: 'Marathon' },
  days: [{ date: '2027-03-01', items: [
    { time: '08:00', text: 'Start' },
    { time: '23:30', text: 'Late show' },
    { time: '01:30', text: 'After-party' }
  ] }]
});
const marathonLoad = runPlanChecks(marathon).find(r => r.tag === 'Overloaded day');
assert.equal(marathonLoad.level, 'warn');
assert.ok(marathonLoad.title.includes('17h 30m'), 'title was: ' + marathonLoad.title);

// 15. Route-bar DRIFT position: continuous day -> interpolated city x
const stops = PRESETS.japan.meta.routeStops; // SAPPORO 6@0, OSAKA 38@3, KYOTO 62@6, TOKYO 94@8
assert.equal(routeProgressX(stops, 0, 11), 6);
assert.equal(routeProgressX(stops, 3, 11), 38);
assert.equal(routeProgressX(stops, 4.5, 11), 50); // halfway Osaka -> Kyoto
assert.equal(routeProgressX(stops, 6, 11), 62);
assert.equal(routeProgressX(stops, 8, 11), 94);
assert.equal(routeProgressX(stops, 10, 11), 94);
assert.ok(routeProgressX(stops, 1.5, 11) > 6 && routeProgressX(stops, 1.5, 11) < 38);
assert.equal(routeProgressX([], 5, 11), 6);
assert.equal(routeProgressX(stops, -3, 11), 6);
assert.equal(routeProgressX(stops, 99, 11), 94);


// 16. Last-train risk: late non-base activity warns; night bus / base exempt
const lateNight = normalizeTrip({
  meta: { title: 'Late' },
  days: [{ date: '2027-03-01', items: [
    { time: '23:10', text: 'Bar crawl', area: 'Gion' },
    { time: '23:45', text: 'Night bus to Tokyo', type: 'night_bus', area: 'Kyoto Station' }
  ] }],
  legs: [{ dayDate: '2027-03-01', mode: 'night_bus', title: 'NB', origin: 'A', destination: 'B' }]
});
assert.equal(runPlanChecks(lateNight).find(r => r.tag === 'Last train').level, 'warn');
const lateOk = normalizeTrip({
  meta: { title: 'Late ok' },
  days: [{ date: '2027-03-01', items: [
    { time: '21:15', text: 'Hotel check-in', area: 'Base', isBase: true },
    { time: '23:45', text: 'Night bus to Tokyo', type: 'night_bus', area: 'Kyoto Station' }
  ] }],
  legs: [{ dayDate: '2027-03-01', mode: 'night_bus', title: 'NB', origin: 'A', destination: 'B' }]
});
assert.equal(runPlanChecks(lateOk).find(r => r.tag === 'Last train').level, 'pass');

// 17. Luggage: checkout+sightseeing no storage warns; stored then depart no pickup warns; pickup fixes
const lug1 = normalizeTrip({ meta:{title:'L1'}, days:[{date:'2027-03-01',items:[
  {time:'09:00',text:'Check out',area:'Hotel',isBase:true},
  {time:'10:00',text:'Museum',area:'Ueno'}]}]});
assert.equal(runPlanChecks(lug1).find(r => r.tag === 'Luggage').level, 'warn');
const lug2 = normalizeTrip({ meta:{title:'L2'}, days:[{date:'2027-03-01',items:[
  {time:'09:00',text:'Store luggage at station',area:'Station'},
  {time:'18:00',text:'Flight home',type:'flight',area:'Airport'}]}],
  legs:[{dayDate:'2027-03-01',mode:'flight',title:'F',origin:'A',destination:'B'}]});
assert.equal(runPlanChecks(lug2).find(r => r.tag === 'Luggage').level, 'warn');
lug2.days[0].items.splice(1,0,{time:'16:00',text:'Pick up luggage',area:'Station'});
assert.equal(runPlanChecks(lug2).find(r => r.tag === 'Luggage').level, 'pass');
const lug3 = normalizeTrip({ meta:{title:'L3'}, days:[{date:'2027-03-01',items:[
  {time:'09:00',text:'Check out, store luggage',area:'Hotel',isBase:true},
  {time:'10:00',text:'Museum',area:'Ueno'}]}]});
assert.equal(runPlanChecks(lug3).find(r => r.tag === 'Luggage').level, 'pass');

console.log('All Plan Checks unit tests passed!');

// Fix loop: every warning carries one-line advice and a Fix that turns it green
{
  const { applyFix } = require('../src/checks.js');
  for (const key of ['japan', 'stress']) {
    let trip = JSON.parse(JSON.stringify(PRESETS[key]));
    for (let round = 0; round < 15; round++) {
      const warns = runPlanChecks(trip).filter(r => r.level === 'warn');
      if (!warns.length) break;
      warns.forEach(w => assert.ok(w.fix && w.fix.advice && w.fix.advice.length < 90, key + ' ' + w.tag + ' advice'));
      const fixable = warns.find(w => w.fix.ops.length);
      assert.ok(fixable, key + ' has a fixable warning');
      trip = applyFix(trip, fixable.fix);
    }
    assert.equal(runPlanChecks(trip).filter(r => r.level === 'warn').length, 0, key + ' all fixed');
  }
}
console.log('checks.test.mjs: all assertions passed');
