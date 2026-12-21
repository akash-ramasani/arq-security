"""
Watchtower telemetry engine.

Generates a deterministic, fabricated 24h slice of edge logs for a consumer
fintech API, then runs the same pipeline a real platform would:

    ingest -> enrich (geo / ASN / anonymizer) -> detect (rules) -> respond (block)

Every IP comes from the RFC 5737 documentation ranges, so nothing here points
at a real host. Standard library only, so it runs on any Python 3.9+.
"""

from __future__ import annotations

import hashlib
import ipaddress
import math
import random
import time
from dataclasses import dataclass, field

WINDOW_S = 24 * 3600
BUCKET_S = 15 * 60
SEED = 20261221

# ---------------------------------------------------------------- geography

CITIES = {
    "MX": [("Mexico City", 19.43, -99.13), ("Guadalajara", 20.67, -103.35), ("Monterrey", 25.68, -100.31)],
    "AR": [("Buenos Aires", -34.60, -58.38), ("Córdoba", -31.42, -64.18)],
    "CO": [("Bogotá", 4.71, -74.07), ("Medellín", 6.24, -75.58)],
    "BR": [("São Paulo", -23.55, -46.63), ("Rio de Janeiro", -22.91, -43.17)],
    "US": [("Miami", 25.76, -80.19), ("Ashburn", 39.04, -77.49), ("Dallas", 32.78, -96.80), ("San Jose", 37.34, -121.89)],
    "ES": [("Madrid", 40.42, -3.70), ("Barcelona", 41.39, 2.17)],
    "NL": [("Amsterdam", 52.37, 4.90)],
    "DE": [("Frankfurt", 50.11, 8.68)],
    "RO": [("Bucharest", 44.43, 26.10)],
    "RU": [("Moscow", 55.76, 37.62)],
    "NG": [("Lagos", 6.52, 3.38)],
    "VN": [("Hanoi", 21.03, 105.85)],
    "IN": [("Mumbai", 19.08, 72.88)],
    "SG": [("Singapore", 1.35, 103.82)],
    "CH": [("Zurich", 47.37, 8.54)],
    "SE": [("Stockholm", 59.33, 18.07)],
    "PA": [("Panama City", 8.98, -79.52)],
    "GB": [("London", 51.51, -0.13)],
}
COUNTRY_NAMES = {
    "MX": "Mexico", "AR": "Argentina", "CO": "Colombia", "BR": "Brazil", "US": "United States",
    "ES": "Spain", "NL": "Netherlands", "DE": "Germany", "RO": "Romania", "RU": "Russia",
    "NG": "Nigeria", "VN": "Vietnam", "IN": "India", "SG": "Singapore", "CH": "Switzerland",
    "SE": "Sweden", "PA": "Panama", "GB": "United Kingdom",
}

RESIDENTIAL_ASN = {
    "MX": [("AS8151", "Uninet"), ("AS28548", "Cablevisión")],
    "AR": [("AS7303", "Telecom Argentina"), ("AS22927", "Telefónica AR")],
    "CO": [("AS3816", "Colombia Telecom"), ("AS13489", "EPM Telecom")],
    "BR": [("AS28573", "Claro BR"), ("AS18881", "Vivo")],
    "US": [("AS7922", "Comcast"), ("AS701", "Verizon")],
    "ES": [("AS3352", "Telefónica ES")],
}
HOSTING_ASN = [
    ("AS9009", "M247 Europe", "NL"), ("AS16276", "OVHcloud", "DE"), ("AS24940", "Hetzner", "DE"),
    ("AS14061", "DigitalOcean", "US"), ("AS60068", "Datacamp", "US"), ("AS212238", "Datacamp", "SE"),
    ("AS136787", "TEFINCOM", "PA"), ("AS51852", "Private Layer", "CH"), ("AS20473", "Vultr", "SG"),
]
VPN_BRANDS = ["NordVPN", "ExpressVPN", "Proton VPN", "Surfshark", "Mullvad", "PIA"]
PROXY_POOLS = ["residential pool A (911-style)", "residential pool B (mobile)", "open SOCKS5"]

# ----------------------------------------------------------------- endpoints

ENDPOINTS = {
    "login": ("POST", "/v1/auth/login"),
    "otp": ("POST", "/v1/auth/otp/verify"),
    "refresh": ("POST", "/v1/auth/token/refresh"),
    "me": ("GET", "/v1/me"),
    "balances": ("GET", "/v1/balances"),
    "rates": ("GET", "/v1/rates/usd-mxn"),
    "rates_all": ("GET", "/v1/rates"),
    "card_verify": ("POST", "/v1/cards/verify"),
    "card": ("GET", "/v1/cards"),
    "transfer": ("POST", "/v1/transfers"),
    "payee": ("POST", "/v1/payees"),
    "kyc": ("POST", "/v1/kyc/documents"),
    "pwd_reset": ("POST", "/v1/auth/password/reset"),
    "env": ("GET", "/.env"),
    "git": ("GET", "/.git/config"),
    "actuator": ("GET", "/actuator/env"),
    "graphql": ("POST", "/graphql"),
    "wp": ("GET", "/wp-login.php"),
}
SENSITIVE = {"/v1/auth/login", "/v1/auth/otp/verify", "/v1/cards/verify", "/v1/transfers",
             "/v1/payees", "/v1/auth/password/reset", "/v1/kyc/documents"}

# --------------------------------------------------------------- detections

RULES = {
    "R-101": ("Credential stuffing velocity", "≥ 12 failed logins / 60s from one IP", "rate"),
    "R-114": ("OTP brute force", "≥ 6 OTP failures on one session / 120s", "rate"),
    "R-122": ("Card BIN enumeration", "≥ 8 distinct PANs verified / 5 min", "rate"),
    "R-130": ("Anonymizer on money movement", "VPN/proxy/Tor exit on /transfers or /payees", "intel"),
    "R-141": ("Impossible travel", "> 900 km/h between consecutive sessions", "geo"),
    "R-150": ("Recon / path scanning", "Requests for /.env, /.git, /actuator, /wp-*", "waf"),
    "R-162": ("Scraping cadence", "> 300 rate reads / 10 min, no session", "rate"),
}
# seconds between the rule firing and the block landing at the edge
RESPONSE_PIPELINE = {"waf": (0.4, 1.6), "intel": (1.2, 4.0), "rate": (2.0, 9.0), "geo": (6.0, 28.0)}


