#!/usr/bin/env node
/**
 * check-governance.mjs — assert the GOV-1 governance state the TOR requires.
 *
 * Usage:
 *   node scripts/governance/check-governance.mjs
 *
 * The M0 obligations are all of the "maintained from M0 onward" kind: one RTM row per requirement with no
 * orphans (Annex C), every Annex E open item logged with an owner and a needed-by date (TICKETS §2 rule 5),
 * a risk register carrying the Sec. 10.5 mandated minimum, and the TS-02 platform floors actually shipped.
 * Reviewing that by eye at each of eight milestones is how it rots, so it is asserted here instead.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { buildRtm } from "./build-rtm.mjs"
import { GOVERNANCE_DIR, REPO_ROOT, parseMarkdownTable, parseTicketRegister } from "./lib/tor.mjs"

/** Annex E runs #1..#25; every one must be logged. */
const ANNEX_E_ITEM_COUNT = 25

/**
 * Where test case IDs cited by the RTM must resolve to a real test. Every ticket that owns RTM rows
 * adds its suite here — a citation that resolves to nothing is a decorative trace, which is exactly
 * what Annex C's evidence column exists to prevent.
 */
const TEST_SOURCES = [
	"scripts/governance/governance.test.mjs",
	"scripts/mobile/mobile-gates.test.mjs",
	"apps/mobile/test/core/config/app_config_test.dart",
]

