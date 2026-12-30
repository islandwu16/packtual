/* Packtual — zero-input trip builder: pick places you like, get a checked
   day-by-day plan. Pure data + scheduling (browser + Node, no dependencies).
   No JSON, no typing formats — tap, choose days, done. */
(function(root){
  /* POI library. closed: weekday numbers closed (0=Sun..6=Sat), hours: suggested
     visit length, area: neighbourhood for backtracking check, city groups picks
     so same-city places land on the same day. Times are suggestions users edit. */
  const CITIES = [
    { id:'sapporo', name:'Sapporo', region:'hokkaido', pose:'pose1', base:'Susukino' },
    { id:'otaru', name:'Otaru', region:'hokkaido', pose:'pose1', base:'Otaru Station' },
    { id:'jozankei', name:'Jozankei', region:'hokkaido', pose:'pose2', base:'Jozankei' },
    { id:'osaka', name:'Osaka', region:'osaka', pose:'pose3', base:'Namba' },
    { id:'kyoto', name:'Kyoto', region:'kyoto', pose:'pose4', base:'Kyoto Station' },
    { id:'tokyo', name:'Tokyo', region:'tokyo', pose:'pose0', base:'Shinjuku' },
    { id:'kamakura', name:'Kamakura', region:'tokyo', pose:'pose0', base:'Kamakura Station' }
  ];
  const POIS = [
    // Sapporo
    { id:'odori', city:'sapporo', name:'Odori Park & TV Tower', area:'Odori', hours:1.5, tag:'view' },
    { id:'shiroi', city:'sapporo', name:'Shiroi Koibito Park', area:'Miyanosawa', hours:2.5, tag:'sweet' },
    { id:'susukino-ramen', city:'sapporo', name:'Ramen Alley dinner', area:'Susukino', hours:1, tag:'food', evening:true },
    { id:'moiwa', city:'sapporo', name:'Mt. Moiwa night view', area:'Moiwa', hours:2, tag:'view', evening:true },
    { id:'hokkaido-shrine', city:'sapporo', name:'Hokkaido Shrine & Maruyama Park', area:'Maruyama', hours:1.5, tag:'shrine' },
    { id:'nijo', city:'sapporo', name:'Nijo Market seafood breakfast', area:'Odori', hours:1, tag:'food', morning:true },
    // Otaru
    { id:'otaru-canal', city:'otaru', name:'Otaru Canal & gas lamps', area:'Otaru Canal', hours:1.5, tag:'view' },
    { id:'tenguyama', city:'otaru', name:'Mt. Tenguyama summit', area:'Tenguyama', hours:2, tag:'view' },
    { id:'sakaimachi', city:'otaru', name:'Sakaimachi glass & music-box street', area:'Sakaimachi', hours:2, tag:'shop' },
    { id:'sankaku', city:'otaru', name:'Sankaku Market sushi lunch', area:'Otaru Station', hours:1, tag:'food' },
    // Jozankei
    { id:'jozankei-onsen', city:'jozankei', name:'Onsen ryokan soak', area:'Jozankei', hours:3, tag:'onsen' },
    { id:'futami', city:'jozankei', name:'Futami suspension bridge & river walk', area:'Jozankei', hours:1, tag:'nature' },
    // Osaka
    { id:'dotonbori', city:'osaka', name:'Dotonbori & Glico sign', area:'Namba', hours:2, tag:'food', evening:true },
    { id:'osaka-castle', city:'osaka', name:'Osaka Castle', area:'Osaka Castle', hours:2.5, tag:'history' },
    { id:'usj', city:'osaka', name:'Universal Studios Japan', area:'Universal City', hours:8, tag:'theme park', fullDay:true },
    { id:'kuromon', city:'osaka', name:'Kuromon Market tasting walk', area:'Nipponbashi', hours:1.5, tag:'food' },
    { id:'umeda-sky', city:'osaka', name:'Umeda Sky Building', area:'Umeda', hours:1.5, tag:'view' },
    { id:'shinsaibashi', city:'osaka', name:'Shinsaibashi shopping', area:'Shinsaibashi', hours:2.5, tag:'shop' },
    // Kyoto
    { id:'fushimi', city:'kyoto', name:'Fushimi Inari shrine', area:'Fushimi', hours:2.5, tag:'shrine', morning:true },
    { id:'arashiyama', city:'kyoto', name:'Arashiyama bamboo grove', area:'Arashiyama', hours:3, tag:'nature' },
    { id:'kiyomizu', city:'kyoto', name:'Kiyomizu-dera & Sannenzaka', area:'Higashiyama', hours:2.5, tag:'temple' },
    { id:'gion', city:'kyoto', name:'Gion evening walk', area:'Gion', hours:1.5, tag:'walk', evening:true },
    { id:'kinkakuji', city:'kyoto', name:'Kinkaku-ji (Golden Pavilion)', area:'Kita-ku', hours:1.5, tag:'temple' },
    { id:'nijo-castle', city:'kyoto', name:'Nijo Castle', area:'Central Kyoto', hours:2, tag:'history', closed:[2] },
    { id:'nishiki', city:'kyoto', name:'Nishiki Market lunch', area:'Central Kyoto', hours:1.5, tag:'food' },
    // Tokyo
    { id:'sensoji', city:'tokyo', name:'Senso-ji & Nakamise', area:'Asakusa', hours:2, tag:'temple', morning:true },
    { id:'ghibli', city:'tokyo', name:'Ghibli Museum (timed entry)', area:'Mitaka', hours:2.5, tag:'museum', closed:[2], timed:true },
    { id:'shibuya', city:'tokyo', name:'Shibuya crossing & shopping', area:'Shibuya', hours:2.5, tag:'shop' },
    { id:'shinjuku', city:'tokyo', name:'Shinjuku & Golden Gai', area:'Shinjuku', hours:2, tag:'walk', evening:true },
    { id:'ueno', city:'tokyo', name:'Ueno museums & park', area:'Ueno', hours:3, tag:'museum', closed:[1] },
    { id:'tsukiji', city:'tokyo', name:'Tsukiji outer market breakfast', area:'Tsukiji', hours:1.5, tag:'food', morning:true, closed:[0,3] },
    { id:'akihabara', city:'tokyo', name:'Akihabara arcades & anime shops', area:'Akihabara', hours:2.5, tag:'shop' },
    { id:'teamlab', city:'tokyo', name:'teamLab digital art museum', area:'Toyosu', hours:2, tag:'museum', timed:true },
    // Kamakura
    { id:'daibutsu', city:'kamakura', name:'Great Buddha (Kotoku-in)', area:'Hase', hours:1, tag:'temple' },
    { id:'hasedera', city:'kamakura', name:'Hase-dera temple', area:'Hase', hours:1.5, tag:'temple' },
    { id:'komachi', city:'kamakura', name:'Komachi-dori street food', area:'Kamakura Station', hours:1.5, tag:'food' },
    { id:'enoshima', city:'kamakura', name:'Enoshima island & sea view', area:'Enoshima', hours:3, tag:'nature' }
  ];
  const poiById = id => POIS.find(p => p.id === id);
  const cityById = id => CITIES.find(c => c.id === id);

  /* Ready-made routes: one tap, editable afterwards. */
  const ROUTES = [
    { id:'hokkaido5', name:'Hokkaido Snow Season · 5 days',
      blurb:'Sapporo, Otaru day trip and an onsen night — the winter classic.',
      days:5, picks:['nijo','odori','shiroi','susukino-ramen','tenguyama','sankaku','sakaimachi','otaru-canal','hokkaido-shrine','moiwa','futami','jozankei-onsen'] },
    { id:'kansai4', name:'Kansai Classic · 4 days',
      blurb:'Osaka eating + Kyoto temples, no backtracking.',
      days:4, picks:['osaka-castle','kuromon','shinsaibashi','dotonbori','fushimi','nishiki','kiyomizu','gion','arashiyama','kinkakuji'] },
    { id:'tokyo3', name:'Tokyo & Kamakura · 3 days',
      blurb:'Old Tokyo, pop Tokyo and a seaside day trip.',
      days:3, picks:['tsukiji','sensoji','ueno','akihabara','shibuya','shinjuku','daibutsu','hasedera','komachi','enoshima'] }
  ];

  function fmtTime(min){
    const h = Math.floor(min / 60), m = min % 60;
    return String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
  }
  function addDays(iso, n){
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1]-1, p[2] + n, 12);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }
  function weekdayOf(iso){
    const p = iso.split('-').map(Number);
    return new Date(p[0], p[1]-1, p[2], 12).getDay();
  }

  /* Schedule picked POIs into days:
     - group by city (in pick order of first appearance) so a day stays in one city
     - full-day POIs get their own day; morning picks first, evening picks last
     - start 09:00, 45-min buffers; if a POI is closed that weekday, try to swap
       it to another day of the same city, else keep it (the closed-day check
       will flag it — that is the point of Packtual). */
  function scheduleDays(picks, dayCount, startDate){
    const pois = picks.map(poiById).filter(Boolean);
    const cityOrder = [];
    pois.forEach(p => { if (!cityOrder.includes(p.city)) cityOrder.push(p.city); });
    // split picks into day-buckets per city by capacity (~7 visit-hours/day)
    const buckets = [];
    cityOrder.forEach(cid => {
      const list = pois.filter(p => p.city === cid);
      let cur = [], load = 0;
      list.forEach(p => {
        if (p.fullDay) {
          if (cur.length) { buckets.push({ city:cid, pois:cur }); cur = []; load = 0; }
          buckets.push({ city:cid, pois:[p] });
          return;
        }
        if (load + p.hours > 7.5 && cur.length) { buckets.push({ city:cid, pois:cur }); cur = []; load = 0; }
        cur.push(p); load += p.hours;
      });
      if (cur.length) buckets.push({ city:cid, pois:cur });
    });
    // fit into requested dayCount: merge smallest same-city buckets, or pad free days
    while (buckets.length > dayCount) {
      let merged = false;
      for (let i = 0; i < buckets.length - 1; i++) {
        if (buckets[i].city === buckets[i+1].city && !buckets[i].pois[0].fullDay && !buckets[i+1].pois[0].fullDay) {
          buckets[i].pois = buckets[i].pois.concat(buckets[i+1].pois);
          buckets.splice(i+1, 1); merged = true; break;
        }
      }
      if (!merged) { // merge last two regardless; checks will flag overload
        const last = buckets.pop();
        buckets[buckets.length-1].pois = buckets[buckets.length-1].pois.concat(last.pois);
      }
    }
    while (buckets.length < dayCount) {
      const cid = cityOrder[buckets.length % Math.max(1, cityOrder.length)] || 'tokyo';
      buckets.push({ city:cid, pois:[] });
    }
    // closed-day swap: move a closed POI to a same-city day where it is open
    buckets.forEach((b, bi) => {
      const wd = weekdayOf(addDays(startDate, bi));
      b.pois.slice().forEach(p => {
        if (p.closed && p.closed.includes(wd)) {
          const target = buckets.findIndex((b2, bj) =>
            bj !== bi && b2.city === p.city && !(p.closed || []).includes(weekdayOf(addDays(startDate, bj))));
          if (target >= 0) {
            b.pois = b.pois.filter(x => x !== p);
            buckets[target].pois.push(p);
          }
        }
      });
    });
    return buckets.map((b, bi) => {
      const city = cityById(b.city) || CITIES[0];
      const ordered = b.pois.slice().sort((a, z) =>
        (a.morning ? 0 : a.evening ? 2 : 1) - (z.morning ? 0 : z.evening ? 2 : 1));
      let t = 9 * 60;
      const items = ordered.map(p => {
        const start = p.evening && t < 17 * 60 ? 17 * 60 + 30 : t;
        const item = { time: fmtTime(start), text: p.name, area: p.area };
        if (p.closed) item.closedWeekdays = p.closed.slice();
        if (p.timed) item.type = 'timed_entry';
        t = start + Math.round(p.hours * 60) + 45;
        return item;
      });
      if (!items.length) items.push({ time:'Flex', text:'Free time in ' + city.name + ' — add places you like', area: city.base });
      return {
        date: addDays(startDate, bi),
        title: 'Day ' + (bi + 1) + ' — ' + city.name,
        region: city.region, pose: city.pose,
        mapQuery: city.name + ' Japan',
        items, _city: b.city
      };
    });
  }

  function buildTrip(opts){
    const picks = (opts && opts.picks) || [];
    const dayCount = Math.max(1, Math.min(14, (opts && opts.days) || 3));
    const startDate = (opts && opts.startDate) || addDays(new Date().toISOString().slice(0,10), 30);
    const title = (opts && opts.title) || 'My Japan Trip';
    const days = scheduleDays(picks, dayCount, startDate);
    const cityIds = [...new Set(days.map(d => d._city))];
    const cities = cityIds.map(id => (cityById(id) || {}).name || id);
    // lodging per city stretch so the lodging-gap check starts green
    const bookings = [];
    let runStart = 0;
    for (let i = 1; i <= days.length; i++) {
      if (i === days.length || days[i]._city !== days[runStart]._city) {
        bookings.push({
          kind:'lodging',
          name:'Stay in ' + ((cityById(days[runStart]._city) || {}).name || ''),
          city:(cityById(days[runStart]._city) || {}).name || '',
          checkIn: days[runStart].date,
          checkOut: addDays(days[i-1].date, 1),
          details:'Placeholder — edit with your real hotel'
        });
        runStart = i;
      }
    }
    days.forEach(d => delete d._city);
    return {
      id:'custom',
      meta:{ title, cities: cities.map(c => c.toUpperCase()),
        startMapQuery: (cities[0] || 'Japan') + ' Japan', currency:'¥',
        maxDaySpanMin:840, budgetCap:null },
      days, legs:[], bookings,
      budget:{ note:'Add your own figures in Edit mode.', items:[] },
      checklist:[
        { text:'Passport & entry documents', done:false },
        { text:'Book timed-entry tickets (museums / theme parks)', done:false },
        { text:'eSIM or pocket Wi-Fi', done:false },
        { text:'IC card for trains', done:false }
      ]
    };
  }

  const api = { CITIES, POIS, ROUTES, poiById, cityById, buildTrip, scheduleDays };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PACKTUAL_BUILDER = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
