#!/usr/bin/env node
/**
 * Verifies a proxycheck.io key against the assumptions the lobby VPN gate makes.
 *
 * The gate compares the network country to a reverse-geocoded country code. That
 * only works if proxycheck returns the ISO-2 code in `isocode`; reading the
 * display name from `country` compared "PHILIPPINES" to "PH" and reported every
 * legitimate PH user as a VPN. This probe confirms the field shape before the key
 * goes anywhere near production, and checks detection both ways.
 *
 * Usage (never pass the key as an argument — it lands in shell history):
 *   PROXYCHECK_API_KEY=... node apps/backend/scripts/proxycheck-probe.mjs
 *
 * Falls back to PROXYCHECK_API_KEY in apps/backend/.env when the var is unset.
 * Exits non-zero if any assumption the gate relies on does not hold.
 */
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
loadEnv(resolve(__dirname, "../.env"))

function loadEnv(path) {
	if (!existsSync(path)) return
	for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
		const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
		if (!match) continue
		const [, key, rawValue] = match
		if (process.env[key]) continue
		process.env[key] = rawValue
			.replace(/\s+#.*$/, "")
			.trim()
			.replace(/^(['"])(.*)\1$/, "$2")
	}
}

/**
 * `carrier` is a Smart Broadband address ip-api labels `hosting: true` — the shape
 * that used to hard-block PH cellular users. `vpn` is a published Mullvad relay,
 * so it is a real commercial exit and a safe true-positive check.
 */
const PROBES = [
	{ label: "PH mobile carrier (expect NOT a VPN)", ip: "175.176.30.40", expectVpn: false },
	{ label: "Known commercial VPN exit (expect VPN)", ip: "193.138.218.74", expectVpn: true },
	// Filled in at runtime with this host's own egress address — see resolveSelfProbe.
	// Run from the VPS it tells you what proxycheck thinks of the server; run from a
	// workstation it tells you about your own line. Either way it must not read as a VPN.
]

/** Mirrors isVpnOrProxyActive: only a named anonymiser service blocks unaided. */
const ANONYMISER_SERVICE_TYPES = new Set(["vpn", "tor"])

const key = process.env.PROXYCHECK_API_KEY?.trim()
if (!key) {
	console.error("PROXYCHECK_API_KEY is not set (checked env and apps/backend/.env).")
	console.error("Run: PROXYCHECK_API_KEY=... node apps/backend/scripts/proxycheck-probe.mjs")
	process.exit(2)
}

const failures = []
const warnings = []

function check(ok, message) {
	console.log(`  ${ok ? "PASS" : "FAIL"}  ${message}`)
	if (!ok) failures.push(message)
}

async function probe({ label, ip, expectVpn }) {
	console.log(`\n${label} — ${ip}`)

	const response = await fetch(`https://proxycheck.io/v2/${ip}?vpn=1&asn=1`, {
		headers: { Accept: "application/json", Key: key },
	})

	if (!response.ok) {
		// 429 here is the quota ceiling, which is worth distinguishing from a bad key.
		failures.push(
			`${ip}: HTTP ${response.status}${response.status === 429 ? " (quota exhausted)" : ""}`
		)
		console.log(`  FAIL  HTTP ${response.status}`)
		return
	}

	const body = await response.json()
	if (body.status === "denied" || body.status === "error") {
		// Matches the client's branch — usually a credential problem, not a parse issue.
		failures.push(`${ip}: provider said ${body.status} — ${body.message ?? "no message"}`)
		console.log(`  FAIL  provider ${body.status}: ${body.message ?? "no message"}`)
		return
	}

	const data = body[ip]
	if (!data || typeof data === "string") {
		failures.push(`${ip}: response had no payload keyed by the queried IP`)
		console.log("  FAIL  no payload keyed by the queried IP")
		return
	}

	console.log(
		`  provider=${data.provider ?? "?"} type=${data.type ?? "?"} proxy=${data.proxy ?? "?"} country=${data.country ?? "?"} isocode=${data.isocode ?? "MISSING"} asn=${data.asn ?? "?"}`
	)

	// The assumption the country comparison depends on.
	const isocode = typeof data.isocode === "string" ? data.isocode.trim() : ""
	check(
		/^[A-Za-z]{2}$/.test(isocode),
		`isocode is a 2-letter ISO code (got ${isocode || "MISSING"}) — the country comparison needs this`
	)

	// The original bug: `country` is a display name, so it must never be compared.
	if (typeof data.country === "string" && /^[A-Za-z]{2}$/.test(data.country.trim())) {
		warnings.push(
			`${ip}: 'country' came back as a 2-letter code, not the expected display name — re-read resolveIpCountryCode before trusting either field`
		)
	}

	// The subscriber-type tolerance that keeps shared carrier NAT out of the block path.
	check(
		typeof data.type === "string" && data.type.length > 0,
		"type is present (drives the trust decision)"
	)

	const listed = data.proxy === "yes"
	const namedService = ANONYMISER_SERVICE_TYPES.has(String(data.type ?? "").toLowerCase())
	// An abuse listing needs ip-api to agree the address is infrastructure. The probe
	// cannot see that here, so it reports the verdict as "needs corroboration".
	const wouldBlock = listed && namedService

	check(
		wouldBlock === expectVpn,
		`gate verdict is ${wouldBlock ? "BLOCK" : "ALLOW"} (expected ${expectVpn ? "BLOCK" : "ALLOW"})`
	)

	if (listed && !namedService) {
		console.log(
			`  note: listed as a proxy but type=${data.type} is an abuse label, not a service — ` +
				"blocks only if ip-api also reports the address as hosting infrastructure"
		)
	}
}

/**
 * Confirm the key is actually ours.
 *
 * Verified live: the v2 endpoint answers `status: "ok"` with full data even for a
 * bogus `Key:` header, so a typo'd key cannot be caught from the lookup response —
 * it silently degrades to a low free-tier quota and then fails open. The usage
 * export rejects an unknown key with `{"error": "No usage Found."}`, so it is the
 * only outside signal that the credential is real.
 */
async function confirmKeyIsRecognised() {
	console.log("\nKey recognition")
	try {
		const response = await fetch(
			`https://proxycheck.io/dashboard/export/usage/?key=${encodeURIComponent(key)}`,
			{ headers: { Accept: "application/json" } }
		)
		const body = await response.json()

		if (body && typeof body === "object" && !("error" in body)) {
			console.log(
				`  PASS  proxycheck recognises this key (usage: ${JSON.stringify(body).slice(0, 120)})`
			)
			return
		}

		failures.push(
			`proxycheck does not recognise this key (usage export said: ${body?.error ?? "unknown"}). ` +
				"A wrong key still answers lookups at free-tier quota, so this will look like it works and then fail open."
		)
		console.log(`  FAIL  key not recognised — usage export said: ${body?.error ?? "unknown"}`)
	} catch (error) {
		warnings.push(
			`could not reach the usage export to confirm the key (${error instanceof Error ? error.message : String(error)}); the lookups below may be running on free-tier quota`
		)
		console.log("  WARN  could not reach the usage export to confirm the key")
	}
}

/**
 * Add this host's own egress address as a probe case.
 *
 * Carrier addresses pick up stale abuse listings from whoever else shares the NAT
 * pool — a PH fixed line was observed returning `proxy: yes, type: SOCKS5` while
 * ip-api scored it clean. Probing the running host catches that class directly
 * instead of hardcoding an address that will rot.
 */
async function resolveSelfProbe() {
	try {
		const response = await fetch("https://api.ipify.org?format=json")
		const { ip } = await response.json()
		if (typeof ip === "string" && /^\d+\.\d+\.\d+\.\d+$/.test(ip)) {
			return { label: "this host's own connection (expect NOT a VPN)", ip, expectVpn: false }
		}
	} catch {
		// Not fatal — the fixed cases still cover both directions.
	}
	return null
}

console.log("proxycheck.io probe — verifying the assumptions the lobby VPN gate relies on")

await confirmKeyIsRecognised()

const self = await resolveSelfProbe()
if (self) PROBES.push(self)
else warnings.push("could not determine this host's egress IP; skipped the self check")

for (const entry of PROBES) {
	try {
		await probe(entry)
	} catch (error) {
		failures.push(`${entry.ip}: ${error instanceof Error ? error.message : String(error)}`)
		console.log(`  FAIL  ${error instanceof Error ? error.message : String(error)}`)
	}
}

if (warnings.length) {
	console.log("\nWarnings:")
	for (const warning of warnings) console.log(`  - ${warning}`)
}

if (failures.length) {
	console.log(`\n${failures.length} check(s) failed:`)
	for (const failure of failures) console.log(`  - ${failure}`)
	console.log("\nDo not promote this key to production until these pass.")
	process.exit(1)
}

console.log("\nAll checks passed. The key works and the gate's field assumptions hold.")
