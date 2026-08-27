#!/usr/bin/env node
/**
 * build-rtm.mjs — regenerate the Requirements Traceability Matrix (Annex C / D-20).
 *
 * Usage:
 *   node scripts/governance/build-rtm.mjs [--check]
 *
 * GOV-1 initialises the RTM at M0 and the TOR requires it resubmitted at every milestone with
 * no orphan rows. The matrix is therefore generated from the TOR rather than hand-maintained:
 * the requirement inventory comes from the TOR body, ownership from Annex F's ticket register
 * resolved through docs/governance/rtm-ownership.json, and the per-row evidence columns are
 * carried forward from the existing matrix so build tickets' entries survive regeneration.
 *
 * --check regenerates in memory and exits non-zero if the committed matrix is stale.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import {
	GOVERNANCE_DIR,
	parseMarkdownTable,
	parseOwnerConsumerTable,
	parseRequirements,
	parseTicketRegister,
} from "./lib/tor.mjs"

const RTM_PATH = join(GOVERNANCE_DIR, "D-20-rtm.md")
const OWNERSHIP_PATH = join(GOVERNANCE_DIR, "rtm-ownership.json")
const TABLE_ANCHOR = "## Matrix"

/** Evidence columns a build ticket fills in; regeneration must never clobber them. */
const CARRIED_COLUMNS = ["Implementation Ref", "Test Case ID", "Test Result", "Evidence"]

/**
 * Resolve one owning ticket (or the one deliberate split) per requirement.
 * Returns rows plus the unresolved cases, so --check can fail loudly rather than guess.
 */
export function resolveOwnership({ requirements, register, ownerConsumer, ownership }) {
	const claimants = new Map()
	for (const [ticket, entry] of register) {
		for (const id of entry.claims) {
			if (!claimants.has(id)) claimants.set(id, [])
			claimants.get(id).push(ticket)
		}
	}

	const resolutions = { ...ownership.multiClaim, ...ownership.orphans }
	const rows = []
	const unresolvedMultiClaim = []
	const unresolvedOrphans = []
	const contradictions = []
	const staleResolutions = []

	for (const requirement of requirements.values()) {
		const claims = claimants.get(requirement.id) ?? []
		const resolution = resolutions[requirement.id]

		let owner
		let status
		let basis

		if (claims.length === 1 && !resolution) {
			owner = claims
			status = "ANNEX-F"
			basis = "Sole claimant in the Annex F.2 ticket register."
		} else if (resolution) {
			owner = resolution.owner
			status = resolution.status
			basis = resolution.basis
		} else if (claims.length === 0) {
			unresolvedOrphans.push(requirement.id)
			continue
		} else {
			unresolvedMultiClaim.push({ id: requirement.id, claims })
			continue
		}

		// A resolution that names an owner TICKETS §4.1 contradicts is a bug in this file.
		const authoritative = ownerConsumer.get(requirement.id)
		if (authoritative) {
			const mismatch =
				owner.length !== authoritative.owners.length ||
				owner.some(ticket => !authoritative.owners.includes(ticket))
			if (mismatch) {
				contradictions.push({
					id: requirement.id,
					resolved: owner,
					required: authoritative.owners,
				})
			}
		}

		// A resolution for something that is no longer contested is dead weight.
		if (resolution && claims.length === 1 && owner.length === 1 && owner[0] === claims[0]) {
			staleResolutions.push(requirement.id)
		}

		rows.push({
			...requirement,
			owner,
			status,
			basis,
			consumers: claims.filter(ticket => !owner.includes(ticket)),
		})
	}

	rows.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }))
	return { rows, unresolvedMultiClaim, unresolvedOrphans, contradictions, staleResolutions }
}

function escapeCell(text) {
	return text.replace(/\|/g, "\\|")
}

