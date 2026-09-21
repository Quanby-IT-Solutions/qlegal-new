#!/usr/bin/env node
/**
 * QA-1 — the Design Conformance Pack (D-11).
 *
 * *"Side-by-side evidence for all 21 approved screens per wave."* DES-01 makes Annex A and
 * Annex A-2 binding, and DES-03 requires the built screen to be demonstrably the approved
 * one. This assembles that demonstration from artefacts that already exist — the approved
 * PNGs in `docs/screens/` and the three-scale evidence the FND-2 snapshot harness writes —
 * rather than asking a reviewer to find and pair 60-odd images by hand.
 *
 * ## Why it is a gate and not just a document
 *
 * A pack generated on demand is a pack that is generated once, at the end, when the
 * mismatch it would have caught is expensive. This **fails** when an approved screen has no
 * evidence, so the pairing is checked on every run and the pack is a by-product.
 *
 * ## The mapping is declared, not inferred
 *
 * The link between an Annex screen and the evidence a ticket writes cannot be derived from
 * file names — `inapp_09-completed.png` is DEL-1's `completed`, and nothing in either name
 * says so. Guessing would produce a pack that pairs the wrong images, which is worse than
 * no pack: it would show a reviewer a match that was never checked. So the table below is
 * the deliverable's substance, and adding an approved screen means adding a row.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
export const SCREENS_DIR = join(ROOT, "docs", "screens")
export const EVIDENCE_DIR = join(ROOT, "apps", "mobile", "build", "evidence")
export const PACK_PATH = join(EVIDENCE_DIR, "qa-1", "design-conformance-pack.md")

/** The scales DES-03 and AC-A-01 require the pack to show. */
export const SCALES = ["100", "150", "200"]

/**
 * Annex A — the ten approved onboarding screens, plus the two approved supporting screens.
 *
 * `11-help-support.png` and `12-security-notice.png` are approved Annex A artefacts but are
 * not part of the ten-screen onboarding count; they are listed because DES-01 binds them
 * too and leaving them out would make the pack quietly narrower than the annex.
 */
export const ANNEX_A = [
	{ screen: "01-welcome.png", ticket: "onb-1", evidence: "welcome", title: "Welcome" },
	{ screen: "02-how-it-works.png", ticket: "onb-2", evidence: "how-it-works", title: "How it works" },
	{ screen: "03-choose-option.png", ticket: "onb-3", evidence: "choose-option", title: "Choose an option" },
	{ screen: "04-your-name.png", ticket: "onb-4", evidence: "your-name", title: "Enter your name" },
	{ screen: "05-your-email.png", ticket: "onb-5", evidence: "your-email", title: "Enter your email" },
	{ screen: "06-verify-email.png", ticket: "onb-6", evidence: "verify-email", title: "Verify your email" },
	{ screen: "07-identity-intro.png", ticket: "onb-7", evidence: "identity-intro", title: "Identity intro and consent" },
	{ screen: "08-id-verification.png", ticket: "onb-8", evidence: "id-capture", title: "ID capture" },
	{ screen: "09-liveness-check.png", ticket: "onb-9", evidence: "liveness", title: "Liveness check" },
	{ screen: "10-completed.png", ticket: "onb-10", evidence: "success", title: "Completed" },
	{ screen: "11-help-support.png", ticket: "sup-1", evidence: "help", title: "Help and support" },
	{ screen: "12-security-notice.png", ticket: "fnd-5", evidence: "security-notice", title: "Data-security notice" },
]

/** Annex A-2 — the eleven approved in-app screens. */
export const ANNEX_A2 = [
	{ screen: "inapp_01-home.png", ticket: "nav-1", evidence: "home", title: "Home" },
	{ screen: "inapp_02-start-notarization.png", ticket: "req-1", evidence: "act", title: "Start a notarization" },
	{ screen: "inapp_03-upload.png", ticket: "doc-1", evidence: "add-document", title: "Upload a document" },
	{ screen: "inapp_04-process-overview.png", ticket: "req-1", evidence: "review", title: "Process overview" },
	{ screen: "inapp_05-tracking.png", ticket: "doc-3", evidence: "document-preview", title: "Tracking" },
	{ screen: "inapp_06-notary-ready.png", ticket: "vid-1", evidence: "lobby", title: "Your notary is ready" },
	{ screen: "inapp_07-video-session.png", ticket: "vid-2", evidence: "ended", title: "Video session" },
	{ screen: "inapp_08-review-sign.png", ticket: "vid-2", evidence: "review-and-sign", title: "Review and sign" },
	{ screen: "inapp_09-completed.png", ticket: "del-1", evidence: "completed", title: "Completed" },
	{ screen: "inapp_10-my-documents.png", ticket: "doc-2", evidence: "document-list", title: "My documents" },
	{ screen: "inapp_11-notifications.png", ticket: "not-1", evidence: "notification-centre", title: "Notifications" },
]

