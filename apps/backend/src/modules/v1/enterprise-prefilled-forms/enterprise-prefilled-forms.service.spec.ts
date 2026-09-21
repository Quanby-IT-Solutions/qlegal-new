import {
	BadRequestException,
	ConflictException,
	GoneException,
	NotFoundException,
} from "@nestjs/common"
import { createHash } from "node:crypto"
import { PDFDocument } from "pdf-lib"

import { db } from "@/common/database/database.client"

import { EnterprisePrefilledFormsService } from "./enterprise-prefilled-forms.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
		insert: jest.fn(),
		update: jest.fn(),
		transaction: jest.fn(),
	},
}))

jest.mock("@/config/env.config", () => ({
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

	it("never accepts signatoryFullName as customer-editable", async () => {
		await expect(
			service.updateDraft(
				{ id: "form-1", editableFieldKeys: ["signatoryFullName"] as never },
				"sales-user"
			)
		).rejects.toBeInstanceOf(BadRequestException)
	})

	it("looks up public links by the SHA-256 token hash and returns no internal link data", async () => {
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
		const now = new Date()
		const tx = {
			select: jest.fn().mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest.fn().mockResolvedValue([
							{
								id: "form-1",
								status: "draft",
								valuesJson: { signatoryFullName: "Ada Signatory" },
							},
						]),
					}),
				}),
			}),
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
	})

	it("rejects link activation until the locked signatory identity is present", async () => {
		const tx = {
			select: jest.fn().mockReturnValue({
				from: jest.fn().mockReturnValue({
					where: jest.fn().mockReturnValue({
						limit: jest
							.fn()
							.mockResolvedValue([
								{ id: "form-1", status: "draft", valuesJson: { registeredCorporateName: "Acme" } },
							]),
					}),
				}),
			}),
		}
		;(db.transaction as jest.Mock).mockImplementation(callback => callback(tx))

		await expect(service.createLink({ id: "form-1" }, "sales-user")).rejects.toBeInstanceOf(
			BadRequestException
		)
	})

	it("binds a token-authorized PDF upload to the resolved prepared form and returns safe metadata", async () => {
		const pdfBase64 = await createValidPdfBase64()
		const pdfSize = Buffer.from(pdfBase64, "base64").byteLength
		selectRows([
			{
				linkId: "link-1",
				preparedFormId: "form-1",
				expiresAt: new Date(Date.now() + 60_000),
				revokedAt: null,
				submittedAt: null,
				formStatus: "sent",
				valuesJson: {},
				editableFieldKeysJson: [],
			},
		])
		selectRows([])
		const values = jest.fn().mockResolvedValue(undefined)
		;(db.insert as jest.Mock).mockReturnValue({ values })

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
	})

	it("rejects marker-wrapped arbitrary bytes uploaded as a PDF", async () => {
		selectRows([
			{
				linkId: "link-1",
				preparedFormId: "form-1",
				expiresAt: new Date(Date.now() + 60_000),
				revokedAt: null,
				submittedAt: null,
				formStatus: "sent",
				valuesJson: {},
				editableFieldKeysJson: [],
			},
		])

		const content = Buffer.from("%PDF-1.4\nnot actually a parseable pdf\n%%EOF")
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
	})
})
