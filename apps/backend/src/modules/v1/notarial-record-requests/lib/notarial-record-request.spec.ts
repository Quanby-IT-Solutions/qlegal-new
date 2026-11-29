import {
	DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL,
	InspectionLetterInputSchema,
	ReproductionLetterInputSchema,
	SubmitInspectionRequestSchema,
} from "@repo/contracts"

import {
	buildNotarialRecordPrefill,
	newNotarialRecordReferenceNo,
	normalizeNotarialSupportingFiles,
	notarialRecordAvailableDocuments,
	notarialRecordViewerRole,
	notarialRecordWitnessNames,
	notarialSupportingFileIds,
	notarizationModeFromSession,
	toInspectionLetterFields,
	toReproductionLetterFields,
} from "./notarial-record-request"

const act = {
	enpUserId: "enp-1",
	executedAt: new Date("2026-11-20T03:00:00Z"),
	title: "Deed of Absolute Sale",
	parties: [
		{ name: "Juan Dela Cruz", role: "principal" },
		{ name: "Maria Santos", role: "Principal" },
		{ name: "Pedro Witness", role: "witness" },
		{ name: "Atty. ENP", role: "enp" },
	],
} as never

const prefill = buildNotarialRecordPrefill({
	act,
	entryNumber: "ENB-2026-0007",
	documentTitle: "Deed of Sale – Lot 5",
	sessionMode: "remote",
	enp: { name: "Atty. Ana Reyes", commissionNo: "NPN-123", address: "Makati City" },
	client: {
		firstName: "Juan",
		middleName: null,
		lastName: "Dela Cruz",
		phoneE164: "+639171234567",
		homeStreet: "1 Rizal St",
		barangay: "Poblacion",
		cityProvince: "Makati",
		email: "juan@example.com",
	},
})

const letter = {
	dateOfRequest: "November 29, 2026",
	requester: {
		fullName: "Juan Dela Cruz",
		position: "",
		company: "",
		address: "1 Rizal St, Poblacion, Makati",
		email: "juan@example.com",
		contactNo: "+639171234567",
		governmentIdType: "Passport",
		governmentIdNo: "P123",
		relationshipToPrincipal: "Self",
	},
	nature: ["virtual_inspection"],
	appointment: {
		arrangement: "virtual",
		preferredDateTime: "Dec 3, 2026 10:00 AM",
		communication: ["email", "email"],
	},
	purposes: ["verification"],
	purposeExplanation: "To confirm the entry.",
	declarationAccepted: true,
	undertakingAccepted: true,
} as const