/** Which wave each annex belongs to, for the "per wave" the deliverable asks for. */
export const WAVES = [
	{ name: "Wave 1 — onboarding (Annex A, M2)", rows: ANNEX_A },
	{ name: "Wave 2–3 — in-app (Annex A-2, M3/M4)", rows: ANNEX_A2 },
]

/** The evidence images present for one row, by scale. */
export function evidenceFor(row, { evidenceDir = EVIDENCE_DIR } = {}) {
	const dir = join(evidenceDir, row.ticket)
	if (!existsSync(dir)) return {}
	const files = readdirSync(dir)
	const found = {}
	for (const scale of SCALES) {
		const name = `${row.evidence}@${scale}.png`
		if (files.includes(name)) found[scale] = `${row.ticket}/${name}`
	}
	return found
}

/** Rows whose approved image or evidence is missing. */
export function audit(waves = WAVES, options = {}) {
	const missingApproved = []
	const missingEvidence = []
	for (const wave of waves) {
		for (const row of wave.rows) {
			if (!existsSync(join(options.screensDir ?? SCREENS_DIR, row.screen))) {
				missingApproved.push(row.screen)
			}
			const found = evidenceFor(row, options)
			const absent = SCALES.filter(scale => !found[scale])
			if (absent.length > 0) {
				missingEvidence.push({ ...row, absent })
			}
		}
	}
	return { missingApproved, missingEvidence }
}

export function renderPack(waves = WAVES, options = {}) {
	const lines = [
		"# D-11 — Design Conformance Pack (QA-1)",
		"",
		"Generated by `scripts/mobile/conformance-pack.mjs`. **Do not edit by hand** — it is",
		"rewritten on every `pnpm --filter @repo/mobile verify`.",
		"",
		"Each row pairs an approved Annex screen (DES-01, binding) with the evidence the owning",
		"ticket's snapshot test wrote at the three contractual font scales (AC-A-01). A row with",
		"no evidence fails the gate, so this pairing is checked continuously rather than",
		"assembled once at the end, when a mismatch is most expensive to fix.",
		"",
		"**What this pack does and does not establish.** It establishes that a screen was built,",
		"rendered and captured at 100 / 150 / 200 %. It does **not** establish visual equivalence:",
		"no image comparison is performed, and several screens diverge from their annex",
		"deliberately, always to satisfy a criterion the annex predates. Every such divergence is",
		"recorded in `docs/governance/written-notes.md` and linked from the RTM row. A reviewer",
		"comparing the pair should read that note first.",
		"",
	]
	for (const wave of waves) {
		lines.push(`## ${wave.name}`, "")
		lines.push("| Approved screen | Ticket | 100% | 150% | 200% |", "|---|---|---|---|---|")
		for (const row of wave.rows) {
			const found = evidenceFor(row, options)
			const cell = scale =>
				found[scale] ? `\`${found[scale]}\`` : "**MISSING**"
			lines.push(
				`| ${row.title} — \`${row.screen}\` | \`${row.ticket.toUpperCase()}\` | ` +
					`${cell("100")} | ${cell("150")} | ${cell("200")} |`
			)
		}
		lines.push("")
	}
	return lines.join("\n")
}

function main() {
	const { missingApproved, missingEvidence } = audit()

	mkdirSync(dirname(PACK_PATH), { recursive: true })
	writeFileSync(PACK_PATH, renderPack())

	if (missingApproved.length > 0 || missingEvidence.length > 0) {
		console.error("\n✗ QA-1 design conformance pack incomplete\n")
		for (const screen of missingApproved) {
			console.error(`  ✗ approved screen ${screen} is not in docs/screens/`)
		}
		for (const row of missingEvidence) {
			console.error(
				`  ✗ ${row.title} (${row.ticket.toUpperCase()}) has no evidence at ` +
					`${row.absent.map(s => `${s}%`).join(", ")} — expected ` +
					`build/evidence/${row.ticket}/${row.evidence}@<scale>.png`
			)
		}
		console.error(
			"\n  Run the owning ticket's snapshot test, or correct the mapping table in\n" +
				"  scripts/mobile/conformance-pack.mjs. The mapping is declared on purpose:\n" +
				"  inferring it from file names would pair the wrong images and show a reviewer\n" +
				"  a match that was never checked.\n"
		)
		process.exit(1)
	}

	const total = WAVES.reduce((sum, wave) => sum + wave.rows.length, 0)
	console.log(
		`✓ DES-01 / DES-03 / D-11 — ${total} approved screen(s) paired with evidence at ` +
			`${SCALES.map(s => `${s}%`).join(" / ")}`
	)
	console.log(`  pack → ${PACK_PATH.replace(`${ROOT}/`, "")}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
