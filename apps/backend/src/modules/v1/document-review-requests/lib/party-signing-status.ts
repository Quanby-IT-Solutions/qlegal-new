import { ORPCError } from "@orpc/server"

const PARTY_SIGNING_STATUSES = new Set(["pre_signed", "to_sign"])

/**
 * Pre-signed uploads with multiple parties must name each party's status.
 * Other flows ignore the field. An unknown value is rejected in every flow.
 * A hybrid document must name every signer's mode (IEN or REN).
 */
export function assertPartySigningStatuses(
	details:
		| {
				mode?: string | null
				partyStructure?: string | null
				notarizationMode?: string | null
				parties?: ReadonlyArray<{
					signingStatus?: string | null
					appearanceMode?: string | null
					requesterOnly?: boolean | null
				}> | null
		  }
		| null
		| undefined
): void {
	if (!details) return
	const applies = details.mode === "pre_signed" && details.partyStructure === "multiple"
	const parties = details.parties ?? []
	const hybrid = details.notarizationMode === "hybrid"
	parties.forEach((party, index) => {
		// "I'm not a signer": the uploader has no signing status or appearance mode.
		if (index === 0 && party.requesterOnly) return
		if (hybrid && party.appearanceMode !== "in_person" && party.appearanceMode !== "remote") {
			throw new ORPCError("BAD_REQUEST", {
				message: `Party ${index + 1}: choose IEN or REN for this signer on a hybrid document.`,
			})
		}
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
