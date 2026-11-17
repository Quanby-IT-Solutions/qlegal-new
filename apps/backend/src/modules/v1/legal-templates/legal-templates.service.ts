import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm"

import { allowedDefaultTemplateIds, LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT } from "@repo/contracts"
import {
	enpProfiles,
	fileObjects,
	legalTemplateDrafts,
	legalTemplateFields,
	legalTemplateFormDrafts,
	legalTemplateForms,
	legalTemplateRenderJobs,
	legalTemplateSavedDocuments,
	legalTemplateUploads,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { FilesService } from "@/modules/v1/files/files.service"
import { firmSubOrgIdForDirectoryViewer } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { DocumentConversionService } from "./document-conversion.service"
import {
	extractDocxPlaceholderKeys,
	extractDocxPreviewText,
	isDocxFile,
	isDocxMimeType,
	renderDocxTemplate,
} from "./docx-template-utils"

type LegalTemplateForm = V1Outputs["legalTemplates"]["listForms"][number]
type LegalTemplateFormSource = LegalTemplateForm["source"]
type LegalTemplateField = V1Outputs["legalTemplates"]["listFields"][number]
type BuiltInTemplateId = NonNullable<LegalTemplateForm["templateId"]>
type ListFormsInput = V1Inputs["legalTemplates"]["listForms"]
type CreateCustomFormInput = V1Inputs["legalTemplates"]["createCustomForm"]
type RegisterUploadInput = V1Inputs["legalTemplates"]["registerUpload"]
type SavedDocument = V1Outputs["legalTemplates"]["listSavedDocuments"][number]
type CreateSavedDocumentInput = V1Inputs["legalTemplates"]["createSavedDocument"]
type UpdateSavedDocumentInput = V1Inputs["legalTemplates"]["updateSavedDocument"]
type SavedDocumentRow = typeof legalTemplateSavedDocuments.$inferSelect
type LegalTemplatesDb = Pick<typeof db, "select" | "insert" | "update">
type RenderLegalTemplateInput = {
	formId: string
	format: "docx" | "pdf"
	values: Record<string, unknown>
}

const DEFAULT_FORM_DATE = "2026-07-28T00:00:00.000Z"
const UPLOAD_ACCESS_EXPIRES_SECONDS = 10 * 60
const DOCX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const LEGAL_TEMPLATE_FIELD_LIMIT = 200

const BUILT_IN_FORMS: Array<{
	templateId: BuiltInTemplateId
	title: string
	description: string
}> = [
	{
		templateId: "affidavit-of-loss",
		title: "Affidavit of Loss",
		description:
			"Used to declare the loss of an important document or item and to report it to the appropriate authority.",
	},
	{
		templateId: "affidavit-of-discrepancy",
		title: "Affidavit of Discrepancy",
		description:
			"Declares that two documents with discrepant information pertain to one and the same person.",
	},
	{
		templateId: "sworn-affidavit-name-discrepancy",
		title: "Affidavit of Name Discrepancy (Stocks)",
		description:
			"Attests that different name variations in records and stock documents refer to one and the same person.",
	},
	{
		templateId: "judicial-affidavit",
		title: "Judicial Affidavit (Affirmation or Oath)",
		description:
			"Judicial affidavit format with witness attestation, lawyer attestation, and oath section for court submission.",
	},
	{
		templateId: "affidavit-of-undertaking",
		title: "Affidavit of Undertaking (LUC Form No. 2)",
		description:
			"Template for land conversion undertaking with dynamic occupant lines and compensation schedule rows.",
	},
	{
		templateId: "affidavit-of-undertaking-with-minor",
		title: "Affidavit of Undertaking with Minor",
		description: "Affidavit for a companion undertaking responsibility for a minor during travel.",
	},
	{
		templateId: "affidavit-of-undertaking-psa-birth-marriage-certificate",
		title: "Affidavit of Undertaking to Submit PSA Copy of Birth/Marriage Certificate",
		description:
			"Affidavit for bar examinees who need to explain PSA birth or marriage certificate deficiencies and commit to submit corrected documents.",
	},
	{
		templateId: "omnibus-sworn-statement",
		title: "Omnibus Sworn Statement",
		description:
			"Procurement omnibus sworn statement template with bidder declarations and authorized signatory section.",
	},
	{
		templateId: "copy-certification",
		title: "Copy Certification",
		description:
			"Standard copy certification template for notarial attestation of conformity with an original document.",
	},
	{
		templateId: "copy-request-verification",
		title: "Copy Request",
		description:
			"Request letter to the Office of the Electronic Notary Administrator for verification of an electronic notarial commission and/or electronic notarization.",
	},
	{
		templateId: "verification-and-certification-against-forum-shopping",
		title: "Verification and Certification Against Forum Shopping",
		description:
			"Verification and certification for administrative complaints confirming truthfulness and non-forum shopping.",
	},
	{
		templateId: "petition-for-voluntary-confinement-treatment",
		title: "Petition for Voluntary Confinement for Treatment",
		description:
			"Annex D petition for voluntary submission of a drug dependent to confinement, treatment, and rehabilitation with verification page.",
	},
	{
		templateId: "gsis-board-of-trustees-petition",
		title: "GSIS Board of Trustees Petition",
		description:
			"Petition template for GSIS Board of Trustees review with statement of facts, arguments, prayer, and verification/certification page.",
	},
	{
		templateId: "sworn-statement-assets-liabilities-net-worth",
		title: "Sworn Statement of Assets, Liabilities and Net Worth",
		description:
			"Required statement of assets, liabilities, net worth, business interests, and relatives in government service.",
	},
	{
		templateId: "affidavit-of-desistance",
		title: "Affidavit of Desistance",
		description:
			"Affidavit for voluntary withdrawal of a criminal complaint and request for dismissal.",
	},
	{
		templateId: "deed-of-absolute-sale",
		title: "Deed of Absolute Sale",
		description:
			"Deed for the absolute sale and transfer of land covered by a TCT, with seller and buyer details, technical description, marital consent, and witnesses.",
	},
	{
		templateId: "deed-of-absolute-sale-land",
		title: "Deed of Absolute Sale (Contract Affecting Land)",
		description:
			"Deed of absolute sale for a contract affecting land, with seller, buyer and spouse details, technical description, and every party signing the left margin of each page.",
	},
	{
		templateId: "deed-of-absolute-sale-motor-vehicle",
		title: "Deed of Absolute Sale of Motor Vehicle",
		description:
			"Deed for the absolute sale and transfer of a motor vehicle with seller and buyer details, vehicle particulars, and witnesses.",
	},
	{
		templateId: "deed-of-absolute-sale-land",
		title: "Deed of Absolute Sale (Contract Affecting Land)",
		description:
			"Deed of absolute sale for a contract affecting land, with seller, buyer and spouse details, technical description, and every party signing the left margin of each page.",
	},
	{
		templateId: "deed-of-absolute-sale-motor-vehicle",
		title: "Deed of Absolute Sale of Motor Vehicle",
		description:
			"Deed for the absolute sale and transfer of a motor vehicle with seller and buyer details, vehicle particulars, and witnesses.",
	},
	{
		templateId: "special-power-of-attorney",
		title: "Special Power of Attorney",
		description:
			"SPA document granting specific powers to an agent/attorney-in-fact to act on behalf of the principal for designated purposes.",
	},
	{
		templateId: "deed-of-donation",
		title: "Deed of Donation",
		description:
			"Deed for the donation of real property with donor and donee information, property details, love and affection consideration, and notarial acknowledgment.",
	},
	{
		templateId: "contract-of-lease",
		title: "Contract of Lease",
		description:
			"Lease agreement for residential property with lessor/lessee details, rental terms, conditions, and acknowledgment.",
	},
	{
		templateId: "real-estate-mortgage",
		title: "Real Estate Mortgage",
		description:
			"Mortgage agreement template covering mortgagor/mortgagee details, loan terms, collateral property description, and acknowledgment.",
	},
	{
		templateId: "contract-of-services",
		title: "Contract of Services",
		description:
			"Service contract template for client-provider engagements with scope, billing terms, compliance clauses, and acknowledgment.",
	},
]

const BUILT_IN_TEMPLATE_IDS = new Set<string>(BUILT_IN_FORMS.map(form => form.templateId))

function isBuiltInTemplateId(value: string): value is BuiltInTemplateId {
	return BUILT_IN_TEMPLATE_IDS.has(value)
}

function toSavedDocument(row: SavedDocumentRow & { templateId: BuiltInTemplateId }): SavedDocument {
	return {
		id: row.id,
		templateId: row.templateId,
		title: row.title,
		data: row.data,
		createdAt: iso(row.createdAt),
		updatedAt: iso(row.updatedAt),
	}
}

function iso(value: Date | string): string {
	return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function defaultFileName(templateId: BuiltInTemplateId): string {
	return `${templateId}.pdf`
}

function defaultFieldLabel(key: string): string {
	const label = key.replaceAll("_", " ")
	return `${label.charAt(0).toUpperCase()}${label.slice(1)}`
}

function renderedFileName(formName: string, format: RenderLegalTemplateInput["format"]): string {
	const safeName = formName
		.replace(/[^\w.-]+/g, "_")
		.replace(/^[._-]+|[._-]+$/g, "")
		.slice(0, 120)
	return `${safeName || "legal-template"}-${new Date().toISOString().slice(0, 10)}.${format}`
}

function isMissingRequiredValue(value: unknown): boolean {
	return value === undefined || value === null || (typeof value === "string" && value.trim() === "")
}

function builtInDefaultForm(input: {
	templateId: BuiltInTemplateId
	title: string
	description: string | null
	createdAt?: Date | string
	updatedAt?: Date | string
}): LegalTemplateForm {
	return {
		id: `built-in-${input.templateId}`,
		templateId: input.templateId,
		source: "default",
		title: input.title,
		description: input.description,
		fileName: defaultFileName(input.templateId),
		contentType: "application/pdf",
		sizeBytes: 0,
		uploadedByUserId: null,
		createdAt: input.createdAt ? iso(input.createdAt) : DEFAULT_FORM_DATE,
		updatedAt: input.updatedAt ? iso(input.updatedAt) : DEFAULT_FORM_DATE,
	}
}

function filterForms(forms: LegalTemplateForm[], input?: ListFormsInput): LegalTemplateForm[] {
	return forms.filter(form => {
		if (input?.templateId && form.templateId !== input.templateId) return false
		if (input?.source && form.source !== input.source) return false
		return true
	})
}

@Injectable()
export class LegalTemplatesService {
	private readonly log = new Logger(LegalTemplatesService.name)

	constructor(
		private readonly filesService: FilesService,
		private readonly documentConversionService: DocumentConversionService
	) {}

	async listForms({ userId, input }: { userId: string; input?: ListFormsInput }) {
		const firmSubOrgId = await firmSubOrgIdForDirectoryViewer(userId)
		const isFirmAccount = Boolean(firmSubOrgId)
		const allowedTemplateIds = new Set(allowedDefaultTemplateIds(isFirmAccount))

		const catalog = new Map<BuiltInTemplateId, LegalTemplateForm>(
			BUILT_IN_FORMS.filter(form => allowedTemplateIds.has(form.templateId)).map(form => [
				form.templateId,
				builtInDefaultForm({
					templateId: form.templateId,
					title: form.title,
					description: form.description,
				}),
			])
		)

		const globalForms = await db
			.select()
			.from(legalTemplateForms)
			.where(
				and(
					isNull(legalTemplateForms.enpUserId),
					eq(legalTemplateForms.status, "active"),
					isNull(legalTemplateForms.deletedAt)
				)
			)

		for (const form of globalForms) {
			if (!form.builtInTemplateId || !catalog.has(form.builtInTemplateId as BuiltInTemplateId)) {
				continue
			}
			catalog.set(
				form.builtInTemplateId as BuiltInTemplateId,
				builtInDefaultForm({
					templateId: form.builtInTemplateId as BuiltInTemplateId,
					title: form.name,
					description: form.description,
					createdAt: form.createdAt,
					updatedAt: form.updatedAt,
				})
			)
		}

		if (!(await this.isEnp(userId))) {
			return filterForms([...catalog.values()], input)
		}

		const enpForms = await this.loadVisibleEnpForms(userId)
		const customForms: LegalTemplateForm[] = []
		for (const form of enpForms) {
			if (!form.fileObjectId) continue
			const builtInTemplateId = form.builtInTemplateId as BuiltInTemplateId | null
			if (builtInTemplateId && !catalog.has(builtInTemplateId)) continue
			const source: LegalTemplateFormSource = builtInTemplateId ? "enp_upload" : "custom"
			const mapped: LegalTemplateForm = {
				id: form.formId,
				templateId: builtInTemplateId ?? undefined,
				source,
				title: form.name,
				description: form.description,
				fileObjectId: form.fileObjectId,
				fileName: form.originalFileName,
				contentType: form.mime,
				sizeBytes: form.sizeBytes,
				upload: {
					id: form.uploadId,
					templateFormat: form.templateFormat,
					validationStatus: form.validationStatus,
					detectedPlaceholderKeys: form.detectedPlaceholderKeys,
				},
				uploadedByUserId: form.enpUserId,
				createdAt: iso(form.formCreatedAt),
				updatedAt: iso(form.uploadUpdatedAt),
			}
			if (builtInTemplateId) {
				catalog.set(builtInTemplateId, mapped)
			} else {
				customForms.push(mapped)
			}
		}

		return filterForms([...catalog.values(), ...customForms], input)
	}

	async createCustomForm({
		userId,
		name,
		description,
		fileObjectId,
		originalFileName,
	}: {
		userId: string
		name: string
		description?: string | null
		fileObjectId: string
		originalFileName: string
	}) {
		await this.assertEnp(userId)
		const file = await this.assertOwnedLegalTemplateFile({ userId, fileObjectId })
		const now = new Date()
		const { form, upload } = await db.transaction(async tx => {
			const [createdForm] = await tx
				.insert(legalTemplateForms)
				.values({
					enpUserId: userId,
					name,
					description: description ?? null,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!createdForm) throw new BadRequestException("Failed to create legal template form")

			const [createdUpload] = await tx
				.insert(legalTemplateUploads)
				.values({
					formId: createdForm.id,
					enpUserId: userId,
					fileObjectId,
					originalFileName,
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!createdUpload) throw new BadRequestException("Failed to register legal template upload")

			return { form: createdForm, upload: createdUpload }
		})

		return this.mapUploadForm({ form, upload, file, source: "custom" })
	}

	async registerUpload({
		userId,
		builtInTemplateId,
		fileObjectId,
		originalFileName,
		name,
		description,
		activateAfterValidation = false,
	}: {
		userId: string
		builtInTemplateId: BuiltInTemplateId
		fileObjectId: string
		originalFileName: string
		name?: string
		description?: string | null
		activateAfterValidation?: boolean
	}) {
		await this.assertEnp(userId)
		const file = await this.assertOwnedLegalTemplateFile({ userId, fileObjectId })
		if (activateAfterValidation && !isDocxMimeType(file.mime)) {
			throw new BadRequestException("Fillable replacement templates require a DOCX template file")
		}
		const builtIn = BUILT_IN_FORMS.find(form => form.templateId === builtInTemplateId)
		const now = new Date()
		const { form, upload } = await db.transaction(async tx => {
			let [resolvedForm] = await tx
				.select()
				.from(legalTemplateForms)
				.where(
					and(
						eq(legalTemplateForms.enpUserId, userId),
						eq(legalTemplateForms.builtInTemplateId, builtInTemplateId),
						isNull(legalTemplateForms.deletedAt)
					)
				)
				.limit(1)

			if (!resolvedForm) {
				;[resolvedForm] = await tx
					.insert(legalTemplateForms)
					.values({
						enpUserId: userId,
						builtInTemplateId,
						name: name ?? builtIn?.title ?? builtInTemplateId,
						description: description ?? builtIn?.description ?? null,
						createdAt: now,
						updatedAt: now,
					})
					.returning()
			} else {
				;[resolvedForm] = await tx
					.update(legalTemplateForms)
					.set({
						name: name ?? resolvedForm.name,
						description: description ?? resolvedForm.description,
						status: "active",
						updatedAt: now,
					})
					.where(eq(legalTemplateForms.id, resolvedForm.id))
					.returning()
			}
			if (!resolvedForm) throw new Error("Failed to resolve legal template form")

			if (!activateAfterValidation) {
				await tx
					.update(legalTemplateUploads)
					.set({ isActive: false, deletedAt: now, updatedAt: now })
					.where(
						and(
							eq(legalTemplateUploads.formId, resolvedForm.id),
							eq(legalTemplateUploads.isActive, true),
							isNull(legalTemplateUploads.deletedAt)
						)
					)
			}

			const [createdUpload] = await tx
				.insert(legalTemplateUploads)
				.values({
					formId: resolvedForm.id,
					enpUserId: userId,
					fileObjectId,
					originalFileName,
					isActive: !activateAfterValidation,
					validationStatus: "pending",
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!createdUpload) throw new BadRequestException("Failed to register legal template upload")

			return { form: resolvedForm, upload: createdUpload }
		})

		return this.mapUploadForm({ form, upload, file, source: "enp_upload" })
	}

	async deleteUpload({ userId, formId }: { userId: string; formId: string }) {
		await this.assertEnp(userId)
		const now = new Date()
		await db.transaction(async tx => {
			const form = await this.getOwnedForm({ userId, formId, executor: tx })
			await tx
				.update(legalTemplateUploads)
				.set({ isActive: false, deletedAt: now, updatedAt: now })
				.where(
					and(
						eq(legalTemplateUploads.formId, formId),
						eq(legalTemplateUploads.enpUserId, userId),
						eq(legalTemplateUploads.isActive, true),
						isNull(legalTemplateUploads.deletedAt)
					)
				)

			if (!form.builtInTemplateId) {
				await tx
					.update(legalTemplateForms)
					.set({ status: "archived", deletedAt: now, updatedAt: now })
					.where(and(eq(legalTemplateForms.id, formId), eq(legalTemplateForms.enpUserId, userId)))
			}
		})

		return { success: true, formId }
	}

	async getUploadAccess({ userId, uploadId }: { userId: string; uploadId: string }) {
		await this.assertEnp(userId)
		const [row] = await db
			.select({
				uploadId: legalTemplateUploads.id,
				formId: legalTemplateForms.id,
				enpUserId: legalTemplateForms.enpUserId,
				fileObjectId: legalTemplateUploads.fileObjectId,
			})
			.from(legalTemplateForms)
			.innerJoin(legalTemplateUploads, eq(legalTemplateUploads.formId, legalTemplateForms.id))
			.where(
				and(
					eq(legalTemplateUploads.id, uploadId),
					eq(legalTemplateForms.enpUserId, userId),
					eq(legalTemplateUploads.enpUserId, userId),
					eq(legalTemplateUploads.isActive, true),
					isNull(legalTemplateForms.deletedAt),
					isNull(legalTemplateUploads.deletedAt)
				)
			)
			.limit(1)

		if (!row) throw new NotFoundException("Legal template upload not found")

		const signed = await this.filesService.getSignedDownloadUrlById(
			row.fileObjectId,
			UPLOAD_ACCESS_EXPIRES_SECONDS,
			{ viewerUserId: userId }
		)
		return {
			uploadId: row.uploadId,
			formId: row.formId,
			fileObjectId: row.fileObjectId,
			accessUrl: signed.url,
			expiresAt: new Date(Date.now() + signed.expiresInSeconds * 1000).toISOString(),
		}
	}

	async listSavedDocuments({ userId }: { userId: string }): Promise<SavedDocument[]> {
		const rows = await db
			.select()
			.from(legalTemplateSavedDocuments)
			.where(eq(legalTemplateSavedDocuments.userId, userId))
			.orderBy(desc(legalTemplateSavedDocuments.updatedAt))

		// A template retired from the catalogue has no editor to open its saves in.
		return rows.flatMap(row =>
			isBuiltInTemplateId(row.templateId)
				? [toSavedDocument({ ...row, templateId: row.templateId })]
				: []
		)
	}

	async createSavedDocument({
		userId,
		input,
	}: {
		userId: string
		input: CreateSavedDocumentInput
	}): Promise<SavedDocument> {
		return db.transaction(async tx => {
			// One create per user at a time, so two quick saves cannot both slip under the limit.
			await tx.execute(
				sql`SELECT pg_advisory_xact_lock(hashtext(${`legal_template_saved_documents:${userId}`}))`
			)
			const [existing] = await tx
				.select({ count: sql<number>`count(*)::int` })
				.from(legalTemplateSavedDocuments)
				.where(eq(legalTemplateSavedDocuments.userId, userId))
			if ((existing?.count ?? 0) >= LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT) {
				throw new ConflictException(
					`You can keep up to ${LEGAL_TEMPLATE_SAVED_DOCUMENT_LIMIT} saved documents. Delete one to save another.`
				)
			}
			const [row] = await tx
				.insert(legalTemplateSavedDocuments)
				.values({ userId, templateId: input.templateId, title: input.title, data: input.data })
				.returning()
			if (!row) throw new Error("Failed to save legal document")
			return toSavedDocument({ ...row, templateId: input.templateId })
		})
	}

	async updateSavedDocument({
		userId,
		input,
	}: {
		userId: string
		input: UpdateSavedDocumentInput
	}): Promise<SavedDocument> {
		const [row] = await db
			.update(legalTemplateSavedDocuments)
			.set({
				...(input.title !== undefined ? { title: input.title } : {}),
				...(input.data !== undefined ? { data: input.data } : {}),
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(legalTemplateSavedDocuments.id, input.id),
					eq(legalTemplateSavedDocuments.userId, userId)
				)
			)
			.returning()
		if (!row || !isBuiltInTemplateId(row.templateId)) {
			throw new NotFoundException("Saved document not found")
		}
		return toSavedDocument({ ...row, templateId: row.templateId })
	}

	async deleteSavedDocument({ userId, id }: { userId: string; id: string }) {
		const [row] = await db
			.delete(legalTemplateSavedDocuments)
			.where(
				and(eq(legalTemplateSavedDocuments.id, id), eq(legalTemplateSavedDocuments.userId, userId))
			)
			.returning({ id: legalTemplateSavedDocuments.id })
		if (!row) throw new NotFoundException("Saved document not found")
		return { id: row.id }
	}

	async getDraft({ userId, templateId }: { userId: string; templateId: string }) {
		const [row] = await db
			.select()
			.from(legalTemplateDrafts)
			.where(
				and(eq(legalTemplateDrafts.userId, userId), eq(legalTemplateDrafts.templateId, templateId))
			)
			.limit(1)

		if (!row) return null

		return {
			id: row.id,
			userId: row.userId,
			templateId: row.templateId as
				| "affidavit-of-loss"
				| "affidavit-of-discrepancy"
				| "sworn-affidavit-name-discrepancy"
				| "affidavit-of-undertaking"
				| "affidavit-of-undertaking-with-minor"
				| "affidavit-of-undertaking-psa-birth-marriage-certificate"
				| "verification-and-certification-against-forum-shopping"
				| "petition-for-voluntary-confinement-treatment"
				| "gsis-board-of-trustees-petition"
				| "sworn-statement-assets-liabilities-net-worth"
				| "affidavit-of-desistance"
				| "contract-of-lease"
				| "real-estate-mortgage"
				| "contract-of-services",
			data: row.data as Record<string, unknown>,
			updatedAt: row.updatedAt.toISOString(),
			createdAt: row.createdAt.toISOString(),
		}
	}

	async upsertDraft({
		userId,
		templateId,
		data,
	}: {
		userId: string
		templateId: string
		data: Record<string, unknown>
	}) {
		const [row] = await db
			.insert(legalTemplateDrafts)
			.values({ userId, templateId, data })
			.onConflictDoUpdate({
				target: [legalTemplateDrafts.userId, legalTemplateDrafts.templateId],
				set: {
					data,
					updatedAt: new Date(),
				},
			})
			.returning()

		if (!row) throw new Error("Failed to upsert legal template draft")

		return {
			id: row.id,
			userId: row.userId,
			templateId: row.templateId as
				| "affidavit-of-loss"
				| "affidavit-of-discrepancy"
				| "sworn-affidavit-name-discrepancy"
				| "affidavit-of-undertaking"
				| "affidavit-of-undertaking-with-minor"
				| "affidavit-of-undertaking-psa-birth-marriage-certificate"
				| "verification-and-certification-against-forum-shopping"
				| "petition-for-voluntary-confinement-treatment"
				| "gsis-board-of-trustees-petition"
				| "sworn-statement-assets-liabilities-net-worth"
				| "affidavit-of-desistance"
				| "contract-of-lease"
				| "real-estate-mortgage"
				| "contract-of-services",
			data: row.data as Record<string, unknown>,
			updatedAt: row.updatedAt.toISOString(),
			createdAt: row.createdAt.toISOString(),
		}
	}

	async createCustomFormFromContract({
		userId,
		input,
	}: {
		userId: string
		input: CreateCustomFormInput
	}) {
		return this.createCustomForm({
			userId,
			name: input.title,
			description: input.description,
			fileObjectId: input.fileObjectId,
			originalFileName: input.fileName,
		})
	}

	async registerUploadFromContract({
		userId,
		input,
	}: {
		userId: string
		input: RegisterUploadInput
	}) {
		return this.registerUpload({
			userId,
			builtInTemplateId: input.templateId,
			fileObjectId: input.fileObjectId,
			originalFileName: input.fileName,
			name: input.title,
			description: input.description,
			activateAfterValidation: input.activateAfterValidation,
		})
	}

	async validateUpload(
		input: V1Inputs["legalTemplates"]["validateUpload"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["validateUpload"]> {
		await this.assertEnp(ctx.userId)
		const [row] = await db
			.select({
				formId: legalTemplateForms.id,
				upload: legalTemplateUploads,
				mime: fileObjects.mime,
			})
			.from(legalTemplateUploads)
			.innerJoin(legalTemplateForms, eq(legalTemplateForms.id, legalTemplateUploads.formId))
			.innerJoin(fileObjects, eq(fileObjects.id, legalTemplateUploads.fileObjectId))
			.where(
				and(
					eq(legalTemplateUploads.id, input.uploadId),
					eq(legalTemplateForms.enpUserId, ctx.userId),
					eq(legalTemplateUploads.enpUserId, ctx.userId),
					or(
						eq(legalTemplateUploads.isActive, true),
						and(
							eq(legalTemplateUploads.isActive, false),
							eq(legalTemplateUploads.validationStatus, "pending")
						)
					),
					isNull(legalTemplateForms.deletedAt),
					isNull(legalTemplateUploads.deletedAt),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)

		if (!row) throw new NotFoundException("Legal template upload not found")

		const now = new Date()
		const shouldActivateReplacement =
			!row.upload.isActive && row.upload.validationStatus === "pending"
		if (!isDocxFile(row.mime, row.upload.originalFileName)) {
			await db
				.update(legalTemplateUploads)
				.set({
					templateFormat: "unknown",
					detectedPlaceholderKeys: [],
					validationStatus: "invalid",
					lastValidatedAt: now,
					updatedAt: now,
				})
				.where(eq(legalTemplateUploads.id, row.upload.id))
			return {
				uploadId: row.upload.id,
				templateFormat: "unknown",
				validationStatus: "invalid",
				detectedPlaceholderKeys: [],
				errors: ["Only DOCX templates can be validated as fillable templates"],
			}
		}

		let detectedPlaceholderKeys: string[]
		try {
			detectedPlaceholderKeys = extractDocxPlaceholderKeys(
				await this.filesService.readStoredFileBuffer(row.upload.fileObjectId)
			)
		} catch (error) {
			const message = error instanceof Error ? error.message : "Unable to validate DOCX template"
			await db
				.update(legalTemplateUploads)
				.set({
					templateFormat: "docx",
					detectedPlaceholderKeys: [],
					validationStatus: "invalid",
					lastValidatedAt: now,
					updatedAt: now,
				})
				.where(eq(legalTemplateUploads.id, row.upload.id))
			return {
				uploadId: row.upload.id,
				templateFormat: "docx",
				validationStatus: "invalid",
				detectedPlaceholderKeys: [],
				errors: [message],
			}
		}
		if (detectedPlaceholderKeys.length > LEGAL_TEMPLATE_FIELD_LIMIT) {
			const error = `DOCX template contains too many placeholders (maximum ${LEGAL_TEMPLATE_FIELD_LIMIT})`
			await db
				.update(legalTemplateUploads)
				.set({
					templateFormat: "docx",
					detectedPlaceholderKeys: [],
					validationStatus: "invalid",
					lastValidatedAt: now,
					updatedAt: now,
				})
				.where(eq(legalTemplateUploads.id, row.upload.id))
			return {
				uploadId: row.upload.id,
				templateFormat: "docx",
				validationStatus: "invalid",
				detectedPlaceholderKeys: [],
				errors: [error],
			}
		}

		const validationStatus = detectedPlaceholderKeys.length > 0 ? "valid" : "invalid"
		await db.transaction(async tx => {
			await tx
				.update(legalTemplateUploads)
				.set({
					templateFormat: "docx",
					detectedPlaceholderKeys,
					validationStatus,
					lastValidatedAt: now,
					updatedAt: now,
				})
				.where(eq(legalTemplateUploads.id, row.upload.id))

			if (detectedPlaceholderKeys.length === 0) return

			if (shouldActivateReplacement) {
				await tx
					.update(legalTemplateUploads)
					.set({ isActive: false, deletedAt: now, updatedAt: now })
					.where(
						and(
							eq(legalTemplateUploads.formId, row.formId),
							eq(legalTemplateUploads.isActive, true),
							ne(legalTemplateUploads.id, row.upload.id),
							isNull(legalTemplateUploads.deletedAt)
						)
					)
				await tx
					.update(legalTemplateUploads)
					.set({ isActive: true, deletedAt: null, updatedAt: now })
					.where(eq(legalTemplateUploads.id, row.upload.id))
			}

			const existingFields = await tx
				.select({ key: legalTemplateFields.key })
				.from(legalTemplateFields)
				.where(
					and(
						eq(legalTemplateFields.formId, row.formId),
						eq(legalTemplateFields.enpUserId, ctx.userId),
						isNull(legalTemplateFields.deletedAt)
					)
				)

			const detectedKeys = new Set(detectedPlaceholderKeys)
			const fieldsToRetire = existingFields
				.filter(field => !detectedKeys.has(field.key))
				.map(field => field.key)
			if (fieldsToRetire.length > 0) {
				await tx
					.update(legalTemplateFields)
					.set({ deletedAt: now, updatedAt: now })
					.where(
						and(
							eq(legalTemplateFields.formId, row.formId),
							eq(legalTemplateFields.enpUserId, ctx.userId),
							inArray(legalTemplateFields.key, fieldsToRetire),
							isNull(legalTemplateFields.deletedAt)
						)
					)
			}

			const existingKeys = new Set(existingFields.map(field => field.key))
			const newKeys = detectedPlaceholderKeys.filter(key => !existingKeys.has(key))
			if (newKeys.length === 0) return

			for (const key of newKeys) {
				await tx
					.insert(legalTemplateFields)
					.values({
						formId: row.formId,
						enpUserId: ctx.userId,
						key,
						label: defaultFieldLabel(key),
						type: "text" as const,
						required: false,
						options: [],
						defaultValue: null,
						helpText: null,
						sortOrder: detectedPlaceholderKeys.indexOf(key),
						createdAt: now,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [legalTemplateFields.formId, legalTemplateFields.key],
						set: {
							enpUserId: ctx.userId,
							label: defaultFieldLabel(key),
							type: "text",
							required: false,
							options: [],
							defaultValue: null,
							helpText: null,
							sortOrder: detectedPlaceholderKeys.indexOf(key),
							deletedAt: null,
							updatedAt: now,
						},
					})
			}
		})

		return {
			uploadId: row.upload.id,
			templateFormat: "docx",
			validationStatus,
			detectedPlaceholderKeys,
			errors:
				detectedPlaceholderKeys.length > 0
					? []
					: ["No placeholders were found in the DOCX template"],
		}
	}

	async provisionIntakeTemplateForFirmAdmin(args: {
		adminUserId: string
		subOrgId: string
		enpUserId: string
		title: string
		description?: string | null
		fileObjectId: string
		originalFileName: string
	}): Promise<{ id: string; title: string; fieldKeys: string[] }> {
		const [file] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, args.fileObjectId),
					eq(fileObjects.ownerUserId, args.adminUserId),
					eq(fileObjects.subOrgId, args.subOrgId),
					eq(fileObjects.purpose, "legal_template_upload"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) {
			throw new NotFoundException("Uploaded template file not found")
		}
		if (!isDocxFile(file.mime, args.originalFileName)) {
			throw new BadRequestException(
				"Enterprise intake requires a DOCX template with {{placeholders}}. PDF files cannot be auto-filled."
			)
		}

		const templateName = args.title.trim()
		let ownershipTransferred = false
		let createdFormId: string | null = null

		try {
			await db
				.update(fileObjects)
				.set({ ownerUserId: args.enpUserId })
				.where(eq(fileObjects.id, args.fileObjectId))
			ownershipTransferred = true

			await this.replaceIncompleteCustomFormWithSameName({
				enpUserId: args.enpUserId,
				name: templateName,
			})

			const form = await this.createCustomForm({
				userId: args.enpUserId,
				name: templateName,
				description: args.description ?? null,
				fileObjectId: args.fileObjectId,
				originalFileName: args.originalFileName,
			})
			createdFormId = form.id

			const uploadId = form.upload?.id
			if (!uploadId) {
				throw new BadRequestException("Failed to register the uploaded template")
			}

			const validation = await this.validateUpload(
				{ uploadId },
				{
					userId: args.enpUserId,
					sessionId: "firm-admin-intake",
					role: "enp",
					subOrgIds: [args.subOrgId],
					complianceAuditAccess: false,
					activeContext: "personal" as const,
					activeSubOrgId: null,
					availableContexts: { personal: true, firm: null },
				}
			)

			if (
				validation.validationStatus !== "valid" ||
				validation.detectedPlaceholderKeys.length === 0
			) {
				const detail =
					validation.errors.length > 0
						? validation.errors.join(" ")
						: "No fillable placeholders found. Add {{field_key}} tags to the DOCX template."
				throw new BadRequestException(detail)
			}

			return {
				id: form.id,
				title: form.title,
				fieldKeys: validation.detectedPlaceholderKeys,
			}
		} catch (error) {
			if (createdFormId) {
				await this.archiveCustomFormQuietly({ enpUserId: args.enpUserId, formId: createdFormId })
			}
			if (ownershipTransferred) {
				await db
					.update(fileObjects)
					.set({ ownerUserId: args.adminUserId })
					.where(eq(fileObjects.id, args.fileObjectId))
			}

			if (error instanceof BadRequestException || error instanceof ConflictException) {
				throw error
			}
			if (error instanceof NotFoundException || error instanceof ForbiddenException) {
				throw error
			}
			if (this.isUniqueConstraintError(error)) {
				throw new ConflictException(
					`A template named "${templateName}" already exists for this notary. Choose a different name or remove the existing template in Legal Templates.`
				)
			}

			this.log.error(
				`provisionIntakeTemplateForFirmAdmin failed for file ${args.fileObjectId}`,
				error instanceof Error ? error.stack : String(error)
			)
			throw new BadRequestException(
				error instanceof Error && error.message.trim()
					? error.message
					: "Unable to register the intake template. Please try again."
			)
		}
	}

	async listFields(
		input: V1Inputs["legalTemplates"]["listFields"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["listFields"]> {
		await this.assertEnp(ctx.userId)
		await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const fields = await db
			.select()
			.from(legalTemplateFields)
			.where(
				and(
					eq(legalTemplateFields.formId, input.formId),
					eq(legalTemplateFields.enpUserId, ctx.userId),
					isNull(legalTemplateFields.deletedAt)
				)
			)
			.orderBy(asc(legalTemplateFields.sortOrder), asc(legalTemplateFields.createdAt))
		return fields.map(field => this.mapTemplateField(field))
	}

	async upsertFields(
		input: V1Inputs["legalTemplates"]["upsertFields"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["upsertFields"]> {
		await this.assertEnp(ctx.userId)
		await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const activeUpload = await this.getOwnedActiveUpload(ctx.userId, input.formId)
		const detectedKeys = new Set(activeUpload.detectedPlaceholderKeys)

		if (
			activeUpload.templateFormat !== "docx" ||
			input.fields.some(field => !detectedKeys.has(field.key))
		) {
			throw new BadRequestException("Field keys must exist in the active DOCX template")
		}

		for (const field of input.fields) {
			if (field.type === "select" && field.options.length === 0) {
				throw new BadRequestException("Select fields require at least one option")
			}
		}

		const now = new Date()
		const savedFields: LegalTemplateField[] = []
		for (const field of input.fields) {
			const [saved] = await db
				.insert(legalTemplateFields)
				.values({
					formId: input.formId,
					enpUserId: ctx.userId,
					key: field.key,
					label: field.label,
					type: field.type,
					required: field.required,
					options: field.type === "select" ? field.options : [],
					defaultValue: field.defaultValue,
					helpText: field.helpText,
					inputMode: field.inputMode ?? null,
					sortOrder: field.sortOrder,
					createdAt: now,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: [legalTemplateFields.formId, legalTemplateFields.key],
					set: {
						enpUserId: ctx.userId,
						label: field.label,
						type: field.type,
						required: field.required,
						options: field.type === "select" ? field.options : [],
						defaultValue: field.defaultValue,
						helpText: field.helpText,
						inputMode: field.inputMode ?? null,
						sortOrder: field.sortOrder,
						deletedAt: null,
						updatedAt: now,
					},
				})
				.returning()
			if (!saved) throw new Error("Failed to upsert legal template field")
			savedFields.push(this.mapTemplateField(saved))
		}

		return savedFields
	}

	async getFormDraft(
		input: V1Inputs["legalTemplates"]["getFormDraft"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["getFormDraft"]> {
		await this.assertEnp(ctx.userId)
		await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const [draft] = await db
			.select()
			.from(legalTemplateFormDrafts)
			.where(
				and(
					eq(legalTemplateFormDrafts.formId, input.formId),
					eq(legalTemplateFormDrafts.userId, ctx.userId)
				)
			)
			.limit(1)

		return {
			formId: input.formId,
			draftData: draft?.draftData ?? {},
			updatedAt: draft ? iso(draft.updatedAt) : null,
		}
	}

	async getFormPreview(
		input: V1Inputs["legalTemplates"]["getFormPreview"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["getFormPreview"]> {
		await this.assertEnp(ctx.userId)
		await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const upload = await this.getOwnedActiveUpload(ctx.userId, input.formId)
		if (upload.templateFormat !== "docx") {
			throw new BadRequestException("Legal template preview requires a DOCX template")
		}

		return {
			formId: input.formId,
			templateText: extractDocxPreviewText(
				await this.filesService.readStoredFileBuffer(upload.fileObjectId)
			),
		}
	}

	async upsertFormDraft(
		input: V1Inputs["legalTemplates"]["upsertFormDraft"],
		ctx: QlegalSessionContext
	): Promise<V1Outputs["legalTemplates"]["upsertFormDraft"]> {
		await this.assertEnp(ctx.userId)
		await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const configuredFieldKeys = await this.getConfiguredFieldKeys(ctx.userId, input.formId)
		if (Object.keys(input.draftData).some(key => !configuredFieldKeys.has(key))) {
			throw new BadRequestException("Draft data keys must be configured fields")
		}

		const [draft] = await db
			.insert(legalTemplateFormDrafts)
			.values({ formId: input.formId, userId: ctx.userId, draftData: input.draftData })
			.onConflictDoUpdate({
				target: [legalTemplateFormDrafts.userId, legalTemplateFormDrafts.formId],
				set: { draftData: input.draftData, updatedAt: new Date() },
			})
			.returning()
		if (!draft) throw new Error("Failed to upsert legal template form draft")

		return {
			formId: draft.formId,
			draftData: draft.draftData,
			updatedAt: iso(draft.updatedAt),
		}
	}

	async prepareRenderedDocument(
		input: RenderLegalTemplateInput,
		ctx: QlegalSessionContext
	): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
		await this.assertEnp(ctx.userId)
		const form = await this.getOwnedForm({ userId: ctx.userId, formId: input.formId })
		const upload = await this.getOwnedActiveUpload(ctx.userId, input.formId)
		if (upload.templateFormat !== "docx" || upload.validationStatus !== "valid") {
			throw new BadRequestException("Legal template upload must be a validated DOCX template")
		}

		const fields = await db
			.select({ key: legalTemplateFields.key, required: legalTemplateFields.required })
			.from(legalTemplateFields)
			.where(
				and(
					eq(legalTemplateFields.formId, input.formId),
					eq(legalTemplateFields.enpUserId, ctx.userId),
					isNull(legalTemplateFields.deletedAt)
				)
			)
		const missingRequiredField = fields.find(
			field => field.required && isMissingRequiredValue(input.values[field.key])
		)
		if (missingRequiredField) {
			throw new BadRequestException(`Missing required value: ${missingRequiredField.key}`)
		}

		const configuredFieldKeys = new Set(fields.map(field => field.key))
		const values = Object.fromEntries(
			Object.entries(input.values).filter(([key]) => configuredFieldKeys.has(key))
		)
		const renderedDocx = renderDocxTemplate({
			template: await this.filesService.readStoredFileBuffer(upload.fileObjectId),
			values,
		})
		const rendered =
			input.format === "docx"
				? { buffer: renderedDocx, mimeType: DOCX_MIME_TYPE }
				: await this.documentConversionService.convertDocxToPdf(renderedDocx)

		await db.insert(legalTemplateRenderJobs).values({
			formId: form.id,
			uploadId: upload.id,
			userId: ctx.userId,
			exportFormat: input.format,
		})

		return {
			...rendered,
			fileName: renderedFileName(form.name, input.format),
		}
	}

	private async isEnp(userId: string): Promise<boolean> {
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, userId))
			.limit(1)
		return Boolean(enp)
	}

	private async assertEnp(userId: string): Promise<void> {
		if (await this.isEnp(userId)) return
		throw new ForbiddenException("Legal template uploads require an ENP profile")
	}

	private isUniqueConstraintError(error: unknown): boolean {
		return (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			(error as { code: string }).code === "23505"
		)
	}

	private async replaceIncompleteCustomFormWithSameName(args: {
		enpUserId: string
		name: string
	}): Promise<void> {
		const [existing] = await db
			.select({
				formId: legalTemplateForms.id,
				validationStatus: legalTemplateUploads.validationStatus,
			})
			.from(legalTemplateForms)
			.innerJoin(
				legalTemplateUploads,
				and(
					eq(legalTemplateUploads.formId, legalTemplateForms.id),
					eq(legalTemplateUploads.isActive, true),
					isNull(legalTemplateUploads.deletedAt)
				)
			)
			.where(
				and(
					eq(legalTemplateForms.enpUserId, args.enpUserId),
					eq(legalTemplateForms.name, args.name),
					isNull(legalTemplateForms.builtInTemplateId),
					isNull(legalTemplateForms.deletedAt)
				)
			)
			.limit(1)

		if (!existing) return

		if (existing.validationStatus === "valid") {
			throw new ConflictException(
				`A template named "${args.name}" already exists for this notary. Choose a different name or remove the existing template in Legal Templates.`
			)
		}

		await this.archiveCustomFormQuietly({ enpUserId: args.enpUserId, formId: existing.formId })
	}

	private async archiveCustomFormQuietly(args: {
		enpUserId: string
		formId: string
	}): Promise<void> {
		const now = new Date()
		try {
			await db.transaction(async tx => {
				await tx
					.update(legalTemplateUploads)
					.set({ isActive: false, deletedAt: now, updatedAt: now })
					.where(
						and(
							eq(legalTemplateUploads.formId, args.formId),
							eq(legalTemplateUploads.enpUserId, args.enpUserId),
							isNull(legalTemplateUploads.deletedAt)
						)
					)
				await tx
					.update(legalTemplateForms)
					.set({ status: "archived", deletedAt: now, updatedAt: now })
					.where(
						and(
							eq(legalTemplateForms.id, args.formId),
							eq(legalTemplateForms.enpUserId, args.enpUserId),
							isNull(legalTemplateForms.deletedAt)
						)
					)
			})
		} catch (error) {
			this.log.warn(
				`Failed to archive custom form ${args.formId} during intake template cleanup`,
				error instanceof Error ? error.message : String(error)
			)
		}
	}

	private async assertOwnedLegalTemplateFile({
		userId,
		fileObjectId,
	}: {
		userId: string
		fileObjectId: string
	}) {
		const [file] = await db
			.select()
			.from(fileObjects)
			.where(
				and(
					eq(fileObjects.id, fileObjectId),
					eq(fileObjects.ownerUserId, userId),
					eq(fileObjects.purpose, "legal_template_upload"),
					isNull(fileObjects.deletedAt)
				)
			)
			.limit(1)
		if (!file) throw new NotFoundException("Legal template file not found")
		return file
	}

	private async getOwnedForm({
		userId,
		formId,
		executor = db,
	}: {
		userId: string
		formId: string
		executor?: LegalTemplatesDb
	}) {
		const [form] = await executor
			.select()
			.from(legalTemplateForms)
			.where(
				and(
					eq(legalTemplateForms.id, formId),
					eq(legalTemplateForms.enpUserId, userId),
					isNull(legalTemplateForms.deletedAt)
				)
			)
			.limit(1)
		if (!form) throw new NotFoundException("Legal template form not found")
		return form
	}

	private async getOwnedActiveUpload(userId: string, formId: string) {
		const [upload] = await db
			.select()
			.from(legalTemplateUploads)
			.where(
				and(
					eq(legalTemplateUploads.formId, formId),
					eq(legalTemplateUploads.enpUserId, userId),
					eq(legalTemplateUploads.isActive, true),
					isNull(legalTemplateUploads.deletedAt)
				)
			)
			.limit(1)
		if (!upload) throw new NotFoundException("Active legal template upload not found")
		return upload
	}

	private async getConfiguredFieldKeys(userId: string, formId: string): Promise<Set<string>> {
		const fields = await db
			.select({ key: legalTemplateFields.key })
			.from(legalTemplateFields)
			.where(
				and(
					eq(legalTemplateFields.formId, formId),
					eq(legalTemplateFields.enpUserId, userId),
					isNull(legalTemplateFields.deletedAt)
				)
			)
		return new Set(fields.map(field => field.key))
	}

	private async loadVisibleEnpForms(userId: string) {
		return db
			.select({
				formId: legalTemplateForms.id,
				uploadId: legalTemplateUploads.id,
				enpUserId: legalTemplateForms.enpUserId,
				builtInTemplateId: legalTemplateForms.builtInTemplateId,
				name: legalTemplateForms.name,
				description: legalTemplateForms.description,
				formCreatedAt: legalTemplateForms.createdAt,
				uploadUpdatedAt: legalTemplateUploads.updatedAt,
				fileObjectId: legalTemplateUploads.fileObjectId,
				originalFileName: legalTemplateUploads.originalFileName,
				templateFormat: legalTemplateUploads.templateFormat,
				validationStatus: legalTemplateUploads.validationStatus,
				detectedPlaceholderKeys: legalTemplateUploads.detectedPlaceholderKeys,
				mime: fileObjects.mime,
				sizeBytes: fileObjects.sizeBytes,
			})
			.from(legalTemplateForms)
			.innerJoin(legalTemplateUploads, eq(legalTemplateUploads.formId, legalTemplateForms.id))
			.innerJoin(fileObjects, eq(fileObjects.id, legalTemplateUploads.fileObjectId))
			.where(
				and(
					eq(legalTemplateForms.enpUserId, userId),
					eq(legalTemplateForms.status, "active"),
					eq(legalTemplateUploads.isActive, true),
					isNull(legalTemplateForms.deletedAt),
					isNull(legalTemplateUploads.deletedAt),
					isNull(fileObjects.deletedAt),
					or(isNull(legalTemplateForms.builtInTemplateId), eq(legalTemplateForms.enpUserId, userId))
				)
			)
	}

	private mapUploadForm({
		form,
		upload,
		file,
		source,
	}: {
		form: typeof legalTemplateForms.$inferSelect
		upload: typeof legalTemplateUploads.$inferSelect
		file: typeof fileObjects.$inferSelect
		source: Exclude<LegalTemplateFormSource, "default">
	}): LegalTemplateForm {
		return {
			id: form.id,
			templateId: form.builtInTemplateId
				? (form.builtInTemplateId as BuiltInTemplateId)
				: undefined,
			source,
			title: form.name,
			description: form.description,
			fileObjectId: upload.fileObjectId,
			fileName: upload.originalFileName,
			contentType: file.mime,
			sizeBytes: file.sizeBytes,
			upload: {
				id: upload.id,
				templateFormat: upload.templateFormat,
				validationStatus: upload.validationStatus,
				detectedPlaceholderKeys: upload.detectedPlaceholderKeys,
			},
			uploadedByUserId: upload.enpUserId,
			createdAt: iso(form.createdAt),
			updatedAt: iso(upload.updatedAt),
		}
	}

	private mapTemplateField(field: typeof legalTemplateFields.$inferSelect): LegalTemplateField {
		return {
			id: field.id,
			formId: field.formId,
			key: field.key,
			label: field.label,
			type: field.type,
			required: field.required,
			options: field.options,
			defaultValue: field.defaultValue,
			helpText: field.helpText,
			inputMode: field.inputMode,
			sortOrder: field.sortOrder,
			createdAt: iso(field.createdAt),
			updatedAt: iso(field.updatedAt),
		}
	}
}
