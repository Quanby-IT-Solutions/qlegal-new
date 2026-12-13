import { describe, expect, it } from "vitest"

import {
	additionalPartyInvitesFromSigningDetails,
	applyQuotePartySigningStatuses,
	applyReplacementSignerStatuses,
	CreateDocumentReviewRequestSchema,
	CreateEnpInitiatedDocumentReviewSchema,
	documentNotarizationModeLabel,
	DocumentReviewRequestSchema,
	DocumentSigningDetailsInputSchema,
	DocumentSigningDetailsSchema,
	enpSigningPartyRoleMessage,
	hybridSigningPartyGuestsFromSigningDetails,
	isStaleAllUnsignedUnderPreSignedMode,
	partySigningStatusLabel,
	reconcileSigningDetailsForMode,
	RemoveDocumentReviewFileSchema,
	ReplaceDocumentReviewFileSchema,
	replacementPartyNeedsStatus,
	resolveCreateFileSigning,
	SendDocumentReviewQuoteSchema,
	resolveEnpClientDisplayName,
	sanitizeSigningDisplayName,
	sanitizeSigningNamePart,
	signingPartyEmailLabel,
	signingPartyLegalNameError,
	signingPartyRoleLabel,
	storedSigningPartyRole,
	UploadDocumentReviewFileVersionSchema,
	witnessEmailsFromSigningDetails,
	witnessPartyEmailErrors,
} from "./document-review-requests.schema.js"

const HOUR_MS = 60 * 60 * 1000
const SECRETARY = { secretaryName: "Ana Reyes", secretaryPhone: "09170000000" }

function consultationInput(proposedSlots: string[]) {
	return {
		title: "Consultation",
		appointmentPurpose: "consultation" as const,
		sessionMode: "remote" as const,
		durationMinutes: 60,
		proposedSlots,
		// A consultation is refused without it; these cases are about the schedule.
		disclaimerAccepted: true,
	}
}

function proposedSlotsIssue(input: unknown) {
	const result = CreateDocumentReviewRequestSchema.safeParse(input)
	if (result.success) return undefined
	return result.error.issues.find(issue => issue.path[0] === "proposedSlots")
}

describe("CreateDocumentReviewRequestSchema consultation scheduling", () => {
	it("rejects a consultation without a scheduled time", () => {
		expect(proposedSlotsIssue(consultationInput([]))?.message).toBe(
			"Choose a date and time for your consultation."
		)
	})

	it("rejects a past consultation time", () => {
		const past = new Date(Date.now() - HOUR_MS).toISOString()
		expect(proposedSlotsIssue(consultationInput([past]))).toBeDefined()
	})

	it("rejects more than one consultation time", () => {
		const a = new Date(Date.now() + HOUR_MS).toISOString()
		const b = new Date(Date.now() + 2 * HOUR_MS).toISOString()
		expect(proposedSlotsIssue(consultationInput([a, b]))).toBeDefined()
	})

	it("accepts one future consultation time", () => {
		const future = new Date(Date.now() + HOUR_MS).toISOString()
		expect(CreateDocumentReviewRequestSchema.safeParse(consultationInput([future])).success).toBe(
			true
		)
	})

	it("does not require a time for notarization", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
		})
		expect(result.success).toBe(true)
	})

	it("accepts a REN session length of 30, 60, or 120 minutes on notarization", () => {
		for (const durationMinutes of [30, 60, 120]) {
			expect(
				CreateDocumentReviewRequestSchema.safeParse({
					title: "Deed",
					appointmentPurpose: "notarization",
					documents: [{ fileObjectId: "file-1" }],
					durationMinutes,
				}).success
			).toBe(true)
		}
	})

	it("rejects an unsupported notarization session length", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
			durationMinutes: 90,
		})
		expect(result.success).toBe(false)
		expect(result.error?.issues.some(issue => issue.path[0] === "durationMinutes")).toBe(true)
	})

	it("accepts an optional company retainer name", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
			enpId: "enp_1",
			companyRetainerName: "Acme Holdings",
		})
		expect(result.success).toBe(true)
		if (result.success) expect(result.data.companyRetainerName).toBe("Acme Holdings")
	})

	it("rejects a company retainer name over 200 characters", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
			companyRetainerName: "A".repeat(201),
		})
		expect(result.success).toBe(false)
		expect(result.error?.issues.some(issue => issue.path[0] === "companyRetainerName")).toBe(true)
	})
})

describe("SendDocumentReviewQuoteSchema", () => {
	it("accepts an optional consultation meeting time", () => {
		const at = new Date(Date.now() + HOUR_MS).toISOString()
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			consultationScheduledAt: at,
		})
		expect(result.success).toBe(true)
		if (result.success) expect(result.data.consultationScheduledAt).toBe(at)
	})

	it("requires document type and signing status confirmation for quoted files", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "acknowledgment",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					signingMode: "live",
					edstCount: 1,
					edstAmountPhp: 30,
					edstAtcCode: "DS200",
				},
			],
		})

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.map(issue => issue.path.join("."))).toEqual([
				"lineItems.0.documentTypeConfirmed",
				"lineItems.0.signingStatusConfirmed",
			])
		}
	})

	it("requires document type confirmation and not signing status when no signing mode is sent", () => {
		const missingType = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "acknowledgment",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					edstCount: 1,
					edstAmountPhp: 30,
					edstAtcCode: "DS200",
				},
			],
		})

		expect(missingType.success).toBe(false)
		if (!missingType.success) {
			expect(missingType.error.issues.map(issue => issue.path.join("."))).toEqual([
				"lineItems.0.documentTypeConfirmed",
			])
		}

		const confirmed = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "acknowledgment",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					documentTypeConfirmed: true,
					edstCount: 1,
					edstAmountPhp: 30,
					edstAtcCode: "DS200",
				},
			],
		})
		expect(confirmed.success).toBe(true)
	})

	it("rejects a pre-signed quote when the notarial act is Jurat", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "jurat",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					documentTypeConfirmed: true,
					signingStatusConfirmed: true,
					signingMode: "pre_signed",
					edstCount: 1,
					edstAmountPhp: 30,
					edstAtcCode: "DS200",
				},
			],
		})
		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.some(issue => /must be unsigned/i.test(issue.message))).toBe(true)
		}
	})

	it("allows a pre-signed quote for an affidavit when the act is not Jurat", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			lineItems: [
				{
					fileObjectId: "file-1",
					notarizationType: "acknowledgment",
					feePhp: 500,
					documentType: "Affidavit of Loss",
					documentTypeConfirmed: true,
					signingStatusConfirmed: true,
					signingMode: "pre_signed",
					edstCount: 1,
					edstAmountPhp: 30,
					edstAtcCode: "DS200",
				},
			],
		})
		expect(result.success).toBe(true)
	})

	it("requires a reviewer counterproposal when the client time is rejected", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			clientTimeDecision: "propose_another_time",
		})

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues).toContainEqual(
				expect.objectContaining({
					path: ["reviewerProposedSlot"],
				})
			)
		}
	})

	it("accepts a client time without requiring a counterproposal", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			clientTimeDecision: "accept_client_time",
		})

		expect(result.success).toBe(true)
	})
})

