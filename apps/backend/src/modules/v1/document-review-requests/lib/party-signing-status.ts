import { ORPCError } from "@orpc/server"

const PARTY_SIGNING_STATUSES = new Set(["pre_signed", "to_sign"])

/**
 * Pre-signed uploads with multiple parties must name each party's status.
 * Other flows ignore the field. An unknown value is rejected in every flow.
 */
export function assertPartySigningStatuses(
	details:
		| {
				mode?: string | null
				partyStructure?: string | null
				parties?: ReadonlyArray<{ signingStatus?: string | null }> | null
		  }
		| null
		| undefined
): void {
	if (!details) return
	const applies = details.mode === "pre_signed" && details.partyStructure === "multiple"
	const parties = details.parties ?? []
	parties.forEach((party, index) => {
		const status = party.signingStatus ?? null
		if (status !== null && !PARTY_SIGNING_STATUSES.has(status)) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Party ${index + 1}: signing status must be pre_signed or to_sign.`,
			})
		}
		if (applies && status !== "pre_signed" && status !== "to_sign") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Party ${index + 1}: signing status must be pre_signed or to_sign.`,
			})
		}
	})
}
