import {
	CreateEnbAccessRequestSchema,
	CtcComplianceFormSchema,
	SubmitVirtualEnbAccessRequestSchema,
} from "@repo/contracts/dist/modules/v1/registry/enb-compliance.schema.js"

const validCompliance = {
	requestingPartyIdentityCheck: "Government ID presented",
	notarialActDate: "2026-01-15",
	documentType: "Affidavit",
	principalNames: "Juan Dela Cruz",
	purposeOfRequest: "Verify notarial act",
	entryRequested: "Book 1 / Entry 12",
	lawEnforcementCourtOrderAttached: false,
	paymentMethod: "cash" as const,
}

describe("CtcComplianceFormSchema law enforcement", () => {
	it("rejects law enforcement without court order notes", () => {
		const result = CtcComplianceFormSchema.safeParse({
			...validCompliance,
			lawEnforcementCourtOrderAttached: true,
		})
		expect(result.success).toBe(false)
	})

	it("accepts law enforcement with court order notes", () => {
		const result = CtcComplianceFormSchema.safeParse({
			...validCompliance,
			lawEnforcementCourtOrderAttached: true,
			lawEnforcementNotes: "RTC Branch 45 search warrant",
		})
		expect(result.success).toBe(true)
	})
})

describe("CreateEnbAccessRequestSchema", () => {
	it("requires signature image data URL", () => {
		const result = CreateEnbAccessRequestSchema.safeParse({
			bookNo: "12",
			requestType: "inspect",
			requesterName: "Maria Santos",
			requesterAddress: "Manila",
			lawfulPurpose: "Research",
			requesterSignatureImageData: "not-a-data-url",
			enbCompliance: validCompliance,
		})
		expect(result.success).toBe(false)
	})

	it("accepts physical inspect request with compliance form", () => {
		const result = CreateEnbAccessRequestSchema.safeParse({
			bookNo: "12",
			requestType: "inspect",
			requesterName: "Maria Santos",
			requesterAddress: "Manila",
			lawfulPurpose: "Research",
			requesterSignatureImageData: "data:image/png;base64,iVBORw0KGgo=",
			enbCompliance: validCompliance,
		})
		expect(result.success).toBe(true)
	})
})

describe("SubmitVirtualEnbAccessRequestSchema", () => {
	it("includes disposal request type", () => {
		const result = SubmitVirtualEnbAccessRequestSchema.safeParse({
			enpUserId: "enp-1",
			bookNo: "3",
			entryNumber: "15",
			requestType: "disposal",
			requesterName: "Ana Reyes",
			requesterAddress: "Quezon City",
			lawfulPurpose: "Disposal verification",
			signatureImageData: "data:image/png;base64,iVBORw0KGgo=",
			enbCompliance: { ...validCompliance, paymentMethod: "online" },
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.requestType).toBe("disposal")
		}
	})
})
