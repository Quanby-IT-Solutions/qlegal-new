import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	GoneException,
	Injectable,
	InternalServerErrorException,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomBytes } from "node:crypto"
import { inflateSync } from "node:zlib"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { PDFDocument } from "pdf-lib"
import { ZodError } from "zod"

import {
	CreateEnterpriseApplicationSchema,
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	EnterprisePreparedEditableFieldKeysSchema,
	PreparedEnterpriseFormValuesSchema,
	type CreateEnterpriseApplicationInput,
} from "@repo/contracts"
import {
	auditEvents,
	dmConversations,
	enterpriseApplicationDocuments,
	enterpriseApplications,
	salesLeads,
	salesPreparedEnterpriseForms,
	salesPreparedEnterpriseLinks,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import { enterprisePreparedFormLinkTtlMs, publicAppUrl } from "@/config/env.config"

import {
	EnterpriseFormFieldValidationError,
	missingLockedRequiredPreparedFields,
	normalizePreparedValues,
	validateEditableFieldKeys,
} from "./lib/enterprise-form-fields"

const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024
const MAX_SIGNATURE_BYTES = 512 * 1024
const INVALID_LINK_MESSAGE = "Prepared form link not found"
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_IHDR_LENGTH = 13
const CRC32_TABLE = createCrc32Table()

export function hashPreparedEnterpriseToken(token: string): string {
	return createHash("sha256").update(token).digest("hex")
}

type CreateDraftInput =
	| V1Inputs["enterprisePrefilledForms"]["createDraft"]
	| V1Inputs["enterprisePrefilledForms"]["createDraftForConversation"]
	| V1Inputs["enterprisePrefilledForms"]["createStandaloneDraft"]
type UpdateDraftInput = V1Inputs["enterprisePrefilledForms"]["updateDraft"]
type PublicDocumentUploadInput = V1Inputs["enterprisePrefilledForms"]["uploadDocument"]
type PublicSubmitInput = V1Inputs["enterprisePrefilledForms"]["submit"]
type PreparedEnterpriseFormManagement = NonNullable<
	V1Outputs["enterprisePrefilledForms"]["getBySalesLead"]
>
type PreparedEditableFieldKeys = PreparedEnterpriseFormManagement["editableFieldKeys"]
type PublicPreparedEnterpriseResolve = V1Outputs["enterprisePrefilledForms"]["resolve"]
type PublicPreparedEnterpriseDocumentUploadResult =
	V1Outputs["enterprisePrefilledForms"]["uploadDocument"]
type CreatePreparedEnterpriseLinkResult = V1Outputs["enterprisePrefilledForms"]["createLink"]

type PreparedFormAuditEventType =
	| "enterprise_prepared_form.draft_created"
	| "enterprise_prepared_form.draft_updated"
	| "enterprise_prepared_form.draft_deleted"
	| "enterprise_prepared_form.link_generated"
	| "enterprise_prepared_form.link_revoked"
	| "enterprise_prepared_form.link_resolved"
	| "enterprise_prepared_form.submit_rejected"
	| "enterprise_prepared_form.submit_completed"

class PreparedFormSubmitRejection extends Error {
	constructor(
		readonly cause: unknown,
		readonly audit: {
			preparedFormId: string
			linkId: string
			salesLeadId: number | null
		}
	) {
		super("Prepared form submission rejected")
	}
}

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

function createCrc32Table(): Uint32Array {
	const table = new Uint32Array(256)
	for (let i = 0; i < table.length; i += 1) {
		let value = i
		for (let bit = 0; bit < 8; bit += 1) {
			value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
		}
		table[i] = value >>> 0
	}
	return table
}

function crc32(content: Buffer): number {
	let crc = 0xffffffff
	for (const byte of content) {
		crc = CRC32_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
	}
	return (crc ^ 0xffffffff) >>> 0
}

@Injectable()
export class EnterprisePrefilledFormsService {
	private readonly logger = new Logger(EnterprisePrefilledFormsService.name)

	async getBySalesLead(salesLeadId: number): Promise<PreparedEnterpriseFormManagement | null> {
		const [form] = await db
			.select()
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.salesLeadId, salesLeadId))
			.limit(1)
		if (!form) return null
		return this.toManagementForm(form)
	}

	async getByConversation(
		conversationId: string,
		actorId: string
	): Promise<PreparedEnterpriseFormManagement | null> {
		await this.resolveAuthorizedConversation(conversationId, actorId)
		const [form] = await db
			.select()
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.conversationId, conversationId))
			.limit(1)
		if (!form) return null
		return this.toManagementForm(form)
	}

	async getById(id: string): Promise<PreparedEnterpriseFormManagement> {
		const [form] = await db
			.select()
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.id, id))
			.limit(1)
		if (!form) throw new NotFoundException("Prepared enterprise form not found")
		return this.toManagementForm(form)
	}

	async createDraft(
		input: CreateDraftInput,
		actorId: string
	): Promise<PreparedEnterpriseFormManagement> {
		const normalized = this.normalizeValues(input.values ?? {})
		const editableFieldKeys = this.validateEditableKeys(input.editableFieldKeys ?? [])

		const context =
			"conversationId" in input
				? await this.resolveConversationContext(input.conversationId, actorId)
				: "salesLeadId" in input
					? await this.resolveSalesLeadContext(Number(input.salesLeadId))
					: this.resolveStandaloneContext()

		const [form] = await this.insertDraft({
			salesLeadId: context.salesLeadId,
			conversationId: context.conversationId,
			customerUserId: context.customerUserId,
			valuesJson: normalized,
			editableFieldKeysJson: editableFieldKeys,
			createdByUserId: actorId,
			updatedByUserId: actorId,
		})
		if (!form) throw new InternalServerErrorException("Prepared enterprise form creation failed")
		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.draft_created",
			actorUserId: actorId,
			targetId: form.id,
			preparedFormId: form.id,
			salesLeadId: form.salesLeadId,
			conversationId: form.conversationId,
			status: form.status,
		})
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
		const [pendingLink] = await db
			.select({ id: salesPreparedEnterpriseLinks.id })
			.from(salesPreparedEnterpriseLinks)
			.where(
				and(
					eq(salesPreparedEnterpriseLinks.preparedFormId, input.id),
					isNull(salesPreparedEnterpriseLinks.revokedAt),
					isNull(salesPreparedEnterpriseLinks.submittedAt)
				)
			)
			.limit(1)
		if (pendingLink) {
			throw new ConflictException(
				"Revoke the active customer link before editing this prepared form"
			)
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
		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.draft_updated",
			actorUserId: actorId,
			targetId: form.id,
			preparedFormId: form.id,
			salesLeadId: form.salesLeadId,
			conversationId: form.conversationId,
			status: form.status,
		})
		return this.toManagementForm(form)
	}

	async deleteDraft(input: { id: string }, actorId: string): Promise<{ ok: true; id: string }> {
		const [existing] = await db
			.select({
				id: salesPreparedEnterpriseForms.id,
				status: salesPreparedEnterpriseForms.status,
				salesLeadId: salesPreparedEnterpriseForms.salesLeadId,
				conversationId: salesPreparedEnterpriseForms.conversationId,
			})
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.id, input.id))
			.limit(1)
		if (!existing) throw new NotFoundException("Prepared enterprise form not found")
		if (existing.status !== "draft") {
			throw new ConflictException("Only draft prepared enterprise forms can be deleted")
		}

		const [deleted] = await db
			.delete(salesPreparedEnterpriseForms)
			.where(
				and(
					eq(salesPreparedEnterpriseForms.id, input.id),
					eq(salesPreparedEnterpriseForms.status, "draft")
				)
			)
			.returning({ id: salesPreparedEnterpriseForms.id })
		if (!deleted) throw new ConflictException("Only draft prepared enterprise forms can be deleted")

		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.draft_deleted",
			actorUserId: actorId,
			targetId: deleted.id,
			preparedFormId: deleted.id,
			salesLeadId: existing.salesLeadId,
			conversationId: existing.conversationId,
			status: "draft",
		})
		return { ok: true, id: deleted.id }
	}

	async createLink(
		input: { id: string },
		actorId: string
	): Promise<CreatePreparedEnterpriseLinkResult> {
		const token = randomBytes(32).toString("base64url")
		const tokenHash = this.hashToken(token)
		const now = new Date()
		const expiresAt = new Date(now.getTime() + enterprisePreparedFormLinkTtlMs())

		const result = await db.transaction(async tx => {
			const [form] = await tx
				.select({
					id: salesPreparedEnterpriseForms.id,
					status: salesPreparedEnterpriseForms.status,
					valuesJson: salesPreparedEnterpriseForms.valuesJson,
					editableFieldKeysJson: salesPreparedEnterpriseForms.editableFieldKeysJson,
				})
				.from(salesPreparedEnterpriseForms)
				.where(eq(salesPreparedEnterpriseForms.id, input.id))
				.limit(1)
			if (!form) throw new NotFoundException("Prepared enterprise form not found")
			if (form.status === "submitted") {
				throw new ConflictException("Submitted prepared enterprise forms cannot receive a link")
			}
			this.assertCanActivateLink(form.valuesJson, form.editableFieldKeysJson)

			const linksToRevoke = await tx
				.select({
					id: salesPreparedEnterpriseLinks.id,
					preparedFormId: salesPreparedEnterpriseLinks.preparedFormId,
				})
				.from(salesPreparedEnterpriseLinks)
				.where(
					and(
						eq(salesPreparedEnterpriseLinks.preparedFormId, form.id),
						isNull(salesPreparedEnterpriseLinks.revokedAt),
						isNull(salesPreparedEnterpriseLinks.submittedAt)
					)
				)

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
			return { created, linksToRevoke }
		})

		for (const revokedLink of result.linksToRevoke) {
			await this.recordAuditEvent({
				eventType: "enterprise_prepared_form.link_revoked",
				actorUserId: actorId,
				targetId: revokedLink.id,
				preparedFormId: revokedLink.preparedFormId,
				linkId: revokedLink.id,
				status: "revoked",
				reason: "replacement_generated",
			})
		}
		const link = result.created
		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.link_generated",
			actorUserId: actorId,
			targetId: link.id,
			preparedFormId: link.preparedFormId,
			linkId: link.id,
			status: "active",
			expiresAt: link.expiresAt,
		})
		return {
			url: `${publicAppUrl().replace(/\/$/, "")}/enterprise/application/${token}`,
			link: this.toLink(link),
		}
	}

	async revokeLink(
		input: {
			id: string
			linkId: string
		},
		actorId: string
	): Promise<{ ok: true; link: PreparedEnterpriseFormLink }> {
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
		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.link_revoked",
			actorUserId: actorId,
			targetId: link.id,
			preparedFormId: link.preparedFormId,
			linkId: link.id,
			status: this.toLink(link).status,
		})
		return { ok: true, link: this.toLink(link) }
	}

	async resolve(token: string): Promise<PublicPreparedEnterpriseResolve> {
		const resolved = await this.resolveActiveLink(token)
		await db
			.update(salesPreparedEnterpriseLinks)
			.set({ lastOpenedAt: new Date(), updatedAt: new Date() })
			.where(eq(salesPreparedEnterpriseLinks.id, resolved.linkId))

		const documents = await this.documentAvailability(resolved.preparedFormId)
		await this.recordAuditEvent({
			eventType: "enterprise_prepared_form.link_resolved",
			targetId: resolved.linkId,
			preparedFormId: resolved.preparedFormId,
			linkId: resolved.linkId,
			status: "active",
		})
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
		return db.transaction(async tx => {
			const [resolved] = await tx
				.select({
					linkId: salesPreparedEnterpriseLinks.id,
					preparedFormId: salesPreparedEnterpriseLinks.preparedFormId,
					expiresAt: salesPreparedEnterpriseLinks.expiresAt,
					revokedAt: salesPreparedEnterpriseLinks.revokedAt,
					submittedAt: salesPreparedEnterpriseLinks.submittedAt,
					formStatus: salesPreparedEnterpriseForms.status,
					formSubmittedAt: salesPreparedEnterpriseForms.submittedAt,
				})
				.from(salesPreparedEnterpriseLinks)
				.innerJoin(
					salesPreparedEnterpriseForms,
					eq(salesPreparedEnterpriseLinks.preparedFormId, salesPreparedEnterpriseForms.id)
				)
				.where(eq(salesPreparedEnterpriseLinks.tokenHash, this.hashToken(input.token)))
				.for("update")
				.limit(1)

			this.assertSubmittableLink(resolved)
			const content = await this.decodePdf(input.fileBase64, input.sizeBytes)

			const [existing] = await tx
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
				const [updated] = await tx
					.update(enterpriseApplicationDocuments)
					.set(values)
					.where(
						and(
							eq(enterpriseApplicationDocuments.id, existing.id),
							eq(enterpriseApplicationDocuments.preparedFormId, resolved.preparedFormId),
							isNull(enterpriseApplicationDocuments.applicationId)
						)
					)
					.returning({ id: enterpriseApplicationDocuments.id })
				if (!updated) {
					throw new GoneException("This prepared form link has already been submitted")
				}
			} else {
				await tx.insert(enterpriseApplicationDocuments).values({ applicationId: null, ...values })
			}

			return {
				documentType: input.documentType,
				fileName: values.fileName,
				mimeType: "application/pdf" as const,
				sizeBytes: values.sizeBytes,
			}
		})
	}

	async submit(input: PublicSubmitInput): Promise<{
		status: "submitted"
	}> {
		try {
			const result = await db.transaction(async tx => {
				const [resolved] = await tx
					.select({
						linkId: salesPreparedEnterpriseLinks.id,
						preparedFormId: salesPreparedEnterpriseLinks.preparedFormId,
						expiresAt: salesPreparedEnterpriseLinks.expiresAt,
						revokedAt: salesPreparedEnterpriseLinks.revokedAt,
						submittedAt: salesPreparedEnterpriseLinks.submittedAt,
						formStatus: salesPreparedEnterpriseForms.status,
						formSubmittedAt: salesPreparedEnterpriseForms.submittedAt,
						salesLeadId: salesPreparedEnterpriseForms.salesLeadId,
						valuesJson: salesPreparedEnterpriseForms.valuesJson,
						editableFieldKeysJson: salesPreparedEnterpriseForms.editableFieldKeysJson,
					})
					.from(salesPreparedEnterpriseLinks)
					.innerJoin(
						salesPreparedEnterpriseForms,
						eq(salesPreparedEnterpriseLinks.preparedFormId, salesPreparedEnterpriseForms.id)
					)
					.where(eq(salesPreparedEnterpriseLinks.tokenHash, this.hashToken(input.token)))
					.for("update")
					.limit(1)

				if (!resolved) this.assertSubmittableLink(resolved)

				const rejectionAudit = {
					preparedFormId: resolved.preparedFormId,
					linkId: resolved.linkId,
					salesLeadId: resolved.salesLeadId,
				}
				try {
					this.assertSubmittableLink(resolved)
					const now = new Date()
					const documents = await tx
						.select({
							id: enterpriseApplicationDocuments.id,
							documentType: enterpriseApplicationDocuments.documentType,
							applicationId: enterpriseApplicationDocuments.applicationId,
							preparedFormId: enterpriseApplicationDocuments.preparedFormId,
							mimeType: enterpriseApplicationDocuments.mimeType,
							sizeBytes: enterpriseApplicationDocuments.sizeBytes,
							contentBase64: enterpriseApplicationDocuments.contentBase64,
							expiresAt: enterpriseApplicationDocuments.expiresAt,
						})
						.from(enterpriseApplicationDocuments)
						.where(eq(enterpriseApplicationDocuments.preparedFormId, resolved.preparedFormId))
					this.assertPreparedDocuments(documents, resolved.preparedFormId)
					const payload = this.buildSubmissionPayload({
						storedValues: resolved.valuesJson,
						editableFieldKeys: resolved.editableFieldKeysJson,
						formValues: input.formValues,
						documentStagingIds: Object.fromEntries(
							documents.map(document => [document.documentType, document.id])
						),
						signedAt: now,
					})

					const [application] = await tx
						.insert(enterpriseApplications)
						.values(this.toEnterpriseApplicationInsert(payload, resolved.salesLeadId, now))
						.returning({ id: enterpriseApplications.id })
					if (!application)
						throw new InternalServerErrorException("Enterprise application not created")

					await tx
						.update(enterpriseApplicationDocuments)
						.set({ applicationId: application.id, preparedFormId: null, expiresAt: null })
						.where(
							and(
								inArray(
									enterpriseApplicationDocuments.id,
									documents.map(document => document.id)
								),
								isNull(enterpriseApplicationDocuments.applicationId),
								eq(enterpriseApplicationDocuments.preparedFormId, resolved.preparedFormId)
							)
						)

					const [updatedForm] = await tx
						.update(salesPreparedEnterpriseForms)
						.set({
							status: "submitted",
							submittedApplicationId: application.id,
							submittedAt: now,
							updatedAt: now,
						})
						.where(
							and(
								eq(salesPreparedEnterpriseForms.id, resolved.preparedFormId),
								eq(salesPreparedEnterpriseForms.status, "sent"),
								isNull(salesPreparedEnterpriseForms.submittedAt)
							)
						)
						.returning({ id: salesPreparedEnterpriseForms.id })
					if (!updatedForm)
						throw new ConflictException("This prepared form link has already been submitted")

					const [updatedLink] = await tx
						.update(salesPreparedEnterpriseLinks)
						.set({ submittedAt: now, updatedAt: now })
						.where(
							and(
								eq(salesPreparedEnterpriseLinks.id, resolved.linkId),
								isNull(salesPreparedEnterpriseLinks.revokedAt),
								isNull(salesPreparedEnterpriseLinks.submittedAt)
							)
						)
						.returning({ id: salesPreparedEnterpriseLinks.id })
					if (!updatedLink)
						throw new ConflictException("This prepared form link has already been submitted")

					return {
						preparedFormId: resolved.preparedFormId,
						enterpriseApplicationId: application.id,
						salesLeadId: resolved.salesLeadId,
						status: "submitted" as const,
					}
				} catch (error) {
					throw new PreparedFormSubmitRejection(error, rejectionAudit)
				}
			})
			await this.recordAuditEvent({
				eventType: "enterprise_prepared_form.submit_completed",
				targetId: result.enterpriseApplicationId,
				preparedFormId: result.preparedFormId,
				applicationId: result.enterpriseApplicationId,
				salesLeadId: result.salesLeadId,
				status: result.status,
			})
			return { status: result.status }
		} catch (error) {
			const rejection =
				error instanceof PreparedFormSubmitRejection
					? { cause: error.cause, audit: error.audit }
					: { cause: error, audit: null }
			await this.recordAuditEvent({
				eventType: "enterprise_prepared_form.submit_rejected",
				targetId: rejection.audit?.linkId ?? null,
				preparedFormId: rejection.audit?.preparedFormId ?? null,
				linkId: rejection.audit?.linkId ?? null,
				salesLeadId: rejection.audit?.salesLeadId ?? null,
				status: "rejected",
				reason: this.auditReason(rejection.cause),
			})
			throw rejection.cause
		}
	}

	private async recordAuditEvent(args: {
		eventType: PreparedFormAuditEventType
		targetId: string | null
		actorUserId?: string | null
		preparedFormId?: string | null
		linkId?: string | null
		applicationId?: string | null
		salesLeadId?: number | null
		conversationId?: string | null
		status?: string | null
		reason?: string | null
		expiresAt?: Date | null
	}): Promise<void> {
		const payload = {
			preparedFormId: args.preparedFormId ?? null,
			linkId: args.linkId ?? null,
			applicationId: args.applicationId ?? null,
			salesLeadId: args.salesLeadId ?? null,
			conversationId: args.conversationId ?? null,
			status: args.status ?? null,
			reason: args.reason ?? null,
			expiresAt: args.expiresAt?.toISOString() ?? null,
		}
		this.logger.log(
			JSON.stringify({
				eventType: args.eventType,
				targetId: args.targetId,
				...payload,
			})
		)
		try {
			await db.insert(auditEvents).values({
				actorUserId: args.actorUserId ?? null,
				subOrgId: null,
				eventType: args.eventType,
				targetTable: "sales_prepared_enterprise_forms",
				targetId: args.targetId,
				payload,
			})
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			this.logger.warn(`Failed to audit prepared enterprise form event: ${message.slice(0, 200)}`)
		}
	}

	private auditReason(error: unknown): string {
		if (error instanceof BadRequestException) return "bad_request"
		if (error instanceof ConflictException) return "conflict"
		if (error instanceof GoneException) return "gone"
		if (error instanceof NotFoundException) return "not_found"
		return "internal_error"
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
			conversationId: form.conversationId,
			customerUserId: form.customerUserId,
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
				throw new ConflictException(
					"A prepared enterprise form already exists for this conversation or sales lead"
				)
			}
			throw error
		}
	}

	private async resolveSalesLeadContext(salesLeadId: number): Promise<{
		salesLeadId: number
		conversationId: null
		customerUserId: null
	}> {
		if (!Number.isInteger(salesLeadId) || salesLeadId <= 0) {
			throw new BadRequestException("Sales lead id is required")
		}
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
		if (existing) {
			throw new ConflictException("A prepared enterprise form already exists for this sales lead")
		}

		return { salesLeadId, conversationId: null, customerUserId: null }
	}

	private async resolveConversationContext(
		conversationId: string,
		actorId: string
	): Promise<{
		salesLeadId: null
		conversationId: string
		customerUserId: string
	}> {
		const conversation = await this.resolveAuthorizedConversation(conversationId, actorId)
		const [existing] = await db
			.select({ id: salesPreparedEnterpriseForms.id })
			.from(salesPreparedEnterpriseForms)
			.where(eq(salesPreparedEnterpriseForms.conversationId, conversationId))
			.limit(1)
		if (existing) {
			throw new ConflictException("A prepared enterprise form already exists for this conversation")
		}

		return {
			salesLeadId: null,
			conversationId,
			customerUserId:
				conversation.lowUserId === actorId ? conversation.highUserId : conversation.lowUserId,
		}
	}

	private resolveStandaloneContext(): {
		salesLeadId: null
		conversationId: null
		customerUserId: null
	} {
		return { salesLeadId: null, conversationId: null, customerUserId: null }
	}

	private async resolveAuthorizedConversation(
		conversationId: string,
		actorId: string
	): Promise<{
		id: string
		lowUserId: string
		highUserId: string
	}> {
		const [conversation] = await db
			.select({
				id: dmConversations.id,
				lowUserId: dmConversations.lowUserId,
				highUserId: dmConversations.highUserId,
			})
			.from(dmConversations)
			.where(eq(dmConversations.id, conversationId))
			.limit(1)
		if (!conversation) throw new NotFoundException("Conversation not found")
		if (conversation.lowUserId !== actorId && conversation.highUserId !== actorId) {
			throw new ForbiddenException("You are not a participant in this conversation")
		}
		return conversation
	}

	private assertCanActivateLink(
		values: Record<string, unknown>,
		editableFieldKeys: string[]
	): void {
		const normalized = this.normalizeValues(values)
		const editable = this.validateEditableKeys(editableFieldKeys)
		const missingLockedFields = missingLockedRequiredPreparedFields(normalized, editable)
		if (missingLockedFields.length > 0) {
			throw new BadRequestException(
				`Fill locked required prepared form fields before creating a customer link: ${missingLockedFields.join(", ")}`
			)
		}
	}

	private assertSubmittableLink(
		resolved:
			| {
					linkId: string
					preparedFormId: string
					expiresAt: Date
					revokedAt: Date | null
					submittedAt: Date | null
					formStatus: string
					formSubmittedAt: Date | null
			  }
			| undefined
	): asserts resolved is NonNullable<typeof resolved> {
		if (!resolved) {
			throw new NotFoundException(INVALID_LINK_MESSAGE)
		}
		if (resolved.submittedAt || resolved.formSubmittedAt) {
			throw new GoneException("This prepared form link has already been submitted")
		}
		if (resolved.revokedAt || resolved.formStatus !== "sent") {
			throw new NotFoundException(INVALID_LINK_MESSAGE)
		}
		if (resolved.expiresAt.getTime() <= Date.now()) {
			throw new GoneException("This prepared form link has expired")
		}
	}

	private buildSubmissionPayload(args: {
		storedValues: Record<string, unknown>
		editableFieldKeys: readonly string[]
		formValues: Record<string, unknown>
		documentStagingIds: Record<string, string>
		signedAt: Date
	}): CreateEnterpriseApplicationInput {
		if (
			typeof args.formValues !== "object" ||
			args.formValues === null ||
			Array.isArray(args.formValues)
		) {
			throw new BadRequestException("Invalid prepared form submission")
		}

		const { signatureDataUrl, acceptedTerms, ...submittedBusinessValues } = args.formValues
		const editableFieldKeys = this.validateEditableKeys(args.editableFieldKeys)
		for (const key of Object.keys(submittedBusinessValues)) {
			if (!editableFieldKeys.includes(key as (typeof editableFieldKeys)[number])) {
				throw new BadRequestException("Invalid prepared form submission")
			}
		}
		this.assertValidSignatureDataUrl(signatureDataUrl)

		const storedValues = this.normalizeValues(args.storedValues)
		const submittedValues = this.normalizeValues(submittedBusinessValues)
		const parsed = CreateEnterpriseApplicationSchema.safeParse({
			...storedValues,
			...submittedValues,
			signatureDataUrl,
			acceptedTerms,
			signatoryPrintedName: storedValues.signatoryFullName,
			designatedCorporateTitle:
				submittedValues.signatoryCorporateTitle ?? storedValues.signatoryCorporateTitle,
			signedAtDate: args.signedAt.toISOString().slice(0, 10),
			documentStagingIds: args.documentStagingIds,
		})
		if (!parsed.success) throw new BadRequestException("Invalid prepared form submission")
		return parsed.data
	}

	private assertValidSignatureDataUrl(value: unknown): asserts value is string {
		if (typeof value !== "string") {
			throw new BadRequestException("Invalid prepared form submission")
		}
		const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value)
		if (!match) {
			throw new BadRequestException("Invalid prepared form submission")
		}
		const base64 = match[1]
		if (!base64 || base64.length % 4 !== 0) {
			throw new BadRequestException("Invalid prepared form submission")
		}
		const content = Buffer.from(base64, "base64")
		if (
			content.byteLength === 0 ||
			content.byteLength > MAX_SIGNATURE_BYTES ||
			!this.isStrictPngImage(content)
		) {
			throw new BadRequestException("Invalid prepared form submission")
		}
	}

	private isStrictPngImage(content: Buffer): boolean {
		if (
			content.byteLength < PNG_SIGNATURE.length + 12 ||
			!content.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
		) {
			return false
		}

		let offset = PNG_SIGNATURE.length
		let seenIhdr = false
		let seenIdat = false
		let width = 0
		let height = 0
		let bitDepth = 0
		let colorType = 0
		let interlaceMethod = 0
		const idatChunks: Buffer[] = []
		while (offset < content.byteLength) {
			if (offset + 12 > content.byteLength) return false
			const chunkLength = content.readUInt32BE(offset)
			const typeStart = offset + 4
			const dataStart = offset + 8
			const dataEnd = dataStart + chunkLength
			const crcEnd = dataEnd + 4
			if (chunkLength > MAX_SIGNATURE_BYTES || crcEnd > content.byteLength) return false

			const chunkType = content.subarray(typeStart, dataStart).toString("ascii")
			const expectedCrc = content.readUInt32BE(dataEnd)
			const actualCrc = crc32(content.subarray(typeStart, dataEnd))
			if (actualCrc !== expectedCrc) return false

			if (!seenIhdr) {
				if (chunkType !== "IHDR" || chunkLength !== PNG_IHDR_LENGTH) return false
				width = content.readUInt32BE(dataStart)
				height = content.readUInt32BE(dataStart + 4)
				bitDepth = content[dataStart + 8] ?? 0
				colorType = content[dataStart + 9] ?? -1
				const compressionMethod = content[dataStart + 10] ?? -1
				const filterMethod = content[dataStart + 11] ?? -1
				interlaceMethod = content[dataStart + 12] ?? -1
				if (
					width < 1 ||
					height < 1 ||
					compressionMethod !== 0 ||
					filterMethod !== 0 ||
					interlaceMethod !== 0 ||
					this.pngBitsPerPixel(bitDepth, colorType) === null
				) {
					return false
				}
				seenIhdr = true
			} else if (chunkType === "IHDR") {
				return false
			}

			if (chunkType === "IDAT") {
				seenIdat = true
				idatChunks.push(content.subarray(dataStart, dataEnd))
			}
			if (chunkType === "IEND") {
				return (
					chunkLength === 0 &&
					seenIhdr &&
					seenIdat &&
					crcEnd === content.byteLength &&
					this.hasDecodablePngImageData({
						idatChunks,
						width,
						height,
						bitDepth,
						colorType,
						interlaceMethod,
					})
				)
			}
			offset = crcEnd
		}
		return false
	}

	private hasDecodablePngImageData(args: {
		idatChunks: Buffer[]
		width: number
		height: number
		bitDepth: number
		colorType: number
		interlaceMethod: number
	}): boolean {
		const bitsPerPixel = this.pngBitsPerPixel(args.bitDepth, args.colorType)
		if (bitsPerPixel === null) return false
		try {
			const inflated = inflateSync(Buffer.concat(args.idatChunks))
			const bytesPerRow = Math.ceil((args.width * bitsPerPixel) / 8)
			const rowLength = bytesPerRow + 1
			if (inflated.byteLength !== rowLength * args.height) return false
			for (let offset = 0; offset < inflated.byteLength; offset += rowLength) {
				const filterType = inflated[offset]
				if (filterType === undefined || filterType > 4) return false
			}
			return true
		} catch {
			return false
		}
	}

	private pngBitsPerPixel(bitDepth: number, colorType: number): number | null {
		const allowedBitDepthsByColorType: Record<number, readonly number[]> = {
			0: [1, 2, 4, 8, 16],
			2: [8, 16],
			3: [1, 2, 4, 8],
			4: [8, 16],
			6: [8, 16],
		}
		const samplesByColorType: Record<number, number> = {
			0: 1,
			2: 3,
			3: 1,
			4: 2,
			6: 4,
		}
		if (!allowedBitDepthsByColorType[colorType]?.includes(bitDepth)) return null
		return bitDepth * samplesByColorType[colorType]!
	}

	private assertPreparedDocuments(
		documents: Array<{
			id: string
			documentType: string
			applicationId: string | null
			preparedFormId: string | null
			mimeType: string
			sizeBytes: number
			contentBase64: string
			expiresAt: Date | null
		}>,
		preparedFormId: string
	): void {
		if (documents.length !== ENTERPRISE_APPLICATION_DOCUMENT_TYPES.length) {
			throw new BadRequestException("All required prepared-form documents must be attached")
		}
		const documentTypes = new Set(documents.map(document => document.documentType))
		if (
			documentTypes.size !== ENTERPRISE_APPLICATION_DOCUMENT_TYPES.length ||
			ENTERPRISE_APPLICATION_DOCUMENT_TYPES.some(type => !documentTypes.has(type)) ||
			documents.some(
				document =>
					document.applicationId !== null ||
					document.preparedFormId !== preparedFormId ||
					document.mimeType !== "application/pdf" ||
					document.sizeBytes <= 0 ||
					document.sizeBytes > MAX_DOCUMENT_BYTES ||
					document.contentBase64.length === 0 ||
					(document.expiresAt !== null && document.expiresAt.getTime() <= Date.now())
			)
		) {
			throw new BadRequestException("All required prepared-form documents must be valid")
		}
	}

	private toEnterpriseApplicationInsert(
		payload: CreateEnterpriseApplicationInput,
		salesLeadId: number | null,
		now: Date
	): typeof enterpriseApplications.$inferInsert {
		return {
			salesLeadId,
			registeredCorporateName: payload.registeredCorporateName.trim(),
			tradeDbaName: payload.tradeDbaName?.trim() || null,
			secDtiRegistrationNumber: payload.secDtiRegistrationNumber.trim(),
			tin: payload.tin.trim(),
			taxRegistrationType: payload.taxRegistrationType,
			registeredHeadOfficeAddress: payload.registeredHeadOfficeAddress.trim(),
			primaryCorporateWebsite: payload.primaryCorporateWebsite?.trim() || "",
			whitelistedEmailDomains: payload.whitelistedEmailDomains.trim(),
			signatoryFullName: payload.signatoryFullName.trim(),
			signatoryCorporateTitle: payload.signatoryCorporateTitle.trim(),
			signatoryEmail: payload.signatoryEmail.trim().toLowerCase(),
			signatoryPhone: payload.signatoryPhone.trim(),
			signatoryIdTypeAndNumber: payload.signatoryIdTypeAndNumber.trim(),
			adminFullName: payload.adminFullName.trim(),
			adminCorporateTitle: payload.adminCorporateTitle.trim(),
			adminEmail: payload.adminEmail.trim().toLowerCase(),
			adminPhone: payload.adminPhone.trim(),
			primaryObjective: payload.primaryObjective.trim(),
			estimatedMonthlyVolume: payload.estimatedMonthlyVolume.trim(),
			deploymentMethodsJson: payload.deploymentMethods,
			inHouseLegalTeamStatus: payload.inHouseLegalTeamStatus,
			trainingScheduleOption: payload.trainingScheduleOption,
			standardSlotTuesday: payload.standardSlotTuesday,
			standardSlotThursday: payload.standardSlotThursday,
			standardSlotSaturday: payload.standardSlotSaturday,
			customSchedule1: payload.customSchedule1?.trim() || null,
			customSchedule2: payload.customSchedule2?.trim() || null,
			customSchedule3: payload.customSchedule3?.trim() || null,
			approximateAttendees: payload.approximateAttendees.trim(),
			signatureDataUrl: payload.signatureDataUrl,
			signatoryPrintedName: payload.signatoryPrintedName.trim(),
			designatedCorporateTitle: payload.designatedCorporateTitle.trim(),
			signedAtDate: payload.signedAtDate.trim(),
			acceptedTermsAt: now,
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
			if (error instanceof ZodError) {
				throw new BadRequestException(error.issues.map(issue => issue.message).join(", "))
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
			if (error instanceof ZodError) {
				throw new BadRequestException(error.issues.map(issue => issue.message).join(", "))
			}
			throw error
		}
	}

	private async decodePdf(fileBase64: string, declaredSize: number): Promise<Buffer> {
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
		try {
			const pdf = await PDFDocument.load(content, { ignoreEncryption: true })
			if (pdf.getPageCount() < 1) {
				throw new Error("PDF has no pages")
			}
		} catch {
			throw new BadRequestException("Document content must be a valid PDF")
		}
		return content
	}

	private hashToken(token: string): string {
		return hashPreparedEnterpriseToken(token)
	}
}
