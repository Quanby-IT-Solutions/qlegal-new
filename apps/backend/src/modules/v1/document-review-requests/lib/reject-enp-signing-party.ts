import { ORPCError } from "@orpc/server"

import { enpSigningPartyRoleMessage } from "@repo/contracts"

type SigningPartyRoleInput = {
	parties?: ReadonlyArray<unknown> | null
} | null

/**
 * Create and update payloads may only assign client or witness.
 * oRPC already rejects `enp` on the contract. This is the service check for
 * callers that reach the handler with a raw role.
 */
export function assertNoEnpSigningPartyRoles(input: {
	documentSigningDetails?: SigningPartyRoleInput
	documents?: ReadonlyArray<{ signingDetails?: SigningPartyRoleInput }>
}): void {
	const details = [
		input.documentSigningDetails,
		...(input.documents ?? []).map(document => document.signingDetails),
	]
	for (const detail of details) {
		const message = enpSigningPartyRoleMessage(detail)
		if (message) throw new ORPCError("BAD_REQUEST", { message })
	}
}