describe("DocumentSigningDetailsSchema", () => {
	const base = {
		mode: "pre_signed" as const,
		partyStructure: "individual" as const,
		principalCapacity: "representative" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Maria Santos",
				signedAt: "2026-10-01",
				signedLocation: "Manila",
			},
		],
	}

	it("accepts representative capacity and pre-signed facts", () => {
		expect(DocumentSigningDetailsSchema.safeParse(base).success).toBe(true)
	})

	describe("requesterOnly (I'm not a signer)", () => {
		const requesterOnlyDetails = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{
					partyIndex: 0,
					name: "Ana Cruz",
					requesterOnly: true,
					signedAt: null,
					signedLocation: null,
				},
				{
					partyIndex: 1,
					name: "Ben Reyes",
					email: "ben@example.com",
					role: "client" as const,
					signingStatus: "to_sign" as const,
					signedAt: null,
					signedLocation: null,
				},
			],
		}

		it("accepts a requester-only uploader when another signer is added", () => {
			expect(DocumentSigningDetailsSchema.safeParse(requesterOnlyDetails).success).toBe(true)
		})

		it("rejects requesterOnly without another signer", () => {
			const result = DocumentSigningDetailsSchema.safeParse({
				...requesterOnlyDetails,
				partyStructure: "individual",
				parties: [requesterOnlyDetails.parties[0]],
			})
			expect(result.success).toBe(false)
			if (!result.success) {
				expect(result.error.issues).toContainEqual(
					expect.objectContaining({
						path: ["parties"],
						message: "Add at least one other signer when you are not a signer of this document.",
					})
				)
			}
		})

		it("rejects requesterOnly on any party other than the uploader", () => {
			const result = DocumentSigningDetailsSchema.safeParse({
				...requesterOnlyDetails,
				parties: [
					requesterOnlyDetails.parties[0],
					{ ...requesterOnlyDetails.parties[1], requesterOnly: true },
				],
			})
			expect(result.success).toBe(false)
			if (!result.success) {
				expect(result.error.issues).toContainEqual(
					expect.objectContaining({
						path: ["parties", 1, "requesterOnly"],
						message: "Only the uploader can be tagged as not a signer.",
					})
				)
			}
		})
	})

	it("rejects incomplete pre-signed facts", () => {
		const result = DocumentSigningDetailsSchema.safeParse({
			...base,
			parties: [{ ...base.parties[0], signedAt: null }],
		})
		expect(result.success).toBe(false)
	})

	it("requires a place of signing only for a pre-signed document", () => {
		const missingPlace = DocumentSigningDetailsSchema.safeParse({
			...base,
			parties: [{ ...base.parties[0], signedLocation: null }],
		})
		expect(missingPlace.success).toBe(false)
		if (!missingPlace.success) {
			expect(missingPlace.error.issues).toContainEqual(
				expect.objectContaining({
					path: ["parties", 0, "signedLocation"],
					message: "Place of signing is required.",
				})
			)
		}

		expect(
			DocumentSigningDetailsSchema.safeParse({
				mode: "live",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: null }],
			}).success
		).toBe(true)
	})

	it("rejects an additional party named JD or John alone", () => {
		for (const loneName of ["JD", "John"]) {
			const result = DocumentSigningDetailsSchema.safeParse({
				mode: "live",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties: [
					{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: "Manila" },
					{
						partyIndex: 1,
						name: loneName,
						firstName: loneName,
						lastName: "",
						email: "ana@example.com",
						signedAt: null,
						signedLocation: "Quezon City",
					},
				],
			})

			expect(result.success).toBe(false)
			if (!result.success) {
				expect(result.error.issues).toContainEqual(
					expect.objectContaining({
						path: ["parties", 1, "firstName"],
						message: "Enter the full legal name as it appears on the ID.",
					})
				)
			}
		}
	})

	it("scrubs OCR junk from signing name parts and ENP client display names", () => {
		expect(sanitizeSigningNamePart(".Quitalig")).toBe("Quitalig")
		expect(sanitizeSigningDisplayName("Analyn .Quitalig")).toBe("Analyn Quitalig")
		expect(
			resolveEnpClientDisplayName({
				accountName: "Analyn Colibao Quitalig",
				firstName: "Analyn",
				lastName: ".Quitalig",
				email: "analyn@example.com",
			})
		).toBe("Analyn Quitalig")
		expect(
			resolveEnpClientDisplayName({
				accountName: "Analyn Colibao Quitalig",
				firstName: "X",
				lastName: ".",
				email: "analyn@example.com",
			})
		).toBe("Analyn Colibao Quitalig")
		expect(signingPartyLegalNameError({ firstName: "Analyn", lastName: "Quitalig" })).toBeNull()
	})

	it("rejects a single-letter first or last name", () => {
		const result = DocumentSigningDetailsSchema.safeParse({
			mode: "live",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [
				{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: "Manila" },
				{
					partyIndex: 1,
					name: "J Cruz",
					firstName: "J",
					lastName: "Cruz",
					email: "ana@example.com",
					signedAt: null,
					signedLocation: "Quezon City",
				},
			],
		})

		expect(result.success).toBe(false)
		if (!result.success) {
			expect(result.error.issues.map(issue => issue.message)).toContain(
				"Enter the full legal name as it appears on the ID."
			)
		}
	})

	it("accepts a live document when every party has a place of signing", () => {
		expect(
			DocumentSigningDetailsSchema.safeParse({
				mode: "live",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: "Quezon City" },
				],
			}).success
		).toBe(true)
	})

	it("keeps a pre-signed multi-party row that has no signing status", () => {
		expect(
			DocumentSigningDetailsSchema.safeParse({
				mode: "pre_signed",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties: [
					{
						partyIndex: 0,
						name: "Maria Santos",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
					{
						partyIndex: 1,
						name: "Ana Reyes",
						email: "ana@example.com",
						signedAt: "2026-10-02",
						signedLocation: "Quezon City",
					},
				],
			}).success
		).toBe(true)
	})
})

