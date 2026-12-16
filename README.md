# Packtual

> **Finally, a trip plan you'll actually follow.**

Built for **AWS Amplify Your Ideas** (`#daily-life-enhancement`).

Packtual is a local-first trip plan checker. Instead of only listing places on a timeline, it continuously validates your itinerary against 7 real-world failure modes—directly in the browser, with zero account friction and zero backend downtime.

## Live Demo & Submission Links

- **Live App (AWS Amplify Hosting)**: `https://<your-amplify-domain>.amplifyapp.com` *(update after deploying)*
- **Demo Video (≤ 3 min)**: `<add-video-link>`
- **AWS Builder Center Article**: `<add-article-link>`
- **Category**: `#daily-life-enhancement`

## What Packtual Checks (Live Engine)

All 7 checks run in [`src/checks.js`](./src/checks.js) from one JSON trip model ([`src/data.js`](./src/data.js)) and recompute immediately as you edit:

1. **Overloaded day** — flags days whose first-to-last timed span exceeds your daily limit (default 14h).
2. **Missing transport legs** — catches flights or overnight buses mentioned in the itinerary that are missing from the Transport tab.
3. **Tight transfers** — flags timed entries with under 5h buffer after an overnight arrival, or cross-area timed hops under 60 min.
4. **Lodging coverage** — checks every night from the first day to the last day for gaps or double-booked overlaps (accounting for overnight transit).
5. **Backtracking** — detects `A → B → A` non-base detours and reversed corridor sequences.
6. **Closed weekdays** — computes real calendar weekdays for every venue with closed-day rules (e.g., Ghibli Museum closed Tuesdays).
7. **Budget settlement & cap** — sums itemized expenses live and checks against an optional budget cap.

Tap any check row to jump straight to the relevant day or tab. Open the **☰** menu to switch between the default **Japan Winter Route** (11 days) and the **Kyoto Weekend Conflict Stress Test** (3 days, all 7 checks firing), or import/export your own trip JSON.

## Project Structure

```text
packtual/
├── index.html                 # Entry page, <noscript> fallback, metadata
├── styles.css                 # Snow-country visual design system
├── src/
│   ├── data.js                # Built-in sample trip datasets (JSON model)
│   ├── checks.js              # Pure 7-rule Plan Checks engine (browser + Node)
│   └── app.js                 # Local-first state, editor, DRIFT progress, snow canvas
├── assets/                    # 14 original WebP illustrations
├── test/
│   └── checks.test.mjs        # Unit tests run during Amplify CI build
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

## Deploying on AWS Amplify Hosting

1. Push this repository to a public GitHub repo.
2. Deploy via **AWS Amplify Hosting** (Basic `$0/month` tier, GitHub login) using the included [`amplify.yml`](./amplify.yml) — Amplify automatically runs `node test/checks.test.mjs` on every push and serves the static site via CloudFront CDN.
3. **AWS Agent Toolkit (Amplify Skill) Evidence**: *(Add command log / screenshot from your Amplify skill deployment here before submission.)*
