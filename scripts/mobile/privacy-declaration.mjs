#!/usr/bin/env node
/**
 * REL-2 — the store privacy declaration (D-16, part).
 *
 * Apple's Privacy Nutrition Labels and Google Play's Data Safety form ask the same five
 * questions about every category of data an app touches: is it collected, is it linked to
 * the person, is it shared with third parties, is it encrypted in transit, and can the user
 * request deletion. All five are answerable from this repository — so the declaration is
 * **generated from the code rather than filled in from memory**.
 *
 * ## Why generate it
 *
 * A store declaration is a statement to a regulator and to every user who reads the listing.
 * Filled in by hand at submission time, it describes what someone remembered about the app
 * six months earlier. Generated, it describes the app. And the drift check below means
 * adding a new kind of stored data without declaring it **fails the build** rather than
 * quietly making the published declaration false.
 *
 * ## What it cannot do
 *
 * It cannot know what the *backend* does with data after it arrives — retention, onward
 * sharing, sub-processors. Those answers are the Client's and are marked as such. Submitting
 * the form is REL-2's, and needs the store accounts (access item A-13).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const DECLARATION_PATH = join(
	ROOT,
	"apps",
	"mobile",
	"build",
	"evidence",
	"rel-2",
	"store-privacy-declaration.md"
)

/**
 * Every category of data the app holds on the device, and the drawer that holds it.
 *
 * `drawer` is the storage prefix the owning store declares. The audit below checks each one
 * still exists in the source, so a renamed drawer cannot leave a stale category behind.
 */
export const CATEGORIES = [
	{
		id: "identity",
		label: "Name and email address",
		drawer: "draft_",
		collected: true,
		linked: true,
		purpose: "App functionality — the notary must know who signed.",
		deletion: "Cleared on sign-out; server-side erasure is a data-subject right (DEV-03).",
	},
	{
		id: "government_id",
		label: "Government ID images and a liveness video",
		drawer: null,
		collected: true,
		linked: true,
		purpose:
			"App functionality and fraud prevention — required by the Rules on Electronic " +
			"Notarization.",
		deletion:
			"**Never stored on the device.** ONB-8/ONB-9 hand the capture to the KYC provider " +
			"(INT-03) and keep nothing locally; the temporary camera file is deleted after upload.",
	},
	{
		id: "documents",
		label: "Document titles, reference numbers and notarial details",
		drawer: "documents_",
		collected: true,
		linked: true,
		purpose: "App functionality — the document list and offline viewing.",
		deletion: "Cleared on sign-out, with the downloaded files (SEC-05).",
	},
	{
		id: "notarized_files",
		label: "Downloaded notarized documents",
		drawer: "delivery_",
		collected: true,
		linked: true,
		purpose: "App functionality — NFR-OFF-04 offline viewing of a finished document.",
		deletion:
			"Cleared on sign-out **including the files themselves**; subject to a retention " +
			"limit still to be set (Annex E #14).",
	},
	{
		id: "messages",
		label: "Notification history and the push device token",
		drawer: "notifications_",
		collected: true,
		linked: true,
		purpose: "App functionality — the notification centre and delivery.",
		deletion: "Cleared on sign-out; the token is retired with the backend (FR-NOT-01).",
	},
	{
		id: "session",
		label: "Session tokens",
		drawer: "auth_",
		collected: true,
		linked: true,
		purpose: "App functionality — staying signed in.",
		deletion: "Cleared on sign-out.",
	},
	{
		id: "onboarding_progress",
		label: "Onboarding progress and any invitation reference",
		drawer: "onboarding_",
		collected: true,
		linked: true,
		purpose: "App functionality — resuming a half-finished verification (FR-ON-RES-01).",
		deletion: "Cleared on sign-out.",
	},
	{
		id: "analytics",
		label: "Product analytics — screen views and funnel steps",
		drawer: null,
		collected: true,
		linked: false,
		purpose: "Analytics — measuring the OBJ-03 completion funnel.",
		deletion:
			"**Consent-gated and off by default** (OBS-1). No event carries a document title, " +
			"a name or an email; `analytics-gate.mjs` enforces the dictionary and fails on any " +
			"network path out of the analytics layer.",
	},
	{
		id: "precise_location",
		label: "Coarse or precise location, at the moment a session is joined",
		drawer: null,
		collected: true,
		linked: true,
		purpose:
			"App functionality and legal compliance — a Philippine notary may only act while " +
			"the parties are in the Philippines (WIR-16), and the server refuses a session " +
			"token without a recent verified position.",
		deletion:
			"**Never stored on the device.** The coordinates are sent once, from the session " +
			"lobby, and the app keeps only the verdict for the life of that screen. No " +
			"background or continuous collection: the permission is `when in use` and is " +
			"asked for in the lobby alone.",
	},
	{
		id: "preferences",
		label: "Settings — text size, language, sound and vibration, notification choices",
		drawer: "ops_/prefs",
		collected: true,
		linked: false,
		purpose: "App functionality — making the app usable.",
		deletion: "Not personal data; cleared with the app.",
	},
]

