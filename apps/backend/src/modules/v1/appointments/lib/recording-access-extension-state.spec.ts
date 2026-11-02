import {
	applyRecordingAccessExtensionProofRejection,
	applyRecordingAccessExtensionProofSubmission,
	assertCanCancelRecordingAccessExtension,
	assertCanConfirmRecordingAccessExtension,
	computeExtendedAccessUntil,
	recordingAccessExtensionSummary,
	resolveRecordingAccessUntil,
} from "./recording-access-extension-state"

function intent(overrides: Record<string, unknown> = {}) {
	return {
		id: "pi_1",
		userId: "user_1",
		amount: 50,
		currency: "PHP",
		status: "pending",
		description: "Recording access extension",
		purpose: "recording_access_extension",
		provider: "external",
		appointmentId: "apt_1",
		hearingRoomId: null,
		enbAccessRequestId: null,
		externalId: null,
		billerooInvoiceReference: null,
		metadata: {
			appointmentId: "apt_1",
			fileObjectId: "file_1",
		},
		paidAt: null,
		paidViaAdminOverride: false,
		settlementStatus: "not_applicable",
		settlementDueAt: null,
		settledAt: null,
		refundedAt: null,
		refundReason: null,
		adminActorId: null,
		consumedAt: null,
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		updatedAt: new Date("2026-01-01T00:00:00.000Z"),
		...overrides,
	} as any
}

describe("recording-access-extension-state", () => {
	it("submits proof from pending to processing", () => {
		const now = new Date("2026-02-01T00:00:00.000Z")
		const next = applyRecordingAccessExtensionProofSubmission(
			intent(),
			{ proofFileObjectId: "proof_1", referenceNo: " REF-1 " },
			now
		)
		expect(next.status).toBe("processing")
		expect(next.metadata.proofFileObjectId).toBe("proof_1")
		expect(next.metadata.referenceNo).toBe("REF-1")
		expect(next.metadata.proofSubmittedAt).toBe(now.toISOString())
	})

	it("rejects submitted proof back to pending", () => {
		const now = new Date("2026-02-02T00:00:00.000Z")
		const current = intent({
			status: "processing",
			metadata: {
				appointmentId: "apt_1",
				fileObjectId: "file_1",
				proofFileObjectId: "proof_1",
				referenceNo: "REF-1",
				proofSubmittedAt: "2026-02-01T00:00:00.000Z",
			},
		})
		const next = applyRecordingAccessExtensionProofRejection(
			current,
			{ reason: " Wrong amount ", rejectedByUserId: "admin_1" },
			now
		)
		expect(next.status).toBe("pending")
		expect(next.metadata.proofFileObjectId).toBeNull()
		expect(next.metadata.rejectionReason).toBe("Wrong amount")
		expect(recordingAccessExtensionSummary({ ...current, status: "pending", metadata: next.metadata })
			?.proofStatus).toBe("rejected")
	})

	it("allows confirm only when processing with proof", () => {
		expect(() => assertCanConfirmRecordingAccessExtension(intent())).toThrow()
		const ok = intent({
			status: "processing",
			metadata: {
				appointmentId: "apt_1",
				fileObjectId: "file_1",
				proofFileObjectId: "proof_1",
			},
		})
		expect(assertCanConfirmRecordingAccessExtension(ok).id).toBe("pi_1")
	})

	it("blocks cancel while proof is under review", () => {
		expect(() =>
			assertCanCancelRecordingAccessExtension(
				intent({
					status: "processing",
					metadata: {
						appointmentId: "apt_1",
						fileObjectId: "file_1",
						proofFileObjectId: "proof_1",
					},
				})
			)
		).toThrow()
		expect(assertCanCancelRecordingAccessExtension(intent()).id).toBe("pi_1")
	})

	it("resolves default accessUntil from linkedAt + 90 days", () => {
		const linkedAt = new Date("2026-01-01T00:00:00.000Z")
		const until = resolveRecordingAccessUntil({ linkedAt, accessUntil: null })
		expect(until.toISOString()).toBe("2026-04-01T00:00:00.000Z")
	})

	it("extends from the later of now and current accessUntil", () => {
		const now = new Date("2026-06-01T00:00:00.000Z")
		const future = new Date("2026-07-01T00:00:00.000Z")
		const fromFuture = computeExtendedAccessUntil(future, now)
		expect(fromFuture.toISOString()).toBe("2027-07-01T00:00:00.000Z")

		const past = new Date("2026-01-01T00:00:00.000Z")
		const fromPast = computeExtendedAccessUntil(past, now)
		expect(fromPast.toISOString()).toBe("2027-06-01T00:00:00.000Z")
	})
})
