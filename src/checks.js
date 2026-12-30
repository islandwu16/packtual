/* Packtual — pure, data-driven 9-rule Plan Checks engine (browser + Node) */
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
  function fmtTime(min){
    const m = ((min % 1440) + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }
  function fmtDur(min){
    const h = Math.floor(min / 60), m = min % 60;
    return h + 'h' + (m ? ' ' + m + 'm' : '');
  }
  /* Put a day's timed items on one timeline in listed order. A backward
     jump of more than 12h means the plan crosses midnight (23:30 -> 00:30
     is one hour, not twenty-three), so later items roll into the next day. */
  function timeline(items){
    const out = [];
    let offset = 0, prev = null;
    (items || []).forEach((it, idx) => {
      const m = parseMins(it.time);
      if (m === null) return;
      if (prev !== null && m + offset < prev - 720) offset += 1440;
      const abs = m + offset;
      out.push({ ...it, idx, m, abs });
      prev = abs;
    });
    return out;
  }

  function runPlanChecks(trip){
    const rows = [];
    const add = (level, tag, title, detail, target, fix) => rows.push({ level, tag, title, detail, target, fix: fix || null });
    const days = Array.isArray(trip.days) ? trip.days : [];
    const legs = Array.isArray(trip.legs) ? trip.legs : [];
    const bookings = Array.isArray(trip.bookings) ? trip.bookings : [];

    // 1. Overloaded day: compute first-to-last timed span across every day
    const maxSpan = (trip.meta && trip.meta.maxDaySpanMin) || 840;
    const overloaded = [];
    let longest = null;
    days.forEach((day, di) => {
      const timed = timeline(day.items);
      if (timed.length < 2) return;
      const first = timed.reduce((a, b) => (b.abs < a.abs ? b : a));
      const last = timed.reduce((a, b) => (b.abs > a.abs ? b : a));
      const span = last.abs - first.abs;
      const rec = { dayIndex: di, date: fmtShortDate(day.date), span, from: first.time, to: last.time + (last.abs >= 1440 ? ' (+1d)' : ''), firstIdx: first.idx, firstAbs: first.abs, lastAbs: last.abs, earlyIdxs: timed.filter(x => x.abs < last.abs - maxSpan).map(x => x.idx) };
      if (!longest || span > longest.span) longest = rec;
      if (span > maxSpan) overloaded.push(rec);
    });
    if (overloaded.length) {
      const top = overloaded.sort((a, b) => b.span - a.span)[0];
      add('warn', 'Overloaded day', top.date + ' runs ' + fmtDur(top.span),
        'First timed item ' + top.from + ', last ' + top.to + ' (over ' + fmtDur(maxSpan) + ' limit). ' +
        (overloaded.length > 1 ? overloaded.length + ' days exceed the threshold — ' : '') +
        'Fix: start the day at ' + fmtTime(top.lastAbs - maxSpan) + ' and the span fits ' + fmtDur(maxSpan) + '.',
        { tab: 'itinerary', dayIndex: top.dayIndex },
        { label: 'Fix: start later', advice: 'Start at ' + fmtTime(top.lastAbs - maxSpan) + ' to fit the day in ' + fmtDur(maxSpan) + '.',
          ops: overloaded.flatMap(o => o.earlyIdxs.map(idx => ({ kind: 'set-time', dayIndex: o.dayIndex, itemIndex: idx, time: fmtTime(o.lastAbs - maxSpan) }))) });
    } else if (longest) {
      add('pass', 'Day load', 'No overloaded days',
        'Longest timed span is ' + fmtDur(longest.span) + ' on ' + longest.date + ' (within ' + fmtDur(maxSpan) + ' limit).',
        { tab: 'itinerary', dayIndex: longest.dayIndex });
    } else {
      add('pass', 'Day load', 'No overloaded days',
        'No day has two or more timed items yet, so no day can run over the ' + fmtDur(maxSpan) + ' limit.',
        { tab: 'itinerary', dayIndex: 0 });
    }

    // 2. Missing transport legs: match flights & overnight buses to Transport
    // legs by count per date and mode — two flights in one day need two legs.
    // Legs without a date form a shared pool that can cover any date.
    const required = []; // {dayIndex, dateISO, date, kind, mode}
    days.forEach((day, di) => {
      (day.items || []).forEach(it => {
        if (it.type === 'flight' || /\bflight\b/i.test(it.text)) {
          required.push({ dayIndex: di, dateISO: day.date || '', date: fmtShortDate(day.date), kind: 'flight', mode: 'flight' });
        }
        if ((it.type === 'night_bus' || /\bnight bus\b/i.test(it.text)) && !/arrives/i.test(it.text)) {
          required.push({ dayIndex: di, dateISO: day.date || '', date: fmtShortDate(day.date), kind: 'night bus', mode: 'night_bus' });
        }
      });
    });
    const legPool = legs.map(l => ({ mode: l.mode, dayDate: l.dayDate || '', used: false }));
    const missingLegs = [];
    // Pass 1: dated legs cover same-date requirements.
    const unmatched = required.filter(req => {
      const leg = legPool.find(l => !l.used && l.mode === req.mode && l.dayDate && l.dayDate === req.dateISO);
      if (leg) { leg.used = true; return false; }
      return true;
    });
    // Pass 2: undated legs cover whatever is left.
    unmatched.forEach(req => {
      const leg = legPool.find(l => !l.used && l.mode === req.mode && !l.dayDate);
      if (leg) leg.used = true;
      else missingLegs.push(req);
    });
    if (missingLegs.length) {
      const byKey = {};
      missingLegs.forEach(x => {
        const k = x.date + '|' + x.kind;
        byKey[k] = byKey[k] || { ...x, count: 0 };
        byKey[k].count++;
      });
      const parts = Object.values(byKey).map(x =>
        x.date + ' needs ' + x.count + ' more ' + x.kind + ' leg' + (x.count > 1 ? 's' : ''));
      add('warn', 'Missing leg', missingLegs.length + ' intercity leg' + (missingLegs.length > 1 ? 's' : '') + ' missing from Transport',
        parts.join('; ') + '. Fix: add the matching Transport legs and buffers get tracked.',
        { tab: 'transport' },
        { label: 'Fix: add legs', advice: 'Add the matching Transport legs and buffers get tracked.',
          ops: missingLegs.map(x => ({ kind: 'add-leg', leg: { mode: x.mode, dayDate: x.dateISO, title: x.kind === 'flight' ? 'Flight leg' : 'Night bus leg', sub: 'Added by Packtual fix · ' + x.date } })) });
    } else {
      add('pass', 'Missing leg', 'Every major transit item has a Transport leg',
        'All flights and overnight buses in the itinerary are represented in the ' + legs.length + ' Transport legs.',
        { tab: 'transport' });
    }

    // 3. Tight transfers: overnight arrival -> timed entry (< 300m) OR cross-area timed hops (< 60m)
    const tight = [];
    days.forEach((day, di) => {
      const timed = timeline(day.items).sort((a, b) => a.abs - b.abs);
      const arrival = timed.find(it => it.type === 'overnight_arrival' || /night bus arrives|overnight bus arrives/i.test(it.text));
      if (arrival) {
        const nextTimed = timed.find(it => it.abs > arrival.abs && (it.type === 'timed_entry' || /timed|museum|entry/i.test(it.text)));
        if (nextTimed && (nextTimed.abs - arrival.abs) < 300) {
          tight.push({
            dayIndex: di, itemIndex: nextTimed.idx, newTime: fmtTime(arrival.abs + 300),
            title: fmtShortDate(day.date) + ': timed entry ' + fmtDur(nextTimed.abs - arrival.abs) + ' after overnight arrival',
            detail: arrival.time + ' arrival → ' + nextTimed.time + ' (' + nextTimed.text + '). Fix: move entry to ' + fmtTime(arrival.abs + 300) + ' for a 5h buffer.'
          });
        }
      }
      for (let i = 1; i < timed.length; i++) {
        const prev = timed[i - 1], cur = timed[i];
        const gap = cur.abs - prev.abs;
        if (prev.area && cur.area && prev.area !== cur.area && !prev.isBase && !cur.isBase && gap < 60) {
          tight.push({
            dayIndex: di, itemIndex: cur.idx, newTime: fmtTime(prev.abs + 60),
            title: fmtShortDate(day.date) + ': ' + gap + 'm between ' + prev.area + ' and ' + cur.area,
            detail: prev.time + ' (' + prev.area + ') → ' + cur.time + ' (' + cur.area + '). Fix: move it to ' + fmtTime(prev.abs + 60) + ' for a 60 min transfer.'
          });
        }
      }
    });
    if (tight.length) {
      add('warn', 'Tight transfer', tight[0].title,
        tight[0].detail + (tight.length > 1 ? ' (+' + (tight.length - 1) + ' more)' : ''),
        { tab: 'itinerary', dayIndex: tight[0].dayIndex },
        { label: 'Fix: add buffer', advice: 'Shift the tight entry later and the transfer gets breathing room.',
          ops: tight.map(t => ({ kind: 'set-time', dayIndex: t.dayIndex, itemIndex: t.itemIndex, time: t.newTime })) });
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
          'Fix: add a stay covering ' + missing.map(fmtShortDate).join(', ') + ' and every night has a bed.',
          { tab: 'bookings' },
          { label: 'Fix: add stay', advice: 'Add a stay for the open nights and every night has a bed.',
            ops: missing.map(n => ({ kind: 'add-lodging', booking: { kind: 'lodging', name: 'Stay to book', city: '', checkIn: n, checkOut: addDaysISO(n, 1), details: 'Added by Packtual fix — replace with your hotel.' } })) });
      } else if (overlap.length) {
        add('warn', 'Lodging', 'Double-booked night on ' + overlap.slice(0, 5).map(fmtShortDate).join(', '),
          'Fix: keep one stay per night and the overlap clears.',
          { tab: 'bookings' },
          { label: null, advice: 'Keep one stay per night and the overlap clears.', ops: [] });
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
        zigzags.map(z => z.label).join('; ') + '. Fix: group same-area stops together and the day flows one way.',
        { tab: 'itinerary', dayIndex: zigzags[0].dayIndex },
        { label: 'Fix: regroup stops', advice: 'Group same-area stops together and the day flows one way.',
          ops: zigzags.map(z => ({ kind: 'regroup-day', dayIndex: z.dayIndex })) });
    } else {
      add('pass', 'Backtracking', 'No zig-zag days',
        verifiedCorridors.length
          ? 'Verified one-way corridors: ' + verifiedCorridors.map(v => v.label).join('; ') + '. No A → B → A detours.'
          : 'No repeated non-base areas or reversed corridors detected across ' + days.length + ' days.',
        { tab: 'itinerary', dayIndex: verifiedCorridors.length ? verifiedCorridors[0].dayIndex : 0 });
    }

    // 6. Closed weekdays: check EVERY record of a venue against its own date.
    // The same museum on Monday in the itinerary and Tuesday in Bookings must
    // warn for Tuesday; only exact duplicates (same name + date) collapse.
    const conflicts = [];
    const checkedVenues = [];
    const seenRecords = new Set();
    const checkVenue = (name, isoDate, closedDays, target, ref) => {
      if (!isValidISO(isoDate) || !Array.isArray(closedDays) || !closedDays.length) return;
      const key = name.trim().toLowerCase() + '|' + isoDate + '|' + closedDays.slice().sort().join(',');
      if (seenRecords.has(key)) return;
      seenRecords.add(key);
      const wd = parseISO(isoDate).getDay();
      const label = name + ' (' + WEEKDAYS[wd] + ')';
      if (!checkedVenues.includes(label)) checkedVenues.push(label);
      if (closedDays.includes(wd)) {
        conflicts.push({
          text: name + ' rests on ' + closedDays.map(d => WEEKDAYS_FULL[d]).join('/') + ' — scheduled ' + fmtShortDate(isoDate),
          target, ref: ref || null, closedDays
        });
      }
    };
    // Check itinerary items first so day-date edits take precedence cleanly
    days.forEach((day, di) => {
      (day.items || []).forEach(it => {
        if (Array.isArray(it.closedWeekdays) && it.closedWeekdays.length) {
          checkVenue(it.text, day.date, it.closedWeekdays, { tab: 'itinerary', dayIndex: di }, { dayIndex: di, itemIndex: (day.items || []).indexOf(it) });
        }
      });
    });
    bookings.forEach((b, bi) => {
      if (b.kind === 'activity') checkVenue(b.name, b.date, b.closedWeekdays, { tab: 'bookings' }, { bookingIndex: bi });
    });
    if (conflicts.length) {
      add('warn', 'Closed days', conflicts.length + ' closed-weekday conflict' + (conflicts.length > 1 ? 's' : ''),
        conflicts.map(c => c.text).join('; ') + '. Fix: shift the visit to an open day and it goes ahead.',
        conflicts[0].target,
        { label: 'Fix: move to open day', advice: 'Shift the visit to an open day and it goes ahead.',
          ops: conflicts.map(c => ({ kind: 'move-closed', ref: c.ref, closedDays: c.closedDays })).filter(o => o.ref) });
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
    // A cap of 0 is a real cap (spend nothing); only null/undefined means unset.
    const rawCap = trip.meta ? trip.meta.budgetCap : null;
    const cap = rawCap == null || rawCap === '' || !Number.isFinite(Number(rawCap)) ? null : Number(rawCap);
    if (cap !== null && sum > cap) {
      add('warn', 'Budget', 'Over budget cap by ' + cur + (sum - cap).toLocaleString('en-US'),
        'Total ' + cur + sum.toLocaleString('en-US') + ' vs cap ' + cur + cap.toLocaleString('en-US') + '. Fix: trim ' + cur + (sum - cap).toLocaleString('en-US') + ' or raise the cap to ' + cur + sum.toLocaleString('en-US') + '.',
        { tab: 'budget' },
        { label: 'Fix: raise cap', advice: 'Raise the cap to ' + cur + sum.toLocaleString('en-US') + ' and the budget balances.',
          ops: [{ kind: 'raise-cap', cap: sum }] });
    } else {
      add('pass', 'Budget', 'Budget settles to ' + cur + sum.toLocaleString('en-US'),
        items.map(x => cur + (Number(x.amount) || 0).toLocaleString('en-US')).join(' + ') +
        ' = ' + cur + sum.toLocaleString('en-US') + (cap !== null ? ' (within ' + cur + cap.toLocaleString('en-US') + ' cap).' : '. Itemized live from Budget.'),
        { tab: 'budget' });
    }

    // 8. Last-train risk: a non-base activity starting at/after the late-night
    // threshold (default 22:30, meta.lateNightMin) may strand you after the
    // last train/bus. Transport itself (night bus, flight, arrival) and
    // base-area items (hotel check-in, rest) are exempt — being out late is
    // only a risk when you still have to get back.
    const lateMin = (trip.meta && Number.isFinite(Number(trip.meta.lateNightMin)) && trip.meta.lateNightMin != null)
      ? Number(trip.meta.lateNightMin) : 1350;
    const lateFmt = String(Math.floor(lateMin / 60)).padStart(2, '0') + ':' + String(lateMin % 60).padStart(2, '0');
    const lateRisks = [];
    days.forEach((day, di) => {
      timeline(day.items).forEach(it => {
        if (it.isBase || it.overnightTransit) return;
        if (it.type === 'night_bus' || it.type === 'flight' || it.type === 'overnight_arrival') return;
        if (/\b(night bus|flight|arrives|check.?in)\b/i.test(it.text)) return;
        // abs >= 1440 means the item rolled past midnight — definitely late.
        if (it.abs >= lateMin) {
          lateRisks.push({ dayIndex: di, itemIndex: it.idx, date: fmtShortDate(day.date), time: it.time, text: it.text, area: it.area || '' });
        }
      });
    });
    if (lateRisks.length) {
      const top = lateRisks[0];
      add('warn', 'Last train', top.date + ': still out at ' + top.time + (top.area ? ' in ' + top.area : ''),
        '"' + top.text + '" starts ' + top.time + '. Fix: move it to 20:00 and the trip back stays easy.' +
        (lateRisks.length > 1 ? ' (+' + (lateRisks.length - 1) + ' more)' : ''),
        { tab: 'itinerary', dayIndex: top.dayIndex },
        { label: 'Fix: move to 20:00', advice: 'Move the late start to 20:00 and the trip back stays easy.',
          ops: lateRisks.map(r => ({ kind: 'set-time', dayIndex: r.dayIndex, itemIndex: r.itemIndex, time: '20:00' })) });
    } else {
      add('pass', 'Last train', 'No last-train risks',
        'No non-base activity starts at/after ' + lateFmt + ', so evenings end with time to get back.',
        { tab: 'itinerary', dayIndex: 0 });
    }

    // 9. Luggage conflicts: (a) check out, then sightseeing with nowhere for
    // the bags; (b) bags stored/dropped, then a flight or night bus leaves
    // the same day with no pickup in between.
    const luggageIssues = [];
    days.forEach((day, di) => {
      const items = day.items || [];
      const idxOf = re => items.findIndex(it => re.test(it.text));
      const checkoutIdx = idxOf(/\bcheck.?out\b/i);
      const storeIdx = idxOf(/\b(store|drop|leave|locker)\b[^.]*\b(luggage|bags?|suitcases?)\b|\b(luggage|bags?)\b[^.]*\b(storage|locker)\b/i);
      if (checkoutIdx >= 0 && storeIdx < 0) {
        const after = items.slice(checkoutIdx + 1).find(it => !it.isBase && !/\b(train|bus|flight|transfer)\b/i.test(it.text));
        if (after) {
          luggageIssues.push({ dayIndex: di, date: fmtShortDate(day.date), insertAfter: checkoutIdx,
            insertText: 'Store luggage at station lockers',
            detail: 'checks out, then "' + after.text + '". Fix: add locker storage after check-out and sightseeing stays hands-free.' });
        }
      }
      if (storeIdx >= 0) {
        const rest = items.slice(storeIdx + 1);
        const departIdx = rest.findIndex(it => it.type === 'flight' || it.type === 'night_bus' || /\b(flight|night bus)\b/i.test(it.text));
        if (departIdx >= 0) {
          const pickedUp = rest.slice(0, departIdx).some(it => /\b(pick ?up|collect|retrieve|grab)\b[^.]*\b(luggage|bags?|suitcases?)\b/i.test(it.text));
          if (!pickedUp) {
            luggageIssues.push({ dayIndex: di, date: fmtShortDate(day.date), insertAfter: storeIdx + departIdx - 1 < storeIdx ? storeIdx : storeIdx + departIdx - 1,
              insertText: 'Pick up luggage from lockers',
              detail: 'stores luggage, then departs ("' + rest[departIdx].text + '"). Fix: add a locker pickup before departure and bags travel with you.' });
          }
        }
      }
    });
    if (luggageIssues.length) {
      add('warn', 'Luggage', 'Luggage conflict on ' + luggageIssues[0].date,
        luggageIssues[0].date + ' ' + luggageIssues[0].detail +
        (luggageIssues.length > 1 ? ' (+' + (luggageIssues.length - 1) + ' more)' : ''),
        { tab: 'itinerary', dayIndex: luggageIssues[0].dayIndex },
        { label: 'Fix: add bag step', advice: 'Add the locker step and bags stay sorted.',
          ops: luggageIssues.map(x => ({ kind: 'insert-item', dayIndex: x.dayIndex, afterIndex: x.insertAfter, text: x.insertText })) });
    } else {
      add('pass', 'Luggage', 'No luggage conflicts',
        'Every check-out day has a bag plan, and stored luggage is picked up before departing.',
        { tab: 'itinerary', dayIndex: 0 });
    }

    return rows;
  }

  /* Apply a check's fix ops to a clone; returns the fixed trip. */
  function applyFix(trip, fix){
    const next = JSON.parse(JSON.stringify(trip));
    const ops = (fix && fix.ops) || [];
    // Inserts/moves last so earlier indices stay valid.
    const ordered = ops.slice().sort((a, b) =>
      ((b.afterIndex ?? b.ref?.itemIndex ?? 0) - (a.afterIndex ?? a.ref?.itemIndex ?? 0)));
    ordered.forEach(op => {
      if (op.kind === 'set-time') {
        const it = next.days[op.dayIndex] && next.days[op.dayIndex].items[op.itemIndex];
        if (it) it.time = op.time;
      } else if (op.kind === 'add-leg') {
        next.legs = next.legs || []; next.legs.push(op.leg);
      } else if (op.kind === 'add-lodging') {
        next.bookings = next.bookings || []; next.bookings.push(op.booking);
      } else if (op.kind === 'raise-cap') {
        next.meta = next.meta || {}; next.meta.budgetCap = op.cap;
      } else if (op.kind === 'insert-item') {
        const day = next.days[op.dayIndex]; if (!day) return;
        const ref = day.items[op.afterIndex];
        day.items.splice(op.afterIndex + 1, 0, { time: ref ? ref.time : '10:00', text: op.text, area: ref ? (ref.area || '') : '', isBase: true });
      } else if (op.kind === 'regroup-day') {
        const day = next.days[op.dayIndex]; if (!day) return;
        const times = day.items.map(it => it.time);
        const seen = []; const grouped = [];
        day.items.forEach(it => { if (it.area && !it.isBase && !seen.includes(it.area)) seen.push(it.area); });
        seen.sort((a, b) => {
          const oa = Math.min(...day.items.filter(it => it.area === a).map(it => it.stopOrder ?? 99));
          const ob = Math.min(...day.items.filter(it => it.area === b).map(it => it.stopOrder ?? 99));
          return oa - ob;
        });
        seen.forEach(a => day.items.forEach(it => { if (it.area === a && !it.isBase) grouped.push(it); }));
        day.items.forEach(it => { if (!grouped.includes(it)) grouped.push(it); });
        grouped.forEach((it, i) => { it.time = times[i]; });
        day.items = grouped;
      } else if (op.kind === 'move-closed') {
        const ref = op.ref || {};
        if (typeof ref.bookingIndex === 'number') {
          const b = next.bookings[ref.bookingIndex]; if (!b) return;
          let d = b.date;
          for (let i = 0; i < 7 && op.closedDays.includes(parseISO(d).getDay()); i++) d = addDaysISO(d, 1);
          b.date = d;
        } else if (typeof ref.dayIndex === 'number') {
          const from = next.days[ref.dayIndex]; if (!from) return;
          const item = from.items[ref.itemIndex]; if (!item) return;
          let target = null;
          for (let step = 1; step < next.days.length; step++) {
            [ref.dayIndex + step, ref.dayIndex - step].forEach(di => {
              const cand = next.days[di];
              if (!target && cand && isValidISO(cand.date) && !op.closedDays.includes(parseISO(cand.date).getDay())) target = di;
            });
            if (target !== null) break;
          }
          if (target === null) return;
          from.items.splice(ref.itemIndex, 1);
          next.days[target].items.push(item);
          next.days[target].items.sort((a, b) => (parseMins(a.time) ?? 9999) - (parseMins(b.time) ?? 9999));
        }
      }
    });
    return next;
  }

  const api = { WEEKDAYS, MONTHS, isValidISO, parseISO, fmtShortDate, fmtDateRange, addDaysISO, parseMins, fmtDur, fmtTime, runPlanChecks, applyFix };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PACKTUAL_CHECKS = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
