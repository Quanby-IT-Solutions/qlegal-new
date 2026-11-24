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

| Mode                  | Pre-GPS `checkVpn`                                                 | `verifyLocation` hard block                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `gps_first` (default) | never. A flag is `decision: "warn"` and the lobby continues to GPS | only when proxycheck says `proxy === "yes"` **and** `type` is `VPN` or `TOR`, **and** GPS is outside the Philippines **or** GPS is denied, timed out, or otherwise unavailable |
| `strict`              | same hard block as before (`isVpnOrProxyActive`)                   | same hard block as before, including ip-api `proxy === true` alone and any IP-country ≠ GPS-country mismatch                                                                   |

In `gps_first`, a **location mismatch** is the device, not the IP. It means GPS is outside the Philippines, or GPS fails, is denied, or times out. It does **not** mean the IP country differs from the GPS country.

A usable GPS fix inside the Philippines is allowed, including when:

- proxycheck types the address `VPN` or `TOR` (a commercial VPN with a PH exit, or WARP / iCloud Private Relay typed as `VPN` with an SG exit)
- ip-api says `proxy === true`
- the exit country is not PH (Cloudflare WARP or iCloud Private Relay egress labelled SG)

Those passes are `decision: "warn"` with a machine reason on the audit row and on the `VPN_DETECTED action=warning` log:

- `confirmed_vpn_gps_ph` — proxycheck VPN/TOR type, GPS in PH
- `ip_country_mismatch_gps_ph` — IP country ≠ GPS country, and the address is not a confirmed VPN/TOR type
- `ip_api_proxy_gps_ph` — ip-api `proxy` alone, countries agree
- `reputation_flag` — another reputation flag that is not one of the cases above

GPS outside the Philippines with no confirmed VPN/TOR type still fails the existing PH-only check (`outside_philippines`). That check did not change.

A confirmed VPN/TOR type plus GPS outside the Philippines still hard-blocks (`VPN_CONFIRMED_OUTSIDE_COUNTRY`, reason `confirmed_vpn_outside_country`). The IP country is not what makes that a block.

A confirmed VPN/TOR type plus GPS failure stays a hard block. Before this change, the pre-check only warned (`reason: confirmed_vpn`) and the lobby still asked for GPS. If the browser then denied, timed out, or reported the position unavailable, `verifyLocation` was never called. The lobby showed the existing location-error dialog (`permission_denied`, `timeout`, `unavailable`, or `geolocation_error`) and did not mark the session verified, so the user could not enter, but the block was not `vpn_detected`. It is now an explicit hard block: `VPN_CONFIRMED_GPS_UNAVAILABLE` / `confirmed_vpn_gps_unavailable`. The web lobby shows that dialog and does not continue. The same failure **without** a confirmed VPN/TOR type still uses those existing location-error outcomes. A reverse-geocode failure after coordinates were submitted still returns the existing geocoding error (`location_unknown`, `google_maps_api_error`, or `server_error`) with `allowed: false`. That path is not turned into an allow, and it is not relabelled as a VPN block.

The browser WebRTC ICE scan versus the server IP does **not** hard-block in `gps_first`. A GPS fix inside the Philippines is not blocked here because the ICE address differs, ip-api says proxy, or the exit country is SG. Doing so would put the pre-GPS block back on the client. In `strict`, that scan still blocks when the backend also recorded VPN/proxy evidence or a country mismatch.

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

`gps_first` (default) — the quick check never uses the table above as a hard block. At `verifyLocation` the only reputation hard block is the first row **together with** a device location mismatch (GPS outside the Philippines, or GPS denied, timed out, or unavailable). An IP country that differs from the GPS country is a warning when the fix is inside the Philippines, whether or not the first row matched. Everything else in the table is a warning when GPS is in PH, except `hosting` alone which is still not even a warning by itself, and "neither provider could check" which still fails open. The PH-only GPS requirement is separate and still blocks when there is no confirmed VPN/TOR type.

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
          payload->>'vpnReason'                 as vpn_reason,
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

   That query is the hard blocks. A Philippines GPS fix that was allowed with a
   warning is not in it: `reason` stays `in_philippines` (verify) or `vpn_warning`
   (check_vpn) so the join gate still works. Filter `payload->>'decision' = 'warn'`
   and read `vpnReason` (`confirmed_vpn_gps_ph`, `ip_country_mismatch_gps_ph`, …).
   The same string is on the `VPN_DETECTED action=warning` log line as `reason=`.

2. **Interpret `error_code`:**
   - `null` → a provider positively flagged the address. Check `pc_type` and
     `ipapi_proxy` to see which lane, then step 3.
   - `VPN_COUNTRY_MISMATCH` → `strict` only. The network country disagreed with GPS. Confirm
     `pc_isocode` is a 2-letter code; a country _name_ here is a regression. In `gps_first` this code is not produced; a foreign exit with GPS in PH is `decision: warn` and `vpnReason: ip_country_mismatch_gps_ph` or `confirmed_vpn_gps_ph`.
   - `VPN_CONFIRMED_OUTSIDE_COUNTRY` → `gps_first` confirmed VPN/TOR and the device is outside the Philippines.
   - `VPN_CONFIRMED_GPS_UNAVAILABLE` → `gps_first` confirmed VPN/TOR and the device denied, timed out, or never produced a fix. The browser denial itself is decided in the web lobby; the earlier `check_vpn` row is the audit trail (`decision: warn`, `vpnReason: confirmed_vpn`) because `verifyLocation` is not called without coordinates.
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