@dataclass
class Actor:
    ip: str
    kind: str
    label: str
    asn: str
    org: str
    exit_country: str
    exit_city: str
    lat: float
    lon: float
    anonymizer: str  # none | vpn | proxy | tor | hosting
    provider: str
    origin_country: str  # inferred true origin (tz, accept-language, RTT triangulation)
    origin_confidence: float
    account: str | None
    device: str = ""
    requests: list = field(default_factory=list)
    rule: str | None = None
    first_bad: float | None = None
    detected_at: float | None = None
    blocked_at: float | None = None
    risk: int = 0


def _rng(*parts) -> random.Random:
    h = hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()
    return random.Random(int(h[:16], 16))


_IP_POOLS = [ipaddress.ip_network(n) for n in ("192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24")]


def _ip_from(r: random.Random, used: set) -> str:
    while True:
        net = r.choice(_IP_POOLS)
        ip = str(net[r.randint(2, 253)])
        if ip not in used:
            used.add(ip)
            return ip


def _place(r: random.Random, cc: str):
    city, lat, lon = r.choice(CITIES[cc])
    return city, lat + r.uniform(-0.25, 0.25), lon + r.uniform(-0.25, 0.25)


def _account(r: random.Random) -> str:
    return "acct_" + "".join(r.choice("abcdefghjkmnpqrstuvwxyz23456789") for _ in range(8))


# ------------------------------------------------------------------ actors

PROFILES = [
    # kind, count, anonymizer
    ("customer", 46, "none"),
    ("traveler_vpn", 14, "vpn"),
    ("cred_stuffing", 9, "proxy"),
    ("otp_bruteforce", 4, "vpn"),
    ("card_enum", 5, "hosting"),
    ("scraper", 6, "proxy"),
    ("recon", 7, "hosting"),
    ("tor_transfer", 4, "tor"),
    ("account_takeover", 3, "vpn"),
]
LABELS = {
    "customer": "Customer", "traveler_vpn": "Customer on VPN", "cred_stuffing": "Credential stuffing",
    "otp_bruteforce": "OTP brute force", "card_enum": "Card enumeration", "scraper": "Rate scraper",
    "recon": "Recon scanner", "tor_transfer": "Tor money movement", "account_takeover": "Account takeover",
}
HOME = ["MX"] * 6 + ["AR"] * 3 + ["CO"] * 3 + ["BR"] * 2 + ["US"] * 2 + ["ES"]
ATTACK_ORIGINS = ["RU", "NG", "VN", "RO", "IN", "BR", "MX", "US"]


def _make_actor(r: random.Random, kind: str, anon: str, used: set) -> Actor:
    home = r.choice(HOME)
    if anon == "none":
        asn, org = r.choice(RESIDENTIAL_ASN[home])
        exit_cc, provider, origin, conf = home, org, home, 0.98
    elif anon == "vpn":
        asn, org, exit_cc = r.choice(HOSTING_ASN)
        provider = r.choice(VPN_BRANDS)
        origin = home if kind == "traveler_vpn" else r.choice(ATTACK_ORIGINS)
        conf = round(r.uniform(0.62, 0.91), 2)
    elif anon == "proxy":
        exit_cc = r.choice(["MX", "MX", "CO", "AR", "US", "BR"])
        asn, org = r.choice(RESIDENTIAL_ASN[exit_cc])
        provider = r.choice(PROXY_POOLS)
        origin, conf = r.choice(ATTACK_ORIGINS), round(r.uniform(0.48, 0.8), 2)
    elif anon == "tor":
        asn, org, exit_cc = r.choice([h for h in HOSTING_ASN if h[2] in ("DE", "NL", "CH", "SE")])
        provider, origin, conf = "Tor exit relay", r.choice(ATTACK_ORIGINS), round(r.uniform(0.3, 0.55), 2)
    else:  # hosting
        asn, org, exit_cc = r.choice(HOSTING_ASN)
        provider, origin, conf = org + " (datacenter)", r.choice(ATTACK_ORIGINS), round(r.uniform(0.4, 0.7), 2)
    city, lat, lon = _place(r, exit_cc)
    account = _account(r) if kind in ("customer", "traveler_vpn", "account_takeover", "otp_bruteforce", "tor_transfer") else None
    return Actor(
        ip=_ip_from(r, used), kind=kind, label=LABELS[kind], asn=asn, org=org,
        exit_country=exit_cc, exit_city=city, lat=round(lat, 3), lon=round(lon, 3),
        anonymizer=anon, provider=provider, origin_country=origin, origin_confidence=conf,
        account=account,
    )


# ---------------------------------------------------------------- traffic

def _req(t, key, status, **extra):
    method, path = ENDPOINTS[key]
    d = {"t": round(t, 3), "method": method, "path": path, "status": status}
    d.update(extra)
    return d


def _customer_traffic(r, a: Actor, start):
    out, t = [], start + r.uniform(0, WINDOW_S * 0.7)
    for _ in range(r.randint(1, 5)):  # sessions
        out.append(_req(t, "login", 200)); t += r.uniform(1, 4)
        out.append(_req(t, "otp", 200)); t += r.uniform(1, 3)
        for _ in range(r.randint(4, 22)):
            key = r.choice(["me", "balances", "rates", "rates", "card", "balances", "refresh"])
            out.append(_req(t, key, 200)); t += r.uniform(2, 40)
        if r.random() < 0.35:
            out.append(_req(t, "payee", 201)); t += r.uniform(5, 20)
            out.append(_req(t, "transfer", 201)); t += r.uniform(2, 8)
        t += r.uniform(1800, 9000)
        if t > start + WINDOW_S - 60:
            break
    return out


