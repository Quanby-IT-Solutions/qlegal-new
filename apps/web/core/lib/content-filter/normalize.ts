type NormalizedUnit = {
	char: string
	start: number
	end: number
}

const LEET_MAP: Record<string, string> = {
	"0": "o",
	"1": "i",
	"3": "e",
	"4": "a",
	"5": "s",
	"7": "t",
	"@": "a",
	"$": "s",
}

function isWordChar(value: string): boolean {
	return /^[a-z0-9]$/.test(value)
}

function stripDiacritics(value: string): string {
	return value.normalize("NFD").replace(/\p{M}/gu, "")
}

function rawUnits(input: string): NormalizedUnit[] {
	const units: NormalizedUnit[] = []
	for (let index = 0; index < input.length; index += 1) {
		const stripped = stripDiacritics(input[index]?.toLowerCase() ?? "")
		for (const rawChar of stripped) {
			const char = LEET_MAP[rawChar] ?? rawChar
			units.push({
				char: isWordChar(char) ? char : " ",
				start: index,
				end: index + 1,
			})
		}
	}
	return units
}

function collapseRepeats(units: NormalizedUnit[]): NormalizedUnit[] {
	const collapsed: NormalizedUnit[] = []
	for (let index = 0; index < units.length; ) {
		const unit = units[index]
		if (!unit) break
		let end = index + 1
		while (end < units.length && units[end]?.char === unit.char) end += 1
		if (isWordChar(unit.char) && end - index >= 3) {
			collapsed.push({
				char: unit.char,
				start: unit.start,
				end: units[end - 1]?.end ?? unit.end,
			})
		} else {
			collapsed.push(...units.slice(index, end))
		}
		index = end
	}
	return collapsed
}

function shouldRemoveSeparator(units: NormalizedUnit[], index: number): boolean {
	const prev = units[index - 1]
	const next = units[index + 1]
	if (!prev || !next || prev.char === " " || next.char === " ") return false

	const prevPrev = units[index - 2]
	const nextNext = units[index + 2]
	return prevPrev?.char === " " || nextNext?.char === " "
}

// Keep aligned with apps/backend/src/common/content-filter/normalize.ts.
export function normalizeWithMap(input: string): { text: string; map: NormalizedUnit[] } {
	const collapsed = collapseRepeats(rawUnits(input))
	const map: NormalizedUnit[] = []

	for (let index = 0; index < collapsed.length; index += 1) {
		const unit = collapsed[index]
		if (!unit) continue
		if (unit.char === " " && shouldRemoveSeparator(collapsed, index)) continue
		if (unit.char === " " && map.at(-1)?.char === " ") {
			const last = map.at(-1)
			if (last) last.end = unit.end
			continue
		}
		map.push({ ...unit })
	}

	return {
		text: map
			.map(unit => unit.char)
			.join("")
			.trim(),
		map,
	}
}

export function normalize(input: string): string {
	return normalizeWithMap(input).text
}
