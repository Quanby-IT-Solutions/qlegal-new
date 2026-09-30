import { describe, expect, it } from "vitest"

import { RegistryActSchema } from "./registry.schema"

describe("RegistryActSchema storage fields", () => {
	const base = {
		id: "act-1",
		enpId: "enp-1",
		actNumber: "ACT-2026-001",
		entryNumber: "1-1-1-2026",
		completionStatus: "completed" as const,
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		actType: "acknowledgment" as const,
		title: "Test",
		parties: [{ name: "A", role: "principal" }],
		executedAt: "2026-01-01T12:00:00.000Z",
		documentUrl: null,
		documentFileObjectId: null,
		doconchainProjectUuid: null,
		doconchainDocumentCode: null,
		documentPassword: null,
		scStatus: "draft" as const,
		scSubmittedAt: null,
		scSyncedAt: null,
		scRejectionReason: null,
		scExternalRef: null,
		appointmentId: null,
		appointmentPurpose: null,
		sessionMode: null,
		signingMode: null,
		bookNo: "1",
		pageNo: "1",
		feePhp: 100,
		notarizationLocation: null,
		createdAt: new Date("2026-01-01T12:00:00.000Z"),
		updatedAt: new Date("2026-01-01T12:00:00.000Z"),
	}

	it("accepts active storage entitlement", () => {
		const parsed = RegistryActSchema.parse({
			...base,
			storageExpiresAt: "2026-04-01T12:00:00.000Z",
			storageStatus: "active",
			storageDaysRemaining: 60,
		})
		expect(parsed.storageStatus).toBe("active")
		expect(parsed.storageDaysRemaining).toBe(60)
	})

	it("accepts expired storage entitlement", () => {
		const parsed = RegistryActSchema.parse({
			...base,
			storageExpiresAt: "2026-01-10T12:00:00.000Z",
			storageStatus: "expired",
			storageDaysRemaining: -5,
		})
		expect(parsed.storageStatus).toBe("expired")
	})
})
