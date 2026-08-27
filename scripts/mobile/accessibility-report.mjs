#!/usr/bin/env node
/**
 * QA-2 — the Accessibility Conformance Report (D-12).
 *
 * AC-A-11 requires the report to be "submitted and accepted, with any exception carrying a
 * documented, tested alternative path". This assembles it from what the gates and the
 * snapshot harness already measure, and — as importantly — states plainly which criteria
 * **cannot** be closed by this repository.
 *
 * ## Why the honest half matters more than the green half
 *
 * Three of the thirteen need a person and a handset: a VoiceOver and TalkBack walkthrough,
 * the OS-level Reduce Motion / bold text / high contrast pass, and the Client's acceptance
 * of the report itself. A report that quietly showed those green would be worse than no
 * report — it would be a claim that a screen-reader walkthrough happened when none did.
 * They are listed as **owed**, with what is needed to close them.
 *
 * The mapping is declared here rather than inferred, for the same reason as QA-1's pack: a
 * criterion silently dropped is the failure mode, so adding a criterion means adding a row.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const REPORT_PATH = join(
	ROOT,
	"apps",
	"mobile",
	"build",
	"evidence",
	"qa-2",
	"accessibility-conformance-report.md"
)

/**
 * How a criterion is currently established.
 *
 * `automated` — a gate or test fails the build when it regresses.
 * `partial`   — measured, but not across everything the criterion names.
 * `owed`      — needs a person, a device or the Client. Cannot be closed here.
 */
