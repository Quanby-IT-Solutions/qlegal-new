import { describe, expect, it } from "vitest"

import { resolveIenClientSigningTurn } from "./ien-client-signing-turn"

const liveAttachment = {
	fileObjectId: "document-1",
	quicksignProjectId: "project-1",
	signingProvider: "qsign",
	signingMode: "live" as const,
}

const signedClientAndPendingEnp = {
	signers: [
		{ userId: "client", role: "principal" as const, status: "signed" as const },
		{ userId: "enp", role: "notary" as const, status: "current" as const },
	],
}

describe("resolveIenClientSigningTurn", () => {
	it("resolves the ENP turn only after every required client signer has signed every live document", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [liveAttachment, { ...liveAttachment, fileObjectId: "document-2" }],
				signerStatuses: {
					"document-1": signedClientAndPendingEnp,
					"document-2": signedClientAndPendingEnp,
				},
			})
		).toBe(true)
	})

	it("keeps current guidance while any required party is pending", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [liveAttachment],
				signerStatuses: {
					"document-1": {
						signers: [
							{ userId: "client", role: "principal", status: "signed" },
							{ userId: "witness", role: "witness", status: "waiting" },
							{ userId: "enp", role: "notary", status: "waiting" },
						],
					},
				},
			})
		).toBe(false)
	})

	it("keeps current guidance until every document in a multi-document session is complete", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [liveAttachment, { ...liveAttachment, fileObjectId: "document-2" }],
				signerStatuses: {
					"document-1": signedClientAndPendingEnp,
					"document-2": {
						signers: [
							{ userId: "client", role: "principal", status: "waiting" },
							{ userId: "enp", role: "notary", status: "current" },
						],
					},
				},
			})
		).toBe(false)
	})

	it("keeps current guidance for pre-signed documents", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [{ ...liveAttachment, signingMode: "pre_signed" }],
				signerStatuses: { "document-1": signedClientAndPendingEnp },
			})
		).toBe(false)
	})

	it("keeps current guidance until an attachment is explicitly known to be live", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [{ ...liveAttachment, signingMode: undefined }],
				signerStatuses: { "document-1": signedClientAndPendingEnp },
			})
		).toBe(false)
	})

	it("keeps current guidance while a document signer status is missing", () => {
		expect(
			resolveIenClientSigningTurn({
				attachments: [liveAttachment],
				signerStatuses: {},
			})
		).toBe(false)
	})
})
