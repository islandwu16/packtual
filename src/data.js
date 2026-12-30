/* Packtual — built-in trip datasets (single source of truth) */
(function(root){
  const PRESETS = {
    japan: {
      id: 'japan',
      meta: {
        title: 'Japan Winter Route',
        cities: ['SAPPORO', 'OTARU', 'OSAKA', 'KYOTO', 'TOKYO'],
        startMapQuery: 'Sapporo Hokkaido',
        currency: '¥',
        maxDaySpanMin: 840,
        budgetCap: null,
        routeStops: [
          { label: 'SAPPORO', x: 6, dayIndex: 0 },
          { label: 'OSAKA', x: 38, dayIndex: 3 },
          { label: 'KYOTO', x: 62, dayIndex: 6 },
          { label: 'TOKYO', x: 94, dayIndex: 8 }
        ]
      },
      days: [
        {
          date: '2027-01-20', title: 'Sapporo — Arrival in the Snow', region: 'hokkaido',
          pose: 'pose1', cornerOrn: 0, mapQuery: 'Susukino Sapporo',
          items: [
            { time: '10:40', text: 'Land at New Chitose, train into Sapporo', area: 'New Chitose' },
            { time: '12:45', text: 'Drop bags at the hostel near Susukino', area: 'Susukino', isBase: true },
            { time: 'Afternoon', text: 'Odori department stores — Hokkaido-only browsing, warm layers first', area: 'Odori' },
            { time: 'Evening', text: 'Soup curry dinner in Susukino, buy tomorrow’s breakfast', area: 'Susukino', isBase: true },
            { time: '20:10', text: 'Check in and rest', area: 'Susukino', isBase: true }
          ]
        },
        {
          date: '2027-01-21', title: 'Otaru — Sea, Canal and Gas Lamps', region: 'hokkaido',
          pose: 'pose1', mapQuery: 'Otaru Canal Hokkaido',
          items: [
            { time: '08:06', text: 'JR train Sapporo to Otaru, sit on the right for the sea', area: 'Sapporo', isBase: true },
            { time: '09:45', text: 'Mt. Tenguyama summit view over the bay', area: 'Tenguyama' },
            { time: '11:40', text: 'Fish-soup ramen lunch at Sankaku Market', area: 'Otaru Station' },
            { time: '14:05', text: 'Bus to Shukutsu Observatory for the winter coast', area: 'Shukutsu' },
            { time: '16:00', text: 'Otaru Canal as the gas lamps light up', area: 'Otaru Canal' },
            { time: '17:30', text: 'Sushi dinner near the station', area: 'Otaru Station', isBase: true },
            { time: '19:00', text: 'Rapid train back to Sapporo', area: 'Sapporo', isBase: true }
          ]
        },
        {
          date: '2027-01-22', title: 'Sapporo to Jozankei — Onsen Night', region: 'hokkaido',
          pose: 'pose2', mapQuery: 'Jozankei Onsen Sapporo',
          items: [
            { time: '09:00', text: 'Check out, store luggage', area: 'Susukino', isBase: true },
            { time: '10:00', text: 'Shiroi Koibito Park free area and the 11:00 clock-tower show', area: 'Miyanosawa' },
            { time: '12:15', text: 'Tonkatsu lunch in Susukino before the queues', area: 'Susukino', isBase: true },
            { time: '14:08', text: 'Kappa Liner bus from Susukino to Jozankei', area: 'Susukino', isBase: true },
            { time: '15:00', text: 'Check in at the onsen ryokan, valley views and a long soak', area: 'Jozankei' }
          ]
        },
        {
          date: '2027-01-23', title: 'Jozankei to Osaka', region: 'hokkaido',
          pose: 'pose2', cornerOrn: 1, mapQuery: 'Yodoyabashi Osaka',
          items: [
            { time: '06:20', text: 'Morning open-air bath as the sky brightens', area: 'Jozankei' },
            { time: '07:00', text: 'Breakfast buffet', area: 'Jozankei' },
            { time: '09:39', text: 'Liner bus direct to New Chitose Airport', area: 'New Chitose' },
            { time: '11:40', text: 'Shiroi Koibito and other souvenirs, lunch at the domestic terminal', area: 'New Chitose' },
            { time: '16:35', text: 'Flight Sapporo to Kansai', type: 'flight', area: 'Kansai Airport' },
            { time: '19:56', text: 'Nankai train to Namba, subway to Yodoyabashi', area: 'Namba' },
            { time: '21:15', text: 'Hotel check-in, late izakaya nearby', area: 'Yodoyabashi', isBase: true }
          ]
        },
        {
          date: '2027-01-24', title: 'Osaka — One Southbound Shopping Line', region: 'osaka',
          pose: 'pose3', mapQuery: 'Umeda Osaka',
          items: [
            { time: '10:00', text: 'Uniqlo Umeda at opening, handkerchief hunt in Daimaru', area: 'Umeda', stopOrder: 1 },
            { time: '11:30', text: 'Sushi omakase lunch in Umeda', area: 'Umeda', stopOrder: 1 },
            { time: 'Afternoon', text: 'Shinsaibashi: glasses order, drugstores, snacks, suitcase', area: 'Shinsaibashi', stopOrder: 2 },
            { time: '19:00', text: 'Drop shopping at the hotel', area: 'Yodoyabashi', isBase: true },
            { time: '20:30', text: 'Oden walk-in dinner in Nipponbashi', area: 'Nipponbashi', stopOrder: 3 }
          ]
        },
        {
          date: '2027-01-25', title: 'Universal Studios Japan', region: 'osaka',
          pose: 'pose3', mapQuery: 'Universal Studios Japan Osaka',
          items: [
            { time: '07:00', text: 'Train from the hotel, about 50 minutes', area: 'Yodoyabashi', isBase: true },
            { time: '07:50', text: 'At the gate before opening', area: 'USJ' },
            { time: 'On entry', text: 'Grab the Nintendo timed-entry ticket in the app first', area: 'USJ' },
            { time: 'Daytime', text: 'Rides and butterbeer, light snacks only', area: 'USJ' },
            { time: '20:45', text: 'Okonomiyaki dinner back near the hotel', area: 'Yodoyabashi', isBase: true }
          ]
        },
        {
          date: '2027-01-26', title: 'Osaka to Kyoto — Kiyomizu at Dusk', region: 'kyoto',
          pose: 'pose4', cornerOrn: 2, mapQuery: 'Kiyomizu-dera Kyoto',
          items: [
            { time: 'Morning', text: 'Train to Kyoto, drop bags near Kyoto Station', area: 'Kyoto Station', isBase: true },
            { time: 'Afternoon', text: 'Kiyomizu-dera, then downhill through Sannenzaka and Ninenzaka', area: 'Higashiyama', stopOrder: 1 },
            { time: 'Evening', text: 'Yasaka Shrine and an evening stroll in Gion', area: 'Gion', stopOrder: 2 }
          ]
        },
        {
          date: '2027-01-27', title: 'Kurama Onsen and Kifune Shrine', region: 'kyoto',
          pose: 'pose4', mapQuery: 'Kurama Onsen Kyoto',
          items: [
            { time: 'Morning', text: 'Eiden train to Kurama, open-air onsen in the mountains', area: 'Kurama', stopOrder: 1 },
            { time: 'Afternoon', text: 'Kifune Shrine and a water fortune', area: 'Kifune', stopOrder: 2 },
            { time: '16:40', text: 'Back in Kyoto to rest and pack', area: 'Kyoto Station', isBase: true },
            { time: '23:45', text: 'Night bus from Kyoto Hachijo to Tokyo', type: 'night_bus', overnightTransit: true, area: 'Kyoto Station' }
          ]
        },
        {
          date: '2027-01-28', title: 'Tokyo — Ghibli Museum, Shinjuku, Shibuya', region: 'tokyo',
          pose: 'pose0', cornerOrn: 3, mapQuery: 'Ghibli Museum Mitaka Tokyo',
          items: [
            { time: '06:12', text: 'Night bus arrives at Tokyo Station', type: 'overnight_arrival', area: 'Tokyo Station' },
            { time: 'Morning', text: 'Store luggage in Kuramae, breakfast and a short rest', area: 'Kuramae', isBase: true },
            { time: '11:00', text: 'Ghibli Museum entry in Mitaka', type: 'timed_entry', area: 'Mitaka', stopOrder: 1, closedWeekdays: [2] },
            { time: '15:00', text: 'Shinjuku and the Godzilla show', area: 'Shinjuku', stopOrder: 2 },
            { time: 'Evening', text: 'Shibuya crossing and shopping, back to Kuramae', area: 'Shibuya', stopOrder: 3 }
          ]
        },
        {
          date: '2027-01-29', title: 'Enoshima and Kamakura — Sea with Mt. Fuji', region: 'tokyo',
          pose: 'pose0', mapQuery: 'Enoshima Kamakura',
          items: [
            { time: 'Morning', text: 'JR Tokaido line to Fujisawa, over to Enoshima', area: 'Enoshima', stopOrder: 1 },
            { time: 'Late morning', text: 'Chigogafuchi rocks — Fuji across the sea', area: 'Enoshima', stopOrder: 1 },
            { time: 'Midday', text: 'Enoden eastbound to Hase: Great Buddha and Hasedera', area: 'Hase', stopOrder: 2 },
            { time: 'Afternoon', text: 'Komachi-dori lunch and Tsurugaoka Hachimangu in Kamakura', area: 'Kamakura', stopOrder: 3 },
            { time: 'Evening', text: 'JR Yokosuka line back to Tokyo', area: 'Tokyo', isBase: true }
          ]
        },
        {
          date: '2027-01-30', title: 'Asakusa and Departure', region: 'tokyo',
          pose: 'pose6', mapQuery: 'Senso-ji Asakusa Tokyo',
          items: [
            { time: '09:00', text: 'Senso-ji and Nakamise shopping street', area: 'Asakusa' },
            { time: '11:30', text: 'Omakase lunch', area: 'Asakusa' },
            { time: '15:00', text: 'Train to Narita Airport', area: 'Narita' },
            { time: '19:00', text: 'Flight home', type: 'flight', area: 'Narita' }
          ]
        }
      ],
      legs: [
        { dayDate: '2027-01-20', mode: 'rail', title: 'New Chitose Airport → Susukino, Sapporo', sub: 'Jan 20 · 10:40 · JR Rapid Airport train + subway', origin: 'New Chitose Airport', destination: 'Susukino Sapporo', steps: ['Land at New Chitose, follow signs to JR station (B1).', 'Rapid Airport train to Sapporo Station, about 37 min.', 'Transfer to Namboku subway line, 2 stops to Susukino.', 'Walk to the hostel near Susukino.'] },
        { dayDate: '2027-01-21', mode: 'rail', title: 'Sapporo Station → Otaru Station', sub: 'Jan 21 · 08:06 · JR Hakodate line', origin: 'Sapporo Station', destination: 'Otaru Station', steps: ['JR Hakodate line local/rapid toward Otaru, about 45 min.', 'Sit on the right side for the sea view after Zenibako.', 'Return on the evening rapid train.'] },
        { dayDate: '2027-01-22', mode: 'bus', title: 'Susukino → Jozankei Onsen', sub: 'Jan 22 · 14:08 · Kappa Liner bus', origin: 'Susukino Sapporo', destination: 'Jozankei Onsen Sapporo', steps: ['Board the Kappa Liner at Susukino, reserved seat.', 'About 60 min through the Toyohira valley.', 'Get off at Jozankei Onsen, walk to the ryokan.'] },
        { dayDate: '2027-01-23', mode: 'bus', title: 'Jozankei Onsen → New Chitose Airport', sub: 'Jan 23 · 09:39 · Direct liner bus', origin: 'Jozankei Onsen Sapporo', destination: 'New Chitose Airport', steps: ['Direct airport liner from Jozankei, no transfer.', 'About 1 h 50 min; arrive with buffer for souvenirs and lunch.', 'Domestic terminal for the afternoon flight to Kansai.'] },
        { dayDate: '2027-01-23', mode: 'rail', title: 'Kansai Airport → Yodoyabashi, Osaka', sub: 'Jan 23 · 19:56 · Nankai train + subway', origin: 'Kansai International Airport', destination: 'Yodoyabashi Osaka', steps: ['Nankai line to Namba, about 45 min.', 'Transfer to Midosuji subway line northbound.', 'Get off at Yodoyabashi, walk to the hotel.'] },
        { dayDate: '2027-01-25', mode: 'rail', title: 'Yodoyabashi → Universal Studios Japan', sub: 'Jan 25 · 07:00 · Subway + JR Yumesaki line', origin: 'Yodoyabashi Osaka', destination: 'Universal Studios Japan Osaka', steps: ['Subway to Nishikujo, transfer to JR Yumesaki line.', 'Get off at Universal-City Station, about 50 min total.', 'Arrive before gate opening; grab timed entry on entry.'] },
        { dayDate: '2027-01-26', mode: 'rail', title: 'Osaka → Kyoto Station', sub: 'Jan 26 · Morning · JR Special Rapid', origin: 'Osaka Station', destination: 'Kyoto Station', steps: ['JR Special Rapid toward Kyoto, about 29 min.', 'Drop bags near Kyoto Station.', 'Bus or taxi up to Kiyomizu-dera for dusk.'] },
        { dayDate: '2027-01-27', mode: 'rail', title: 'Kyoto → Kurama Onsen & Kifune', sub: 'Jan 27 · Morning · Eiden railway', origin: 'Demachiyanagi Station Kyoto', destination: 'Kurama Onsen Kyoto', steps: ['Eiden Kurama line into the mountains, about 30 min.', 'Open-air onsen at Kurama, then bus/walk to Kifune Shrine.', 'Return to Kyoto by late afternoon to pack.'] },
        { dayDate: '2027-01-27', mode: 'night_bus', title: 'Kyoto Hachijo → Tokyo Station', sub: 'Jan 27 · 23:45 · Night bus', origin: 'Kyoto Station Hachijo exit', destination: 'Tokyo Station', steps: ['Board the night bus at Kyoto Hachijo late evening.', 'Sleep on board; arrive Tokyo Station early morning.', 'Store luggage in Kuramae, breakfast and rest.'] },
        { dayDate: '2027-01-28', mode: 'rail', title: 'Kuramae → Ghibli Museum, Mitaka', sub: 'Jan 28 · 11:00 · Subway + JR Chuo line', origin: 'Kuramae Tokyo', destination: 'Ghibli Museum Mitaka Tokyo', steps: ['Subway to Asakusabashi, JR Chuo line to Mitaka.', 'Walk through Inokashira Park to the museum.', 'Timed entry at 11:00 — arrive 15 min early.'] },
        { dayDate: '2027-01-29', mode: 'rail', title: 'Tokyo → Enoshima & Kamakura', sub: 'Jan 29 · Morning · JR Tokaido + Enoden', origin: 'Tokyo Station', destination: 'Enoshima Kamakura', steps: ['JR Tokaido line to Fujisawa, then to Enoshima.', 'Chigogafuchi rocks for the Fuji sea view.', 'Enoden eastbound to Hase and Kamakura; JR Yokosuka line back.'] },
        { dayDate: '2027-01-30', mode: 'rail', title: 'Asakusa → Narita Airport', sub: 'Jan 30 · 15:00 · Asakusa line / Keisei', origin: 'Asakusa Tokyo', destination: 'Narita Airport', steps: ['Train from Asakusa toward Narita, allow 80–90 min.', 'Arrive with buffer for check-in and shopping.', 'Evening flight home.'] }
      ],
      bookings: [
        { kind: 'lodging', name: 'Hostel near Susukino', city: 'Sapporo', checkIn: '2027-01-20', checkOut: '2027-01-22', details: '2 nights · twin room · check in from 15:00' },
        { kind: 'lodging', name: 'Onsen ryokan, valley view', city: 'Jozankei', checkIn: '2027-01-22', checkOut: '2027-01-23', details: '1 night · dinner and breakfast included · open-air bath' },
        { kind: 'lodging', name: 'Hotel in Yodoyabashi', city: 'Osaka', checkIn: '2027-01-23', checkOut: '2027-01-26', details: '3 nights · quiet business district, subway at the door' },
        { kind: 'lodging', name: 'Hotel near Kyoto Station', city: 'Kyoto', checkIn: '2027-01-26', checkOut: '2027-01-27', details: '1 night · early bag drop, night-bus stop nearby' },
        { kind: 'lodging', name: 'Capsule stay in Kuramae', city: 'Tokyo', checkIn: '2027-01-28', checkOut: '2027-01-30', details: '2 nights · luggage storage, Asakusa walkable' },
        { kind: 'activity', name: 'Universal Studios Japan', date: '2027-01-25', time: '07:50', closedWeekdays: [], details: '1-day studio pass · grab Nintendo timed entry on entry' },
        { kind: 'activity', name: 'Ghibli Museum, Mitaka', date: '2027-01-28', time: '11:00', closedWeekdays: [2], details: 'Timed entry · closed Tuesdays · arrive 15 minutes early' },
        { kind: 'activity', name: 'Sushi omakase lunch, Umeda', date: '2027-01-24', time: '11:30', closedWeekdays: [3], details: 'Counter seats · closed Wednesdays · pay at the restaurant' }
      ],
      budget: {
        note: 'Illustrative figures only, in Japanese yen. Lodging averages about ¥7,600 a night across hostel, ryokan, hotel and capsule stays.',
        items: [
          { label: 'Flights (sample)', amount: 38600 },
          { label: 'Lodging, 9 nights (sample)', amount: 68400 },
          { label: 'Local transport & night bus (sample)', amount: 21400 },
          { label: 'Food & drinks (sample)', amount: 36000 },
          { label: 'Activities & tickets (sample)', amount: 14500 },
          { label: 'Shopping buffer (sample)', amount: 10000 }
        ]
      },
      checklist: [
        { text: 'Pressed powder and everyday makeup refills', done: false },
        { text: 'Whitening toothpaste, 2–3 tubes', done: false },
        { text: 'Knit hat and neck warmer (buy in Sapporo)', done: false },
        { text: 'Handkerchief as a gift', done: false },
        { text: 'Pain-relief patches for walking days', done: false },
        { text: 'Shiroi Koibito cookies (buy at New Chitose domestic terminal)', done: false },
        { text: 'Warm base layers for Hokkaido', done: false },
        { text: 'Coin pouch for transit cards', done: false },
        { text: 'Portable charger and cable', done: false },
        { text: 'Foldable tote for shopping days', done: false },
        { text: 'Lip balm and hand cream for dry winter air', done: false },
        { text: 'Souvenir list with names checked off', done: false }
      ]
    },

    stress: {
      id: 'stress',
      meta: {
        title: 'Kyoto Weekend — Conflict Stress Test',
        cities: ['KYOTO', 'ARASHIYAMA', 'TOKYO'],
        startMapQuery: 'Kyoto Station',
        currency: '¥',
        maxDaySpanMin: 840,
        budgetCap: 60000,
        routeStops: [
          { label: 'KYOTO', x: 8, dayIndex: 0 },
          { label: 'ARASHIYAMA', x: 50, dayIndex: 1 },
          { label: 'TOKYO', x: 92, dayIndex: 2 }
        ]
      },
      days: [
        {
          date: '2027-02-01', title: 'Kyoto — Zig-Zag & Marathon Day', region: 'kyoto',
          pose: 'pose4', cornerOrn: 2, mapQuery: 'Kyoto Station',
          items: [
            { time: '06:30', text: 'Fushimi Inari early hike', area: 'Fushimi', stopOrder: 1 },
            { time: '10:00', text: 'Arashiyama bamboo grove (west side)', area: 'Arashiyama', stopOrder: 3 },
            { time: '13:30', text: 'Back across town to Kiyomizu-dera (east side)', area: 'Higashiyama', stopOrder: 2 },
            { time: '17:00', text: 'Return west to Arashiyama for dinner', area: 'Arashiyama', stopOrder: 3 },
            { time: '21:45', text: 'Late check-in', area: 'Kyoto Station', isBase: true },
            { time: '23:10', text: 'Cocktail bar crawl in Gion (last train?)', area: 'Gion' }
          ]
        },
        {
          date: '2027-02-02', title: 'Tuesday Museum Conflict & Night Bus', region: 'tokyo',
          pose: 'pose0', cornerOrn: 3, mapQuery: 'Ghibli Museum Mitaka Tokyo',
          items: [
            { time: '06:15', text: 'Overnight bus arrives in Tokyo', type: 'overnight_arrival', area: 'Tokyo Station' },
            { time: '09:30', text: 'Ghibli Museum entry (scheduled on a Tuesday!)', type: 'timed_entry', area: 'Mitaka', closedWeekdays: [2] },
            { time: '18:00', text: 'Flight to Sapporo (missing from Transport legs)', type: 'flight', area: 'Haneda' }
          ]
        },
        {
          date: '2027-02-03', title: 'Departure Day', region: 'tokyo',
          pose: 'pose6', mapQuery: 'Asakusa Tokyo',
          items: [
            { time: '09:00', text: 'Check out of the hotel', area: 'Kuramae', isBase: true },
            { time: '10:00', text: 'Coffee and souvenirs', area: 'Asakusa' },
            { time: '14:00', text: 'Airport express', area: 'Narita' }
          ]
        }
      ],
      legs: [
        { dayDate: '2027-02-01', mode: 'rail', title: 'Kyoto Station → Arashiyama', sub: 'Feb 1 · 09:20 · JR San-in line', origin: 'Kyoto Station', destination: 'Saga-Arashiyama Station', steps: ['JR San-in line from Kyoto Station, 17 min.'] }
      ],
      bookings: [
        { kind: 'lodging', name: 'Hotel near Kyoto Station', city: 'Kyoto', checkIn: '2027-02-01', checkOut: '2027-02-02', details: '1 night · Feb 2 night is intentionally unbooked!' },
        { kind: 'activity', name: 'Ghibli Museum, Mitaka', date: '2027-02-02', time: '09:30', closedWeekdays: [2], details: 'Closed Tuesdays — Feb 2, 2027 is a Tuesday' }
      ],
      budget: {
        note: 'Sample cap set to ¥60,000 so you can see the budget-cap check trigger.',
        items: [
          { label: 'Flights & rail (sample)', amount: 38000 },
          { label: 'Lodging (sample)', amount: 18500 },
          { label: 'Food & activities (sample)', amount: 14200 }
        ]
      },
      checklist: [
        { text: 'Check museum closed days before booking', done: true },
        { text: 'Confirm every night has a bed', done: false }
      ]
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = { PRESETS };
  else root.PACKTUAL_PRESETS = PRESETS;
})(typeof globalThis !== 'undefined' ? globalThis : window);