- `SESSION_VPN_GATE_MODE=gps_first` — default. Pre-GPS check warns. A GPS fix inside the Philippines is allowed even for a confirmed VPN/TOR, an ip-api proxy, or a foreign WARP / iCloud Private Relay exit; the audit `decision` is `warn` and `vpnReason` says why. Hard-block only when that confirmed VPN/TOR exit also has GPS outside the Philippines or no usable GPS fix. Set `strict` to restore the previous hard block, including IP-country ≠ GPS-country. Compose must forward the variable (`docker-compose.{staging,production}.yml`); putting it only in `apps/backend/.env` does nothing for a containerised deploy. The web app reads the mode from the API response.
- `SESSION_TRUSTED_PROXY_HOPS` — default `1`. How many rightmost `X-Forwarded-For` entries our proxies appended. Checked-in nginx uses `$proxy_add_x_forwarded_for`, which appends `$remote_addr`, and `X-Real-IP $remote_addr`.
- `SESSION_TRUSTED_PROXY_CIDRS` — optional comma-separated list of immediate peers allowed to supply forwarded client IPs. Unset means loopback and RFC1918. A public socket peer cannot override the address with `cf-connecting-ip` or a leftmost `X-Forwarded-For` entry.
- `SESSION_VPN_DETECTION_ENABLED=false` — kills the whole VPN/proxy lane on web and
  mobile. The PH-only GPS country check keeps working. Last resort: it is a real
  security regression, so prefer fixing the signal.
- `PROXYCHECK_API_KEY` — optional second lane, and **low priority**. Measured:
  ip-api's `proxy` flag alone catches 175/178 (98%) of published Mullvad relay IPs,
  and all three misses were non-PH. In `strict`, `VPN_COUNTRY_MISMATCH` still blocks
  those misses. In `gps_first` a country mismatch is only a warning when GPS is in
  the Philippines, including when proxycheck also types the address `VPN` or `TOR`,
  so those exits are allowed on a PH fix. Meanwhile proxycheck flagged 1 of 15
  sampled PH carrier addresses as a proxy. The VPN/TOR type is what `gps_first`
  still requires before it will hard-block, and only together with GPS outside the
  Philippines or no usable GPS fix. Enable it for that second opinion, not because
  the PH GPS check is incomplete without it.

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

## Upload location gate (notarization uploads)

Clients are verified to be in the Philippines before a **notarization** upload. Two halves:

- **Web gate (live, no flag).** A modal runs the same pipeline as the lobby (quick VPN check when
  `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED` is on, browser GPS with a 25 s timeout, server verify, WebRTC
  cross-check) before the client upload dialog opens and before "Submit intake" on the enterprise intake
  page. A success is cached in browser memory for 10 minutes (per user, successes only). Consultations,
  guest uploads, the ENP/secretary "Upload for client" dialogs, the in-session upload modal, the DMS
  handoff page and the RMS handoff upload are not gated.
