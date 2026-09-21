#!/usr/bin/env node
/**
 * SF-15 readability gate — SUP-1's third acceptance criterion.
 *
 * *"Given the readability report, when run over help content, then Grade 5–6 level is met."*
 * The criterion names a report, so this builds one rather than leaving the level to
 * judgement. It computes **Flesch–Kincaid Grade Level** over the SUP-1 help strings in the
 * LOC-1 catalogue and fails when any entry reads above the ceiling.
 *
 * ## Why Flesch–Kincaid, and what it cannot do
 *
 * FKGL is `0.39 × (words/sentences) + 11.8 × (syllables/words) − 15.59`. It measures two
 * things only: sentence length and syllable count. It cannot tell whether "jurat" was
 * explained, and it happily passes a short sentence made of jargon — which is why DES-32
 * still routes the copy through the Client-approved Copy Deck, and why this gate is a floor
 * rather than a verdict.
 *
 * What it *is* good at is catching the thing that actually happens: a well-meaning sentence
 * that grows two subordinate clauses during review. That is the regression this stops.
 *
 * ## Ceiling
 *
 * SF-15 asks for Grade 5–6. The gate fails above **6.5** — the top of the band plus the
 * half-grade of noise inherent in a syllable heuristic, so a sentence sitting legitimately
 * at "Grade 6" does not fail on a counting artefact. Anything above that is a real drift.
 */
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const CATALOGUE = join(ROOT, "apps/mobile/lib/core/l10n/arb/app_en.arb")

/** The band SF-15 names, plus half a grade of counting noise. */
export const GRADE_CEILING = 6.5

/** Keys whose text is help content. SUP-1 owns them; the prefix is the contract. */
export const HELP_KEY_PATTERN = /^help[A-Z]/

/**
 * The shortest text worth grading.
 *
 * **Flesch–Kincaid is calibrated for prose and is nonsense on a label.** "Settings" scores
 * Grade 8.4 — one three-syllable word divided by one notional sentence — and "Is online
 * notarization legal?" scores 15.5. Neither number says anything about whether a person can
 * read it; both are artefacts of dividing by a sentence count of one.
 *
 * So headings, questions and button labels are excluded, and the rule is a **word count**
 * rather than a hand-maintained skip list: a list is a place to hide a sentence that failed.
 * Twenty words is roughly two ordinary sentences — below that the formula has too little to
 * work with, above it a real drift shows up.
 *
 * Excluded entries are counted and reported, never silently dropped.
 */
export const MINIMUM_WORDS_TO_GRADE = 20

/**
 * Syllables in an English word, by the standard vowel-group heuristic.
 *
 * Deliberately simple and deliberately documented as approximate: every FKGL implementation
 * makes a different guess here, so a number from this gate is comparable with itself over
 * time and not with a number from a different tool.
 */
export function syllables(word) {
	const clean = word.toLowerCase().replace(/[^a-z]/g, "")
	if (clean.length === 0) return 0
	if (clean.length <= 3) return 1
	const trimmed = clean
		// Silent trailing "e", but not in "-le" ("simple" is two syllables, not one).
		.replace(/(?:[^laeiouy]es|[^laeiouy]e)$/, "")
		.replace(/^y/, "")
	const groups = trimmed.match(/[aeiouy]{1,2}/g)
	return Math.max(1, groups ? groups.length : 1)
}

/** Sentences, counted by terminal punctuation. An entry with none counts as one. */
export function sentences(text) {
	const parts = text
		.split(/[.!?]+/)
		.map(part => part.trim())
		.filter(Boolean)
	return Math.max(1, parts.length)
}

export function words(text) {
	return text
		.replace(/[—–-]/g, " ")
		.split(/\s+/)
		.map(w => w.replace(/[^A-Za-z']/g, ""))
		.filter(Boolean)
}

/** Flesch–Kincaid Grade Level. */
export function gradeLevel(text) {
	const wordList = words(text)
	if (wordList.length === 0) return 0
	const sentenceCount = sentences(text)
	const syllableCount = wordList.reduce((sum, w) => sum + syllables(w), 0)
	return (
		0.39 * (wordList.length / sentenceCount) +
		11.8 * (syllableCount / wordList.length) -
		15.59
	)
}

/** Every help string in the catalogue, as {key, text}. */
export function helpStrings(catalogue) {
	return Object.entries(catalogue)
		.filter(([key, value]) => HELP_KEY_PATTERN.test(key) && typeof value === "string")
		.map(([key, text]) => ({ key, text }))
}

/** The report: every entry with its grade, worst first. */
export function report(catalogue, ceiling = GRADE_CEILING) {
	const all = helpStrings(catalogue).map(({ key, text }) => ({
		key,
		text,
		wordCount: words(text).length,
	}))
	const short = all.filter(row => row.wordCount < MINIMUM_WORDS_TO_GRADE)
	const rows = all
		.filter(row => row.wordCount >= MINIMUM_WORDS_TO_GRADE)
		.map(row => ({ ...row, grade: gradeLevel(row.text) }))
		.sort((a, b) => b.grade - a.grade)
	return { rows, short, failures: rows.filter(row => row.grade > ceiling) }
}

function main() {
	const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"))
	const { rows, short, failures } = report(catalogue)

	if (rows.length === 0) {
		console.error("✗ SF-15 readability gate found no help content to measure")
		process.exit(1)
	}

	const average = rows.reduce((sum, row) => sum + row.grade, 0) / rows.length
	if (failures.length > 0) {
		console.error("✗ SF-15 readability gate failed\n")
		console.error(`  Ceiling: Grade ${GRADE_CEILING}. ${failures.length} entry(ies) above it:\n`)
		for (const row of failures) {
			console.error(`    ✗ ${row.key} — Grade ${row.grade.toFixed(1)}`)
			console.error(`      ${row.text.slice(0, 110)}${row.text.length > 110 ? "…" : ""}`)
		}
		console.error("\n  Shorten the sentences, or use shorter words. Splitting one sentence")
		console.error("  in two is usually the whole fix.")
		process.exit(1)
	}

	console.log(
		`✓ SF-15 — ${rows.length} help passage(s) graded, average Grade ${average.toFixed(1)}, ` +
			`worst Grade ${rows[0].grade.toFixed(1)} (ceiling ${GRADE_CEILING})`
	)
	// Never a silent exclusion: a reader has to see that headings were not graded, and how
	// many of them there were.
	console.log(
		`  ${short.length} heading(s) and label(s) under ${MINIMUM_WORDS_TO_GRADE} words ` +
			`not graded — the formula is nonsense on a label (see the note in this file).`
	)
}

if (process.argv[1] && process.argv[1].endsWith("readability-gate.mjs")) main()
