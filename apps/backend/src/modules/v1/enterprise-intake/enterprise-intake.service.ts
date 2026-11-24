import {
	BadRequestException,
	ForbiddenException,
	GoneException,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from "@nestjs/common"
import { randomUUID } from "node:crypto"
import { unlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ORPCError } from "@orpc/server"
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm"

import {
	DEFAULT_SIGNER_ADMISSION_MODE,
	type CreateEnterpriseIntakeToken,
	type EnterpriseIntakeResolve,
	type EnterpriseIntakeSubmit,
	type EnterpriseIntakeSubmitResult,
	type EnterpriseIntakeToken,
	type EnterpriseIntakeWorkflow,
	type IntakeFieldDefinition,
	type ListEnterpriseIntakeSubmissionsInput,
	type RegisterEnterpriseIntakeTemplate,
	type UpsertEnterpriseIntakeWorkflow,
} from "@repo/contracts"
import {
	clientProfiles,
	documentReviewRequests,
	enpProfiles,
	enterpriseIntakeSubmissions,
	enterpriseIntakeTokens,
	enterpriseIntakeWorkflows,
	fileObjects,
	legalTemplateFields,
	legalTemplateForms,
	legalTemplateUploads,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { publicAppUrl } from "@/config/env.config"
import { tenantSubOrgIds } from "@/modules/v1/admin/lib/tenant-admin-scope"
import { DocumentReviewRequestsService } from "@/modules/v1/document-review-requests/document-review-requests.service"
import { EventsService } from "@/modules/v1/events/events.service"
import { safeOriginalFileName } from "@/modules/v1/files/document-storage-key"
import { FilesService } from "@/modules/v1/files/files.service"
import { isDocxFile } from "@/modules/v1/legal-templates/docx-template-utils"
import { LegalTemplatesService } from "@/modules/v1/legal-templates/legal-templates.service"
import { assertUploadLocationVerified } from "@/modules/v1/sessions/lib/upload-location-guard"
import { loadFirmBranding } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { newEnterpriseIntakeToken } from "./lib/intake-token"
import { assertCertifiedEnpInSubOrg, resolveDesignatedEnp } from "./lib/resolve-enp"

type WorkflowRow = typeof enterpriseIntakeWorkflows.$inferSelect
type TokenRow = typeof enterpriseIntakeTokens.$inferSelect

function enpSessionContext(enpUserId: string): QlegalSessionContext {
	return {
		userId: enpUserId,
		sessionId: "enterprise-intake",
		role: "enp",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal" as const,
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
	}
}

function parseFieldsJson(raw: unknown): IntakeFieldDefinition[] {
	if (!Array.isArray(raw)) return []
	return raw as IntakeFieldDefinition[]
}

function parseDocumentTypeIds(raw: unknown): string[] {
	if (!Array.isArray(raw)) return []
	return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
}

@Injectable()
export class EnterpriseIntakeService {
	private readonly log = new Logger(EnterpriseIntakeService.name)

	constructor(
		private readonly legalTemplates: LegalTemplatesService,
		private readonly documentReview: DocumentReviewRequestsService,
		private readonly filesService: FilesService,
		private readonly events: EventsService
	) {}

	private requireTenantSubOrgId(ctx: QlegalSessionContext | null | undefined): string {
		if (!ctx?.userId) {
			throw new ForbiddenException("Authentication required")
		}
		const ids = tenantSubOrgIds(ctx)
		if (!ids || ids.length === 0) {
			throw new ForbiddenException("No sub-organization is assigned to this admin")
		}
		return ids[0]!
	}

	private assertTenantOrg(subOrgId: string, ctx: QlegalSessionContext | null | undefined): void {
		const scope = tenantSubOrgIds(ctx)
		if (scope && !scope.includes(subOrgId)) {
			throw new ForbiddenException("You can only manage intake for your own organization")
		}
	}

	private intakeUrl(token: string): string {
		return `${publicAppUrl()}/join/intake/${token}`
	}

	private async requireFirm(subOrgId: string) {
		const [org] = await db
			.select()
			.from(subOrgs)
			.where(and(eq(subOrgs.id, subOrgId), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (!org) throw new NotFoundException("Sub-organization not found")
		if (org.kind !== "firm") {
			throw new BadRequestException("Enterprise intake is only available for law firms")
		}
		return org
	}

	private async enpDisplayNames(userIds: string[]): Promise<Map<string, string>> {
		const names = new Map<string, string>()
		if (userIds.length === 0) return names
		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				userName: users.name,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(inArray(enpProfiles.userId, userIds))
		for (const row of rows) {
			const name = [row.firstName, row.lastName].filter(Boolean).join(" ").trim() || row.userName
			if (name) names.set(row.userId, name)
		}
		return names
	}

	private async shapeWorkflow(
		row: WorkflowRow,
		templateTitle: string,
		enpNames: Map<string, string>
	): Promise<EnterpriseIntakeWorkflow> {
		return {
			id: row.id,
			subOrgId: row.subOrgId,
			legalTemplateFormId: row.legalTemplateFormId ?? "",
			legalTemplateTitle: templateTitle,
			defaultEnpUserId: row.defaultEnpUserId,
			defaultEnpName: row.defaultEnpUserId ? (enpNames.get(row.defaultEnpUserId) ?? null) : null,
			enpAssignmentStrategy: row.enpAssignmentStrategy,
			fields: parseFieldsJson(row.fieldsJson),
			documentTitle: row.documentTitle,
			notarizationType: row.notarizationType as EnterpriseIntakeWorkflow["notarizationType"],
			enpDocumentTypeIds: parseDocumentTypeIds(row.enpDocumentTypeIdsJson),
			downstreamKind: row.downstreamKind,
			signerAdmissionMode: row.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
			isActive: row.isActive,
		}
	}

	private async shapeToken(
		row: TokenRow,
		enpNames: Map<string, string>
	): Promise<EnterpriseIntakeToken> {
		return {
			id: row.id,
			employeeLabel: row.employeeLabel,
			inviteUrl: this.intakeUrl(row.token),
			overrideEnpUserId: row.overrideEnpUserId,
			overrideEnpName: row.overrideEnpUserId ? (enpNames.get(row.overrideEnpUserId) ?? null) : null,
			revokedAt: row.revokedAt?.toISOString() ?? null,
			lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
			useCount: row.useCount,
			createdAt: row.createdAt.toISOString(),
		}
	}

	private async loadTemplateTitle(formId: string | null): Promise<string> {
		if (!formId) return "Document template"
		const [form] = await db
			.select({ name: legalTemplateForms.name })
			.from(legalTemplateForms)
			.where(and(eq(legalTemplateForms.id, formId), isNull(legalTemplateForms.deletedAt)))
			.limit(1)
		return form?.name ?? "Document template"
	}

	private async validateWorkflowInput(
		subOrgId: string,
		input: UpsertEnterpriseIntakeWorkflow
	): Promise<void> {
		if (input.enpAssignmentStrategy !== "designated") {
			throw new BadRequestException("Only designated ENP assignment is supported")
		}
		if (input.downstreamKind !== "document_review") {
			throw new BadRequestException("Only document review downstream is supported")
		}
		if (!input.defaultEnpUserId) {
			throw new BadRequestException("A designated ENP is required")
		}

		await assertCertifiedEnpInSubOrg(input.defaultEnpUserId, subOrgId)

		const [form] = await db
			.select({ id: legalTemplateForms.id, enpUserId: legalTemplateForms.enpUserId })
			.from(legalTemplateForms)
			.where(
				and(
					eq(legalTemplateForms.id, input.legalTemplateFormId),
					isNull(legalTemplateForms.deletedAt),
					eq(legalTemplateForms.status, "active")
				)
			)
			.limit(1)
		if (!form) {
			throw new BadRequestException("Legal template form not found")
		}
		if (form.enpUserId !== input.defaultEnpUserId) {
			throw new BadRequestException("Legal template must belong to the designated ENP")
		}

		const templateFields = await db
			.select({ key: legalTemplateFields.key })
			.from(legalTemplateFields)
			.where(
				and(
					eq(legalTemplateFields.formId, input.legalTemplateFormId),
					eq(legalTemplateFields.enpUserId, input.defaultEnpUserId),
					isNull(legalTemplateFields.deletedAt)
				)
			)
		const allowedKeys = new Set(templateFields.map(field => field.key))
		for (const field of input.fields) {
			if (!allowedKeys.has(field.key)) {
				throw new BadRequestException(`Field key "${field.key}" is not in the template`)
			}
			if (field.type === "select" && (!field.options || field.options.length === 0)) {
				throw new BadRequestException(`Select field "${field.key}" requires options`)
			}
		}
	}

	async getWorkflow(
		ctx: QlegalSessionContext | null | undefined
	): Promise<EnterpriseIntakeWorkflow | null> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await this.requireFirm(subOrgId)
		const [row] = await db
			.select()
			.from(enterpriseIntakeWorkflows)
			.where(eq(enterpriseIntakeWorkflows.subOrgId, subOrgId))
			.limit(1)
		if (!row) return null
		const [templateTitle, enpNames] = await Promise.all([
			this.loadTemplateTitle(row.legalTemplateFormId),
			this.enpDisplayNames(row.defaultEnpUserId ? [row.defaultEnpUserId] : []),
		])
		return this.shapeWorkflow(row, templateTitle, enpNames)
	}

	async upsertWorkflow(
		input: UpsertEnterpriseIntakeWorkflow,
		ctx: QlegalSessionContext | null | undefined
	): Promise<EnterpriseIntakeWorkflow> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		this.assertTenantOrg(subOrgId, ctx)
		await this.requireFirm(subOrgId)
		await this.validateWorkflowInput(subOrgId, input)

		const now = new Date()
		const [existing] = await db
			.select({ id: enterpriseIntakeWorkflows.id })
			.from(enterpriseIntakeWorkflows)
			.where(eq(enterpriseIntakeWorkflows.subOrgId, subOrgId))
			.limit(1)

		const values = {
			subOrgId,
			legalTemplateFormId: input.legalTemplateFormId,
			defaultEnpUserId: input.defaultEnpUserId,
			enpAssignmentStrategy: input.enpAssignmentStrategy,
			fieldsJson: input.fields,
			documentTitle: input.documentTitle.trim(),
			notarizationType: input.notarizationType,
			enpDocumentTypeIdsJson: input.enpDocumentTypeIds,
			downstreamKind: input.downstreamKind,
			signerAdmissionMode: input.signerAdmissionMode ?? DEFAULT_SIGNER_ADMISSION_MODE,
			isActive: input.isActive,
			updatedAt: now,
		}

		const [row] = existing
			? await db
					.update(enterpriseIntakeWorkflows)
					.set(values)
					.where(eq(enterpriseIntakeWorkflows.id, existing.id))
					.returning()
			: await db.insert(enterpriseIntakeWorkflows).values(values).returning()

		if (!row) throw new BadRequestException("Failed to save workflow")
		const [templateTitle, enpNames] = await Promise.all([
			this.loadTemplateTitle(row.legalTemplateFormId),
			this.enpDisplayNames(row.defaultEnpUserId ? [row.defaultEnpUserId] : []),
		])
		return this.shapeWorkflow(row, templateTitle, enpNames)
	}

	async listTokens(
		input: { includeRevoked?: boolean },
		ctx: QlegalSessionContext | null | undefined
	): Promise<{ items: EnterpriseIntakeToken[] }> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await this.requireFirm(subOrgId)
		const rows = await db
			.select()
			.from(enterpriseIntakeTokens)
			.where(
				input.includeRevoked
					? eq(enterpriseIntakeTokens.subOrgId, subOrgId)
					: and(
							eq(enterpriseIntakeTokens.subOrgId, subOrgId),
							isNull(enterpriseIntakeTokens.revokedAt)
						)
			)
			.orderBy(desc(enterpriseIntakeTokens.createdAt))
		const enpIds = rows.map(row => row.overrideEnpUserId).filter((id): id is string => Boolean(id))
		const enpNames = await this.enpDisplayNames(enpIds)
		return { items: await Promise.all(rows.map(row => this.shapeToken(row, enpNames))) }
	}

	async createToken(
		input: CreateEnterpriseIntakeToken,
		ctx: QlegalSessionContext | null | undefined
	): Promise<EnterpriseIntakeToken> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		if (!ctx?.userId) throw new ForbiddenException("Authentication required")
		await this.requireFirm(subOrgId)

		const [workflow] = await db
			.select()
			.from(enterpriseIntakeWorkflows)
			.where(
				and(
					eq(enterpriseIntakeWorkflows.subOrgId, subOrgId),
					eq(enterpriseIntakeWorkflows.isActive, true)
				)
			)
			.limit(1)
		if (!workflow) {
			throw new BadRequestException(
				"Configure an active intake workflow before generating QR codes"
			)
		}

		const overrideEnpUserId = input.overrideEnpUserId?.trim() || null
		if (overrideEnpUserId) {
			await assertCertifiedEnpInSubOrg(overrideEnpUserId, subOrgId)
		}

		const token = newEnterpriseIntakeToken()
		const now = new Date()
		const [row] = await db
			.insert(enterpriseIntakeTokens)
			.values({
				subOrgId,
				workflowId: workflow.id,
				token,
				employeeLabel: input.employeeLabel.trim(),
				overrideEnpUserId,
				createdByUserId: ctx.userId,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new BadRequestException("Failed to create intake token")

		const enpNames = await this.enpDisplayNames(overrideEnpUserId ? [overrideEnpUserId] : [])
		return this.shapeToken(row, enpNames)
	}

	async revokeToken(
		id: string,
		ctx: QlegalSessionContext | null | undefined
	): Promise<{ ok: true }> {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		const [row] = await db
			.select()
			.from(enterpriseIntakeTokens)
			.where(and(eq(enterpriseIntakeTokens.id, id), eq(enterpriseIntakeTokens.subOrgId, subOrgId)))
			.limit(1)
		if (!row) throw new NotFoundException("Intake token not found")
		if (!row.revokedAt) {
			await db
				.update(enterpriseIntakeTokens)
				.set({ revokedAt: new Date(), updatedAt: new Date() })
				.where(eq(enterpriseIntakeTokens.id, row.id))
		}
		return { ok: true as const }
	}

	async listSubOrgEnps(ctx: QlegalSessionContext | null | undefined) {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await this.requireFirm(subOrgId)
		const rows = await db
			.select({
				userId: enpProfiles.userId,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				userName: users.name,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(
				and(
					eq(enpProfiles.subOrgId, subOrgId),
					eq(enpProfiles.certificateStatus, "certified"),
					isNull(users.deletedAt)
				)
			)
			.orderBy(enpProfiles.lastName, enpProfiles.firstName)
		return {
			items: rows.map(row => ({
				userId: row.userId,
				name:
					[row.firstName, row.lastName].filter(Boolean).join(" ").trim() ||
					row.userName ||
					row.email,
				email: row.email,
			})),
		}
	}

	async listEnpTemplates(
		input: { enpUserId: string },
		ctx: QlegalSessionContext | null | undefined
	) {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await this.requireFirm(subOrgId)
		await assertCertifiedEnpInSubOrg(input.enpUserId, subOrgId)

		const rows = await db
			.select({
				id: legalTemplateForms.id,
				title: legalTemplateForms.name,
				detectedPlaceholderKeys: legalTemplateUploads.detectedPlaceholderKeys,
			})
			.from(legalTemplateForms)
			.innerJoin(legalTemplateUploads, eq(legalTemplateUploads.formId, legalTemplateForms.id))
			.innerJoin(fileObjects, eq(fileObjects.id, legalTemplateUploads.fileObjectId))
			.where(
				and(
					eq(legalTemplateForms.enpUserId, input.enpUserId),
					eq(legalTemplateForms.status, "active"),
					eq(legalTemplateUploads.isActive, true),
					eq(legalTemplateUploads.templateFormat, "docx"),
					eq(legalTemplateUploads.validationStatus, "valid"),
					isNull(legalTemplateForms.deletedAt),
					isNull(legalTemplateUploads.deletedAt),
					isNull(fileObjects.deletedAt)
				)
			)
			.orderBy(legalTemplateForms.name)

		return {
			items: rows.map(row => ({
				id: row.id,
				title: row.title,
				fieldKeys: Array.isArray(row.detectedPlaceholderKeys)
					? row.detectedPlaceholderKeys.filter((key): key is string => typeof key === "string")
					: [],
			})),
		}
	}

	async registerTemplate(
		input: RegisterEnterpriseIntakeTemplate,
		ctx: QlegalSessionContext | null | undefined
	) {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		if (!ctx?.userId) throw new ForbiddenException("Authentication required")
		await this.requireFirm(subOrgId)
		await assertCertifiedEnpInSubOrg(input.enpUserId, subOrgId)

		if (!isDocxFile(input.contentType, input.fileName)) {
			throw new BadRequestException(
				"Enterprise intake requires a DOCX template with {{placeholders}}. PDF files cannot be auto-filled."
			)
		}

		return this.legalTemplates.provisionIntakeTemplateForFirmAdmin({
			adminUserId: ctx.userId,
			subOrgId,
			enpUserId: input.enpUserId,
			title: input.title,
			description: input.description,
			fileObjectId: input.fileObjectId,
			originalFileName: input.fileName,
		})
	}

	async listSubmissions(
		input: ListEnterpriseIntakeSubmissionsInput,
		ctx: QlegalSessionContext | null | undefined
	) {
		const subOrgId = this.requireTenantSubOrgId(ctx)
		await this.requireFirm(subOrgId)
		const limit = input.limit ?? 50
		const offset = input.offset ?? 0
		const whereClause = eq(enterpriseIntakeSubmissions.subOrgId, subOrgId)
		const [totalRow] = await db
			.select({ value: count() })
			.from(enterpriseIntakeSubmissions)
			.where(whereClause)
		const rows = await db
			.select({
				submission: enterpriseIntakeSubmissions,
				clientEmail: users.email,
				clientFirstName: clientProfiles.firstName,
				clientLastName: clientProfiles.lastName,
				clientUserName: users.name,
			})
			.from(enterpriseIntakeSubmissions)
			.innerJoin(users, eq(enterpriseIntakeSubmissions.clientUserId, users.id))
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(whereClause)
			.orderBy(desc(enterpriseIntakeSubmissions.createdAt))
			.limit(limit)
			.offset(offset)
		const enpIds = rows
			.map(row => row.submission.assignedEnpUserId)
			.filter((id): id is string => Boolean(id))
		const enpNames = await this.enpDisplayNames(enpIds)
		return {
			total: Number(totalRow?.value ?? 0),
			items: rows.map(row => ({
				id: row.submission.id,
				employeeLabel: row.submission.employeeLabel,
				clientName:
					[row.clientFirstName, row.clientLastName].filter(Boolean).join(" ").trim() ||
					row.clientUserName ||
					row.clientEmail,
				clientEmail: row.clientEmail,
				assignedEnpName: row.submission.assignedEnpUserId
					? (enpNames.get(row.submission.assignedEnpUserId) ?? null)
					: null,
				status: row.submission.status,
				documentReviewRequestId: row.submission.documentReviewRequestId,
				createdAt: row.submission.createdAt.toISOString(),
			})),
		}
	}

	private async resolveActiveToken(
		token: string
	): Promise<{ tokenRow: TokenRow; workflow: WorkflowRow }> {
		const trimmed = token.trim()
		const [tokenRow] = await db
			.select()
			.from(enterpriseIntakeTokens)
			.where(eq(enterpriseIntakeTokens.token, trimmed))
			.limit(1)
		if (!tokenRow) throw new NotFoundException("This intake link is invalid")
		if (tokenRow.revokedAt) throw new GoneException("This intake link is no longer active")
		const [workflow] = await db
			.select()
			.from(enterpriseIntakeWorkflows)
			.where(eq(enterpriseIntakeWorkflows.id, tokenRow.workflowId))
			.limit(1)
		if (!workflow || !workflow.isActive) {
			throw new ServiceUnavailableException("Enterprise intake is temporarily unavailable")
		}
		return { tokenRow, workflow }
	}

	async resolve(token: string): Promise<EnterpriseIntakeResolve> {
		const { tokenRow, workflow } = await this.resolveActiveToken(token)
		const branding = await loadFirmBranding(tokenRow.subOrgId)
		return {
			token: tokenRow.token,
			orgName: branding?.name ?? "Organization",
			photoUrl: branding?.logoUrl ?? null,
			primaryColor: branding?.primaryColor ?? null,
			employeeLabel: tokenRow.employeeLabel,
			documentTitle: workflow.documentTitle,
			fields: parseFieldsJson(workflow.fieldsJson),
			requiresAuth: true as const,
		}
	}

	private async loadClientPrefill(
		userId: string
	): Promise<{ clientName: string; clientEmail: string }> {
		const [row] = await db
			.select({
				email: users.email,
				userName: users.name,
				firstName: clientProfiles.firstName,
				lastName: clientProfiles.lastName,
			})
			.from(users)
			.leftJoin(clientProfiles, eq(clientProfiles.userId, users.id))
			.where(eq(users.id, userId))
			.limit(1)
		const clientName =
			[row?.firstName, row?.lastName].filter(Boolean).join(" ").trim() ||
			row?.userName?.trim() ||
			row?.email?.trim() ||
			""
		return {
			clientName,
			clientEmail: row?.email?.trim() ?? "",
		}
	}

	private applyPrefills(
		fields: IntakeFieldDefinition[],
		values: Record<string, unknown>,
		ctx: {
			subOrgName: string
			employeeLabel: string
			clientName: string
			clientEmail: string
		}
	): Record<string, unknown> {
		const merged = { ...values }
		for (const field of fields) {
			if (field.prefillFrom === "sub_org_name") merged[field.key] = ctx.subOrgName
			if (field.prefillFrom === "employee_label") merged[field.key] = ctx.employeeLabel
			if (field.prefillFrom === "today") merged[field.key] = new Date().toISOString().slice(0, 10)
			if (field.prefillFrom === "client_name") merged[field.key] = ctx.clientName
			if (field.prefillFrom === "client_email") merged[field.key] = ctx.clientEmail
		}
		return merged
	}

	private validateFormValues(
		fields: IntakeFieldDefinition[],
		values: Record<string, unknown>
	): Record<string, unknown> {
		const allowedKeys = new Set(fields.map(field => field.key))
		const normalized: Record<string, unknown> = {}
		for (const [key, value] of Object.entries(values)) {
			if (!allowedKeys.has(key)) continue
			normalized[key] = value
		}
		for (const field of fields) {
			if (field.prefillFrom) continue
			const value = normalized[field.key]
			const empty =
				value === undefined ||
				value === null ||
				(typeof value === "string" && value.trim().length === 0)
			if (field.required && empty) {
				throw new BadRequestException(`Missing required field: ${field.label}`)
			}
		}
		return normalized
	}

	private async uploadRenderedDocument(args: {
		clientUserId: string
		enpUserId: string
		buffer: Buffer
		mimeType: string
		fileName: string
	}): Promise<string> {
		const extensionMatch = args.fileName.match(/(\.[^./\\]+)$/)
		const extension = extensionMatch?.[1] ?? (args.mimeType.includes("pdf") ? ".pdf" : ".docx")
		const tmpPath = join(tmpdir(), `intake-${randomUUID()}${extension}`)
		try {
			await writeFile(tmpPath, args.buffer)
			const file = {
				path: tmpPath,
				mimetype: args.mimeType,
				size: args.buffer.length,
				originalname: safeOriginalFileName(
					extensionMatch ? args.fileName : `${args.fileName}${extension}`
				),
			} as Express.Multer.File
			const { fileObjectId } = await this.filesService.uploadAppointmentAttachmentForNotary({
				notaryUserId: args.enpUserId,
				userId: args.clientUserId,
				file,
			})
			return fileObjectId
		} finally {
			try {
				await unlink(tmpPath)
			} catch {
				/* temp cleanup */
			}
		}
	}

	private async renderIntakeDocument(args: {
		formId: string
		values: Record<string, string>
		enpUserId: string
	}): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
		const ctx = enpSessionContext(args.enpUserId)
		// Always request PDF. DocumentConversionService falls back to mammoth+pdf-lib
		// (same approach as browser meeting uploads) when LibreOffice is unavailable.
		return this.legalTemplates.prepareRenderedDocument(
			{
				formId: args.formId,
				format: "pdf",
				values: args.values,
			},
			ctx
		)
	}

	/**
	 * Reuse only while the linked document review is still open.
	 * After approve / reject / cancel / notarization, reset the row so the same QR
	 * can onboard again (unique on client+token keeps one row per QR).
	 */
	private async findReusableInProgressSubmission(args: {
		clientUserId: string
		tokenId: string
	}): Promise<typeof enterpriseIntakeSubmissions.$inferSelect | null> {
		const [latest] = await db
			.select()
			.from(enterpriseIntakeSubmissions)
			.where(
				and(
					eq(enterpriseIntakeSubmissions.clientUserId, args.clientUserId),
					eq(enterpriseIntakeSubmissions.tokenId, args.tokenId)
				)
			)
			.orderBy(desc(enterpriseIntakeSubmissions.createdAt))
			.limit(1)

		if (!latest) return null
		if (latest.status === "failed" || latest.status === "completed") {
			await this.resetSubmissionForFreshCycle(latest.id)
			return null
		}
		if (!latest.documentReviewRequestId) {
			// Incomplete pipeline (submitted / document_ready) — resume same row.
			return latest
		}
		if (latest.status !== "assigned") return null

		const [review] = await db
			.select({ status: documentReviewRequests.status })
			.from(documentReviewRequests)
			.where(eq(documentReviewRequests.id, latest.documentReviewRequestId))
			.limit(1)

		const openStatuses = new Set(["open", "pending", "quote_sent"])
		if (review && openStatuses.has(review.status)) {
			return latest
		}

		// Prior case finished (approved / rejected / declined / cancelled / missing).
		await this.resetSubmissionForFreshCycle(latest.id)
		return null
	}

	private async resetSubmissionForFreshCycle(submissionId: string): Promise<void> {
		await db
			.update(enterpriseIntakeSubmissions)
			.set({
				formValuesJson: {},
				renderedFileObjectId: null,
				documentReviewRequestId: null,
				appointmentId: null,
				assignedEnpUserId: null,
				status: "submitted",
				errorMessage: null,
				updatedAt: new Date(),
			})
			.where(eq(enterpriseIntakeSubmissions.id, submissionId))
	}

	async submit(
		input: EnterpriseIntakeSubmit,
		ctx: QlegalSessionContext | null | undefined
	): Promise<EnterpriseIntakeSubmitResult> {
		if (!ctx?.userId) {
			throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		}

		const { tokenRow, workflow } = await this.resolveActiveToken(input.token)
		const fields = parseFieldsJson(workflow.fieldsJson)

		const existingSubmission = await this.findReusableInProgressSubmission({
			clientUserId: ctx.userId,
			tokenId: tokenRow.id,
		})

		if (existingSubmission?.documentReviewRequestId && existingSubmission.status === "assigned") {
			const org = await loadFirmBranding(tokenRow.subOrgId)
			const enpNames = await this.enpDisplayNames(
				existingSubmission.assignedEnpUserId ? [existingSubmission.assignedEnpUserId] : []
			)
			return {
				submissionId: existingSubmission.id,
				orgName: org?.name ?? "Organization",
				assignedEnpName:
					enpNames.get(existingSubmission.assignedEnpUserId ?? "") ?? "Assigned notary",
				documentReviewRequestId: existingSubmission.documentReviewRequestId,
				status: "assigned" as const,
				nextUrl: "/book-appointments?tab=uploads",
			}
		}

		// Pre-flight upload location enforcement (flag-controlled, notarization only) before any
		// write, token-use increment, template render or file upload, so a rejection leaves no
		// `failed` submission row and no wasted work. The reuse early return above is exempt:
		// it creates nothing. No bypass is passed, so intake is checked as the end-client
		// (`ctx.userId`); `create` runs the same guard again.
		await assertUploadLocationVerified({
			userId: ctx.userId,
			appointmentPurpose: "notarization",
			caller: "enterprise_intake",
		})

		const assignedEnpUserId = await resolveDesignatedEnp({
			subOrgId: tokenRow.subOrgId,
			strategy: workflow.enpAssignmentStrategy,
			defaultEnpUserId: workflow.defaultEnpUserId,
			tokenOverrideEnpUserId: tokenRow.overrideEnpUserId,
		})

		const branding = await loadFirmBranding(tokenRow.subOrgId)
		const clientPrefill = await this.loadClientPrefill(ctx.userId)
		const mergedValues = this.applyPrefills(fields, input.formValues, {
			subOrgName: branding?.name ?? "Organization",
			employeeLabel: tokenRow.employeeLabel,
			clientName: clientPrefill.clientName,
			clientEmail: clientPrefill.clientEmail,
		})
		const formValues = this.validateFormValues(fields, mergedValues)

		const now = new Date()

		/** After a closed case we reset the row; re-load so we update instead of insert. */
		const [rowAfterReset] = await db
			.select()
			.from(enterpriseIntakeSubmissions)
			.where(
				and(
					eq(enterpriseIntakeSubmissions.clientUserId, ctx.userId),
					eq(enterpriseIntakeSubmissions.tokenId, tokenRow.id)
				)
			)
			.orderBy(desc(enterpriseIntakeSubmissions.createdAt))
			.limit(1)

		const resumeRow = existingSubmission ?? rowAfterReset ?? null
		let submissionId = resumeRow?.id

		if (submissionId) {
			await db
				.update(enterpriseIntakeSubmissions)
				.set({
					formValuesJson: formValues,
					assignedEnpUserId,
					renderedFileObjectId: null,
					documentReviewRequestId: null,
					appointmentId: null,
					status: "submitted",
					errorMessage: null,
					updatedAt: now,
				})
				.where(eq(enterpriseIntakeSubmissions.id, submissionId))
		} else {
			const [inserted] = await db
				.insert(enterpriseIntakeSubmissions)
				.values({
					tokenId: tokenRow.id,
					subOrgId: tokenRow.subOrgId,
					workflowId: workflow.id,
					clientUserId: ctx.userId,
					employeeLabel: tokenRow.employeeLabel,
					formValuesJson: formValues,
					assignedEnpUserId,
					status: "submitted",
					createdAt: now,
					updatedAt: now,
				})
				.returning({ id: enterpriseIntakeSubmissions.id })
			submissionId = inserted?.id
		}
		if (!submissionId) throw new BadRequestException("Failed to create submission")

		await db
			.update(enterpriseIntakeTokens)
			.set({
				useCount: sql`${enterpriseIntakeTokens.useCount} + 1`,
				lastUsedAt: now,
				updatedAt: now,
			})
			.where(eq(enterpriseIntakeTokens.id, tokenRow.id))

		/** Always re-render for a fresh cycle (cleared renderedFileObjectId above). */
		let renderedFileObjectId: string | null = null
		try {
			if (workflow.legalTemplateFormId) {
				const rendered = await this.renderIntakeDocument({
					formId: workflow.legalTemplateFormId,
					values: Object.fromEntries(
						Object.entries(formValues).flatMap(([key, value]) =>
							value === undefined || value === null ? [] : [[key, String(value)]]
						)
					),
					enpUserId: assignedEnpUserId,
				})
				renderedFileObjectId = await this.uploadRenderedDocument({
					clientUserId: ctx.userId,
					enpUserId: assignedEnpUserId,
					buffer: rendered.buffer,
					mimeType: rendered.mimeType,
					fileName: rendered.fileName,
				})
				await db
					.update(enterpriseIntakeSubmissions)
					.set({ renderedFileObjectId, status: "document_ready", updatedAt: new Date() })
					.where(eq(enterpriseIntakeSubmissions.id, submissionId))
			}
			if (!renderedFileObjectId) {
				throw new BadRequestException("Intake workflow is missing a legal template")
			}

			const review = await this.documentReview.create(ctx, {
				enpId: assignedEnpUserId,
				title: workflow.documentTitle,
				note: `Enterprise intake via ${tokenRow.employeeLabel}`,
				notarizationType: workflow.notarizationType as EnterpriseIntakeWorkflow["notarizationType"],
				sessionMode: "remote",
				hybridParticipants: [],
				appointmentPurpose: "notarization",
				documentTypeIds: parseDocumentTypeIds(workflow.enpDocumentTypeIdsJson),
				documents: [
					{
						fileObjectId: renderedFileObjectId,
						displayName: workflow.documentTitle,
						documentType: workflow.documentTitle,
					},
				],
				proposedSlots: [],
				signerAdmissionMode: "shared_room",
			})

			await db
				.update(enterpriseIntakeSubmissions)
				.set({
					assignedEnpUserId,
					documentReviewRequestId: review.id,
					status: "assigned",
					errorMessage: null,
					updatedAt: new Date(),
				})
				.where(eq(enterpriseIntakeSubmissions.id, submissionId))

			this.events.emitToUser(assignedEnpUserId, "enterprise-intake:assigned", {
				submissionId,
				clientId: ctx.userId,
			})

			const enpNames = await this.enpDisplayNames([assignedEnpUserId])
			return {
				submissionId,
				orgName: branding?.name ?? "Organization",
				assignedEnpName: enpNames.get(assignedEnpUserId) ?? "Assigned notary",
				documentReviewRequestId: review.id,
				status: "assigned" as const,
				nextUrl: "/book-appointments?tab=uploads",
			}
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err)
			this.log.warn(`Enterprise intake submit failed for ${submissionId}: ${message}`)
			await db
				.update(enterpriseIntakeSubmissions)
				.set({ status: "failed", errorMessage: message, updatedAt: new Date() })
				.where(eq(enterpriseIntakeSubmissions.id, submissionId))
			if (err instanceof BadRequestException || err instanceof ORPCError) throw err
			throw new BadRequestException(message)
		}
	}
}