- **Server enforcement (flag, default OFF).** `SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED=true` makes
  `DocumentReviewRequestsService.create` (and `EnterpriseIntakeService.submit` as a pre-flight) require an
  allowed `upload_location_verify` audit record for the signed-in user within
  `SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN` (default 30). Rejection is `FORBIDDEN` with code
  `UPLOAD_LOCATION_VERIFICATION_REQUIRED`. Only notarization is checked.
  - Exempt, set only by server code: DMS partner-delegated calls (`req.partnerDelegation`, set by the
    delegation middleware after the API key and linked-user token validate) and the DMS handoff submit
    (`PartnerDocumentsService.submitHandoff`), and the RMS handoff upload. The RMS bypass is set by the
    `create` handler only when the input carries an `rmsHandoffToken` that the server validates itself
    (`resolveRmsHandoffUploadBypass`, sharing `prepareRmsUpload`'s checks): a real, unexpired token claimed
    by the authenticated user, with an active RMS upload permission, whose imported file is exactly the input's
    documents (one file; repeats of that same id count once; any extra file keeps the upload gated), and that
    has not been used yet. It is single use: once `create` links the file to a
    review request the token no longer bypasses. Any validation failure is not an error: the upload is
    gated as normal. No header or body field can set the bypass.
    **Concurrency (atomic claim):** the token is validated before the transaction, but `create` then claims
    the handoff inside its own transaction: `UPDATE partner_document_handoffs SET review_request_id = <new>
    WHERE id = <handoff> AND claimed_by_user_id = <user> AND file_object_id IN (<file>) AND review_request_id
    IS NULL RETURNING id` (`claimRmsHandoffForReview`), and it must change exactly one row. The handler
    passes the validated handoff id to `create` through the server-only `rmsHandoffId` option, never from
    client input. Postgres row-locks the handoff on that UPDATE, so of two simultaneous creates with one
    token the second waits for the first to commit, matches no row and fails with `CONFLICT`, code
    `RMS_HANDOFF_ALREADY_USED`. The error aborts that transaction, so the loser leaves no review, file rows
    or binding. No separate lock is used. The claim runs for a consultation too (the token is consumed),
    although the location guard never checks consultations.
  - `POST /api/v1/upload-location/verify` is deliberately outside the partner-delegation allowlist.
  - A successful verify always writes the record, whether or not the flag is on, so the flag can be turned
    on without a gap.
  - The record write fails closed: if the `upload_location_verify` row cannot be saved, an otherwise
    allowed verify returns `server_error` (`allowed: false`, `debugInfo.errorCode` `AUDIT_WRITE_FAILED`)
    instead of telling the client it passed. A verify that was already blocked keeps its own reason.
    Lobby (`session_location_verify`) verdicts are unchanged.
  - `POST /api/v1/upload-location/verify` is rate limited per user (sliding window, default 10 per minute;
    `SESSION_UPLOAD_LOCATION_VERIFY_RATE_LIMIT_MAX` and `..._WINDOW_MS`). Over the limit it returns
    `TOO_MANY_REQUESTS`, which the modal shows as the generic error with Retry.
  - **The limiter is deliberately fail-open.** The call does not set `failClosed`. With Redis configured
    but down, `failClosed: true` would answer `SERVICE_UNAVAILABLE` to every verify (so no one could
    upload) for as long as Redis is out; without it the limiter falls back to a per-process in-memory
    window (limits then apply per backend replica, so they loosen by the replica count). With no
    `REDIS_URL` the in-memory window is always used, and `failClosed` would make no difference there.
    Accepted because the limit protects provider cost, not an auth boundary. The in-memory fallback
    now sweeps idle keys (at most once a minute, only keys past their own window), so it no longer
    grows with every user seen.
  - Lookups of the latest record use the `audit_events (actor_user_id, event_type, occurred_at)` index.
  - On web, a server `vpn_detected` refusal always shows the VPN copy in the upload gate, whether or not
    `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED` is on.

**What the record proves (and does not).** An `upload_location_verify` row with `allowed: true` proves that a
verify call from that signed-in user succeeded: the coordinates the browser sent geocoded to the Philippines
and, when the VPN lanes are on, the network checks did not object. It does **not** prove the person was
physically at those coordinates. The server trusts the client-supplied coordinates, and the
`browserPublicIp` the client reports can stand in for the server-observed address in the VPN lanes.
Hardening this (verifying coordinates against network evidence and removing the `browserPublicIp` fallback)
is **deferred to T-003** (the accuracy work); do not describe the record as proof of presence in
compliance or support answers until then.

**Rollout order.** (1) Ship with the flag off. (2) Staging: turn the flag on and confirm which callers fail.
Expected: guest landing resume, the mobile app, and possibly the unreferenced "Send document for review"
form. Not expected: the dialog or intake page with a record, the DMS and RMS handoffs, ENP/secretary uploads,
delegated DMS calls. (3) **Production: keep the flag off** until the guest resume path and the mobile app
run the gate or are otherwise handled.

**Metrics.** `qlegal_upload_location_events_total{event,reason}`: `verify_allowed`, `verify_blocked` (reason
is the verdict reason) and `enforcement_rejected` (reason is the caller: `create` or `enterprise_intake`).
Rule `QlegalUploadLocationEnforcementRejections` is in `docker/prometheus/qlegal-location-alerts.yml`.
The lobby counters are untouched.

**Where the inside/outside decision lives.** Server: `decidePhilippinesLocation` in
`apps/backend/src/modules/v1/sessions/lib/philippines-location-decision.ts`, used by both the lobby and the
upload verify through `runVerification`. Web: `classifyVerifyLocationResult` in
`apps/web/features/sessions/lib/location-verdict.ts`, used by both the lobby blocker and the upload gate.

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
  sends the appointment id. A `gps_first` hard block (confirmed VPN/TOR plus GPS
  outside the Philippines, or no usable GPS fix) still returns `allowed: false` /
  `reason: "vpn_detected"`. A PH fix with a foreign VPN exit returns `allowed: true`.
- ip-api is queried over plain HTTP and is MITM-modifiable in both directions.
- `vpn_check_unavailable` is a reachable contract reason with "Meeting entry is
  blocked" dialog copy that no code path produces.
- The mobile app sends no `browserPublicIp` (`STUN_SERVERS` is empty in all three
  configs), so the IP-path and WebRTC lanes are inert there. Populating
  `STUN_SERVERS` activates a new blocking lane — treat it as a gate change.
- The dispute action is wired on web only. The Flutter app lives on
  `origin/mt/notario-mobile-merged-schema` and needs the same wiring there.
