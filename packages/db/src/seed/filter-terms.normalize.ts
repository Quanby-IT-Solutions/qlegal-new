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

export function normalize(input: string): string {
	const units: string[] = []
	for (const raw of input.toLowerCase()) {
		for (const stripped of stripDiacritics(raw)) {
			const char = LEET_MAP[stripped] ?? stripped
			units.push(isWordChar(char) ? char : " ")
		}
	}

	const collapsedRepeats: string[] = []
	for (let index = 0; index < units.length; ) {
		const char = units[index]
		let end = index + 1
		while (end < units.length && units[end] === char) end += 1
		if (char && isWordChar(char) && end - index >= 3) collapsedRepeats.push(char)
		else collapsedRepeats.push(...units.slice(index, end))
		index = end
	}

	const output: string[] = []
	for (let index = 0; index < collapsedRepeats.length; index += 1) {
		const char = collapsedRepeats[index]
		if (!char) continue
		if (char === " ") {
			const prev = collapsedRepeats[index - 1]
			const next = collapsedRepeats[index + 1]
			const inSeparatedLetters =
				Boolean(prev && next && prev !== " " && next !== " ") &&
				(collapsedRepeats[index - 2] === " " || collapsedRepeats[index + 2] === " ")
			if (inSeparatedLetters) continue
			if (output.at(-1) === " ") continue
		}
		output.push(char)
	}

	return output.join("").trim()
}
