import { resolveEnpConfirmedPreSignedForSigner } from "./enp-confirmed-pre-signed-for-signer"

jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("resolveEnpConfirmedPreSignedForSigner", () => {
	const emailByUserId = new Map([
		["janine", "janine@example.com"],
		["josie", "josie@example.com"],
	])

	const confirmedPreSigned = {
		signingMode: "pre_signed" as const,
		signingStatusConfirmedAt: "2026-11-20T00:00:00.000Z",
		clientSigningDetails: {
			mode: "pre_signed",
			parties: [{ partyIndex: 0, name: "Client", signingStatus: "pre_signed" }],
		},
	}

	it("uses the ENP-confirmed review-file mode, not the client's claim", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: {
					signingMode: "live",
					signingStatusConfirmedAt: "2026-11-20T00:00:00.000Z",
					clientSigningDetails: { mode: "pre_signed" },
				},
				isPreSignedDocument: true,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(false)
	})

	it("does not prefill when the ENP has not confirmed signing status yet", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: {
					signingMode: "pre_signed",
					signingStatusConfirmedAt: null,
					clientSigningDetails: { mode: "pre_signed" },
				},
				isPreSignedDocument: true,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(false)
	})

	it("is true when the ENP confirmed the file as pre-signed for this signer", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: confirmedPreSigned,
				isPreSignedDocument: false,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(true)
	})

	it("is false when the ENP confirmed this party still has to sign live", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: {
					signingMode: "pre_signed",
					signingStatusConfirmedAt: new Date("2026-11-20T00:00:00.000Z"),
					clientSigningDetails: {
						mode: "pre_signed",
						parties: [
							{ partyIndex: 0, name: "Client", signingStatus: "pre_signed" },
							{
								partyIndex: 1,
								name: "Janine",
								email: "janine@example.com",
								signingStatus: "to_sign",
							},
						],
					},
				},
				isPreSignedDocument: true,
				signerUserId: "janine",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(false)
	})

	it("is true for a pre-signed invited party on a mixed file", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: {
					signingMode: "pre_signed",
					signingStatusConfirmedAt: "2026-11-20T00:00:00.000Z",
					clientSigningDetails: {
						mode: "pre_signed",
						parties: [
							{ partyIndex: 0, name: "Client", signingStatus: "pre_signed" },
							{
								partyIndex: 1,
								name: "Janine",
								email: "janine@example.com",
								signingStatus: "to_sign",
							},
							{
								partyIndex: 2,
								name: "Josie",
								email: "josie@example.com",
								signingStatus: "pre_signed",
							},
						],
					},
				},
				isPreSignedDocument: true,
				signerUserId: "josie",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(true)
	})

	it("treats a stale all-Unsigned pre_signed file as pre-signed after ENP confirmation", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: {
					signingMode: "pre_signed",
					signingStatusConfirmedAt: "2026-11-20T00:00:00.000Z",
					clientSigningDetails: {
						mode: "pre_signed",
						parties: [{ partyIndex: 0, name: "Client", signingStatus: "to_sign" }],
					},
				},
				isPreSignedDocument: false,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(true)
	})

	it("falls back to the meeting-document pre-signed helper when no review file exists", () => {
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: null,
				isPreSignedDocument: true,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(true)
		expect(
			resolveEnpConfirmedPreSignedForSigner({
				reviewFile: null,
				isPreSignedDocument: false,
				signerUserId: "client",
				clientUserId: "client",
				emailByUserId,
			})
		).toBe(false)
	})
})
