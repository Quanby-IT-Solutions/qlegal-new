import { describe, expect, it } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { seedUploadFromCancelledReview } from "./seed-upload-from-cancelled-review"
import {
	uploadDraftFromSigningDetails,
	uploadDraftToSigningDetails,
	type UploadDocumentDraft,
} from "./upload-document-draft"

const uploader = {
	name: "Ana Cruz",
	firstName: "Ana",
	lastName: "Cruz",
	email: "ana@example.com",
}

function cancelledReview(
	overrides: Partial<DocumentReviewRequest> = {}
): DocumentReviewRequest {
	return {
		id: "review_cancelled",
		clientId: "client_1",
		clientName: "Ana Cruz",
		clientEmail: "ana@example.com",
		enpId: null,
		enpName: null,
		title: "Affidavit of Loss",
		note: "Please check page 2",
		companyRetainerName: null,
		notarizationType: "acknowledgment",
		sessionMode: "remote",
		signingMode: "live",
		appointmentPurpose: "notarization",
		status: "cancelled",
		proposedSlots: ["2099-06-01T02:00:00.000Z"],
		legalSpecializations: [],
		rejectionReason: "Please upload again",
		declineReason: null,
		quoteSentAt: null,
		quoteNotes: null,
		quoteProposedSlots: [],
		requiresQuoteAvailabilitySlots: false,
		quoteScheduledAt: null,
		quoteMeetingAddress: null,
		quoteDurationMinutes: 60,
		quoteTotalPhp: null,
		quoteAppointmentId: null,
		approvedAppointmentId: null,
		childAppointmentIds: [],
		approvedPath: null,
		activeQuicksignProjectId: null,
		quicksignQueue: null,
		notarizationComplete: false,
		participantsTimeline: [],
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [],
		uploadLimitMb: 25,
		offersOpenUntil: null,
		offers: [],
		clientAcceptedEnpAt: null,
		claimToken: null,
		signerAdmissionMode: "shared_room",
		initiatedBy: "client",
		directEnpUserId: null,
		respondedAt: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		files: [
			{
				fileObjectId: "file_1",
				displayName: "affidavit.pdf",
				documentType: "Affidavit of Loss",
				phDocumentType: "affidavit",
				documentTypeOther: null,
				mimeType: "application/pdf",
				sizeBytes: 12_000,
				sortOrder: 0,
				notarizationType: "jurat",
				feePhp: null,
				edstCount: 0,
				edstStamps: [],
				signingMode: "live",
				expectedSessionSignerCount: 2,
				sessionSignerRoles: ["enp", "principal"],
				sessionSignerSlots: [],
				enpDocumentTypeId: null,
				purposeOfNotarization: "Bank requirement",
				clientSigningDetails: {
					mode: "live",
					partyStructure: "individual",
					principalCapacity: "individual",
					notarizationMode: "remote",
					parties: [
						{
							partyIndex: 0,
							name: "Ana Cruz",
							firstName: "Ana",
							lastName: "Cruz",
							signingStatus: "to_sign",
							signedAt: null,
							signedLocation: null,
						},
					],
				},
				quicksignProjectId: null,
				createdAt: new Date().toISOString(),
			},
		],
		...overrides,
	} as DocumentReviewRequest
}

describe("uploadDraftFromSigningDetails", () => {
	it("round-trips an individual remote draft", () => {
		const draft: UploadDocumentDraft = {
			partyType: "individual",
			mode: "remote",
			signers: [
				{
					key: "signer-1",
					isUploader: true,
					firstName: "Ana",
					middleName: "",
					lastName: "Cruz",
					suffix: "",
					email: "ana@example.com",
					role: "client",
					capacity: "individual",
					signingType: "to_sign",
					signedAt: "",
					signedLocation: "",
					method: null,
				},
			],
		}
		const details = uploadDraftToSigningDetails(draft, uploader)
		const restored = uploadDraftFromSigningDetails(details, uploader)
		expect(restored.partyType).toBe("individual")
		expect(restored.mode).toBe("remote")
		expect(restored.signers[0]).toMatchObject({
			isUploader: true,
			firstName: "Ana",
			lastName: "Cruz",
			signingType: "to_sign",
			capacity: "individual",
		})
	})
})

describe("seedUploadFromCancelledReview", () => {
	it("restores files, drafts, and request fields", () => {
		const seed = seedUploadFromCancelledReview(cancelledReview(), uploader)
		expect(seed.uploadedDocs).toEqual([
			{
				fileObjectId: "file_1",
				displayName: "affidavit.pdf",
				sizeBytes: 12_000,
				mimeType: "application/pdf",
			},
		])
		expect(seed.draftByFile.file_1?.mode).toBe("remote")
		expect(seed.draftByFile.file_1?.signers[0]).toMatchObject({
			firstName: "Ana",
			signingType: "to_sign",
		})
		expect(seed.notarizationByFile.file_1).toMatchObject({
			purposeOfNotarization: "Bank requirement",
			notarizationType: "jurat",
		})
		expect(seed.note).toBe("Please check page 2")
		expect(seed.sessionMode).toBe("remote")
		expect(seed.scheduledSlotIso).toBe("2099-06-01T02:00:00.000Z")
		expect(seed.sessionDurationMinutes).toBe(60)
		expect(seed.advanceToDetails).toBe(true)
	})

	it("drops past proposed slots so the client must pick a new time", () => {
		const seed = seedUploadFromCancelledReview(
			cancelledReview({
				proposedSlots: ["2020-01-01T00:00:00.000Z"],
			}),
			uploader,
			Date.parse("2026-06-01T00:00:00.000Z")
		)
		expect(seed.scheduledSlotIso).toBeNull()
		expect(seed.scheduledNotarizationAtLocal).toBe("")
	})
})