describe("DocumentSigningDetailsInputSchema", () => {
	const parties = [
		{
			partyIndex: 0,
			name: "Maria Santos",
			signingStatus: "pre_signed" as const,
			signedAt: "2026-10-01",
			signedLocation: "Manila",
		},
		{
			partyIndex: 1,
			name: "Ana Reyes",
			email: "ana@example.com",
			signingStatus: "to_sign" as const,
			signedAt: null,
			signedLocation: null,
		},
	]

	it("requires a signing status for every party when the document is pre-signed with multiple parties", () => {
		expect(
			DocumentSigningDetailsInputSchema.safeParse({
				mode: "pre_signed",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties,
			}).success
		).toBe(true)

		const missing = DocumentSigningDetailsInputSchema.safeParse({
			mode: "pre_signed",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [{ ...parties[0], signingStatus: null }, parties[1]],
		})
		expect(missing.success).toBe(false)
		if (!missing.success) {
			expect(missing.error.issues).toContainEqual(
				expect.objectContaining({
					path: ["parties", 0, "signingStatus"],
					message: "Choose whether this party already signed or will sign during the session.",
				})
			)
		}

		const invalid = DocumentSigningDetailsInputSchema.safeParse({
			mode: "pre_signed",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [{ ...parties[0], signingStatus: "signed" }, parties[1]],
		})
		expect(invalid.success).toBe(false)
	})

	it("requires date and place only for a pre-signed party, and not for a party who signs during the session", () => {
		const missingFacts = DocumentSigningDetailsInputSchema.safeParse({
			mode: "pre_signed",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [{ ...parties[0], signedAt: null, signedLocation: null }, parties[1]],
		})
		expect(missingFacts.success).toBe(false)
		if (!missingFacts.success) {
			expect(missingFacts.error.issues.map(issue => issue.path)).toEqual(
				expect.arrayContaining([
					["parties", 0, "signedLocation"],
					["parties", 0, "signedAt"],
				])
			)
		}

		expect(
			DocumentSigningDetailsInputSchema.safeParse({
				mode: "pre_signed",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties: [parties[0], { ...parties[1], signedAt: "2026-10-03", signedLocation: "Makati" }],
			}).success
		).toBe(true)
	})

	it("rejects a pre-signed signing date after today in Manila", () => {
		const future = DocumentSigningDetailsInputSchema.safeParse({
			mode: "pre_signed",
			partyStructure: "individual",
			principalCapacity: "individual",
			parties: [
				{
					partyIndex: 0,
					name: "Maria Santos",
					signingStatus: "pre_signed",
					signedAt: "2099-01-01",
					signedLocation: "Manila",
				},
			],
		})
		expect(future.success).toBe(false)
		if (!future.success) {
			expect(future.error.issues).toContainEqual(
				expect.objectContaining({
					path: ["parties", 0, "signedAt"],
					message: "This date can't be in the future.",
				})
			)
		}

		expect(
			DocumentSigningDetailsSchema.safeParse({
				mode: "pre_signed",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{
						partyIndex: 0,
						name: "Maria Santos",
						signedAt: "2099-01-01",
						signedLocation: "Manila",
					},
				],
			}).success
		).toBe(true)
	})

	it("does not require a signing status for one principal or a live session", () => {
		expect(
			DocumentSigningDetailsInputSchema.safeParse({
				mode: "pre_signed",
				partyStructure: "individual",
				principalCapacity: "individual",
				parties: [
					{
						partyIndex: 0,
						name: "Maria Santos",
						signingStatus: null,
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
				],
			}).success
		).toBe(true)
		expect(
			DocumentSigningDetailsInputSchema.safeParse({
				mode: "live",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties: [
					{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: null },
					{
						partyIndex: 1,
						name: "Ana Reyes",
						email: "ana@example.com",
						signedAt: null,
						signedLocation: null,
					},
				],
			}).success
		).toBe(true)
	})
})