/** TOR Sec. 10.5 names these explicitly as the risk register's mandatory minimum. */
const MANDATED_RISKS = [
	{ label: "Backend gap — bearer tokens (Sec. 3.5)", pattern: /bearer[- ]token/i },
	{ label: "Backend gap — mobile MFA (Sec. 3.5)", pattern: /\bMFA\b/i },
	{ label: "Backend gap — push infrastructure (Sec. 3.5)", pattern: /push notification/i },
	{ label: "Backend gap — native KYC SDK invocation (Sec. 3.5)", pattern: /native \(non-web\) KYC|native KYC/i },
	{ label: "Third-party SDK accessibility limits (KYC/liveness, FR-ON-09)", pattern: /FR-ON-09/ },
	{ label: "Pending signing-service determination (open item #24)", pattern: /open item #24|Annex E #24/i },
	{ label: "App-store review outcomes", pattern: /app-store review|store review/i },
	{ label: "Device fragmentation on low-tier Android", pattern: /device fragmentation/i },
	{ label: "Senior-user testing outcomes requiring redesign", pattern: /senior-user testing outcomes/i },
]

const TS_DECISIONS = [
	["TS-01", "decisions/TS-01-flutter-single-codebase.md"],
	["TS-02", "decisions/TS-02-platform-targets.md"],
	["TS-03", "decisions/TS-03-device-matrix.md"],
	["TS-04", "decisions/TS-04-orientation-policy.md"],
	["TS-05", "decisions/TS-05-api-v1-only.md"],
]

/** TS-02 fixes these floors; the shipped build config must match, not merely claim to. */
const PLATFORM_FLOORS = [
	{
		label: "Android minSdk = 26 (Android 8.0)",
		file: "apps/mobile/android/app/build.gradle.kts",
		// Must be the literal 26, not `flutter.minSdkVersion` — that default is 24.
		pattern: /^\s*minSdk\s*=\s*26\b/m,
		remedy: "set `minSdk = 26` explicitly; the Flutter default (flutter.minSdkVersion) is 24",
	},
	{
		label: "iOS deployment target = 15.0",
		file: "apps/mobile/ios/Podfile",
		pattern: /^platform :ios, ['"]15\.0['"]/m,
		remedy: "set `platform :ios, '15.0'` in the Podfile",
	},
]

export class Report {
	constructor() {
		this.failures = []
		this.checks = 0
	}

	assert(condition, message, detail) {
		this.checks++
		if (!condition) this.failures.push({ message, detail })
	}

	read(relativePath) {
		try {
			return readFileSync(join(GOVERNANCE_DIR, relativePath), "utf8")
		} catch {
			return null
		}
	}
}

export function checkRtm(report) {
	const rtm = buildRtm()

	report.assert(
		rtm.unresolvedOrphans.length === 0,
		`Annex C violation: ${rtm.unresolvedOrphans.length} requirement(s) have no owning ticket`,
		rtm.unresolvedOrphans.join(", ")
	)
	report.assert(
		rtm.unresolvedMultiClaim.length === 0,
		`Annex C violation: ${rtm.unresolvedMultiClaim.length} requirement(s) are claimed by several tickets ` +
			"with no resolution in rtm-ownership.json",
		rtm.unresolvedMultiClaim.map(e => `${e.id} → ${e.claims.join(", ")}`).join("; ")
	)
	report.assert(
		rtm.contradictions.length === 0,
		"rtm-ownership.json contradicts the owner-vs-consumer table in TICKETS §4.1",
		rtm.contradictions.map(c => `${c.id}: ${c.resolved} vs required ${c.required}`).join("; ")
	)
	report.assert(
		rtm.staleResolutions.length === 0,
		"rtm-ownership.json holds resolutions for requirements that are no longer contested",
		rtm.staleResolutions.join(", ")
	)

	const committed = report.read("D-20-rtm.md")
	report.assert(committed === rtm.markdown, "D-20-rtm.md is stale — run `pnpm gov:rtm`")

	// Every ticket in Annex F must own something; a ticket owning nothing has no acceptance evidence.
	const owners = new Set(rtm.rows.flatMap(row => row.owner))
	const ownerless = [...parseTicketRegister().keys()].filter(ticket => !owners.has(ticket))
	report.assert(
		ownerless.length === 0,
		`${ownerless.length} Annex F ticket(s) own no RTM row`,
		ownerless.join(", ")
	)

	return rtm
}

export function checkOpenItems(report) {
	const text = report.read("open-items.md")
	if (text === null) {
		report.assert(false, "open-items.md is missing")
		return
	}

	const rows = parseMarkdownTable(text, "## Register")
	const logged = new Map(rows.map(row => [row["#"], row]))

	for (let item = 1; item <= ANNEX_E_ITEM_COUNT; item++) {
		const row = logged.get(String(item))
		report.assert(row !== undefined, `Annex E open item #${item} is not logged in open-items.md`)
		if (!row) continue
		report.assert(
			Boolean(row["Owner"]) && row["Owner"] !== "—",
			`Annex E open item #${item} has no owner (TICKETS §2 rule 5)`
		)
		report.assert(
			Boolean(row["Needed by"]) && row["Needed by"] !== "—",
			`Annex E open item #${item} has no needed-by date (TICKETS §2 rule 5)`
		)
	}

	// #24 hard-blocks SGN-1. It may never be silently marked confirmed without written evidence.
	const item24 = logged.get("24")
	if (item24 && /confirmed/i.test(item24["Status"] ?? "")) {
		report.assert(
			Boolean(item24["Evidence"]) && item24["Evidence"] !== "—",
			"Open item #24 is marked Confirmed but carries no written evidence reference " +
				"(FR-SGN-01 requires the Client's written confirmation)"
		)
	}
}

export function checkRiskRegister(report) {
	const text = report.read("risk-register.md")
	if (text === null) {
		report.assert(false, "risk-register.md is missing")
		return
	}

	for (const risk of MANDATED_RISKS) {
		report.assert(
			risk.pattern.test(text),
			`Risk register is missing a TOR Sec. 10.5 mandated entry: ${risk.label}`
		)
	}

	// Sec. 3.5 is categorical: gaps are coordinated, never substituted client-side.
	report.assert(
		/no insecure client-side substitutes?|insecure client-side substitute/i.test(text),
		"Risk register does not record the TOR Sec. 3.5 prohibition on insecure client-side substitutes"
	)
}

/**
 * Standard DoD item 13: a row that has started carries an implementation ref, a test case ID and an
 * evidence link — and the cited test case must actually exist, or the trace is decorative.
 */
export function checkRtmEvidence(report, rtm, testSource) {
	const rows = parseMarkdownTable(report.read("D-20-rtm.md") ?? "## Matrix\n", "## Matrix")
	for (const row of rows.filter(candidate => candidate["Status"] !== "Not started")) {
		for (const column of ["Implementation Ref", "Test Case ID", "Evidence"]) {
			report.assert(
				row[column] && row[column] !== "—",
				`RTM ${row["Req ID"]} is "${row["Status"]}" but has no ${column} (Standard DoD item 13)`
			)
		}
		// Identifiers are extracted rather than split on a delimiter, so that a range
		// ("TC-REL-1-04..TC-REL-1-08") is checked at both ends instead of being read as one
		// nonexistent identifier.
		for (const id of (row["Test Case ID"] ?? "").match(/TC-[A-Z0-9-]+\d/g) ?? []) {
			report.assert(
				testSource.includes(id),
				`RTM ${row["Req ID"]} cites test case ${id}, which exists in no test suite`
			)
		}
	}
	report.assert(rows.length === rtm.rows.length, "RTM row count disagrees with the generated matrix")
}

export function checkChangeRequests(report, rtm) {
	const text = report.read("change-request-log.md")
	if (text === null) {
		report.assert(false, "change-request-log.md is missing")
		return
	}

	const provisional = rtm.rows.filter(row => row.status === "GOV-1-PROPOSED")
	if (provisional.length === 0) return

	const rows = parseMarkdownTable(text, "## Log")
	const open = rows.filter(row => /Draft|Submitted/i.test(row["Status"] ?? ""))
	report.assert(
		open.length > 0,
		`${provisional.length} RTM row(s) are marked Provisional but no Change Request is open to settle ` +
			"them (TOR Sec. 10.4 — ownership changes are a written CR)"
	)
}

export function checkWrittenNotes(report) {
	const text = report.read("written-notes.md")
	report.assert(text !== null, "written-notes.md (DES-04 register) is missing")
	if (text === null) return
	report.assert(
		parseMarkdownTable(text, "## Notes").length > 0,
		"written-notes.md has no notes table"
	)
}

export function checkDecisionRecords(report) {
	for (const [id, path] of TS_DECISIONS) {
		const text = report.read(path)
		report.assert(text !== null, `Decision record for ${id} is missing (${path})`)
		if (text === null) continue
		report.assert(
			/\*\*Status:\*\*/.test(text),
			`Decision record ${id} does not state a Status (Accepted / Proposed / Blocked)`
		)
	}
}

export function checkPlatformFloors(report) {
	for (const floor of PLATFORM_FLOORS) {
		let text
		try {
			text = readFileSync(join(REPO_ROOT, floor.file), "utf8")
		} catch {
			report.assert(false, `TS-02: cannot read ${floor.file}`)
			continue
		}
		report.assert(
			floor.pattern.test(text),
			`TS-02 platform floor not met in ${floor.file}: ${floor.label}`,
			floor.remedy
		)
	}
}

/** Run every governance check and return the report, so tests can assert on it without a process exit. */
export function runAllChecks(report = new Report()) {
	const rtm = checkRtm(report)
	checkRtmEvidence(
		report,
		rtm,
		TEST_SOURCES.map(source => readFileSync(join(REPO_ROOT, source), "utf8")).join("\n")
	)
	checkOpenItems(report)
	checkRiskRegister(report)
	checkChangeRequests(report, rtm)
	checkWrittenNotes(report)
	checkDecisionRecords(report)
	checkPlatformFloors(report)
	return { report, rtm }
}

function main() {
	const { report, rtm } = runAllChecks()

	if (report.failures.length > 0) {
		console.error(`\n✗ Governance check failed — ${report.failures.length} of ${report.checks} assertions\n`)
		for (const failure of report.failures) {
			console.error(`  ✗ ${failure.message}`)
			if (failure.detail) console.error(`      ${failure.detail}`)
		}
		console.error("")
		process.exit(1)
	}

	const provisional = rtm.rows.filter(row => row.status === "GOV-1-PROPOSED").length
	console.log(`\n✓ Governance check passed — ${report.checks} assertions\n`)
	console.log(`  RTM             ${rtm.rows.length} rows · 0 orphans · ${provisional} provisional (CR-001, CR-002)`)
	console.log(`  Open items      ${ANNEX_E_ITEM_COUNT}/${ANNEX_E_ITEM_COUNT} logged with owner and needed-by date`)
	console.log(`  Risk register   ${MANDATED_RISKS.length}/${MANDATED_RISKS.length} Sec. 10.5 mandated entries present`)
	console.log(`  Decisions       ${TS_DECISIONS.length}/${TS_DECISIONS.length} TS records issued`)
	console.log(`  Platform floors iOS 15.0 · Android API 26 (TS-02)\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}

export { MANDATED_RISKS, ANNEX_E_ITEM_COUNT, TS_DECISIONS, PLATFORM_FLOORS, TEST_SOURCES }
