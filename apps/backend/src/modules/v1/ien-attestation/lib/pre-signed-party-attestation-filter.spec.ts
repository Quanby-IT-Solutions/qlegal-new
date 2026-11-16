import {
	confirmedToSignForAttestation,
	partyRequiresIenAttestation,
	partyRequiresLiveSignatureOnPreSignedDocument,
	reviewSigningStatusForEmail,
} from "./pre-signed-party-attestation-filter"

describe("partyRequiresIenAttestation", () => {
	it("includes review to_sign parties even after they finish signing the document", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(true)
	})

	it("still requires attestation from uploaded pre_signed viewers (ENB + attestation only)", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(true)
	})

	it("includes a second to-sign guest saved in QuickSign with no signedAt", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: null,
				msrStatus: "pending",
			})
		).toBe(true)
	})

	it("treats a QS row without review tags as to-sign when signedAt is empty", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: null,
				hasQsRow: true,
				qsSignedAt: null,
				msrStatus: "pending",
			})
		).toBe(true)
	})

	it("still requires attestation for a QS row without review tags after signedAt is set", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: null,
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(true)
	})

	it("still requires attestation for a checked presigned party saved as a Viewer", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: "2026-11-04",
				msrStatus: "signed",
				confirmedToSign: false,
			})
		).toBe(true)
	})

	it("still requires attestation for a to_sign party later saved as a viewer", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
				confirmedToSign: false,
			})
		).toBe(true)
	})

	it("still requires attestation after a confirmed to-sign party finishes the document", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: null,
				msrStatus: "signed",
				confirmedToSign: true,
			})
		).toBe(true)
	})

	it("excludes already-signed MSR viewers when there is no review or QS row", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: null,
				hasQsRow: false,
				qsSignedAt: undefined,
				msrStatus: "signed",
			})
		).toBe(false)
	})
})

describe("partyRequiresLiveSignatureOnPreSignedDocument", () => {
	it("does not require a live DocOnChain signature from an uploaded pre_signed viewer", () => {
		expect(
			partyRequiresLiveSignatureOnPreSignedDocument({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(false)
	})

	it("does not require a live signature for a checked presigned party saved as a Viewer", () => {
		expect(
			partyRequiresLiveSignatureOnPreSignedDocument({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: "2026-11-04",
				msrStatus: "signed",
				confirmedToSign: false,
			})
		).toBe(false)
	})

	it("still requires a live signature after a confirmed to-sign party finishes the document", () => {
		expect(
			partyRequiresLiveSignatureOnPreSignedDocument({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: null,
				msrStatus: "signed",
				confirmedToSign: true,
			})
		).toBe(true)
	})
})

describe("confirmedToSignForAttestation", () => {
	it("treats a QS viewer (signedAt set) as not to-sign even when ordered before the ENP", () => {
		expect(
			confirmedToSignForAttestation({
				signersConfirmed: true,
				signingOrder: 1,
				enpSigningOrder: 3,
				qsSignedAt: "2026-11-04",
			})
		).toBe(false)
	})

	it("keeps a checked non-presigned party as to-sign when they sit before the ENP", () => {
		expect(
			confirmedToSignForAttestation({
				signersConfirmed: true,
				signingOrder: 1,
				enpSigningOrder: 3,
				qsSignedAt: null,
			})
		).toBe(true)
	})
})

describe("reviewSigningStatusForEmail", () => {
	const parties = [
		{ partyIndex: 0, email: "chano@example.test", signingStatus: "to_sign" },
		{ partyIndex: 1, email: "luke@example.test", signingStatus: "to_sign" },
		{ partyIndex: 2, email: "viewer@example.test", signingStatus: "pre_signed" },
	]

	it("resolves the booking client from party 0", () => {
		expect(
			reviewSigningStatusForEmail({
				email: "other@example.test",
				isBookingClient: true,
				reviewParties: parties,
			})
		).toBe("to_sign")
	})

	it("matches additional principals by email", () => {
		expect(
			reviewSigningStatusForEmail({
				email: "Luke@Example.Test",
				isBookingClient: false,
				reviewParties: parties,
			})
		).toBe("to_sign")
		expect(
			reviewSigningStatusForEmail({
				email: "viewer@example.test",
				isBookingClient: false,
				reviewParties: parties,
			})
		).toBe("pre_signed")
	})
})
