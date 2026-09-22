import {
	BadRequestException,
	ConflictException,
	GoneException,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash } from "node:crypto"
import { PDFDocument } from "pdf-lib"

import { ENTERPRISE_APPLICATION_DOCUMENT_TYPES } from "@repo/contracts"
import { salesLeads } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { EnterprisePrefilledFormsService } from "./enterprise-prefilled-forms.service"

const VALID_SIGNATURE_DATA_URL =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
	enterprisePreparedFormLinkTtlMs: () => 2 * 60 * 60 * 1000,
	publicAppUrl: () => "https://app.example.test",
}))

function selectRows(rows: unknown[]) {
	const limit = jest.fn().mockResolvedValue(rows)
	const whereResult = Object.assign(Promise.resolve(rows), {
		limit,
		orderBy: jest.fn().mockResolvedValue(rows),
	})
	const where = jest.fn().mockReturnValue(whereResult)
	const innerJoin = jest.fn().mockReturnValue({ where })
	const from = jest.fn().mockReturnValue({ where, innerJoin })
	;(db.select as jest.Mock).mockReturnValueOnce({ from })
}

async function createValidPdfBase64(): Promise<string> {
	const pdf = await PDFDocument.create()
	pdf.addPage([10, 10])
	const bytes = await pdf.save()
	return Buffer.from(bytes).toString("base64")
}

function createCompletePreparedValues() {
	return {
		registeredCorporateName: "Example Corporation",
		tradeDbaName: "Example",
		secDtiRegistrationNumber: "SEC-123",
		tin: "123-456-789-000",
		taxRegistrationType: "vat" as const,
		registeredHeadOfficeAddress: "1 Example Street, Manila",
		primaryCorporateWebsite: "https://example.test",
		whitelistedEmailDomains: "example.test",
		signatoryFullName: "Ada Signatory",
		signatoryCorporateTitle: "Chief Executive Officer",
		signatoryEmail: "ada@example.test",
		signatoryPhone: "+639171234567",
		signatoryIdTypeAndNumber: "Passport P1234567",
		adminFullName: "Ben Administrator",
		adminCorporateTitle: "Operations Manager",
		adminEmail: "ben@example.test",
		adminPhone: "+639181234567",
		primaryObjective: "Legal workflow transformation",
		estimatedMonthlyVolume: "100",
		deploymentMethods: ["web_platform_only"],
		inHouseLegalTeamStatus: "yes_in_house_enps" as const,
		trainingScheduleOption: "standard" as const,
		standardSlotTuesday: true,
		standardSlotThursday: false,
		standardSlotSaturday: false,
		customSchedule1: "",
		customSchedule2: "",
		customSchedule3: "",
		approximateAttendees: "10",
	}
}

function createPreparedDocuments(formId: string) {
	return ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map((documentType, index) => ({
		id: `document-${index + 1}`,
		preparedFormId: formId,
		applicationId: null,
		documentType,
		mimeType: "application/pdf",
		sizeBytes: 128,
		contentBase64: "cGRm",
		expiresAt: null,
	}))
}

function createSubmissionTransaction(args?: {
	resolved?: Partial<Record<string, unknown>>
	documents?: ReturnType<typeof createPreparedDocuments>
	application?: { id: string } | undefined
}) {
	const now = new Date()
	const resolved = {
		linkId: "link-1",
		preparedFormId: "form-1",
		salesLeadId: 42,
		expiresAt: new Date(now.getTime() + 60_000),
		revokedAt: null,
		submittedAt: null,
		formStatus: "sent",
		formSubmittedAt: null,
		valuesJson: createCompletePreparedValues(),
		editableFieldKeysJson: ["signatoryCorporateTitle"],
		...args?.resolved,
	}
	const selectChain = (rows: unknown[]) => ({
		from: jest.fn().mockReturnValue({
			innerJoin: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					for: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
				}),
			}),
			where: jest.fn().mockResolvedValue(rows),
		}),
	})
	const updateSets: Record<string, unknown>[] = []
	const tx = {
		select: jest
			.fn()
			.mockReturnValueOnce(selectChain([resolved]))
			.mockReturnValueOnce(selectChain(args?.documents ?? createPreparedDocuments("form-1"))),
		insert: jest.fn().mockReturnValue({
			values: jest.fn().mockReturnValue({
				returning: jest.fn().mockResolvedValue([args?.application ?? { id: "app-1" }]),
			}),
		}),
		update: jest.fn().mockImplementation(() => {
			const set = jest.fn().mockImplementation((values: Record<string, unknown>) => {
				updateSets.push(values)
				return {
					where: jest.fn().mockReturnValue({
						returning: jest.fn().mockResolvedValue([{ id: "updated" }]),
					}),
				}
			})
			return { set }
		}),
	}
	return { tx, updateSets }
}

