# Packtual

> **Finally, a trip plan you'll actually follow.**

**Most trip plans look perfect — until the museum is closed, the last train is gone, and you're dragging suitcases across town.** Packtual is a local-first trip plan checker: it validates the itinerary **you enter** against **9 ways trips actually break**, directly in the browser, before reality does it for you:

1. **Overloaded day** · 2. **Missing transport leg** · 3. **Tight transfer** · 4. **Lodging gap** · 5. **Backtracking route** · 6. **Closed weekday** (Ghibli Museum, closed Tuesdays — you picked Tuesday) · 7. **Over budget** · 8. **Last-train risk** · 9. **Luggage conflict**

**Why it's easy to actually use:**
- **Zero account, zero install** — open the link, it works; your plan never leaves your device (local-first, no backend, $0 running cost).
- **Three ways in, no formats to learn** — tap places you like and Packtual builds the days; start from a ready-made route; or paste a few plain-text lines and it parses them instantly.
- **Closed-day aware scheduling** — the builder moves sights off their closed weekdays automatically when it arranges your days.
- **Share link with no server** — the whole trip compresses into the URL itself; companions open the exact version you fixed.
- **Mistake-proof** — every step can go back, replacing a trip offers one-tap Undo, and a bad import can never white-screen the app.
- **Plain-English labels** — built for travellers planning Japan trips from notes apps and group chats.
- **See it in one tap** — the red "See it catch mistakes" button loads a deliberately broken Kyoto weekend: all 9 checks fire red.

- **Live app**: https://islandwu16.github.io/packtual/ *(GitHub Pages; AWS Amplify deployment pending quota)*
- **Source**: https://github.com/islandwu16/packtual
- **Demo video**: *(link added at submission)*

## One codebase, three competition editions

Packtual is a solo entry by Isla Wu, built with AI-assisted development (disclosed). The same codebase is presented to three hackathons, each with its own positioning and demo cut — the checks engine is shared, the story is tailored:

### 1. Innovation AI — Consumer / Travel AI
**Angle: AI-assisted trip planning anyone can use in 30 seconds.**
Paste a few lines of your own plan; Packtual parses it in the browser and instantly flags what will go wrong. No account, no install, nothing leaves your device. Built for travellers who plan in notes apps and group chats, not spreadsheets.

### 2. SunnyHacks — Help people actually follow through
**Angle: plans don't fail from bad ideas, they fail from unchecked details.**
Packtual is the follow-through layer for travel: 9 Plan Checks catch the overloaded day, the missing leg, the museum closed on Tuesdays, the last train you'll miss — before you're standing on the platform. Edit inline and watch warnings clear in real time; share the exact plan with companions via a link that carries the whole trip inside it.

