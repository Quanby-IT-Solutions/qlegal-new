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

## Upload location gate (notarization uploads)

Clients are verified to be in the Philippines before a **notarization** upload. Two halves:

- **Web gate (live, no flag).** A modal runs the same pipeline as the lobby (quick VPN check when
  `NEXT_PUBLIC_SESSION_VPN_DETECTION_ENABLED` is on, browser GPS with a 25 s timeout, server verify, WebRTC
  cross-check) before the client upload dialog opens and before "Submit intake" on the enterprise intake
  page. A success is cached in browser memory for 10 minutes (per user, successes only). Consultations,
  guest uploads, the ENP/secretary "Upload for client" dialogs, the in-session upload modal and the DMS
  handoff page are not gated.
- **Server enforcement (flag, default OFF).** `SESSION_UPLOAD_LOCATION_ENFORCEMENT_ENABLED=true` makes
  `DocumentReviewRequestsService.create` (and `EnterpriseIntakeService.submit` as a pre-flight) require an
  allowed `upload_location_verify` audit record for the signed-in user within
  `SESSION_UPLOAD_LOCATION_TOKEN_TTL_MIN` (default 30). Rejection is `FORBIDDEN` with code
  `UPLOAD_LOCATION_VERIFICATION_REQUIRED`. Only notarization is checked.
  - Exempt, set only by server code: DMS partner-delegated calls (`req.partnerDelegation`, set by the
    delegation middleware after the API key and linked-user token validate) and the DMS handoff submit
    (`PartnerDocumentsService.submitHandoff`). No header or body field can set the bypass.
  - `POST /api/v1/upload-location/verify` is deliberately outside the partner-delegation allowlist.
  - A successful verify always writes the record, whether or not the flag is on, so the flag can be turned
    on without a gap.

**Rollout order.** (1) Ship with the flag off. (2) Staging: turn the flag on and confirm which callers fail.
Expected: guest landing resume, the mobile app, and possibly the unreferenced "Send document for review"
form. Not expected: the dialog or intake page with a record, the DMS handoff, ENP/secretary uploads,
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

## Location is no longer a blocker anywhere except the client upload

Owner decision: the only location check that blocks is the notarization upload gate. Everywhere else
location is collected in the background and recorded, and never stops a join, a signature or an invite.

- **Web:** `BackgroundLocationCapture` (`features/sessions/components/`) asks the browser for a fix once
  per appointment, after liveness, records it through the same `verifyLocation` call (so the same
  `session_location_verify` audit row is written), and hands the fix to the caller. It renders nothing:
  no modal, no Retry, no VPN step. Permission denied, a timeout, a server error and an outside-the-PH
  result all end quietly. Used by the REN lobby, the IEN presence gate (saves the presence capture) and
  the QuickSign ENP card (saves the anchor). The old `LobbyLocationBlocker` was deleted.
- **Guest-invite joins and commission hearings** no longer have a location step or check at all.
- **Server:** the party join-token mint no longer calls `assertRecentAllowedLocation` (removed), and
  `capturePresence` / `captureEnpAnchor` no longer require a verified location or liveness to save a row;
  `locationVerified` and `livenessPassed` record what is actually known. The capture endpoints stay.
- **Presence gate:** `evaluatePresenceGate` opens on liveness alone. Distance, `withinRadius`, a missing
  or stale counterpart and a missing ENP anchor are still computed and returned (and written to the audit
  event) but never close the gate, so **in-person proximity to the ENP is information only**.
  `hasFreshEnpPresenceAnchor` was replaced by `hasEnpLivenessForAppointment`, and QuickSign's
  `assertFreshEnpPresenceAnchor` is now `assertEnpLivenessForAppointment`. `getEnpAnchorStatus` only
  reports what was recorded (`anchorCaptured`, `anchorCapturedAt`, radius, TTL): the `blockedReason`
  (including `enp_location_missing`) and `anchorFresh` fields are gone, and the presence
  `blockedReason` enum is just `liveness_missing`. `counterpart.present` means "captured presence with a
  liveness pass"; location is not part of it.
- **Jurat ENP location line:** when every location tier is missing it prints
  `DOCONCHAIN_IP_LOCATION_FALLBACK` (exactly "Philippines", in `utils/build-doconchain-document-stamp.ts`)
  instead of an empty string. Column 10's ENP-profile-only text comes from `formatEnpProfileOnlyLocation`
  (`registry/lib/resolve-notarization-location.ts`) and reads exactly
  "Within the Philippines (ENP: Makati)"; every trailing ", Philippines" on the profile address is dropped (and the profile address never appends it twice) so
  the country is not said twice.
- **Registry SC column 10 and the jurat stamp ENP location** use one resolver,
  `sessions/lib/resolve-party-location.ts`: the session location captured for the appointment, else the
  party's most recent allowed `upload_location_verify` audit within `UPLOAD_LOCATION_FALLBACK_MAX_AGE_DAYS`
  (7) days before the session time and at most 24 hours after it, else (ENP only) the ENP profile
  `cityProvince`. Presence and anchor rows hold coordinates only, so they are not an address tier.