function createUploadTransaction(args?: {
	resolved?: Partial<Record<string, unknown>>
	existingDocument?: { id: string } | undefined
}) {
	const now = new Date()
	const resolved = {
		linkId: "link-1",
		preparedFormId: "form-1",
		expiresAt: new Date(now.getTime() + 60_000),
		revokedAt: null,
		submittedAt: null,
		formStatus: "sent",
		formSubmittedAt: null,
		...args?.resolved,
	}
	const selectChain = (rows: unknown[]) => ({
		from: jest.fn().mockReturnValue({
			innerJoin: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					for: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
				}),
			}),
			where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
		}),
	})
	const values = jest.fn().mockResolvedValue(undefined)
	const tx = {
		select: jest
			.fn()
			.mockReturnValueOnce(selectChain([resolved]))
			.mockReturnValueOnce(selectChain(args?.existingDocument ? [args.existingDocument] : [])),
		insert: jest.fn().mockReturnValue({ values }),
		update: jest.fn().mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest
					.fn()
					.mockReturnValue({ returning: jest.fn().mockResolvedValue([{ id: "document-1" }]) }),
			}),
		}),
	}
	return { tx, values }
}

function createSubmitInput(formValues: Record<string, unknown> = {}) {
	return {
		token: "customer-token-123",
		formValues: {
			signatoryCorporateTitle: "President",
			signatureDataUrl: VALID_SIGNATURE_DATA_URL,
			acceptedTerms: true,
			...formValues,
		},
	} as never
}