def _attack_traffic(r, a: Actor, start):
    """Returns (requests_before_block, rule, first_bad_offset_index)."""
    t0 = start + r.uniform(WINDOW_S * 0.05, WINDOW_S * 0.92)
    reqs, t = [], t0
    if a.kind == "cred_stuffing":
        rule, n = "R-101", r.randint(40, 160)
        for _ in range(n):
            reqs.append(_req(t, "login", 401 if r.random() > 0.015 else 200)); t += r.uniform(0.15, 1.4)
    elif a.kind == "otp_bruteforce":
        rule = "R-114"
        reqs.append(_req(t, "login", 200)); t += 2
        for _ in range(r.randint(14, 40)):
            reqs.append(_req(t, "otp", 401)); t += r.uniform(1.5, 6)
    elif a.kind == "card_enum":
        rule = "R-122"
        for _ in range(r.randint(25, 90)):
            reqs.append(_req(t, "card_verify", r.choice([402, 402, 402, 404, 200]))); t += r.uniform(0.6, 3.5)
    elif a.kind == "scraper":
        rule = "R-162"
        for _ in range(r.randint(320, 900)):
            reqs.append(_req(t, r.choice(["rates", "rates_all"]), 200)); t += r.uniform(0.3, 2.0)
    elif a.kind == "recon":
        rule = "R-150"
        for _ in range(r.randint(8, 30)):
            reqs.append(_req(t, r.choice(["env", "git", "actuator", "wp", "graphql", "me"]), r.choice([404, 403, 401]))); t += r.uniform(0.05, 0.6)
    elif a.kind == "tor_transfer":
        rule = "R-130"
        reqs.append(_req(t, "login", 200)); t += 3
        reqs.append(_req(t, "otp", 200)); t += 4
        reqs.append(_req(t, "balances", 200)); t += 6
        reqs.append(_req(t, "payee", 201)); t += 5
        reqs.append(_req(t, "transfer", 202)); t += 2
    else:  # account_takeover
        rule = "R-141"
        for _ in range(r.randint(2, 6)):
            reqs.append(_req(t, "login", 401)); t += r.uniform(3, 12)
        reqs.append(_req(t, "pwd_reset", 202)); t += 40
        reqs.append(_req(t, "login", 200)); t += 3
        reqs.append(_req(t, "otp", 200)); t += 5
        reqs.append(_req(t, "balances", 200)); t += 8
        reqs.append(_req(t, "payee", 201)); t += 6
        reqs.append(_req(t, "transfer", 202)); t += 3
    return reqs, rule


def _detect_and_block(r, a: Actor, reqs, rule):
    """Walk the request stream the way the stream processor would and decide
    when the rule fires; everything after the block is 403 at the edge."""
    first_bad = reqs[0]["t"]
    kind = RULES[rule][2]
    fixed = {"R-101": 12, "R-114": 6, "R-122": 8, "R-162": 300, "R-150": 1}
    if rule in fixed:
        fire_idx = fixed[rule]
    elif rule == "R-130":
        fire_idx = next(i for i, q in enumerate(reqs) if q["path"] in ("/v1/payees", "/v1/transfers"))
    else:  # R-141: the successful login from the far-away exit
        fire_idx = next(i for i, q in enumerate(reqs) if q["path"] == "/v1/auth/login" and q["status"] == 200)
    fire_idx = min(fire_idx, len(reqs) - 1)
    detected = reqs[fire_idx]["t"] + r.uniform(0.2, 1.1)  # stream lag
    lo, hi = RESPONSE_PIPELINE[kind]
    blocked = detected + r.uniform(lo, hi)
    out = []
    for q in reqs:
        if q["t"] >= blocked:
            q = dict(q, status=403, decision="block", orig=q["status"])
        elif q["t"] >= detected:
            q = dict(q, decision="challenge")
        else:
            q = dict(q, decision="allow")
        out.append(q)
    # attackers keep hammering for a while after the block
    t = out[-1]["t"]
    for _ in range(r.randint(3, 25)):
        t += r.uniform(0.5, 6)
        last = out[-1]
        out.append({"t": round(t, 3), "method": last["method"], "path": last["path"], "status": 403, "decision": "block",
                    "orig": last.get("orig", last["status"])})
    a.rule, a.first_bad, a.detected_at, a.blocked_at = rule, first_bad, detected, blocked
    return out


def _risk(a: Actor) -> int:
    base = {"none": 4, "vpn": 28, "proxy": 46, "hosting": 40, "tor": 62}[a.anonymizer]
    if a.rule:
        base += 35
    if a.origin_country != a.exit_country:
        base += 8
    return min(99, base)


# ------------------------------------------------------------------ build

def build(now: float | None = None) -> dict:
    actors, start, end = _build_with_actors(now or time.time())
    return _summarize(actors, start, end)


def _ttb(a: Actor):
    return round(a.blocked_at - a.first_bad, 2) if a.blocked_at else None


def _actor_summary(a: Actor) -> dict:
    reqs = a.requests
    paths: dict = {}
    for q in reqs:
        paths[q["path"]] = paths.get(q["path"], 0) + 1
    return {
        "ip": a.ip, "kind": a.kind, "label": a.label, "asn": a.asn, "org": a.org,
        "exit": {"country": a.exit_country, "name": COUNTRY_NAMES[a.exit_country], "city": a.exit_city, "lat": a.lat, "lon": a.lon},
        "origin": {"country": a.origin_country, "name": COUNTRY_NAMES[a.origin_country], "confidence": a.origin_confidence,
                   "lat": CITIES[a.origin_country][0][1], "lon": CITIES[a.origin_country][0][2]},
        "anonymizer": a.anonymizer, "provider": a.provider, "account": a.account, "device": a.device,
        "requests": len(reqs),
        "blocked_requests": sum(1 for q in reqs if q.get("decision") == "block"),
        "first_seen": reqs[0]["t"] if reqs else None, "last_seen": reqs[-1]["t"] if reqs else None,
        "top_paths": sorted(paths.items(), key=lambda kv: -kv[1])[:4],
        "rule": a.rule, "rule_name": RULES[a.rule][0] if a.rule else None,
        "seconds_to_detect": round(a.detected_at - a.first_bad, 2) if a.detected_at else None,
        "seconds_to_block": _ttb(a),
        "status": "blocked" if a.blocked_at else ("challenged" if any(q.get("decision") == "challenge" for q in reqs) else "allowed"),
        "risk": a.risk,
    }