describe("resolveCreateFileSigning", () => {
	const live = {
		mode: "live" as const,
		partyStructure: "individual" as const,
		principalCapacity: "individual" as const,
		parties: [{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: "Manila" }],
	}
	const preSigned = {
		mode: "pre_signed" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Maria Santos",
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-01",
				signedLocation: "Manila",
			},
			{
				partyIndex: 1,
				name: "Juan Cruz",
				firstName: "Juan",
				lastName: "Cruz",
				email: "juan@example.com",
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			},
			{
				partyIndex: 2,
				name: "Ana Reyes",
				firstName: "Ana",
				lastName: "Reyes",
				email: "ana@example.com",
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-02",
				signedLocation: "Quezon City",
			},
		],
	}

	it("accepts a different status and party list on each attached document", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			documents: [
				{ fileObjectId: "file-1", signingDetails: live },
				{ fileObjectId: "file-2", signingDetails: preSigned },
			],
		})
		expect(result.success).toBe(true)
	})

	it("keeps each document's status and signer count, and rolls the request up", () => {
		const resolved = resolveCreateFileSigning({
			signingMode: "live",
			documents: [{ signingDetails: live }, { signingDetails: preSigned }],
		})

		expect(resolved.files[0]).toMatchObject({
			signingMode: "live",
			clientSigningMode: "live",
			expectedSessionSignerCount: 2,
			clientSigningDetails: live,
		})
		expect(resolved.files[1]).toMatchObject({
			signingMode: "pre_signed",
			expectedSessionSignerCount: 3,
		})
		expect(resolved.requestSigningMode).toBe("pre_signed")
		expect(resolved.requestExpectedSessionSignerCount).toBe(3)
	})

	it("copies one request-level answer onto every file when documents omit signing details", () => {
		const resolved = resolveCreateFileSigning({
			signingMode: "pre_signed",
			documentSigningDetails: preSigned,
			documents: [{}, {}],
		})

		expect(resolved.requestSigningMode).toBe("pre_signed")
		expect(resolved.requestExpectedSessionSignerCount).toBe(3)
		const stored = {
			...preSigned,
			parties: preSigned.parties.map((party, index) =>
				index === 0 ? party : { ...party, role: "witness" as const }
			),
		}
		expect(resolved.files).toEqual([
			{
				signingMode: "pre_signed",
				clientSigningMode: "pre_signed",
				expectedSessionSignerCount: 3,
				clientSigningDetails: stored,
			},
			{
				signingMode: "pre_signed",
				clientSigningMode: "pre_signed",
				expectedSessionSignerCount: 3,
				clientSigningDetails: stored,
			},
		])
	})

	it("saves the composed display name for an additional party", () => {
		const resolved = resolveCreateFileSigning({
			documents: [
				{
					signingDetails: {
						mode: "live",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Maria Santos",
								signedAt: null,
								signedLocation: "Manila",
							},
							{
								partyIndex: 1,
								name: "ignored",
								firstName: "Juan",
								middleName: "Dela",
								lastName: "Cruz",
								suffix: "Jr.",
								email: "juan@example.com",
								signedAt: null,
								signedLocation: "Quezon City",
							},
						],
					},
				},
			],
		})

		expect(resolved.files[0]?.clientSigningDetails?.parties[1]?.name).toBe("Juan Dela Cruz Jr.")
		expect(resolved.files[0]?.clientSigningDetails?.parties[1]?.role).toBe("witness")
		expect(resolved.files[0]?.clientSigningDetails?.parties[0]?.name).toBe("Maria Santos")
	})

	it("keeps a full name when the added party has no split parts", () => {
		const resolved = resolveCreateFileSigning({
			documents: [
				{
					signingDetails: {
						mode: "live",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Maria Santos",
								signedAt: null,
								signedLocation: null,
							},
							{
								partyIndex: 1,
								name: "Ana Maria Reyes",
								role: "client",
								email: "ana@example.com",
								signedAt: null,
								signedLocation: null,
							},
						],
					},
				},
			],
		})

		expect(resolved.files[0]?.clientSigningDetails?.parties[1]).toMatchObject({
			name: "Ana Maria Reyes",
			role: "client",
		})
		expect(resolved.files[0]?.expectedSessionSignerCount).toBe(3)
	})

	it("keeps each signer's status in every flow and clears facts for to sign (FEAT-033)", () => {
		const resolved = resolveCreateFileSigning({
			documents: [
				{
					signingDetails: {
						mode: "live",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Maria Santos",
								signingStatus: "pre_signed",
								signedAt: null,
								signedLocation: null,
							},
							{
								partyIndex: 1,
								name: "Ana Reyes",
								email: "ana@example.com",
								signingStatus: "to_sign",
								signedAt: "2026-10-01",
								signedLocation: "Manila",
							},
						],
					},
				},
				{
					signingDetails: {
						mode: "pre_signed",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Maria Santos",
								signingStatus: "pre_signed",
								signedAt: "2026-10-01",
								signedLocation: "Manila",
							},
							{
								partyIndex: 1,
								name: "Ana Reyes",
								email: "ana@example.com",
								signingStatus: "to_sign",
								signedAt: "2026-10-02",
								signedLocation: "Makati",
							},
						],
					},
				},
			],
		})

		expect(
			resolved.files[0]?.clientSigningDetails?.parties.map(party => party.signingStatus)
		).toEqual(["pre_signed", "to_sign"])
		expect(resolved.files[0]?.clientSigningDetails?.parties[1]).toMatchObject({
			signedAt: null,
			signedLocation: null,
		})
		expect(resolved.files[1]?.clientSigningDetails?.parties[1]).toMatchObject({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
		expect(resolved.files[1]?.clientSigningDetails?.parties[0]).toMatchObject({
			signingStatus: "pre_signed",
			signedAt: "2026-10-01",
			signedLocation: "Manila",
		})
	})
})

describe("SendDocumentReviewQuoteSchema meeting address", () => {
	it("trims a meeting address for an in-person quote", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({
			id: "r1",
			...SECRETARY,
			meetingAddress: "  123 Ayala Ave, Makati City  ",
		})
		expect(result.success).toBe(true)
		if (result.success) expect(result.data.meetingAddress).toBe("123 Ayala Ave, Makati City")
	})

	it("rejects a meeting address too short to find", () => {
		const result = SendDocumentReviewQuoteSchema.safeParse({ id: "r1", meetingAddress: "abc" })
		expect(result.success).toBe(false)
	})
})

describe("CreateEnpInitiatedDocumentReviewSchema", () => {
	const slotAt = new Date(Date.now() + HOUR_MS).toISOString()
	const lineItem = (fileObjectId: string) => ({
		fileObjectId,
		notarizationType: "jurat",
		feePhp: 500,
		feeRemarks: "Standard Rate",
		edstCount: 1,
		edstAmountPhp: 80,
		edstAtcCode: "DS200",
		signingMode: "live",
		expectedSessionSignerCount: 2,
		sessionSignerRoles: ["enp", "principal"],
		sessionSignerSlots: [
			{ role: "enp", scheduledAt: slotAt },
			{ role: "principal", scheduledAt: slotAt },
		],
		documentType: "Affidavit of Loss",
	})
	const payload = {
		...SECRETARY,
		paymentChannel: "altpaynet",
		quoteProposedSlots: [],
		enpRecordingRequested: false,
		signerAdmissionMode: "shared_room",
		lineItems: [lineItem("file-1")],
		clientUserId: "client-1",
		title: "Affidavit.pdf",
		sessionMode: "remote",
		documents: [{ fileObjectId: "file-1", displayName: "Affidavit.pdf" }],
	}

	it("accepts the payload the upload-for-client dialog sends", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse(payload)
		expect(result.success).toBe(true)
	})

	it("accepts client Upload a Document metadata on each file", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			documents: [
				{
					fileObjectId: "file-1",
					displayName: "Affidavit.pdf",
					documentType: "Affidavit of Loss",
					phDocumentType: "affidavit",
					purposeOfNotarization: "Insurance claim",
					notarizationType: "jurat",
					signingDetails: {
						mode: "live",
						partyStructure: "individual",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Juan Dela Cruz",
								signingStatus: "to_sign",
								signedAt: null,
								signedLocation: null,
							},
						],
					},
				},
			],
		})
		expect(result.success).toBe(true)
	})

	it("requires one line item per uploaded document", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			documents: [...payload.documents, { fileObjectId: "file-2" }],
		})
		expect(result.success).toBe(false)
	})

	it("requires at least one document", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			documents: [],
			lineItems: [],
		})
		expect(result.success).toBe(false)
	})

	it("requires external payment details when paying outside the platform", () => {
		const result = CreateEnpInitiatedDocumentReviewSchema.safeParse({
			...payload,
			paymentChannel: "external",
		})
		expect(result.success).toBe(false)
	})

	it("treats reviews without initiatedBy as client-initiated", () => {
		expect(DocumentReviewRequestSchema.shape.initiatedBy.parse(undefined)).toBe("client")
		expect(DocumentReviewRequestSchema.shape.initiatedBy.parse("enp")).toBe("enp")
	})
})