export const CRITERIA = [
	{
		id: "AC-A-01",
		state: "partial",
		summary: "Zero layout defects at 100 / 150 / 200 % and at every text-size step.",
		evidence:
			"`SnapshotHarness.verify` renders every screen at the three contractual scales, " +
			"asserts no overflow and no ellipsis, and writes the PNGs; `evidence-gate.mjs` " +
			"fails if they are absent and `conformance-pack.mjs` pairs them with the approved " +
			"annex screens. A 3.1× guard rail runs beyond the contractual band.",
		gap:
			"The harness covers 100 / 150 / 200 %. The in-app setting has **five** steps — " +
			"125 % and 175 % are not separately rendered. They sit between measured points on " +
			"the same layouts, so the risk is low, but the criterion names every step and this " +
			"does not meet it literally.",
	},
	{
		id: "AC-A-02",
		state: "automated",
		summary: "WCAG 2.1 AA contrast on 100 % of screens.",
		evidence:
			"`textContrastGuideline` now runs inside `SnapshotHarness` on every snapshot at " +
			"every scale. **Added by QA-2**: the harness asserted five guidelines and not this " +
			"one, so \"100 % of screens pass contrast\" was a claim nothing measured. Every " +
			"existing screen passed on the first run — the FND-1 palette was already " +
			"conformant; what was missing was the measurement.",
		gap: "No brand-versus-contrast conflict has arisen, so no Client-approved exception is outstanding.",
	},
	{
		id: "AC-A-03",
		state: "partial",
		summary: "No information depends on colour alone.",
		evidence:
			"Enforced by construction and by test: every status, verdict and state in the app " +
			"carries words and usually an icon beside its colour — DOC-2's plain statuses, " +
			"DEL-1's three verification verdicts, NOT-1's read state, SET-1's verification " +
			"state. Each has a test asserting the words are present.",
		gap:
			"No automated **greyscale render** is produced. The criterion asks for a greyscale " +
			"demonstration; what exists is a per-screen argument that colour is never the only " +
			"channel. A greyscale pass over the evidence PNGs would close it mechanically.",
	},
	{
		id: "AC-A-04",
		state: "automated",
		summary: "100 % of interactive elements meet touch-target size and spacing.",
		evidence:
			"`androidTapTargetGuideline`, `iOSTapTargetGuideline` and a custom " +
			"`minimumNeighbourSpacingGuideline` run on every snapshot **at every scale**, " +
			"because growing text moves controls and a layout that spaced them correctly at " +
			"100 % may not at 200 %. Tap-target counts are also asserted monotonic across " +
			"scales, so a control cannot vanish as the text grows.",
		gap: null,
	},
	{
		id: "AC-A-05",
		state: "owed",
		summary: "VoiceOver and TalkBack walkthroughs of every flow.",
		evidence:
			"`labeledTapTargetGuideline` and `focusOrderGuideline` run on every snapshot, and " +
			"`a11y-lint.mjs` fails the build on an unlabelled control or an unclassified image. " +
			"Semantic labels are asserted per screen — one node per row, read state in words, " +
			"label and value announced together.",
		gap:
			"**A walkthrough needs a person and a handset.** No automated check establishes " +
			"that a screen reader's *narration* makes sense end to end, only that the tree is " +
			"labelled and ordered. Needs a device pass on both platforms; blocked with QA-4 on " +
			"the unconfirmed device matrix (Annex E #4).",
	},
	{
		id: "AC-A-06",
		state: "owed",
		summary: "Reduce Motion, bold text and high-contrast OS settings honoured.",
		evidence:
			"Reduce Motion is honoured in code by FND-3's `MotionPolicy`, which every animated " +
			"surface reads.",
		gap:
			"Bold text and high contrast are **OS-level settings a widget test cannot set**. " +
			"FND-3 recorded one finding from a real simulator with Increase Contrast enabled. " +
			"Needs a device pass; same blocker as AC-A-05.",
	},
	{
		id: "AC-A-07",
		state: "partial",
		summary: "Target readability level across all screens.",
		evidence:
			"`readability-gate.mjs` (SUP-1) computes Flesch–Kincaid over the help content and " +
			"fails above Grade 6.5. Current: 23 passages, average Grade 3.7, worst 5.9.",
		gap:
			"It grades **help content only**. The criterion says all screens, and the wider Copy " +
			"Deck is DSG-1's and Client-approved (DES-32). Widening the gate's key pattern once " +
			"the Copy Deck lands is a one-line change.",
	},
	{
		id: "AC-A-08",
		state: "automated",
		summary: "Progress indicator and working back navigation without data loss.",
		evidence:
			"`QProgressBar` and `QBackControl` are the shared components, and `QBackControl` " +
			"requires an explicit handler — there is no default `Navigator.pop`, so a screen " +
			"cannot inherit a back button that goes somewhere wrong. ONB-11's resume store " +
			"proves the no-data-loss half: drafts survive going back and relaunching.",
		gap: null,
	},
	{
		id: "AC-A-09",
		state: "automated",
		summary: "No timeout under five minutes; warning and one-tap extension.",
		evidence:
			"`shell-gate.mjs` enforces the five-minute floor across the app and fails on a " +
			"retryable write verb. Already recorded Delivered in the RTM.",
		gap: null,
	},
	{
		id: "AC-A-10",
		state: "automated",
		summary: "Every irreversible action requires a consequence-naming confirmation.",
		evidence:
			"`QConfirmationDialog` asserts that the title names what is affected and refuses " +
			"SF-24's generic labels; `QButton.destructive` refuses them too. Used by DOC-3's " +
			"delete, SET-1's sign-out and SET-1's account deletion, each with a test.",
		gap: null,
	},
	{
		id: "AC-A-11",
		state: "owed",
		summary: "The report is submitted and accepted.",
		evidence: "This document is the report. It is generated on every verify run, so it cannot go stale.",
		gap:
			"**Acceptance is the Client's.** Submission needs the technical focal person, who " +
			"is Annex E open item #2 and still unnamed — the same blocker that stops any " +
			"Standard DoD item 1 being signed off.",
	},
	{
		id: "AC-A-12",
		state: "automated",
		summary: "Every gesture-based action has a simple-tap equivalent.",
		evidence:
			"`QTapEquivalent` is a required parameter wherever a gesture exists, so a gesture " +
			"cannot ship without one — the signature-capture pad in VID-2 is the only such " +
			"surface, and it takes the equivalent as a required argument.",
		gap: null,
	},
	{
		id: "AC-A-13",
		state: "automated",
		summary: "Pseudo-localisation produces zero truncation at 200 %.",
		evidence:
			"`SnapshotHarness.verifyPseudoLocalised` renders in the `en_XA` pseudo-locale with " +
			"accented, lengthened strings at all three scales; `pseudo-localise.mjs` generates " +
			"the catalogue and is ICU-plural aware, and `l10n-gate.mjs` fails if it drifts from " +
			"the English source.",
		gap: null,
	},
]

