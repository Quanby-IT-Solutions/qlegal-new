import { describe, expect, it } from "vitest"

import { ConsultationQuoteLineItemSchema } from "../appointments/appointments.schema.js"
import {
	applyQuoteSigningParties,
	QUOTE_SIGNING_PARTIES_HYBRID_MESSAGE,
	QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE,
	QUOTE_SIGNING_PARTIES_UPLOADER_FIRST_MESSAGE,
	quoteSignerCountChange,
	DocumentSigningDetailsSchema,
	resolveCreateFileSigning,
	signingDetailsAwaitNotarySigners,
	signingPartyCount,
	type DocumentSigningDetails,
} from "./document-review-requests.schema.js"

const uploader = {
	partyIndex: 0,
	name: "Juan Dela Cruz",
	firstName: "Juan",
	lastName: "Dela Cruz",
	email: null,
	signingStatus: "to_sign" as const,
	signedAt: null,
	signedLocation: null,
}

function clientDetails(patch: Partial<DocumentSigningDetails> = {}): DocumentSigningDetails {
	return {
		mode: "live",
		partyStructure: "multiple",
		principalCapacity: "individual",
		parties: [
			uploader,
			{
				partyIndex: 1,
				name: "Maria Santos",
				role: "client",
				email: "maria@example.com",
				signingStatus: "to_sign",
				signedAt: null,
				signedLocation: null,
			},
		],
		...patch,
	}
}

