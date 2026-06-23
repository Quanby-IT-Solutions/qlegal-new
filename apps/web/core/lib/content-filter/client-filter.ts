import { normalizeWithMap } from "./normalize"

export type ClientFilterTerm = {
	normalized: string
	action: "mask" | "block"
	category: "profanity" | "slur" | "competitor"
}

export type ClientFilterVerdict = {
	blocked: string[]
	maskedText: string
	masked: boolean
}

function isWordChar(value: string | undefined): boolean {
	return typeof value === "string" && /^[a-z0-9]$/.test(value)
}

function hasWordBoundary(text: string, start: number, end: number): boolean {
	return !isWordChar(text[start - 1]) && !isWordChar(text[end])
}

export function scan(text: string, terms: ClientFilterTerm[]): ClientFilterVerdict {
	const normalized = normalizeWithMap(text)
	const blocked = new Set<string>()
	const ranges: Array<{ start: number; end: number }> = []

	for (const term of terms) {
		const normalizedTerm = term.normalized.trim()
		if (!normalizedTerm) continue

		const matches = findMatches(normalized.text, normalizedTerm, term.action)
		for (const match of matches) {
			if (term.action === "block") {
				blocked.add(normalizedTerm)
				continue
			}

			const first = normalized.map[match.start]
			const last = normalized.map[match.end - 1]
			if (first && last) ranges.push({ start: first.start, end: last.end })
		}
	}

	if (ranges.length === 0) {
		return { blocked: Array.from(blocked), maskedText: text, masked: false }
	}

	const chars = Array.from(text)
	for (const range of mergeRanges(ranges)) {
		for (let index = range.start; index < range.end; index += 1) {
			if (chars[index] && !/\s/.test(chars[index] ?? "")) chars[index] = "*"
		}
	}

	return { blocked: Array.from(blocked), maskedText: chars.join(""), masked: true }
}

function findMatches(
	normalizedText: string,
	normalizedTerm: string,
	action: ClientFilterTerm["action"]
): Array<{ start: number; end: number }> {
	const matches: Array<{ start: number; end: number }> = []
	let cursor = 0
	while (cursor < normalizedText.length) {
		const start = normalizedText.indexOf(normalizedTerm, cursor)
		if (start === -1) break
		const end = start + normalizedTerm.length
		if (hasWordBoundary(normalizedText, start, end)) matches.push({ start, end })
		cursor = start + 1
	}

	if (matches.length > 0 || action !== "block" || normalizedTerm.length < 4) return matches

	const start = normalizedText.indexOf(normalizedTerm)
	return start === -1 ? [] : [{ start, end: start + normalizedTerm.length }]
}

function mergeRanges(
	ranges: Array<{ start: number; end: number }>
): Array<{ start: number; end: number }> {
	const sorted = [...ranges].sort((a, b) => a.start - b.start)
	const merged: Array<{ start: number; end: number }> = []

	for (const range of sorted) {
		const previous = merged.at(-1)
		if (!previous || range.start > previous.end) {
			merged.push({ ...range })
			continue
		}
		previous.end = Math.max(previous.end, range.end)
	}

	return merged
}
