import {
	listPrincipalPartyHints,
	resolveDocumentKycSubject,
} from "./resolve-document-kyc-subject"

describe("resolveDocumentKycSubject", () => {
	const booking = {
		bookingClientUserId: "client-1",
		bookingClientDisplayName: "Uploader Client",
	}

	it("uses the booking client when the uploader is a signer", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [
				{ partyIndex: 0, name: "Uploader Client", requesterOnly: false },
				{ partyIndex: 1, name: "Other", role: "client", email: "other@example.com" },
			],
			msrPrincipals: [{ signerUserId: "principal-2", signingOrder: 1 }],
		})
		expect(subject).toEqual({
			userId: "client-1",
			displayName: "Uploader Client",
			source: "booking_client",
			partyEmail: null,
		})
	})

	it("uses the booking client when requesterOnly is missing", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [{ partyIndex: 0, name: "Uploader Client" }],
			msrPrincipals: [],
		})
		expect(subject.source).toBe("booking_client")
		expect(subject.userId).toBe("client-1")
	})

	it("prefers the first seated principal when the uploader is requester-only", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [
				{ partyIndex: 0, name: "Uploader", requesterOnly: true },
				{
					partyIndex: 1,
					name: "First Principal",
					role: "client",
					email: "first@example.com",
				},
			],
			msrPrincipals: [
				{ signerUserId: "principal-a", signingOrder: 1 },
				{ signerUserId: "principal-b", signingOrder: 2 },
			],
		})
		expect(subject).toMatchObject({
			userId: "principal-a",
			source: "msr_principal",
		})
	})

	it("skips the booking client if they appear in MSR while requester-only", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [{ partyIndex: 0, name: "Uploader", requesterOnly: true }],
			msrPrincipals: [
				{ signerUserId: "client-1", signingOrder: 1 },
				{ signerUserId: "principal-a", signingOrder: 2 },
			],
		})
		expect(subject.userId).toBe("principal-a")
		expect(subject.source).toBe("msr_principal")
	})

	it("falls back to the first principal party email when no MSR rows exist", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [
				{ partyIndex: 0, name: "Uploader", requesterOnly: true },
				{ partyIndex: 1, name: "Witness W", role: "witness", email: "w@example.com" },
				{
					partyIndex: 2,
					name: "Real Principal",
					role: "client",
					email: "principal@example.com",
				},
			],
			msrPrincipals: [],
		})
		expect(subject).toEqual({
			userId: null,
			displayName: "Real Principal",
			source: "party_principal",
			partyEmail: "principal@example.com",
		})
	})

	it("returns unresolved when requester-only and no principal can be found", () => {
		const subject = resolveDocumentKycSubject({
			...booking,
			parties: [
				{ partyIndex: 0, name: "Uploader", requesterOnly: true },
				{ partyIndex: 1, name: "Witness", role: "witness", email: "w@example.com" },
			],
			msrPrincipals: [],
		})
		expect(subject).toEqual({
			userId: null,
			displayName: "Signer",
			source: "unresolved",
			partyEmail: null,
		})
	})
})

describe("listPrincipalPartyHints", () => {
	it("lists principal seats and skips requester-only party 0", () => {
		const hints = listPrincipalPartyHints([
			{ partyIndex: 0, name: "Uploader", requesterOnly: true },
			{ partyIndex: 1, name: "P1", role: "client", email: "p1@example.com" },
			{ partyIndex: 2, name: "W1", role: "witness", email: "w1@example.com" },
		])
		expect(hints).toEqual([
			{ index: 1, email: "p1@example.com", name: "P1" },
		])
	})
})
