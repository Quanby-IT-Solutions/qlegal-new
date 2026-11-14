/**
 * Reconcile must create missing mixed `to_sign` MSR rows, but must not
 * clobber a live signature already recorded from DocOnChain. Wiping
 * `signed` back to `pending` keeps that party as Current and blocks the ENP.
 */
export function mixedToSignReconcileFields(existingStatus: string | null | undefined): {
	status?: "pending"
	signedAt?: null
} {
	if (existingStatus === "signed") return {}
	return { status: "pending", signedAt: null }
}
