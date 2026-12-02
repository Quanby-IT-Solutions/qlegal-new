import { describe, expect, it } from "vitest"

import { resolveIenDocumentPrincipal } from "./ien-document-principal"

const session = { email: "maria@example.com", firstName: "Maria", lastName: "Santos" }

describe("resolveIenDocumentPrincipal", () => {
	it("names this document's appointment principal, not the session signer", () => {
		expect(
			resolveIenDocumentPrincipal({
				meetingPrincipal: { email: "jose@example.com", displayName: "Jose P. Rizal" },
				projectPrincipal: session,
				fallback: session,
			})
		).toEqual({ email: "jose@example.com", firstName: "Jose", lastName: "P. Rizal" })
	})

	it("uses the document's QSign principal before the session signer", () => {
		const own = { email: "ana@example.com", firstName: "Ana", lastName: "Cruz" }
		expect(resolveIenDocumentPrincipal({ projectPrincipal: own, fallback: session })).toEqual(own)
	})

	it("pre-signed before links: the principal declared on this upload (party 0)", () => {
		expect(
			resolveIenDocumentPrincipal({
				reviewParties: [
					{ partyIndex: 1, name: "Witness One", role: "witness" },
					{ partyIndex: 0, name: "Pedro Penduko", firstName: "Pedro", lastName: "Penduko" },
				],
				fallback: session,
			})
		).toEqual({ email: "", firstName: "Pedro", lastName: "Penduko" })
	})

	it("falls back to the session signer when the document has nothing of its own", () => {
		expect(
			resolveIenDocumentPrincipal({
				meetingPrincipal: { email: "", displayName: "" },
				projectPrincipal: { email: "", firstName: "", lastName: "" },
				reviewParties: [],
				fallback: session,
			})
		).toEqual(session)
	})
})