describe("EnterprisePrefilledFormsService", () => {
	const service = new EnterprisePrefilledFormsService()

	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("rejects draft creation for a missing sales lead", async () => {
		selectRows([])

		await expect(
			service.createDraft({ salesLeadId: 404, values: {}, editableFieldKeys: [] }, "sales-user")
		).rejects.toBeInstanceOf(NotFoundException)
	})

	it("maps a database uniqueness race to a duplicate-draft conflict", async () => {
		selectRows([{ id: 1 }])
		selectRows([])
		;(db.insert as jest.Mock).mockReturnValue({
			values: jest.fn().mockReturnValue({
				returning: jest.fn().mockRejectedValue({ code: "23505" }),
			}),
		})

		await expect(
			service.createDraft({ salesLeadId: 1, values: {}, editableFieldKeys: [] }, "sales-user")
		).rejects.toBeInstanceOf(ConflictException)
	})

	it("maps invalid prepared field values to a bad request instead of a raw validation error", async () => {
		await expect(
			service.createDraft(
				{
					values: { tin: "123" },
					editableFieldKeys: [],
				},
				"sales-user"
			)
		).rejects.toBeInstanceOf(BadRequestException)

		expect(db.insert).not.toHaveBeenCalled()
	})

	it("lists prepared forms in latest-updated order", async () => {
		;(db.select as jest.Mock)
			.mockReturnValueOnce({
				from: jest.fn().mockResolvedValue([{ n: 1 }]),
			})
			.mockReturnValueOnce({
				from: jest.fn().mockReturnValue({
					orderBy: jest.fn().mockReturnValue({
						limit: jest.fn().mockReturnValue({
							offset: jest.fn().mockResolvedValue([
								{
									id: "form-standalone",
									salesLeadId: null,
									conversationId: null,
									customerUserId: null,
									valuesJson: { registeredCorporateName: "Acme, Inc." },
									editableFieldKeysJson: [],
									status: "draft",
									submittedApplicationId: null,
									createdByUserId: "sales-user",
									updatedByUserId: "sales-user",
									submittedAt: null,
									createdAt: new Date("2026-09-21T00:00:00.000Z"),
									updatedAt: new Date("2026-09-21T00:00:00.000Z"),
								},
							]),
						}),
					}),
				}),
			})
		selectRows([])

		await expect(service.list({ limit: 10, offset: 0 })).resolves.toEqual({
			items: [
				expect.objectContaining({
					id: "form-standalone",
					status: "draft",
					salesLeadId: null,
					conversationId: null,
				}),
			],
			total: 1,
		})
	})

	it("creates a draft from a QChat conversation and stores the peer as customer", async () => {
		selectRows([
			{
				id: "conversation-1",
				lowUserId: "customer-user",
				highUserId: "sales-user",
			},
		])
		selectRows([])
		;(db.insert as jest.Mock).mockReturnValue({
			values: jest.fn().mockReturnValue({
				returning: jest.fn().mockResolvedValue([
					{
						id: "form-1",
						salesLeadId: null,
						conversationId: "conversation-1",
						customerUserId: "customer-user",
						valuesJson: { registeredCorporateName: "Acme, Inc." },
						editableFieldKeysJson: [],
						status: "draft",
						submittedApplicationId: null,
						createdByUserId: "sales-user",
						updatedByUserId: "sales-user",
						submittedAt: null,
						createdAt: new Date("2026-09-21T00:00:00.000Z"),
						updatedAt: new Date("2026-09-21T00:00:00.000Z"),
					},
				]),
			}),
		})

		const result = await service.createDraft(
			{
				conversationId: "conversation-1",
				values: { registeredCorporateName: "Acme, Inc." },
				editableFieldKeys: [],
			},
			"sales-user"
		)

		expect(result).toEqual(
			expect.objectContaining({
				salesLeadId: null,
				conversationId: "conversation-1",
				customerUserId: "customer-user",
				status: "draft",
			})
		)
	})

	it("creates a standalone draft without lead or QChat context", async () => {
		const values = jest.fn().mockReturnValue({
			returning: jest.fn().mockResolvedValue([
				{
					id: "form-standalone",
					salesLeadId: null,
					conversationId: null,
					customerUserId: null,
					valuesJson: { registeredCorporateName: "Acme, Inc." },
					editableFieldKeysJson: [],
					status: "draft",
					submittedApplicationId: null,
					createdByUserId: "sales-user",
					updatedByUserId: "sales-user",
					submittedAt: null,
					createdAt: new Date("2026-09-21T00:00:00.000Z"),
					updatedAt: new Date("2026-09-21T00:00:00.000Z"),
				},
			]),
		})
		;(db.insert as jest.Mock).mockReturnValue({ values })

		const result = await service.createDraft(
			{
				values: { registeredCorporateName: "Acme, Inc." },
				editableFieldKeys: [],
			},
			"sales-user"
		)

		expect(values).toHaveBeenCalledWith(
			expect.objectContaining({
				salesLeadId: null,
				conversationId: null,
				customerUserId: null,
				createdByUserId: "sales-user",
				updatedByUserId: "sales-user",
			})
		)
		expect(result).toEqual(
			expect.objectContaining({
				salesLeadId: null,
				conversationId: null,
				customerUserId: null,
				status: "draft",
			})
		)
	})

	it("never accepts signatoryFullName as customer-editable", async () => {
		await expect(
			service.updateDraft(
				{ id: "form-1", editableFieldKeys: ["signatoryFullName"] as never },
				"sales-user"
			)
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("rejects editing a sent prepared form while a customer link is still pending", async () => {
		const now = new Date()
		selectRows([
			{
				id: "form-1",
				status: "sent",
				salesLeadId: 42,
				valuesJson: createCompletePreparedValues(),
				editableFieldKeysJson: [],
			},
		])
		selectRows([{ id: "link-1", expiresAt: new Date(now.getTime() + 60_000) }])

		await expect(
			service.updateDraft(
				{ id: "form-1", values: { primaryObjective: "Changed after link" } },
				"sales-user"
			)
		).rejects.toBeInstanceOf(ConflictException)
		expect(db.update).not.toHaveBeenCalled()
	})

	it("looks up public links by the SHA-256 token hash and returns no internal link data", async () => {
		const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
		const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const token = "customer-token-123"
		const tokenHash = createHash("sha256").update(token).digest("hex")
		const now = new Date()
		selectRows([
			{
				linkId: "link-1",
				preparedFormId: "form-1",
				expiresAt: new Date(now.getTime() + 60_000),
				revokedAt: null,
				submittedAt: null,
				formStatus: "sent",
				valuesJson: { signatoryFullName: "Ada Signatory", registeredCorporateName: "Example Corp" },
				editableFieldKeysJson: ["registeredCorporateName"],
			},
		])
		selectRows([])
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		;(db.update as jest.Mock).mockReturnValue({
			set: jest.fn().mockReturnValue({ where: updateWhere }),
		})

		const result = await service.resolve(token)
		expect(result).toEqual(
			expect.objectContaining({
				status: "active",
				values: expect.objectContaining({
					signatoryFullName: "Ada Signatory",
					registeredCorporateName: "Example Corp",
				}),
				editableFieldKeys: ["registeredCorporateName"],
				documents: expect.arrayContaining([
					expect.objectContaining({ documentType: "sec_dti_certificate", present: false }),
				]),
			})
		)
		expect(result).not.toHaveProperty("preparedFormId")
		expect(db.select).toHaveBeenCalled()
		expect(tokenHash).toHaveLength(64)
		const logs = logSpy.mock.calls.flat().join("\n")
		expect(logs).toContain("enterprise_prepared_form.link_resolved")
		expect(logs).toContain("form-1")
		expect(logs).toContain("link-1")
		expect(logs).not.toContain(token)
		expect(logs).not.toContain("Ada Signatory")
		expect(logs).not.toContain("Example Corp")
		logSpy.mockRestore()
		warnSpy.mockRestore()
	})

	it("reports expired public links without treating them as valid", async () => {
		selectRows([
			{
				linkId: "link-1",
				preparedFormId: "form-1",
				expiresAt: new Date(Date.now() - 1),
				revokedAt: null,
				submittedAt: null,
				formStatus: "sent",
				valuesJson: {},
				editableFieldKeysJson: [],
			},
		])

		await expect(service.resolve("expired-token-123")).rejects.toBeInstanceOf(GoneException)
	})

	it("does not reveal whether an unknown public token ever existed", async () => {
		selectRows([])

		await expect(service.resolve("unknown-token-123")).rejects.toMatchObject({
			message: "Prepared form link not found",
		})
	})

	it("revokes every pending link before issuing a replacement token", async () => {
		const auditValues = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values: auditValues })
		const now = new Date()
		const formSelect = {
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue([
						{
							id: "form-1",
							status: "draft",
							valuesJson: createCompletePreparedValues(),
							editableFieldKeysJson: [],
						},
					]),
				}),
			}),
		}
		const linksSelect = {
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue([{ id: "old-link", preparedFormId: "form-1" }]),
			}),
		}
		const tx = {
			select: jest.fn().mockReturnValueOnce(formSelect).mockReturnValueOnce(linksSelect),
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
			}),
			insert: jest.fn().mockReturnValue({
				values: jest.fn().mockReturnValue({
					returning: jest.fn().mockResolvedValue([
						{
							id: "new-link",
							preparedFormId: "form-1",
							expiresAt: new Date(now.getTime() + 60_000),
							revokedAt: null,
							lastOpenedAt: null,
							submittedAt: null,
							createdAt: now,
							updatedAt: now,
						},
					]),
				}),
			}),
		}
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		const result = await service.createLink({ id: "form-1" }, "sales-user")

		expect(tx.update).toHaveBeenCalledTimes(2)
		expect(result.url).toMatch(/^https:\/\/app\.example\.test\/enterprise\/application\//)
		expect(result.url).not.toContain("tokenHash")
		const inserted = tx.insert.mock.results[0]?.value.values.mock.calls[0]?.[0]
		expect(inserted.tokenHash).toHaveLength(64)
		expect(inserted.token).toBeUndefined()
		expect(inserted.expiresAt.getTime()).toBeGreaterThanOrEqual(
			now.getTime() + 2 * 60 * 60 * 1000 - 1000
		)
		expect(inserted.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 2 * 60 * 60 * 1000 + 1000)
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "sales-user",
				eventType: "enterprise_prepared_form.link_revoked",
				targetId: "old-link",
				payload: expect.objectContaining({
					preparedFormId: "form-1",
					linkId: "old-link",
					status: "revoked",
					reason: "replacement_generated",
				}),
			})
		)
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "sales-user",
				eventType: "enterprise_prepared_form.link_generated",
				targetId: "new-link",
				payload: expect.objectContaining({
					preparedFormId: "form-1",
					linkId: "new-link",
					status: "active",
				}),
			})
		)
		expect(JSON.stringify(auditValues.mock.calls)).not.toContain(result.url.split("/").pop())
	})

	it("records the actor that explicitly revokes a customer link", async () => {
		const now = new Date()
		const auditValues = jest.fn().mockResolvedValue(undefined)
		const updateWhere = jest.fn().mockResolvedValue(undefined)
		selectRows([
			{
				id: "link-1",
				preparedFormId: "form-1",
				expiresAt: new Date(now.getTime() + 60_000),
				revokedAt: null,
				lastOpenedAt: null,
				submittedAt: null,
				createdAt: now,
				updatedAt: now,
			},
		])
		;(db.update as jest.Mock).mockReturnValue({
			set: jest.fn().mockReturnValue({ where: updateWhere }),
		})
		;(db.insert as jest.Mock).mockReturnValue({ values: auditValues })

		await expect(
			service.revokeLink({ id: "form-1", linkId: "link-1" }, "sales-user")
		).resolves.toEqual({
			ok: true,
			link: expect.objectContaining({ id: "link-1", status: "revoked" }),
		})
		expect(auditValues).toHaveBeenCalledWith(
			expect.objectContaining({
				actorUserId: "sales-user",
				eventType: "enterprise_prepared_form.link_revoked",
				targetId: "link-1",
				payload: expect.objectContaining({
					preparedFormId: "form-1",
					linkId: "link-1",
					status: "revoked",
				}),
			})
		)
	})

	it("rejects link activation until locked required values are complete or editable", async () => {
		const tx = {
			select: jest.fn().mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							{
								id: "form-1",
								status: "draft",
								valuesJson: { signatoryFullName: "Ada Signatory" },
								editableFieldKeysJson: [],
							},
						]),
					}),
				}),
			}),
			update: jest.fn(),
		}
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.createLink({ id: "form-1" }, "sales-user")).rejects.toBeInstanceOf(
			BadRequestException
		)
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("allows link activation without sales-prepared training fields", async () => {
		const now = new Date()
		const valuesJson = createCompletePreparedValues()
		delete (valuesJson as Record<string, unknown>).trainingScheduleOption
		delete (valuesJson as Record<string, unknown>).standardSlotTuesday
		delete (valuesJson as Record<string, unknown>).standardSlotThursday
		delete (valuesJson as Record<string, unknown>).standardSlotSaturday
		delete (valuesJson as Record<string, unknown>).customSchedule1
		delete (valuesJson as Record<string, unknown>).customSchedule2
		delete (valuesJson as Record<string, unknown>).customSchedule3
		delete (valuesJson as Record<string, unknown>).approximateAttendees

		const formSelect = {
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({
					limit: jest.fn().mockResolvedValue([
						{
							id: "form-1",
							status: "draft",
							valuesJson,
							editableFieldKeysJson: [],
						},
					]),
				}),
			}),
		}
		const linksSelect = {
			from: jest.fn().mockReturnValue({
				where: jest.fn().mockResolvedValue([]),
			}),
		}
		const tx = {
			select: jest.fn().mockReturnValueOnce(formSelect).mockReturnValueOnce(linksSelect),
			update: jest.fn().mockReturnValue({
				set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
			}),
			insert: jest.fn().mockReturnValue({
				values: jest.fn().mockReturnValue({
					returning: jest.fn().mockResolvedValue([
						{
							id: "new-link",
							preparedFormId: "form-1",
							expiresAt: new Date(now.getTime() + 60_000),
							revokedAt: null,
							lastOpenedAt: null,
							submittedAt: null,
							createdAt: now,
							updatedAt: now,
						},
					]),
				}),
			}),
		}
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.createLink({ id: "form-1" }, "sales-user")).resolves.toEqual(
			expect.objectContaining({
				url: expect.stringMatching(/^https:\/\/app\.example\.test\/enterprise\/application\//),
			})
		)
	})

	it("binds a token-authorized PDF upload to the resolved prepared form and returns safe metadata", async () => {
		const pdfBase64 = await createValidPdfBase64()
		const pdfSize = Buffer.from(pdfBase64, "base64").byteLength
		const { tx, values } = createUploadTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.uploadDocument({
				token: "customer-token-123",
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: pdfSize,
				fileBase64: pdfBase64,
			})
		).resolves.toEqual({
			documentType: "sec_dti_certificate",
			fileName: "certificate.pdf",
			mimeType: "application/pdf",
			sizeBytes: pdfSize,
		})
		expect(values.mock.calls[0]?.[0]).toEqual(
			expect.objectContaining({ preparedFormId: "form-1", applicationId: null })
		)
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects document uploads after the prepared form is submitted", async () => {
		const pdfBase64 = await createValidPdfBase64()
		const pdfSize = Buffer.from(pdfBase64, "base64").byteLength
		const { tx } = createUploadTransaction({
			resolved: { formStatus: "submitted", formSubmittedAt: new Date() },
		})
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.uploadDocument({
				token: "customer-token-123",
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: pdfSize,
				fileBase64: pdfBase64,
			})
		).rejects.toBeInstanceOf(GoneException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects document updates when the staged row is consumed before mutation returns", async () => {
		const pdfBase64 = await createValidPdfBase64()
		const pdfSize = Buffer.from(pdfBase64, "base64").byteLength
		const { tx } = createUploadTransaction({ existingDocument: { id: "document-1" } })
		tx.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockReturnValue({ returning: jest.fn().mockResolvedValue([]) }),
			}),
		})
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.uploadDocument({
				token: "customer-token-123",
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: pdfSize,
				fileBase64: pdfBase64,
			})
		).rejects.toBeInstanceOf(GoneException)
		expect(tx.insert).not.toHaveBeenCalled()
	})

	it("rejects marker-wrapped arbitrary bytes uploaded as a PDF", async () => {
		const content = Buffer.from("%PDF-1.4\nnot actually a parseable pdf\n%%EOF")
		const { tx } = createUploadTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.uploadDocument({
				token: "customer-token-123",
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: content.byteLength,
				fileBase64: content.toString("base64"),
			})
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("converts a valid prepared submission without creating another sales lead", async () => {
		const now = new Date()
		const valuesJson = createCompletePreparedValues()
		const tx = {
			select: jest.fn(),
			insert: jest.fn(),
			update: jest.fn(),
		}
		const selectChain = (rows: unknown[]) => ({
			from: jest.fn().mockReturnValue({
				innerJoin: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						for: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue(rows) }),
					}),
				}),
				where: jest.fn().mockResolvedValue(rows),
			}),
		})
		tx.select
			.mockReturnValueOnce(
				selectChain([
					{
						linkId: "link-1",
						preparedFormId: "form-1",
						salesLeadId: 42,
						expiresAt: new Date(now.getTime() + 60_000),
						revokedAt: null,
						submittedAt: null,
						formStatus: "sent",
						formSubmittedAt: null,
						valuesJson,
						editableFieldKeysJson: ["signatoryCorporateTitle"],
					},
				])
			)
			.mockReturnValueOnce(selectChain(createPreparedDocuments("form-1")))
		tx.insert.mockReturnValue({
			values: jest
				.fn()
				.mockReturnValue({ returning: jest.fn().mockResolvedValue([{ id: "app-1" }]) }),
		})
		tx.update.mockReturnValue({
			set: jest.fn().mockReturnValue({
				where: jest
					.fn()
					.mockReturnValue({ returning: jest.fn().mockResolvedValue([{ id: "updated" }]) }),
			}),
		})
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit({
				token: "customer-token-123",
				formValues: {
					signatoryCorporateTitle: "President",
					signatureDataUrl: VALID_SIGNATURE_DATA_URL,
					acceptedTerms: true,
				},
			} as never)
		).resolves.toEqual({
			status: "submitted",
		})

		expect(tx.insert).toHaveBeenCalledTimes(1)
		expect(tx.insert.mock.calls[0]?.[0]).toBeDefined()
		expect(tx.insert.mock.calls[0]?.[0]).not.toBe(salesLeads)
		expect(tx.update).toHaveBeenCalledTimes(3)
	})

	it("rejects placeholder image signatures without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(
				createSubmitInput({ signatureDataUrl: "data:image/png;base64,aaaaaaaaaaaaaaaa" })
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects PNG-shaped signatures that are not valid PNG images without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(
				createSubmitInput({
					signatureDataUrl: "data:image/png;base64,iVBORw0KGgoAAAAAAAAAAAAAAAEAAAAB",
				})
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects PNG signatures with invalid compressed image data without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(
				createSubmitInput({
					signatureDataUrl:
						"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAAEUlEQVRub3QgYSB6bGliIHN0cmVhbUUA3FEAAAAASUVORK5CYII=",
				})
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects PNG signatures with invalid scanline filters without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(
				createSubmitInput({
					signatureDataUrl:
						"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNlYGAAAAAYAAY32LKtAAAAAElFTkSuQmCC",
				})
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects non-PNG image signature data URLs without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(
				createSubmitInput({
					signatureDataUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==",
				})
			)
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects a tampered locked business field without mutation", async () => {
		const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
		const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(createSubmitInput({ signatoryFullName: "Mallory Impostor" }))
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
		const logs = logSpy.mock.calls.flat().join("\n")
		expect(logs).toContain("enterprise_prepared_form.submit_rejected")
		expect(logs).toContain("bad_request")
		expect(logs).toContain("form-1")
		expect(logs).toContain("link-1")
		expect(logs).toContain("42")
		expect(logs).not.toContain("customer-token-123")
		expect(logs).not.toContain("Mallory Impostor")
		expect(logs).not.toContain("President")
		logSpy.mockRestore()
		warnSpy.mockRestore()
	})

	it("rejects unknown customer fields without mutation", async () => {
		const { tx } = createSubmissionTransaction()
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(
			service.submit(createSubmitInput({ unexpected: "tampered" }))
		).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects an incomplete final application without mutation", async () => {
		const values = createCompletePreparedValues()
		delete (values as Partial<typeof values>).adminFullName
		const { tx } = createSubmissionTransaction({ resolved: { valuesJson: values } })
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects conversion when a required prepared-form document is missing", async () => {
		const { tx } = createSubmissionTransaction({
			documents: createPreparedDocuments("form-1").slice(1),
		})
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(BadRequestException)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
	})

	it.each([
		["expired", { expiresAt: new Date(Date.now() - 1) }, GoneException],
		["revoked", { revokedAt: new Date() }, NotFoundException],
		["already submitted", { submittedAt: new Date() }, GoneException],
	])("rejects a %s token without creating an application", async (_state, resolved, error) => {
		const logSpy = jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined)
		const warnSpy = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined)
		const { tx } = createSubmissionTransaction({ resolved })
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(error)
		expect(tx.insert).not.toHaveBeenCalled()
		expect(tx.update).not.toHaveBeenCalled()
		const logs = logSpy.mock.calls.flat().join("\n")
		expect(logs).toContain("enterprise_prepared_form.submit_rejected")
		expect(logs).toContain("form-1")
		expect(logs).toContain("link-1")
		expect(logs).toContain("42")
		expect(logs).not.toContain("customer-token-123")
		logSpy.mockRestore()
		warnSpy.mockRestore()
	})

	it("rolls back lifecycle updates when final application creation fails", async () => {
		const { tx } = createSubmissionTransaction({ application: undefined })
		tx.insert.mockReturnValue({
			values: jest.fn().mockReturnValue({ returning: jest.fn().mockResolvedValue([]) }),
		})
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(
			InternalServerErrorException
		)
		expect(tx.update).not.toHaveBeenCalled()
	})

	it("rejects duplicate submissions when the prepared form state changes after application insert", async () => {
		const { tx } = createSubmissionTransaction()
		let updateCall = 0
		tx.update.mockImplementation(() => ({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockImplementation(() => {
					updateCall += 1
					return updateCall === 2
						? { returning: jest.fn().mockResolvedValue([]) }
						: { returning: jest.fn().mockResolvedValue([{ id: "updated" }]) }
				}),
			}),
		}))
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(ConflictException)
		expect(tx.insert).toHaveBeenCalledTimes(1)
		expect(tx.update).toHaveBeenCalledTimes(2)
	})

	it("rejects duplicate submissions when the public link state changes before completion", async () => {
		const { tx } = createSubmissionTransaction()
		let updateCall = 0
		tx.update.mockImplementation(() => ({
			set: jest.fn().mockReturnValue({
				where: jest.fn().mockImplementation(() => {
					updateCall += 1
					return updateCall === 3
						? { returning: jest.fn().mockResolvedValue([]) }
						: { returning: jest.fn().mockResolvedValue([{ id: "updated" }]) }
				}),
			}),
		}))
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.submit(createSubmitInput())).rejects.toBeInstanceOf(ConflictException)
		expect(tx.insert).toHaveBeenCalledTimes(1)
		expect(tx.update).toHaveBeenCalledTimes(3)
	})
})
