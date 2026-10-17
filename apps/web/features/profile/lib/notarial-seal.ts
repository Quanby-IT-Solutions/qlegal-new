const SEAL_FONT = "Arial, Helvetica, sans-serif"

/**
 * Sample letterhead is 357×101. Positions below are in those pixels.
 * The download is rendered at 8× so it stays sharp.
 */
export const NOTARIAL_SEAL_SCALE = 8
export const NOTARIAL_SEAL_WIDTH = 357 * NOTARIAL_SEAL_SCALE
export const NOTARIAL_SEAL_HEIGHT = 101 * NOTARIAL_SEAL_SCALE

export const NOTARIAL_SEAL_ARTWORK_SRC = "/registry/enp-letterhead-seal.png"

/** Generational suffixes. A lone "I" is left alone so it is not pulled off a name. */
const ROMAN_NUMERAL_SUFFIX = /^(?:ii|iii|iv|vi|vii|viii|ix|x|xi|xii)$/i

export function formatNotarialSealDisplayName(name: string): string {
	const stripped = name.replace(/^atty\.?\s+/i, "").trim()
	if (!stripped) return "Electronic Notary Public"
	const given: string[] = []
	const suffixes: string[] = []
	for (const word of stripped.split(/\s+/).filter(Boolean)) {
		if (ROMAN_NUMERAL_SUFFIX.test(word)) {
			suffixes.push(word.toUpperCase())
			continue
		}
		given.push(word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
	}
	return [...given, ...suffixes].join(" ")
}

export function notarialSealCaptionLines(rollNumber: string): [string, string, string] {
	return [
		`Roll No. ${rollNumber.trim()}`,
		"Electronic Notary Public",
		"Republic of the Philippines",
	]
}

export function buildEnpVerificationUrl(appUrl: string, userId: string): string {
	const base = appUrl.replace(/\/$/, "")
	return `${base}/verify/enp/${encodeURIComponent(userId.trim())}`
}

export function notarialSealFileSlug(name: string): string {
	return (
		name
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 48) || "enp"
	)
}

export function sealFont(weight: 400 | 700, size: number): string {
	return `${weight} ${size}px ${SEAL_FONT}`
}
