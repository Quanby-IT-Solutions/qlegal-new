/** Better Auth email for the landing-page secretary username `secretary`. */
export const SECRETARY_LANDING_EMAIL = "secretary@qlegal.local"

export function resolveSecretaryLandingEmail(username: string): string {
	const trimmed = username.trim()
	if (trimmed.includes("@")) return trimmed.toLowerCase()
	if (trimmed.toLowerCase() === "secretary") return SECRETARY_LANDING_EMAIL
	return `${trimmed.toLowerCase()}@qlegal.local`
}
