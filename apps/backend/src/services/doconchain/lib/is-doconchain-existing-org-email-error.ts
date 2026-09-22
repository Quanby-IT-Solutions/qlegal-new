/**
 * DocOnChain rejects add/auto-join when the email already belongs to the parent
 * or another org. Message wording varies slightly across environments.
 */
export function isDoconchainExistingOrganizationEmailError(err: unknown): boolean {
	const message = err instanceof Error ? err.message : String(err)
	return (
		/email that already exist in (?:your or )?another organization/i.test(message) ||
		/cannot add an email that already exist/i.test(message)
	)
}
