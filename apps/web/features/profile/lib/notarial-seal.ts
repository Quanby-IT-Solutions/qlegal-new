const SEAL_FONT = '"Times New Roman", Times, serif'

/**
 * A.M. No. 24-10-14-SC, Rule IX: 3 inches by 1.5 inches, Times New Roman, 12-point.
 * Drawn at 300 DPI. The profile shows it at 3 by 1.5 inches.
 */
export const NOTARIAL_SEAL_DPI = 300
export const NOTARIAL_SEAL_WIDTH = 3 * NOTARIAL_SEAL_DPI
export const NOTARIAL_SEAL_HEIGHT = 1.5 * NOTARIAL_SEAL_DPI
/** 12-point type at {@link NOTARIAL_SEAL_DPI}. */
export const NOTARIAL_SEAL_FONT_PX = (12 / 72) * NOTARIAL_SEAL_DPI

export const NOTARIAL_SEAL_ARTWORK_SRC = "/registry/enp-letterhead-seal.png"

/** Generational suffixes. A lone "I" is left alone so it is not pulled off a name. */
const ROMAN_NUMERAL_SUFFIX = /^(?:ii|iii|iv|vi|vii|viii|ix|x|xi|xii)$/i

/**
 * The seal prints the profile Full Name. First name and surname are only a fallback
 * when that name is blank. A suffix stored apart from the full name is kept.
 */
export function notarialSealNameFromProfile(profile: {
	name?: string | null
	firstName?: string | null
	lastName?: string | null
	nameSuffix?: string | null
}): string {
	const profileName = profile.name?.trim() ?? ""
	const suffix = profile.nameSuffix?.trim() ?? ""
	const source = profileName
		? suffix && !profileName.split(/\s+/).some(word => word.toLowerCase() === suffix.toLowerCase())
			? `${profileName} ${suffix}`
			: profileName
		: [profile.firstName, profile.lastName, suffix].filter(Boolean).join(" ")
	return formatNotarialSealDisplayName(source)
}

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