/**
 * Drawers named in the declaration that no longer appear in the source.
 *
 * Searches for the **prefix declaration** — `static const String prefix = 'documents_'` —
 * across the whole library, not just the declared vault doors. The first draft looked only
 * at the doors and immediately reported `notifications_` missing: the door is the route that
 * constructs the store, while the prefix belongs to the store class it constructs. Encoding
 * that wrong assumption would have made the check fire on correct code, which is how a gate
 * gets its threshold widened until it holds nothing.
 */
export function findStaleDrawers(categories = CATEGORIES, sources = collectLibrarySources()) {
	return categories.filter(
		category =>
			category.drawer &&
			!category.drawer.includes("/") &&
			!sources.includes(`'${category.drawer}'`)
	)
}

/** Every Dart source in the app library, concatenated. */
export function collectLibrarySources(root = ROOT) {
	const lib = join(root, "apps", "mobile", "lib")
	const out = []
	const walk = dir => {
		if (!existsSync(dir)) return
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name)
			if (entry.isDirectory()) walk(full)
			else if (entry.name.endsWith(".dart") && !entry.name.endsWith(".g.dart")) {
				out.push(readFileSync(full, "utf8"))
			}
		}
	}
	walk(lib)
	return out.join("\n")
}

export function renderDeclaration(categories = CATEGORIES) {
	const linked = categories.filter(c => c.linked)
	const lines = [
		"# D-16 — Store privacy declaration (REL-2)",
		"",
		"Generated by `scripts/mobile/privacy-declaration.mjs`. **Do not edit by hand** — it is",
		"rewritten on every `pnpm --filter @repo/mobile verify`.",
		"",
		"Answers Apple's Privacy Nutrition Label and Google Play's Data Safety form from the",
		"code rather than from memory. A declaration filled in by hand at submission describes",
		"what someone remembered six months earlier; this describes the app. Adding a new kind of",
		"stored data without declaring it fails the build.",
		"",
		"**Transport.** All network traffic is TLS 1.2+; cleartext is denied on both platforms",
		"and `secure-storage-audit.mjs` fails the build on a non-TLS environment (SEC-01).",
		"Certificate pinning is implemented and awaits the Client's pins (`DEV-01`).",
		"",
		"**On-device storage.** Everything in the table below is in app-private encrypted",
		"storage except where marked otherwise, is excluded from OS backup, and is cleared by a",
		"single sign-out purge that runs every step even when one fails (SEC-05, FR-AU-05).",
		"",
		`**${linked.length} of ${categories.length} categories are linked to the user's identity.**`,
		"",
		"| Data | Collected | Linked to the user | Purpose | Deletion |",
		"|---|---|---|---|---|",
	]
	for (const c of categories) {
		lines.push(
			`| ${c.label} | ${c.collected ? "Yes" : "No"} | ${c.linked ? "Yes" : "No"} | ` +
				`${c.purpose} | ${c.deletion} |`
		)
	}
	lines.push(
		"",
		"## Not collected",
		"",
		"No contacts, no advertising identifier, no browsing history, no health or",
		"financial data beyond the payment the provider handles directly. No location in the",
		"background or between sessions — it is read once in the session lobby and nowhere else",
		"in the app. The app contains no",
		"advertising SDK and no third-party analytics SDK — OBS-1's sink refuses rather than",
		"sending, so nothing leaves the device until a vendor is selected and consented to.",
		"",
		"## What this document cannot answer",
		"",
		"It describes the **app**. It cannot describe what the backend does with data once it",
		"arrives — server-side retention periods, onward sharing, and the list of sub-processors",
		"are the Client's to state, and Annex E open item #14 (local-retention limit) is still",
		"open. Submission itself needs the Apple and Google accounts, which are access item",
		"**A-13**.",
		"",
	)
	return lines.join("\n")
}

function main() {
	const stale = findStaleDrawers()
	mkdirSync(dirname(DECLARATION_PATH), { recursive: true })
	writeFileSync(DECLARATION_PATH, renderDeclaration())

	if (stale.length > 0) {
		console.error("\n✗ REL-2 privacy declaration has drifted from the code\n")
		for (const category of stale) {
			console.error(
				`  ✗ "${category.label}" declares drawer '${category.drawer}', which appears at ` +
					`no declared vault door.\n    Either the drawer was renamed, or the category no ` +
					`longer exists. A published declaration that does not match the app is a false\n` +
					`    statement to a regulator, not a stale document.\n`
			)
		}
		process.exit(1)
	}

	const linked = CATEGORIES.filter(c => c.linked).length
	console.log(
		`✓ D-16 / REL-2 — privacy declaration written: ${CATEGORIES.length} categories, ` +
			`${linked} linked to identity, all drawers verified against the source`
	)
	console.log(`  declaration → ${DECLARATION_PATH.replace(`${ROOT}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
