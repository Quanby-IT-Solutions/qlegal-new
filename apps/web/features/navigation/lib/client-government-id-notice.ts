/** An ENP is related when they are assigned or have an active offer. Open-pool browsers are not. */
export function enpIsRelatedToClientGovernmentId(input: {
	viewerUserId: string
	enpId: string | null | undefined
	offers?: { enpId: string; status: string }[] | null
}): boolean {
	if (input.enpId && input.enpId === input.viewerUserId) return true
	return (input.offers ?? []).some(
		offer => offer.enpId === input.viewerUserId && offer.status === "active"
	)
}
