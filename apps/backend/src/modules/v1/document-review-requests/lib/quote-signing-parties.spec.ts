import { ORPCError } from "@orpc/server"

import type { DocumentSigningDetails } from "@repo/contracts"

import {
	assertQuoteLineHasSigner,
	QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE,
	resolveQuoteLineSigningParties,
} from "./quote-signing-parties"

const stored: DocumentSigningDetails = {
	mode: "live",
	partyStructure: "multiple",
	principalCapacity: "individual",
	parties: [
		{
			partyIndex: 0,
			name: "Juan Dela Cruz",
			requesterOnly: true,
			signingStatus: null,
			signedAt: null,
			signedLocation: null,
		},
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
}

function badRequest(run: () => unknown): string {
	try {
		run()
	} catch (error) {
		expect(error).toBeInstanceOf(ORPCError)
		expect((error as ORPCError<string, unknown>).code).toBe("BAD_REQUEST")
		return (error as Error).message
	}
	throw new Error("expected BAD_REQUEST")
}

const base = {
	stored,
	signingMode: "live" as const,
	clientEmail: "juan@example.com",
	sessionMode: "remote",
	isConsultation: false,
}

describe("resolveQuoteLineSigningParties", () => {
	it("keeps the client's signers when the quote does not send any", () => {
		expect(resolveQuoteLineSigningParties({ ...base, signingParties: undefined })).toBe(stored)
		expect(resolveQuoteLineSigningParties({ ...base, signingParties: [] })).toBe(stored)
	})

	it("ignores signers on a consultation", () => {
		expect(
			resolveQuoteLineSigningParties({
				...base,
				isConsultation: true,
				signingParties: [{ name: "Someone Else" }],
			})
		).toBe(stored)
	})

	it("stores the ENP's list on the same signing details record", () => {
		const next = resolveQuoteLineSigningParties({
			...base,
			signingParties: [
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ sourcePartyIndex: 1, name: "Maria Santos", email: "maria@example.com", role: "client" },
				{ name: "Pedro Reyes", email: "pedro@example.com", role: "witness" },
			],
		})
		expect(next?.parties.map(party => party.name)).toEqual([
			"Juan Dela Cruz",
			"Maria Santos",
			"Pedro Reyes",
		])
		expect(next?.parties[0]?.requesterOnly).toBe(true)
		expect(next?.clientPartyCount).toBe(1)
	})

	it("rejects an invalid list with BAD_REQUEST", () => {
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({
					...base,
					signingParties: [{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
				})
			)
		).toBe("Add at least one signer for this document.")
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({
					...base,
					signingParties: [
						{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
						{ name: "Pedro Reyes", email: "juan@example.com", role: "client" },
					],
				})
			)
		)// The requester-only uploader is not numbered, so the first signer is Signer 1.
		.toBe("Signer 1: use an email that is not yours.")
	})
})

describe("resolveQuoteLineSigningParties: client gave only the number of signers", () => {
	const countOnly: DocumentSigningDetails = {
		...stored,
		parties: [stored.parties[0]!],
		clientPartyCount: 2,
		signersPendingNotary: true,
	}

	it("refuses to send the quote until the ENP names the signers", () => {
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({ ...base, stored: countOnly, signingParties: undefined })
			)
		).toBe(QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE)
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({ ...base, stored: countOnly, signingParties: [] })
			)
		).toBe(QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE)
	})

	it("still ignores signers on a consultation", () => {
		expect(
			resolveQuoteLineSigningParties({
				...base,
				stored: countOnly,
				isConsultation: true,
				signingParties: undefined,
			})
		).toBe(countOnly)
	})

	it("stores the ENP's signers, keeps the client's count and clears the pending marker", () => {
		const next = resolveQuoteLineSigningParties({
			...base,
			stored: countOnly,
			signingParties: [
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ name: "Maria Santos", email: "maria@example.com", role: "client" },
				{ name: "Pedro Reyes", email: "pedro@example.com", role: "client" },
			],
		})
		expect(next?.parties.map(party => party.name)).toEqual([
			"Juan Dela Cruz",
			"Maria Santos",
			"Pedro Reyes",
		])
		expect(next?.parties[0]?.requesterOnly).toBe(true)
		expect(next?.clientPartyCount).toBe(2)
		expect(next?.signersPendingNotary).toBeUndefined()
		expect(() => assertQuoteLineHasSigner(next ?? null, "live")).not.toThrow()
	})

	it("rejects a signer without a real name or email", () => {
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({
					...base,
					stored: countOnly,
					signingParties: [
						{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
						{ name: "Maria Santos", email: null, role: "client" },
					],
				})
			)
		).toMatch(/^Signer 1: /)
	})
})

