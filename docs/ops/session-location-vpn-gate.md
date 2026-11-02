# Session lobby VPN/proxy gate — runbook

The lobby location gate blocks entry when it believes the caller is behind a VPN or
proxy. It decides from **third-party reputation data about shared carrier NAT
addresses**, so false positives are possible by construction and cannot be tuned
away entirely. This runbook is for triaging "a user says they are blocked but have
no VPN".

Consultation appointments skip the full location gate (GPS + VPN); notarization
and commission hearing sessions still require it.

Code: `apps/backend/src/modules/v1/sessions/lib/vpn-detection.ts` (the decision),
`location-verification.service.ts` (the ladder), `proxycheck-client.ts` and
`ip-api-client.ts` (the providers).

## First: it is never the client

Neither the Flutter app nor the web client inspects network interfaces. There is no
`tun0`/`utun`/`pdp_ip0` check, no "non-WiFi means VPN" heuristic, and every client
path fails open on error. A false block is always a server-side reputation call.
Do not start by debugging the handset.

## What blocks, and what deliberately does not

| Signal | Source | Blocks? |
|---|---|---|
| `proxy === "yes"` with `type` of `VPN` or `TOR` | proxycheck.io | yes — a named service |
| `proxy === "yes"` with an abuse `type` (SOCKS, Compromised Server, Public Proxy…) | proxycheck.io | only if ip-api also says `hosting` |
| `proxy === true` | ip-api.com | yes |
| `hosting === true` | ip-api.com | **no** on its own — labels carrier NAT pools |
| network ISO country ≠ GPS country | either provider | yes |
| neither provider could check | — | **no**, fails open |

The abuse-type rule exists because proxycheck reports the *abuse it observed on the
address*, not *this subscriber's connection*. Verified live: a plain Globe Telecom
fixed line (AS4775) returns `proxy: yes, type: SOCKS5`
while ip-api scores the same address completely clean — 1 of 15 PH carrier addresses
sampled. Someone behind that shared NAT pool ran a SOCKS proxy; every other
subscriber on it inherits the label. A genuine proxy *service* sits on rented
infrastructure, so ip-api's `hosting` flag is the corroborator.

Two rules exist because of a real incident: ip-api labels PH mobile carrier ranges
as datacenter space (sampled: 11 of 16 `/20`s in Smart Broadband's
`175.176.0.0/16`, AS10139, return `hosting: true, proxy: false`), and proxycheck
returns the country *name* in `country` with the ISO code in `isocode`. Both are
confirmed against the live providers:

```
175.176.30.40   Smart Broadband  type=Business  proxy=no   country=Philippines  isocode=PH
193.138.218.74  Mullvad relay    type=VPN       proxy=yes  country=Sweden       isocode=SE
```

Only `isocode` is comparable to a geocoded country code. Do not reintroduce either
signal as a blocking input without re-sampling carrier space first.

## Triage a reported false block

1. **Read the audit row, not the code.** Every attempt is persisted:

   ```sql
   select occurred_at,
          payload->>'clientIp'                  as ip,
          payload->>'reason'                    as reason,
          payload->>'errorCode'                 as error_code,
          payload->'ipApiDetails'->>'isProxy'   as ipapi_proxy,
          payload->'ipApiDetails'->>'isHosting' as ipapi_hosting,
          payload->'ipApiDetails'->>'isp'       as isp,
          payload->'vpnDetails'->>'proxy'       as pc_proxy,
          payload->'vpnDetails'->>'type'        as pc_type,
          payload->'vpnDetails'->>'isocode'     as pc_isocode
   from audit_events
   where event_type = 'session_location_verify'
     and payload->>'reason' = 'vpn_detected'
     and actor_user_id = :userId
   order by occurred_at desc
   limit 20;
   ```

2. **Interpret `error_code`:**
   - `null` → a provider positively flagged the address. Check `pc_type` and
     `ipapi_proxy` to see which lane, then step 3.
   - `VPN_COUNTRY_MISMATCH` → the network country disagreed with GPS. Confirm
     `pc_isocode` is a 2-letter code; a country *name* here is a regression.
   - `VPN_IP_PATH_MISMATCH` → the browser-reported egress differed from the
     server-observed one *and* that address was flagged. Normal on multi-WAN and
     carrier NAT; only the second flag blocks.

