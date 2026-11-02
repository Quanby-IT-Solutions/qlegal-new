/** True for the session notary, including an added party whose role is ENP. */
export function isNotarialNotaryRole(role: string | null | undefined): boolean {
	const value = role?.trim() ?? ""
	return /\bnotary\b/i.test(value) || /^enp$/i.test(value)
}

/** True for a witness. Does not match a role that merely contains those letters inside another word. */
export function isNotarialWitnessRole(role: string | null | undefined): boolean {
	return /\bwitness\b/i.test(role ?? "")
}

/**
 * Principals are everyone who signs as a client. ENP and witness parties are excluded,
 * so an added ENP is not written into the notarial book as a principal.
 */
export function isNotarialPrincipalRole(role: string | null | undefined): boolean {
	const value = role?.trim() ?? ""
	if (!value) return false
	return !isNotarialNotaryRole(value) && !isNotarialWitnessRole(value)
}

/** Book and registry label for a stored party role. */
export function notarialRegisterRoleLabel(
	role: string | null | undefined
): "Notary" | "Witness" | "Principal" {
	if (isNotarialNotaryRole(role)) return "Notary"
	if (isNotarialWitnessRole(role)) return "Witness"
	return "Principal"
}