describe("notarial record request helpers (RON-144)", () => {
	it("builds INS-/REP- reference numbers", () => {
		const now = new Date("2026-11-29T01:00:00Z")
		expect(newNotarialRecordReferenceNo("inspection", now, () => 0)).toBe("INS-20261129-AAAAAA")
		expect(newNotarialRecordReferenceNo("reproduction", now, () => 1)).toBe("REP-20261129-BBBBBB")
	})

	it("maps the session mode to IEN / REN / unknown", () => {
		expect(notarizationModeFromSession("remote")).toBe("ren")
		expect(notarizationModeFromSession("in_person")).toBe("ien")
		expect(notarizationModeFromSession("hybrid")).toBe("unknown")
		expect(notarizationModeFromSession(null)).toBe("unknown")
	})

	it("prefills Section II from the record and the requester from the profile", () => {
		expect(prefill).toMatchObject({
			enpUserId: "enp-1",
			enpName: "Atty. Ana Reyes",
			enpAddress: "Makati City",
			commissionNo: "NPN-123",
			documentType: "Deed of Absolute Sale",
			documentTitle: "Deed of Sale – Lot 5",
			principals: "Juan Dela Cruz, Maria Santos",
			witnesses: "Pedro Witness",
			enbEntryNo: "ENB-2026-0007",
			mode: "ren",
			requester: {
				fullName: "Juan Dela Cruz",
				address: "1 Rizal St, Poblacion, Makati",
				email: "juan@example.com",
				contactNo: "+639171234567",
			},
		})
		expect(prefill.throughEmail).toContain("@")
		expect(notarialRecordWitnessNames(null)).toBe("")
	})

	it("always takes the record section from the record, not the client", () => {
		const parsed = InspectionLetterInputSchema.parse(letter)
		const fields = toInspectionLetterFields(parsed, prefill, "2026-11-29T01:00:00.000Z")
		expect(fields.record.enbEntryNo).toBe("ENB-2026-0007")
		expect(fields.record.mode).toBe("ren")
		expect(fields.enpName).toBe("Atty. Ana Reyes")
		expect(fields.appointment.communication).toEqual(["email"])
		expect(fields.signedAt).toBe("2026-11-29T01:00:00.000Z")
	})

	it("requires the declaration, a purpose and a nature of request", () => {
		const bad = InspectionLetterInputSchema.safeParse({
			...letter,
			nature: [],
			purposes: [],
			declarationAccepted: false,
		})
		expect(bad.success).toBe(false)
		const paths = bad.error!.issues.map(i => i.path.join("."))
		expect(paths).toEqual(expect.arrayContaining(["nature", "purposes", "declarationAccepted"]))
	})

	it("requires proof of authority only when acting for someone else", () => {
		const base = {
			appointmentId: "6f1c1b0e-6f0a-4c3c-9d7e-1a2b3c4d5e6f",
			documentFileId: "file-1",
			letter,
			signature: { imageDataUrl: "data:image/png;base64,AAAA", signatureType: "drawn" },
		}
		expect(
			SubmitInspectionRequestSchema.safeParse({
				...base,
				supportingFiles: { validIdFileObjectId: "id-1", actingOnBehalf: true },
			}).success
		).toBe(false)
		expect(
			SubmitInspectionRequestSchema.safeParse({
				...base,
				supportingFiles: { validIdFileObjectId: "id-1", actingOnBehalf: false },
			}).success
		).toBe(true)
	})

	it("normalizes supporting files and drops authority when not acting for another", () => {
		const files = normalizeNotarialSupportingFiles({
			validIdFileObjectId: " id-1 ",
			actingOnBehalf: false,
			authorityFileObjectId: "auth-1",
			otherFileObjectIds: ["x", "x", "y"],
		})
		expect(files).toEqual({
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			otherFileObjectIds: ["x", "y"],
		})
		expect(notarialSupportingFileIds(files)).toEqual(["id-1", "x", "y"])
	})

	it("lets only the principal, the originating ENP or their secretary view", () => {
		const base = { clientUserId: "c", enpUserId: "e", secretaryCanView: false }
		expect(notarialRecordViewerRole({ ...base, viewerUserId: "c" })).toBe("principal")
		expect(notarialRecordViewerRole({ ...base, viewerUserId: "e" })).toBe("enp")
		expect(notarialRecordViewerRole({ ...base, viewerUserId: "s" })).toBeNull()
		expect(notarialRecordViewerRole({ ...base, viewerUserId: "s", secretaryCanView: true })).toBe(
			"secretary"
		)
	})

	it("builds Template B fields with Section I and THROUGH from the record (RON-145)", () => {
		const parsed = ReproductionLetterInputSchema.parse({
			dateOfRequest: "November 29, 2026",
			requestingPartyName: "Juan Dela Cruz",
			requestTypes: ["enb_entry_copy", "enb_entry_copy"],
			purposes: ["personal_records"],
			signatory: { address: "Makati", email: "juan@example.com", contactNumber: "0917" },
			declarationAccepted: true,
		})
		const fields = toReproductionLetterFields(parsed, prefill, "2026-11-29T01:00:00.000Z")
		expect(fields.throughEmail).toBe(DEFAULT_NOTARIAL_REQUEST_THROUGH_EMAIL)
		expect(fields.record).toEqual({
			enpName: "Atty. Ana Reyes",
			commissionNo: "NPN-123",
			dateOfNotarization: prefill.dateOfNotarization,
			documentTitle: "Deed of Sale – Lot 5",
			enbEntryNo: "ENB-2026-0007",
			principals: "Juan Dela Cruz, Maria Santos",
		})
		expect(fields.requestTypes).toEqual(["enb_entry_copy"])
		expect(fields.signatory.relationshipToPrincipal).toBe("")
	})

	it("blocks Template B without a type, a purpose or the declaration (RON-145)", () => {
		const bad = ReproductionLetterInputSchema.safeParse({
			dateOfRequest: "x",
			requestingPartyName: "Juan",
			requestTypes: [],
			purposes: [],
			signatory: { address: "a", email: "juan@example.com", contactNumber: "1" },
			declarationAccepted: false,
		})
		expect(bad.success).toBe(false)
		const paths = bad.error!.issues.map(i => i.path.join("."))
		expect(paths).toEqual(
			expect.arrayContaining(["requestTypes", "purposes", "declarationAccepted"])
		)
	})

	it("offers the signed request letter as a document", () => {
		expect(notarialRecordAvailableDocuments({ kind: "inspection" })).toEqual(["inspection_request"])
		expect(notarialRecordAvailableDocuments({ kind: "reproduction" })).toEqual([
			"reproduction_request",
		])
	})
})
