import { describe, expect, it } from "vitest"

import {
	CreateEnbAccessRequestSchema,
	CtcComplianceFormSchema,
	DecideEnbAccessRequestSchema,
	ProtestProceedingsSchema,
	RecordIncompleteActSchema,
	SubmitVirtualEnbAccessRequestSchema,
} from "./enb-compliance.schema"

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

const validVirtualRequest = {
	enpUserId: "enp-1",
	bookNo: "3",
	entryNumber: "15",
	requestType: "inspect" as const,
	requesterName: "Ana Reyes",
	requesterAddress: "Quezon City",
	lawfulPurpose: "Verify notarial act",
	signatureImageData: "data:image/png;base64,iVBORw0KGgo=",
	enbCompliance: validCompliance,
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
			...validVirtualRequest,
			requestType: "disposal",
			enbCompliance: { ...validCompliance, paymentMethod: "online" },
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.requestType).toBe("disposal")
		}
	})

	it("requires book, entry, or registry act scope", () => {
		const result = SubmitVirtualEnbAccessRequestSchema.safeParse({
			...validVirtualRequest,
			bookNo: undefined,
			entryNumber: undefined,
			registryActId: undefined,
		})
		expect(result.success).toBe(false)
	})

	it("accepts registry act id without book or entry", () => {
		const result = SubmitVirtualEnbAccessRequestSchema.safeParse({
			...validVirtualRequest,
			registryActId: "act-1",
			bookNo: undefined,
			entryNumber: undefined,
		})
		expect(result.success).toBe(true)
	})

	it("rejects physical requests paid online", () => {
		const result = SubmitVirtualEnbAccessRequestSchema.safeParse({
			...validVirtualRequest,
			requestMode: "physical",
			enbCompliance: { ...validCompliance, paymentMethod: "online" },
		})
		expect(result.success).toBe(false)
	})
})

describe("DecideEnbAccessRequestSchema", () => {
	it("requires ENP signature when granting access", () => {
		const result = DecideEnbAccessRequestSchema.safeParse({
			id: "req-1",
			outcome: "granted",
		})
		expect(result.success).toBe(false)
	})

	it("accepts grant with ENP signature image", () => {
		const result = DecideEnbAccessRequestSchema.safeParse({
			id: "req-1",
			outcome: "granted",
			enpSignatureImageData: "data:image/png;base64,iVBORw0KGgo=",
		})
		expect(result.success).toBe(true)
	})

	it("allows refusal without ENP signature", () => {
		const result = DecideEnbAccessRequestSchema.safeParse({
			id: "req-1",
			outcome: "refused",
			refusalReason: "Insufficient lawful purpose",
		})
		expect(result.success).toBe(true)
	})
})

describe("ProtestProceedingsSchema", () => {
	it("coerces timestamp strings to dates", () => {
		const result = ProtestProceedingsSchema.safeParse({
			registryActId: "act-1",
			demandBy: null,
			demandWhen: null,
			demandWhere: null,
			sumDemanded: null,
			presented: null,
			presentationNotes: null,
			notices: [],
			otherFacts: null,
			createdAt: "2026-01-15T00:00:00.000Z",
			updatedAt: "2026-01-16T00:00:00.000Z",
		})
		expect(result.success).toBe(true)
		if (result.success) {
			expect(result.data.createdAt).toBeInstanceOf(Date)
			expect(result.data.updatedAt).toBeInstanceOf(Date)
		}
	})
})

describe("RecordIncompleteActSchema", () => {
	const base = {
		title: "Affidavit — session aborted",
		actType: "jurat" as const,
		incompleteReason: "Unstable network connection",
		incompleteCircumstances: "Video conference kept disconnecting",
	}

	it("requires at least one named principal", () => {
		expect(RecordIncompleteActSchema.safeParse({ ...base, parties: [] }).success).toBe(false)
		expect(
			RecordIncompleteActSchema.safeParse({
				...base,
				parties: [{ name: "Pending", role: "Principal" }],
			}).success
		).toBe(false)
	})

	it("accepts an incomplete act with a principal name", () => {
		const result = RecordIncompleteActSchema.safeParse({
			...base,
			parties: [{ name: "Juan Dela Cruz", role: "Principal" }],
		})
		expect(result.success).toBe(true)
	})
})
