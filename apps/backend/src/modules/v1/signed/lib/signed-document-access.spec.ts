import {
	canRequestCertifiedTrueCopyOrVoid,
	isVisibleOnSignedDocumentList,
	resolveSignedDocumentViewerRelation,
	shouldRevealSignedDocumentPassword,
} from "./signed-document-access"

describe("signed document list access", () => {
	it("lists a booking client's documents, including when they also signed", () => {
		expect(isVisibleOnSignedDocumentList({ isBookingClient: true, signerRole: "principal" })).toBe(
			true
		)
		expect(isVisibleOnSignedDocumentList({ isBookingClient: true, signerRole: null })).toBe(true)
		expect(
			resolveSignedDocumentViewerRelation({ isBookingClient: true, signerRole: "principal" })
		).toBe("owner")
	})

	it("lists an invited principal on a completed document as an invited signer", () => {
		expect(isVisibleOnSignedDocumentList({ isBookingClient: false, signerRole: "principal" })).toBe(
			true
		)
		expect(
			resolveSignedDocumentViewerRelation({ isBookingClient: false, signerRole: "principal" })
		).toBe("invited_signer")
		expect(shouldRevealSignedDocumentPassword("invited_signer")).toBe(true)
		expect(canRequestCertifiedTrueCopyOrVoid("invited_signer")).toBe(false)
	})

	it("excludes an invited witness on a completed document from listDocuments", () => {
		expect(isVisibleOnSignedDocumentList({ isBookingClient: false, signerRole: "witness" })).toBe(
			false
		)
		expect(
			resolveSignedDocumentViewerRelation({ isBookingClient: false, signerRole: "witness" })
		).toBeNull()
		expect(shouldRevealSignedDocumentPassword(null)).toBe(false)
	})

	it("excludes notary rows and unassigned invitees", () => {
		expect(isVisibleOnSignedDocumentList({ isBookingClient: false, signerRole: "notary" })).toBe(
			false
		)
		expect(isVisibleOnSignedDocumentList({ isBookingClient: false, signerRole: null })).toBe(false)
	})

	it("keeps CTC and void, and password reveal, on owner rows only for CTC/void", () => {
		expect(shouldRevealSignedDocumentPassword("owner")).toBe(true)
		expect(canRequestCertifiedTrueCopyOrVoid("owner")).toBe(true)
		expect(canRequestCertifiedTrueCopyOrVoid("invited_signer")).toBe(false)
	})
})