function renderMatrix(rows, carried) {
	const provisional = rows.filter(row => row.status === "GOV-1-PROPOSED")
	const header = [
		"# D-20 — Requirements Traceability Matrix (Annex C)",
		"",
		"> **Generated file — do not edit the Matrix table by hand.**",
		"> Regenerate with `pnpm gov:rtm`. Ownership is resolved in `rtm-ownership.json`;",
		"> the Implementation Ref / Test Case ID / Test Result / Evidence cells are carried",
		"> forward on every regeneration, so build tickets edit those four columns only.",
		"",
		"**Owner:** GOV-1 (Annex C initialisation) · **Status:** v1, issued at M0 · **Review:** every milestone",
		"",
		"Annex C requires one row per requirement and permits no row without an owning ticket.",
		`This matrix carries **${rows.length} rows** with **zero orphans**, verified by \`pnpm gov:check\`.`,
		"",
		`**${provisional.length} rows are marked \`Provisional\`.** Annex F's register leaves those requirements`,
		"either unclaimed or claimed by several tickets, and TICKETS §4.1 does not resolve them. The owner shown",
		"is GOV-1's written proposal under DES-04, tabled as an Annex F erratum (CR-001, CR-002) at the M0",
		"milestone review. They are **not** settled until the Client approves the Change Request.",
		"",
		"| Class | Meaning |",
		"|---|---|",
		"| `Requirement` | A numbered MUST/SHALL requirement in the TOR body — the strict Annex C set. |",
		"| `Acceptance criterion` | A Section 9 acceptance criterion (`AC-*`) traced in the same matrix. |",
		"| `Objective` | A Section 2.2 programme objective (`OBJ-*`). |",
		"| `Deliverable` | A Section 7.1 deliverable (`D-*`). |",
		"| `Integration` | A Section 3.5 integration (`INT-*`). |",
		"",
		"| Basis | Meaning |",
		"|---|---|",
		"| `Annex F` | Sole claimant in the Annex F.2 ticket register, or Annex F assigns the family outright. |",
		"| `TICKETS §4.1` | Resolved by the owner-vs-consumer table in `docs/TICKETS.md` §4.1. |",
		"| `Domain model` | Resolved by the cross-epic ownership rules in `docs/DOMAIN-MODEL.md`. |",
		"| `Provisional` | GOV-1 proposal pending Client sign-off — see `change-request-log.md`. |",
		"",
		TABLE_ANCHOR,
		"",
		"| Req ID | Class | TOR § | Requirement Summary | Owning Ticket | Ownership Basis | Consumers | Implementation Ref | Test Case ID | Test Result | Evidence | Status |",
		"|---|---|---|---|---|---|---|---|---|---|---|---|",
	]

	const basisLabel = {
		"ANNEX-F": "Annex F",
		"TICKETS-4.1": "TICKETS §4.1",
		"DOMAIN-MODEL": "Domain model",
		"GOV-1-PROPOSED": "Provisional",
	}

	const body = rows.map(row => {
		const previous = carried.get(row.id) ?? {}
		const cells = [
			row.id,
			row.class,
			row.section ? `§${row.section}` : "—",
			escapeCell(row.summary),
			row.owner.join(" + "),
			basisLabel[row.status] ?? row.status,
			row.consumers.length > 0 ? row.consumers.join(", ") : "—",
			previous["Implementation Ref"] || "—",
			previous["Test Case ID"] || "—",
			previous["Test Result"] || "—",
			previous["Evidence"] || "—",
			previous["Status"] || "Not started",
		]
		return `| ${cells.join(" | ")} |`
	})

	return `${[...header, ...body].join("\n")}\n`
}

/** Read back the evidence columns from a previously generated matrix. */
function readCarriedColumns() {
	let existing
	try {
		existing = readFileSync(RTM_PATH, "utf8")
	} catch {
		return new Map()
	}

	const carried = new Map()
	for (const row of parseMarkdownTable(existing, TABLE_ANCHOR)) {
		const id = row["Req ID"]
		if (!id) continue
		const kept = {}
		for (const column of [...CARRIED_COLUMNS, "Status"]) {
			if (row[column] && row[column] !== "—") kept[column] = row[column]
		}
		carried.set(id, kept)
	}
	return carried
}

export function buildRtm() {
	const requirements = parseRequirements()
	const register = parseTicketRegister()
	const ownerConsumer = parseOwnerConsumerTable()
	const ownership = JSON.parse(readFileSync(OWNERSHIP_PATH, "utf8"))

	const resolved = resolveOwnership({ requirements, register, ownerConsumer, ownership })
	return { ...resolved, markdown: renderMatrix(resolved.rows, readCarriedColumns()) }
}

function main() {
	const check = process.argv.includes("--check")
	const result = buildRtm()
	const problems = []

	if (result.unresolvedOrphans.length > 0) {
		problems.push(
			`${result.unresolvedOrphans.length} requirement(s) have no owning ticket and no entry in ` +
				`rtm-ownership.json → orphans: ${result.unresolvedOrphans.join(", ")}`
		)
	}
	if (result.unresolvedMultiClaim.length > 0) {
		problems.push(
			`${result.unresolvedMultiClaim.length} requirement(s) are claimed by several tickets with no ` +
				"resolution in rtm-ownership.json:\n" +
				result.unresolvedMultiClaim
					.map(entry => `      ${entry.id} → ${entry.claims.join(", ")}`)
					.join("\n")
		)
	}
	for (const clash of result.contradictions) {
		problems.push(
			`${clash.id}: rtm-ownership.json resolves to ${clash.resolved.join("+")} but TICKETS §4.1 ` +
				`requires ${clash.required.join("+")}`
		)
	}
	if (result.staleResolutions.length > 0) {
		problems.push(
			"rtm-ownership.json holds resolutions for requirements that are no longer contested: " +
				result.staleResolutions.join(", ")
		)
	}

	if (problems.length > 0) {
		console.error("RTM ownership is incomplete:\n")
		for (const problem of problems) console.error(`  ✗ ${problem}`)
		process.exit(1)
	}

	if (check) {
		const committed = readFileSync(RTM_PATH, "utf8")
		if (committed !== result.markdown) {
			console.error(`✗ ${RTM_PATH} is stale. Run: pnpm gov:rtm`)
			process.exit(1)
		}
		console.log(`✓ RTM is up to date (${result.rows.length} rows)`)
		return
	}

	writeFileSync(RTM_PATH, result.markdown)
	const provisional = result.rows.filter(row => row.status === "GOV-1-PROPOSED").length
	console.log(`✓ Wrote ${RTM_PATH}`)
	console.log(`  ${result.rows.length} rows · 0 orphans · ${provisional} provisional (pending CR sign-off)`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main()
}
