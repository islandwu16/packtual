document.documentElement.style.overflowY='auto';document.body.style.overflowY='auto';
/* Packtual — local-first UI, interactive editor, DRIFT route progress & snow canvas */
(function(){
  /* Safety: never start with a leftover inert/overflow lock swallowing taps */
  ['.phone', '#routeBottom', '#checksFab'].forEach(sel => {
    const el = document.querySelector(sel);
    if (el && 'inert' in el) el.inert = false;
  });
  const PRESETS = window.PACKTUAL_PRESETS;
  const { WEEKDAYS, MONTHS, isValidISO, parseISO, fmtShortDate, fmtDateRange, parseMins, runPlanChecks, applyFix } = window.PACKTUAL_CHECKS;
  const { normalizeTrip, parsePlainTextPlan, encodeShare, decodeShare, insertItemSorted, resortDayItems, routeProgressX } = window.PACKTUAL_TRIP;

  /* Asset paths (overridden by window.PACKTUAL_ASSETS in single-file bundle) */
  const ASSETS = window.PACKTUAL_ASSETS || {
    avatar: './assets/avatar.webp',
    driftHd: './assets/drift-hd.webp?v=20261230j',
    driftLeap: './assets/drift-leap.webp?v=20261230j',
    cover: './assets/cover.webp',
    corner0: './assets/corner0.webp',
    corner1: './assets/corner1.webp',
    corner2: './assets/corner2.webp',
    corner3: './assets/corner3.webp',
    footDrift: './assets/footDrift.webp',
    pose0: './assets/pose0.webp',
    pose1: './assets/pose1.webp',
    pose2: './assets/pose2.webp',
    pose3: './assets/pose3.webp',
    pose4: './assets/pose4.webp',
    pose6: './assets/pose6.webp',
    routeMark: './assets/routeMark.webp'
  };
  const CORNER_ORNS = [ASSETS.corner0, ASSETS.corner1, ASSETS.corner2, ASSETS.corner3];

  document.getElementById('coverImg').src = ASSETS.cover;
  if (ASSETS.driftHd) document.getElementById('mascotImg').src = ASSETS.driftHd;
  if (ASSETS.driftLeap) { const pre = new Image(); pre.src = ASSETS.driftLeap; }
  document.getElementById('footDriftImg').src = ASSETS.footDrift;
  document.getElementById('routeMarkerImg').src = ASSETS.routeMark;

  const STORAGE_KEY = 'packtual_state_v3';
  const STATE_VERSION = 3;

  function clone(obj){ return JSON.parse(JSON.stringify(obj)); }
  function esc(s){
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function backupRawState(raw, suffix){
    try {
      const key = STORAGE_KEY + '_backup_' + suffix;
      if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
    } catch (e) { /* backup is best-effort; never block startup */ }
  }
  function loadState(){
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed._v === STATE_VERSION) return normalizeTrip(parsed);
        /* Older schema: keep a backup copy, then migrate through
           normalizeTrip instead of deleting the user's trip. */
        backupRawState(raw, 'v' + ((parsed && parsed._v) || 'unknown'));
        return normalizeTrip(parsed);
      } catch (e) {
        backupRawState(raw, 'corrupt');
      }
    }
    return normalizeTrip(clone(PRESETS.japan));
  }

  let state = loadState();
  let editMode = false;
  let activeTab = 'itinerary';
  let lastChecks = [];

  function saveState(){
    state._v = STATE_VERSION;
    let ok = true;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { ok = false; }
    const banner = document.getElementById('storageBanner');
    if (banner) banner.style.display = ok ? 'none' : 'flex';
    updateDirtyBanner();
    return ok;
  }

  /* One-level undo for destructive replaces (reset / preset switch / import) */
  let undoSnapshot = null;
  function snapshotForUndo(label){
    undoSnapshot = { label, state: clone(state) };
    const banner = document.getElementById('undoBanner');
    const text = document.getElementById('undoText');
    if (text) text.textContent = label;
    if (banner) banner.style.display = 'flex';
  }
  function hideUndo(){
    undoSnapshot = null;
    const banner = document.getElementById('undoBanner');
    if (banner) banner.style.display = 'none';
  }
  function showToast(msg){
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove('on'), 4200);
  }

  /* Trial-render a candidate trip before persisting it, so a partial
     import or broken share link can never white-screen the app. */
  function applyTrip(candidate, opts){
    const prev = state;
    try {
      const next = normalizeTrip(candidate);
      runPlanChecks(next);
      if (opts && opts.undoLabel) snapshotForUndo(opts.undoLabel);
      state = next;
      renderAll();
      if (!opts || opts.save !== false) saveState();
      return true;
    } catch (err) {
      state = prev;
      try { renderAll(); } catch (e) {}
      return false;
    }
  }

  /* Compare structural plan fields only — ticking checklist items shouldn't trigger an "edited copy" warning */
  function structuralSnapshot(trip){
    const copy = clone(trip);
    delete copy._v;
    if (Array.isArray(copy.checklist)) {
      copy.checklist = copy.checklist.map(c => ({ text: c.text }));
    }
    return JSON.stringify(copy);
  }
  function isDirty(){
    const preset = PRESETS[state.id];
    if (!preset) return true;
    return structuralSnapshot(state) !== structuralSnapshot(preset);
  }
  function updateDirtyBanner(){
    const el = document.getElementById('dirtyBanner');
    if (el) el.style.display = isDirty() ? 'flex' : 'none';
    const btn = document.getElementById('dirtyResetBtn');
    if (btn) btn.textContent = PRESETS[state.id] ? 'Reset to sample' : 'Reset to blank template';
  }

  /* Frame ornaments (region landmark line-art) */
  const FX = [18, 72, 38, 84, 26, 60, 46, 78, 32, 66, 52];
  const FLAKE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M12 3l-2.4 2.8M12 3l2.4 2.8M12 21l-2.4-2.8M12 21l2.4-2.8"/></svg>';

  function motif(region, fx){
    const LINE = '#6d8fa3', SOFT = '#fbfcfc', WARM = '#c73e2e', GOLD = '#e3b341';
    if (region === 'hokkaido') {
      return '<path d="M0 26 Q14 12 '+(fx-14)+' 20 Q'+fx+' 6 '+(fx+16)+' 19 Q88 11 100 24 L100 30 L0 30 Z" fill="'+SOFT+'" stroke="'+LINE+'" stroke-width="0.7"/>'
        + [fx-26, fx+24, fx+34].map(x => '<path d="M'+x+' 27 l1.6 7 l1.6 -7 Z" fill="#cfe6f2" stroke="'+LINE+'" stroke-width="0.4"/>').join('')
        + '<path d="M'+fx+' 12 c-2.4-3 2.4-4.4 0-7.4 M'+(fx+5)+' 13 c-2.4-3 2.4-4.4 0-7.4" fill="none" stroke="'+LINE+'" stroke-width="0.9" stroke-linecap="round"/>'
        + '<path d="M'+(fx-20)+' 20 l3.4-8 3.4 8 M'+(fx-18.4)+' 16.4 h3.2" fill="none" stroke="#2f7a52" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    if (region === 'osaka') {
      return '<path d="M0 28 L'+(fx-26)+' 28 L'+(fx-21)+' 20 L'+(fx-15)+' 20 L'+(fx-11)+' 13 L'+(fx-6)+' 13 L'+(fx-3)+' 7 L'+(fx+3)+' 7 L'+(fx+6)+' 13 L'+(fx+11)+' 13 L'+(fx+15)+' 20 L'+(fx+21)+' 20 L'+(fx+26)+' 28 L100 28" fill="'+SOFT+'" stroke="'+LINE+'" stroke-width="0.8" stroke-linejoin="round"/>'
        + '<path d="M'+(fx-21)+' 20 h42 M'+(fx-11)+' 13 h22" stroke="#2e7d74" stroke-width="1.1"/>'
        + '<circle cx="'+(fx-3.4)+'" cy="5.4" r="1.5" fill="'+GOLD+'"/><circle cx="'+(fx+3.4)+'" cy="5.4" r="1.5" fill="'+GOLD+'"/>';
    }
    if (region === 'kyoto') {
      let out = '';
      for (let i = 0; i < 4; i++) {
        const wd = 9 + i * 5, y = 9 + i * 5.4;
        out += '<path d="M'+(fx-wd)+' '+(y+3.4)+' Q'+fx+' '+(y-1.6)+' '+(fx+wd)+' '+(y+3.4)+' L'+(fx+wd-2.4)+' '+(y+5)+' L'+(fx-wd+2.4)+' '+(y+5)+' Z" fill="'+(i%2?'#d99a86':'#b5523f')+'" opacity="0.92"/>';
      }
      out += '<path d="M'+fx+' 9 V3" stroke="'+LINE+'" stroke-width="0.9" stroke-linecap="round"/><circle cx="'+fx+'" cy="4.6" r="1.4" fill="'+GOLD+'"/>';
      out += [8, 16, 84, 92].map(x => '<path d="M'+x+' 30 V17 M'+x+' 21 l3.4-2.6 M'+x+' 25 l-3.4-2.6" fill="none" stroke="#3e8a5a" stroke-width="0.9" stroke-linecap="round"/>').join('');
      return out;
    }
    return '<path d="M0 29 L'+(fx-24)+' 29 L'+(fx-6)+' 9 L'+fx+' 15 L'+(fx+6)+' 9 L'+(fx+24)+' 29 L100 29" fill="'+SOFT+'" stroke="'+LINE+'" stroke-width="0.8" stroke-linejoin="round"/>'
      + '<path d="M'+(fx-6)+' 9 L'+fx+' 15 L'+(fx+6)+' 9 L'+(fx+9.4)+' 14.4 Q'+fx+' 17.4 '+(fx-9.4)+' 14.4 Z" fill="#ffffff" stroke="'+LINE+'" stroke-width="0.4"/>'
      + '<path d="M'+(fx+32)+' 26 v5" stroke="'+LINE+'" stroke-width="0.7"/><ellipse cx="'+(fx+32)+'" cy="35" rx="2.8" ry="3.8" fill="'+WARM+'" opacity="0.92"/>'
      + '<path d="M'+(fx+30)+' 32.4 h4 M'+(fx+30)+' 37.6 h4" stroke="#8f2a1e" stroke-width="0.6"/>';
  }

  function inferFlightRoute(day, item){
    const txt = ((item && item.text) || '') + ' ' + ((item && item.area) || '');
    if (/Kansai|Osaka|Sapporo/i.test(txt) && /Kansai|Osaka/i.test(txt)) {
      return { origin: 'New Chitose Airport', destination: 'Kansai International Airport' };
    }
    if (/Narita/i.test(txt)) {
      return { origin: 'Narita International Airport', destination: 'Narita International Airport' };
    }
    if (/Haneda/i.test(txt) && /Sapporo/i.test(txt)) {
      return { origin: 'Haneda Airport', destination: 'New Chitose Airport' };
    }
    const dep = (item && item.area) || 'Departure Airport';
    return { origin: dep, destination: dep };
  }

  /* renderAll replaces panel DOM; remember the focused field so continuous
     editing doesn't lose focus/caret. Only restore if focus was actually
     lost to <body> — never steal it back from a field the user tabbed to. */
  function captureFocus(){
    const ae = document.activeElement;
    if (!ae || ae === document.body || !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(ae.tagName)) return null;
    const key = { id: ae.id || '', act: ae.dataset ? ae.dataset.act || '' : '',
      d: ae.dataset ? ae.dataset.d : undefined, i: ae.dataset ? ae.dataset.i : undefined,
      name: ae.getAttribute('name') || '',
      formAct: ae.form && ae.form.dataset ? ae.form.dataset.act || '' : '',
      formD: ae.form && ae.form.dataset ? ae.form.dataset.d : undefined };
    try { key.selStart = ae.selectionStart; key.selEnd = ae.selectionEnd; } catch (e) {}
    return key;
  }
  function restoreFocus(key){
    if (!key) return;
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae.isConnected) return;
    let el = null;
    if (key.id) el = document.getElementById(key.id);
    if (!el && key.act) {
      el = [...document.querySelectorAll('[data-act="' + key.act + '"]')].find(x =>
        (key.d === undefined || x.dataset.d === key.d) &&
        (key.i === undefined || x.dataset.i === key.i));
    }
    if (!el && key.name && key.formAct) {
      const form = [...document.querySelectorAll('form[data-act="' + key.formAct + '"]')]
        .find(f => key.formD === undefined || f.dataset.d === key.formD);
      if (form) el = form.querySelector('[name="' + key.name + '"]');
    }
    if (!el) return;
    el.focus();
    if (key.selStart != null && el.setSelectionRange) {
      try { el.setSelectionRange(key.selStart, key.selEnd); } catch (e) {}
    }
  }
  function renderAll(){
    const focusKey = captureFocus();
    renderAllInner();
    restoreFocus(focusKey);
  }
  function renderAllInner(){
    const cur = state.meta.currency || '¥';
    const totalBudget = state.budget.items.reduce((a, b) => a + (Number(b.amount) || 0), 0);
    const doneCount = state.checklist.filter(c => c.done).length;

    // Cover & stats
    document.getElementById('coverCities').textContent = state.meta.cities.join(' · ');
    const validDates = state.days.map(d => d.date).filter(isValidISO).sort();
    const firstD = validDates[0] ? parseISO(validDates[0]) : null;
    const lastD = validDates[validDates.length - 1] ? parseISO(validDates[validDates.length - 1]) : null;
    const rangeStr = firstD && lastD
      ? (firstD.getMonth() === lastD.getMonth()
          ? MONTHS[firstD.getMonth()] + ' ' + firstD.getDate() + ' – ' + lastD.getDate()
          : MONTHS[firstD.getMonth()] + ' ' + firstD.getDate() + ' – ' + MONTHS[lastD.getMonth()] + ' ' + lastD.getDate())
      : '';
    document.getElementById('coverRoute').textContent =
      state.meta.title + (rangeStr ? ' · ' + rangeStr : '') + ' · ' + state.days.length + ' days';

    document.getElementById('statBudget').textContent = cur + totalBudget.toLocaleString('en-US');
    document.getElementById('statChecklist').textContent = doneCount + '/' + state.checklist.length;

    // Plan Checks (clickable rows jump to target day/tab)
    lastChecks = runPlanChecks(state);
    const warns = lastChecks.filter(r => r.level === 'warn').length;
    const passed = lastChecks.length - warns;
    const checksCountEl = document.getElementById('checksCount');
    const checksLabelEl = document.getElementById('checksLabel');
    checksCountEl.textContent = warns + ' / ' + lastChecks.length;
    checksCountEl.className = warns ? 'warns' : 'all-clear';
    checksLabelEl.textContent = warns ? 'WARNINGS' : 'ALL CLEAR';
    checksLabelEl.className = warns ? 'warns' : 'all-clear';
    const fab = document.getElementById('checksFab');
    const fabText = warns + ' alert' + (warns === 1 ? '' : 's') + ' · ' + passed + ' passed';
    if (document.getElementById('checksFabText').textContent !== fabText) {
      document.getElementById('checksFabText').textContent = fabText;
      fab.classList.remove('pop'); void fab.offsetWidth; fab.classList.add('pop');
    }
    fab.className = 'checks-fab ' + (warns ? 'has-warns' : 'all-clear');
    document.getElementById('checksSub').textContent =
      warns + ' thing' + (warns === 1 ? '' : 's') + ' to watch, ' + (lastChecks.length - warns) +
      ' checks passed — tap any check to jump to its section.';
    const scoreWarnsEl = document.getElementById('scoreWarns');
    if (scoreWarnsEl) {
      scoreWarnsEl.textContent = warns;
      document.getElementById('scorePassed').textContent = passed;
      document.getElementById('scoreTotal').textContent = lastChecks.length;
    }
    const demoBtn = document.getElementById('demoMistakesBtn');
    if (demoBtn) {
      const inDemo = state.id === 'stress';
      demoBtn.innerHTML = inDemo ? '&#10003; Back to the normal trip' : '&#9888; See it catch mistakes';
      demoBtn.classList.toggle('restore', inDemo);
      const note = document.getElementById('sellingExample');
      if (note && inDemo) note.textContent = 'This broken Kyoto weekend fires all 9 checks below. One tap restores your previous trip.';
    }
    const orderedChecks = lastChecks.map((r, idx) => ({ r, idx }))
      .sort((a, b) => (a.r.level === b.r.level ? a.idx - b.idx : a.r.level === 'warn' ? -1 : 1));
    const caseStrip = document.getElementById('caseStrip');
    if (caseStrip) {
      const warnRows = orderedChecks.filter(x => x.r.level === 'warn');
      caseStrip.className = 'case-strip' + (warnRows.length ? ' has-warns' : ' all-clear');
      caseStrip.innerHTML = warnRows.length
        ? '<b>Live example — ' + esc(state.meta.title) + ': ' + warnRows.length + ' problem' + (warnRows.length === 1 ? '' : 's') + ' found</b>' +
          warnRows.map(x => '<button class="case-chip" type="button" data-check-idx="' + x.idx + '">! ' + esc(x.r.tag) + '</button>').join('')
        : '<b>Live example — ' + esc(state.meta.title) + ': all 9 checks green</b>';
    }
    document.getElementById('checksList').innerHTML = orderedChecks.map(({ r, idx }) =>
      '<div class="check-row ' + r.level + '">' +
      '<button class="check-main" type="button" data-check-idx="' + idx + '">' +
      '<span class="check-ico ' + r.level + '">' + (r.level === 'warn' ? '!' : '✓') + '</span>' +
      '<span class="check-body"><span class="check-tag">' + esc(r.tag) + '</span><br><b>' + esc(r.title) + '</b>' +
      (r.level === 'warn' && r.fix ? '<br><span class="check-fix-advice">' + esc(r.fix.advice) + '</span>' : '') + '</span>' +
      '<span class="check-go" aria-hidden="true">&#8250;</span></button>' +
      (r.level === 'warn' && r.fix && r.fix.label && r.fix.ops.length
        ? '<button class="fix-btn" type="button" data-fix-idx="' + idx + '">' + esc(r.fix.label) + '</button>' : '') +
      '</div>'
    ).join('');

    // Itinerary panel
    document.getElementById('panel-itinerary').innerHTML = state.days.map((day, di) => {
      const poseSrc = ASSETS[day.pose] || ASSETS.pose1;
      const cornerHtml = typeof day.cornerOrn === 'number' && CORNER_ORNS[day.cornerOrn]
        ? '<img class="corner-orn" src="' + CORNER_ORNS[day.cornerOrn] + '" alt="" aria-hidden="true">' : '';
      const itemsHtml = day.items.map((it, ii) => {
        const closedNote = Array.isArray(it.closedWeekdays) && it.closedWeekdays.length
          ? '<span class="item-meta">closed ' + it.closedWeekdays.map(w => WEEKDAYS[w]).join('/') + '</span>' : '';
        return '<li>' +
          (editMode
            ? '<input class="time-input" data-act="edit-item-time" data-d="' + di + '" data-i="' + ii + '" value="' + esc(it.time) + '" placeholder="HH:MM" aria-label="Item time (HH:MM)">'
            : '<span class="time">' + esc(it.time) + '</span>') +
          (editMode
            ? '<span class="item-edit"><input class="item-text-input" data-act="edit-item-text" data-d="' + di + '" data-i="' + ii + '" value="' + esc(it.text) + '" aria-label="Activity description">' +
              '<input class="item-area-input" data-act="edit-item-area" data-d="' + di + '" data-i="' + ii + '" value="' + esc(it.area || '') + '" placeholder="Area (for backtracking check)" aria-label="Area"></span>'
            : '<span class="item-text">' + esc(it.text) + closedNote + '</span>') +
          '<span class="move-btns"><button data-act="move-item-up" data-d="' + di + '" data-i="' + ii + '" type="button" aria-label="Move up" title="Move up">&#9650;</button>' +
          '<button data-act="move-item-down" data-d="' + di + '" data-i="' + ii + '" type="button" aria-label="Move down" title="Move down">&#9660;</button></span>' +
          '<button class="mini-btn del edit-only" data-act="del-item" data-d="' + di + '" data-i="' + ii + '" type="button" title="Remove">&times;</button>' +
          '</li>';
      }).join('');
      const addForm = '<form class="inline-form edit-block" data-act="add-item" data-d="' + di + '">' +
        '<input name="time" placeholder="14:30" aria-label="Time">' +
        '<input name="text" placeholder="Activity or transit..." required aria-label="Description">' +
        '<input name="area" placeholder="Area (opt)" aria-label="Area">' +
        '<select name="closed" aria-label="Closed weekday"><option value="">Open all week</option>' +
        WEEKDAYS.map((w, idx) => '<option value="' + idx + '">Closed ' + w + '</option>').join('') +
        '</select>' +
        '<button class="mini-btn" type="submit">+ Add</button>' +
        '</form>';
      return '<section class="day" data-day-index="' + di + '">' +
        '<span class="frame-ornament" aria-hidden="true"><svg viewBox="0 0 100 42" preserveAspectRatio="none">' + motif(day.region || 'tokyo', FX[di % FX.length]) + '</svg></span>' +
        '<div class="day-head"><div><div class="date">' + esc(fmtShortDate(day.date)) + '</div><h2>' + esc(day.title) + '</h2>' +
        (editMode ? '<input type="date" class="day-date-input" data-act="edit-day-date" data-d="' + di + '" value="' + esc(day.date) + '" aria-label="Day date">' : '') + '</div>' +
        '<a class="mapbtn" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(day.mapQuery || (day.items.find(it => it.area) || {}).area || day.title) + '" target="_blank" rel="noopener" title="Open in Google Maps">' +
        '<img class="drift" src="' + poseSrc + '" alt="DRIFT — open map"><span class="hint">MAP &#8599;</span></a></div>' +
        '<ul>' + itemsHtml + '</ul>' + addForm + cornerHtml + '</section>';
    }).join('');

    // Transport panel
    const flightItemsByDate = {};
    state.days.forEach(d => {
      const n = d.items.filter(it => it.type === 'flight' || /\bflight\b/i.test(it.text)).length;
      if (n) flightItemsByDate[d.date] = n;
    });
    const hasMissingFlight = Object.keys(flightItemsByDate).some(date =>
      state.legs.filter(l => l.mode === 'flight' && l.dayDate === date).length < flightItemsByDate[date]);
    document.getElementById('panel-transport').innerHTML =
      '<p class="note">Tap any leg for a detailed map, step-by-step directions and transfer notes.</p>' +
      (hasMissingFlight
        ? '<div class="card edit-block" style="background:#f3f7fa;border-style:dashed"><p style="margin-bottom:8px"><b>Quick test:</b> Add missing flight legs to resolve the Missing Leg warning.</p><button class="mini-btn" data-act="quick-add-flight" type="button">+ Add Missing Flight Legs</button></div>'
        : '') +
      state.legs.map((l, li) =>
        '<div style="display:flex;gap:6px;align-items:stretch">' +
        '<button class="leg" data-leg="' + li + '" type="button">' +
        '<span><b>' + esc(l.title) + '</b><span>' + esc(l.sub) + '</span></span>' +
        '<span class="go">Map &#8599;</span>' +
        '<span class="frame-mark" aria-hidden="true">' + FLAKE_SVG + '</span></button>' +
        '<button class="mini-btn del edit-only" style="margin-top:12px;align-self:center" data-act="del-leg" data-i="' + li + '" type="button" title="Delete leg">&times;</button>' +
        '</div>'
      ).join('') +
      '<form class="inline-form edit-block" data-act="add-leg" style="margin-top:14px">' +
        '<select name="mode"><option value="flight">Flight</option><option value="rail">Rail</option><option value="bus">Bus</option><option value="night_bus">Night bus</option></select>' +
        '<input name="dayDate" type="date" value="' + esc(state.days[0] && isValidISO(state.days[0].date) ? state.days[0].date : '2027-01-23') + '">' +
        '<input name="origin" placeholder="Origin" required style="flex:1;min-width:120px">' +
        '<input name="destination" placeholder="Destination" required style="flex:1;min-width:120px">' +
        '<button class="mini-btn" type="submit">+ Add leg</button>' +
      '</form>';

    // Bookings panel
    document.getElementById('panel-bookings').innerHTML = state.bookings.map((b, bi) => {
      const sub = b.kind === 'lodging'
        ? esc(b.city || '') + (b.city ? ' · ' : '') + esc(fmtDateRange(b.checkIn, b.checkOut))
        : esc(fmtShortDate(b.date)) + (b.time ? ' · ' + esc(b.time) : '');
      const dateEdit = b.kind === 'lodging'
        ? '<div class="inline-form edit-block" style="margin-top:8px"><label style="font-size:11px">In <input type="date" data-act="edit-booking-in" data-i="' + bi + '" value="' + esc(b.checkIn) + '"></label><label style="font-size:11px">Out <input type="date" data-act="edit-booking-out" data-i="' + bi + '" value="' + esc(b.checkOut) + '"></label></div>'
        : '<div class="inline-form edit-block" style="margin-top:8px"><label style="font-size:11px">Date <input type="date" data-act="edit-booking-date" data-i="' + bi + '" value="' + esc(b.date) + '"></label></div>';
      return '<div class="card">' +
        '<span class="frame-mark" aria-hidden="true">' + FLAKE_SVG + '</span>' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3>' + esc(b.name) + '</h3>' +
        '<button class="mini-btn del edit-only" data-act="del-booking" data-i="' + bi + '" type="button">&times;</button></div>' +
        '<p>' + sub + '</p><p>' + esc(b.details || '') + '</p>' + dateEdit + '</div>';
    }).join('') +
    '<form class="inline-form edit-block" data-act="add-lodging" style="margin-top:14px">' +
      '<input name="name" placeholder="Hotel / stay name" required style="flex:1;min-width:150px">' +
      '<input name="city" placeholder="City" style="width:95px">' +
      '<input name="checkIn" type="date" value="' + esc(state.days[0] && isValidISO(state.days[0].date) ? state.days[0].date : '2027-01-20') + '" required>' +
      '<input name="checkOut" type="date" value="' + esc(state.days[1] && isValidISO(state.days[1].date) ? state.days[1].date : '2027-01-21') + '" required>' +
      '<button class="mini-btn" type="submit">+ Add stay</button>' +
    '</form>' +
    '<form class="inline-form edit-block" data-act="add-activity" style="margin-top:10px">' +
      '<input name="name" placeholder="Venue / activity name" required style="flex:1;min-width:150px">' +
      '<input name="date" type="date" value="' + esc(state.days[0] && isValidISO(state.days[0].date) ? state.days[0].date : '2027-01-20') + '" required>' +
      '<input name="time" placeholder="11:00" style="width:72px" aria-label="Time">' +
      '<select name="closed" aria-label="Closed weekday"><option value="">Open all week</option>' +
      WEEKDAYS.map((w, idx) => '<option value="' + idx + '">Closed ' + w + '</option>').join('') +
      '</select>' +
      '<button class="mini-btn" type="submit">+ Add venue</button>' +
    '</form>';

    // Budget panel
    document.getElementById('panel-budget').innerHTML =
      '<div class="card"><span class="frame-mark" aria-hidden="true">' + FLAKE_SVG + '</span>' +
      '<h3>Sample estimated budget</h3><p>' + esc(state.budget.note || 'Illustrative figures only.') + '</p>' +
      state.budget.items.map((it, bi) =>
        '<div class="brow"><span>' + esc(it.label) + '</span>' +
        '<span style="display:flex;align-items:center;gap:6px">' +
        (editMode
          ? '<input class="budget-input" type="number" min="0" step="100" data-act="edit-budget" data-i="' + bi + '" value="' + (Number(it.amount) || 0) + '">' +
            '<button class="mini-btn del" data-act="del-budget" data-i="' + bi + '" type="button">&times;</button>'
          : esc(cur + (Number(it.amount) || 0).toLocaleString('en-US'))) +
        '</span></div>'
      ).join('') +
      '<div class="brow total"><span>Total</span><span>' + esc(cur + totalBudget.toLocaleString('en-US')) + '</span></div>' +
      '<div class="cap-row edit-block"><span>Optional budget cap (' + esc(cur) + ')</span>' +
      '<input class="budget-input" type="number" min="0" step="1000" id="budgetCapInput" placeholder="None" value="' + (state.meta.budgetCap == null ? '' : state.meta.budgetCap) + '"></div>' +
      '<form class="inline-form edit-block" data-act="add-budget">' +
        '<input name="label" placeholder="Category (e.g. Rail pass)" required style="flex:1;min-width:140px">' +
        '<input name="amount" type="number" min="0" step="100" placeholder="5000" required style="width:90px">' +
        '<button class="mini-btn" type="submit">+ Add</button>' +
      '</form></div>';

    // Checklist panel
    document.getElementById('panel-checklist').innerHTML =
      '<div class="card"><span class="frame-mark" aria-hidden="true">' + FLAKE_SVG + '</span>' +
      '<h3>Shopping &amp; packing checklist</h3><ul class="check">' +
      state.checklist.map((c, ci) =>
        '<li class="' + (c.done ? 'done' : '') + '"><label>' +
        '<input type="checkbox" data-act="toggle-check" data-i="' + ci + '"' + (c.done ? ' checked' : '') + '>' +
        '<span>' + esc(c.text) + '</span></label>' +
        '<button class="mini-btn del edit-only" data-act="del-check" data-i="' + ci + '" type="button">&times;</button></li>'
      ).join('') +
      '</ul><form class="inline-form edit-block" data-act="add-check">' +
        '<input name="text" placeholder="Add packing or shopping item..." required style="flex:1">' +
        '<button class="mini-btn" type="submit">+ Add</button>' +
      '</form></div>';

    // Bottom route bar
    const stops = state.meta.routeStops || [];
    document.getElementById('routeDots').innerHTML = stops.map((s, idx) =>
      '<button class="route-dot" type="button" style="left:' + s.x + '%" data-stop="' + idx + '" aria-label="Jump to ' + esc(s.label) + '"></button>'
    ).join('');
    const labelsEl = document.getElementById('routeLabels');
    labelsEl.dataset.count = stops.length;
    labelsEl.innerHTML = stops.map((s, idx) =>
      '<button type="button" style="left:' + s.x + '%" data-stop="' + idx + '">' + esc(s.label) + '</button>'
    ).join('');

    /* Compact selling strip: tap a chip to see its example */
  document.querySelectorAll('.sell-chip').forEach(chip => chip.addEventListener('click', () => {
    const wasOn = chip.getAttribute('aria-pressed') === 'true';
    document.querySelectorAll('.sell-chip').forEach(c => c.setAttribute('aria-pressed', 'false'));
    const ex = document.getElementById('sellingExample');
    if (wasOn) { if (ex) ex.textContent = 'Tap a check for an example — or tap the red button: one broken Kyoto weekend, all 9 fire red.'; return; }
    chip.setAttribute('aria-pressed', 'true');
    if (ex) ex.textContent = chip.dataset.example || '';
  }));
  document.querySelectorAll('.preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === state.id));
    updateEditChrome();
    updateDirtyBanner();
    syncRouteByScroll();
    observeDays();
  }

  function updateEditChrome(){
    document.body.classList.toggle('editing', editMode);
    const eb = document.getElementById('editBtn');
    eb.classList.toggle('active', editMode);
    eb.setAttribute('aria-pressed', editMode ? 'true' : 'false');
    const pill = document.getElementById('toggleEditPill');
    pill.classList.toggle('on', editMode);
    pill.textContent = editMode ? 'Done editing' : 'Edit plan';
  }
  function setEditMode(on){ editMode = !!on; renderAll(); }


  /* Plain-English diff so a Fix shows exactly what it changed. */
  function describeFix(before, after){
    const out = [];
    const key = it => it.text;
    after.days.forEach((day, di) => {
      const bDay = before.days[di] || { items: [] };
      day.items.forEach(it => {
        const old = bDay.items.find(x => key(x) === key(it));
        if (!old) out.push('added "' + it.text + '" ' + it.time + ' on ' + day.title);
        else if (old.time !== it.time) out.push('"' + it.text + '" ' + old.time + ' → ' + it.time);
      });
      const bOrder = bDay.items.map(key).join('|'), aOrder = day.items.map(key).join('|');
      if (bOrder !== aOrder && bDay.items.length === day.items.length &&
          day.items.every(it => bDay.items.some(x => key(x) === key(it))))
        out.push('reordered ' + day.title + ': ' + day.items.map(it => it.time + ' ' + it.text).join(' · '));
    });
    (after.legs || []).slice((before.legs || []).length).forEach(l => out.push('added transport leg "' + l.title + '"'));
    (after.bookings || []).slice((before.bookings || []).length).forEach(b =>
      out.push('added booking "' + b.name + '"' + (b.checkIn ? ' ' + b.checkIn + ' → ' + b.checkOut : '')));
    if (before.meta.budgetCap !== after.meta.budgetCap)
      out.push('budget cap ' + before.meta.budgetCap + ' → ' + after.meta.budgetCap);
    return out.slice(0, 3).join('; ') || 'plan updated';
  }

  /* Clickable Plan Checks -> switch tab, scroll & highlight */
  document.getElementById('planChecks').addEventListener('click', e => {
    const fixBtn = e.target.closest('[data-fix-idx]');
    if (fixBtn) {
      const chk = lastChecks[+fixBtn.dataset.fixIdx];
      if (chk && chk.fix) {
        const before = JSON.parse(JSON.stringify(state));
        const after = applyFix(state, chk.fix);
        const changes = describeFix(before, after);
        if (applyTrip(after, { undoLabel: 'Changed: ' + changes + ' — Undo restores the previous plan.' })) {
          showToast('Changed: ' + changes);
          const t = chk.target || {};
          if (t.tab && t.tab !== 'itinerary') switchTab(t.tab, true);
          else {
            switchTab('itinerary', false);
            const di = typeof t.dayIndex === 'number' ? t.dayIndex : 0;
            const dayEl = document.querySelector('#panel-itinerary .day[data-day-index="' + di + '"]');
            if (dayEl) { dayEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              dayEl.classList.remove('jump-highlight'); void dayEl.offsetWidth; dayEl.classList.add('jump-highlight'); }
          }
        }
      }
      return;
    }
    const row = e.target.closest('[data-check-idx]');
    if (!row) return;
    const chk = lastChecks[+row.dataset.checkIdx];
    if (!chk || !chk.target) return;
    const { tab, dayIndex } = chk.target;
    if (tab === 'itinerary' && typeof dayIndex === 'number') {
      switchTab('itinerary', false);
      const dayEl = document.querySelector('#panel-itinerary .day[data-day-index="' + dayIndex + '"]');
      if (dayEl) {
        dayEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        dayEl.classList.remove('jump-highlight');
        void dayEl.offsetWidth;
        dayEl.classList.add('jump-highlight');
      }
    } else if (tab) {
      switchTab(tab, true);
      const panel = document.getElementById('panel-' + tab);
      const firstCard = panel && panel.querySelector('.card, .leg');
      if (firstCard) {
        firstCard.classList.remove('jump-highlight');
        void firstCard.offsetWidth;
        firstCard.classList.add('jump-highlight');
      }
    }
  });

  /* Bottom DRIFT route progress: tracks scroll + clickable city stops */
  function setRouteProgress(xPct, activeStopIdx){
    const marker = document.getElementById('routeMarkerImg');
    if (marker) marker.style.left = xPct + '%';
    document.querySelectorAll('#routeDots .route-dot').forEach((d, i) => d.classList.toggle('active', i === activeStopIdx));
    document.querySelectorAll('#routeLabels button').forEach((b, i) => b.classList.toggle('active', i === activeStopIdx));
  }

  function syncRouteByScroll(){
    const stops = state.meta.routeStops || [];
    if (!stops.length || activeTab !== 'itinerary') return;
    const dayEls = [...document.querySelectorAll('#panel-itinerary .day')];
    if (!dayEls.length) return;
    /* Anchor line at 38% of the viewport: whichever Day card crosses it is
       "current", and the fraction through that card interpolates DRIFT
       smoothly between city stops. Rect-based, so layout offsets of the
       .phone column can never skew it. */
    const anchorY = window.innerHeight * 0.38;
    let dayFloat = 0;
    let found = false;
    for (let i = 0; i < dayEls.length; i++) {
      const rect = dayEls[i].getBoundingClientRect();
      if (rect.bottom > anchorY) {
        const frac = rect.height > 0
          ? Math.min(1, Math.max(0, (anchorY - rect.top) / rect.height)) : 0;
        dayFloat = i + frac;
        found = true;
        break;
      }
    }
    if (!found) dayFloat = dayEls.length - 1;
    let activeIdx = 0;
    stops.forEach((stop, i) => { if (dayFloat >= stop.dayIndex) activeIdx = i; });
    setRouteProgress(routeProgressX(stops, dayFloat, state.days.length), activeIdx);
  }

  let dayObserver = null;
  function observeDays(){
    if (!('IntersectionObserver' in window)) return;
    if (dayObserver) dayObserver.disconnect();
    dayObserver = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting) syncRouteByScroll(); });
    }, { rootMargin: '-160px 0px -55% 0px', threshold: 0 });
    document.querySelectorAll('#panel-itinerary .day').forEach(el => dayObserver.observe(el));
  }
  window.addEventListener('resize', () => requestAnimationFrame(syncRouteByScroll), { passive: true });
  let scrollTick = false;
  window.addEventListener('scroll', () => {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => { scrollTick = false; syncRouteByScroll(); });
  }, { passive: true });

  document.getElementById('routeBottom').addEventListener('click', e => {
    const btn = e.target.closest('[data-stop]');
    if (!btn) return;
    const idx = +btn.dataset.stop;
    const stop = (state.meta.routeStops || [])[idx];
    if (!stop) return;
    switchTab('itinerary', false);
    const targetDay = document.querySelector('#panel-itinerary .day[data-day-index="' + stop.dayIndex + '"]');
    setRouteProgress(stop.x, idx);
    if (targetDay) targetDay.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* Tabs */
  function switchTab(name, scrollToTabs){
    activeTab = name;
    document.querySelectorAll('.tab').forEach(x => {
      const on = x.dataset.tab === name;
      x.classList.toggle('on', on);
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
    });
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'panel-' + name));
    if (scrollToTabs) {
      window.scrollTo({ top: document.querySelector('.tabs').offsetTop - 8, behavior: 'smooth' });
    }
    if (name === 'itinerary') requestAnimationFrame(syncRouteByScroll);
  }
  document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab, true)));
  document.querySelector('.tabs').addEventListener('keydown', e => {
    const tabs = [...document.querySelectorAll('.tab')];
    const idx = tabs.indexOf(document.activeElement);
    if (idx < 0) return;
    let next = null;
    if (e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
    else if (e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
    else if (e.key === 'Home') next = tabs[0];
    else if (e.key === 'End') next = tabs[tabs.length - 1];
    if (next) { e.preventDefault(); switchTab(next.dataset.tab, false); next.focus(); }
  });

  /* Modals: autofocus, focus trap, Esc, focus return, background inert */
  const mapModal = document.getElementById('mapModal');
  const menuModal = document.getElementById('menuModal');
  const builderModal = document.getElementById('builderModal');
  let modalReturnFocus = null;
  function openModal(modal, trigger){
    modalReturnFocus = trigger || document.activeElement;
    modal.classList.add('on');
    document.body.style.overflow = 'hidden';
    ['.phone', '#routeBottom', '#checksFab'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el && 'inert' in el) el.inert = true;
    });
    const first = modal.querySelector('.close') || modal.querySelector('button, input, textarea, select, a[href]');
    if (first) first.focus();
  }

  function openMap(legIdx, trigger){
    const L = state.legs[legIdx];
    if (!L) return;
    document.getElementById('mapTitle').textContent = L.title;
    document.getElementById('mapSub').textContent = L.sub || '';
    const isFlight = L.mode === 'flight' || /home airport|arrival airport/i.test(L.destination || '');
    if (isFlight) {
      /* Flights: locate the departure airport only — a transit route
         across countries would just error in the embed. */
      document.getElementById('mapFrame').src =
        'https://maps.google.com/maps?q=' + encodeURIComponent(L.origin) + '&output=embed';
    } else {
      document.getElementById('mapFrame').src =
        'https://maps.google.com/maps?saddr=' + encodeURIComponent(L.origin) +
        '&daddr=' + encodeURIComponent(L.destination) + '&output=embed';
    }
    document.getElementById('mapSteps').innerHTML = (L.steps || []).map((x, i) =>
      '<li><span class="n">' + (i + 1) + '</span><span>' + esc(x) + '</span></li>'
    ).join('');
    document.getElementById('mapOpen').href = isFlight
      ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(L.origin)
      : 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent(L.origin) +
        '&destination=' + encodeURIComponent(L.destination) + '&travelmode=transit';
    openModal(mapModal, trigger);
  }
  function closeModals(){
    const wasOpen = mapModal.classList.contains('on') || menuModal.classList.contains('on') ||
      (builderModal && builderModal.classList.contains('on'));
    mapModal.classList.remove('on');
    menuModal.classList.remove('on');
    if (builderModal) builderModal.classList.remove('on');
    document.body.style.overflow = '';
    document.getElementById('mapFrame').src = '';
    ['.phone', '#routeBottom', '#checksFab'].forEach(sel => {
      const el = document.querySelector(sel);
      if (el && 'inert' in el) el.inert = false;
    });
    if (wasOpen && modalReturnFocus && modalReturnFocus.isConnected) modalReturnFocus.focus();
    modalReturnFocus = null;
  }
  document.getElementById('mapClose').addEventListener('click', closeModals);
  document.getElementById('menuClose').addEventListener('click', closeModals);
  mapModal.addEventListener('click', e => { if (e.target === mapModal) closeModals(); });
  menuModal.addEventListener('click', e => { if (e.target === menuModal) closeModals(); });
  if (builderModal) builderModal.addEventListener('click', e => { if (e.target === builderModal) closeModals(); });
  document.addEventListener('keydown', e => {
    const open = mapModal.classList.contains('on') ? mapModal
      : menuModal.classList.contains('on') ? menuModal
      : builderModal && builderModal.classList.contains('on') ? builderModal : null;
    if (!open) return;
    if (e.key === 'Escape') { closeModals(); return; }
    if (e.key !== 'Tab') return;
    const focusables = [...open.querySelectorAll('button, input, textarea, select, a[href], iframe')]
      .filter(el => !el.disabled && el.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* Top buttons & Menu tools */
  document.getElementById('editBtn').addEventListener('click', () => setEditMode(!editMode));
  document.getElementById('toggleEditPill').addEventListener('click', () => setEditMode(!editMode));
  document.getElementById('doneEditBtn').addEventListener('click', () => setEditMode(false));

  document.getElementById('menuBtn').addEventListener('click', () => {
    document.getElementById('jsonBox').value = JSON.stringify(state, null, 2);
    document.getElementById('jsonStatus').textContent = '';
    openModal(menuModal, document.getElementById('menuBtn'));
  });


  /* Mascot: bean eyes at rest; tap -> sweet closed-eye smile, koi leap DOWN onto the cover, notes float, water ripples spread like a skirt */
  const mascotBtn = document.getElementById('mascotBtn');
  const mascotBubble = document.getElementById('mascotBubble');
  const mascotImg = document.getElementById('mascotImg');
  const mascotLines = ['Ready when you are!', 'Nice plan. Let me check it!', 'Snow day, best day!', 'Tap Fix and watch it turn green!'];
  let mascotIdx = 0, mascotTimer = null, mascotLeapTimer = null;
  if (mascotBtn && mascotBubble) {
    mascotBtn.addEventListener('click', () => {
      mascotBubble.textContent = mascotLines[mascotIdx % mascotLines.length];
      mascotIdx++;
      mascotBtn.classList.remove('leaping');
      /* Aim at the real cover picture centre, whatever the screen size:
         measure before re-adding .leaping so Drift is back in its circle. */
      const coverImg = document.getElementById('coverImg');
      if (coverImg && mascotImg) {
        const c = coverImg.getBoundingClientRect();
        const m = mascotImg.getBoundingClientRect();
        const dx = (c.left + c.width / 2) - (m.left + m.width / 2);
        const dy = (c.top + c.height / 2) - (m.top + m.height / 2);
        mascotBtn.style.setProperty('--leap-x', dx.toFixed(1) + 'px');
        mascotBtn.style.setProperty('--leap-y', dy.toFixed(1) + 'px');
        /* Bubble sits just above Drift on the cover (132px layout x 0.82) */
        mascotBubble.style.setProperty('--bubble-top', Math.max(64, 28 + dy - 48 - 38) + 'px');
      }
      if (ASSETS.driftLeap && mascotImg) mascotImg.src = ASSETS.driftLeap;
      void mascotBtn.offsetWidth;
      mascotBtn.classList.add('leaping');
      mascotBubble.classList.add('show');
      clearTimeout(mascotTimer);
      clearTimeout(mascotLeapTimer);
      mascotLeapTimer = setTimeout(() => {
        mascotBtn.classList.remove('leaping');
        if (ASSETS.driftHd && mascotImg) mascotImg.src = ASSETS.driftHd;
      }, 3250);
      mascotTimer = setTimeout(() => mascotBubble.classList.remove('show'), 3300);
    });
  }

  /* First-screen quick-start card: shown until dismissed (per device) */
  const guideCard = document.getElementById('guideCard');
  if (guideCard) {
    let dismissed = false;
    try { dismissed = localStorage.getItem('packtual_guide_dismissed') === '1'; } catch (e) {}
    if (dismissed) guideCard.style.display = 'none';
    document.getElementById('guideClose').addEventListener('click', () => {
      guideCard.style.display = 'none';
      try { localStorage.setItem('packtual_guide_dismissed', '1'); } catch (e) {}
    });
    const skipBtn = document.getElementById('guideSkipBtn');
    if (skipBtn) skipBtn.addEventListener('click', () => {
      guideCard.style.display = 'none';
      try {
        localStorage.setItem('packtual_guide_dismissed', '1');
        localStorage.setItem('packtual_expert', '1');
      } catch (e) {}
      showToast('Guide off. Builder opens in all-at-once mode; paste and routes stay one tap away in the menu.');
    });
    document.getElementById('guidePasteBtn').addEventListener('click', () => {
      document.getElementById('jsonBox').value = JSON.stringify(state, null, 2);
      openModal(menuModal, document.getElementById('guidePasteBtn'));
      const box = document.getElementById('pasteBox');
      if (box) { box.scrollIntoView({ block: 'center' }); box.focus(); }
    });
  }

  /* Zero-input builder: pick places or a ready route -> checked plan */
  (function(){
    const B = window.PACKTUAL_BUILDER;
    if (!B || !builderModal) return;
    const picked = new Set();
    const poisEl = document.getElementById('builderPois');
    const countEl = document.getElementById('builderCount');
    const in30 = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    document.getElementById('builderStart').value = in30;
    document.getElementById('builderRouteStart').value = in30;
    poisEl.innerHTML = B.CITIES.map(c =>
      '<div class="poi-city">' + esc(c.name) + '</div><div class="poi-grid">' +
      B.POIS.filter(p => p.city === c.id).map(p =>
        '<button class="poi-chip" type="button" data-poi="' + p.id + '" aria-pressed="false">' +
        esc(p.name) + '<small>' + esc(p.tag) + ' · ~' + p.hours + 'h' +
        (p.closed ? ' · closed ' + p.closed.map(w => WEEKDAYS[w]).join('/') : '') +
        '</small></button>').join('') + '</div>').join('');
    function syncCount(){
      countEl.textContent = picked.size + ' place' + (picked.size === 1 ? '' : 's') + ' picked' +
        (picked.size ? ' — about ' + Math.max(1, Math.round(picked.size / 3)) + ' day(s) of sightseeing' : '');
    }
    poisEl.addEventListener('click', e => {
      const chip = e.target.closest('[data-poi]');
      if (!chip) return;
      const id = chip.dataset.poi;
      if (picked.has(id)) picked.delete(id); else picked.add(id);
      chip.classList.toggle('on', picked.has(id));
      chip.setAttribute('aria-pressed', picked.has(id) ? 'true' : 'false');
      syncCount();
    });
    document.getElementById('builderRoutes').innerHTML = B.ROUTES.map(r =>
      '<button class="preset-btn" type="button" data-route="' + r.id + '"><b>' + esc(r.name) +
      '</b><span>' + esc(r.blurb) + '</span></button>').join('');
    function showPane(route){
      document.getElementById('builderPickPane').style.display = route ? 'none' : '';
      document.getElementById('builderRoutePane').style.display = route ? '' : 'none';
      document.getElementById('builderTabPick').classList.toggle('on', !route);
      document.getElementById('builderTabRoute').classList.toggle('on', route);
    }
    document.getElementById('builderTabPick').addEventListener('click', () => showPane(false));
    document.getElementById('builderTabRoute').addEventListener('click', () => showPane(true));
    document.getElementById('builderClose').addEventListener('click', closeModals);
    function finish(trip, label){
      if (!applyTrip(trip, { undoLabel: label })) { showToast('Could not build that plan — try fewer places.'); return; }
      closeModals();
      setEditMode(true);
      switchTab('itinerary', false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Plan built and checked — edit anything, checks update live.');
    }
    /* Novice wizard (default) vs expert all-at-once (remembered per device).
       Every step can go back; closing keeps picks; building is undoable. */
    let wizardStep = 1;
    let expert = false;
    try { expert = localStorage.getItem('packtual_expert') === '1'; } catch (e) {}
    function renderWizard(){
      const showAll = expert;
      document.getElementById('wizardSteps').style.display = showAll ? 'none' : 'flex';
      [1, 2, 3].forEach(n => {
        document.getElementById('wizardStep' + n).style.display =
          (showAll || wizardStep === n) ? '' : 'none';
      });
      document.querySelectorAll('#wizardSteps span').forEach(s =>
        s.classList.toggle('on', +s.dataset.step === wizardStep));
      document.getElementById('wizardBackBtn').style.visibility =
        (!showAll && wizardStep > 1) ? 'visible' : 'hidden';
      document.getElementById('wizardNextBtn').style.display =
        (!showAll && wizardStep < 3) ? '' : 'none';
      document.getElementById('builderBuildBtn').style.display =
        (showAll || wizardStep === 3) ? '' : 'none';
      const days = Number(document.getElementById('builderDays').value) || 3;
      document.getElementById('wizardDaysHint').textContent = picked.size
        ? picked.size + ' places over ' + days + ' days — about ' +
          Math.max(1, Math.round(picked.size / days)) + ' sights a day. Relaxed is fine; you can add more later.'
        : '';
      const names = [...picked].map(id => (B.poiById(id) || {}).name).filter(Boolean);
      document.getElementById('wizardSummary').innerHTML =
        '<b>' + days + ' days</b> from <b>' + esc(document.getElementById('builderStart').value || in30) +
        '</b><br>' + (names.length ? esc(names.join(' · ')) : 'No places picked yet — go back and tap a few.') +
        '<br>We arrange same-city places together, dodge closed days, and run all 9 Plan Checks.';
    }
    document.getElementById('wizardNextBtn').addEventListener('click', () => {
      if (wizardStep === 1 && !picked.size) { showToast('Tap at least one place you like — you can change your mind any time.'); return; }
      wizardStep = Math.min(3, wizardStep + 1);
      renderWizard();
    });
    document.getElementById('wizardBackBtn').addEventListener('click', () => {
      wizardStep = Math.max(1, wizardStep - 1);
      renderWizard();
    });
    document.getElementById('builderDays').addEventListener('change', renderWizard);
    document.getElementById('builderStart').addEventListener('change', renderWizard);
    document.getElementById('builderExpertBtn').addEventListener('click', () => {
      expert = true;
      try { localStorage.setItem('packtual_expert', '1'); } catch (e) {}
      renderWizard();
      showToast('All-at-once mode on. The step-by-step guide is off for this device.');
    });
    const _syncCount = syncCount;
    syncCount = function(){ _syncCount(); renderWizard(); };
    renderWizard();

    document.getElementById('builderBuildBtn').addEventListener('click', () => {
      if (!picked.size) { showToast('Tap a few places you like first.'); wizardStep = 1; renderWizard(); return; }
      finish(B.buildTrip({
        picks: [...picked],
        days: Number(document.getElementById('builderDays').value) || 3,
        startDate: document.getElementById('builderStart').value || in30,
        title: 'My Japan Trip'
      }), 'Trip replaced by picked-places plan.');
    });
    document.getElementById('builderRoutes').addEventListener('click', e => {
      const btn = e.target.closest('[data-route]');
      if (!btn) return;
      const r = B.ROUTES.find(x => x.id === btn.dataset.route);
      finish(B.buildTrip({
        picks: r.picks, days: r.days,
        startDate: document.getElementById('builderRouteStart').value || in30,
        title: r.name.split(' · ')[0]
      }), 'Trip replaced by ' + r.name + '.');
    });
    const pickBtn = document.getElementById('guidePickBtn');
    const routeBtn = document.getElementById('guideRouteBtn');
    if (pickBtn) pickBtn.addEventListener('click', () => { showPane(false); openModal(builderModal, pickBtn); });
    if (routeBtn) routeBtn.addEventListener('click', () => { showPane(true); openModal(builderModal, routeBtn); });
    syncCount();
  })();
  document.getElementById('menuToggleEdit').addEventListener('click', () => {
    closeModals();
    setEditMode(!editMode);
  });
  function resetCurrentTrip(){
    const isPreset = !!PRESETS[state.id];
    const target = isPreset ? 'the original sample trip' : 'a blank template (your imported trip will be replaced)';
    if (!window.confirm('Reset this trip to ' + target + '? You can undo right after.')) return;
    snapshotForUndo('Trip reset to ' + (isPreset ? 'sample' : 'blank template') + '.');
    state = isPreset
      ? normalizeTrip(clone(PRESETS[state.id]))
      : normalizeTrip({ id: 'custom', meta: { title: 'My Trip' },
          days: [{ date: '', title: 'Day 1', items: [] }],
          budget: { note: 'Add your own figures in Edit mode.', items: [] } });
    saveState();
    renderAll();
  }
  document.getElementById('undoBtn').addEventListener('click', () => {
    if (!undoSnapshot) return;
    state = normalizeTrip(clone(undoSnapshot.state));
    hideUndo();
    saveState();
    renderAll();
    showToast('Undone — your previous trip is back.');
  });
  document.getElementById('undoDismissBtn').addEventListener('click', hideUndo);
  document.getElementById('resetBtnInline').addEventListener('click', resetCurrentTrip);
  document.getElementById('dirtyResetBtn').addEventListener('click', resetCurrentTrip);
  document.getElementById('menuReset').addEventListener('click', () => {
    resetCurrentTrip();
    closeModals();
  });
  /* One-tap demo: load the broken stress trip (9/9 red), tap again to restore */
  let preDemoState = null;
  const demoMistakesBtn = document.getElementById('demoMistakesBtn');
  if (demoMistakesBtn) demoMistakesBtn.addEventListener('click', () => {
    if (state.id === 'stress') {
      const back = preDemoState || clone(PRESETS.japan);
      preDemoState = null;
      if (applyTrip(back, { undoLabel: 'Demo ended — previous trip restored.' })) {
        showToast('Back to the normal trip.');
      }
    } else {
      preDemoState = clone(state);
      if (applyTrip(clone(PRESETS.stress), { undoLabel: 'Demo trip loaded — Undo restores your trip.' })) {
        showToast('Broken trip loaded: watch all 9 checks fire.');
        const checksEl = document.getElementById('planChecks');
        if (checksEl) checksEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        preDemoState = null;
      }
    }
  });
  document.querySelectorAll('.preset-btn').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.dataset.preset;
    if (!PRESETS[key] || key === state.id) { closeModals(); return; }
    snapshotForUndo('Switched sample trip.');
    state = normalizeTrip(clone(PRESETS[key]));
    saveState();
    renderAll();
    closeModals();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
  document.getElementById('copyJsonBtn').addEventListener('click', () => {
    const txt = document.getElementById('jsonBox').value;
    if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
    document.getElementById('jsonStatus').textContent = 'Copied current trip JSON to clipboard.';
  });
  document.getElementById('downloadJsonBtn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'packtual-' + (state.id || 'trip') + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.getElementById('importJsonBtn').addEventListener('click', () => {
    try {
      const parsed = JSON.parse(document.getElementById('jsonBox').value);
      if (!parsed || typeof parsed !== 'object') throw new Error('JSON must be a trip object.');
      if (!applyTrip(parsed, { undoLabel: 'Trip replaced by JSON import.' })) throw new Error('That trip could not be rendered; your current plan is untouched.');
      document.getElementById('jsonStatus').textContent = 'Imported — missing fields were filled with safe defaults.';
      closeModals();
    } catch (err) {
      document.getElementById('jsonStatus').textContent = 'Invalid JSON: ' + err.message;
    }
  });

  /* A numeric-looking but invalid time (14.30, 25:00) must not silently
     become Flex — that would quietly disable the time-based checks. */
  function invalidTimeValue(v){
    const t = (v || '').trim();
    return t !== '' && /^\d/.test(t) && parseMins(t) === null;
  }
  function flagInvalidTime(el, v){
    el.classList.add('invalid');
    el.setAttribute('aria-invalid', 'true');
    showToast('“' + v + '” isn’t a valid time — use HH:MM like 14:30. The previous time was kept.');
    el.focus();
    if (el.select) el.select();
  }

  /* Delegated interactions for panels */
  document.querySelector('.phone').addEventListener('click', e => {
    const legBtn = e.target.closest('.leg[data-leg]');
    if (legBtn) { openMap(+legBtn.dataset.leg, legBtn); return; }

    const actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    const act = actEl.dataset.act;
    if (act === 'del-item') {
      state.days[+actEl.dataset.d].items.splice(+actEl.dataset.i, 1);
      saveState(); renderAll();
    } else if (act === 'move-item-up' || act === 'move-item-down') {
      const items = state.days[+actEl.dataset.d].items;
      const i = +actEl.dataset.i, j = act === 'move-item-up' ? i - 1 : i + 1;
      if (j >= 0 && j < items.length) {
        // swap slots and times so the day stays chronological
        const t = items[i].time; items[i].time = items[j].time; items[j].time = t;
        const tmp = items[i]; items[i] = items[j]; items[j] = tmp;
        saveState(); renderAll();
      }
    } else if (act === 'del-leg') {
      state.legs.splice(+actEl.dataset.i, 1);
      saveState(); renderAll();
    } else if (act === 'quick-add-flight') {
      state.days.forEach(d => {
        const flights = d.items.filter(it => it.type === 'flight' || /\bflight\b/i.test(it.text));
        let covered = state.legs.filter(l => l.mode === 'flight' && l.dayDate === d.date).length;
        flights.forEach(it => {
          if (covered > 0) { covered--; return; }
          const route = inferFlightRoute(d, it);
          state.legs.push({
            dayDate: d.date, mode: 'flight',
            title: it.text,
            sub: fmtShortDate(d.date) + (it.time ? ' · ' + it.time : '') + ' · Flight',
            origin: route.origin, destination: route.destination,
            steps: ['Arrive at ' + route.origin + ' 90–120 min before departure.', 'Check bags and clear security.']
          });
        });
      });
      saveState(); renderAll();
    } else if (act === 'del-booking') {
      state.bookings.splice(+actEl.dataset.i, 1);
      saveState(); renderAll();
    } else if (act === 'del-budget') {
      state.budget.items.splice(+actEl.dataset.i, 1);
      saveState(); renderAll();
    } else if (act === 'del-check') {
      state.checklist.splice(+actEl.dataset.i, 1);
      saveState(); renderAll();
    }
  });

  document.querySelector('.phone').addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'budgetCapInput') {
      state.meta.budgetCap = el.value === '' ? null : Math.max(0, Number(el.value) || 0);
      saveState(); renderAll();
      return;
    }
    const act = el.dataset.act;
    if (!act) return;
    if (act === 'toggle-check') {
      state.checklist[+el.dataset.i].done = el.checked;
      saveState(); renderAll();
    } else if (act === 'edit-budget') {
      state.budget.items[+el.dataset.i].amount = Math.max(0, Number(el.value) || 0);
      saveState(); renderAll();
    } else if (act === 'edit-booking-in') {
      state.bookings[+el.dataset.i].checkIn = el.value;
      saveState(); renderAll();
    } else if (act === 'edit-booking-out') {
      state.bookings[+el.dataset.i].checkOut = el.value;
      saveState(); renderAll();
    } else if (act === 'edit-item-time') {
      if (invalidTimeValue(el.value)) { flagInvalidTime(el, el.value.trim()); return; }
      el.classList.remove('invalid');
      el.removeAttribute('aria-invalid');
      const day = state.days[+el.dataset.d];
      day.items[+el.dataset.i].time = el.value.trim() || 'Flex';
      resortDayItems(day);
      saveState(); renderAll();
    } else if (act === 'edit-item-text') {
      const v = el.value.trim();
      if (v) state.days[+el.dataset.d].items[+el.dataset.i].text = v;
      saveState(); renderAll();
    } else if (act === 'edit-item-area') {
      const item = state.days[+el.dataset.d].items[+el.dataset.i];
      const v = el.value.trim();
      if (v) item.area = v; else delete item.area;
      saveState(); renderAll();
    } else if (act === 'edit-day-date') {
      if (isValidISO(el.value)) {
        const day = state.days[+el.dataset.d];
        const oldDate = day.date;
        day.date = el.value;
        // Keep matching activity bookings on that day in sync
        state.bookings.forEach(b => {
          if (b.kind === 'activity' && b.date === oldDate) {
            const prefix = b.name.split(',')[0].trim().toLowerCase();
            if (day.items.some(it => it.text.toLowerCase().includes(prefix))) b.date = el.value;
          }
        });
        saveState(); renderAll();
      }
    } else if (act === 'edit-booking-date') {
      state.bookings[+el.dataset.i].date = el.value;
      saveState(); renderAll();
    }
  });

  document.querySelector('.phone').addEventListener('submit', e => {
    const form = e.target.closest('form[data-act]');
    if (!form) return;
    e.preventDefault();
    const fd = new FormData(form);
    const act = form.dataset.act;
    if (act === 'add-item') {
      const timeInput = form.querySelector('[name="time"]');
      if (invalidTimeValue(fd.get('time'))) { flagInvalidTime(timeInput, (fd.get('time') || '').trim()); return; }
      const di = +form.dataset.d;
      const closedVal = fd.get('closed');
      insertItemSorted(state.days[di].items, {
        time: (fd.get('time') || '').trim() || 'Flex',
        text: (fd.get('text') || '').trim(),
        area: (fd.get('area') || '').trim() || undefined,
        closedWeekdays: closedVal !== '' ? [Number(closedVal)] : undefined
      });
      saveState(); renderAll();
    } else if (act === 'add-leg') {
      const origin = (fd.get('origin') || '').trim();
      const dest = (fd.get('destination') || '').trim();
      const mode = fd.get('mode') || 'rail';
      const dayDate = fd.get('dayDate') || '';
      state.legs.push({
        dayDate, mode,
        title: origin + ' → ' + dest,
        sub: (dayDate ? fmtShortDate(dayDate) + ' · ' : '') + mode.replace('_', ' '),
        origin, destination: dest,
        steps: ['Depart ' + origin + ' toward ' + dest + '.']
      });
      saveState(); renderAll();
    } else if (act === 'add-lodging') {
      state.bookings.push({
        kind: 'lodging',
        name: (fd.get('name') || '').trim(),
        city: (fd.get('city') || '').trim(),
        checkIn: fd.get('checkIn'),
        checkOut: fd.get('checkOut'),
        details: 'Added in Edit mode'
      });
      saveState(); renderAll();
    } else if (act === 'add-activity') {
      if (invalidTimeValue(fd.get('time'))) {
        flagInvalidTime(form.querySelector('[name="time"]'), (fd.get('time') || '').trim());
        return;
      }
      const closedVal = fd.get('closed');
      state.bookings.push({
        kind: 'activity',
        name: (fd.get('name') || '').trim(),
        date: fd.get('date'),
        time: (fd.get('time') || '').trim(),
        closedWeekdays: closedVal !== '' ? [Number(closedVal)] : [],
        details: 'Added in Edit mode'
      });
      saveState(); renderAll();
    } else if (act === 'add-budget') {
      state.budget.items.push({
        label: (fd.get('label') || '').trim(),
        amount: Math.max(0, Number(fd.get('amount')) || 0)
      });
      saveState(); renderAll();
    } else if (act === 'add-check') {
      state.checklist.push({ text: (fd.get('text') || '').trim(), done: false });
      saveState(); renderAll();
    }
  });

  /* Floating checks status -> back to Plan Checks */
  document.getElementById('checksFab').addEventListener('click', () => {
    document.getElementById('planChecks').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* Messy notes -> plan (OpenCSG model when configured, local rules otherwise) */
  const MESSY_EXAMPLE = 'Sat morning Senso-ji, afternoon Akihabara, evening ramen. Sun morning Tsukiji Market, lunch sushi, afternoon teamLab';
  document.getElementById('messyExampleBtn').addEventListener('click', () => {
    document.getElementById('messyBox').value = MESSY_EXAMPLE;
    document.getElementById('messyStatus').textContent = 'Example loaded — tap “Turn into a plan”.';
  });
  document.getElementById('messyApplyBtn').addEventListener('click', async () => {
    const status = document.getElementById('messyStatus');
    try {
      status.textContent = 'Lining up your notes…';
      const { days } = await window.PACKTUAL_MESSY.parseMessyNotesSmart(document.getElementById('messyBox').value);
      const trip = normalizeTrip(window.PACKTUAL_MESSY.tripFromDays(days));
      if (!applyTrip(trip, { undoLabel: 'Trip replaced by messy notes.' })) throw new Error('That plan could not be rendered.');
      closeModals();
      setEditMode(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      status.textContent = err.message;
    }
  });

  /* Paste plain-text plan */
  const PASTE_EXAMPLE = [
    '# Kyoto Long Weekend',
    '2027-03-01',
    '09:00 Flight to Osaka @ Kansai Airport',
    '13:00 Check in and drop bags @ Kyoto Station',
    '15:00 Fushimi Inari shrine walk @ Fushimi',
    '2027-03-02',
    '10:00 Arashiyama bamboo grove @ Arashiyama',
    '14:00 Museum (closed Tue) @ Central Kyoto',
    'Budget cap: 80000'
  ].join('\n');
  document.getElementById('pasteExampleBtn').addEventListener('click', () => {
    document.getElementById('pasteBox').value = PASTE_EXAMPLE;
    document.getElementById('pasteStatus').textContent = 'Example loaded — tap “Check my plan”.';
  });
  document.getElementById('pasteApplyBtn').addEventListener('click', () => {
    try {
      const { trip } = parsePlainTextPlan(document.getElementById('pasteBox').value);
      if (!applyTrip(trip, { undoLabel: 'Trip replaced by pasted plan.' })) throw new Error('That plan could not be rendered.');
      closeModals();
      setEditMode(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      document.getElementById('pasteStatus').textContent = err.message;
    }
  });

  /* Prominent share + print/PDF itinerary sheet */
  const shareTopBtn = document.getElementById('shareTopBtn');
  if (shareTopBtn) shareTopBtn.addEventListener('click', async () => {
    try {
      const payload = await encodeShare(state);
      const url = location.origin + location.pathname + '#plan=' + payload;
      if (navigator.share) { await navigator.share({ title: 'Packtual — ' + state.meta.title, url }); }
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); showToast('Share link copied — companions open the exact plan.'); }
      else showToast(url);
    } catch (err) { if (!err || err.name !== 'AbortError') showToast('Share link ready in Menu.'); }
  });
  const printBtn = document.getElementById('printBtn');
  if (printBtn) printBtn.addEventListener('click', () => {
    const sheet = document.getElementById('printSheet');
    const warns = lastChecks.filter(r => r.level === 'warn');
    sheet.innerHTML =
      '<h1>Packtual — ' + esc(state.meta.title) + '</h1>' +
      '<p>' + state.days.length + ' days · ' + (state.meta.cities || []).join(' → ') + ' · Plan Checks: ' +
      warns.length + ' warning' + (warns.length === 1 ? '' : 's') + ', ' + (lastChecks.length - warns.length) + ' passed</p>' +
      (warns.length ? '<h2>Fix first</h2><ul>' + warns.map(r => '<li><b>' + esc(r.tag) + ':</b> ' + esc(r.title) + ' — ' + esc(r.fix ? r.fix.advice : '') + '</li>').join('') + '</ul>' : '<p>All 9 checks green.</p>') +
      state.days.map(day =>
        '<h2>' + esc(fmtShortDate(day.date)) + ' — ' + esc(day.title) + '</h2><ul>' +
        day.items.map(it => '<li><b>' + esc(it.time) + '</b> ' + esc(it.text) + (it.area ? ' (' + esc(it.area) + ')' : '') + '</li>').join('') +
        '</ul>').join('') +
      '<h2>Transport</h2><ul>' + state.legs.map(l => '<li><b>' + esc(l.title) + '</b> ' + esc(l.sub || '') + '</li>').join('') + '</ul>' +
      '<h2>Bookings</h2><ul>' + state.bookings.map(b => '<li><b>' + esc(b.name) + '</b> ' +
        esc(b.kind === 'lodging' ? fmtDateRange(b.checkIn, b.checkOut) : fmtShortDate(b.date)) + '</li>').join('') + '</ul>' +
      '<p>Generated by Packtual — local-first trip checker.</p>';
    window.print();
  });

  /* Zero-backend share link: whole trip compressed into #plan= */
  document.getElementById('shareBtn').addEventListener('click', async () => {
    const status = document.getElementById('shareStatus');
    try {
      const payload = await encodeShare(state);
      const url = location.origin + location.pathname + '#plan=' + payload;
      document.getElementById('shareBox').value = url;
      if (navigator.clipboard) await navigator.clipboard.writeText(url).catch(() => {});
      status.textContent = 'Link copied (' + url.length + ' characters). Anyone opening it sees this exact plan — no account needed.';
    } catch (err) {
      status.textContent = 'Could not build a share link in this browser.';
    }
  });

  /* Falling snow canvas + bottom-left snowdrift */
  (function(){
    const c = document.createElement('canvas');
    c.id = 'snowfall'; c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const drift = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    drift.setAttribute('viewBox', '0 0 200 56');
    drift.setAttribute('class', 'snow-drift');
    drift.setAttribute('aria-hidden', 'true');
    drift.innerHTML = '<path d="M0 56Q30 22 78 30Q118 12 156 34Q186 44 200 56Z" fill="#ffffff" opacity="0.92"/><path d="M0 56Q30 22 78 30Q118 12 156 34" fill="none" stroke="#c9dde8" stroke-width="2"/><circle cx="52" cy="34" r="2.4" fill="#eaf3f8"/><circle cx="104" cy="28" r="3" fill="#eaf3f8"/><circle cx="140" cy="38" r="2" fill="#eaf3f8"/>';
    document.body.appendChild(drift);
    const ctx = c.getContext && c.getContext('2d');
    if (!ctx) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
      (navigator.connection && navigator.connection.saveData);
    let flakes = [], w, h, dpr, raf;
    function resize(){
      dpr = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight;
      c.width = w * dpr; c.height = h * dpr;
      const n = lowPower ? 36 : Math.round(Math.min(80, Math.max(40, w / 11)));
      flakes = [];
      for (let i = 0; i < n; i++) {
        const big = Math.random() < 0.16;
        flakes.push({
          x: Math.random() * w, y: Math.random() * h,
          r: big ? 3.2 + Math.random() * 2.6 : 0.8 + Math.random() * 1.9,
          vy: big ? 0.35 + Math.random() * 0.4 : 0.55 + Math.random() * 0.95,
          sway: 14 + Math.random() * 30, phase: Math.random() * 6.28,
          alpha: big ? 0.5 + Math.random() * 0.3 : 0.55 + Math.random() * 0.45
        });
      }
    }
    function draw(t){
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes.forEach(f => {
        const x = f.x + Math.sin(t / 1600 + f.phase) * f.sway * 0.35;
        ctx.beginPath(); ctx.arc(x, f.y, f.r, 0, 6.29);
        ctx.fillStyle = 'rgba(140,175,198,' + (f.alpha * 0.75) + ')'; ctx.fill();
        if (!reduced) {
          f.y += f.vy; f.x += Math.sin(t / 2200 + f.phase) * 0.18;
          if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
          if (f.x > w + 8) f.x = -8;
          if (f.x < -8) f.x = w + 8;
        }
      });
      if (!reduced && !document.hidden) raf = requestAnimationFrame(draw);
    }
    resize(); raf = requestAnimationFrame(draw);
    addEventListener('resize', () => { resize(); if (reduced) draw(0); });
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(raf);
      if (document.hidden || reduced) return;
      resize(); raf = requestAnimationFrame(draw);
    });
  })();

  renderAll();

  /* Open a shared plan from #plan=… (trial-rendered before saving) */
  (async function loadSharedPlan(){
    const m = /#plan=([A-Za-z0-9._-]+)/.exec(location.hash || '');
    if (!m) return;
    try {
      const shared = await decodeShare(m[1]);
      applyTrip(shared);
    } catch (err) { /* keep the local plan; a bad link must not break the page */ }
  })();
})();
