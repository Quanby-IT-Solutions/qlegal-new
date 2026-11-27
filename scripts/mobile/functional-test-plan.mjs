#!/usr/bin/env node
/**
 * QA-5 — the Functional Test Plan (D-09).
 *
 * *"D-09, end-to-end journey, negative paths, UAT support."* AC-F-01..08 are the functional
 * acceptance criteria; this states, per criterion, which tests establish it — and **fails
 * when a cited test does not exist**.
 *
 * ## Why the existence check is the whole point
 *
 * A test plan is a list of claims. `check-governance.mjs` already refuses a decorative RTM
 * trace by verifying that a cited `TC-` identifier appears in some suite; the same reasoning
 * applies here and more sharply, because a plan is written once and read at acceptance. A
 * cited test that was renamed, or never written, is a plan that passes review and proves
 * nothing. So every citation is a substring the generator greps for in the test tree, and a
 * miss fails the build.
 *
 * It deliberately does **not** try to judge whether the cited test is a *good* test for the
 * criterion. That is a reviewer's job, and a script pretending to do it would give the
 * reviewer a reason to skip.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const MOBILE = join(ROOT, "apps", "mobile")
export const PLAN_PATH = join(MOBILE, "build", "evidence", "qa-5", "functional-test-plan.md")

/**
 * `automated` — a test in this repository fails when the criterion regresses.
 * `partial`   — covered in part; what is missing is stated.
 * `owed`      — needs a device, staging or a person. Cannot be closed here.
 */
export const CRITERIA = [
	{
		id: "AC-F-01",
		state: "partial",
		summary: "All 21 approved screens function as specified and conform to the approved design.",
		cites: [
			"QA-1 — the conformance pack pairs an approved screen with its evidence",
			"SnapshotHarness.verify",
		],
		evidence:
			"QA-1's D-11 pack pairs all 23 approved Annex A / A-2 screens with three-scale " +
			"evidence and fails when one is missing; each screen's own ticket suite proves its " +
			"behaviour against its acceptance criteria.",
		gap:
			"Conformance is *pairing*, not image comparison. Seven screens diverge from their " +
			"annex deliberately, each recorded as a written note — DES-35/36 sign-off is a " +
			"reviewer's judgement against those notes, not a machine's.",
	},
	{
		id: "AC-F-02",
		state: "partial",
		summary: "A new user completes the journey end-to-end on a production-equivalent build.",
		cites: ["a first launch reaches Welcome and can start onboarding"],
		evidence:
			"`integration_test/primary_journey_test.dart` drives a real first launch through " +
			"onboarding with in-memory vaults, so it cannot pass by inheriting a half-finished " +
			"state left on the machine.",
		gap:
			"The journey stops where the transports do. Identity verification (`R-04`), the " +
			"request submission (`R-01`) and payment cannot run without a backend, so the " +
			"end-to-end half of this criterion is owed to those gaps rather than to missing tests.",
	},
	{
		id: "AC-F-03",
		state: "partial",
		summary: "All negative paths handled without dead ends.",
		cites: [
			"camera-denied",
			"id-capture-rejected",
			"declining leaves the user browsing rather than trapped",
			"the unchecked verdict says the document is not implicated",
			"the approved screen, with support details on it",
		],
		evidence:
			"Every named negative path has a test and a stated way forward: denied camera " +
			"permission (ONB-7), failed ID capture with a three-attempt escalation (ONB-8), " +
			"failed liveness (ONB-9), expired and revoked invitation links (INV-1), payment " +
			"failure and timeout (REQ-2), an unverifiable document (DEL-1), and OPS-1's " +
			"maintenance and forced-update screens. `shell-gate.mjs` fails the build if any " +
			"failure kind lacks recovery copy.",
		gap:
			"**AC-F-03's maintenance and forced-update drill needs staging.** OPS-1 ships a " +
			"real maintenance client, so the drill is now runnable the moment a staging " +
			"environment and both platforms are available — it was not before.",
	},
	{
		id: "AC-F-04",
		state: "automated",
		summary: "Onboarding resumes at the right step after force-close, reinstall and second device.",
		cites: [
			"a reinstall keeps the vault and still resumes",
			"what was typed is still there after Back",
			"signing out leaves nothing behind for the next person",
		],
		evidence:
			"`integration_test/onboarding_resume_test.dart` covers resume, back-without-loss " +
			"and the sign-out purge. Already recorded Delivered in the RTM.",
		gap: null,
	},
	{
		id: "AC-F-05",
		state: "owed",
		summary: "Push delivered and deep-linking in foreground, background and terminated states.",
		cites: ["all three delivery states are modelled", "a terminated-state target is held"],
		evidence:
			"NOT-1 models all three states, resolves payloads to published routes only, and " +
			"parks a terminated-state target until something claims it — once, so a rebuild " +
			"cannot re-navigate the user.",
		gap:
			"**No push transport exists** (`R-03`, `DEV-02`): no `FCM_*`/`APNS_*` configuration " +
			"and no sender. The routing half is proven; on-device delivery cannot be recorded " +
			"until the gap closes. See `docs/integrations/not-1-push-contract.md`.",
	},
	{
		id: "AC-F-06",
		state: "automated",
		summary: "Support reachable in one tap from every screen, evidenced by an inventory audit.",
		cites: ["a mounted wrapper covers every route"],
		evidence:
			"`support-coverage.mjs` audits the FR-NAV-07 registry on every run — 33/33 routes, " +
			"0 drift — and now also checks SUP-1's help mapping in both directions. Already " +
			"recorded Delivered.",
		gap: null,
	},
	{
		id: "AC-F-07",
		state: "owed",
		summary: "Correct across the approved device matrix with no platform-specific defects.",
		cites: [],
		evidence:
			"Widget and integration tests run on the Flutter test binding, which is " +
			"platform-agnostic by design.",
		gap:
			"**The device matrix is Annex E open item #4 and overdue at M0** (`R-08`). Nothing " +
			"in this repository runs on a real handset, so no cross-device claim can be made " +
			"here at all. Shares its blocker with QA-4, AC-A-05 and AC-A-06.",
	},
	{
		id: "AC-F-08",
		state: "automated",
		summary: "Each of the four onboarding intents lands at its correct destination.",
		cites: [
			"the four destinations are distinct, and (b) is not the wizard",
			'"just exploring" resolves to Home, not to a wizard',
		],
		evidence:
			"`integration_test/intent_routing_test.dart` asserts all four destinations are " +
			"distinct and that browse-only resolves to Home. Already recorded Delivered — the " +
			"destination flows themselves belong to REQ-1, SGN-1 and INV-1.",
		gap: null,
	},
]