describe("witness emails", () => {
	const parties = [
		{
			partyIndex: 0,
			name: "Client",
			email: "client@example.com",
			signedAt: null,
			signedLocation: "Manila",
		},
		{
			partyIndex: 1,
			name: "Ana Reyes",
			firstName: "Ana",
			lastName: "Reyes",
			signedAt: null,
			signedLocation: "Quezon City",
		},
	]

	it("rejects a remote upload whose additional party has no email", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Deed",
			appointmentPurpose: "notarization",
			sessionMode: "remote",
			documents: [
				{
					fileObjectId: "file-1",
					signingDetails: {
						mode: "live",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties,
					},
				},
			],
		})
		expect(result.success).toBe(false)
	})

	it("keeps older signing details without an email field", () => {
		expect(
			DocumentSigningDetailsSchema.safeParse({
				mode: "live",
				partyStructure: "multiple",
				principalCapacity: "individual",
				parties,
			}).success
		).toBe(true)
	})

	it("collects one address when two documents name the same witness", () => {
		const witness = { email: " Ana@Example.com " }
		expect(
			witnessEmailsFromSigningDetails(
				[
					{ clientSigningDetails: { parties: [{ email: "client@example.com" }, witness] } },
					{ clientSigningDetails: { parties: [{}, { email: "ana@example.com" }] } },
				],
				"client@example.com"
			)
		).toEqual(["ana@example.com"])
		expect(
			witnessPartyEmailErrors(
				{ parties: [{}, { email: "client@example.com" }] },
				"client@example.com"
			)[0]
		).toMatch(/not yours/)
	})

	it("rejects party role enp on create and request-level signing details", () => {
		const enpParty = {
			partyIndex: 1,
			name: "Atty. Ana Reyes",
			role: "enp" as const,
			email: "ana@example.com",
			signedAt: null,
			signedLocation: null,
		}
		const details = {
			mode: "live" as const,
			partyStructure: "multiple" as const,
			principalCapacity: "individual" as const,
			parties: [
				{ partyIndex: 0, name: "Maria Santos", signedAt: null, signedLocation: null },
				enpParty,
			],
		}

		expect(DocumentSigningDetailsSchema.safeParse(details).success).toBe(false)
		expect(enpSigningPartyRoleMessage(details)).toBe("Party role must be client or witness.")
		expect(
			CreateDocumentReviewRequestSchema.safeParse({
				title: "Deed",
				appointmentPurpose: "notarization",
				sessionMode: "remote",
				documents: [{ fileObjectId: "file-1", signingDetails: details }],
			}).success
		).toBe(false)
		expect(
			CreateDocumentReviewRequestSchema.safeParse({
				title: "Deed",
				appointmentPurpose: "notarization",
				sessionMode: "remote",
				documentSigningDetails: details,
				documents: [{ fileObjectId: "file-1" }],
			}).success
		).toBe(false)
	})

	it("labels a party's own signing status and ignores other values", () => {
		expect(partySigningStatusLabel("pre_signed")).toBe("Pre-signed")
		expect(partySigningStatusLabel("to_sign")).toBe("Unsigned")
		expect(partySigningStatusLabel(null)).toBeNull()
		expect(partySigningStatusLabel("enp")).toBeNull()
		expect(partySigningStatusLabel("signed")).toBeNull()
	})

	it("applies ENP quote overrides of Pre-signed ↔ Unsigned and restores signing facts", () => {
		const details = DocumentSigningDetailsSchema.parse({
			mode: "pre_signed",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [
				{
					partyIndex: 0,
					name: "Maria Santos",
					signingStatus: "pre_signed",
					signedAt: "2026-10-01",
					signedLocation: "Manila",
				},
				{
					partyIndex: 1,
					name: "Ana Reyes",
					email: "ana@example.com",
					role: "witness",
					signingStatus: "pre_signed",
					signedAt: "2026-10-02",
					signedLocation: "Makati",
				},
			],
		})

		const unsigned = applyQuotePartySigningStatuses(details, [
			{ signingStatus: "pre_signed", signedAt: "2026-10-01", signedLocation: "Manila" },
			{ signingStatus: "to_sign" },
		])
		expect(unsigned.parties[1]).toMatchObject({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})

		const restored = applyQuotePartySigningStatuses(unsigned, [
			{ signingStatus: "pre_signed", signedAt: "2026-10-01", signedLocation: "Manila" },
			{ signingStatus: "pre_signed", signedAt: "2026-10-02", signedLocation: "Makati" },
		])
		expect(restored.parties[1]).toMatchObject({
			signingStatus: "pre_signed",
			signedAt: "2026-10-02",
			signedLocation: "Makati",
		})
	})

	it("leaves a requester-only uploader unchanged when applying quote status overrides", () => {
		const details = DocumentSigningDetailsSchema.parse({
			mode: "pre_signed",
			partyStructure: "multiple",
			principalCapacity: "individual",
			parties: [
				{
					partyIndex: 0,
					name: "Uploader Only",
					requesterOnly: true,
					signingStatus: null,
					signedAt: null,
					signedLocation: null,
				},
				{
					partyIndex: 1,
					name: "Sean Palacay",
					email: "sean@example.com",
					role: "client",
					signingStatus: "pre_signed",
					signedAt: "2026-10-01",
					signedLocation: "mfnla",
				},
			],
		})

		const applied = applyQuotePartySigningStatuses(details, [
			{ signingStatus: "pre_signed", signedAt: "2026-10-01", signedLocation: "Manila" },
			{ signingStatus: "to_sign" },
		])
		expect(applied.parties[0]).toMatchObject({
			requesterOnly: true,
			signingStatus: null,
			signedAt: null,
			signedLocation: null,
		})
		expect(applied.parties[1]).toMatchObject({
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})

		const nullSlot = applyQuotePartySigningStatuses(details, [
			{ signingStatus: null },
			{ signingStatus: "pre_signed", signedAt: "2026-10-02", signedLocation: "Makati" },
		])
		expect(nullSlot.parties[0]).toMatchObject({
			requesterOnly: true,
			signingStatus: null,
		})
		expect(nullSlot.parties[1]).toMatchObject({
			signingStatus: "pre_signed",
			signedAt: "2026-10-02",
			signedLocation: "Makati",
		})
	})

	it("reconciles a mode-only flip to pre_signed without inventing signed facts", () => {
		const details = DocumentSigningDetailsSchema.parse({
			mode: "live",
			partyStructure: "individual",
			principalCapacity: "individual",
			parties: [
				{
					partyIndex: 0,
					name: "Jamie Samaniego",
					signingStatus: "to_sign",
					signedAt: null,
					signedLocation: null,
				},
			],
		})
		const reconciled = reconcileSigningDetailsForMode(details, "pre_signed")
		expect(reconciled.mode).toBe("pre_signed")
		expect(reconciled.parties[0]).toMatchObject({ signingStatus: "to_sign" })
		expect(isStaleAllUnsignedUnderPreSignedMode(reconciled)).toBe(true)
	})

	it("detects stale all-Unsigned parties under pre_signed mode", () => {
		expect(
			isStaleAllUnsignedUnderPreSignedMode({
				mode: "pre_signed",
				parties: [{ partyIndex: 0, signingStatus: "to_sign" }],
			})
		).toBe(true)
		expect(
			isStaleAllUnsignedUnderPreSignedMode({
				mode: "pre_signed",
				parties: [
					{ partyIndex: 0, signingStatus: "pre_signed" },
					{ partyIndex: 1, signingStatus: "to_sign" },
				],
			})
		).toBe(false)
	})

	it("reads a legacy enp party as a witness and still invites them", () => {
		expect(storedSigningPartyRole("enp")).toBe("witness")
		expect(storedSigningPartyRole("client")).toBe("client")
		expect(signingPartyRoleLabel("enp", 1)).toBe("Witness")
		expect(signingPartyRoleLabel("client", 1)).toBe("Client")
		expect(signingPartyEmailLabel("enp")).toBe("Witness email")
		expect(
			additionalPartyInvitesFromSigningDetails(
				[
					{
						clientSigningDetails: {
							parties: [
								{ email: "client@example.com" },
								{ role: "client", email: "Ana@Example.com" },
								{ role: "enp", email: "notary@example.com" },
								{ role: "witness", email: "witness@example.com" },
							],
						},
					},
				],
				"client@example.com"
			)
		).toEqual([
			{ email: "ana@example.com", intendedRole: "principal" },
			{ email: "notary@example.com", intendedRole: "witness" },
			{ email: "witness@example.com", intendedRole: "witness" },
		])
		expect(
			witnessPartyEmailErrors({
				parties: [{}, { role: "client", email: "" }, { role: "enp", email: "not-an-email" }],
			})
		).toEqual(["Party 2: enter the client email.", "Party 3: enter a valid witness email."])
	})
})

