/**
 * Thrown after add + move fallbacks all fail: the email is not on the parent roster or any
 * sibling sub-org, so it is registered in a DocOnChain organization we cannot see or move.
 */
export class DoconchainEmailInForeignOrganizationError extends Error {
	constructor(readonly email: string) {
		super(
			`${email} is already registered with a signing-service organization outside Quanby Legal, so it can't be added to this sub-organization. Ask that organization to release the email, or use a different email.`
		)
		this.name = "DoconchainEmailInForeignOrganizationError"
	}
}

/**
 * DocOnChain rejects add/auto-join when the email already belongs to the parent
 * or another org. Message wording varies slightly across environments.
 */
export function isDoconchainExistingOrganizationEmailError(err: unknown): boolean {
	if (err instanceof DoconchainEmailInForeignOrganizationError) return true
	const message = err instanceof Error ? err.message : String(err)
	return (
		/email that already exist in (?:your or )?another organization/i.test(message) ||
		/cannot add an email that already exist/i.test(message)
	)
}
