/**
 * Parsers for the Terms of Reference (docs/product/qlegal-mobile-client-tor.md).
 *
 * GOV-1 owns the Annex C initialisation, and Annex C demands one row per MUST
 * requirement with no orphan rows at any milestone. That is only checkable if the
 * requirement inventory and the Annex F ownership claims are derived from the TOR
 * itself rather than transcribed by hand.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

export const TOR_PATH = join(REPO_ROOT, "docs", "product", "qlegal-mobile-client-tor.md")
export const TICKETS_PATH = join(REPO_ROOT, "docs", "TICKETS.md")
export const GOVERNANCE_DIR = join(REPO_ROOT, "docs", "governance")

/**
 * Requirement ID families carried in the RTM, with the class Annex C reports them under.
 * `AC-*`, `OBJ-*`, `D-*` and `INT-*` are not "MUST requirements" in the RFC 2119 sense, but
 * Annex F assigns each an owning ticket, so they are traced in the same matrix under a
 * distinct class. Filtering to class "Requirement" yields the strict Annex C set.
 */
export const ID_CLASSES = [
	{ pattern: /^FR-[A-Z]+(?:-RES)?-\d+$/, class: "Requirement", family: "Functional" },
	{ pattern: /^SF-\d+$/, class: "Requirement", family: "Senior-friendly" },
	{ pattern: /^SEC-\d+$/, class: "Requirement", family: "Security & privacy" },
	{ pattern: /^TS-\d+$/, class: "Requirement", family: "Technical scope" },
	{ pattern: /^DES-\d+$/, class: "Requirement", family: "Design" },
	{ pattern: /^PERF-\d+$/, class: "Requirement", family: "Performance" },
	{ pattern: /^NFR-[A-Z]+-\d+$/, class: "Requirement", family: "Non-functional" },
	{ pattern: /^AC-[A-Z]-\d+$/, class: "Acceptance criterion", family: "Acceptance" },
	{ pattern: /^OBJ-\d+$/, class: "Objective", family: "Objective" },
	{ pattern: /^D-\d+$/, class: "Deliverable", family: "Deliverable" },
	{ pattern: /^INT-\d+$/, class: "Integration", family: "Integration" },
]

const ID_TOKEN = String.raw`(?:FR-[A-Z]+(?:-RES)?-\d+|SF-\d+|SEC-\d+|TS-\d+|DES-\d+|PERF-\d+|NFR-[A-Z]+-\d+|AC-[A-Z]-\d+|OBJ-\d+|D-\d+|INT-\d+)`

export function classifyId(id) {
	return ID_CLASSES.find(entry => entry.pattern.test(id)) ?? null
}

/** Split an ID into its alphabetic prefix and zero-padded numeric tail. */
function splitId(id) {
	const match = /^(.*?)-(\d+)$/.exec(id)
	if (!match) return null
	return { prefix: match[1], width: match[2].length, number: Number(match[2]) }
}

function formatId(prefix, number, width) {
	return `${prefix}-${String(number).padStart(width, "0")}`
}

/**
 * Expand the shorthand Annex F uses in its "TOR requirements owned" column into explicit IDs.
 *
 * Handles the four notations actually present in the TOR:
 *   `TS-01..05`            range, tail-only upper bound
 *   `D-17..D-21`           range, fully qualified upper bound
 *   `NFR-LOC-03/04`        slash continuation
 *   `FR-AU-01, 04, 05, 08` bare numeric continuation of the preceding prefix
 *
 * Markdown emphasis, parenthetical qualifiers and prose are ignored.
 */
export function expandClaimList(raw) {
	const text = raw
		.replace(/\*\*/g, "")
		.replace(/\([^)]*\)/g, " ")
		// Prose cross-references carry their own numbers ("Sec. 10.4, 10.5", "Annex A-2",
		// "open item #24"); drop them so they cannot be read as requirement IDs.
		.replace(/\bSec\.\s*[\d.]+/g, " ")
		.replace(/\bAnnex\s+[A-Z](?:-\d)?/g, " ")
		.replace(/\bopen item\s*#\d+/gi, " ")
	const ids = []
	let prefix = null
	let width = 2

	// Longest-first so `A..B` and `A/B` win over the bare ID inside them.
	const token = new RegExp(
		[
			String.raw`(${ID_TOKEN})\s*\.\.\s*(${ID_TOKEN}|\d+)`,
			String.raw`(${ID_TOKEN})((?:\s*/\s*\d+)+)`,
			String.raw`(${ID_TOKEN})`,
			String.raw`(?<=[,;]\s{0,4})(\d{2})(?![\d.\-])`,
		].join("|"),
		"g"
	)

	for (const match of text.matchAll(token)) {
		const [, rangeStart, rangeEnd, slashBase, slashTail, single, bare] = match

		if (rangeStart) {
			const from = splitId(rangeStart)
			const to = /^\d+$/.test(rangeEnd) ? { number: Number(rangeEnd) } : splitId(rangeEnd)
			if (!from || !to) continue
			prefix = from.prefix
			width = from.width
			for (let n = from.number; n <= to.number; n++) ids.push(formatId(prefix, n, width))
			continue
		}

		if (slashBase) {
			const base = splitId(slashBase)
			if (!base) continue
			prefix = base.prefix
			width = base.width
			ids.push(slashBase)
			for (const part of slashTail.split("/").slice(1)) {
				ids.push(formatId(prefix, Number(part.trim()), width))
			}
			continue
		}

		if (single) {
			const parsed = splitId(single)
			if (parsed) {
				prefix = parsed.prefix
				width = parsed.width
			}
			ids.push(single)
			continue
		}

		if (bare && prefix) ids.push(formatId(prefix, Number(bare), width))
	}

	return [...new Set(ids)]
}

