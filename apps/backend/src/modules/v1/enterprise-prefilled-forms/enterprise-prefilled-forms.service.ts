import {
	BadRequestException,
	ConflictException,
	GoneException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomBytes } from "node:crypto"
import { and, eq, isNull } from "drizzle-orm"

import {
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	EnterprisePreparedEditableFieldKeysSchema,
	PreparedEnterpriseFormValuesSchema,
} from "@repo/contracts"
import {
	enterpriseApplicationDocuments,
	salesLeads,
	salesPreparedEnterpriseForms,
	salesPreparedEnterpriseLinks,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { publicAppUrl } from "@/config/env.config"

import {
	EnterpriseFormFieldValidationError,
	normalizePreparedValues,
	validateEditableFieldKeys,
} from "./lib/enterprise-form-fields"

const LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024
const INVALID_LINK_MESSAGE = "Prepared form link not found"
const PDF_HEADER = "%PDF-"
const PDF_EOF_MARKER = "%%EOF"

export function hashPreparedEnterpriseToken(token: string): string {
	return createHash("sha256").update(token).digest("hex")
}

type CreateDraftInput = V1Inputs["enterprisePrefilledForms"]["createDraft"]
type UpdateDraftInput = V1Inputs["enterprisePrefilledForms"]["updateDraft"]
type PublicDocumentUploadInput = V1Inputs["enterprisePrefilledForms"]["uploadDocument"]
type PreparedEnterpriseFormManagement = NonNullable<
	V1Outputs["enterprisePrefilledForms"]["getBySalesLead"]
>
type PreparedEditableFieldKeys = PreparedEnterpriseFormManagement["editableFieldKeys"]
type PublicPreparedEnterpriseResolve = V1Outputs["enterprisePrefilledForms"]["resolve"]
type PublicPreparedEnterpriseDocumentUploadResult =
	V1Outputs["enterprisePrefilledForms"]["uploadDocument"]
type CreatePreparedEnterpriseLinkResult = V1Outputs["enterprisePrefilledForms"]["createLink"]

type LinkRow = {
	id: string
	preparedFormId: string
	expiresAt: Date
	revokedAt: Date | null
	lastOpenedAt: Date | null
	submittedAt: Date | null
	createdAt: Date
	updatedAt: Date
}

type PreparedEnterpriseFormLink = PreparedEnterpriseFormManagement["links"][number]

function isPostgresUniqueViolation(error: unknown): boolean {
	return (
		typeof error === "object" &&
		error !== null &&
		"code" in error &&
		(error as { code?: unknown }).code === "23505"
	)
}

@Injectable()
export class EnterprisePrefilledFormsService {
	async getBySalesLead(salesLeadId: number): Promise<PreparedEnterpriseFormManagement | null> {
		const [form] = await db
			.select()
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.salesLeadId, salesLeadId))
			.limit(1)
		if (!form) return null
		return this.toManagementForm(form)
	}

	async createDraft(
		input: CreateDraftInput,
		actorId: string
	): Promise<PreparedEnterpriseFormManagement> {
		const salesLeadId = Number(input.salesLeadId)
		const normalized = this.normalizeValues(input.values ?? {})
		const editableFieldKeys = this.validateEditableKeys(input.editableFieldKeys ?? [])

		const [lead] = await db
			.select({ id: salesLeads.id })
			.from(salesLeads)
			.where(eq(salesLeads.id, salesLeadId))
			.limit(1)
		if (!lead) throw new NotFoundException("Sales lead not found")

		const [existing] = await db
			.select({ id: salesPreparedEnterpriseForms.id })
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.salesLeadId, salesLeadId))
			.limit(1)
		if (existing)
			throw new ConflictException("A prepared enterprise form already exists for this sales lead")

		const [form] = await this.insertDraft({
			salesLeadId,
			valuesJson: normalized,
			editableFieldKeysJson: editableFieldKeys,
			createdByUserId: actorId,
			updatedByUserId: actorId,
		})
		if (!form) throw new InternalServerErrorException("Prepared enterprise form creation failed")
		return this.toManagementForm(form, [])
	}

	async updateDraft(
		input: UpdateDraftInput,
		actorId: string
	): Promise<PreparedEnterpriseFormManagement> {
		const suppliedValues =
			input.values === undefined ? undefined : this.normalizeValues(input.values)
		const suppliedEditableKeys =
			input.editableFieldKeys === undefined
				? undefined
				: this.validateEditableKeys(input.editableFieldKeys)

		const [existing] = await db
			.select()
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.id, input.id))
			.limit(1)
		if (!existing) throw new NotFoundException("Prepared enterprise form not found")
		if (existing.status === "submitted") {
			throw new ConflictException("Submitted prepared enterprise forms cannot be edited")
		}

		const [form] = await db
			.update(salesPreparedEnterpriseForms)
			.set({
				valuesJson: { ...existing.valuesJson, ...suppliedValues },
				editableFieldKeysJson: suppliedEditableKeys ?? existing.editableFieldKeysJson,
				updatedByUserId: actorId,
				updatedAt: new Date(),
			})
			.where(eq(salesPreparedEnterpriseForms.id, input.id))
			.returning()
		if (!form) throw new NotFoundException("Prepared enterprise form not found")
		return this.toManagementForm(form)
	}

	async createLink(
		input: { id: string },
		actorId: string
	): Promise<CreatePreparedEnterpriseLinkResult> {
		const token = randomBytes(32).toString("base64url")
		const tokenHash = this.hashToken(token)
		const now = new Date()
		const expiresAt = new Date(now.getTime() + LINK_TTL_MS)

		const link = await db.transaction(async tx => {
			const [form] = await tx
				.select({
					id: salesPreparedEnterpriseForms.id,
					status: salesPreparedEnterpriseForms.status,
					valuesJson: salesPreparedEnterpriseForms.valuesJson,
				})
				.from(salesPreparedEnterpriseForms)
				.where(eq(salesPreparedEnterpriseForms.id, input.id))
				.limit(1)
			if (!form) throw new NotFoundException("Prepared enterprise form not found")
			if (form.status === "submitted") {
				throw new ConflictException("Submitted prepared enterprise forms cannot receive a link")
			}
			this.assertCanActivateLink(form.valuesJson)

			// Revoke every pending link, including expired rows which still occupy the partial unique index.
			await tx
				.update(salesPreparedEnterpriseLinks)
				.set({ revokedAt: now, updatedAt: now })
				.where(
					and(
						eq(salesPreparedEnterpriseLinks.preparedFormId, form.id),
						isNull(salesPreparedEnterpriseLinks.revokedAt),
						isNull(salesPreparedEnterpriseLinks.submittedAt)
					)
				)

			const [created] = await tx
				.insert(salesPreparedEnterpriseLinks)
				.values({ preparedFormId: form.id, tokenHash, expiresAt, createdByUserId: actorId })
				.returning()
			if (!created)
				throw new InternalServerErrorException("Prepared enterprise link creation failed")

			await tx
				.update(salesPreparedEnterpriseForms)
				.set({ status: "sent", updatedByUserId: actorId, updatedAt: now })
				.where(eq(salesPreparedEnterpriseForms.id, form.id))
			return created
		})

		return {
			url: `${publicAppUrl().replace(/\/$/, "")}/enterprise/application/${token}`,
			link: this.toLink(link),
		}
	}

	async revokeLink(input: {
		id: string
		linkId: string
	}): Promise<{ ok: true; link: PreparedEnterpriseFormLink }> {
		const [link] = await db
			.select()
			.from(salesPreparedEnterpriseLinks)
			.where(
				and(
					eq(salesPreparedEnterpriseLinks.id, input.linkId),
					eq(salesPreparedEnterpriseLinks.preparedFormId, input.id)
				)
			)
			.limit(1)
		if (!link) throw new NotFoundException("Prepared enterprise link not found")

		if (!link.revokedAt && !link.submittedAt) {
			const now = new Date()
			await db
				.update(salesPreparedEnterpriseLinks)
				.set({ revokedAt: now, updatedAt: now })
				.where(eq(salesPreparedEnterpriseLinks.id, link.id))
			link.revokedAt = now
			link.updatedAt = now
		}
		return { ok: true, link: this.toLink(link) }
	}

	async resolve(token: string): Promise<PublicPreparedEnterpriseResolve> {
		const resolved = await this.resolveActiveLink(token)
		await db
			.update(salesPreparedEnterpriseLinks)
			.set({ lastOpenedAt: new Date(), updatedAt: new Date() })
			.where(eq(salesPreparedEnterpriseLinks.id, resolved.linkId))

		const documents = await this.documentAvailability(resolved.preparedFormId)
		return {
			status: "active" as const,
			values: this.normalizeValues(resolved.valuesJson),
			editableFieldKeys: this.validateEditableKeys(resolved.editableFieldKeysJson),
			documents,
		}
	}

	async uploadDocument(
		input: PublicDocumentUploadInput
	): Promise<PublicPreparedEnterpriseDocumentUploadResult> {
		const resolved = await this.resolveActiveLink(input.token)
		const content = this.decodePdf(input.fileBase64, input.sizeBytes)

		const [existing] = await db
			.select({ id: enterpriseApplicationDocuments.id })
			.from(enterpriseApplicationDocuments)
			.where(
				and(
					eq(enterpriseApplicationDocuments.preparedFormId, resolved.preparedFormId),
					eq(enterpriseApplicationDocuments.documentType, input.documentType)
				)
			)
			.limit(1)

		const values = {
			preparedFormId: resolved.preparedFormId,
			documentType: input.documentType,
			fileName: input.fileName.trim(),
			mimeType: "application/pdf",
			sizeBytes: content.byteLength,
			contentBase64: content.toString("base64"),
			expiresAt: null,
		}
		if (existing) {
			await db
				.update(enterpriseApplicationDocuments)
				.set(values)
				.where(eq(enterpriseApplicationDocuments.id, existing.id))
		} else {
			await db.insert(enterpriseApplicationDocuments).values({ applicationId: null, ...values })
		}

		return {
			documentType: input.documentType,
			fileName: values.fileName,
			mimeType: "application/pdf" as const,
			sizeBytes: values.sizeBytes,
		}
	}

	private async toManagementForm(
		form: typeof salesPreparedEnterpriseForms.$inferSelect,
		links?: LinkRow[]
	): Promise<PreparedEnterpriseFormManagement> {
		const rows =
			links ??
			(await db
				.select()
				.from(salesPreparedEnterpriseLinks)
				.where(eq(salesPreparedEnterpriseLinks.preparedFormId, form.id)))
		return {
			id: form.id,
			salesLeadId: form.salesLeadId,
			values: this.normalizeValues(form.valuesJson),
			editableFieldKeys: this.validateEditableKeys(form.editableFieldKeysJson),
			status: form.status,
			submittedApplicationId: form.submittedApplicationId,
			createdByUserId: form.createdByUserId,
			updatedByUserId: form.updatedByUserId,
			submittedAt: form.submittedAt,
			createdAt: form.createdAt,
			updatedAt: form.updatedAt,
			links: rows.map(row => this.toLink(row)),
		}
	}

	private async insertDraft(values: typeof salesPreparedEnterpriseForms.$inferInsert) {
		try {
			return await db.insert(salesPreparedEnterpriseForms).values(values).returning()
		} catch (error) {
			if (isPostgresUniqueViolation(error)) {
				throw new ConflictException("A prepared enterprise form already exists for this sales lead")
			}
			throw error
		}
	}

	private assertCanActivateLink(values: Record<string, unknown>): void {
		const normalized = this.normalizeValues(values)
		const signatoryFullName = normalized.signatoryFullName
		if (typeof signatoryFullName !== "string" || signatoryFullName.trim().length === 0) {
			throw new BadRequestException(
				"Authorized signatory full name is required before creating a customer link"
			)
		}
	}

	private toLink(link: LinkRow): PreparedEnterpriseFormLink {
		const status: PreparedEnterpriseFormLink["status"] = link.submittedAt
			? "submitted"
			: link.revokedAt
				? "revoked"
				: link.expiresAt.getTime() <= Date.now()
					? "expired"
					: "active"
		return {
			id: link.id,
			status,
			expiresAt: link.expiresAt,
			revokedAt: link.revokedAt,
			lastOpenedAt: link.lastOpenedAt,
			submittedAt: link.submittedAt,
			createdAt: link.createdAt,
			updatedAt: link.updatedAt,
			customerPath: "/enterprise/application/[token]",
		}
	}

	private async resolveActiveLink(token: string) {
		const [row] = await db
			.select({
				linkId: salesPreparedEnterpriseLinks.id,
				preparedFormId: salesPreparedEnterpriseLinks.preparedFormId,
				expiresAt: salesPreparedEnterpriseLinks.expiresAt,
				revokedAt: salesPreparedEnterpriseLinks.revokedAt,
				submittedAt: salesPreparedEnterpriseLinks.submittedAt,
				formStatus: salesPreparedEnterpriseForms.status,
				valuesJson: salesPreparedEnterpriseForms.valuesJson,
				editableFieldKeysJson: salesPreparedEnterpriseForms.editableFieldKeysJson,
			})
			.from(salesPreparedEnterpriseLinks)
			.innerJoin(
				salesPreparedEnterpriseForms,
				eq(salesPreparedEnterpriseLinks.preparedFormId, salesPreparedEnterpriseForms.id)
			)
			.where(eq(salesPreparedEnterpriseLinks.tokenHash, this.hashToken(token)))
			.limit(1)
		if (!row || row.revokedAt) throw new NotFoundException(INVALID_LINK_MESSAGE)
		if (row.submittedAt || row.formStatus === "submitted") {
			throw new GoneException("This prepared form link has already been submitted")
		}
		if (row.expiresAt.getTime() <= Date.now()) {
			throw new GoneException("This prepared form link has expired")
		}
		if (row.formStatus !== "sent") throw new NotFoundException(INVALID_LINK_MESSAGE)
		return row
	}

	private async documentAvailability(preparedFormId: string) {
		const documents = await db
			.select({
				documentType: enterpriseApplicationDocuments.documentType,
				fileName: enterpriseApplicationDocuments.fileName,
				mimeType: enterpriseApplicationDocuments.mimeType,
				sizeBytes: enterpriseApplicationDocuments.sizeBytes,
			})
			.from(enterpriseApplicationDocuments)
			.where(eq(enterpriseApplicationDocuments.preparedFormId, preparedFormId))

		const byType = new Map(documents.map(doc => [doc.documentType, doc]))
		return ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map(documentType => {
			const doc = byType.get(documentType)
			return {
				documentType,
				present: Boolean(doc),
				fileName: doc?.fileName ?? null,
				mimeType: doc?.mimeType ?? null,
				sizeBytes: doc?.sizeBytes ?? null,
			}
		})
	}

	private normalizeValues(values: Record<string, unknown>) {
		try {
			return PreparedEnterpriseFormValuesSchema.parse(normalizePreparedValues(values))
		} catch (error) {
			if (error instanceof EnterpriseFormFieldValidationError) {
				throw new BadRequestException(error.message)
			}
			throw error
		}
	}

	private validateEditableKeys(keys: readonly string[]): PreparedEditableFieldKeys {
		try {
			return EnterprisePreparedEditableFieldKeysSchema.parse(validateEditableFieldKeys(keys))
		} catch (error) {
			if (error instanceof EnterpriseFormFieldValidationError) {
				throw new BadRequestException(error.message)
			}
			throw error
		}
	}

	private decodePdf(fileBase64: string, declaredSize: number): Buffer {
		if (!/^[A-Za-z0-9+/]+={0,2}$/.test(fileBase64)) {
			throw new BadRequestException("Document content must be valid base64")
		}
		const content = Buffer.from(fileBase64, "base64")
		if (content.byteLength === 0 || content.byteLength > MAX_DOCUMENT_BYTES) {
			throw new BadRequestException("Each PDF must be between 1 byte and 8MB")
		}
		if (content.byteLength !== declaredSize) {
			throw new BadRequestException("Document size does not match uploaded content")
		}
		const head = content.subarray(0, PDF_HEADER.length).toString("latin1")
		const tail = content.subarray(Math.max(0, content.byteLength - 2048)).toString("latin1")
		if (head !== PDF_HEADER || !tail.includes(PDF_EOF_MARKER)) {
			throw new BadRequestException("Document content must be a valid PDF")
		}
		return content
	}

	private hashToken(token: string): string {
		return hashPreparedEnterpriseToken(token)
	}
}
