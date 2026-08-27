/**
 * Shared parsing for the REL-1 mobile quality gates.
 *
 * NFR-REL-03 ("zero errors and zero **new** warnings") and NFR-REL-04 (70% business-logic
 * coverage) are both differential requirements: they compare the current build against a
 * recorded state. That state has to live in the repo, and the comparison has to be mechanical,
 * or "zero new warnings" degrades into "nobody counted".
 */
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..")
export const MOBILE_DIR = join(REPO_ROOT, "apps", "mobile")

export const ANALYSIS_BASELINE_PATH = join(MOBILE_DIR, "analysis_baseline.json")
export const COVERAGE_GATE_PATH = join(MOBILE_DIR, "coverage_gate.json")
export const LCOV_PATH = join(MOBILE_DIR, "coverage", "lcov.info")

/**
 * `dart analyze --format=machine` emits one pipe-delimited record per issue:
 *   SEVERITY|TYPE|CODE|ABSOLUTE_PATH|LINE|COLUMN|LENGTH|MESSAGE
 * Line and column are deliberately dropped from the fingerprint — an unrelated edit above an
 * issue shifts every line below it, and a gate that fires on that trains people to ignore it.
 */
export function parseAnalyzerOutput(raw, rootDir = MOBILE_DIR) {
	const issues = []
	for (const line of raw.split("\n")) {
		const parts = line.split("|")
		if (parts.length < 8) continue
		const [severity, type, code, path] = parts
		if (!/^(INFO|WARNING|ERROR)$/.test(severity)) continue
		issues.push({
			severity,
			type,
			code,
			file: relative(rootDir, resolve(path)),
			message: parts.slice(7).join("|").trim(),
		})
	}
	return issues
}

/** Stable identity for an analyzer issue: what it is, and which file it is in. */
export function fingerprint(issue) {
	return `${issue.severity}|${issue.code}|${issue.file}`
}

/** Collapse issues into { fingerprint: count }, which is what the baseline stores. */
export function tally(issues) {
	const counts = {}
	for (const issue of issues) {
		const key = fingerprint(issue)
		counts[key] = (counts[key] ?? 0) + 1
	}
	return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))
}

export function runAnalyzer(cwd = MOBILE_DIR) {
	// `dart analyze` exits non-zero whenever it finds anything, so a non-zero status is expected
	// and carries no information beyond "there is output to read".
	try {
		return execFileSync("dart", ["analyze", "--format=machine"], {
			cwd,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
	} catch (error) {
		if (typeof error.stdout === "string") return error.stdout
		throw error
	}
}

/**
 * Compare a fresh tally against the recorded baseline.
 *
 * Errors are never baselined: NFR-REL-03 says zero errors, full stop. Warnings and infos are
 * allowed to persist at their recorded count but may never grow, and a fingerprint that has
 * disappeared is reported so the baseline can be tightened rather than left to rot.
 */
export function diffAgainstBaseline(current, baseline) {
	const introduced = []
	const worsened = []
	const resolved = []

	for (const [key, count] of Object.entries(current)) {
		const [severity] = key.split("|")
		const allowed = baseline[key] ?? 0

		if (severity === "ERROR") {
			introduced.push({ key, count, allowed: 0 })
			continue
		}
		if (allowed === 0) introduced.push({ key, count, allowed })
		else if (count > allowed) worsened.push({ key, count, allowed })
	}

	for (const [key, allowed] of Object.entries(baseline)) {
		const count = current[key] ?? 0
		if (count < allowed) resolved.push({ key, count, allowed })
	}

	return { introduced, worsened, resolved, clean: introduced.length === 0 && worsened.length === 0 }
}

/** Parse an lcov report into { file, hit, found } records. */
export function parseLcov(raw) {
	const records = []
	let file = null
	let found = 0
	let hit = 0

	for (const line of raw.split("\n")) {
		if (line.startsWith("SF:")) {
			file = line.slice(3).trim()
			found = 0
			hit = 0
		} else if (line.startsWith("DA:")) {
			const [, executions] = line.slice(3).split(",")
			found += 1
			if (Number(executions) > 0) hit += 1
		} else if (line.startsWith("end_of_record") && file) {
			records.push({ file, found, hit })
			file = null
		}
	}

	return records
}

/** Glob-ish matcher supporting the `**` and `*` forms used in coverage_gate.json. */
export function matchesAny(path, patterns) {
	return patterns.some(pattern => {
		const expression = pattern
			.replace(/[.+^${}()|[\]\\]/g, "\\$&")
			.replace(/\*\*\//g, "(?:.*/)?")
			.replace(/\*\*/g, ".*")
			.replace(/(?<!\.)\*/g, "[^/]*")
		return new RegExp(`^${expression}$`).test(path)
	})
}

/**
 * Split coverage into the two populations NFR-REL-04 names: business-logic units, which carry
 * the 70% threshold, and UI, which is covered by widget tests per screen instead. Generated
 * sources are excluded from both — counting freezed/riverpod output would let a code generator
 * lift the number without a single test being written.
 */
export function classifyCoverage(records, config) {
	const businessLogic = []
	const ui = []
	const excluded = []

	for (const record of records) {
		if (matchesAny(record.file, config.exclude)) excluded.push(record)
		else if (matchesAny(record.file, config.uiPatterns)) ui.push(record)
		else businessLogic.push(record)
	}

	return { businessLogic, ui, excluded }
}

export function percentage(records) {
	const found = records.reduce((total, record) => total + record.found, 0)
	const hit = records.reduce((total, record) => total + record.hit, 0)
	if (found === 0) return { found: 0, hit: 0, pct: 100 }
	return { found, hit, pct: Math.round((hit / found) * 1000) / 10 }
}

export function readJson(path) {
	return JSON.parse(readFileSync(path, "utf8"))
}