/** Collapse a requirement statement into a one-line RTM summary. */
function summarise(text) {
	const flat = text
		.replace(/\*\*/g, "")
		.replace(/`/g, "")
		// Some TOR tables carry extra columns (e.g. the INT-* table's Purpose / Client Provides).
		// Fold them into one line: a literal pipe would otherwise have to survive escaping through
		// the generated matrix and back out again on the next carry-forward read.
		.replace(/\s*\|\s*/g, " — ")
		.replace(/\s+/g, " ")
		.trim()
	if (flat.length <= 160) return flat
	const cut = flat.slice(0, 160)
	const boundary = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "))
	return `${(boundary > 80 ? cut.slice(0, boundary) : cut).trim()}…`
}

/**
 * Inventory every uniquely numbered TOR item, from the two shapes the document uses:
 * requirement table rows (`| SF-01 | … |`) and per-screen sections (`### FR-ON-01 — …`).
 * Annex F's own tables are excluded — they restate ownership, they do not define requirements.
 */
export function parseRequirements(torText = readFileSync(TOR_PATH, "utf8")) {
	const body = torText.split("## Annex F — Work Breakdown and Build Sequence")[0]
	const lines = body.split("\n")
	const requirements = new Map()
	let section = ""

	const rowPattern = new RegExp(String.raw`^\|\s*(${ID_TOKEN})\s*\|\s*(.+?)\s*\|\s*$`)
	const headingPattern = new RegExp(String.raw`^#{1,4}\s+(${ID_TOKEN})\s+[—-]\s+(.+)$`)
	const sectionPattern = /^#{1,3}\s+(?:Annex\s+)?([\dA-Z][\d.]*)\s*[—-]?\s*(.*)$/

	for (const line of lines) {
		const sectionMatch = sectionPattern.exec(line)
		if (sectionMatch && !headingPattern.test(line)) {
			section = sectionMatch[1].replace(/\.$/, "")
			continue
		}

		const heading = headingPattern.exec(line)
		if (heading) {
			// A per-screen section: the heading names the requirement, the table beneath details it.
			if (!requirements.has(heading[1])) {
				requirements.set(heading[1], {
					id: heading[1],
					section,
					summary: summarise(heading[2]),
				})
			}
			continue
		}

		const row = rowPattern.exec(line)
		if (row && classifyId(row[1]) && !requirements.has(row[1])) {
			requirements.set(row[1], { id: row[1], section, summary: summarise(row[2]) })
		}
	}

	for (const requirement of requirements.values()) {
		const classified = classifyId(requirement.id)
		requirement.class = classified.class
		requirement.family = classified.family
	}

	return requirements
}

/** Parse the Annex F.2 ticket register into ticket → claimed requirement IDs. */
export function parseTicketRegister(torText = readFileSync(TOR_PATH, "utf8")) {
	const annexF = torText.split("### F.2 Ticket register")[1]
	if (!annexF) throw new Error("Annex F.2 ticket register not found in the TOR")

	const register = new Map()
	for (const line of annexF.split("\n")) {
		if (line.startsWith("### ") && !line.includes("F.2")) break
		const row = /^\|\s*([A-Z]{2,4}-\d+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(line)
		if (!row) continue
		register.set(row[1], { ticket: row[1], title: row[2], claims: expandClaimList(row[3]) })
	}

	if (register.size === 0) throw new Error("Annex F.2 ticket register parsed as empty")
	return register
}

/**
 * Parse the owner-vs-consumer table in TICKETS.md §4.1. That table is the ticket package's
 * own resolution of shared requirements; the RTM must not contradict it.
 */
export function parseOwnerConsumerTable(ticketsText = readFileSync(TICKETS_PATH, "utf8")) {
	const section = ticketsText.split("### 4.1 Owner vs consumer")[1]
	if (!section) throw new Error("TICKETS.md §4.1 owner-vs-consumer table not found")

	const rows = new Map()
	for (const line of section.split("\n")) {
		if (line.startsWith("---") && rows.size > 0) break
		const row = /^\|\s*(FR-[A-Z0-9.\-]+)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(line)
		if (!row) continue
		// The ID cell may itself be a range, e.g. `FR-DEL-01..05`.
		for (const id of expandClaimList(row[1])) {
			rows.set(id, {
				id,
				owners: [...row[2].matchAll(/\b([A-Z]{2,4}-\d+)\b/g)].map(m => m[1]),
				consumers: [...row[3].matchAll(/\b([A-Z]{2,4}-\d+)\b/g)].map(m => m[1]),
				note: row[4],
			})
		}
	}

	if (rows.size === 0) throw new Error("TICKETS.md §4.1 table parsed as empty")
	return rows
}

/** Parse a pipe table out of a governance markdown document by its heading anchor. */
export function parseMarkdownTable(text, anchor) {
	const section = text.split(anchor)[1]
	if (!section) throw new Error(`Section not found: ${anchor}`)

	const rows = []
	let header = null
	for (const line of section.split("\n")) {
		const trimmed = line.trim()
		if (!trimmed.startsWith("|")) {
			if (header) break
			continue
		}
		const cells = trimmed
			.slice(1, -1)
			.split(/(?<!\\)\|/)
			.map(cell => cell.trim().replace(/\\\|/g, "|"))
		if (!header) {
			header = cells
			continue
		}
		if (cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue
		rows.push(Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])))
	}

	return rows
}

export const ID_TOKEN_PATTERN = ID_TOKEN