describe("hybridSigningPartyGuestsFromSigningDetails", () => {
	it("returns name, capacity, and IEN/REN for hybrid setup carry-over, and stays unique across files", () => {
		expect(
			hybridSigningPartyGuestsFromSigningDetails(
				[
					{
						clientSigningDetails: {
							parties: [
								{ name: "Client One", email: "client@example.com" },
								{
									role: "client",
									email: "Principal2@Qlegal.local",
									firstName: "Ana",
									lastName: "Reyes",
									principalCapacity: "representative",
									appearanceMode: "in_person",
								},
								{
									role: "witness",
									email: "witness@example.com",
									name: "Jose Cruz",
									appearanceMode: "remote",
								},
							],
						},
					},
					{
						clientSigningDetails: {
							parties: [
								{ name: "Client One" },
								{ role: "client", email: "principal2@qlegal.local", name: "Ana Reyes" },
							],
						},
					},
				],
				"client@example.com"
			)
		).toEqual([
			{
				email: "principal2@qlegal.local",
				intendedRole: "principal",
				name: "Ana Reyes",
				principalCapacity: "representative",
				appearanceMode: "in_person",
				signingStatus: null,
				attendsSession: true,
			},
			{
				email: "witness@example.com",
				intendedRole: "witness",
				name: "Jose Cruz",
				principalCapacity: null,
				appearanceMode: "remote",
				signingStatus: null,
				attendsSession: true,
			},
		])
	})

	it("keeps every additional signer past three, including mixed IEN/REN", () => {
		const added = Array.from({ length: 8 }, (_, index) => ({
			role: index % 2 === 0 ? ("client" as const) : ("witness" as const),
			email: `Signer${index + 2}@Qlegal.local `,
			name: `Signer ${index + 2}`,
			appearanceMode: index % 2 === 0 ? ("in_person" as const) : ("remote" as const),
		}))
		const guests = hybridSigningPartyGuestsFromSigningDetails(
			[{ clientSigningDetails: { mode: "live", parties: [{ name: "Client One" }, ...added] } }],
			"client@example.com"
		)
		expect(guests).toHaveLength(8)
		expect(guests.map(guest => guest.email)).toEqual(
			added.map((_, index) => `signer${index + 2}@qlegal.local`)
		)
		expect(guests.map(guest => guest.appearanceMode)).toEqual([
			"in_person",
			"remote",
			"in_person",
			"remote",
			"in_person",
			"remote",
			"in_person",
			"remote",
		])
		expect(guests.every(guest => guest.attendsSession)).toBe(true)
	})

	it("dedupes the same email across roles, case, and whitespace, and still keeps parties without email", () => {
		const guests = hybridSigningPartyGuestsFromSigningDetails(
			[
				{
					clientSigningDetails: {
						mode: "live",
						parties: [
							{ name: "Client One", email: "client@example.com" },
							{ role: "client", email: " Shared@Qlegal.local ", name: "Ana Reyes" },
							{ role: "witness", email: "shared@qlegal.local", name: "Ana Reyes Witness" },
							{ role: "witness", name: "No Email Witness" },
							{ role: "client", name: "No Email Principal" },
						],
					},
				},
				{
					clientSigningDetails: {
						mode: "live",
						parties: [
							{ name: "Client One" },
							{ role: "witness", name: "No Email Witness" },
							{ role: "witness", name: "Other Nameless" },
						],
					},
				},
			],
			"client@example.com"
		)
		expect(guests).toEqual([
			{
				email: "shared@qlegal.local",
				intendedRole: "principal",
				name: "Ana Reyes",
				principalCapacity: null,
				appearanceMode: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				email: null,
				intendedRole: "witness",
				name: "No Email Witness",
				principalCapacity: null,
				appearanceMode: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				email: null,
				intendedRole: "principal",
				name: "No Email Principal",
				principalCapacity: null,
				appearanceMode: null,
				signingStatus: null,
				attendsSession: true,
			},
			{
				email: null,
				intendedRole: "witness",
				name: "Other Nameless",
				principalCapacity: null,
				appearanceMode: null,
				signingStatus: null,
				attendsSession: true,
			},
		])
	})

	it("marks pre-signed parties as not attending and leaves to_sign parties in the session", () => {
		expect(
			hybridSigningPartyGuestsFromSigningDetails(
				[
					{
						clientSigningDetails: {
							mode: "pre_signed",
							parties: [
								{ name: "Client One", signingStatus: "pre_signed" },
								{
									role: "client",
									email: "signed@qlegal.local",
									name: "Already Signed",
									signingStatus: "pre_signed",
									appearanceMode: "in_person",
								},
								{
									role: "witness",
									email: "live@qlegal.local",
									name: "Still Signing",
									signingStatus: "to_sign",
									appearanceMode: "remote",
								},
								{
									role: "client",
									email: "legacy@qlegal.local",
									name: "Legacy Principal",
								},
							],
						},
					},
				],
				"client@example.com"
			)
		).toEqual([
			{
				email: "signed@qlegal.local",
				intendedRole: "principal",
				name: "Already Signed",
				principalCapacity: null,
				appearanceMode: "in_person",
				signingStatus: "pre_signed",
				attendsSession: false,
			},
			{
				email: "live@qlegal.local",
				intendedRole: "witness",
				name: "Still Signing",
				principalCapacity: null,
				appearanceMode: "remote",
				signingStatus: "to_sign",
				attendsSession: true,
			},
			{
				email: "legacy@qlegal.local",
				intendedRole: "principal",
				name: "Legacy Principal",
				principalCapacity: null,
				appearanceMode: null,
				signingStatus: null,
				attendsSession: false,
			},
		])
	})
})