3. **Check the address against the providers directly:**

   ```bash
   curl -s "http://ip-api.com/json/<ip>?fields=status,countryCode,isp,as,proxy,hosting"
   curl -s "https://proxycheck.io/v2/<ip>?vpn=1&asn=1" -H "Key: $PROXYCHECK_API_KEY"
   ```

   If a carrier address comes back `proxy: yes` with `type: Compromised Server`,
   another subscriber behind the same NAT pool poisoned it. That is a true-positive
   reading of the data and a false positive for this user — the dispute path
   (below) is the remedy, not a threshold change.

4. **Read the disputes.** Each one opens a high-priority `technical` ticket with the
   provider evidence inlined, and writes a `session_location_vpn_disputed` audit
   event linked to the blocking `requestId`. Several disputes naming the same ISP or
   ASN means the provider reclassified address space.

## Alerts

Rules: `docker/prometheus/qlegal-location-alerts.yml`.

| Alert | Means | First action |
|---|---|---|
| `QlegalVpnBlockRateHigh` | >10% of checks blocking for 20m | Assume provider data shifted before assuming user behaviour did; run step 3 on a few blocked IPs |
| `QlegalVpnBlockDisputed` | ≥3 disputes in an hour | Read the tickets; they carry the evidence |
| `QlegalLocationAdvisorySignalsSurging` | weak signals tripled | Early warning only, not user-facing; note it before any gate change |
| `QlegalVpnDetectionEffectivelyOff` | providers mostly failing | Not user-facing — both lanes fail open, so real VPNs are getting through. Check quotas and `PROXYCHECK_API_KEY` |

## Switches

- `SESSION_VPN_DETECTION_ENABLED=false` — kills the whole VPN/proxy lane on web and
  mobile. The PH-only GPS country check keeps working. Last resort: it is a real
  security regression, so prefer fixing the signal.
- `PROXYCHECK_API_KEY` — optional second lane, and **low priority**. Measured:
  ip-api's `proxy` flag alone catches 175/178 (98%) of published Mullvad relay IPs,
  and all three misses were non-PH so `VPN_COUNTRY_MISMATCH` caught them anyway.
  Meanwhile proxycheck flagged 1 of 15 sampled PH carrier addresses as a proxy. So
  it buys ~2% detection and brings its own false-positive risk, which the
  corroboration rule above contains. Enable it for the second opinion and the quota
  headroom, not because the gate is incomplete without it.

  Note proxycheck also refuses account signup from addresses it has listed — which
  is how the Globe false positive above was discovered. If signup is refused with
  "We do not allow signup by proxy", register from a different network.

  **Where it goes: `/opt/qlegal-new/.env` on the VPS** (`APP_DIR` in
  `scripts/deploy/vps-compose-deploy.sh`, which runs
  `docker compose --env-file .env`). The `environment:` block in
  `docker-compose.{staging,production}.yml` only forwards `${PROXYCHECK_API_KEY}` —
  there is no `env_file`, so putting the key in `apps/backend/.env.staging` does
  **nothing** for a containerised deploy. Verify with
  `pnpm --filter @repo/backend location:proxycheck:probe`.

  A wrong key is dangerous precisely because it looks fine: verified live, the v2
  endpoint answers `status: "ok"` with full data for a bogus `Key:` header, so a
  typo silently degrades to free-tier quota and then fails open. The probe checks
  the usage export, which is the only outside signal that the credential is real.
- `SESSION_DEV_RELAX_LOCATION=true` — development only, double-gated on `NODE_ENV`.

## Known gaps

- `lib/get-client-ip.ts` reads `cf-connecting-ip` first and `x-forwarded-for`
  left-to-right. There is no Cloudflare in this stack and nginx uses
  `$proxy_add_x_forwarded_for`, which *appends*, so a client-supplied header can
  influence which address is evaluated. nginx's `X-Real-IP` usually wins first, so
  this is a spoofing hardening item rather than a false-positive cause. The rest of
  the app uses the hardened `common/http/client-ip.ts` (rightmost hop).
- ip-api is queried over plain HTTP and is MITM-modifiable in both directions.
- `vpn_check_unavailable` is a reachable contract reason with "Meeting entry is
  blocked" dialog copy that no code path produces.
- The mobile app sends no `browserPublicIp` (`STUN_SERVERS` is empty in all three
  configs), so the IP-path and WebRTC lanes are inert there. Populating
  `STUN_SERVERS` activates a new blocking lane — treat it as a gate change.
- The dispute action is wired on web only. The Flutter app lives on
  `origin/mt/notario-mobile-merged-schema` and needs the same wiring there.