export function counts(criteria = CRITERIA) {
	return {
		automated: criteria.filter(c => c.state === "automated").length,
		partial: criteria.filter(c => c.state === "partial").length,
		owed: criteria.filter(c => c.state === "owed").length,
		total: criteria.length,
	}
}

const BADGE = {
	automated: "**Automated**",
	partial: "**Partial**",
	owed: "**Owed**",
}

export function renderReport(criteria = CRITERIA) {
	const { automated, partial, owed, total } = counts(criteria)
	const lines = [
		"# D-12 — Accessibility Conformance Report (QA-2)",
		"",
		"Generated by `scripts/mobile/accessibility-report.mjs`. **Do not edit by hand** — it is",
		"rewritten on every `pnpm --filter @repo/mobile verify`, so it cannot go stale.",
		"",
		`**${automated} of ${total} criteria are enforced automatically** — a gate or test fails`,
		`the build when they regress. **${partial}** are measured but not across everything the`,
		`criterion names. **${owed}** cannot be closed by this repository at all.`,
		"",
		"That last number is the important one. Three criteria need a person, a handset or the",
		"Client: a screen-reader walkthrough, the OS-settings pass, and acceptance of this report.",
		"Showing them green would be a claim that a VoiceOver walkthrough happened when none did,",
		"which is worse than an empty row.",
		"",
		"| # | Criterion | State | How it is established | What is still owed |",
		"|---|---|---|---|---|",
	]
	for (const c of criteria) {
		lines.push(
			`| ${c.id} | ${c.summary} | ${BADGE[c.state]} | ${c.evidence} | ${c.gap ?? "—"} |`
		)
	}
	lines.push(
		"",
		"## The three that need a device or the Client",
		"",
		"* **AC-A-05** — VoiceOver / TalkBack walkthroughs. The semantics tree is labelled and",
		"  ordered, and lint fails on an unlabelled control; nothing automated can tell whether",
		"  the *narration* makes sense end to end. Blocked with QA-4 on the device matrix",
		"  (Annex E open item #4, overdue at M0).",
		"* **AC-A-06** — Bold text and high contrast are OS settings a widget test cannot set.",
		"  Reduce Motion is honoured in code. Same device blocker.",
		"* **AC-A-11** — Acceptance is the Client's, and submission needs the technical focal",
		"  person: Annex E open item #2, still unnamed.",
		"",
		"## Exceptions",
		"",
		"None outstanding. AC-A-11 requires any exception to carry a documented, tested",
		"alternative path; no accessibility exception has been taken, and the SF-35 exception",
		"path has not been used. Divergences from the approved annexes are design decisions, not",
		"accessibility exceptions, and each is recorded in `docs/governance/written-notes.md`.",
		"",
	)
	return lines.join("\n")
}

function main() {
	mkdirSync(dirname(REPORT_PATH), { recursive: true })
	writeFileSync(REPORT_PATH, renderReport())
	const { automated, partial, owed, total } = counts()

	// Never a silent pass: the owed criteria are printed every run, so "the accessibility
	// report is green" can never be said without the three exceptions being said too.
	console.log(
		`✓ AC-A-11 / D-12 — accessibility report written: ${automated}/${total} automated, ` +
			`${partial} partial, ${owed} owed`
	)
	for (const c of CRITERIA.filter(c => c.state === "owed")) {
		console.log(`  · ${c.id} needs a device or the Client — ${c.summary}`)
	}
	console.log(`  report → ${REPORT_PATH.replace(`${ROOT}/`, "")}`)

	if (!existsSync(REPORT_PATH)) process.exit(1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