describe("RemoveDocumentReviewFileSchema", () => {
	it("requires a reason of at least 5 characters", () => {
		expect(
			RemoveDocumentReviewFileSchema.safeParse({
				id: "rev-1",
				fileObjectId: "file-1",
				reason: "no",
			}).success
		).toBe(false)
		expect(
			RemoveDocumentReviewFileSchema.safeParse({
				id: "rev-1",
				fileObjectId: "file-1",
				reason: "  Wrong copy  ",
			}).success
		).toBe(true)
	})
})

describe("per-document notarization mode (FEAT-030)", () => {
	const principal = { partyIndex: 0, name: "Ana Cruz", signedAt: null, signedLocation: null }
	const witness = (index: number) => ({
		partyIndex: index,
		name: ["", "Maria Santos", "Jose Reyes"][index] ?? "Maria Santos",
		role: "witness" as const,
		email: `w${index}@example.com`,
		signedAt: null,
		signedLocation: null,
	})
	const doc1 = {
		mode: "pre_signed" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		notarizationMode: "in_person" as const,
		parties: [
			{
				...principal,
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-01",
				signedLocation: "Manila",
			},
			{ ...witness(1), signingStatus: "to_sign" as const },
		],
	}
	const doc2 = {
		mode: "live" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		notarizationMode: "remote" as const,
		parties: [principal, witness(1)],
	}
	const doc3 = {
		mode: "live" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		notarizationMode: "hybrid" as const,
		parties: [
			{ ...principal, appearanceMode: "in_person" as const },
			{ ...witness(1), appearanceMode: "remote" as const },
		],
	}

	it("keeps each document's own mode, party setting and signing state", () => {
		for (const doc of [doc1, doc2, doc3]) {
			expect(DocumentSigningDetailsInputSchema.safeParse(doc).success).toBe(true)
		}
		const resolved = resolveCreateFileSigning({
			documents: [{ signingDetails: doc1 }, { signingDetails: doc2 }, { signingDetails: doc3 }],
		})
		const [one, two, three] = resolved.files.map(file => file.clientSigningDetails!) as [
			NonNullable<(typeof resolved.files)[number]["clientSigningDetails"]>,
			NonNullable<(typeof resolved.files)[number]["clientSigningDetails"]>,
			NonNullable<(typeof resolved.files)[number]["clientSigningDetails"]>,
		]
		expect(one.notarizationMode).toBe("in_person")
		expect(one.mode).toBe("pre_signed")
		expect(one.parties.map(party => party.signingStatus)).toEqual(["pre_signed", "to_sign"])
		expect(two.notarizationMode).toBe("remote")
		expect(two.mode).toBe("live")
		expect(three.notarizationMode).toBe("hybrid")
		expect(three.parties.map(party => party.appearanceMode)).toEqual(["in_person", "remote"])
		expect(resolved.files.map(file => file.signingMode)).toEqual(["pre_signed", "live", "live"])
	})

	it("rejects a hybrid document until every signer has a mode", () => {
		const missing = {
			...doc3,
			parties: [doc3.parties[0], { ...doc3.parties[1], appearanceMode: null }],
		}
		const parsed = DocumentSigningDetailsInputSchema.safeParse(missing)
		expect(parsed.success).toBe(false)
		expect(parsed.error?.issues[0]?.path).toEqual(["parties", 1, "appearanceMode"])
	})

	it("drops signer modes from a document that is not hybrid", () => {
		const resolved = resolveCreateFileSigning({
			documents: [
				{
					signingDetails: {
						...doc2,
						parties: [{ ...principal, appearanceMode: "remote" as const }, witness(1)],
					},
				},
			],
		})
		expect(resolved.files[0]!.clientSigningDetails!.parties[0]!.appearanceMode).toBeNull()
	})

	it("still reads older rows without a mode", () => {
		const { notarizationMode, ...legacy } = doc2
		expect(notarizationMode).toBe("remote")
		expect(DocumentSigningDetailsSchema.safeParse(legacy).success).toBe(true)
	})

	it("labels modes", () => {
		expect(documentNotarizationModeLabel("in_person")).toBe("IEN")
		expect(documentNotarizationModeLabel("remote")).toBe("REN")
		expect(documentNotarizationModeLabel("hybrid")).toBe("Hybrid")
		expect(documentNotarizationModeLabel(null)).toBeNull()
	})
})

