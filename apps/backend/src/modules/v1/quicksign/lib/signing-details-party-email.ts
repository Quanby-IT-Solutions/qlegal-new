/**
 * After the ENP corrects a guest invite email, the same person's party email on the uploaded
 * document's signing details is updated too, so later reads (to-sign, viewers) stay in step.
 * Returns the updated details, or null when no added party used the old email.
 * Party 0 is the booking client and is matched by account, never by email, so it is skipped.
 */
export function replacePartyEmailInSigningDetails<T>(
	details: T,
	oldEmail: string,
	newEmail: string
): T | null {
	const from = oldEmail.trim().toLowerCase()
	const to = newEmail.trim().toLowerCase()
	if (!details || !from || !to || from === to) return null
	const parties = (details as { parties?: unknown }).parties
	if (!Array.isArray(parties)) return null
	let changed = false
	const nextParties = parties.map((party: unknown, index: number) => {
		if (index === 0 || !party || typeof party !== "object") return party
		const email = (party as { email?: unknown }).email
		if (typeof email !== "string" || email.trim().toLowerCase() !== from) return party
		changed = true
		return { ...(party as object), email: to }
	})
	if (!changed) return null
	return { ...(details as object), parties: nextParties } as T
}
