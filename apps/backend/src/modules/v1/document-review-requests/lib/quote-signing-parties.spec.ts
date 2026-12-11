import { ORPCError } from "@orpc/server"

import type { DocumentSigningDetails } from "@repo/contracts"

import { assertQuoteLineHasSigner, resolveQuoteLineSigningParties } from "./quote-signing-parties"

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
		).toBe("Signer 2: use an email that is not yours.")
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
