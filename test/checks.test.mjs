import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PRESETS } = require('../src/data.js');
const { parseMins, isValidISO, runPlanChecks } = require('../src/checks.js');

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

console.log('All Plan Checks unit tests passed!');