describe("applyReplacementSignerStatuses (QUA-266)", () => {
	const details = {
		mode: "pre_signed" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Ana Cruz",
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-01",
				signedLocation: "Makati",
			},
			{
				partyIndex: 1,
				name: "Ben Reyes",
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-02",
				signedLocation: "Pasig",
			},
		],
	} as unknown as Parameters<typeof applyReplacementSignerStatuses>[0]

	it("needs an answer for every signer", () => {
		const result = applyReplacementSignerStatuses(details, [
			{ partyIndex: 0, signingStatus: "to_sign" },
		])
		expect(result.ok).toBe(false)
	})

	it("does not carry the old date and place over", () => {
		const result = applyReplacementSignerStatuses(details, [
			{ partyIndex: 0, signingStatus: "pre_signed" },
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
		expect(result).toEqual({
			ok: false,
			message: "Enter the date Ana Cruz signed the new document.",
		})
	})

	it("applies the new statuses and recomputes the mode", () => {
		const result = applyReplacementSignerStatuses(details, [
			{ partyIndex: 0, signingStatus: "to_sign", signedAt: "2026-10-01", signedLocation: "X" },
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details?.mode).toBe("live")
		expect(
			result.details?.parties.map(p => [p.signingStatus, p.signedAt, p.signedLocation])
		).toEqual([
			["to_sign", null, null],
			["to_sign", null, null],
		])
	})

	it("rejects duplicate answers and pre-signed on unsigned-only types", () => {
		expect(
			applyReplacementSignerStatuses(details, [
				{ partyIndex: 0, signingStatus: "to_sign" },
				{ partyIndex: 0, signingStatus: "to_sign" },
			]).ok
		).toBe(false)
		expect(
			applyReplacementSignerStatuses(
				details,
				[
					{
						partyIndex: 0,
						signingStatus: "pre_signed",
						signedAt: "2026-11-01",
						signedLocation: "QC",
					},
					{ partyIndex: 1, signingStatus: "to_sign" },
				],
				{ requireUnsigned: true }
			).ok
		).toBe(false)
	})

	it("accepts no answers when the file has no stored signers", () => {
		expect(applyReplacementSignerStatuses(null, [])).toEqual({ ok: true, details: null })
	})

	it("rejects a pre-signed replacement date after today in Manila", () => {
		const result = applyReplacementSignerStatuses(details, [
			{
				partyIndex: 0,
				signingStatus: "pre_signed",
				signedAt: "2099-01-01",
				signedLocation: "QC",
			},
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
		expect(result).toEqual({
			ok: false,
			message: "The date Ana Cruz signed the new document can't be in the future.",
		})
	})
})

describe("applyReplacementSignerStatuses: requester-only party 0", () => {
	const staffDetails = {
		mode: "pre_signed" as const,
		partyStructure: "multiple" as const,
		principalCapacity: "individual" as const,
		parties: [
			{
				partyIndex: 0,
				name: "Staff Member",
				requesterOnly: true,
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-01",
				signedLocation: "Makati",
			},
			{
				partyIndex: 1,
				name: "Real Principal",
				signingStatus: "pre_signed" as const,
				signedAt: "2026-10-02",
				signedLocation: "Pasig",
			},
		],
	} as unknown as Parameters<typeof applyReplacementSignerStatuses>[0]

	it("replacementPartyNeedsStatus is false only for a requester-only party 0", () => {
		const [staff, principal] = staffDetails!.parties
		expect(replacementPartyNeedsStatus(staff, 0)).toBe(false)
		expect(replacementPartyNeedsStatus(principal, 1)).toBe(true)
		expect(replacementPartyNeedsStatus({ partyIndex: 0, name: "Self" }, 0)).toBe(true)
	})

	it("needs a status only for the real principal and keeps the staff entry unchanged", () => {
		const result = applyReplacementSignerStatuses(staffDetails, [
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.details?.parties[0]).toEqual(staffDetails!.parties[0])
		expect(result.details?.parties[1]?.signingStatus).toBe("to_sign")
		// Mode is recomputed from the real principal only, not the staff entry.
		expect(result.details?.mode).toBe("live")
		const kept = applyReplacementSignerStatuses(staffDetails, [
			{
				partyIndex: 1,
				signingStatus: "pre_signed",
				signedAt: "2026-11-01",
				signedLocation: "QC",
			},
		])
		expect(kept.ok && kept.details?.mode).toBe("pre_signed")
	})

	it("does not accept a status for the requester-only party", () => {
		const result = applyReplacementSignerStatuses(staffDetails, [
			{ partyIndex: 0, signingStatus: "to_sign" },
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
		expect(result.ok).toBe(false)
	})
})

describe("replace schemas signerStatuses (QUA-266)", () => {
	it("leave a missing list to the service so its readable message is shown", () => {
		expect(
			ReplaceDocumentReviewFileSchema.safeParse({
				id: "rev-1",
				previousFileObjectId: "a",
				fileObjectId: "b",
			}).success
		).toBe(true)
		expect(
			UploadDocumentReviewFileVersionSchema.safeParse({
				id: "rev-1",
				documentKey: "a",
				fileObjectId: "b",
			}).success
		).toBe(true)
	})
})

describe("CreateDocumentReviewRequestSchema upload location bypass", () => {
	it("cannot carry the server-only location bypass: unknown body fields are stripped", () => {
		const result = CreateDocumentReviewRequestSchema.safeParse({
			title: "Affidavit",
			appointmentPurpose: "notarization",
			documents: [{ fileObjectId: "file-1" }],
			skipUploadLocationCheck: true,
			skipLocationCheck: true,
		})
		expect(result.success).toBe(true)
		if (!result.success) return
		expect(result.data).not.toHaveProperty("skipUploadLocationCheck")
		expect(result.data).not.toHaveProperty("skipLocationCheck")
	})
})
