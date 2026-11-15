import {
	partyRequiresIenAttestation,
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

	it("excludes uploaded pre_signed viewers even when they have a principal MSR row", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(false)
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

	it("treats a QS row without review tags as a viewer when signedAt is set", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: null,
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
			})
		).toBe(false)
	})

	it("requires attestation for a promoted pre_signed party selected as a signer", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: null,
				msrStatus: "pending",
				confirmedToSign: true,
			})
		).toBe(true)
	})

	it("skips attestation for a demoted to_sign party saved as a viewer", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "to_sign",
				hasQsRow: true,
				qsSignedAt: new Date(),
				msrStatus: "signed",
				confirmedToSign: false,
			})
		).toBe(false)
	})

	it("still requires attestation after a confirmed to-sign party finishes the document", () => {
		expect(
			partyRequiresIenAttestation({
				reviewStatus: "pre_signed",
				hasQsRow: true,
				qsSignedAt: new Date(),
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
