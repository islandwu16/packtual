/* Packtual — messy notes -> plan items.
   Local rules run instantly and offline. When an OpenCSG model endpoint
   is configured (window.PACKTUAL_AI_CONFIG = { endpoint, apiKey, model }),
   the same text goes to that OpenAI-compatible chat API first and any
   failure falls back to the local rules, so the feature always works. */
(function(root){
  const AI_CONFIG = { endpoint: '', apiKey: '', model: '' }; // OpenCSG model API goes here

  const PERIODS = [
    [/^(?:清晨|一早|早上|上午|morning)/i, '09:00'],
    [/^(?:中午|午间|midday|noon)/i, '12:00'],
    [/^(?:下午|afternoon)/i, '14:00'],
    [/^(?:傍晚|黄昏|evening)/i, '18:00'],
    [/^(?:晚上|夜里|夜晚|night)/i, '20:00']
  ];
  const DAY_MARK = /(?:^|[\n。；;，,、\s])(周[一二三四五六日天]|星期[一二三四五六日天]|礼拜[一二三四五六日天]|第[一二三四五六七八九十\d]+天|day\s*\d+|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|\d{4}-\d{2}-\d{2})\s*[:：]?/gi;
  const FILLER = /^(?:然后|接着|再|之后|先|就|去|到|逛逛|逛|参观|看看|看|打卡|玩|then|and then|after that|go to|visit|see)\s*/i;

  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  function isValidISO(iso){
    if (!ISO_RE.test(iso || '')) return false;
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2], 12);
    return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
  }
  function toISO(d){
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function addDaysISO(iso, n){
    const p = iso.split('-').map(Number);
    return toISO(new Date(p[0], p[1] - 1, p[2] + n, 12));
  }
  function weekdayOf(title){
    const t = String(title || '');
    const cn = /[周星期礼拜]([一二三四五六日天])/.exec(t);
    if (cn) return '日一二三四五六'.indexOf(cn[1] === '天' ? '日' : cn[1]);
    const en = /\b(sun|mon|tue|wed|thu|fri|sat)(?:day|sday|nesday|rsday|urday)?\b/i.exec(t);
    return en ? ['sun','mon','tue','wed','thu','fri','sat'].indexOf(en[1].toLowerCase()) : -1;
  }
  /* Generated days must carry real dates: an empty date renders as
     "Invalid date" and an empty date input shows 0/0/0 in Edit mode.
     Weekday labels (Sat/Sun, 周六/周日) land on their next occurrence. */
  function assignDates(days, today){
    const out = (days || []).map(d => Object.assign({}, d));
    if (!out.length) return out;
    const anchor = out.findIndex(d => isValidISO(d.date));
    if (anchor >= 0) {
      for (let i = anchor - 1; i >= 0; i--) if (!isValidISO(out[i].date)) out[i].date = addDaysISO(out[i + 1].date, -1);
    } else {
      const now = today ? new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12) : new Date();
      const w = weekdayOf(out[0].title);
      const delta = w >= 0 ? (((w - now.getDay()) % 7) + 7) % 7 || 7 : 30;
      out[0].date = toISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, 12));
    }
    for (let i = Math.max(1, anchor + 1); i < out.length; i++) {
      if (isValidISO(out[i].date)) continue;
      let next = addDaysISO(out[i - 1].date, 1);
      const w = weekdayOf(out[i].title);
      if (w >= 0) {
        const p = next.split('-').map(Number);
        const gap = (((w - new Date(p[0], p[1] - 1, p[2], 12).getDay()) % 7) + 7) % 7;
        next = addDaysISO(next, gap);
      }
      out[i].date = next;
    }
    return out;
  }

  function cleanText(s){
    let t = String(s || '').trim().replace(/^[\s，,、；;。·\-—:：]+|[\s，,、；;。]+$/g, '');
    let prev;
    do { prev = t; t = t.replace(FILLER, '').trim(); } while (t !== prev);
    return t;
  }

  function splitItems(segment){
    // Split on explicit times / day-parts first, keeping the marker with its item.
    const marked = segment.replace(
      /((?:清晨|一早|早上|上午|中午|午间|下午|傍晚|黄昏|晚上|夜里|夜晚)\s*\d{1,2}\s*(?:点半|点)|清晨|一早|早上|上午|中午|午间|下午|傍晚|黄昏|晚上|夜里|夜晚|morning|midday|noon|afternoon|evening|night|\d{1,2}[:：]\d{2}|\d{1,2}\s*(?:点半|点|am|pm))/gi,
      '\n$1 ');
    const items = [];
    marked.split(/[\n，,、；;。]+|\s+(?:then|and then)\s+|然后|接着/).forEach(part => {
      let rest = part.trim();
      if (!rest) return;
      let time = 'Flex';
      let m;
      if ((m = /^(\d{1,2})[:：](\d{2})\s*(.*)$/.exec(rest))) {
        time = String(+m[1]).padStart(2, '0') + ':' + m[2]; rest = m[3];
      } else if ((m = /^(\d{1,2})\s*(点半|点|am|pm)\s*(.*)$/i.exec(rest))) {
        let h = +m[1];
        if (/pm/i.test(m[2]) && h < 12) h += 12;
        time = String(h).padStart(2, '0') + (m[2] === '点半' ? ':30' : ':00'); rest = m[3];
      } else {
        for (const [re, t] of PERIODS) {
          if (re.test(rest)) { time = t; rest = rest.replace(re, ''); break; }
        }
        // "下午2点" style: period word already consumed, hour follows
        if ((m = /^(\d{1,2})\s*(点半|点)\s*(.*)$/.exec(rest))) {
          let h = +m[1];
          if ((time === '14:00' || time === '18:00' || time === '20:00') && h < 12) h += 12;
          time = String(h).padStart(2, '0') + (m[2] === '点半' ? ':30' : ':00'); rest = m[3];
        }
      }
      const text = cleanText(rest);
      if (text) items.push({ time, text });
    });
    return items;
  }

  function parseMessyNotes(text){
    const src = String(text || '').trim();
    if (!src) throw new Error('Drop a few notes first — one line is plenty.');
    const days = [];
    const marks = [...src.matchAll(DAY_MARK)];
    if (!marks.length) {
      const items = splitItems(src);
      if (!items.length) throw new Error('Add a place or two and Packtual will line them up.');
      days.push({ date: '', title: 'Day 1', items });
    } else {
      marks.forEach((m, i) => {
        const start = m.index + m[0].length;
        const end = i + 1 < marks.length ? marks[i + 1].index : src.length;
        const label = m[1].trim();
        const items = splitItems(src.slice(start, end));
        if (items.length) {
          days.push({
            date: /^\d{4}-\d{2}-\d{2}$/.test(label) ? label : '',
            title: 'Day ' + (days.length + 1) + ' · ' + label,
            items
          });
        }
      });
      if (!days.length) throw new Error('Add a place or two and Packtual will line them up.');
    }
    return { days: assignDates(days), source: 'rules' };
  }

  function tripFromDays(days, title){
    return {
      id: 'custom',
      meta: { title: title || 'My Trip' },
      days: assignDates(days), legs: [], bookings: [],
      budget: { note: 'Add your own figures in Edit mode.', items: [] },
      checklist: []
    };
  }

  async function parseWithModel(text, cfg, fetchFn){
    const res = await fetchFn(cfg.endpoint.replace(/\/$/, '') + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.apiKey },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0,
        messages: [
          { role: 'system', content: 'Turn messy travel notes into JSON only: {"days":[{"title":"Day 1","items":[{"time":"09:00","text":"place"}]}]}. Keep the user language for place names. Guess a sensible time from morning/afternoon/evening words.' },
          { role: 'user', content: String(text) }
        ]
      })
    });
    if (!res.ok) throw new Error('model ' + res.status);
    const data = await res.json();
    const raw = data.choices[0].message.content.replace(/^```(?:json)?|```$/gm, '');
    const parsed = JSON.parse(raw);
    const days = (parsed.days || []).map((d, i) => ({
      date: '',
      title: d.title || 'Day ' + (i + 1),
      items: (d.items || []).filter(it => it && it.text)
        .map(it => ({ time: /^\d{1,2}:\d{2}$/.test(it.time || '') ? it.time : 'Flex', text: String(it.text) }))
    })).filter(d => d.items.length);
    if (!days.length) throw new Error('model returned no items');
    return { days: assignDates(days), source: 'opencsg-model' };
  }

  /* Smart entry: OpenCSG model when configured, local rules otherwise. */
  async function parseMessyNotesSmart(text, config, fetchFn){
    const cfg = Object.assign({}, AI_CONFIG, config || root.PACKTUAL_AI_CONFIG || {});
    if (cfg.endpoint && cfg.apiKey && cfg.model) {
      try { return await parseWithModel(text, cfg, fetchFn || root.fetch); }
      catch (e) { /* model hiccup: local rules still deliver a plan */ }
    }
    return parseMessyNotes(text);
  }

  const api = { AI_CONFIG, parseMessyNotes, parseMessyNotesSmart, tripFromDays, assignDates };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PACKTUAL_MESSY = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