### 3. AWS Amplify Your Ideas — `#daily-life-enhancement`
**Angle: a real daily-life web app on Amplify Hosting.**
Static, local-first, zero backend cost; `amplify.yml` runs the Plan Checks unit tests on every deploy. *(Amplify deployment + Builder Center article land once the account's Amplify app quota is raised — currently 0, support case open. GitHub Pages serves the identical build meanwhile.)*


## Submission intros (copy-paste, one per competition)

### Innovation AI — Consumer / Travel AI
> Packtual checks your trip plan before reality does. Paste a few lines — or just tap the places you like — and 9 instant checks catch the overloaded day, the missing flight leg, the museum closed on Tuesdays, the last train you'll miss, and the night you forgot to book a bed. No account, no install, nothing leaves your device: parsing, checking and even sharing (the whole trip travels inside one link) all happen in the browser. Solo entry by Isla Wu, AI-assisted development disclosed. Live demo: https://islandwu16.github.io/packtual/

### SunnyHacks — Help people actually follow through
> Plans don't fail from bad ideas; they fail from unchecked details. Packtual is the follow-through layer for travel: 9 checks stand between you and the classic meltdowns — the 17-hour day, the flight with no leg home, the closed-on-Tuesdays museum, the luggage with nowhere to go. Fix warnings inline and watch them clear in real time; share the exact fixed version via a link that carries the whole trip inside it, so the group chat can't quietly break it again. Zero account, local-first, mistake-proof with one-tap Undo. Solo entry by Isla Wu, AI-assisted development disclosed. Live demo: https://islandwu16.github.io/packtual/

### AWS Amplify Your Ideas — `#daily-life-enhancement`
> Packtual is a daily-life web app that checks trip plans against 9 common failure modes — overloaded days, missing legs, tight transfers, lodging gaps, backtracking, closed weekdays, budget overruns, last-train risks, luggage conflicts. Static and local-first: no backend, no database, $0 to run, deployed on Amplify Hosting with the Plan Checks unit tests running in every build (`amplify.yml`), so a broken rule stops the deploy. Users paste plain text or tap sights to build a plan; sharing compresses the whole trip into the URL. Solo entry by Isla Wu, AI-assisted development disclosed.

## What Packtual Checks (Live Engine)

All 9 checks run in [`src/checks.js`](./src/checks.js) from one JSON trip model ([`src/data.js`](./src/data.js)) and recompute immediately as you edit:

1. **Overloaded day** — flags days whose first-to-last timed span exceeds your daily limit (default 14h).
2. **Missing transport legs** — catches flights or overnight buses mentioned in the itinerary that are missing from the Transport tab.
3. **Tight transfers** — flags timed entries with under 5h buffer after an overnight arrival, or cross-area timed hops under 60 min.
4. **Lodging coverage** — checks every night from the first day to the last day for gaps or double-booked overlaps (accounting for overnight transit).
5. **Backtracking** — detects `A → B → A` non-base detours and reversed corridor sequences.
6. **Closed weekdays** — computes real calendar weekdays for every venue with closed-day rules (e.g., Ghibli Museum closed Tuesdays).
7. **Budget settlement & cap** — sums itemized expenses live and checks against an optional budget cap.
8. **Last-train risk** — flags non-base activities starting at/after 22:30 (configurable), when the last train or bus home may already be gone.
9. **Luggage conflicts** — check-out day sightseeing with nowhere for the bags, or stored luggage never picked up before a flight/night bus departs.

Tap any check row to jump straight to the relevant day or tab. Open the **☰** menu to switch between the default **Japan Winter Route** (11 days, 3 warnings) and the **Kyoto Weekend Conflict Stress Test** (3 days, all 9 checks firing), or import/export your own trip JSON.

## What It Does — and Doesn't — Check

Checks run only on data inside the plan: the times, areas, stop order, closed weekdays, legs, bookings, and budget figures you (or the sample) entered. Packtual does **not** look up live train/flight timetables, real travel times between places, or venue opening hours — if a museum's closed day isn't recorded in the plan, the Closed days check can't know about it. Think of it as a careful second pair of eyes on your own notes, not a live travel oracle.

## Bring Your Own Trip (No JSON Required)

- **Drop messy notes** — paste notes as they are (`Sat morning Senso-ji, afternoon Akihabara, evening ramen`); Packtual lines them up by day and time, then checks the plan. Local rules run offline; an OpenCSG model endpoint can be configured in `src/messy.js` (`PACKTUAL_AI_CONFIG`) and any model failure falls back to the rules.
- **Paste plain-text plan** — in the ☰ menu, paste a few lines like `2027-03-01` / `09:00 Flight to Tokyo @ Haneda` / `11:30 Museum (closed Tue) @ Ueno`. Packtual parses it entirely in the browser, builds the trip, and runs all 9 checks instantly. Edit mode then lets you fix times, descriptions, and areas inline while a floating status bar (`3 alerts · 6 passed ↑`) updates under your thumb.
- **Share link, zero backend** — *Copy share link* compresses the whole trip into the URL itself (`#plan=…`, deflate + base64url, no CDN library). Travel companions open the link and see your exact edited version. No account, no server, no database — running cost stays $0.
- **Crash-proof imports** — partial JSON, stale local storage, or a mangled share link are schema-normalized and trial-rendered before anything is saved, so a bad paste can never white-screen the app.

## Project Structure

```text
packtual/
├── index.html                 # Entry page, <noscript> fallback, metadata
├── styles.css                 # Snow-country visual design system
├── src/
│   ├── data.js                # Built-in sample trip datasets (JSON model)
│   ├── checks.js              # Pure 9-rule Plan Checks engine (browser + Node)
│   ├── trip.js                # Schema normalization, text import, share links
│   ├── builder.js             # Zero-input builder: sight picker, routes, auto-scheduling
│   └── app.js                 # Local-first state, editor, DRIFT progress, snow canvas
├── assets/                    # 14 original WebP illustrations
├── test/
│   ├── checks.test.mjs        # Unit tests (run in CI on deploy)
│   └── interaction-test.cjs   # jsdom interaction simulation (needs jsdom)
├── scripts/
│   └── build-singlefile.mjs   # Optional offline single-file HTML packager
└── amplify.yml                # AWS Amplify Hosting build & deploy spec
```

## Run Locally & Test

No build step or dependencies required:

```bash
# Run Plan Checks unit tests (Node 18+)
node test/checks.test.mjs

# Optional: bundle a standalone offline single-file preview
node scripts/build-singlefile.mjs
```

Open `index.html` directly in any browser (or serve locally with `npx serve .`).

## Deploying

- **GitHub Pages** (current live demo): serve the repo root as a static site — no build step.
- **AWS Amplify Hosting**: included [`amplify.yml`](./amplify.yml) runs `node test/checks.test.mjs` on every push and serves the static site via CloudFront. Deployment pending an Amplify app-quota increase on the account.

## About

Solo project by **Isla Wu**, built with AI-assisted development. Sample itinerary and budget figures are illustrative.
