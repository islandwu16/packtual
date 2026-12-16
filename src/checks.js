/* Packtual — pure, data-driven 7-rule Plan Checks engine (browser + Node) */
(function(root){
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WEEKDAYS_FULL = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const MAX_NIGHTS = 120;

  function isValidISO(iso){
    if (!ISO_RE.test(iso || '')) return false;
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
    return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
  }
  function parseISO(iso){
    const p = (iso || '').split('-').map(Number);
    return new Date(p[0] || 2027, (p[1] || 1) - 1, p[2] || 1, 12, 0, 0);
  }
  function fmtShortDate(iso){
    if (!isValidISO(iso)) return iso || 'Invalid date';
    const d = parseISO(iso);
    return MONTHS[d.getMonth()] + ' ' + d.getDate() + ' · ' + WEEKDAYS[d.getDay()];
  }
  function fmtDateRange(checkIn, checkOut){
    if (!isValidISO(checkIn) || !isValidISO(checkOut)) return (checkIn || '') + ' – ' + (checkOut || '');
    const a = parseISO(checkIn), b = parseISO(checkOut);
    if (a.getMonth() === b.getMonth()) return MONTHS[a.getMonth()] + ' ' + a.getDate() + '–' + b.getDate();
    return MONTHS[a.getMonth()] + ' ' + a.getDate() + ' – ' + MONTHS[b.getMonth()] + ' ' + b.getDate();
  }
  function addDaysISO(iso, delta){
    const d = parseISO(iso);
    d.setDate(d.getDate() + delta);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function parseMins(t){
    const m = /^(\d{1,2}):(\d{2})$/.exec((t || '').trim());
    if (!m) return null;
    const h = +m[1], min = +m[2];
    if (h < 0 || h > 23 || min < 0 || min > 59) return null;
    return h * 60 + min;
  }
  function fmtDur(min){
    const h = Math.floor(min / 60), m = min % 60;
    return h + 'h' + (m ? ' ' + m + 'm' : '');
  }

  function runPlanChecks(trip){
    const rows = [];
    const add = (level, tag, title, detail, target) => rows.push({ level, tag, title, detail, target });
    const days = Array.isArray(trip.days) ? trip.days : [];
    const legs = Array.isArray(trip.legs) ? trip.legs : [];
    const bookings = Array.isArray(trip.bookings) ? trip.bookings : [];

    // 1. Overloaded day: compute first-to-last timed span across every day
    const maxSpan = (trip.meta && trip.meta.maxDaySpanMin) || 840;
    const overloaded = [];
    let longest = null;
    days.forEach((day, di) => {
      const timed = (day.items || [])
        .map(it => ({ m: parseMins(it.time), time: it.time }))
        .filter(x => x.m !== null)
        .sort((a, b) => a.m - b.m);
      if (timed.length < 2) return;
      const span = timed[timed.length - 1].m - timed[0].m;
      const rec = { dayIndex: di, date: fmtShortDate(day.date), span, from: timed[0].time, to: timed[timed.length - 1].time };
      if (!longest || span > longest.span) longest = rec;
      if (span > maxSpan) overloaded.push(rec);
    });
    if (overloaded.length) {
      const top = overloaded.sort((a, b) => b.span - a.span)[0];
      add('warn', 'Overloaded day', top.date + ' runs ' + fmtDur(top.span),
        'First timed item ' + top.from + ', last ' + top.to + ' (over ' + fmtDur(maxSpan) + ' limit). ' +
        (overloaded.length > 1 ? overloaded.length + ' days exceed the threshold — ' : '') +
        'Protect the evening: check in, eat nearby, no extra sightseeing.',
        { tab: 'itinerary', dayIndex: top.dayIndex });
    } else if (longest) {
      add('pass', 'Day load', 'No overloaded days',
        'Longest timed span is ' + fmtDur(longest.span) + ' on ' + longest.date + ' (within ' + fmtDur(maxSpan) + ' limit).',
        { tab: 'itinerary', dayIndex: longest.dayIndex });
    } else {
      add('pass', 'Day load', 'No overloaded days',
        'No day has two or more timed items yet, so no day can run over the ' + fmtDur(maxSpan) + ' limit.',
        { tab: 'itinerary', dayIndex: 0 });
    }

    // 2. Missing transport legs: verify flights & overnight buses in itinerary exist in Transport
    const missingLegs = [];
    days.forEach((day, di) => {
      (day.items || []).forEach(it => {
        const isFlight = it.type === 'flight' || /\bflight\b/i.test(it.text);
        const isNightBus = it.type === 'night_bus' || /\bnight bus\b/i.test(it.text);
        if (isFlight) {
          const has = legs.some(l => l.mode === 'flight' && (!l.dayDate || l.dayDate === day.date));
          if (!has) missingLegs.push({ dayIndex: di, date: fmtShortDate(day.date), kind: 'flight', text: it.text });
        }
        if (isNightBus && !/arrives/i.test(it.text)) {
          const has = legs.some(l => l.mode === 'night_bus' && (!l.dayDate || l.dayDate === day.date));
          if (!has) missingLegs.push({ dayIndex: di, date: fmtShortDate(day.date), kind: 'night bus', text: it.text });
        }
      });
    });
    if (missingLegs.length) {
      const dates = [...new Set(missingLegs.map(x => x.date))].join(' and ');
      add('warn', 'Missing leg', missingLegs.length + ' intercity leg' + (missingLegs.length > 1 ? 's' : '') + ' missing from Transport',
        dates + ' include ' + [...new Set(missingLegs.map(x => x.kind))].join('/') +
        ' items without a matching Transport leg. Add them so transfer and check-in buffers are tracked.',
        { tab: 'transport' });
    } else {
      add('pass', 'Missing leg', 'Every major transit item has a Transport leg',
        'All flights and overnight buses in the itinerary are represented in the ' + legs.length + ' Transport legs.',
        { tab: 'transport' });
    }

    // 3. Tight transfers: overnight arrival -> timed entry (< 300m) OR cross-area timed hops (< 60m)
    const tight = [];
    days.forEach((day, di) => {
      const timed = (day.items || [])
        .map(it => ({ ...it, m: parseMins(it.time) }))
        .filter(it => it.m !== null)
        .sort((a, b) => a.m - b.m);
      const arrival = timed.find(it => it.type === 'overnight_arrival' || /night bus arrives|overnight bus arrives/i.test(it.text));
      if (arrival) {
        const nextTimed = timed.find(it => it.m > arrival.m && (it.type === 'timed_entry' || /timed|museum|entry/i.test(it.text)));
        if (nextTimed && (nextTimed.m - arrival.m) < 300) {
          tight.push({
            dayIndex: di,
            title: fmtShortDate(day.date) + ': timed entry ' + fmtDur(nextTimed.m - arrival.m) + ' after overnight arrival',
            detail: arrival.time + ' arrival → ' + nextTimed.time + ' (' + nextTimed.text + '). Under 5h buffer for luggage drop, rest, and cross-city transit — leave early with zero slack for delays.'
          });
        }
      }
      for (let i = 1; i < timed.length; i++) {
        const prev = timed[i - 1], cur = timed[i];
        const gap = cur.m - prev.m;
        if (prev.area && cur.area && prev.area !== cur.area && !prev.isBase && !cur.isBase && gap < 60) {
          tight.push({
            dayIndex: di,
            title: fmtShortDate(day.date) + ': ' + gap + 'm between ' + prev.area + ' and ' + cur.area,
            detail: prev.time + ' (' + prev.area + ') → ' + cur.time + ' (' + cur.area + ') leaves under 60 min for cross-area transfer.'
          });
        }
      }
    });
    if (tight.length) {
      add('warn', 'Tight transfer', tight[0].title,
        tight[0].detail + (tight.length > 1 ? ' (+' + (tight.length - 1) + ' more tight window)' : ''),
        { tab: 'itinerary', dayIndex: tight[0].dayIndex });
    } else {
      add('pass', 'Tight transfer', 'No tight transfers detected',
        'All timed entries after overnight arrivals and cross-area transitions have comfortable buffers.',
        { tab: 'itinerary' });
    }

    // 4. Lodging coverage: min valid day date to max valid day date (bounded)
    const validDates = days.map(d => d.date).filter(isValidISO).sort();
    if (validDates.length >= 2) {
      const firstISO = validDates[0];
      const lastISO = validDates[validDates.length - 1];
      const nights = [];
      for (let d = firstISO, guard = 0; d < lastISO && guard < MAX_NIGHTS; d = addDaysISO(d, 1), guard++) {
        nights.push(d);
      }
      const coveredCount = {};
      nights.forEach(n => coveredCount[n] = 0);
      const transitNights = new Set();

      bookings.filter(b => b.kind === 'lodging').forEach(b => {
        if (!isValidISO(b.checkIn) || !isValidISO(b.checkOut) || b.checkIn >= b.checkOut) return;
        for (let d = b.checkIn, guard = 0; d < b.checkOut && guard < MAX_NIGHTS; d = addDaysISO(d, 1), guard++) {
          if (d in coveredCount) coveredCount[d]++;
        }
      });
      days.forEach(day => {
        if (isValidISO(day.date) && (day.items || []).some(it => it.overnightTransit || it.type === 'night_bus')) {
          if (day.date in coveredCount) {
            coveredCount[day.date]++;
            transitNights.add(day.date);
          }
        }
      });
      const missing = nights.filter(n => coveredCount[n] === 0);
      const overlap = nights.filter(n => coveredCount[n] > 1);
      if (missing.length) {
        add('warn', 'Lodging', 'No bed for ' + missing.slice(0, 5).map(fmtShortDate).join(', ') + (missing.length > 5 ? ' (+' + (missing.length - 5) + ' more)' : ''),
          'Book lodging or mark an overnight transit leg for every night between ' + fmtShortDate(firstISO) + ' and ' + fmtShortDate(lastISO) + '.',
          { tab: 'bookings' });
      } else if (overlap.length) {
        add('warn', 'Lodging', 'Double-booked night on ' + overlap.slice(0, 5).map(fmtShortDate).join(', '),
          'Two stays or overnight legs overlap on the same night. Verify check-in/check-out dates.',
          { tab: 'bookings' });
      } else {
        const bookedNights = nights.length - transitNights.size;
        add('pass', 'Lodging', 'All ' + nights.length + ' nights covered',
          bookedNights + ' booked night' + (bookedNights === 1 ? '' : 's') +
          (transitNights.size ? ' plus ' + transitNights.size + ' overnight transit' : '') +
          '. Zero gaps or overlaps.',
          { tab: 'bookings' });
      }
    }

    if (validDates.length < 2) {
      add('pass', 'Lodging', 'No overnight stay to cover yet',
        'Add at least two dated days and Packtual will check every night between them for a bed.',
        { tab: 'bookings' });
    }

    // 5. Backtracking: detect A -> B -> A non-base bounces or corridor order reversals
    const zigzags = [];
    const verifiedCorridors = [];
    days.forEach((day, di) => {
      const seq = [];
      (day.items || []).forEach(it => {
        if (!it.area || it.isBase) return;
        if (!seq.length || seq[seq.length - 1].area !== it.area) {
          seq.push({ area: it.area, order: typeof it.stopOrder === 'number' ? it.stopOrder : null });
        }
      });
      let bounced = null;
      const seen = new Set();
      for (const s of seq) {
        if (seen.has(s.area)) { bounced = s.area; break; }
        seen.add(s.area);
      }
      const ordered = seq.filter(s => s.order !== null);
      let reversed = false;
      if (ordered.length >= 3) {
        let dir = 0;
        for (let i = 1; i < ordered.length; i++) {
          const diff = ordered[i].order - ordered[i - 1].order;
          if (diff === 0) continue;
          const stepDir = diff > 0 ? 1 : -1;
          if (dir === 0) dir = stepDir;
          else if (dir !== stepDir) { reversed = true; break; }
        }
        if (!reversed && !bounced) {
          verifiedCorridors.push({ dayIndex: di, label: fmtShortDate(day.date) + ' (' + ordered.map(s => s.area).join(' → ') + ')' });
        }
      }
      if (bounced || reversed) {
        zigzags.push({ dayIndex: di, label: fmtShortDate(day.date) + ': ' + seq.map(s => s.area).join(' → ') });
      }
    });
    if (zigzags.length) {
      add('warn', 'Backtracking', 'Zig-zag route on ' + zigzags.length + ' day' + (zigzags.length > 1 ? 's' : ''),
        zigzags.map(z => z.label).join('; ') + '. Reorder stops along one direction to save transit time.',
        { tab: 'itinerary', dayIndex: zigzags[0].dayIndex });
    } else {
      add('pass', 'Backtracking', 'No zig-zag days',
        verifiedCorridors.length
          ? 'Verified one-way corridors: ' + verifiedCorridors.map(v => v.label).join('; ') + '. No A → B → A detours.'
          : 'No repeated non-base areas or reversed corridors detected across ' + days.length + ' days.',
        { tab: 'itinerary', dayIndex: verifiedCorridors.length ? verifiedCorridors[0].dayIndex : 0 });
    }

    // 6. Closed weekdays: compute real calendar weekday for every venue (deduped by venue prefix)
    const conflicts = [];
    const checkedVenues = [];
    const seenVenueKeys = new Set();
    const checkVenue = (name, isoDate, closedDays, target) => {
      if (!isValidISO(isoDate) || !Array.isArray(closedDays) || !closedDays.length) return;
      const key = name.split(',')[0].trim().toLowerCase().slice(0, 18);
      if (seenVenueKeys.has(key)) return;
      seenVenueKeys.add(key);
      const wd = parseISO(isoDate).getDay();
      checkedVenues.push(name + ' (' + WEEKDAYS[wd] + ')');
      if (closedDays.includes(wd)) {
        conflicts.push({
          text: name + ' is closed on ' + closedDays.map(d => WEEKDAYS_FULL[d]).join('/') + ' — scheduled on ' + fmtShortDate(isoDate),
          target
        });
      }
    };
    // Check itinerary items first so day-date edits take precedence cleanly
    days.forEach((day, di) => {
      (day.items || []).forEach(it => {
        if (Array.isArray(it.closedWeekdays) && it.closedWeekdays.length) {
          checkVenue(it.text, day.date, it.closedWeekdays, { tab: 'itinerary', dayIndex: di });
        }
      });
    });
    bookings.filter(b => b.kind === 'activity').forEach(b => {
      checkVenue(b.name, b.date, b.closedWeekdays, { tab: 'bookings' });
    });
    if (conflicts.length) {
      add('warn', 'Closed days', conflicts.length + ' closed-weekday conflict' + (conflicts.length > 1 ? 's' : ''),
        conflicts.map(c => c.text).join('; ') + '. Move the visit to an open day.',
        conflicts[0].target);
    } else {
      add('pass', 'Closed days', 'No closed-weekday conflicts',
        checkedVenues.length
          ? 'Checked calendar weekdays for: ' + checkedVenues.join(', ') + ' — all land on open days.'
          : 'No venue closed-day restrictions recorded. Add closed weekdays in Edit mode to watch them.',
        { tab: 'bookings' });
    }

    // 7. Budget settlement & optional cap check
    const cur = (trip.meta && trip.meta.currency) || '¥';
    const items = (trip.budget && trip.budget.items) || [];
    const sum = items.reduce((acc, x) => acc + (Number(x.amount) || 0), 0);
    const cap = trip.meta && trip.meta.budgetCap ? Number(trip.meta.budgetCap) : null;
    if (cap && sum > cap) {
      add('warn', 'Budget', 'Over budget cap by ' + cur + (sum - cap).toLocaleString('en-US'),
        'Itemized total ' + cur + sum.toLocaleString('en-US') + ' exceeds your ' + cur + cap.toLocaleString('en-US') + ' cap.',
        { tab: 'budget' });
    } else {
      add('pass', 'Budget', 'Budget settles to ' + cur + sum.toLocaleString('en-US'),
        items.map(x => cur + (Number(x.amount) || 0).toLocaleString('en-US')).join(' + ') +
        ' = ' + cur + sum.toLocaleString('en-US') + (cap ? ' (within ' + cur + cap.toLocaleString('en-US') + ' cap).' : '. Itemized live from Budget.'),
        { tab: 'budget' });
    }

    return rows;
  }

  const api = { WEEKDAYS, MONTHS, isValidISO, parseISO, fmtShortDate, fmtDateRange, addDaysISO, parseMins, fmtDur, runPlanChecks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PACKTUAL_CHECKS = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
