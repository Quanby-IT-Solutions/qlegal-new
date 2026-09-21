/**
 * Tests for the GOV-1 governance tooling.
 *
 * Run: pnpm gov:test   (node:test — no test-framework dependency at the repo root)
 *
 * Two kinds of test here. The parser tests pin the notations the TOR actually uses, because a silent
 * mis-parse would drop a requirement out of the RTM without anything failing. The invariant tests assert
 * the Annex C / Sec. 10.5 obligations directly against the committed documents.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"

import { buildRtm, resolveOwnership } from "./build-rtm.mjs"
import {
	ANNEX_E_ITEM_COUNT,
	MANDATED_RISKS,
	Report,
	TS_DECISIONS,
	checkChangeRequests,
	checkDecisionRecords,
	checkOpenItems,
	checkPlatformFloors,
	checkRiskRegister,
	checkWrittenNotes,
	runAllChecks,
} from "./check-governance.mjs"
import {
	GOVERNANCE_DIR,
	classifyId,
	expandClaimList,
	parseMarkdownTable,
	parseOwnerConsumerTable,
	parseRequirements,
	parseTicketRegister,
} from "./lib/tor.mjs"

const governanceDoc = name => readFileSync(join(GOVERNANCE_DIR, name), "utf8")

describe("expandClaimList — Annex F shorthand", () => {
	it("expands a tail-only range", () => {
		assert.deepEqual(expandClaimList("TS-01..05"), ["TS-01", "TS-02", "TS-03", "TS-04", "TS-05"])
	})

	it("expands a fully qualified range", () => {
		assert.deepEqual(expandClaimList("D-17..D-21"), ["D-17", "D-18", "D-19", "D-20", "D-21"])
	})

	it("expands slash continuation", () => {
		assert.deepEqual(expandClaimList("NFR-LOC-03/04"), ["NFR-LOC-03", "NFR-LOC-04"])
	})

	it("expands bare numeric continuation of the preceding prefix", () => {
		assert.deepEqual(expandClaimList("FR-AU-01, 04, 05, 06, 08"), [
			"FR-AU-01",
			"FR-AU-04",
			"FR-AU-05",
			"FR-AU-06",
			"FR-AU-08",
		])
	})

	it("handles multi-segment prefixes", () => {
		assert.deepEqual(expandClaimList("FR-ON-RES-01..05"), [
			"FR-ON-RES-01",
			"FR-ON-RES-02",
			"FR-ON-RES-03",
			"FR-ON-RES-04",
			"FR-ON-RES-05",
		])
	})

	it("ignores markdown emphasis and parenthetical qualifiers", () => {
		assert.deepEqual(expandClaimList("**FR-SGN-01..06**; open item #24"), [
			"FR-SGN-01",
			"FR-SGN-02",
			"FR-SGN-03",
			"FR-SGN-04",
			"FR-SGN-05",
			"FR-SGN-06",
		])
		assert.deepEqual(expandClaimList("SEC-13 (first pass)"), ["SEC-13"])
	})

	it("does not read section cross-references as requirement IDs", () => {
		// "Sec. 10.4, 10.5" must not yield TS-10 by bare-number continuation.
		assert.deepEqual(expandClaimList("D-01, D-02; TS-01..05; Sec. 10.4, 10.5; Annex C initialisation"), [
			"D-01",
			"D-02",
			"TS-01",
			"TS-02",
			"TS-03",
			"TS-04",
			"TS-05",
		])
		assert.deepEqual(expandClaimList("FR-NAV-01..07; Annex A-2"), [
			"FR-NAV-01",
			"FR-NAV-02",
			"FR-NAV-03",
			"FR-NAV-04",
			"FR-NAV-05",
			"FR-NAV-06",
			"FR-NAV-07",
		])
	})

	it("de-duplicates", () => {
		assert.deepEqual(expandClaimList("SF-23; SF-23"), ["SF-23"])
	})
})

describe("classifyId", () => {
	it("separates the strict Annex C requirement set from the other traced classes", () => {
		assert.equal(classifyId("FR-ON-01").class, "Requirement")
		assert.equal(classifyId("FR-ON-RES-05").class, "Requirement")
		assert.equal(classifyId("NFR-OFF-04").class, "Requirement")
		assert.equal(classifyId("AC-A-13").class, "Acceptance criterion")
		assert.equal(classifyId("OBJ-03").class, "Objective")
		assert.equal(classifyId("D-09").class, "Deliverable")
		assert.equal(classifyId("INT-06").class, "Integration")
	})

	it("rejects things that merely look like IDs", () => {
		assert.equal(classifyId("GOV-1"), null)
		assert.equal(classifyId("M-01"), null)
	})
})

describe("parseRequirements — TOR inventory", () => {
	const requirements = parseRequirements()

	it("finds every requirement family at its documented size", () => {
		// Match the prefix exactly, so FR-ON-RES-01 is not counted as an FR-ON.
		const count = prefix =>
			[...requirements.keys()].filter(id => new RegExp(`^${prefix}-\\d+$`).test(id)).length

		assert.equal(count("FR-GEN"), 11)
		assert.equal(count("FR-ON"), 10, "FR-ON-01..10 are section headings, not table rows")
		assert.equal(count("FR-ON-RES"), 5)
		assert.equal(count("SF"), 40)
		assert.equal(count("SEC"), 16)
		assert.equal(count("DES"), 36)
		assert.equal(count("PERF"), 11)
		assert.equal(count("TS"), 8)
		assert.equal(count("D"), 21)
	})

	it("captures a summary and a TOR section for every requirement", () => {
		for (const requirement of requirements.values()) {
			assert.ok(requirement.summary.length > 0, `${requirement.id} has no summary`)
			assert.ok(requirement.section.length > 0, `${requirement.id} has no section`)
		}
	})

	it("keeps summaries free of pipes so RTM cells survive the carry-forward round trip", () => {
		for (const requirement of requirements.values()) {
			assert.ok(!requirement.summary.includes("|"), `${requirement.id} summary contains a pipe`)
		}
	})

	it("excludes Annex F, which restates ownership rather than defining requirements", () => {
		// Annex F.2 names GOV-1 etc.; those are ticket keys and must never enter the inventory.
		assert.equal(requirements.has("GOV-1"), false)
	})
})

describe("parseTicketRegister — Annex F.2", () => {
	const register = parseTicketRegister()

	it("finds all 50 tickets", () => {
		assert.equal(register.size, 50)
	})

	it("expands each ticket's claimed requirements", () => {
		assert.deepEqual(register.get("CLO-1").claims, [
			"D-17",
			"D-18",
			"D-19",
			"D-20",
			"D-21",
			"OBJ-07",
		])
	})
})

describe("parseOwnerConsumerTable — TICKETS §4.1", () => {
	const table = parseOwnerConsumerTable()

	it("expands the FR-DEL-01..05 range in the ID column", () => {
		for (const id of ["FR-DEL-01", "FR-DEL-02", "FR-DEL-03", "FR-DEL-04", "FR-DEL-05"]) {
			assert.ok(table.has(id), `${id} missing from the §4.1 table`)
			assert.deepEqual(table.get(id).owners, ["DEL-1"])
		}
	})

	it("preserves the deliberate two-owner split on FR-GEN-11", () => {
		assert.deepEqual(table.get("FR-GEN-11").owners, ["FND-1", "FND-6"])
	})
})

describe("parseMarkdownTable", () => {
	it("splits on unescaped pipes only", () => {
		const text = "## T\n\n| A | B |\n|---|---|\n| one \\| two | three |\n"
		assert.deepEqual(parseMarkdownTable(text, "## T"), [{ A: "one | two", B: "three" }])
	})

	it("throws on a missing anchor rather than returning nothing", () => {
		assert.throws(() => parseMarkdownTable("# x", "## Nope"), /Section not found/)
	})
})

describe("resolveOwnership", () => {
	const base = {
		requirements: new Map([
			["SF-01", { id: "SF-01", section: "5.1.1", summary: "s", class: "Requirement" }],
		]),
		ownerConsumer: new Map(),
		ownership: { multiClaim: {}, orphans: {} },
	}

	it("assigns a sole claimant without needing a resolution", () => {
		const result = resolveOwnership({
			...base,
			register: new Map([["FND-1", { claims: ["SF-01"] }]]),
		})
		assert.deepEqual(result.rows[0].owner, ["FND-1"])
		assert.equal(result.rows[0].status, "ANNEX-F")
		assert.equal(result.unresolvedOrphans.length, 0)
	})

	it("reports an unclaimed requirement as an orphan instead of guessing", () => {
		const result = resolveOwnership({ ...base, register: new Map() })
		assert.deepEqual(result.unresolvedOrphans, ["SF-01"])
		assert.equal(result.rows.length, 0)
	})

	it("reports an unresolved multi-claim instead of picking one", () => {
		const result = resolveOwnership({
			...base,
			register: new Map([
				["FND-1", { claims: ["SF-01"] }],
				["NAV-1", { claims: ["SF-01"] }],
			]),
		})
		assert.deepEqual(result.unresolvedMultiClaim, [{ id: "SF-01", claims: ["FND-1", "NAV-1"] }])
	})

	it("records non-owning claimants as consumers", () => {
		const result = resolveOwnership({
			...base,
			register: new Map([
				["FND-1", { claims: ["SF-01"] }],
				["NAV-1", { claims: ["SF-01"] }],
			]),
			ownership: {
				multiClaim: { "SF-01": { owner: ["FND-1"], status: "ANNEX-F", basis: "b" } },
				orphans: {},
			},
		})
		assert.deepEqual(result.rows[0].owner, ["FND-1"])
		assert.deepEqual(result.rows[0].consumers, ["NAV-1"])
	})

	it("flags a resolution that contradicts TICKETS §4.1", () => {
		const result = resolveOwnership({
			...base,
			register: new Map([
				["FND-1", { claims: ["SF-01"] }],
				["NAV-1", { claims: ["SF-01"] }],
			]),
			ownerConsumer: new Map([["SF-01", { owners: ["NAV-1"], consumers: ["FND-1"] }]]),
			ownership: {
				multiClaim: { "SF-01": { owner: ["FND-1"], status: "ANNEX-F", basis: "b" } },
				orphans: {},
			},
		})
		assert.deepEqual(result.contradictions, [
			{ id: "SF-01", resolved: ["FND-1"], required: ["NAV-1"] },
		])
	})

	it("flags a resolution that is no longer needed", () => {
		const result = resolveOwnership({
			...base,
			register: new Map([["FND-1", { claims: ["SF-01"] }]]),
			ownership: {
				multiClaim: { "SF-01": { owner: ["FND-1"], status: "ANNEX-F", basis: "b" } },
				orphans: {},
			},
		})
		assert.deepEqual(result.staleResolutions, ["SF-01"])
	})
})

describe("TC-GOV-1-08 — Annex C invariants: the committed RTM", () => {
	const rtm = buildRtm()

	it("has no orphan rows (Annex C; TICKETS §2 rule 7)", () => {
		assert.deepEqual(rtm.unresolvedOrphans, [])
	})

	it("resolves every multi-claimed requirement to one owner", () => {
		assert.deepEqual(rtm.unresolvedMultiClaim, [])
	})

	it("never contradicts TICKETS §4.1, and carries no stale resolution", () => {
		assert.deepEqual(rtm.contradictions, [])
		assert.deepEqual(rtm.staleResolutions, [])
	})

	it("gives every Annex F ticket at least one owned row", () => {
		const owners = new Set(rtm.rows.flatMap(row => row.owner))
		const ownerless = [...parseTicketRegister().keys()].filter(ticket => !owners.has(ticket))
		assert.deepEqual(ownerless, [])
	})

	it("is committed up to date", () => {
		assert.equal(governanceDoc("D-20-rtm.md"), rtm.markdown, "run `pnpm gov:rtm`")
	})

	it("keeps every provisional row backed by an open Change Request", () => {
		const provisional = rtm.rows.filter(row => row.status === "GOV-1-PROPOSED")
		assert.ok(provisional.length > 0, "expected the CR-001/CR-002 rows to still be provisional")
		const open = parseMarkdownTable(governanceDoc("change-request-log.md"), "## Log").filter(row =>
			/Draft|Submitted/i.test(row["Status"])
		)
		assert.ok(open.length > 0, "provisional rows with no open CR")
	})
})

describe("TC-GOV-1-07 — Annex E invariants: the open items register", () => {
	const rows = parseMarkdownTable(governanceDoc("open-items.md"), "## Register")

	it("logs all 25 Annex E items with an owner and a needed-by date", () => {
		assert.equal(rows.length, ANNEX_E_ITEM_COUNT)
		for (let item = 1; item <= ANNEX_E_ITEM_COUNT; item++) {
			const row = rows.find(candidate => candidate["#"] === String(item))
			assert.ok(row, `open item #${item} is not logged`)
			assert.notEqual(row["Owner"], "—", `open item #${item} has no owner`)
			assert.notEqual(row["Needed by"], "—", `open item #${item} has no needed-by date`)
		}
	})

	it("keeps #24 open — SGN-1 may not proceed on an assumed answer (FR-SGN-01)", () => {
		const item24 = rows.find(row => row["#"] === "24")
		assert.match(item24["Status"], /Open/i)
		assert.match(item24["Blocks"], /SGN-1/)
	})
})

describe("TC-GOV-1-06 — Sec. 10.5 invariants: the risk register", () => {
	const text = governanceDoc("risk-register.md")

	for (const risk of MANDATED_RISKS) {
		it(`tracks: ${risk.label}`, () => {
			assert.match(text, risk.pattern)
		})
	}

	it("records the Sec. 3.5 prohibition on insecure client-side substitutes", () => {
		assert.match(text, /insecure client-side substitute/i)
	})
})

describe("TC-GOV-1-03 — TS decision records issued (TS-01, TS-03, TS-05)", () => {
	for (const [id, path] of TS_DECISIONS) {
		it(`${id} exists and states a status`, () => {
			assert.match(governanceDoc(path), /\*\*Status:\*\*/)
		})
	}

	it("does not claim a device matrix while open item #4 is unconfirmed", () => {
		assert.match(governanceDoc("decisions/TS-03-device-matrix.md"), /Blocked/)
	})

	it("does not treat the orientation lock as decided before Client approval", () => {
		assert.match(governanceDoc("decisions/TS-04-orientation-policy.md"), /Proposed/)
	})
})

