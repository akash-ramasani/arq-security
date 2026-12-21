# ARQ Security · Watchtower

A concept internal security platform for a cross-border consumer fintech, built as a portfolio piece for a founding Security Platform engineer role.

**Every log line, IP, account and number is fabricated** by a seeded generator. IPs come from the RFC 5737 documentation ranges (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`). Independent project, not affiliated with or endorsed by ARQ.

## What it shows

- **Traffic**: 24h of edge requests by 15-minute bucket, split into allowed, challenged and blocked
- **Geolocation**: a rotating, draggable globe with the live day/night terminator, twilight and night-side city lights, showing where each IP exits, plus an arc back to the inferred true origin for VPN, proxy, datacenter and Tor traffic
- **Geo analysis**: requests on the local clock at the real origin (attackers vs customers), clock mismatches between exit and origin, origin-to-exit distances and the busiest hidden corridors
- **VPNs and proxies**: who uses them, which provider, origin → exit route, accounts, requests and blocks
- **Endpoints**: what attackers go after (login, OTP, card verify, transfers, secret paths) and the decision mix on each
- **Time to block**: seconds from an attacker's first malicious request to the edge 403, per rule and per IP
- **Single-IP investigation**: geolocation, ASN, anonymizer, risk signals, endpoints tried, per-minute activity, the full request log and the first-request → detect → block timeline
- **Built-in explanations**: a dismissible "How this page works" guide, plus "?" tips on every metric, column and section saying what it means and how it's computed (copy lives in `src/help.js`)
- **Rule lab**: change a rule's threshold or window and replay it over the last 24h: attackers caught, customers wrongly blocked, time to block, a threshold sweep, and the rule as YAML
- **Accounts**: every IP and device per account, session lanes, travel speed between sessions (impossible travel) and a verdict
- **Incident reports**: one click from any IP to a markdown write-up, a Slack alert and ticket fields
- **Live mode**: a CDN-cached event stream that pings the globe and feeds the log tail and KPIs
- **API docs**: every endpoint with parameters, `curl`, and a working "Try it"
- **Boot splash**: shown once per page load and held for at least 1.5s while the page assembles behind it, then faded out
- **Platform plan**: ingest → enrich → detect → respond → close the loop, and what to build in the first 90 days

## Stack

- `api/` runs as **Python** serverless functions on Vercel, standard library only
  - `_engine.py` generates the logs, enriches each IP, runs the detection rules, and computes time to block
  - `GET /api/telemetry` returns the 24h aggregate
  - `GET /api/ip?ip=<addr>` returns one IP's full profile. An unknown address gets a deterministic synthetic profile.
  - `GET /api/account?id=<acct>` returns sessions, devices, travel legs and a verdict
  - `GET /api/replay?rule=R-101&threshold=12&window=60` replays a rule against the last 24h
  - `GET /api/report?ip=<addr>` returns the incident markdown, the Slack text and the ticket fields
  - `GET /api/live?at=<unix>` returns live events, deterministic per second and CDN-cached
- `src/` is a React + Vite front end, using `d3-geo` for the map and hand-rolled SVG charts
- `public/snapshot.json` is an offline fallback the UI loads if the API is unreachable

## Run locally

```bash
npm install
npm run api      # Python API on :8787
npm run dev      # Vite on :5173, proxies /api to :8787
npm run snapshot # regenerate public/snapshot.json
```
