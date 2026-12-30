import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const B = require('../src/builder.js');
const { runPlanChecks } = require('../src/checks.js');
const { normalizeTrip } = require('../src/trip.js');

// POI library integrity
assert.ok(B.POIS.length >= 30, 'POI library populated');
B.POIS.forEach(p => {
  assert.ok(B.cityById(p.city), p.id + ' city exists');
  assert.ok(p.hours > 0 && p.area && p.name, p.id + ' fields');
  (p.closed || []).forEach(w => assert.ok(w >= 0 && w <= 6));
});

// Ready routes build clean, checked plans
B.ROUTES.forEach(r => {
  const trip = normalizeTrip(B.buildTrip({ picks: r.picks, days: r.days, startDate: '2027-02-01', title: r.name }));
  assert.equal(trip.days.length, r.days, r.id + ' day count');
  const warns = runPlanChecks(trip).filter(c => c.level === 'warn');
  assert.equal(warns.length, 0, r.id + ' zero warnings: ' + warns.map(w => w.tag).join(','));
  assert.ok(trip.bookings.length >= 1, r.id + ' lodging placeholder');
});

// Closed-day swap: Ghibli closed Tue; starting Tue 2027-02-02 it must move off Tuesday
const t = normalizeTrip(B.buildTrip({ picks: ['ghibli', 'sensoji', 'shibuya'], days: 2, startDate: '2027-02-02' }));
const ghibliDay = t.days.find(d => d.items.some(i => /Ghibli/.test(i.text)));
assert.notEqual(ghibliDay.date, '2027-02-02', 'ghibli swapped off closed Tuesday');

// Same-city grouping: Osaka picks stay together, no interleaving with Kyoto
const t2 = normalizeTrip(B.buildTrip({ picks: ['dotonbori', 'fushimi', 'osaka-castle', 'kiyomizu'], days: 2, startDate: '2027-03-01' }));
assert.ok(t2.days[0].items.every(i => !/Fushimi|Kiyomizu/.test(i.text)), 'day1 single city');

// Overload is flagged, not hidden: cram 8 picks into 1 day
const t3 = normalizeTrip(B.buildTrip({ picks: B.POIS.filter(p => p.city === 'tokyo').map(p => p.id), days: 1, startDate: '2027-03-01' }));
assert.equal(t3.days.length, 1);
assert.ok(runPlanChecks(t3).some(c => c.level === 'warn'), 'crammed day warns');

// Empty picks still produce a valid trip
const t4 = normalizeTrip(B.buildTrip({ picks: [], days: 2, startDate: '2027-03-01' }));
assert.equal(t4.days.length, 2);

console.log('builder tests passed');
