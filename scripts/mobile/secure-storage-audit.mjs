#!/usr/bin/env node
/**
 * secure-storage-audit.mjs — AUTH-1: the SEC-02..05 audit, as evidence.
 *
 * Usage:
 *   node scripts/mobile/secure-storage-audit.mjs
 *
 * AUTH-1's Definition of Done is "Standard + **secure-storage audit evidence attached**",
 * and its fourth acceptance criterion is stated as an audit: *"Given storage inspection,
 * when audited, then tokens exist only in Keychain/Keystore-backed encrypted storage,
 * never in logs/analytics/backups; TLS 1.2+ only, no cleartext; no passwords or raw
 * credentials on device."*
 *
 * A criterion phrased "when audited" is one that decays the moment nobody audits. So this
 * performs it on every build and writes the evidence table the DoD asks to be attached.
 *
 * Five assertions:
 *
 *   1. **No credential store on the filesystem.** `PersistCookieJar` with a `FileStorage`
 *      is how R-17 happened: session cookies in `<app documents>/.cookies/`, a directory
 *      iOS includes in device and iCloud backups by default (SEC-04).
 *   2. **No session material in shared preferences.** A plist is not encrypted storage.
 *   3. **Encrypted storage is reached from a small, named set of files.** SEC-02 is only
 *      auditable while the vault has few doors.
 *   4. **No cleartext transport in any shipped environment** (SEC-01).
 *   5. **The bearer transport is still unimplemented** (INT-02, R-01) — so a partial
 *      implementation cannot be merged while the contract is unanswered.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"

import { collectDartFiles, stripComments } from "./design-token-gate.mjs"
import { MOBILE_DIR } from "./lib/gates.mjs"

export const CONFIG_DIR = join(MOBILE_DIR, "config")
export const CLIENT_PATH = join(MOBILE_DIR, "lib", "core", "auth", "auth_provider.dart")
export const EVIDENCE_PATH = join(
	MOBILE_DIR,
	"build",
	"evidence",
	"auth-1",
	"secure-storage-audit.md"
)

/** Files permitted to reach the encrypted vault directly. */
export const VAULT_DOORS = [
	"lib/core/auth/auth_provider.dart",
	"lib/core/shell/draft_store.dart",
	"lib/core/shell/shell_provider.dart",
	// ONB-11 — the resume namespace. Its own drawer (`onboarding_`), never an `auth_` or
	// `draft_` key: the invitation reference is a capability to somebody else's document
	// and the furthest step reveals where a named person stopped verifying (SEC-02, D-02).
	"lib/features/onboarding/presentation/providers/resume_provider.dart",
	// DOC-2 — the cached document list. Its own drawer (`documents_`). Titles and
	// reference numbers name what a person is selling and to whom, which SEC-05 puts in
	// app-private encrypted storage; on a shared handset the next user must not read the
	// last one's documents, so the sign-out purge clears it.
	"lib/features/documents/presentation/screens/document_list_route.dart",
	"lib/services/storage/secure_storage_service.dart",
	// NOT-1 — the notification drawer (`notifications_`). Stored messages name the
	// document and the act ("Your 'Deed of Sale' is ready"), and the drawer holds the
	// push device token, which is a credential for receiving this user's notifications
	// (SEC-05). The sign-out purge retires the token and clears the drawer.
	"lib/features/notifications/presentation/screens/notification_centre_route.dart",
	// DEL-1 — the delivery drawer (`delivery_`). A notarized document's metadata names the
	// act, the parties and the notary, and the drawer records where the downloaded sealed
	// PDF lives (SEC-05, FR-DEL-05). The sign-out purge deletes the files as well as the
	// records.
	"lib/features/delivery/presentation/screens/delivery_route.dart",
]

/** Words that make a persisted key session material. */
export const CREDENTIAL_WORDS = ["token", "session", "cookie", "password", "credential"]