/** Every Dart test source, so citations can be checked rather than trusted. */
export function collectTestSources(root = MOBILE) {
	const sources = []
	const walk = dir => {
		if (!existsSync(dir)) return
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const full = join(dir, entry.name)
			if (entry.isDirectory()) walk(full)
			// `.mjs` as well as `.dart`: the gate self-tests are tests, and QA-1's pack is a
			// script rather than a widget test. Collecting only Dart would have made every
			// citation of a gate test look broken.
			else if (entry.name.endsWith(".dart") || entry.name.endsWith(".test.mjs")) {
				sources.push(readFileSync(full, "utf8"))
			}
		}
	}
	walk(join(root, "test"))
	walk(join(root, "integration_test"))
	// Gate self-tests and generators are cited too — QA-1's pack is a script, not a widget.
	walk(join(root, "..", "..", "scripts", "mobile"))
	return sources.join("\n")
}

/** Citations that appear in no test source. A plan citing one proves nothing. */
export function findBrokenCitations(criteria = CRITERIA, corpus = collectTestSources()) {
	const broken = []
	for (const criterion of criteria) {
		for (const cite of criterion.cites) {
			if (!corpus.includes(cite)) broken.push({ id: criterion.id, cite })
		}
	}
	return broken
}

export function counts(criteria = CRITERIA) {
	return {
		automated: criteria.filter(c => c.state === "automated").length,
		partial: criteria.filter(c => c.state === "partial").length,
		owed: criteria.filter(c => c.state === "owed").length,
		total: criteria.length,
	}
}

const BADGE = { automated: "**Automated**", partial: "**Partial**", owed: "**Owed**" }

export function renderPlan(criteria = CRITERIA) {
	const { automated, partial, owed, total } = counts(criteria)
	const lines = [
		"# D-09 — Functional Test Plan and Regression Status (QA-5)",
		"",
		"Generated by `scripts/mobile/functional-test-plan.mjs`. **Do not edit by hand** — it is",
		"rewritten on every `pnpm --filter @repo/mobile verify`.",
		"",
		`**${automated} of ${total} functional criteria are enforced automatically.**`,
		`**${partial}** are covered in part, with the gap stated. **${owed}** cannot be closed by`,
		"this repository: one needs a push transport, one needs the device matrix.",
		"",
		"Every test cited below is **checked to exist** — the generator greps the test tree for",
		"each citation and fails the build on a miss. A plan citing a test that was renamed, or",
		"never written, is a plan that passes review and proves nothing.",
		"",
		"It does not judge whether a cited test is a *good* test for its criterion. That is a",
		"reviewer's job, and a script pretending to do it would give the reviewer a reason to skip.",
		"",
		"| # | Criterion | State | Established by | Still owed |",
		"|---|---|---|---|---|",
	]
	for (const c of criteria) {
		lines.push(`| ${c.id} | ${c.summary} | ${BADGE[c.state]} | ${c.evidence} | ${c.gap ?? "—"} |`)
	}
	lines.push(
		"",
		"## Regression suite",
		"",
		"`pnpm --filter @repo/mobile verify` is the regression suite. It runs every gate and the",
		"whole Dart suite, and each gate holds a ratcheting baseline that can only tighten — so a",
		"regression fails at the commit that causes it rather than at a QA pass weeks later.",
		"",
		"## UAT support",
		"",
		"The evidence a UAT session needs is generated, not assembled: the D-11 conformance pack",
		"(QA-1), the D-12 accessibility report (QA-2), the three-scale screenshots, the SBOM and",
		"the coverage report all land under `apps/mobile/build/` on every run, and CI uploads the",
		"tree. Nothing has to be remembered or attached by hand.",
		"",
	)
	return lines.join("\n")
}

function main() {
	const broken = findBrokenCitations()
	mkdirSync(dirname(PLAN_PATH), { recursive: true })
	writeFileSync(PLAN_PATH, renderPlan())

	if (broken.length > 0) {
		console.error("\n✗ QA-5 functional test plan cites tests that do not exist\n")
		for (const { id, cite } of broken) {
			console.error(`  ✗ ${id} cites "${cite}", which appears in no test source`)
		}
		console.error(
			"\n  Rename the citation, or write the test. A plan citing a test that was\n" +
				"  renamed is a plan that passes review and proves nothing.\n"
		)
		process.exit(1)
	}

	const { automated, partial, owed, total } = counts()
	console.log(
		`✓ D-09 / AC-F-01..08 — test plan written: ${automated}/${total} automated, ` +
			`${partial} partial, ${owed} owed (all citations verified)`
	)
	for (const c of CRITERIA.filter(c => c.state === "owed")) {
		console.log(`  · ${c.id} — ${c.summary}`)
	}
	console.log(`  plan → ${PLAN_PATH.replace(`${ROOT}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
