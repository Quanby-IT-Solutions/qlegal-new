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

## Gate mode

`SESSION_VPN_GATE_MODE` selects the policy. Default is `gps_first`. `strict` is the
previous behaviour and exists so an operator can roll back without a deploy of old
code. The web lobby does not have its own copy of this flag: `checkVpn` returns
`gateMode`, `decision` (`allow` | `warn` | `block` | `inconclusive`), and
`reputationFlagged`. `isVpn` is true only for a hard block, so an older client that
only reads `isVpn` follows `gps_first` without an app change.

| Mode                  | Pre-GPS `checkVpn`                                                 | `verifyLocation` hard block                                                                                                                                       |
| --------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gps_first` (default) | never. A flag is `decision: "warn"` and the lobby continues to GPS | only when proxycheck says `proxy === "yes"` **and** `type` is `VPN` or `TOR`, **and** the IP country ≠ the GPS country **or** GPS is outside the required country |
| `strict`              | same hard block as before (`isVpnOrProxyActive`)                   | same hard block as before, including ip-api `proxy === true` alone and any IP-country ≠ GPS-country mismatch                                                      |

In `gps_first`, either signal alone is a warning:

- Cloudflare WARP / iCloud Private Relay egress (often labelled in SG) with GPS in PH is allowed, as long as proxycheck did not type that address `VPN` or `TOR`. If proxycheck does type WARP as `VPN` and the exit country is not PH, that is a confirmed VPN plus a country mismatch and it still hard-blocks.
- A commercial VPN with a PH exit and GPS in PH is allowed (warning only).
- IP country ≠ GPS country without a confirmed VPN/TOR type is a warning only.
- ip-api `proxy === true` alone is a warning only. In `strict` it still hard-blocks.
- GPS outside the Philippines with no confirmed VPN still fails the existing PH-only check (`outside_philippines`). That check did not change.

The browser WebRTC ICE scan versus the server IP does **not** hard-block in `gps_first`, including when the ICE address differs or the IP country disagrees with GPS. Doing so would put the pre-GPS block back on the client. In `strict`, that scan still blocks when the backend also recorded VPN/proxy evidence or a country mismatch.

## What blocks, and what deliberately does not

`strict` (rollback) — unchanged from the previous gate:

| Signal                                                                            | Source          | Blocks?                                      |
| --------------------------------------------------------------------------------- | --------------- | -------------------------------------------- |
| `proxy === "yes"` with `type` of `VPN` or `TOR`                                   | proxycheck.io   | yes — a named service                        |
| `proxy === "yes"` with an abuse `type` (SOCKS, Compromised Server, Public Proxy…) | proxycheck.io   | only if ip-api also says `hosting`           |
| `proxy === true`                                                                  | ip-api.com      | yes                                          |
| `hosting === true`                                                                | ip-api.com      | **no** on its own — labels carrier NAT pools |
| network ISO country ≠ GPS country                                                 | either provider | yes                                          |
| neither provider could check                                                      | —               | **no**, fails open                           |

`gps_first` (default) — the quick check never uses the table above as a hard block. At `verifyLocation` the only reputation hard block is the first row **together with** a location mismatch (IP country ≠ GPS country, or GPS outside the required country). Everything else in the table is a warning, except `hosting` alone which is still not even a warning by itself, and "neither provider could check" which still fails open. The PH-only GPS requirement is separate and still blocks.

The abuse-type rule exists because proxycheck reports the _abuse it observed on the
address_, not _this subscriber's connection_. Verified live: a plain Globe Telecom
fixed line (AS4775) returns `proxy: yes, type: SOCKS5`
while ip-api scores the same address completely clean — 1 of 15 PH carrier addresses
sampled. Someone behind that shared NAT pool ran a SOCKS proxy; every other
subscriber on it inherits the label. A genuine proxy _service_ sits on rented
infrastructure, so ip-api's `hosting` flag is the corroborator.

Two rules exist because of a real incident: ip-api labels PH mobile carrier ranges
as datacenter space (sampled: 11 of 16 `/20`s in Smart Broadband's
`175.176.0.0/16`, AS10139, return `hosting: true, proxy: false`), and proxycheck
returns the country _name_ in `country` with the ISO code in `isocode`. Both are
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
          payload->>'stage'                     as stage,
          payload->>'gateMode'                  as gate_mode,
          payload->>'decision'                  as decision,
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
     `pc_isocode` is a 2-letter code; a country _name_ here is a regression.
   - `VPN_IP_PATH_MISMATCH` → the browser-reported egress differed from the
     server-observed one _and_ that address was flagged. Normal on multi-WAN and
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

| Alert                                  | Means                           | First action                                                                                                    |
| -------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `QlegalVpnBlockRateHigh`               | >10% of checks blocking for 20m | Assume provider data shifted before assuming user behaviour did; run step 3 on a few blocked IPs                |
| `QlegalVpnBlockDisputed`               | ≥3 disputes in an hour          | Read the tickets; they carry the evidence                                                                       |
| `QlegalLocationAdvisorySignalsSurging` | weak signals tripled            | Early warning only, not user-facing; note it before any gate change                                             |
| `QlegalVpnDetectionEffectivelyOff`     | providers mostly failing        | Not user-facing — both lanes fail open, so real VPNs are getting through. Check quotas and `PROXYCHECK_API_KEY` |

## Switches

- `SESSION_VPN_GATE_MODE=gps_first` — default. Pre-GPS check warns; hard-block only on a confirmed VPN/TOR exit plus a location mismatch. Set `strict` to restore the previous hard block. Compose must forward the variable (`docker-compose.{staging,production}.yml`); putting it only in `apps/backend/.env` does nothing for a containerised deploy. The web app reads the mode from the API response.
- `SESSION_TRUSTED_PROXY_HOPS` — default `1`. How many rightmost `X-Forwarded-For` entries our proxies appended. Checked-in nginx uses `$proxy_add_x_forwarded_for`, which appends `$remote_addr`, and `X-Real-IP $remote_addr`.
- `SESSION_TRUSTED_PROXY_CIDRS` — optional comma-separated list of immediate peers allowed to supply forwarded client IPs. Unset means loopback and RFC1918. A public socket peer cannot override the address with `cf-connecting-ip` or a leftmost `X-Forwarded-For` entry.
- `SESSION_VPN_DETECTION_ENABLED=false` — kills the whole VPN/proxy lane on web and
  mobile. The PH-only GPS country check keeps working. Last resort: it is a real
  security regression, so prefer fixing the signal.
- `PROXYCHECK_API_KEY` — optional second lane, and **low priority**. Measured:
  ip-api's `proxy` flag alone catches 175/178 (98%) of published Mullvad relay IPs,
  and all three misses were non-PH. In `strict`, `VPN_COUNTRY_MISMATCH` still blocks
  those misses. In `gps_first` a country mismatch without a confirmed VPN/TOR type is
  only a warning, so those three exits are allowed when the device GPS is in the
  Philippines. Meanwhile proxycheck flagged 1 of 15 sampled PH carrier addresses as a
  proxy. It buys the VPN/TOR type that `gps_first` needs before it will hard-block.
  Enable it for that second opinion, not because the PH GPS check is incomplete
  without it.

  Note proxycheck also refuses account signup from addresses it has listed — which
  is how the Globe false positive above was discovered. If signup is refused with
  "We do not allow signup by proxy", register from a different network.

  **Where it goes: `/opt/qlegal-new/.env` on the VPS** (`APP_DIR` in
  `scripts/deploy/vps-compose-deploy.sh`, which runs
  `docker compose --env-file .env`). The `environment:` block in
  `docker-compose.{staging,production}.yml` forwards `${PROXYCHECK_API_KEY}`,
  `${SESSION_VPN_GATE_MODE}`, `${SESSION_TRUSTED_PROXY_HOPS}`, and
  `${SESSION_TRUSTED_PROXY_CIDRS}` — there is no `env_file`, so putting a value only
  in `apps/backend/.env.staging` does **nothing** for a containerised deploy. Verify with
  `pnpm --filter @repo/backend location:proxycheck:probe`.

  A wrong key is dangerous precisely because it looks fine: verified live, the v2
  endpoint answers `status: "ok"` with full data for a bogus `Key:` header, so a
  typo silently degrades to free-tier quota and then fails open. The probe checks
  the usage export, which is the only outside signal that the credential is real.

- `SESSION_DEV_RELAX_LOCATION=true` — development only, double-gated on `NODE_ENV`.

## Known gaps

- Client IP for this gate now follows the trusted proxy chain in `lib/get-client-ip.ts`:
  `cf-connecting-ip` is ignored, the leftmost `X-Forwarded-For` entry is ignored, and
  forwarded headers are accepted only from a trusted peer (default: loopback and
  RFC1918). `X-Real-IP` is used when it matches the hop nginx appended
  (`$remote_addr`). The rest of the app still uses `common/http/client-ip.ts`.
- Every `checkVpn` result (clean, warning, hard block, inconclusive) is written to
  `session_location_verify` with `stage: "check_vpn"`, `gateMode`, `decision`, the
  client IP, and a provider summary. Those rows are `allowed: false` so they cannot
  satisfy the join-token location gate. The dispute lookup also matches a
  `check_vpn` warning, which is what the modal was missing when the quick check
  blocked before `verifyLocation` had written a `vpn_detected` row.
- Reputation responses are cached in-process for 10 minutes (`ip-reputation-cache.ts`).
  The cache stores the provider payload, not the allow/warn/block decision, so
  changing `SESSION_VPN_GATE_MODE` applies on the next request.
- Flutter (`apps/mobile`) is out of scope. The shared contract adds optional
  `checkVpn` input `appointmentId` and optional result fields `gateMode`,
  `decision`, `reputationFlagged`, `warning`, and `reason`. `verifyLocation` adds
  optional `gateMode`, `vpnDecision`, and `vpnWarning`. `isVpn` stays false for a
  `gps_first` warning, so a current Flutter build that blocks only on `isVpn` will
  proceed to GPS. It will not show the warning, and it will not send `appointmentId`,
  so a dispute from the app still cannot find a quick-check row until that client
  sends the appointment id. A `gps_first` hard block (confirmed VPN/TOR plus a
  location mismatch) still returns `allowed: false` / `reason: "vpn_detected"`.
- ip-api is queried over plain HTTP and is MITM-modifiable in both directions.
- `vpn_check_unavailable` is a reachable contract reason with "Meeting entry is
  blocked" dialog copy that no code path produces.
- The mobile app sends no `browserPublicIp` (`STUN_SERVERS` is empty in all three
  configs), so the IP-path and WebRTC lanes are inert there. Populating
  `STUN_SERVERS` activates a new blocking lane — treat it as a gate change.
- The dispute action is wired on web only. The Flutter app lives on
  `origin/mt/notario-mobile-merged-schema` and needs the same wiring there.