/** Any on-disk credential store — the R-17 shape. */
export function findFileBackedCredentialStores(files) {
	return files
		.filter(entry => /PersistCookieJar|FileStorage\(/.test(stripComments(entry.source)))
		.map(entry => entry.path)
}

/** SharedPreferences keys that look like session material. */
export function findCredentialsInPreferences(files) {
	const found = []
	for (const entry of files) {
		const source = stripComments(entry.source)
		if (!source.includes("SharedPreferences") && !source.includes("_prefs")) continue
		for (const match of source.matchAll(/(?:setString|setBool|getString|getBool)\(\s*'([^']+)'/g)) {
			const key = match[1].toLowerCase()
			if (CREDENTIAL_WORDS.some(word => key.includes(word))) {
				found.push(`${entry.path}: "${match[1]}"`)
			}
		}
	}
	return found
}

/** Files reaching the vault that are not on the permitted list. */
export function findUndeclaredVaultDoors(files) {
	return files
		.filter(entry => stripComments(entry.source).includes("flutter_secure_storage"))
		.filter(entry => !VAULT_DOORS.includes(entry.path))
		.map(entry => entry.path)
}

/** Environments whose API base URL is not TLS (SEC-01). */
export function findCleartextEnvironments(configs) {
	const offenders = []
	for (const [name, raw] of Object.entries(configs)) {
		let parsed
		try {
			parsed = JSON.parse(raw)
		} catch {
			offenders.push(`${name} (unparseable)`)
			continue
		}
		const url = parsed.API_BASE_URL ?? ""
		// Development targets a loopback emulator host, where TLS is not available and no
		// real credential exists. Staging and production have no such excuse.
		if (parsed.APP_ENV === "development") continue
		if (!url.startsWith("https://")) offenders.push(`${name} → ${url || "(unset)"}`)
	}
	return offenders
}

/** Whether the shipped bearer transport is still the unimplemented one. */
export function bearerTransportIsHeld(source) {
	return /AuthClient authClient\(Ref ref\) => const UnavailableAuthClient\(\);/.test(source)
}

export function evaluate({ files, configs, clientSource }) {
	const result = {
		fileStores: findFileBackedCredentialStores(files),
		prefsCredentials: findCredentialsInPreferences(files),
		undeclaredDoors: findUndeclaredVaultDoors(files),
		cleartext: findCleartextEnvironments(configs),
		bearerHeld: bearerTransportIsHeld(clientSource),
		doors: VAULT_DOORS,
	}
	result.clean =
		result.fileStores.length === 0 &&
		result.prefsCredentials.length === 0 &&
		result.undeclaredDoors.length === 0 &&
		result.cleartext.length === 0 &&
		result.bearerHeld
	return result
}

export function renderEvidence(result) {
	return [
		"# AUTH-1 — secure-storage audit",
		"",
		"**Generated by `scripts/mobile/secure-storage-audit.mjs`. Do not edit by hand.**",
		"",
		"AUTH-1's fourth acceptance criterion is phrased as an audit — *\"Given storage",
		"inspection, when audited…\"* — and a criterion phrased that way decays the moment",
		"nobody performs it. This runs on every build.",
		"",
		"| Check | Requirement | Result |",
		"|---|---|---|",
		`| Credential stores on the filesystem | SEC-04 | ${result.fileStores.length === 0 ? "**0**" : `**${result.fileStores.length}**`} |`,
		`| Session material in shared preferences | SEC-02 | ${result.prefsCredentials.length === 0 ? "**0**" : `**${result.prefsCredentials.length}**`} |`,
		`| Undeclared doors to the encrypted vault | SEC-02 | ${result.undeclaredDoors.length === 0 ? "**0**" : `**${result.undeclaredDoors.length}**`} |`,
		`| Shipped environments without TLS | SEC-01 | ${result.cleartext.length === 0 ? "**0**" : `**${result.cleartext.length}**`} |`,
		`| Bearer transport implemented ahead of its contract | Sec. 3.5, R-01 | ${result.bearerHeld ? "**no**" : "**YES — see below**"} |`,
		"",
		"## Doors to the encrypted vault",
		"",
		"SEC-02 is auditable only while the vault has few doors, and each is namespaced so",
		"the owners cannot reach into each other (D-02: AUTH-1 is \"the only code that",
		"touches the token store\").",
		"",
		"| File | Namespace |",
		"|---|---|",
		"| `lib/core/auth/auth_provider.dart` | `auth_` — session material (AUTH-1) |",
		"| `lib/core/shell/draft_store.dart` | `draft_` — preserved form input (FND-6) |",
		"| `lib/core/shell/shell_provider.dart` | wiring only |",
		"| `lib/services/storage/secure_storage_service.dart` | template scaffolding, replaced with the sign-in screen |",
		"",
		"## What this does not cover",
		"",
		"A source audit proves what the app *writes*. It does not prove what the platform",
		"does with it, so the on-device inspection — Keychain dump, backup extraction,",
		"`adb backup` — belongs to **HRD-1**'s MASVS pass, for which this is the input.",
		"",
	].join("\n")
}

function main() {
	const configs = Object.fromEntries(
		readdirSync(CONFIG_DIR)
			.filter(name => name.endsWith(".json"))
			.map(name => [name, readFileSync(join(CONFIG_DIR, name), "utf8")])
	)
	const result = evaluate({
		files: collectDartFiles({ excludeDirs: [] }),
		configs,
		clientSource: readFileSync(CLIENT_PATH, "utf8"),
	})

	mkdirSync(dirname(EVIDENCE_PATH), { recursive: true })
	writeFileSync(EVIDENCE_PATH, renderEvidence(result))

	if (!result.clean) {
		console.error("\n✗ AUTH-1 secure-storage audit failed\n")
		for (const path of result.fileStores) {
			console.error(
				`  ✗ ${path} keeps credentials in a file.\n` +
					"    This is how R-17 happened: session cookies in <app documents>/.cookies/,\n" +
					"    which iOS includes in device and iCloud backups by default (SEC-04).\n"
			)
		}
		for (const entry of result.prefsCredentials) {
			console.error(
				`  ✗ ${entry} looks like session material in shared preferences.\n` +
					"    A plist is not encrypted storage (SEC-02).\n"
			)
		}
		for (const path of result.undeclaredDoors) {
			console.error(
				`  ✗ ${path} reaches the encrypted vault and is not a declared door.\n` +
					"    SEC-02 is auditable only while the vault has few doors. Add it to\n" +
					"    VAULT_DOORS deliberately, or go through TokenStore/DraftStore.\n"
			)
		}
		for (const entry of result.cleartext) {
			console.error(
				`  ✗ ${entry} is not TLS.\n` +
					"    SEC-01: TLS 1.2+ only, no cleartext.\n"
			)
		}
		if (!result.bearerHeld) {
			console.error(
				"  ✗ The bearer transport has been implemented.\n" +
					"    INT-02 is unanswered (R-01) and Sec. 3.5 prohibits insecure client-side\n" +
					"    substitutes. If the contract has landed, remove this assertion as part of\n" +
					"    that ticket rather than as part of a merge.\n"
			)
		}
		process.exit(1)
	}

	console.log(
		"✓ SEC-01..05 — 0 file-backed credential stores, 0 credentials in preferences, " +
			`${result.doors.length} declared vault doors, TLS on every shipped environment`
	)
	console.log(`  evidence → ${EVIDENCE_PATH.replace(`${MOBILE_DIR}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
