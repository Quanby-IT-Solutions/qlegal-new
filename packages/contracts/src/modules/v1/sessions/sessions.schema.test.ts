import { describe, expect, it } from "vitest"

import {
	ListMeetingDocumentSignersInputSchema,
	MeetingEnbSignatureRequestSchema,
} from "./sessions.schema"

describe("ListMeetingDocumentSignersInputSchema", () => {
	it("accepts boolean awaitDoconchainSync", () => {
		expect(
			ListMeetingDocumentSignersInputSchema.safeParse({
				meetingId: "apt-1",
				documentId: "file-1",
				awaitDoconchainSync: true,
			}).success
		).toBe(true)
	})

	it("coerces GET query-string awaitDoconchainSync=true", () => {
		const parsed = ListMeetingDocumentSignersInputSchema.safeParse({
			meetingId: "apt-1",
			documentId: "file-1",
			awaitDoconchainSync: "true",
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) {
			expect(parsed.data.awaitDoconchainSync).toBe(true)
		}
	})
})

describe("MeetingEnbSignatureRequestSchema preSignedForSigner", () => {
	const base = {
		id: "req-1",
		appointmentId: "apt-1",
		registryActId: "act-1",
		signerUserId: "user-1",
		signerRole: "principal",
		signerName: "Elena Reyes",
		entryNumber: "2026-0001",
		documentTitle: "Affidavit of Loss",
		status: "pending",
		signatureAcknowledgment: null,
		signatureImageData: null,
		signedAt: null,
	}

	it("defaults preSignedForSigner to false when the field is omitted", () => {
		const parsed = MeetingEnbSignatureRequestSchema.safeParse(base)
		expect(parsed.success).toBe(true)
		if (parsed.success) expect(parsed.data.preSignedForSigner).toBe(false)
	})

	it("accepts an explicit ENP-confirmed pre-signed flag", () => {
		const parsed = MeetingEnbSignatureRequestSchema.safeParse({
			...base,
			preSignedForSigner: true,
		})
		expect(parsed.success).toBe(true)
		if (parsed.success) expect(parsed.data.preSignedForSigner).toBe(true)
	})
})
