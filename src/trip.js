/* Packtual — trip model helpers: schema normalization, plain-text import,
   zero-backend share links, item ordering (browser + Node, no dependencies) */
(function(root){
  const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function isObj(x){ return x && typeof x === 'object' && !Array.isArray(x); }
  function asArray(x){ return Array.isArray(x) ? x : []; }
  function asStr(x, fallback){ return typeof x === 'string' && x.trim() ? x : (fallback || ''); }
  function asNum(x, fallback){
    const n = Number(x);
    return Number.isFinite(n) ? n : (fallback == null ? 0 : fallback);
  }
  function clone(x){ return JSON.parse(JSON.stringify(x)); }

  function normalizeClosedDays(x){
    return [...new Set(asArray(x).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))];
  }

  function normalizeItem(it){
    if (!isObj(it)) return null;
    const text = asStr(it.text, asStr(it.title, ''));
    if (!text) return null;
    const out = { time: asStr(it.time, 'Flex'), text };
    if (asStr(it.area)) out.area = it.area.trim();
    if (asStr(it.type)) out.type = it.type;
    if (it.isBase) out.isBase = true;
    if (it.overnightTransit) out.overnightTransit = true;
    if (typeof it.stopOrder === 'number' && Number.isFinite(it.stopOrder)) out.stopOrder = it.stopOrder;
    const closed = normalizeClosedDays(it.closedWeekdays);
    if (closed.length) out.closedWeekdays = closed;
    return out;
  }

  function normalizeDay(day, idx){
    const d = isObj(day) ? day : {};
    return {
      date: typeof d.date === 'string' ? d.date : '',
      title: asStr(d.title, 'Day ' + (idx + 1)),
      region: asStr(d.region, 'tokyo'),
      pose: asStr(d.pose, 'pose1'),
      cornerOrn: typeof d.cornerOrn === 'number' ? d.cornerOrn : undefined,
      mapQuery: asStr(d.mapQuery, '') || ((asArray(d.items).map(normalizeItem).filter(Boolean).find(it => it.area) || {}).area) || asStr(d.title, ''),
      items: asArray(d.items).map(normalizeItem).filter(Boolean)
    };
  }

  function normalizeLeg(leg){
    if (!isObj(leg)) return null;
    const origin = asStr(leg.origin, '');
    const destination = asStr(leg.destination, '');
    const title = asStr(leg.title, [origin, destination].filter(Boolean).join(' → ') || 'Transport leg');
    return {
      dayDate: typeof leg.dayDate === 'string' ? leg.dayDate : '',
      mode: asStr(leg.mode, 'rail'),
      title,
      sub: asStr(leg.sub, ''),
      origin, destination,
      steps: asArray(leg.steps).filter(s => typeof s === 'string')
    };
  }

  function normalizeBooking(b){
    if (!isObj(b)) return null;
    const name = asStr(b.name, '');
    if (!name) return null;
    if (b.kind === 'lodging') {
      return {
        kind: 'lodging', name,
        city: asStr(b.city, ''),
        checkIn: typeof b.checkIn === 'string' ? b.checkIn : '',
        checkOut: typeof b.checkOut === 'string' ? b.checkOut : '',
        details: asStr(b.details, '')
      };
    }
    return {
      kind: 'activity', name,
      date: typeof b.date === 'string' ? b.date : '',
      time: asStr(b.time, ''),
      closedWeekdays: normalizeClosedDays(b.closedWeekdays),
      details: asStr(b.details, '')
    };
  }

  /* Fill every missing field with a safe default so partial imports,
     stale localStorage, or shared links can never white-screen the app. */
  function normalizeTrip(input){
    const src = isObj(input) ? clone(input) : {};
    const meta = isObj(src.meta) ? src.meta : {};
    const days = asArray(src.days).map(normalizeDay);
    if (!days.length) {
      days.push({ date: '', title: 'Day 1', region: 'tokyo', pose: 'pose1', mapQuery: '', items: [] });
    }
    let cities = [...new Set(asArray(meta.cities).filter(c => typeof c === 'string' && c.trim()).map(c => c.trim()))];
    if (!cities.length) {
      const areas = [];
      days.forEach(d => d.items.forEach(it => { if (it.area && !areas.includes(it.area)) areas.push(it.area); }));
      cities = (areas.length ? areas : ['MY TRIP']).map(a => a.toUpperCase());
    }
    /* Bottom route bar: one node per city, any count (4/5/6+).
       Explicit stops only supply a dayIndex hint when the label matches;
       positions are always spread evenly so a new data pack adapts. */
    const hints = {};
    asArray(meta.routeStops).forEach(s => {
      if (isObj(s) && asStr(s.label)) hints[s.label.trim().toUpperCase()] = Math.floor(asNum(s.dayIndex, -1));
    });
    let prevDay = 0;
    const routeStops = cities.map((label, i, arr) => {
      const key = label.toUpperCase();
      let dayIndex = hints[key];
      if (!(dayIndex >= 0)) {
        dayIndex = days.findIndex(d =>
          (d.title + ' ' + d.mapQuery + ' ' + d.items.map(it => it.area || '').join(' ')).toUpperCase().includes(key));
      }
      if (dayIndex < 0) dayIndex = arr.length === 1 ? 0 : Math.round(((days.length - 1) * i) / (arr.length - 1));
      dayIndex = Math.max(prevDay, Math.min(days.length - 1, dayIndex));
      prevDay = dayIndex;
      return { label, x: arr.length === 1 ? 50 : 6 + Math.round((88 * i) / (arr.length - 1)), dayIndex };
    });
    const budget = isObj(src.budget) ? src.budget : {};
    return {
      id: asStr(src.id, 'custom'),
      _v: src._v,
      meta: {
        title: asStr(meta.title, 'My Trip'),
        cities,
        startMapQuery: asStr(meta.startMapQuery, cities[0] || ''),
        currency: asStr(meta.currency, '¥'),
        maxDaySpanMin: Math.max(60, asNum(meta.maxDaySpanMin, 840)),
        // 0 is a valid cap; only missing/invalid means "no cap".
        budgetCap: meta.budgetCap == null || meta.budgetCap === '' || !Number.isFinite(Number(meta.budgetCap))
          ? null : Math.max(0, Number(meta.budgetCap)),
        routeStops
      },
      days,
      legs: asArray(src.legs).map(normalizeLeg).filter(Boolean),
      bookings: asArray(src.bookings).map(normalizeBooking).filter(Boolean),
      budget: {
        note: asStr(budget.note, 'Your figures, stored only on this device.'),
        items: asArray(budget.items)
          .filter(isObj)
          .map(it => ({ label: asStr(it.label, 'Item'), amount: Math.max(0, asNum(it.amount, 0)) }))
      },
      checklist: asArray(src.checklist)
        .map(c => typeof c === 'string' ? { text: c, done: false }
          : isObj(c) && asStr(c.text) ? { text: c.text, done: !!c.done } : null)
        .filter(Boolean)
    };
  }

  /* Insert a timed item in chronological position; untimed items keep
     their slots and a new untimed item simply appends. */
  function parseMins(t){
    const m = /^(\d{1,2}):(\d{2})$/.exec((t || '').trim());
    if (!m) return null;
    const h = +m[1], min = +m[2];
    return h <= 23 && min <= 59 ? h * 60 + min : null;
  }
  function insertItemSorted(items, item){
    const t = parseMins(item && item.time);
    if (t === null) { items.push(item); return items; }
    const at = items.findIndex(it => {
      const m = parseMins(it.time);
      return m !== null && m > t;
    });
    if (at === -1) items.push(item);
    else items.splice(at, 0, item);
    return items;
  }
  function resortDayItems(day){
    if (!day || !Array.isArray(day.items)) return day;
    const timed = day.items.filter(it => parseMins(it.time) !== null)
      .sort((a, b) => parseMins(a.time) - parseMins(b.time));
    let k = 0;
    day.items = day.items.map(it => parseMins(it.time) !== null ? timed[k++] : it);
    return day;
  }

  /* ---- Plain-text plan import ----
     2027-03-01
     09:00 Flight to Tokyo @ Haneda
     11:30 Museum (closed Tue) @ Ueno
     Budget cap: 80000                                        */
  function parsePlainTextPlan(text){
    const lines = String(text || '').split(/\r?\n/);
    let title = '';
    let budgetCap = null;
    const days = [];
    let current = null;
    const warnings = [];

    const weekdayIndex = name => {
      const key = String(name || '').slice(0, 3).toLowerCase();
      return WEEKDAYS.findIndex(w => w.toLowerCase() === key);
    };

    lines.forEach(raw => {
      const line = raw.trim();
      if (!line) return;
      let m;
      if ((m = /^#\s*(.+)$/.exec(line))) { title = m[1].trim(); return; }
      if ((m = /^(?:budget(?:\s*cap)?|cap)\s*[:=]?\s*[¥$€£]?\s*([\d,]+)$/i.exec(line))) {
        budgetCap = Number(m[1].replace(/,/g, '')); // keep 0 as a real cap
        return;
      }
      if ((m = /^(\d{4}-\d{2}-\d{2})(?:\s*[—–\-:]\s*(.+))?$/.exec(line))) {
        current = { date: m[1], title: (m[2] || '').trim(), items: [] };
        days.push(current);
        return;
      }
      if ((m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})(?:,?\s*(\d{4}))?(?:\s*[—–\-:]\s*(.+))?$/i.exec(line))) {
        const year = m[3] ? +m[3] : new Date().getFullYear();
        const month = MONTHS.findIndex(x => x.toLowerCase() === m[1].slice(0, 3).toLowerCase()) + 1;
        const iso = year + '-' + String(month).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0');
        current = { date: iso, title: (m[4] || '').trim(), items: [] };
        days.push(current);
        return;
      }
      if ((m = /^day\s+(\d+)(?:\s*[—–\-:]\s*(.+))?$/i.exec(line))) {
        current = { date: '', title: (m[2] || ('Day ' + m[1])).trim(), items: [] };
        days.push(current);
        return;
      }
      if (!current) {
        if (!title) { title = line; return; }
        current = { date: '', title: 'Day 1', items: [] };
        days.push(current);
      }
      let time = 'Flex';
      let rest = line;
      if ((m = /^(\d{1,2}:\d{2})\s+(.+)$/.exec(line))) { time = m[1]; rest = m[2].trim(); }
      else if ((m = /^(morning|afternoon|evening|night|midday|noon)\s*[—–\-:]\s*(.+)$/i.exec(line))) {
        time = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
        rest = m[2].trim();
      }
      let area;
      if ((m = /^(.*?)\s*@\s*([^@]+)$/.exec(rest))) { rest = m[1].trim(); area = m[2].trim(); }
      let closedWeekdays;
      if ((m = /^(.*?)\s*\(closed\s+([A-Za-z]{3,9})\)\s*$/i.exec(rest))) {
        const wd = weekdayIndex(m[2]);
        if (wd >= 0) { rest = m[1].trim(); closedWeekdays = [wd]; }
      }
      if (!rest) { warnings.push('Skipped empty line: ' + line); return; }
      const item = { time, text: rest };
      if (area) item.area = area;
      if (closedWeekdays) item.closedWeekdays = closedWeekdays;
      if (/\bnight bus\b/i.test(rest) && !/arrives/i.test(rest)) { item.type = 'night_bus'; item.overnightTransit = true; }
      else if (/night bus arrives|overnight bus arrives/i.test(rest)) item.type = 'overnight_arrival';
      else if (/\bflight\b/i.test(rest)) item.type = 'flight';
      else if (/timed entry|museum/i.test(rest) && parseMins(time) !== null) item.type = 'timed_entry';
      insertItemSorted(current.items, item);
    });

    if (!days.length || !days.some(d => d.items.length)) {
      throw new Error('No dated days or timed items found. Try the example format.');
    }
    days.forEach((d, i) => {
      if (!d.title) {
        const firstArea = (d.items.find(it => it.area) || {}).area;
        d.title = firstArea ? 'Day ' + (i + 1) + ' — ' + firstArea : 'Day ' + (i + 1);
      }
    });
    const trip = normalizeTrip({
      id: 'custom',
      meta: { title: title || 'My Trip', budgetCap },
      days,
      legs: [], bookings: [],
      budget: { note: 'Add your own figures in Edit mode.', items: [] },
      checklist: []
    });
    return { trip, warnings };
  }

  /* ---- Zero-backend share links: trip JSON -> deflate -> base64url in #plan= ---- */
  function bytesToBase64Url(bytes){
    let bin = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function base64UrlToBytes(s){
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function pipeBytes(bytes, stream){
    const writer = stream.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const chunks = [];
    const reader = stream.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((a, c) => a + c.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    chunks.forEach(c => { out.set(c, off); off += c.length; });
    return out;
  }
  async function encodeShare(trip){
    const json = JSON.stringify(normalizeTrip(trip));
    const raw = new TextEncoder().encode(json);
    if (typeof CompressionStream !== 'undefined') {
      try {
        const deflated = await pipeBytes(raw, new CompressionStream('deflate-raw'));
        if (deflated.length < raw.length) return 'z.' + bytesToBase64Url(deflated);
      } catch (e) { /* fall through to plain encoding */ }
    }
    return 'j.' + bytesToBase64Url(raw);
  }
  async function decodeShare(payload){
    const s = String(payload || '').trim();
    const dot = s.indexOf('.');
    if (dot < 1) throw new Error('Share link is incomplete.');
    const kind = s.slice(0, dot);
    const bytes = base64UrlToBytes(s.slice(dot + 1));
    let raw = bytes;
    if (kind === 'z') {
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open compressed share links.');
      raw = await pipeBytes(bytes, new DecompressionStream('deflate-raw'));
    } else if (kind !== 'j') {
      throw new Error('Unknown share link format.');
    }
    return normalizeTrip(JSON.parse(new TextDecoder().decode(raw)));
  }

  /* Map a continuous day position (e.g. 4.5 = halfway through day 5) to the
     bottom route bar's x percentage, interpolating between city stops.
     After the last stop it eases toward 94% by the final day. */
  function routeProgressX(stops, dayFloat, totalDays){
    const list = asArray(stops).filter(x => isObj(x) && Number.isFinite(Number(x.x)));
    if (!list.length) return 6;
    const d = Math.max(0, Math.min(Math.max(0, (totalDays || 1) - 1), Number(dayFloat) || 0));
    if (d <= list[0].dayIndex) return list[0].x;
    for (let i = 1; i < list.length; i++) {
      if (d <= list[i].dayIndex) {
        const prev = list[i - 1], cur = list[i];
        const span = Math.max(1, cur.dayIndex - prev.dayIndex);
        return prev.x + (cur.x - prev.x) * ((d - prev.dayIndex) / span);
      }
    }
    const last = list[list.length - 1];
    const endDay = Math.max(last.dayIndex, (totalDays || 1) - 1);
    if (endDay === last.dayIndex) return last.x;
    return last.x + (94 - last.x) * ((d - last.dayIndex) / (endDay - last.dayIndex));
  }

  const api = { normalizeTrip, parsePlainTextPlan, encodeShare, decodeShare, insertItemSorted, resortDayItems, parseMins, routeProgressX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PACKTUAL_TRIP = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