describe("applyQuoteSigningParties", () => {
	it("keeps the uploader and the client's party details, and adds an ENP signer", () => {
		const result = applyQuoteSigningParties(
			clientDetails(),
			[
				{ sourcePartyIndex: 0, name: "ignored", email: "ignored@example.com" },
				{ sourcePartyIndex: 1, name: "Maria  Santos", email: "MARIA@example.com", role: "client" },
				{ name: "Pedro Reyes", email: "pedro@example.com", role: "witness" },
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details.parties).toHaveLength(3)
		expect(result.details.parties[0]).toMatchObject({
			partyIndex: 0,
			name: "Juan Dela Cruz",
			firstName: "Juan",
		})
		expect(result.details.parties[1]).toMatchObject({
			partyIndex: 1,
			name: "Maria Santos",
			email: "maria@example.com",
			role: "client",
		})
		expect(result.details.parties[2]).toMatchObject({
			partyIndex: 2,
			name: "Pedro Reyes",
			email: "pedro@example.com",
			role: "witness",
			signingStatus: "to_sign",
		})
		expect(result.details.partyStructure).toBe("multiple")
		expect(result.details.clientPartyCount).toBe(2)
		expect(quoteSignerCountChange(result.details)).toEqual({ clientCount: 2, quotedCount: 3 })
	})

	it("keeps a requester-only uploader out of the signer count and does not let the ENP flip it", () => {
		const stored = clientDetails({
			parties: [
				{ ...uploader, requesterOnly: true, signingStatus: null },
				clientDetails().parties[1]!,
			],
		})
		const result = applyQuoteSigningParties(
			stored,
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ sourcePartyIndex: 1, name: "Maria Santos", email: "maria@example.com", role: "client" },
			],
			{ signingMode: "live" }
		)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details.parties[0]?.requesterOnly).toBe(true)
		expect(signingPartyCount(result.details.parties)).toBe(1)
		expect(quoteSignerCountChange(result.details)).toBeNull()
	})

	it("rejects removing every signer under a requester-only uploader", () => {
		const stored = clientDetails({
			parties: [
				{ ...uploader, requesterOnly: true, signingStatus: null },
				clientDetails().parties[1]!,
			],
		})
		const result = applyQuoteSigningParties(
			stored,
			[{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
			{
				signingMode: "live",
			}
		)
		expect(result).toEqual({ ok: false, message: QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE })
	})

	it("requires the uploader to stay first", () => {
		const result = applyQuoteSigningParties(
			clientDetails(),
			[{ sourcePartyIndex: 1, name: "Maria Santos", email: "maria@example.com" }],
			{ signingMode: "live" }
		)
		expect(result).toEqual({ ok: false, message: QUOTE_SIGNING_PARTIES_UPLOADER_FIRST_MESSAGE })
	})

	it("validates names and emails of added signers", () => {
		const badName = applyQuoteSigningParties(
			clientDetails(),
			[
				{ sourcePartyIndex: 0, name: "Juan" },
				{ name: "J", email: "j@example.com" },
			],
			{ signingMode: "live" }
		)
		expect(badName.ok).toBe(false)
		if (!badName.ok) expect(badName.message).toMatch(/^Signer 2:/)

		const missingEmail = applyQuoteSigningParties(
			clientDetails(),
			[
				{ sourcePartyIndex: 0, name: "Juan" },
				{ name: "Pedro Reyes", email: "" },
			],
			{ signingMode: "live" }
		)
		expect(missingEmail).toEqual({ ok: false, message: "Signer 2: enter the witness email." })

		const reusedClientEmail = applyQuoteSigningParties(
			clientDetails(),
			[
				{ sourcePartyIndex: 0, name: "Juan" },
				{ name: "Pedro Reyes", email: "juan@example.com", role: "client" },
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(reusedClientEmail.ok).toBe(false)
	})

	it("refuses hybrid documents, which keep their own setup", () => {
		const result = applyQuoteSigningParties(clientDetails(), [{ sourcePartyIndex: 0, name: "x" }], {
			signingMode: "live",
			sessionMode: "hybrid",
		})
		expect(result).toEqual({ ok: false, message: QUOTE_SIGNING_PARTIES_HYBRID_MESSAGE })
	})

	it("builds a signer list for an older upload that had none", () => {
		const result = applyQuoteSigningParties(null, [{ name: "Juan Dela Cruz" }], {
			signingMode: "live",
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details.partyStructure).toBe("individual")
		expect(result.details.clientPartyCount).toBeUndefined()
	})

	it("keeps the client's original count across a second quote", () => {
		const first = applyQuoteSigningParties(
			clientDetails(),
			[{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
			{ signingMode: "live" }
		)
		expect(first.ok).toBe(true)
		if (!first.ok) return
		const second = applyQuoteSigningParties(
			first.details,
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ name: "Ana Lim", email: "ana@example.com", role: "client" },
			],
			{ signingMode: "live" }
		)
		expect(second.ok).toBe(true)
		if (second.ok) expect(second.details.clientPartyCount).toBe(2)
	})
})

describe("quote line signingParties", () => {
	it("is optional and validated on the shared quote line schema", () => {
		const base = { fileObjectId: "f1", notarizationType: "acknowledgment", feePhp: 100 }
		expect(ConsultationQuoteLineItemSchema.safeParse(base).success).toBe(true)
		expect(
			ConsultationQuoteLineItemSchema.safeParse({
				...base,
				signingParties: [{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
			}).success
		).toBe(true)
		expect(ConsultationQuoteLineItemSchema.safeParse({ ...base, signingParties: [] }).success).toBe(
			false
		)
	})
})

describe("resolveCreateFileSigning", () => {
	it("drops a client-sent clientPartyCount", () => {
		const resolved = resolveCreateFileSigning({
			documents: [{ signingDetails: { ...clientDetails(), clientPartyCount: 9 } }],
		})
		expect(resolved.files[0]?.clientSigningDetails?.clientPartyCount).toBeUndefined()
	})

	it("drops a stray signersPendingNotary marker without a count", () => {
		const resolved = resolveCreateFileSigning({
			documents: [{ signingDetails: { ...clientDetails(), signersPendingNotary: true } }],
		})
		expect(resolved.files[0]?.clientSigningDetails?.signersPendingNotary).toBeUndefined()
	})

	it("keeps the client's number of signers when the notary collects the signers", () => {
		const resolved = resolveCreateFileSigning({
			documents: [{ signingDetails: countOnlyDetails(true, 2) }],
		})
		const details = resolved.files[0]?.clientSigningDetails
		expect(details?.parties).toHaveLength(1)
		expect(details?.clientPartyCount).toBe(2)
		expect(details?.signersPendingNotary).toBe(true)
		expect(signingDetailsAwaitNotarySigners(details)).toBe(true)
	})
})

function countOnlyDetails(requesterOnly: boolean, clientPartyCount: number): DocumentSigningDetails {
	return {
		mode: "live",
		partyStructure: clientPartyCount + (requesterOnly ? 1 : 0) > 1 ? "multiple" : "individual",
		principalCapacity: "individual",
		parties: [
			{
				...uploader,
				...(requesterOnly ? { requesterOnly: true, signingStatus: null } : {}),
			},
		],
		notarizationMode: "remote",
		clientPartyCount,
		signersPendingNotary: true,
	}
}

describe("client upload where the notary collects the signers", () => {
	it("accepts a requester-only uploader with no other party only with the marker", () => {
		expect(DocumentSigningDetailsSchema.safeParse(countOnlyDetails(true, 1)).success).toBe(true)
		const { signersPendingNotary: _pending, ...withoutMarker } = countOnlyDetails(true, 1)
		void _pending
		expect(DocumentSigningDetailsSchema.safeParse(withoutMarker).success).toBe(false)
	})

	it("hides the signer-count note until the ENP names the signers", () => {
		expect(quoteSignerCountChange(countOnlyDetails(false, 3))).toBeNull()
	})

	it("replaces the uploader-only list with the ENP's signers and drops the marker", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(true, 2),
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ sourcePartyIndex: null, name: "Maria Santos", email: "maria@example.com", role: "client" },
				{ sourcePartyIndex: null, name: "Pedro Reyes", email: "pedro@example.com", role: "client" },
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details.parties).toHaveLength(3)
		expect(result.details.parties[0]).toMatchObject({ requesterOnly: true })
		expect(result.details.clientPartyCount).toBe(2)
		expect(result.details.signersPendingNotary).toBeUndefined()
		expect(signingDetailsAwaitNotarySigners(result.details)).toBe(false)
		expect(quoteSignerCountChange(result.details)).toBeNull()
	})

	it("still needs at least one real signer from the ENP", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(true, 1),
			[{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
			{ signingMode: "live" }
		)
		expect(result).toEqual({ ok: false, message: QUOTE_SIGNING_PARTIES_NEED_SIGNER_MESSAGE })
	})
})


describe("when the notary has nobody left to collect", () => {
	it("is false when the uploader alone is the only signer the client counted", () => {
		// Case 1: 1 signer, the uploader signs. A stale marker must not block the quote.
		expect(signingDetailsAwaitNotarySigners(countOnlyDetails(false, 1))).toBe(false)
	})

	it("is true when the uploader signs and the client counted more signers (Case 2)", () => {
		expect(signingDetailsAwaitNotarySigners(countOnlyDetails(false, 2))).toBe(true)
	})

	it("is true when the uploader is only the requester, even for one signer (Case 3)", () => {
		expect(signingDetailsAwaitNotarySigners(countOnlyDetails(true, 1))).toBe(true)
		expect(signingDetailsAwaitNotarySigners(countOnlyDetails(true, 3))).toBe(true)
	})

	it("is false once the listed signers reach the client's count", () => {
		const listed = countOnlyDetails(true, 1)
		const withSigner: DocumentSigningDetails = {
			...listed,
			parties: [
				...listed.parties,
				{ ...uploader, partyIndex: 1, name: "Maria Santos", email: "maria@example.com" },
			],
		}
		expect(signingDetailsAwaitNotarySigners(withSigner)).toBe(false)
	})

	it("still accepts the sole-signer details with or without the marker", () => {
		expect(DocumentSigningDetailsSchema.safeParse(countOnlyDetails(false, 1)).success).toBe(true)
		const { signersPendingNotary: _pending, ...withoutMarker } = countOnlyDetails(false, 1)
		void _pending
		expect(DocumentSigningDetailsSchema.safeParse(withoutMarker).success).toBe(true)
	})
})

describe("applyQuoteSigningParties: signer numbers when the uploader is only the requester", () => {
	it("calls the first listed signer Signer 1, not Signer 2", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(true, 1),
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ sourcePartyIndex: null, name: "Maria Santos", email: null, role: "client" },
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.message).toMatch(/^Signer 1: /)
	})

	it("numbers an email problem the same way", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(true, 1),
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{
					sourcePartyIndex: null,
					name: "Maria Santos",
					email: "juan@example.com",
					role: "client",
				},
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result).toEqual({ ok: false, message: "Signer 1: use an email that is not yours." })
	})

	it("keeps Signer 2 for the second signer when the uploader signs too", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(false, 2),
			[
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ sourcePartyIndex: null, name: "Maria Santos", email: null, role: "client" },
			],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.message).toMatch(/^Signer 2: /)
	})

	it("Case 1/2: confirming just the uploader clears the marker and keeps the count", () => {
		const result = applyQuoteSigningParties(
			countOnlyDetails(false, 2),
			[{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
			{ signingMode: "live", clientEmail: "juan@example.com" }
		)
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details.parties).toHaveLength(1)
		expect(result.details.signersPendingNotary).toBeUndefined()
		expect(result.details.clientPartyCount).toBe(2)
		expect(quoteSignerCountChange(result.details)).toEqual({ clientCount: 2, quotedCount: 1 })
	})
})