describe("assertQuoteLineHasSigner", () => {
	it("passes older rows and pre-signed documents", () => {
		expect(() => assertQuoteLineHasSigner(null, "live")).not.toThrow()
		expect(() =>
			assertQuoteLineHasSigner({ ...stored, parties: [stored.parties[0]!] }, "pre_signed")
		).not.toThrow()
	})

	it("rejects a for-signature document whose only party is a requester-only uploader", () => {
		expect(
			badRequest(() =>
				assertQuoteLineHasSigner({ ...stored, parties: [stored.parties[0]!] }, "live")
			)
		).toBe("Add at least one signer for this document.")
		expect(() => assertQuoteLineHasSigner(stored, "live")).not.toThrow()
	})
})


describe("resolveQuoteLineSigningParties: the three client signer cases", () => {
	const uploaderSigns = stored.parties[0]!
	const soleSigner = (): DocumentSigningDetails => ({
		mode: "live",
		partyStructure: "individual",
		principalCapacity: "individual",
		parties: [{ ...uploaderSigns, requesterOnly: undefined, signingStatus: "to_sign" }],
		notarizationMode: "remote",
		clientPartyCount: 1,
		// A request saved before the marker was limited to counts above the uploader.
		signersPendingNotary: true,
	})

	it("Case 1: the uploader is the only signer, so the quote sends without touching signers", () => {
		const details = soleSigner()
		const resolved = resolveQuoteLineSigningParties({
			...base,
			stored: details,
			signingParties: undefined,
		})
		expect(resolved).toBe(details)
		expect(() => assertQuoteLineHasSigner(resolved, "live")).not.toThrow()
	})

	it("Case 1: confirming just the uploader also succeeds and clears the marker", () => {
		const resolved = resolveQuoteLineSigningParties({
			...base,
			stored: soleSigner(),
			signingParties: [{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
		})
		expect(resolved?.parties).toHaveLength(1)
		expect(resolved?.signersPendingNotary).toBeUndefined()
		expect(() => assertQuoteLineHasSigner(resolved, "live")).not.toThrow()
	})

	it("Case 2: the uploader signs and 1 more signer is counted; the ENP must name them", () => {
		const details: DocumentSigningDetails = { ...soleSigner(), clientPartyCount: 2 }
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({ ...base, stored: details, signingParties: undefined })
			)
		).toBe(QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE)
		const resolved = resolveQuoteLineSigningParties({
			...base,
			stored: details,
			signingParties: [
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ name: "Maria Santos", email: "maria@example.com", role: "client" },
			],
		})
		expect(resolved?.parties.map(party => party.name)).toEqual(["Juan Dela Cruz", "Maria Santos"])
		expect(resolved?.signersPendingNotary).toBeUndefined()
		// The ENP may also drop the extra signer and quote the uploader alone.
		const trimmed = resolveQuoteLineSigningParties({
			...base,
			stored: details,
			signingParties: [{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
		})
		expect(trimmed?.parties).toHaveLength(1)
		expect(() => assertQuoteLineHasSigner(trimmed, "live")).not.toThrow()
	})

	it("Case 3: the uploader is not a signer; one requester-only party plus the ENP's signers", () => {
		const details: DocumentSigningDetails = {
			...soleSigner(),
			partyStructure: "multiple",
			parties: [{ ...uploaderSigns, requesterOnly: true, signingStatus: null }],
			clientPartyCount: 1,
		}
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({ ...base, stored: details, signingParties: undefined })
			)
		).toBe(QUOTE_SIGNING_PARTIES_AWAIT_NOTARY_MESSAGE)
		// Blank signer: the first real signer is Signer 1, not Signer 2.
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({
					...base,
					stored: details,
					signingParties: [
						{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
						{ name: "Maria Santos", email: null, role: "client" },
					],
				})
			)
		).toMatch(/^Signer 1: /)
		const resolved = resolveQuoteLineSigningParties({
			...base,
			stored: details,
			signingParties: [
				{ sourcePartyIndex: 0, name: "Juan Dela Cruz" },
				{ name: "Maria Santos", email: "maria@example.com", role: "client" },
				{ name: "Pedro Reyes", email: "pedro@example.com", role: "client" },
			],
		})
		expect(resolved?.parties[0]?.requesterOnly).toBe(true)
		expect(resolved?.parties).toHaveLength(3)
		expect(() => assertQuoteLineHasSigner(resolved, "live")).not.toThrow()
		// Listing only the requester leaves nobody to sign.
		expect(
			badRequest(() =>
				resolveQuoteLineSigningParties({
					...base,
					stored: details,
					signingParties: [{ sourcePartyIndex: 0, name: "Juan Dela Cruz" }],
				})
			)
		).toBe("Add at least one signer for this document.")
	})
})