def _summarize(actors: list[Actor], start: float, now: float) -> dict:
    nb = WINDOW_S // BUCKET_S
    timeline = [{"t": start + i * BUCKET_S, "allow": 0, "challenge": 0, "block": 0} for i in range(nb)]
    endpoints: dict = {}
    all_reqs = []
    for a in actors:
        for q in a.requests:
            i = int((q["t"] - start) // BUCKET_S)
            if 0 <= i < nb:
                timeline[i][q.get("decision", "allow")] += 1
            key = q["method"] + " " + q["path"]
            e = endpoints.setdefault(key, {"endpoint": key, "sensitive": q["path"] in SENSITIVE, "total": 0, "allow": 0,
                                           "challenge": 0, "block": 0, "anonymized": 0, "ips": set()})
            e["total"] += 1
            e[q.get("decision", "allow")] += 1
            e["ips"].add(a.ip)
            if a.anonymizer != "none":
                e["anonymized"] += 1
            all_reqs.append((q, a))

    for e in endpoints.values():
        e["unique_ips"] = len(e.pop("ips"))

    blocked = [a for a in actors if a.blocked_at]
    ttbs = sorted(_ttb(a) for a in blocked)
    total = sum(len(a.requests) for a in actors)

    rules = []
    for rid, (name, desc, kind) in RULES.items():
        hits = [a for a in blocked if a.rule == rid]
        rules.append({
            "id": rid, "name": name, "logic": desc, "stage": kind, "hits": len(hits),
            "median_detect_s": _median([a.detected_at - a.first_bad for a in hits]),
            "median_block_s": _median([_ttb(a) for a in hits]),
            "requests_absorbed": sum(sum(1 for q in a.requests if q.get("decision") == "block") for a in hits),
        })

    anon = {}
    for a in actors:
        if a.anonymizer == "none":
            continue
        k = (a.anonymizer, a.provider, a.exit_country, a.origin_country)
        g = anon.setdefault(k, {"type": a.anonymizer, "provider": a.provider, "exit": COUNTRY_NAMES[a.exit_country],
                                "exit_cc": a.exit_country, "origin": COUNTRY_NAMES[a.origin_country],
                                "origin_cc": a.origin_country, "ips": 0, "accounts": 0, "requests": 0, "blocked": 0})
        g["ips"] += 1
        g["accounts"] += 1 if a.account else 0
        g["requests"] += len(a.requests)
        g["blocked"] += 1 if a.blocked_at else 0

    all_reqs.sort(key=lambda x: x[0]["t"])
    tail = [{"t": q["t"], "ip": a.ip, "method": q["method"], "path": q["path"], "status": q["status"],
             "decision": q.get("decision", "allow"), "cc": a.exit_country, "anonymizer": a.anonymizer}
            for q, a in sorted(random.Random(SEED + 1).sample(all_reqs, min(160, len(all_reqs))), key=lambda x: x[0]["t"])]

    hist_edges = [0, 1, 2, 3, 5, 8, 13, 21, 34]
    hist = []
    for lo, hi in zip(hist_edges, hist_edges[1:] + [None]):
        hist.append({"lo": lo, "hi": hi, "n": sum(1 for v in ttbs if v >= lo and (hi is None or v < hi))})

    geo = _geo_analysis(actors)
    accounts = account_index(actors)

    return {
        "generated_at": now, "window": {"start": start, "end": now, "bucket_s": BUCKET_S},
        "geo": geo,
        "accounts": accounts,
        "kpis": {
            "requests": total,
            "blocked_requests": sum(t["block"] for t in timeline),
            "challenged_requests": sum(t["challenge"] for t in timeline),
            "unique_ips": len(actors),
            "anonymized_ips": sum(1 for a in actors if a.anonymizer != "none"),
            "anonymized_share": round(sum(len(a.requests) for a in actors if a.anonymizer != "none") / max(total, 1), 3),
            "blocked_ips": len(blocked),
            "median_ttb_s": _median(ttbs),
            "p95_ttb_s": ttbs[int(len(ttbs) * 0.95) - 1] if ttbs else None,
            "countries": len({a.exit_country for a in actors}),
        },
        "timeline": timeline,
        "endpoints": sorted(endpoints.values(), key=lambda e: -e["total"]),
        "actors": sorted((_actor_summary(a) for a in actors), key=lambda x: (-x["risk"], -x["requests"])),
        "anonymizers": sorted(anon.values(), key=lambda g: -g["requests"]),
        "rules": rules,
        "ttb_histogram": hist,
        "tail": tail,
    }


def _solar_hour(t: float, lon: float) -> int:
    """Local solar hour at a longitude: what the clock on the wall roughly says there."""
    return int(((t % 86400) / 3600 + lon / 15) % 24)


def _geo_analysis(actors: list[Actor]) -> dict:
    """Where and when traffic really happens: local hour at the inferred origin vs the exit,
    for customers and attackers, plus the busiest origin -> exit corridors."""
    hours = {"customer": [0] * 24, "attacker": [0] * 24}
    night = {"customer": [0, 0], "attacker": [0, 0]}  # [origin-night, total]
    exit_night_origin_day = 0
    anon_total = 0
    corridors: dict = {}
    distances = []
    for a in actors:
        group = "customer" if a.kind in ("customer", "traveler_vpn") else "attacker"
        o_lat, o_lon = CITIES[a.origin_country][0][1], CITIES[a.origin_country][0][2]
        for q in a.requests:
            h = _solar_hour(q["t"], o_lon)
            hours[group][h] += 1
            night[group][1] += 1
            if h < 6:
                night[group][0] += 1
            if a.anonymizer != "none":
                anon_total += 1
                he = _solar_hour(q["t"], a.lon)
                if (he < 6 or he >= 22) and 8 <= h < 22:
                    exit_night_origin_day += 1
        if a.anonymizer != "none" and a.origin_country != a.exit_country:
            km = _haversine(o_lat, o_lon, a.lat, a.lon)
            distances.append(km)
            k = (a.origin_country, a.exit_country)
            c = corridors.setdefault(k, {"origin": COUNTRY_NAMES[k[0]], "origin_cc": k[0], "exit": COUNTRY_NAMES[k[1]],
                                         "exit_cc": k[1], "ips": 0, "requests": 0, "blocked": 0, "km": round(km)})
            c["ips"] += 1
            c["requests"] += len(a.requests)
            c["blocked"] += 1 if a.blocked_at else 0
    distances.sort()
    return {
        "local_hours": hours,
        "origin_night_share": {g: round(v[0] / max(v[1], 1), 3) for g, v in night.items()},
        "exit_night_origin_day_share": round(exit_night_origin_day / max(anon_total, 1), 3),
        "mismatched_ips": len(distances),
        "median_km": round(_median(distances) or 0),
        "max_km": round(distances[-1]) if distances else 0,
        "corridors": sorted(corridors.values(), key=lambda c: -c["requests"])[:8],
    }


def _median(xs):
    xs = sorted(x for x in xs if x is not None)
    if not xs:
        return None
    m = len(xs) // 2
    return round(xs[m] if len(xs) % 2 else (xs[m - 1] + xs[m]) / 2, 2)


# --------------------------------------------------------- single IP lookup

def lookup(ip: str, now: float | None = None) -> dict:
    try:
        ipaddress.ip_address(ip)
    except ValueError:
        return {"error": "not a valid IPv4 or IPv6 address"}
    actors, start, end = _build_with_actors(now or time.time())
    for a in actors:
        if a.ip == ip:
            return _detail(a, start, end, known=True)
    # Not in today's slice: synthesize a deterministic profile so the
    # investigator still has something to show for any address typed in.
    r = _rng("lookup", ip)
    kind, _, anon = r.choice(PROFILES[1:] + [PROFILES[0]] * 3)
    a = _make_actor(r, kind, anon, set())
    a.ip = ip
    a.device = _device(ip)
    if kind in ("customer", "traveler_vpn"):
        a.requests = [dict(q, decision="allow") for q in _customer_traffic(r, a, start)]
    else:
        raw, rule = _attack_traffic(r, a, start)
        a.requests = _detect_and_block(r, a, raw, rule)
    a.requests = [q for q in a.requests if q["t"] < end]
    a.risk = _risk(a)
    return _detail(a, start, end, known=False)


_CACHE: dict = {}


def _build_with_actors(now):
    # snap to the quarter hour so repeated calls return a stable snapshot
    now = now - (now % BUCKET_S)
    if now in _CACHE:
        return _CACHE[now]
    built = _generate(now)
    _CACHE.clear()
    _CACHE[now] = built
    return built


def _generate(now):
    start = now - WINDOW_S
    r = random.Random(SEED)
    used: set = set()
    actors = []
    for kind, count, anon in PROFILES:
        for _ in range(count):
            a = _make_actor(r, kind, anon, used)
            if kind in ("customer", "traveler_vpn"):
                reqs = [dict(q, decision="allow") for q in _customer_traffic(r, a, start)]
                if kind == "traveler_vpn":
                    for q in reqs:
                        if q["path"] == "/v1/transfers" and r.random() < 0.6:
                            q["decision"] = "challenge"
            else:
                raw, rule = _attack_traffic(r, a, start)
                reqs = _detect_and_block(r, a, raw, rule)
            a.device = _device(a.ip)
            if kind == "customer":
                reqs = _humanize(a, reqs, start)
            a.requests = [q for q in reqs if q["t"] < now]
            a.risk = _risk(a)
            actors.append(a)
    _link_accounts(actors)
    return actors, start, now


def _device(seed: str) -> str:
    return "dev_" + hashlib.sha256(("device|" + seed).encode()).hexdigest()[:6]


def _humanize(a: Actor, reqs: list, start: float) -> list:
    """Real customers mistype passwords and some watch the USD/MXN rate like a hawk.
    Both matter: they are what a too-tight rule would wrongly block."""
    r = _rng("human", a.ip)
    out = []
    for q in reqs:
        if q["path"] == "/v1/auth/login" and q["status"] == 200 and r.random() < 0.22:
            k = r.choice([1, 1, 2, 3, 4])
            for i in range(k):
                out.append({"t": round(q["t"] - (k - i) * r.uniform(4, 11), 3), "method": "POST",
                            "path": "/v1/auth/login", "status": 401, "decision": "allow"})
        out.append(q)
    if r.random() < 0.15:  # rate watcher: refreshes the FX rate during a volatile window
        t = start + r.uniform(WINDOW_S * 0.1, WINDOW_S * 0.85)
        for _ in range(r.randint(40, 170)):
            out.append({"t": round(t, 3), "method": "GET", "path": "/v1/rates/usd-mxn", "status": 200, "decision": "allow"})
            t += r.uniform(1.5, 6)
    return sorted(out, key=lambda q: q["t"])


def _link_accounts(actors: list) -> None:
    """Attackers that log in do it to someone's account; travellers on a VPN are often
    the same person as a customer at home, on the same phone."""
    r = _rng("accounts")
    customers = [a for a in actors if a.kind == "customer"]
    victims = r.sample(customers, k=min(len(customers), 12))
    vi = 0
    for a in actors:
        if a.kind in ("account_takeover", "otp_bruteforce", "tor_transfer"):
            a.account = victims[vi % len(victims)].account
            vi += 1
        elif a.kind == "traveler_vpn" and r.random() < 0.55:
            home = r.choice(customers)
            a.account, a.device = home.account, home.device


def _detail(a: Actor, start, end, known: bool) -> dict:
    s = _actor_summary(a)
    per_min: dict = {}
    for q in a.requests:
        m = int(q["t"] // 60 * 60)
        b = per_min.setdefault(m, {"t": m, "allow": 0, "challenge": 0, "block": 0})
        b[q.get("decision", "allow")] += 1
    timeline_events = []
    if a.first_bad:
        timeline_events = [
            {"t": a.first_bad, "stage": "first_malicious_request", "label": "First malicious request"},
            {"t": a.detected_at, "stage": "detected", "label": f"{a.rule} fired · {RULES[a.rule][0]}"},
            {"t": a.blocked_at, "stage": "blocked", "label": "Edge block propagated (WAF + IP list)"},
        ]
    distance_km = _haversine(s["origin"]["lat"], s["origin"]["lon"], a.lat, a.lon)
    s.update({
        "known": known,
        "window": {"start": start, "end": end},
        "per_minute": sorted(per_min.values(), key=lambda b: b["t"]),
        "requests_log": a.requests[-250:],
        "response_timeline": timeline_events,
        "origin_to_exit_km": round(distance_km),
        "signals": _signals(a, distance_km),
    })
    return s


def _signals(a: Actor, km: float) -> list:
    out = []
    if a.anonymizer != "none":
        out.append({"k": "Anonymizer", "v": f"{a.anonymizer.upper()} · {a.provider}", "weight": "high" if a.anonymizer in ("tor", "proxy") else "medium"})
    if a.anonymizer in ("hosting", "vpn", "tor"):
        out.append({"k": "ASN type", "v": f"{a.asn} {a.org} — datacenter range", "weight": "medium"})
    if a.origin_country != a.exit_country:
        out.append({"k": "Origin ≠ exit", "v": f"{COUNTRY_NAMES[a.origin_country]} → {COUNTRY_NAMES[a.exit_country]} ({round(km):,} km)", "weight": "medium"})
    fails = sum(1 for q in a.requests if q["status"] in (401, 402))
    if fails:
        out.append({"k": "Auth / payment failures", "v": f"{fails} responses 401/402", "weight": "high" if fails > 10 else "low"})
    scans = sum(1 for q in a.requests if q["path"] in ("/.env", "/.git/config", "/actuator/env", "/wp-login.php"))
    if scans:
        out.append({"k": "Path scanning", "v": f"{scans} probes for secrets / admin paths", "weight": "high"})
    if not out:
        out.append({"k": "Clean", "v": "Residential ISP, home country matches account, no failures", "weight": "low"})
    return out


def _haversine(lat1, lon1, lat2, lon2):
    p = math.pi / 180
    a = 0.5 - math.cos((lat2 - lat1) * p) / 2 + math.cos(lat1 * p) * math.cos(lat2 * p) * (1 - math.cos((lon2 - lon1) * p)) / 2
    return 12742 * math.asin(math.sqrt(a))


# ============================================================ 1. rule lab

REPLAY_RULES = {
    "R-101": {"name": "Credential stuffing velocity", "unit": "failed logins", "threshold": 12, "window": 60,
              "t_range": [2, 40], "w_range": [10, 600], "targets": ["cred_stuffing"], "stage": "rate",
              "match": lambda q: q["path"] == "/v1/auth/login" and q.get("orig", q["status"]) == 401},
    "R-114": {"name": "OTP brute force", "unit": "OTP failures", "threshold": 6, "window": 120,
              "t_range": [2, 20], "w_range": [30, 900], "targets": ["otp_bruteforce"], "stage": "rate",
              "match": lambda q: q["path"] == "/v1/auth/otp/verify" and q.get("orig", q["status"]) == 401},
    "R-122": {"name": "Card BIN enumeration", "unit": "card verifications", "threshold": 8, "window": 300,
              "t_range": [2, 40], "w_range": [30, 1800], "targets": ["card_enum"], "stage": "rate",
              "match": lambda q: q["path"] == "/v1/cards/verify"},
    "R-162": {"name": "Scraping cadence", "unit": "rate reads", "threshold": 300, "window": 600,
              "t_range": [20, 400], "w_range": [60, 1800], "targets": ["scraper"], "stage": "rate",
              "match": lambda q: q["path"].startswith("/v1/rates")},
}
_STAGE_LATENCY = {k: (lo + hi) / 2 for k, (lo, hi) in RESPONSE_PIPELINE.items()}
_GOOD = ("customer", "traveler_vpn")


def _replay_one(rule: dict, threshold: int, window: int, actors: list) -> dict:
    caught, missed, fps, ttbs = [], [], [], []
    absorbed = customer_blocked = 0
    targets = set(rule["targets"])
    latency = _STAGE_LATENCY[rule["stage"]]
    for a in actors:
        times = [q["t"] for q in a.requests if rule["match"](q)]
        detect = None
        j = 0
        for i, t in enumerate(times):
            while times[j] <= t - window:
                j += 1
            if i - j + 1 >= threshold:
                detect = t + 0.6
                break
        if detect is None:
            if a.kind in targets:
                missed.append(a.ip)
            continue
        block = detect + latency
        after = sum(1 for q in a.requests if q["t"] >= block)
        if a.kind in _GOOD:
            fps.append({"ip": a.ip, "label": a.label, "account": a.account, "blocked_requests": after})
            customer_blocked += after
        else:
            absorbed += after
            if a.kind in targets:
                caught.append(a.ip)
                ttbs.append(block - times[0])
    total = sum(1 for a in actors if a.kind in targets)
    return {
        "threshold": threshold, "window": window, "targets": total,
        "caught": len(caught), "missed": missed, "false_positives": fps,
        "customer_requests_blocked": customer_blocked, "requests_absorbed": absorbed,
        "median_ttb_s": _median(ttbs),
    }


def replay(rule_id: str, threshold: int | None = None, window: int | None = None, now: float | None = None) -> dict:
    rule = REPLAY_RULES.get(rule_id)
    if not rule:
        return {"error": f"unknown rule; try one of {', '.join(REPLAY_RULES)}"}
    lo, hi = rule["t_range"]
    wlo, whi = rule["w_range"]
    threshold = max(lo, min(hi, int(threshold or rule["threshold"])))
    window = max(wlo, min(whi, int(window or rule["window"])))
    actors, start, end = _build_with_actors(now or time.time())
    steps = sorted({round(lo + (hi - lo) * i / 19) for i in range(20)})
    sweep = []
    for t in steps:
        r = _replay_one(rule, t, window, actors)
        sweep.append({"threshold": t, "caught": r["caught"], "fp": len(r["false_positives"]), "median_ttb_s": r["median_ttb_s"]})
    return {
        "rule": rule_id, "name": rule["name"], "unit": rule["unit"], "stage": rule["stage"],
        "t_range": rule["t_range"], "w_range": rule["w_range"],
        "default": {"threshold": rule["threshold"], "window": rule["window"]},
        "baseline": _replay_one(rule, rule["threshold"], rule["window"], actors),
        "current": _replay_one(rule, threshold, window, actors),
        "sweep": sweep,
        "as_code": _rule_yaml(rule_id, rule, threshold, window),
    }


def _rule_yaml(rule_id, rule, threshold, window):
    return (
        f"id: {rule_id}\n"
        f"name: {rule['name']}\n"
        f"stage: stream.{rule['stage']}\n"
        f"match: {rule['unit']}\n"
        f"key: source_ip\n"
        f"condition: count >= {threshold} within {window}s\n"
        f"action:\n"
        f"  - waf.block_ip: {{ttl: 24h}}\n"
        f"  - slack.notify: '#sec-alerts'\n"
        f"  - jira.ticket: {{project: SEC, severity: high}}\n"
        f"tests:\n"
        f"  replay: last_24h\n"
        f"  max_false_positives: 0\n"
    )


# ========================================================= 2. accounts

def _sessions(a: Actor) -> list:
    out, cur = [], None
    for q in a.requests:
        if cur is None or q["t"] - cur["end"] > 1800:
            cur = {"ip": a.ip, "start": q["t"], "end": q["t"], "requests": 0, "failed": 0, "blocked": 0,
                   "money": False, "country": a.exit_country, "country_name": COUNTRY_NAMES[a.exit_country],
                   "city": a.exit_city, "lat": a.lat, "lon": a.lon, "device": a.device,
                   "anonymizer": a.anonymizer, "provider": a.provider, "kind": a.kind}
            out.append(cur)
        cur["end"] = q["t"]
        cur["requests"] += 1
        cur["failed"] += 1 if q.get("orig", q["status"]) in (401, 402) else 0
        cur["blocked"] += 1 if q.get("decision") == "block" else 0
        cur["money"] = cur["money"] or q["path"] in ("/v1/transfers", "/v1/payees")
    return out


def _travel(sessions: list) -> list:
    legs = []
    for a, b in zip(sessions, sessions[1:]):
        if a["ip"] == b["ip"]:
            continue
        km = _haversine(a["lat"], a["lon"], b["lat"], b["lon"])
        hours = max((b["start"] - a["end"]) / 3600, 1 / 60)
        legs.append({"from": a["city"], "from_cc": a["country"], "to": b["city"], "to_cc": b["country"],
                     "km": round(km), "minutes": round((b["start"] - a["end"]) / 60, 1), "kmh": round(km / hours),
                     "impossible": km / hours > 900 and km > 300})
    return legs


def _account_verdict(members: list, legs: list) -> str:
    kinds = {a.kind for a in members}
    if kinds & {"account_takeover", "tor_transfer"}:
        return "Takeover"
    if "otp_bruteforce" in kinds:
        return "Targeted"
    if any(l["impossible"] for l in legs):
        return "Review"
    if "traveler_vpn" in kinds:
        return "Travelling"
    return "Normal"


def account_index(actors: list) -> list:
    by: dict = {}
    for a in actors:
        if a.account:
            by.setdefault(a.account, []).append(a)
    out = []
    for acct, members in by.items():
        if len(members) < 2:
            continue
        sessions = sorted((s for a in members for s in _sessions(a)), key=lambda s: s["start"])
        legs = _travel(sessions)
        out.append({
            "account": acct, "ips": len(members), "devices": len({a.device for a in members}),
            "countries": sorted({a.exit_country for a in members}),
            "max_kmh": max((l["kmh"] for l in legs), default=0),
            "blocked": any(a.blocked_at for a in members),
            "verdict": _account_verdict(members, legs),
            "sessions": len(sessions),
        })
    order = {"Takeover": 0, "Targeted": 1, "Review": 2, "Travelling": 3, "Normal": 4}
    return sorted(out, key=lambda x: (order[x["verdict"]], -x["max_kmh"]))


def account(acct: str, now: float | None = None) -> dict:
    actors, start, end = _build_with_actors(now or time.time())
    members = [a for a in actors if a.account == acct]
    if not members:
        return {"error": "no such account in the last 24h"}
    sessions = sorted((s for a in members for s in _sessions(a)), key=lambda s: s["start"])
    legs = _travel(sessions)
    home = min(members, key=lambda a: (a.kind not in _GOOD, a.anonymizer != "none"))
    signals = []
    devices = {a.device for a in members}
    if len(devices) > 1:
        signals.append({"k": "New device", "v": f"{len(devices)} devices on one account", "weight": "high" if any(a.kind not in _GOOD for a in members) else "medium"})
    for l in legs:
        if l["impossible"]:
            signals.append({"k": "Impossible travel", "v": f"{l['from']} → {l['to']}: {l['km']:,} km in {l['minutes']} min ({l['kmh']:,} km/h)", "weight": "high"})
    fails = sum(s["failed"] for s in sessions)
    if fails:
        signals.append({"k": "Failed auth", "v": f"{fails} failed logins / OTPs", "weight": "high" if fails > 5 else "low"})
    if any(s["money"] and s["anonymizer"] != "none" for s in sessions):
        signals.append({"k": "Money movement via anonymizer", "v": "Payee or transfer from a VPN / Tor session", "weight": "high"})
    if not signals:
        signals.append({"k": "Consistent", "v": "Same device, plausible travel", "weight": "low"})
    return {
        "account": acct, "window": {"start": start, "end": end},
        "verdict": _account_verdict(members, legs),
        "home": {"country": home.exit_country, "name": COUNTRY_NAMES[home.exit_country], "city": home.exit_city},
        "ips": [_actor_summary(a) for a in members],
        "sessions": sessions, "travel": legs, "signals": signals,
    }


# ===================================================== 3. incident report

def report(ip: str, now: float | None = None) -> dict:
    d = lookup(ip, now)
    if "error" in d:
        return d
    from datetime import datetime, timezone

    def ts(t):
        return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC") if t else "n/a"

    blocked = d["status"] == "blocked"
    sev = "High" if blocked and d["kind"] in ("account_takeover", "tor_transfer", "otp_bruteforce") else ("Medium" if blocked else "Low")
    title = f"[{sev}] {d['label']} from {d['ip']} ({d['exit']['name']} via {d['provider']})"
    paths = {}
    for q in d["requests_log"]:
        k = f"{q['method']} {q['path']}"
        paths[k] = paths.get(k, 0) + 1
    lines = [
        f"# {title}", "",
        "## Summary",
        (f"{d['label']} activity from `{d['ip']}` was detected by **{d['rule']} {d['rule_name']}** and blocked at the edge "
         f"**{d['seconds_to_block']:.1f}s** after the first malicious request. {d['blocked_requests']:,} follow-up requests were refused."
         if blocked else
         f"No detection rule fired for `{d['ip']}`. Status: **{d['status']}**. Filed for review because of the signals below."),
        "",
        "## Timeline (UTC)",
    ]
    if d["response_timeline"]:
        for e in d["response_timeline"]:
            lines.append(f"- {ts(e['t'])} | {e['label']}")
    else:
        lines += [f"- {ts(d['first_seen'])} | First seen", f"- {ts(d['last_seen'])} | Last seen"]
    lines += [
        "", "## Indicators",
        f"- IP: `{d['ip']}`",
        f"- Network: {d['asn']} {d['org']} ({d['anonymizer']}, {d['provider']})",
        f"- Exit: {d['exit']['city']}, {d['exit']['name']}",
        f"- Inferred origin: {d['origin']['name']} ({round(d['origin']['confidence'] * 100)}% confidence, {d['origin_to_exit_km']:,} km from exit)",
        f"- Account: {d['account'] or 'none'}  |  Device: {d['device']}",
        "", "## Endpoints",
    ]
    lines += [f"- `{k}`: {v}" for k, v in sorted(paths.items(), key=lambda kv: -kv[1])]
    lines += ["", "## Signals"] + [f"- {s['k']}: {s['v']}" for s in d["signals"]]
    lines += [
        "", "## Actions taken",
        ("- IP added to WAF block list (TTL 24h)\n- Alert posted to #sec-alerts" if blocked else "- None (monitoring)"),
        "", "## Follow-ups",
    ]
    if d["account"] and blocked:
        lines.append(f"- Force password reset and revoke sessions for {d['account']}")
    if d["anonymizer"] != "none":
        lines.append(f"- Review other IPs from {d['provider']} / {d['asn']} in the last 7 days")
    if d["seconds_to_block"] and d["seconds_to_block"] > 60:
        lines.append(f"- Time to block was {d['seconds_to_block']:.0f}s: consider tightening {d['rule']} in the rule lab")
    lines.append("- Confirm no customer impact (no false-positive reports)")
    md = "\n".join(lines)
    slack = (f":rotating_light: *{title}*\n"
             f"{'Blocked in ' + format(d['seconds_to_block'], '.1f') + 's by ' + d['rule'] if blocked else 'Not blocked, needs review'} · "
             f"{d['requests']:,} requests · origin {d['origin']['name']} → exit {d['exit']['name']}")
    return {
        "ip": d["ip"], "markdown": md, "slack": slack,
        "ticket": {"project": "SEC", "title": title, "severity": sev,
                   "labels": ["edge", d["kind"], d["anonymizer"]] + ([d["rule"]] if d["rule"] else []),
                   "assignee": "security-oncall"},
    }


# ============================================================ 4. live

def live(at: int, span: int = 3, now: float | None = None) -> dict:
    """Synthetic events for the seconds (at - span, at]. Deterministic per second, so every
    viewer sees the same stream and the CDN can cache it."""
    actors, start, end = _build_with_actors(now or time.time())
    good = [a for a in actors if a.kind in _GOOD and a.requests]
    bad = [a for a in actors if a.kind not in _GOOD and a.requests]
    events = []
    for sec in range(at - span + 1, at + 1):
        r = _rng("live", sec)
        for _ in range(r.choice([1, 1, 2, 2, 3, 4])):
            a = r.choice(bad) if r.random() < 0.32 else r.choice(good)
            q = r.choice(a.requests)
            events.append({"t": round(sec + r.random(), 3), "ip": a.ip, "method": q["method"], "path": q["path"],
                           "status": q["status"], "decision": q.get("decision", "allow"), "cc": a.exit_country,
                           "anonymizer": a.anonymizer, "lat": a.lat, "lon": a.lon})
    events.sort(key=lambda e: e["t"])
    return {"at": at, "span": span, "events": events}