describe("TC-GOV-1-11 — check-governance end to end", () => {
	it("passes with no failures", () => {
		const { report } = runAllChecks()
		assert.deepEqual(
			report.failures.map(failure => failure.message),
			[]
		)
		assert.ok(report.checks > 100, `expected a substantial assertion count, got ${report.checks}`)
	})
})

describe("TC-GOV-1-05 — check-governance failure branches", () => {
	/** A Report whose document reads are stubbed, so the failure paths are exercised for real. */
	const stubbed = documents => {
		const report = new Report()
		report.read = name => documents[name] ?? null
		return report
	}

	it("fails when open-items.md is missing entirely", () => {
		const report = stubbed({})
		checkOpenItems(report)
		assert.match(report.failures[0].message, /open-items\.md is missing/)
	})

	it("fails when an Annex E item is absent, unowned, or has no needed-by date", () => {
		const report = stubbed({
			"open-items.md":
				"## Register\n\n| # | Owner | Needed by | Status | Evidence |\n|---|---|---|---|---|\n" +
				"| 1 | — | — | Open | — |\n",
		})
		checkOpenItems(report)
		const messages = report.failures.map(failure => failure.message)
		assert.ok(messages.some(m => /#1 has no owner/.test(m)))
		assert.ok(messages.some(m => /#1 has no needed-by date/.test(m)))
		assert.ok(messages.some(m => /#25 is not logged/.test(m)))
	})

	it("fails when open item #24 is marked Confirmed with no written evidence", () => {
		const rows = Array.from(
			{ length: ANNEX_E_ITEM_COUNT },
			(_, index) => `| ${index + 1} | Client | M1 | Open | — |`
		)
		rows[23] = "| 24 | Client | M1 | Confirmed | — |"
		const report = stubbed({
			"open-items.md": `## Register\n\n| # | Owner | Needed by | Status | Evidence |\n|---|---|---|---|---|\n${rows.join("\n")}\n`,
		})
		checkOpenItems(report)
		assert.match(
			report.failures.at(-1).message,
			/#24 is marked Confirmed but carries no written evidence/
		)
	})

	it("fails when the risk register drops a Sec. 10.5 mandated entry", () => {
		const report = stubbed({ "risk-register.md": "nothing relevant here" })
		checkRiskRegister(report)
		assert.equal(report.failures.length, MANDATED_RISKS.length + 1)
	})

	it("fails when provisional RTM rows have no open Change Request", () => {
		const report = stubbed({
			"change-request-log.md":
				"## Log\n\n| CR | Status |\n|---|---|\n| CR-001 | Approved |\n",
		})
		checkChangeRequests(report, { rows: [{ status: "GOV-1-PROPOSED" }] })
		assert.match(report.failures[0].message, /no Change Request is open/)
	})

	it("passes the Change Request check when nothing is provisional", () => {
		const report = stubbed({ "change-request-log.md": "## Log\n\n| CR | Status |\n|---|---|\n" })
		checkChangeRequests(report, { rows: [] })
		assert.deepEqual(report.failures, [])
	})

	it("fails when the DES-04 written-notes register is missing", () => {
		const report = stubbed({})
		checkWrittenNotes(report)
		assert.match(report.failures[0].message, /written-notes\.md .* is missing/)
	})

	it("fails when a TS decision record states no status", () => {
		const report = stubbed(Object.fromEntries(TS_DECISIONS.map(([, path]) => [path, "# no status"])))
		checkDecisionRecords(report)
		assert.equal(report.failures.length, TS_DECISIONS.length)
		assert.match(report.failures[0].message, /does not state a Status/)
	})

	it("passes the TS-02 platform-floor check against the real build config", () => {
		const report = new Report()
		checkPlatformFloors(report)
		assert.deepEqual(report.failures, [], "apps/mobile must ship iOS 15.0 / Android API 26")
	})
})

/**
 * Deliverable-content tests.
 *
 * GOV-1's first two acceptance criteria enumerate exactly what D-01 and D-02 must contain. Asserting
 * those contents here turns "the document covers it" from a reviewer's opinion into a test result, and
 * gives each criterion a Test Case ID the RTM can cite (Standard DoD item 13).
 */
describe("TC-GOV-1-01 — D-01 Inception Report contents (criterion 1)", () => {
	const doc = governanceDoc("D-01-inception-report.md")
	// Prose wraps across lines, and inside blockquotes across "> " prefixes too. Flatten for
	// sentence-level assertions so a reflow never fails a test that is really about content.
	const prose = doc.replace(/\n>?[ \t]*/g, " ")

	it("maps the work plan to every milestone M0–M7", () => {
		for (const milestone of ["M0", "M1", "M2", "M3", "M4", "M5", "M6", "M7"]) {
			assert.match(doc, new RegExp(`\\*\\*${milestone} —`), `${milestone} is not in the work plan`)
		}
	})

	it("maps the work plan to the four waves in TICKETS §2", () => {
		for (const wave of ["Wave 1", "Wave 2", "Wave 3", "Wave 4"]) {
			assert.match(doc, new RegExp(`\\*\\*${wave}`), `${wave} is not mapped`)
		}
	})

	it("carries the six roles Sec. 10.2.2 mandates", () => {
		for (const role of [
			"Project Manager",
			"Technical Lead",
			"Mobile Engineer 1",
			"Mobile Engineer 2",
			"UI/UX Designer",
			"QA Engineer",
		]) {
			assert.ok(doc.includes(role), `roster is missing: ${role}`)
		}
		assert.match(doc, /accessibility-testing experience/, "QA Engineer a11y qualifier missing")
	})

	it("states environment and access requirements, and a communication plan", () => {
		assert.match(doc, /## 3\. Environment and access requirements/)
		assert.match(doc, /## 4\. Communication plan/)
		assert.match(doc, /two \(2\) working days/, "2-working-day escalation is not stated")
		assert.match(doc, /[Ww]eekly written progress report/)
	})

	it("explicitly tracks the four Sec. 3.5 backend gaps and open item #24", () => {
		for (const [label, pattern] of [
			["bearer tokens", /R-01/],
			["mobile MFA", /R-02/],
			["push infrastructure", /R-03/],
			["native KYC SDK", /R-04/],
			["open item #24", /R-05/],
		]) {
			assert.match(doc, pattern, `D-01 does not reference the risk entry for ${label}`)
		}
	})

	it("does not substitute an assumed timeline for open item #19", () => {
		assert.match(prose, /relative to contract commencement/)
	})
})

describe("TC-GOV-1-02 — D-02 Architecture Document contents (criterion 2)", () => {
	const doc = governanceDoc("D-02-technical-architecture.md")

	it("fixes all six elements TOR D-02 requires", () => {
		const required = [
			[/## 2\. App architecture \(TS-01\)/, "app architecture (TS-01)"],
			[/## 3\. State management/, "state management"],
			[/## 4\. Navigation model/, "navigation model"],
			[/## 5\. API integration approach \(TS-05/, "/api/v1-only integration (TS-05)"],
			[/## 6\. Offline strategy/, "offline strategy"],
			[/## 7\. Security design/, "security design"],
		]
		for (const [pattern, label] of required) {
			assert.match(doc, pattern, `D-02 does not fix: ${label}`)
		}
	})

	it("names the ticket that implements each shared capability", () => {
		assert.match(doc, /Implemented by \*\*NAV-1\*\*/, "navigation model is not attributed to NAV-1")
		assert.match(doc, /\*\*Owned by FND-6\*\*/, "offline strategy is not attributed to FND-6")
		assert.match(doc, /HRD-1 at M2 and HRD-2 at final/, "security audit is not attributed to HRD")
	})

	it("prohibits dev-only endpoints rather than merely preferring /api/v1", () => {
		assert.match(doc, /prohibition on dev-only routes/, "D-02 does not carry the TS-05 prohibition")
		// D-02 delegates the endpoint list to TS-05, so assert it there rather than duplicating it.
		const ts05 = governanceDoc("decisions/TS-05-api-v1-only.md")
		assert.match(ts05, /spec\.json/, "the dev-only OpenAPI route is not named")
		assert.match(ts05, /prohibited/i)
	})
})

describe("TC-GOV-1-04 — TS-02 platform targets (criterion 3)", () => {
	it("states iOS 15.0 and Android 8.0 / API 26 as the minimums", () => {
		const doc = governanceDoc("decisions/TS-02-platform-targets.md")
		assert.match(doc, /\*\*15\.0\*\*/)
		assert.match(doc, /\*\*8\.0 — API 26\*\*/)
		assert.match(doc, /store .*requirements at each release/i)
	})

	it("carries the video-session rotation requirement into VID-2 (TS-04)", () => {
		const doc = governanceDoc("decisions/TS-04-orientation-policy.md")
		assert.match(doc, /VID-2/, "TS-04 does not carry the rotation requirement into VID-2")
		assert.match(doc, /rotation mid-session/i)
	})
})

describe("TC-GOV-1-13 — RTM evidence discipline (Standard DoD item 13)", () => {
	it("requires an implementation ref and evidence on every row that has started", () => {
		const rows = parseMarkdownTable(governanceDoc("D-20-rtm.md"), "## Matrix")
		const started = rows.filter(row => row["Status"] !== "Not started")
		assert.ok(started.length > 0, "expected GOV-1's own rows to be populated")
		for (const row of started) {
			assert.notEqual(
				row["Implementation Ref"],
				"—",
				`${row["Req ID"]} is ${row["Status"]} but has no implementation ref`
			)
			assert.notEqual(
				row["Evidence"],
				"—",
				`${row["Req ID"]} is ${row["Status"]} but has no evidence link`
			)
			assert.notEqual(
				row["Test Case ID"],
				"—",
				`${row["Req ID"]} is ${row["Status"]} but has no test case ID`
			)
		}
	})
})

describe("TC-GOV-1-09 — DES-03 / Sec. 10.4 change control", () => {
	const doc = governanceDoc("change-request-log.md")
	const prose = doc.replace(/\n>?[ \t]*/g, " ")

	it("states that the log is presented at every milestone review", () => {
		assert.match(prose, /\*\*Presented:\*\*[^·]*every milestone review/i)
	})

	it("requires each CR to state scope, schedule, cost, risk, accessibility and legal impact", () => {
		for (const facet of ["scope", "schedule", "cost", "risk", "accessibility", "legal"]) {
			assert.match(prose, new RegExp(facet, "i"), `CR log does not require ${facet} impact`)
		}
	})

	it("records that no change is effective until approved in writing", () => {
		assert.match(prose, /not effective until approved in writing|No change is effective until approved/i)
		assert.match(prose, /Until a CR is `Approved`, the pre-change requirement governs/)
	})

	it("gives every open CR an impact statement covering accessibility and legal", () => {
		for (const cr of ["CR-001", "CR-002"]) {
			const section = doc.split(`## ${cr}`)[1]
			assert.ok(section, `${cr} has no detail section`)
			assert.match(section, /\*Accessibility:\*/, `${cr} states no accessibility impact`)
			assert.match(section, /\*Legal:\*/, `${cr} states no legal impact`)
		}
	})
})

describe("TC-GOV-1-10 — DES-04 written-notes register", () => {
	const doc = governanceDoc("written-notes.md")
	const notes = parseMarkdownTable(doc, "## Notes")

	it("logs every conflict raised, with a status", () => {
		assert.ok(notes.length >= 5, `expected the M0 notes, found ${notes.length}`)
		for (const note of notes) {
			assert.match(note["ID"], /^WN-\d{3}$/)
			assert.match(note["Status"], /Open|Answered|Converted/)
		}
	})

	it("gives every note a recommendation, since DES-04 requires one", () => {
		for (const note of notes) {
			const section = doc.split(`## ${note["ID"]}`)[1]
			assert.ok(section, `${note["ID"]} has no detail section`)
			assert.match(section, /\*\*Recommendation/, `${note["ID"]} carries no recommendation`)
		}
	})

	it("keeps the notes unresolved until the Client answers in writing", () => {
		assert.match(doc, /A note is not a\s+decision/)
		for (const note of notes) {
			assert.equal(note["Client response"], "—", `${note["ID"]} claims a response`)
		}
	})
})
