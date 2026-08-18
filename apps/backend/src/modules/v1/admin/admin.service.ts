import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
} from "@nestjs/common"
import { randomBytes, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { hashPassword } from "better-auth/crypto"
import {
	and,
	count,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNull,
	lte,
	notInArray,
	or,
	sql,
	type SQL,
} from "drizzle-orm"

import {
	CHATBOT_FEATURED_QUESTION_LIMIT,
	labelForCancelReasonCode,
	resolveCancelReasonCodeFromStored,
	type AdminApproveChatbotDocumentUploadInput,
	type AdminApproveChatbotOcrUploadInput,
	type AdminAssignableEnp,
	type AdminCancellationAnalytics,
	type AdminCancellationAnalyticsInput,
	type AdminChatbotDocumentExtractInput,
	type AdminChatbotOcrExtractInput,
	type AdminCreateChatbotKnowledgeItemInput,
	type AdminCreateSecretaryInput,
	type AdminCreateSecretaryResult,
	type AdminDoconchainSubOrg,
	type AdminListChatbotConversationsInput,
	type AdminListChatbotKnowledgeInput,
	type AdminListPartnerOrdersInput,
	type AdminListSalesLeadsInput,
	type AdminListTicketsInput,
	type AdminListTokenTransactionsInput,
	type AdminListTokenTransactionsResult,
	type AdminPartnerOrder,
	type AdminSalesLead,
	type AdminSecretary,
	type AdminSecretaryAssignment,
	type AdminSecretaryAssignmentInput,
	type AdminSetChatbotKnowledgeItemFeaturedInput,
	type AdminTicket,
	type AdminUpdateChatbotKnowledgeItemInput,
	type ChatbotConversationDetail,
	type ChatbotDocumentUpload,
	type ChatbotKnowledgeItem,
	type ChatbotOcrUpload,
} from "@repo/contracts"
import {
	accounts,
	appointments,
	auditEvents,
	chatbotConversations,
	chatbotDocumentUploads,
	chatbotKnowledgeItems,
	chatbotMessages,
	chatbotOcrUploads,
	clientProfiles,
	clientTokenLedger,
	doconchainSubOrgCredentials,
	doconchainSubOrgInvites,
	enpProfiles,
	hypervergeTransactions,
	partnerOrders,
	paymentIntents,
	registryActs,
	salesLeads,
	secretaryEnpAssignments,
	secretarySubOrgMemberships,
	subOrgAdminInvites,
	subOrgs,
	tickets,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { LmsSyncService } from "@/services/lms/lms-sync.service"
import { db } from "@/common/database/database.client"
import {
	decryptEnvelopeString,
	encryptEnvelopeString,
	isEnvelopeEncrypted,
	maskSecretLast4,
} from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { doconchainOrgEmailFallback, env, publicAppUrl } from "@/config/env.config"
import { deriveEnpCommissionRecordStatus } from "@/modules/v1/auth-profile/lib/derive-enp-commission-record-status"
import { normalizeScCommissionStatus } from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import {
	persistEnpScCommissionStatus,
	syncEnpScCommissionStatusFromSc,
} from "@/modules/v1/auth-profile/lib/sync-enp-sc-commission-status"
import {
	extractDocumentText,
	resolveDocumentSourceType,
} from "@/modules/v1/chatbot/document-text-extractor"
import { ChatbotKnowledgeIndexService } from "@/modules/v1/chatbot/knowledge-index.service"
import { ChatbotOpenAiClient } from "@/modules/v1/chatbot/openai.client"
import { DoconchainInviteService } from "@/modules/v1/doconchain-invite/doconchain-invite.service"
import { restoreUserById, softDeleteUserById } from "@/utils/user-soft-delete"

import { mapHypervergeTxnToAdminStatus } from "../onboarding/lib/map-hyperverge-admin-status"
import {
	PaymentRefundService,
	type RefundExecutionResult,
} from "../payments/payment-refund.service"
import { PaymentsService } from "../payments/payments.service"
import {
	newSubOrgAdminInviteToken,
	SUB_ORG_ADMIN_INVITE_TTL_MS,
} from "../sub-org-admin-invite/lib/invite-token"
import { WalletService } from "../wallet/wallet.service"
import { tenantSubOrgIds } from "./lib/tenant-admin-scope"

function readTxnMeta(raw: unknown): { documentType?: string; reason?: string | null } {
	if (!raw || typeof raw !== "object") return {}
	const o = raw as Record<string, unknown>
	const documentType = typeof o.documentType === "string" ? o.documentType : undefined
	const reason = typeof o.reason === "string" ? o.reason : null
	return { documentType, reason }
}

function slugify(name: string, id: string): string {
	const base = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 40)
	const suffix = id.replace(/[^a-z0-9]/gi, "").slice(0, 8)
	return base.length > 0 ? `${base}-${suffix}` : `org-${suffix}`
}

const terminalSc: Array<(typeof registryActs.$inferSelect)["scStatus"]> = ["synced", "rejected"]

type StoredDoconchainSubOrgCredential = typeof doconchainSubOrgCredentials.$inferSelect
type DoconchainSubOrgFromAdapter = Awaited<
	ReturnType<DoconchainAdapterService["fetchSubOrganizations"]>
>[number] & {
	clientId?: string | null
	clientKey?: string | null
	clientSecret?: string | null
}

function mapAdminScCommissionStatus(
	value: string | null | undefined
):
	| "active"
	| "inactive"
	| "cancelled"
	| "revoked"
	| "disqualified"
	| "suspended"
	| "unknown"
	| null {
	if (!value?.trim()) return null
	const normalized = normalizeScCommissionStatus(value)
	if (normalized === "canceled") return "cancelled"
	return normalized as ReturnType<typeof mapAdminScCommissionStatus>
}

function namesFromEmail(email: string): { firstName: string; lastName: string } {
	const local = email.split("@")[0]?.trim() || "Member"
	const parts = local.split(/[._+\-]+/).filter(Boolean)
	const firstName = (parts[0] || "Member").slice(0, 80)
	const lastName = (parts.slice(1).join(" ") || "Member").slice(0, 80)
	return { firstName, lastName }
}

function newSecretaryTemporaryPassword(): string {
	return `sec_${randomBytes(18).toString("base64url")}`
}

function isSecretaryAssignmentActivePairUniqueViolation(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const pgError = error as { code?: unknown; constraint?: unknown }
	return (
		pgError.code === "23505" && pgError.constraint === "secretary_enp_assignments_active_pair_uidx"
	)
}

@Injectable()
export class AdminService {
	private readonly log = new Logger(AdminService.name)

	constructor(
		private readonly payments: PaymentsService,
		private readonly paymentRefunds: PaymentRefundService,
		private readonly wallet: WalletService,
		private readonly dc: DoconchainAdapterService,
		private readonly chatbotKnowledgeIndex: ChatbotKnowledgeIndexService,
		private readonly chatbotOpenai: ChatbotOpenAiClient,
		private readonly lmsSync: LmsSyncService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter,
		private readonly doconchainInvites: DoconchainInviteService
	) {}

	private async insertAudit(
		actorUserId: string,
		eventType: string,
		targetTable: string | null,
		targetId: string | null,
		payload?: Record<string, unknown>
	) {
		await db.insert(auditEvents).values({
			actorUserId,
			subOrgId: null,
			eventType,
			targetTable,
			targetId,
			payload: payload ?? null,
		})
	}

	private toAdminSecretary(
		row: Pick<typeof users.$inferSelect, "id" | "name" | "email" | "deletedAt" | "createdAt">,
		assignments: AdminSecretaryAssignment[] = []
	): AdminSecretary {
		return {
			id: row.id,
			email: row.email,
			name: row.name,
			role: "secretary",
			isActive: row.deletedAt === null,
			activeAssignmentCount: assignments.filter(assignment => assignment.active).length,
			createdAt: row.createdAt.toISOString(),
			assignments,
		}
	}

	private toAdminSecretaryAssignment(
		row: typeof secretaryEnpAssignments.$inferSelect,
		enp: Pick<typeof users.$inferSelect, "name" | "email">
	): AdminSecretaryAssignment {
		return {
			id: row.id,
			secretaryUserId: row.secretaryUserId,
			enpUserId: row.enpUserId,
			enpName: enp.name,
			enpEmail: enp.email,
			active: row.deactivatedAt === null,
			createdAt: row.createdAt.toISOString(),
			deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
		}
	}

	private toAdminAssignableEnp(input: {
		user: Pick<typeof users.$inferSelect, "id" | "name" | "email">
		enp: Pick<typeof enpProfiles.$inferSelect, "certificateStatus" | "scCommissionStatus">
		subOrgName?: string | null
		assignedSecretaryIds?: string[]
	}): AdminAssignableEnp {
		return {
			id: input.user.id,
			email: input.user.email,
			name: input.user.name,
			certificateStatus:
				input.enp.certificateStatus === "certified" ? "active" : input.enp.certificateStatus,
			scCommissionStatus: mapAdminScCommissionStatus(input.enp.scCommissionStatus),
			subOrgName: input.subOrgName ?? null,
			assignedSecretaryIds: input.assignedSecretaryIds ?? [],
		}
	}

	private async getActiveSecretaryUser(secretaryUserId: string) {
		const [secretary] = await db
			.select()
			.from(users)
			.where(and(eq(users.id, secretaryUserId), isNull(users.deletedAt)))
			.limit(1)
		if (!secretary || secretary.platformRole !== "secretary") {
			throw new BadRequestException("Secretary user must be an active secretary account")
		}
		return secretary
	}

	private scopedSubOrgIds(ctx: QlegalSessionContext | null | undefined): string[] | null {
		const scope = tenantSubOrgIds(ctx)
		if (scope && scope.length === 0) {
			throw new ForbiddenException("Not allowed for this sub-organization")
		}
		return scope
	}

	private async assertSecretaryInTenant(secretaryUserId: string, subOrgIds: string[] | null) {
		if (!subOrgIds) return
		const [membership] = await db
			.select({ id: secretarySubOrgMemberships.id })
			.from(secretarySubOrgMemberships)
			.where(
				and(
					eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId),
					inArray(secretarySubOrgMemberships.subOrgId, subOrgIds)
				)
			)
			.limit(1)
		if (!membership) {
			throw new ForbiddenException("Secretary is not assigned to this sub-organization")
		}
	}

	private async assertEnpInTenant(enpUserId: string, subOrgIds: string[] | null) {
		if (!subOrgIds) return
		const [enp] = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(and(eq(enpProfiles.userId, enpUserId), inArray(enpProfiles.subOrgId, subOrgIds)))
			.limit(1)
		if (!enp) {
			throw new ForbiddenException("ENP is not assigned to this sub-organization")
		}
	}

	private async assertSecretaryOnlyInTenant(secretaryUserId: string, subOrgIds: string[] | null) {
		if (!subOrgIds) return
		const memberships = await db
			.select({ subOrgId: secretarySubOrgMemberships.subOrgId })
			.from(secretarySubOrgMemberships)
			.where(eq(secretarySubOrgMemberships.secretaryUserId, secretaryUserId))
		if (memberships.some(membership => !subOrgIds.includes(membership.subOrgId))) {
			throw new ForbiddenException("Secretary also belongs to another sub-organization")
		}
	}

	private async getAssignableEnpUser(enpUserId: string, subOrgIds: string[] | null = null) {
		const [row] = await db
			.select({ user: users, enp: enpProfiles })
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.where(
				and(
					eq(enpProfiles.userId, enpUserId),
					isNull(users.deletedAt),
					...(subOrgIds ? [inArray(enpProfiles.subOrgId, subOrgIds)] : []),
					or(
						eq(enpProfiles.certificateStatus, "certified"),
						eq(enpProfiles.scCommissionStatus, "active")
					)
				)
			)
			.limit(1)
		if (!row) {
			throw new BadRequestException(
				"ENP must be active and certified or have an active SC commission"
			)
		}
		return row
	}

	private async findActiveSecretaryAssignment(input: AdminSecretaryAssignmentInput) {
		const [existing] = await db
			.select()
			.from(secretaryEnpAssignments)
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, input.secretaryUserId),
					eq(secretaryEnpAssignments.enpUserId, input.enpUserId),
					isNull(secretaryEnpAssignments.deactivatedAt)
				)
			)
			.limit(1)
		return existing ?? null
	}

	private async userIdsInTenant(subOrgIds: string[]): Promise<string[]> {
		if (subOrgIds.length === 0) return []
		const [enpRows, clientRows, ownerRows] = await Promise.all([
			db
				.select({ userId: enpProfiles.userId })
				.from(enpProfiles)
				.where(inArray(enpProfiles.subOrgId, subOrgIds)),
			db
				.select({ userId: clientProfiles.userId })
				.from(clientProfiles)
				.where(inArray(clientProfiles.subOrgId, subOrgIds)),
			db.select({ ownerId: subOrgs.ownerId }).from(subOrgs).where(inArray(subOrgs.id, subOrgIds)),
		])
		return [
			...new Set([
				...enpRows.map(r => r.userId),
				...clientRows.map(r => r.userId),
				...ownerRows.map(r => r.ownerId),
			]),
		]
	}

	private async assertDoconchainUuidInTenant(
		subOrganizationUuid: string,
		ctx: QlegalSessionContext | null | undefined
	): Promise<void> {
		const scope = tenantSubOrgIds(ctx)
		if (!scope) return
		if (scope.length === 0) {
			throw new ForbiddenException("Not allowed for this sub-organization")
		}
		const [row] = await db
			.select({ id: doconchainSubOrgInvites.id })
			.from(doconchainSubOrgInvites)
			.where(
				and(
					eq(doconchainSubOrgInvites.subOrganizationUuid, subOrganizationUuid),
					inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope)
				)
			)
			.limit(1)
		if (!row) {
			throw new ForbiddenException("Not allowed for this sub-organization")
		}
	}

	private async assertDoconchainOrgIdInTenant(
		doconchainOrganizationId: string,
		ctx: QlegalSessionContext | null | undefined
	): Promise<void> {
		const scope = tenantSubOrgIds(ctx)
		if (!scope) return
		if (scope.length === 0) {
			throw new ForbiddenException("Not allowed for this sub-organization")
		}
		const [row] = await db
			.select({ id: doconchainSubOrgInvites.id })
			.from(doconchainSubOrgInvites)
			.where(
				and(
					or(
						eq(doconchainSubOrgInvites.doconchainOrganizationId, doconchainOrganizationId),
						eq(doconchainSubOrgInvites.subOrganizationUuid, doconchainOrganizationId)
					),
					inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope)
				)
			)
			.limit(1)
		if (!row) {
			throw new ForbiddenException("Not allowed for this sub-organization")
		}
	}

	private async sendSubOrgAdminInviteEmail(input: {
		email: string
		name: string
		orgName: string
		token: string
	}): Promise<void> {
		const inviteUrl = `${publicAppUrl()}/join/sub-org-admin/${input.token}`
		try {
			await this.email.sendTransactional(input.email, "sub_org_admin_invite", {
				name: input.name,
				orgName: input.orgName,
				inviteUrl,
			})
		} catch (err) {
			this.log.warn(
				`Failed to send sub-org admin invite to ${input.email}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
	}

	private storedDoconchainSecretMask(last4: string | null | undefined): string | null {
		const suffix = last4?.trim()
		return suffix ? `...${suffix.slice(-4)}` : null
	}

	private toAdminDoconchainSubOrg(
		org: DoconchainSubOrgFromAdapter,
		credential?: StoredDoconchainSubOrgCredential | null
	): AdminDoconchainSubOrg {
		const clientId =
			credential?.clientKey?.trim() || org.clientId?.trim() || org.clientKey?.trim() || null
		const clientSecretMasked =
			this.storedDoconchainSecretMask(credential?.clientSecretLast4) ??
			maskSecretLast4(org.clientSecret)
		const hasClientSecret = Boolean(
			credential?.clientSecretEncrypted?.trim() || org.clientSecret?.trim()
		)
		return {
			id: org.id,
			uuid: org.uuid,
			name: org.name,
			address: org.address,
			type: org.type,
			status: org.status,
			photoUrl: org.photoUrl,
			totalCredits: org.totalCredits,
			remainingCredits: org.remainingCredits,
			createdAt: org.createdAt,
			updatedAt: org.updatedAt,
			clientId,
			clientSecretMasked,
			hasClientSecret,
			hasCredentials: hasClientSecret,
		}
	}

	private async normalizeDoconchainCredential(
		row: StoredDoconchainSubOrgCredential
	): Promise<StoredDoconchainSubOrgCredential> {
		const storedSecret = row.clientSecretEncrypted?.trim()
		if (!storedSecret) return row
		try {
			if (isEnvelopeEncrypted(storedSecret)) {
				if (row.clientSecretLast4?.trim()) return row
				const decrypted = decryptEnvelopeString(storedSecret, env.DATA_ENCRYPTION_KEY)
				const last4 = decrypted.slice(-4)
				const now = new Date()
				await db
					.update(doconchainSubOrgCredentials)
					.set({ clientSecretLast4: last4, updatedAt: now })
					.where(eq(doconchainSubOrgCredentials.subOrganizationUuid, row.subOrganizationUuid))
				return { ...row, clientSecretLast4: last4, updatedAt: now }
			}

			const last4 = row.clientSecretLast4?.trim() || storedSecret.slice(-4)
			if (!env.DATA_ENCRYPTION_KEY?.trim()) {
				return { ...row, clientSecretLast4: last4 }
			}

			const encrypted = encryptEnvelopeString(storedSecret, env.DATA_ENCRYPTION_KEY)
			const now = new Date()
			await db
				.update(doconchainSubOrgCredentials)
				.set({
					clientSecretEncrypted: encrypted,
					clientSecretLast4: last4,
					updatedAt: now,
				})
				.where(eq(doconchainSubOrgCredentials.subOrganizationUuid, row.subOrganizationUuid))
			return {
				...row,
				clientSecretEncrypted: encrypted,
				clientSecretLast4: last4,
				updatedAt: now,
			}
		} catch (err) {
			this.log.warn(
				`Failed to normalize DocOnChain credential for ${row.subOrganizationUuid}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
			if (!isEnvelopeEncrypted(storedSecret) && !row.clientSecretLast4?.trim()) {
				return { ...row, clientSecretLast4: storedSecret.slice(-4) }
			}
			return row
		}
	}

	private async doconchainCredentialMap(
		orgs: DoconchainSubOrgFromAdapter[]
	): Promise<Map<string, StoredDoconchainSubOrgCredential>> {
		const uuids = Array.from(
			new Set(orgs.map(o => o.uuid?.trim()).filter((uuid): uuid is string => Boolean(uuid)))
		)
		if (uuids.length === 0) return new Map()
		const rows = await db
			.select()
			.from(doconchainSubOrgCredentials)
			.where(inArray(doconchainSubOrgCredentials.subOrganizationUuid, uuids))
		const normalized = await Promise.all(rows.map(row => this.normalizeDoconchainCredential(row)))
		return new Map(normalized.map(row => [row.subOrganizationUuid, row]))
	}

	private async upsertDoconchainCredential(
		org: DoconchainSubOrgFromAdapter
	): Promise<StoredDoconchainSubOrgCredential | null> {
		const subOrganizationUuid = org.uuid?.trim()
		const clientKey = org.clientKey?.trim() || org.clientId?.trim()
		const clientSecret = org.clientSecret?.trim()
		if (!subOrganizationUuid || !clientKey || !clientSecret) return null

		const now = new Date()
		const clientSecretEncrypted = encryptEnvelopeString(clientSecret, env.DATA_ENCRYPTION_KEY)
		const clientSecretLast4 = clientSecret.slice(-4)
		const [row] = await db
			.insert(doconchainSubOrgCredentials)
			.values({
				subOrganizationUuid,
				doconchainOrganizationId: org.id || null,
				name: org.name,
				clientKey,
				clientSecretEncrypted,
				clientSecretLast4,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: doconchainSubOrgCredentials.subOrganizationUuid,
				set: {
					doconchainOrganizationId: org.id || null,
					name: org.name,
					clientKey,
					clientSecretEncrypted,
					clientSecretLast4,
					updatedAt: now,
				},
			})
			.returning()
		return row ?? null
	}

	private async findDoconchainCredential(id: string): Promise<StoredDoconchainSubOrgCredential> {
		const target = id.trim()
		if (!target) throw new BadRequestException("DocOnChain sub-organization id is required")
		const [row] = await db
			.select()
			.from(doconchainSubOrgCredentials)
			.where(
				or(
					eq(doconchainSubOrgCredentials.subOrganizationUuid, target),
					eq(doconchainSubOrgCredentials.doconchainOrganizationId, target)
				)
			)
			.limit(1)
		if (!row) {
			throw new NotFoundException(
				"No stored client credentials for this sub-organization. Credentials are saved when DocOnChain returns them at create time."
			)
		}
		return this.normalizeDoconchainCredential(row)
	}

	private async subOrgMemberCount(org: typeof subOrgs.$inferSelect): Promise<number> {
		const enpIds = await db
			.select({ userId: enpProfiles.userId })
			.from(enpProfiles)
			.where(eq(enpProfiles.subOrgId, org.id))
		const clientIds = await db
			.select({ userId: clientProfiles.userId })
			.from(clientProfiles)
			.where(eq(clientProfiles.subOrgId, org.id))
		const ids = new Set([...enpIds.map(r => r.userId), ...clientIds.map(r => r.userId)])
		ids.add(org.ownerId)
		return ids.size
	}

	private async ownerDisplayName(ownerId: string): Promise<string> {
		const [owner] = await db
			.select({ name: users.name })
			.from(users)
			.where(eq(users.id, ownerId))
			.limit(1)
		return owner?.name ?? "Unknown"
	}

	private async toSubOrgDto(row: typeof subOrgs.$inferSelect) {
		const memberCount = await this.subOrgMemberCount(row)
		const ownerName = await this.ownerDisplayName(row.ownerId)
		return {
			id: row.id,
			name: row.name,
			slug: slugify(row.name, row.id),
			description: null as string | null,
			logoUrl: null as string | null,
			kind: row.kind,
			ownerName,
			memberCount,
			isActive: row.deletedAt === null,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}

	private deriveAppRole(
		platformRole: "none" | "admin" | "super_admin" | "sub_org_admin" | "secretary",
		hasEnp: boolean,
		hasClient: boolean
	): "enp" | "client" | "admin" | "super_admin" | "sub_org_admin" | "secretary" {
		if (platformRole === "super_admin") return "super_admin"
		if (platformRole === "admin") return "admin"
		if (platformRole === "sub_org_admin") return "sub_org_admin"
		if (platformRole === "secretary") return "secretary"
		if (hasEnp) return "enp"
		if (hasClient) return "client"
		return "client"
	}

	async getDashboardStats(ctx?: QlegalSessionContext | null) {
		const now = new Date()
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
		const scope = tenantSubOrgIds(ctx)

		if (scope) {
			return this.getDashboardStatsForTenant(scope, monthStart)
		}

		const [userAll] = await db.select({ n: count() }).from(users)
		const [userActive] = await db.select({ n: count() }).from(users).where(isNull(users.deletedAt))
		const [enpTotal] = await db.select({ n: count() }).from(enpProfiles)
		const [clientTotal] = await db.select({ n: count() }).from(clientProfiles)
		const [hvPending] = await db
			.select({ n: count() })
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					eq(hypervergeTransactions.status, "needs_review"),
					sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'workflowKind', 'onboarding') <> 'liveness'`
				)
			)
		const [orgActive] = await db
			.select({ n: count() })
			.from(subOrgs)
			.where(isNull(subOrgs.deletedAt))
		const [payTotal] = await db.select({ n: count() }).from(paymentIntents)
		const [failedSyncRow] = await db
			.select({ n: count() })
			.from(registryActs)
			.where(eq(registryActs.scStatus, "sync_failed"))

		const succeededPayments = await db
			.select({
				amount: paymentIntents.amount,
				paidAt: paymentIntents.paidAt,
				createdAt: paymentIntents.createdAt,
			})
			.from(paymentIntents)
			.where(eq(paymentIntents.status, "succeeded"))
		let revenueThisMonth = 0
		let revenuePaid = 0
		for (const p of succeededPayments) {
			revenuePaid += p.amount
			const d = p.paidAt ?? p.createdAt
			if (d >= monthStart) revenueThisMonth += p.amount
		}

		const pendingPayments = await db
			.select({ amount: paymentIntents.amount })
			.from(paymentIntents)
			.where(inArray(paymentIntents.status, ["pending", "processing"]))
		let revenuePending = 0
		for (const p of pendingPayments) {
			revenuePending += p.amount
		}

		return {
			totalUsers: Number(userAll?.n ?? 0),
			activeUsers: Number(userActive?.n ?? 0),
			totalEnps: Number(enpTotal?.n ?? 0),
			totalClients: Number(clientTotal?.n ?? 0),
			pendingVerifications: Number(hvPending?.n ?? 0),
			activeSubOrgs: Number(orgActive?.n ?? 0),
			totalPayments: Number(payTotal?.n ?? 0),
			revenueThisMonth,
			revenuePaid,
			revenuePending,
			failedSyncs: Number(failedSyncRow?.n ?? 0),
		}
	}

	private async getDashboardStatsForTenant(subOrgIds: string[], monthStart: Date) {
		if (subOrgIds.length === 0) {
			return {
				totalUsers: 0,
				activeUsers: 0,
				totalEnps: 0,
				totalClients: 0,
				pendingVerifications: 0,
				activeSubOrgs: 0,
				totalPayments: 0,
				revenueThisMonth: 0,
				revenuePaid: 0,
				revenuePending: 0,
				failedSyncs: 0,
			}
		}

		const tenantUserIds = await this.userIdsInTenant(subOrgIds)
		const [userAll] =
			tenantUserIds.length === 0
				? [{ n: 0 }]
				: await db.select({ n: count() }).from(users).where(inArray(users.id, tenantUserIds))
		const [userActive] =
			tenantUserIds.length === 0
				? [{ n: 0 }]
				: await db
						.select({ n: count() })
						.from(users)
						.where(and(inArray(users.id, tenantUserIds), isNull(users.deletedAt)))
		const [enpTotal] = await db
			.select({ n: count() })
			.from(enpProfiles)
			.where(inArray(enpProfiles.subOrgId, subOrgIds))
		const [clientTotal] = await db
			.select({ n: count() })
			.from(clientProfiles)
			.where(inArray(clientProfiles.subOrgId, subOrgIds))
		const [hvPending] =
			tenantUserIds.length === 0
				? [{ n: 0 }]
				: await db
						.select({ n: count() })
						.from(hypervergeTransactions)
						.where(
							and(
								inArray(hypervergeTransactions.userId, tenantUserIds),
								isNull(hypervergeTransactions.deletedAt),
								eq(hypervergeTransactions.status, "needs_review"),
								sql`coalesce(${hypervergeTransactions.rawResponseJson}->>'workflowKind', 'onboarding') <> 'liveness'`
							)
						)
		const [orgActive] = await db
			.select({ n: count() })
			.from(subOrgs)
			.where(and(inArray(subOrgs.id, subOrgIds), isNull(subOrgs.deletedAt)))
		const paymentRows = await this.payments.findAllForAdmin(subOrgIds)
		const succeededPayments = paymentRows.filter(p => p.status === "succeeded")
		let revenueThisMonth = 0
		let revenuePaid = 0
		for (const p of succeededPayments) {
			revenuePaid += p.amount
			const d = p.paidAt ? new Date(p.paidAt) : new Date(p.createdAt)
			if (d >= monthStart) revenueThisMonth += p.amount
		}
		let revenuePending = 0
		for (const p of paymentRows) {
			if (p.status === "pending" || p.status === "processing") revenuePending += p.amount
		}
		const [failedSyncRow] =
			tenantUserIds.length === 0
				? [{ n: 0 }]
				: await db
						.select({ n: count() })
						.from(registryActs)
						.where(
							and(
								eq(registryActs.scStatus, "sync_failed"),
								inArray(registryActs.enpUserId, tenantUserIds)
							)
						)

		return {
			totalUsers: Number(userAll?.n ?? 0),
			activeUsers: Number(userActive?.n ?? 0),
			totalEnps: Number(enpTotal?.n ?? 0),
			totalClients: Number(clientTotal?.n ?? 0),
			pendingVerifications: Number(hvPending?.n ?? 0),
			activeSubOrgs: Number(orgActive?.n ?? 0),
			totalPayments: paymentRows.length,
			revenueThisMonth,
			revenuePaid,
			revenuePending,
			failedSyncs: Number(failedSyncRow?.n ?? 0),
		}
	}

	async listUsers(ctx?: QlegalSessionContext | null) {
		const scope = tenantSubOrgIds(ctx)
		const tenantUserIds = scope ? await this.userIdsInTenant(scope) : null
		if (tenantUserIds && tenantUserIds.length === 0) return []

		const rows =
			tenantUserIds === null
				? await db.select().from(users).orderBy(desc(users.createdAt))
				: await db
						.select()
						.from(users)
						.where(inArray(users.id, tenantUserIds))
						.orderBy(desc(users.createdAt))
		const out: Array<{
			id: string
			email: string
			name: string
			phone: string | null
			role: "enp" | "client" | "admin" | "super_admin" | "sub_org_admin" | "secretary"
			complianceAuditAccess: boolean
			identityStatus: "unverified" | "pending" | "verified" | "rejected" | "expired"
			certificateStatus:
				| "none"
				| "studying"
				| "scheduled"
				| "failed"
				| "passed"
				| "active"
				| "expired"
				| "revoked"
			certificateId?: string | null
			certificateFileObjectId?: string | null
			scCommissionStatus?:
				| "active"
				| "inactive"
				| "cancelled"
				| "revoked"
				| "disqualified"
				| "suspended"
				| "unknown"
				| null
			scCommissionStatusAdminOverride?: boolean
			isActive: boolean
			createdAt: string
			subOrgName?: string | null
		}> = []

		const firmNameById = new Map(
			(
				await db
					.select({ id: subOrgs.id, name: subOrgs.name })
					.from(subOrgs)
					.where(and(eq(subOrgs.kind, "firm"), isNull(subOrgs.deletedAt)))
			).map(row => [row.id, row.name] as const)
		)

		for (const u of rows) {
			const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, u.id)).limit(1)
			const [client] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, u.id))
				.limit(1)
			const role = this.deriveAppRole(u.platformRole ?? "none", Boolean(enp), Boolean(client))
			const phone = (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null

			let identityStatus: (typeof out)[number]["identityStatus"] = "unverified"
			let certificateStatus: (typeof out)[number]["certificateStatus"] = "none"
			if (enp) {
				if (enp.identityStatus === "pending") identityStatus = "pending"
				else if (enp.identityStatus === "verified") identityStatus = "verified"
				else if (enp.identityStatus === "failed") identityStatus = "rejected"

				if (enp.certificateStatus === "none") certificateStatus = "none"
				else if (enp.certificateStatus === "certified") certificateStatus = "active"
				else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
			}

			out.push({
				id: u.id,
				email: u.email,
				name: u.name,
				phone,
				role,
				complianceAuditAccess: u.complianceAuditAccess ?? false,
				identityStatus,
				certificateStatus,
				...(enp
					? {
							certificateId: enp.certificateId,
							certificateFileObjectId: enp.certificateFileObjectId,
							scCommissionStatus: mapAdminScCommissionStatus(enp.scCommissionStatus),
							scCommissionStatusAdminOverride: enp.scCommissionStatusAdminOverride ?? false,
						}
					: {}),
				isActive: u.deletedAt === null,
				createdAt: u.createdAt.toISOString(),
				subOrgName: enp ? (firmNameById.get(enp.subOrgId) ?? null) : null,
			})
		}
		return out
	}

	async listSecretaries(ctx?: QlegalSessionContext | null): Promise<AdminSecretary[]> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		const secretaryRows = subOrgIds
			? await db
					.select({
						id: users.id,
						email: users.email,
						name: users.name,
						deletedAt: users.deletedAt,
						createdAt: users.createdAt,
					})
					.from(users)
					.innerJoin(
						secretarySubOrgMemberships,
						eq(secretarySubOrgMemberships.secretaryUserId, users.id)
					)
					.where(
						and(
							eq(users.platformRole, "secretary"),
							inArray(secretarySubOrgMemberships.subOrgId, subOrgIds)
						)
					)
					.orderBy(desc(users.createdAt))
			: await db
					.select({
						id: users.id,
						email: users.email,
						name: users.name,
						deletedAt: users.deletedAt,
						createdAt: users.createdAt,
					})
					.from(users)
					.where(eq(users.platformRole, "secretary"))
					.orderBy(desc(users.createdAt))

		const activeAssignments = subOrgIds
			? await db
					.select({ assignment: secretaryEnpAssignments, enp: users })
					.from(secretaryEnpAssignments)
					.innerJoin(users, eq(secretaryEnpAssignments.enpUserId, users.id))
					.innerJoin(enpProfiles, eq(secretaryEnpAssignments.enpUserId, enpProfiles.userId))
					.where(
						and(
							isNull(secretaryEnpAssignments.deactivatedAt),
							inArray(enpProfiles.subOrgId, subOrgIds)
						)
					)
			: await db
					.select({ assignment: secretaryEnpAssignments, enp: users })
					.from(secretaryEnpAssignments)
					.innerJoin(users, eq(secretaryEnpAssignments.enpUserId, users.id))
					.where(isNull(secretaryEnpAssignments.deactivatedAt))

		const assignmentsBySecretaryId = new Map<string, AdminSecretaryAssignment[]>()
		for (const assignment of activeAssignments) {
			const items = assignmentsBySecretaryId.get(assignment.assignment.secretaryUserId) ?? []
			items.push(this.toAdminSecretaryAssignment(assignment.assignment, assignment.enp))
			assignmentsBySecretaryId.set(assignment.assignment.secretaryUserId, items)
		}

		const secretariesById = new Map<string, AdminSecretary>()
		for (const row of secretaryRows) {
			if (!secretariesById.has(row.id)) {
				secretariesById.set(
					row.id,
					this.toAdminSecretary(row, assignmentsBySecretaryId.get(row.id) ?? [])
				)
			}
		}
		return [...secretariesById.values()]
	}

	async createSecretary(
		input: AdminCreateSecretaryInput,
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	): Promise<AdminCreateSecretaryResult> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		const name = input.name.trim()
		const email = input.email.trim().toLowerCase()
		if (!name) throw new BadRequestException("Secretary name is required")

		const [existingUser] = await db
			.select({ id: users.id, deletedAt: users.deletedAt })
			.from(users)
			.where(sql`lower(${users.email}) = ${email}`)
			.limit(1)
		if (existingUser && !existingUser.deletedAt) {
			throw new BadRequestException("A non-deleted user with this email already exists")
		}
		if (existingUser?.deletedAt) {
			throw new BadRequestException(
				"A deleted user with this email already exists. Restore or permanently resolve it before creating a secretary."
			)
		}

		const temporaryPassword = newSecretaryTemporaryPassword()
		const passwordHash = await hashPassword(temporaryPassword)
		const now = new Date()
		const secretaryUserId = randomUUID()

		const secretary = await db.transaction(async tx => {
			const [created] = await tx
				.insert(users)
				.values({
					id: secretaryUserId,
					name,
					email,
					emailVerified: true,
					platformRole: "secretary",
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!created) throw new Error("Failed to create secretary user")
			const createdSecretaryUserId = created.id

			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: createdSecretaryUserId,
				providerId: "credential",
				userId: createdSecretaryUserId,
				password: passwordHash,
				createdAt: now,
				updatedAt: now,
			})

			if (subOrgIds) {
				await tx.insert(secretarySubOrgMemberships).values(
					subOrgIds.map(subOrgId => ({
						secretaryUserId: createdSecretaryUserId,
						subOrgId,
						createdByUserId: actorUserId,
						createdAt: now,
						updatedAt: now,
					}))
				)
			}

			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: subOrgIds?.[0] ?? null,
				eventType: "admin_secretary_created",
				targetTable: "users",
				targetId: createdSecretaryUserId,
				payload: { email },
			})

			return created
		})

		return {
			...this.toAdminSecretary(secretary),
			temporaryPassword,
		}
	}

	async listSecretaryAssignableEnps(
		ctx?: QlegalSessionContext | null
	): Promise<AdminAssignableEnp[]> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		const rows = await db
			.select({
				user: users,
				enp: enpProfiles,
				subOrgName: subOrgs.name,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(enpProfiles.userId, users.id))
			.leftJoin(subOrgs, eq(enpProfiles.subOrgId, subOrgs.id))
			.where(
				and(
					isNull(users.deletedAt),
					...(subOrgIds ? [inArray(enpProfiles.subOrgId, subOrgIds)] : []),
					or(
						eq(enpProfiles.certificateStatus, "certified"),
						eq(enpProfiles.scCommissionStatus, "active")
					)
				)
			)
			.orderBy(users.name)

		const activeAssignments = await db
			.select({
				secretaryUserId: secretaryEnpAssignments.secretaryUserId,
				enpUserId: secretaryEnpAssignments.enpUserId,
			})
			.from(secretaryEnpAssignments)
			.where(isNull(secretaryEnpAssignments.deactivatedAt))

		const secretaryIdsByEnpId = new Map<string, string[]>()
		for (const assignment of activeAssignments) {
			const secretaryIds = secretaryIdsByEnpId.get(assignment.enpUserId) ?? []
			secretaryIds.push(assignment.secretaryUserId)
			secretaryIdsByEnpId.set(assignment.enpUserId, secretaryIds)
		}

		return rows.map(row =>
			this.toAdminAssignableEnp({
				...row,
				assignedSecretaryIds: secretaryIdsByEnpId.get(row.user.id) ?? [],
			})
		)
	}

	async assignSecretaryEnp(
		input: AdminSecretaryAssignmentInput,
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	): Promise<AdminSecretaryAssignment> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		await this.getActiveSecretaryUser(input.secretaryUserId)
		await this.assertSecretaryInTenant(input.secretaryUserId, subOrgIds)
		const enp = await this.getAssignableEnpUser(input.enpUserId, subOrgIds)

		const existing = await this.findActiveSecretaryAssignment(input)
		if (existing) return this.toAdminSecretaryAssignment(existing, enp.user)

		const now = new Date()
		try {
			const created = await db.transaction(async tx => {
				const [assignment] = await tx
					.insert(secretaryEnpAssignments)
					.values({
						secretaryUserId: input.secretaryUserId,
						enpUserId: input.enpUserId,
						createdByUserId: actorUserId,
						createdAt: now,
						updatedAt: now,
					})
					.returning()
				if (!assignment) throw new Error("Failed to create secretary ENP assignment")

				await tx.insert(auditEvents).values({
					actorUserId,
					subOrgId: subOrgIds?.[0] ?? null,
					eventType: "admin_secretary_enp_assigned",
					targetTable: "secretary_enp_assignments",
					targetId: assignment.id,
					payload: {
						secretaryUserId: input.secretaryUserId,
						enpUserId: input.enpUserId,
					},
				})

				return assignment
			})

			return this.toAdminSecretaryAssignment(created, enp.user)
		} catch (error) {
			if (isSecretaryAssignmentActivePairUniqueViolation(error)) {
				const concurrentExisting = await this.findActiveSecretaryAssignment(input)
				if (concurrentExisting) {
					return this.toAdminSecretaryAssignment(concurrentExisting, enp.user)
				}
			}
			throw error
		}
	}

	async unassignSecretaryEnp(
		input: AdminSecretaryAssignmentInput,
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	): Promise<{ ok: true }> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		await this.assertSecretaryInTenant(input.secretaryUserId, subOrgIds)
		await this.assertEnpInTenant(input.enpUserId, subOrgIds)
		const [existing] = await db
			.select()
			.from(secretaryEnpAssignments)
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, input.secretaryUserId),
					eq(secretaryEnpAssignments.enpUserId, input.enpUserId),
					isNull(secretaryEnpAssignments.deactivatedAt)
				)
			)
			.limit(1)
		if (!existing) return { ok: true as const }

		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(secretaryEnpAssignments)
				.set({
					deactivatedAt: now,
					deactivatedByUserId: actorUserId,
					updatedAt: now,
				})
				.where(eq(secretaryEnpAssignments.id, existing.id))

			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: subOrgIds?.[0] ?? null,
				eventType: "admin_secretary_enp_unassigned",
				targetTable: "secretary_enp_assignments",
				targetId: existing.id,
				payload: {
					secretaryUserId: input.secretaryUserId,
					enpUserId: input.enpUserId,
				},
			})
		})

		return { ok: true as const }
	}

	async deactivateSecretary(
		secretaryUserId: string,
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	): Promise<{ ok: true }> {
		const subOrgIds = this.scopedSubOrgIds(ctx)
		await this.assertSecretaryInTenant(secretaryUserId, subOrgIds)
		await this.assertSecretaryOnlyInTenant(secretaryUserId, subOrgIds)
		const [secretary] = await db.select().from(users).where(eq(users.id, secretaryUserId)).limit(1)
		if (!secretary) throw new NotFoundException(`Secretary ${secretaryUserId} not found`)
		if (secretary.platformRole !== "secretary") {
			throw new BadRequestException("User is not a secretary account")
		}
		if (secretary.deletedAt) return { ok: true as const }

		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(users)
				.set({ deletedAt: now, updatedAt: now })
				.where(eq(users.id, secretaryUserId))

			await tx
				.update(secretaryEnpAssignments)
				.set({
					deactivatedAt: now,
					deactivatedByUserId: actorUserId,
					updatedAt: now,
				})
				.where(
					and(
						eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
						isNull(secretaryEnpAssignments.deactivatedAt)
					)
				)

			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: subOrgIds?.[0] ?? null,
				eventType: "admin_secretary_deactivated",
				targetTable: "users",
				targetId: secretaryUserId,
				payload: {},
			})
		})

		return { ok: true as const }
	}

	async updateUserRole(
		userId: string,
		role: "enp" | "client" | "admin" | "super_admin" | "sub_org_admin",
		actorUserId: string
	) {
		const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!u) throw new NotFoundException(`User ${userId} not found`)

		let platform: "none" | "admin" | "super_admin" | "sub_org_admin" = "none"
		if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
			platform = role
		}

		await db
			.update(users)
			.set({ platformRole: platform, updatedAt: new Date() })
			.where(eq(users.id, userId))

		await this.insertAudit(actorUserId, "admin_user_role_updated", "users", userId, { role })

		const [after] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const r = this.deriveAppRole(after!.platformRole ?? "none", Boolean(enp), Boolean(client))

		let identityStatus: "unverified" | "pending" | "verified" | "rejected" | "expired" =
			"unverified"
		let certificateStatus:
			| "none"
			| "studying"
			| "scheduled"
			| "failed"
			| "passed"
			| "active"
			| "expired"
			| "revoked" = "none"
		if (enp) {
			if (enp.identityStatus === "pending") identityStatus = "pending"
			else if (enp.identityStatus === "verified") identityStatus = "verified"
			else if (enp.identityStatus === "failed") identityStatus = "rejected"
			if (enp.certificateStatus === "none") certificateStatus = "none"
			else if (enp.certificateStatus === "certified") certificateStatus = "active"
			else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
		}

		return {
			id: after!.id,
			email: after!.email,
			name: after!.name,
			phone: (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null,
			role: r,
			complianceAuditAccess: after!.complianceAuditAccess ?? false,
			identityStatus,
			certificateStatus,
			isActive: after!.deletedAt === null,
			createdAt: after!.createdAt.toISOString(),
		}
	}

	async setComplianceAccess(userId: string, granted: boolean, actorUserId: string) {
		const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!u) throw new NotFoundException(`User ${userId} not found`)

		await db
			.update(users)
			.set({ complianceAuditAccess: granted, updatedAt: new Date() })
			.where(eq(users.id, userId))

		await this.insertAudit(actorUserId, "admin_compliance_access_changed", "users", userId, {
			granted,
			actorId: actorUserId,
		})

		const [after] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [client] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, userId))
			.limit(1)
		const r = this.deriveAppRole(after!.platformRole ?? "none", Boolean(enp), Boolean(client))

		let identityStatus: "unverified" | "pending" | "verified" | "rejected" | "expired" =
			"unverified"
		let certificateStatus:
			| "none"
			| "studying"
			| "scheduled"
			| "failed"
			| "passed"
			| "active"
			| "expired"
			| "revoked" = "none"
		if (enp) {
			if (enp.identityStatus === "pending") identityStatus = "pending"
			else if (enp.identityStatus === "verified") identityStatus = "verified"
			else if (enp.identityStatus === "failed") identityStatus = "rejected"
			if (enp.certificateStatus === "none") certificateStatus = "none"
			else if (enp.certificateStatus === "certified") certificateStatus = "active"
			else if (enp.certificateStatus === "revoked") certificateStatus = "revoked"
		}

		return {
			id: after!.id,
			email: after!.email,
			name: after!.name,
			phone: (enp?.phoneE164 ?? client?.phoneE164)?.trim() || null,
			role: r,
			complianceAuditAccess: after!.complianceAuditAccess ?? false,
			identityStatus,
			certificateStatus,
			isActive: after!.deletedAt === null,
			createdAt: after!.createdAt.toISOString(),
		}
	}

	async listIdentityAudits() {
		const rows = await db
			.select()
			.from(hypervergeTransactions)
			.where(isNull(hypervergeTransactions.deletedAt))
			.orderBy(desc(hypervergeTransactions.createdAt))

		const out = []
		for (const t of rows) {
			const [u] = await db
				.select({ name: users.name, email: users.email })
				.from(users)
				.where(eq(users.id, t.userId))
				.limit(1)
			const meta = readTxnMeta(t.rawResponseJson)
			const apiStatus = mapHypervergeTxnToAdminStatus(t.status, t.rawResponseJson)
			const reviewed = t.status === "success" || t.status === "fail"
			out.push({
				id: t.id,
				userId: t.userId,
				userName: u?.name ?? "Unknown",
				userEmail: u?.email ?? "unknown@example.com",
				hvTransactionId: t.hvTransactionId ?? null,
				status: apiStatus,
				documentType: meta.documentType ?? "Identity verification",
				submittedAt: t.createdAt.toISOString(),
				reviewedAt: reviewed ? t.updatedAt.toISOString() : null,
				reviewerNotes: meta.reason ?? null,
			})
		}
		return out
	}

	async grantExamRetake(targetUserId: string, adminActorId: string) {
		const { id } = await this.payments.createAdminRetakeGrant(targetUserId, adminActorId)
		await this.insertAudit(adminActorId, "admin_exam_retake_granted", "payment_intents", id, {
			targetUserId,
		})
		return { paymentIntentId: id }
	}

	/** Super-admin: bulk push ENP profiles to QLearn (`POST /integration/users/bulk-update`). */
	async syncQlearnEnpProfiles(adminActorId: string) {
		const result = await this.lmsSync.bulkSyncEnpProfilesToQlearn()
		await this.insertAudit(
			adminActorId,
			"admin_qlearn_enp_profiles_bulk_synced",
			"enp_profiles",
			null,
			{
				sent: result.sent,
				updated: result.updated,
				upserted: result.upserted,
				failedCount: result.failed.length,
				failedSample: result.failed.slice(0, 20),
			}
		)
		return result
	}

	async getScSyncStatuses() {
		const rows = await db
			.select()
			.from(registryActs)
			.where(notInArray(registryActs.scStatus, ["synced", "rejected"]))
			.orderBy(desc(registryActs.updatedAt))

		const out = []
		for (const act of rows) {
			const [u] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, act.enpUserId))
				.limit(1)
			out.push({
				id: act.id,
				actNumber: act.actNumber,
				enpName: u?.name ?? "Unknown",
				scStatus: act.scStatus,
				lastAttemptAt: act.scSubmittedAt?.toISOString() ?? act.updatedAt.toISOString(),
				errorMessage: act.scRejectionReason ?? null,
			})
		}
		return out
	}

	async softDeleteUser(targetUserId: string, actorUserId: string) {
		const [u] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1)
		if (!u) throw new NotFoundException(`User ${targetUserId} not found`)
		if (u.platformRole === "admin" || u.platformRole === "super_admin") {
			throw new BadRequestException("Cannot deactivate platform operator accounts")
		}
		if (u.deletedAt) return { ok: true as const }
		await softDeleteUserById(targetUserId)
		await this.insertAudit(actorUserId, "admin_user_soft_deleted", "users", targetUserId, {})
		return { ok: true as const }
	}

	async restoreUser(targetUserId: string, actorUserId: string) {
		const [u] = await db.select().from(users).where(eq(users.id, targetUserId)).limit(1)
		if (!u) throw new NotFoundException(`User ${targetUserId} not found`)
		if (!u.deletedAt) return { ok: true as const }
		await restoreUserById(targetUserId)
		await this.insertAudit(actorUserId, "admin_user_restored", "users", targetUserId, {})
		return { ok: true as const }
	}

	async listUserAudits(targetUserId: string) {
		const rows = await db
			.select()
			.from(auditEvents)
			.where(
				or(
					eq(auditEvents.actorUserId, targetUserId),
					and(eq(auditEvents.targetTable, "users"), eq(auditEvents.targetId, targetUserId))
				)
			)
			.orderBy(desc(auditEvents.occurredAt))

		return rows.map(r => ({
			id: r.id,
			actorUserId: r.actorUserId,
			eventType: r.eventType,
			targetTable: r.targetTable,
			targetId: r.targetId,
			occurredAt: r.occurredAt.toISOString(),
			payload: (r.payload as Record<string, unknown> | null) ?? null,
		}))
	}

	async revokeCertificate(targetUserId: string, actorUserId: string) {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, targetUserId))
			.limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found for user")
		if (enp.certificateStatus !== "certified") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only an active ENP certificate can be revoked.",
			})
		}
		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ certificateStatus: "revoked", updatedAt: now })
			.where(eq(enpProfiles.userId, targetUserId))
		await this.insertAudit(
			actorUserId,
			"admin_certificate_revoked",
			"enp_profiles",
			targetUserId,
			{}
		)
		return { ok: true as const }
	}

	async reinstateCertificate(targetUserId: string, actorUserId: string) {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, targetUserId))
			.limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found for user")
		if (enp.certificateStatus !== "revoked") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Only a revoked ENP certificate can be reinstated.",
			})
		}
		if (!enp.certificateId?.trim()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Cannot reinstate — no certificate is on file for this ENP.",
			})
		}
		const now = new Date()
		await db
			.update(enpProfiles)
			.set({ certificateStatus: "certified", updatedAt: now })
			.where(eq(enpProfiles.userId, targetUserId))
		await this.insertAudit(
			actorUserId,
			"admin_certificate_reinstated",
			"enp_profiles",
			targetUserId,
			{}
		)
		return { ok: true as const }
	}

	async setEnpScCommissionStatus(
		targetUserId: string,
		status:
			| "active"
			| "inactive"
			| "cancelled"
			| "revoked"
			| "disqualified"
			| "suspended"
			| "unknown",
		actorUserId: string
	) {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, targetUserId))
			.limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found for user")
		const normalized = normalizeScCommissionStatus(status)
		await persistEnpScCommissionStatus(targetUserId, normalized, { adminOverride: true })
		await this.insertAudit(
			actorUserId,
			"admin_sc_commission_status_set",
			"enp_profiles",
			targetUserId,
			{ status: normalized }
		)
		return this.getAdminUserDto(targetUserId)
	}

	async syncEnpScCommissionFromSc(targetUserId: string, actorUserId: string) {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, targetUserId))
			.limit(1)
		if (!enp) throw new NotFoundException("ENP profile not found for user")
		const result = await syncEnpScCommissionStatusFromSc(targetUserId, { force: true })
		if (!result.synced) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Could not refresh commission status from the Supreme Court. Check ENP NPN/RN and SC API configuration.",
			})
		}
		await this.insertAudit(
			actorUserId,
			"admin_sc_commission_status_synced",
			"enp_profiles",
			targetUserId,
			{ status: result.status }
		)
		return this.getAdminUserDto(targetUserId)
	}

	private async getAdminUserDto(userId: string) {
		const usersList = await this.listUsers()
		const user = usersList.find(entry => entry.id === userId)
		if (!user) throw new NotFoundException(`User ${userId} not found`)
		return user
	}

	async listPayments(ctx?: QlegalSessionContext | null) {
		return this.payments.findAllForAdmin(tenantSubOrgIds(ctx))
	}

	async listTokenTransactions(
		input: AdminListTokenTransactionsInput
	): Promise<AdminListTokenTransactionsResult> {
		const limit = input.limit ?? 50
		const offset = input.offset ?? 0
		const filters: SQL[] = []
		const entryFilter = input.entryType
		if (entryFilter === "session_liveness") {
			filters.push(inArray(clientTokenLedger.entryType, ["session_liveness", "session_fee"]))
			filters.push(
				sql`(
					${clientTokenLedger.entryType} = 'session_liveness'
					OR coalesce((${clientTokenLedger.metadata}->>'livenessTokens')::int, 0) > 0
				)`
			)
		} else if (entryFilter === "session_documents") {
			filters.push(inArray(clientTokenLedger.entryType, ["session_documents", "session_fee"]))
			filters.push(
				sql`(
					${clientTokenLedger.entryType} = 'session_documents'
					OR coalesce((${clientTokenLedger.metadata}->>'documentTokens')::int, 0) > 0
				)`
			)
		} else if (entryFilter === "session_livekit") {
			filters.push(eq(clientTokenLedger.entryType, "session_livekit"))
		} else if (entryFilter) {
			filters.push(eq(clientTokenLedger.entryType, entryFilter))
		}
		const q = input.q?.trim()
		if (q) {
			const pattern = `%${q}%`
			const userMatch = or(ilike(users.name, pattern), ilike(users.email, pattern))
			if (userMatch) filters.push(userMatch)
		}
		const whereClause = filters.length > 0 ? and(...filters) : undefined

		const [totalRow] = await db
			.select({ n: count() })
			.from(clientTokenLedger)
			.innerJoin(users, eq(clientTokenLedger.userId, users.id))
			.where(whereClause)

		const rows = await db
			.select({
				id: clientTokenLedger.id,
				createdAt: clientTokenLedger.createdAt,
				userId: clientTokenLedger.userId,
				userName: users.name,
				userEmail: users.email,
				entryType: clientTokenLedger.entryType,
				amountTokens: clientTokenLedger.amountTokens,
				balanceAfterTokens: clientTokenLedger.balanceAfterTokens,
				metadata: clientTokenLedger.metadata,
				appointmentId: clientTokenLedger.appointmentId,
				paymentIntentId: clientTokenLedger.paymentIntentId,
				hypervergeTransactionId: clientTokenLedger.hypervergeTransactionId,
			})
			.from(clientTokenLedger)
			.innerJoin(users, eq(clientTokenLedger.userId, users.id))
			.where(whereClause)
			.orderBy(desc(clientTokenLedger.createdAt))
			.limit(limit)
			.offset(offset)

		const items: AdminListTokenTransactionsResult["items"] = []
		for (const row of rows) {
			const meta =
				row.metadata && typeof row.metadata === "object"
					? (row.metadata as Record<string, unknown>)
					: null
			const livenessTokens =
				meta && typeof meta.livenessTokens === "number" && Number.isFinite(meta.livenessTokens)
					? Math.max(0, Math.floor(meta.livenessTokens))
					: null
			const documentTokens =
				meta && typeof meta.documentTokens === "number" && Number.isFinite(meta.documentTokens)
					? Math.max(0, Math.floor(meta.documentTokens))
					: null

			const base = {
				id: row.id,
				createdAt: row.createdAt.toISOString(),
				userId: row.userId,
				userName: row.userName,
				userEmail: row.userEmail,
				entryType: row.entryType,
				balanceAfterTokens: row.balanceAfterTokens,
				livenessTokens,
				documentTokens,
				appointmentId: row.appointmentId ?? null,
				paymentIntentId: row.paymentIntentId ?? null,
				hypervergeTransactionId: row.hypervergeTransactionId ?? null,
			}

			if (row.entryType !== "session_fee") {
				const sessionPart =
					row.entryType === "session_liveness"
						? ("liveness" as const)
						: row.entryType === "session_documents"
							? ("documents" as const)
							: row.entryType === "session_livekit"
								? ("livekit" as const)
								: row.entryType === "session_time"
									? ("time" as const)
									: null
				items.push({
					...base,
					sessionPart,
					amountTokens: row.amountTokens,
				})
				continue
			}

			if (entryFilter === "session_liveness") {
				items.push({
					...base,
					id: `${row.id}:liveness`,
					sessionPart: "liveness",
					amountTokens: -(livenessTokens ?? 0),
				})
				continue
			}
			if (entryFilter === "session_documents") {
				items.push({
					...base,
					id: `${row.id}:documents`,
					sessionPart: "documents",
					amountTokens: -(documentTokens ?? 0),
				})
				continue
			}

			/** Unfiltered / other filters: split session fee into liveness + documents rows. */
			if ((livenessTokens ?? 0) > 0) {
				items.push({
					...base,
					id: `${row.id}:liveness`,
					sessionPart: "liveness",
					amountTokens: -(livenessTokens ?? 0),
				})
			}
			if ((documentTokens ?? 0) > 0) {
				items.push({
					...base,
					id: `${row.id}:documents`,
					sessionPart: "documents",
					amountTokens: -(documentTokens ?? 0),
				})
			}
			if ((livenessTokens ?? 0) <= 0 && (documentTokens ?? 0) <= 0) {
				items.push({
					...base,
					sessionPart: null,
					amountTokens: row.amountTokens,
				})
			}
		}

		return {
			total: Number(totalRow?.n ?? 0),
			items,
		}
	}

	async markPaymentPaid(paymentIntentId: string, actorUserId: string) {
		const dto = await this.payments.markSucceededByAdmin(paymentIntentId, actorUserId)
		await this.insertAudit(
			actorUserId,
			"admin_payment_marked_paid",
			"payment_intents",
			paymentIntentId,
			{}
		)
		return dto
	}

	async listRefundRequests(status?: "pending_approval" | "all") {
		return this.paymentRefunds.listRefundRequests({ status })
	}

	async approveRefundRequest(requestId: string, actorUserId: string) {
		const { refundRequest, execution } = await this.paymentRefunds.approveRefundRequest({
			requestId,
			actorUserId,
		})
		if (execution.attemptStatus === "succeeded" || execution.attemptStatus === "pending") {
			await this.wallet.finalizeWalletRefundCompleted(requestId)
		}
		await this.insertAudit(
			actorUserId,
			"admin_refund_request_approved",
			"payment_refund_requests",
			requestId,
			{ paymentIntentId: refundRequest.paymentIntentId, outcome: execution.attemptStatus }
		)
		const paymentDto = await this.payments.getPaymentDtoById(refundRequest.paymentIntentId)
		return this.shapeRefundExecutionResult(execution, paymentDto, refundRequest)
	}

	async rejectRefundRequest(requestId: string, reason: string, actorUserId: string) {
		const dto = await this.paymentRefunds.rejectRefundRequest({ requestId, actorUserId, reason })
		await this.wallet.restoreWalletRefundRejected(requestId)
		await this.insertAudit(
			actorUserId,
			"admin_refund_request_rejected",
			"payment_refund_requests",
			requestId,
			{ paymentIntentId: dto.paymentIntentId, reason }
		)
		return dto
	}

	async refundPayment(paymentIntentId: string, reason: string, actorUserId: string) {
		const execution = await this.paymentRefunds.refundPaymentDirect({
			paymentIntentId,
			reason,
			actorUserId,
		})
		const paymentDto = await this.payments.getPaymentDtoById(paymentIntentId)
		await this.insertAudit(
			actorUserId,
			"admin_payment_refunded",
			"payment_intents",
			paymentIntentId,
			{
				reason,
				outcome: execution.attemptStatus,
				devFallback: execution.devFallback,
			}
		)
		return this.shapeRefundExecutionResult(execution, paymentDto)
	}

	private shapeRefundExecutionResult(
		execution: RefundExecutionResult,
		paymentIntent: Awaited<ReturnType<PaymentsService["getPaymentDtoById"]>>,
		refundRequest?: Awaited<ReturnType<PaymentRefundService["listRefundRequests"]>>[number]
	) {
		return {
			outcome: execution.attemptStatus,
			message: execution.message,
			devFallback: execution.devFallback || undefined,
			providerStatusCode: execution.providerStatusCode,
			providerStatusDescription: execution.providerStatusDescription,
			paymentIntent,
			refundRequest,
		}
	}

	private toAdminTicket(row: typeof tickets.$inferSelect): AdminTicket {
		return {
			id: row.id,
			name: row.name,
			email: row.email,
			subject: row.subject,
			priority: row.priority,
			concern: row.concern,
			status: row.status,
			authorId: row.authorId,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async listTickets(input: AdminListTicketsInput) {
		const filters: SQL[] = []

		if (input.status) {
			filters.push(eq(tickets.status, input.status))
		}

		if (input.priority) {
			filters.push(eq(tickets.priority, input.priority))
		}

		const q = input.q?.trim()
		if (q) {
			const like = `%${q}%`
			filters.push(
				or(
					ilike(tickets.name, like),
					ilike(tickets.email, like),
					ilike(tickets.subject, like),
					ilike(tickets.concern, like)
				)!
			)
		}

		const where = filters.length > 0 ? and(...filters) : undefined

		const [countRow] = await db.select({ n: count() }).from(tickets).where(where)
		const rows = await db
			.select()
			.from(tickets)
			.where(where)
			.orderBy(desc(tickets.createdAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => this.toAdminTicket(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getTicket(id: number) {
		const [row] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
		if (!row) {
			throw new NotFoundException(`Ticket ${id} not found`)
		}

		return this.toAdminTicket(row)
	}

	async updateTicketStatus(id: number, status: AdminTicket["status"], actorUserId: string) {
		const [existing] = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1)
		if (!existing) {
			throw new NotFoundException(`Ticket ${id} not found`)
		}

		const [updated] = await db
			.update(tickets)
			.set({ status, updatedAt: new Date() })
			.where(eq(tickets.id, id))
			.returning()

		if (!updated) {
			throw new NotFoundException(`Ticket ${id} not found`)
		}

		await this.insertAudit(actorUserId, "admin_ticket_status_updated", "tickets", String(id), {
			from: existing.status,
			to: status,
		})

		return this.toAdminTicket(updated)
	}

	private toAdminSalesLead(row: typeof salesLeads.$inferSelect): AdminSalesLead {
		return {
			id: row.id,
			firstName: row.firstName,
			lastName: row.lastName,
			companyName: row.companyName,
			title: row.title,
			email: row.email,
			phone: row.phone,
			helpTopic: row.helpTopic,
			helpDetails: row.helpDetails,
			status: row.status,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async listSalesLeads(input: AdminListSalesLeadsInput) {
		const filters: SQL[] = []

		if (input.status) {
			filters.push(eq(salesLeads.status, input.status))
		}

		if (input.helpTopic) {
			filters.push(eq(salesLeads.helpTopic, input.helpTopic))
		}

		const q = input.q?.trim()
		if (q) {
			const like = `%${q}%`
			filters.push(
				or(
					ilike(salesLeads.firstName, like),
					ilike(salesLeads.lastName, like),
					ilike(salesLeads.companyName, like),
					ilike(salesLeads.email, like),
					ilike(salesLeads.title, like),
					ilike(salesLeads.phone, like),
					ilike(salesLeads.helpDetails, like)
				)!
			)
		}

		const where = filters.length > 0 ? and(...filters) : undefined

		const [countRow] = await db.select({ n: count() }).from(salesLeads).where(where)
		const rows = await db
			.select()
			.from(salesLeads)
			.where(where)
			.orderBy(desc(salesLeads.createdAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => this.toAdminSalesLead(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getSalesLead(id: number) {
		const [row] = await db.select().from(salesLeads).where(eq(salesLeads.id, id)).limit(1)
		if (!row) {
			throw new NotFoundException(`Sales lead ${id} not found`)
		}

		return this.toAdminSalesLead(row)
	}

	async updateSalesLeadStatus(id: number, status: AdminSalesLead["status"], actorUserId: string) {
		const [existing] = await db.select().from(salesLeads).where(eq(salesLeads.id, id)).limit(1)
		if (!existing) {
			throw new NotFoundException(`Sales lead ${id} not found`)
		}

		const [updated] = await db
			.update(salesLeads)
			.set({ status, updatedAt: new Date() })
			.where(eq(salesLeads.id, id))
			.returning()

		if (!updated) {
			throw new NotFoundException(`Sales lead ${id} not found`)
		}

		await this.insertAudit(
			actorUserId,
			"admin_sales_lead_status_updated",
			"sales_leads",
			String(id),
			{
				from: existing.status,
				to: status,
			}
		)

		return this.toAdminSalesLead(updated)
	}

	private toAdminPartnerOrder(row: typeof partnerOrders.$inferSelect): AdminPartnerOrder {
		return {
			id: row.id,
			fullLegalBusinessName: row.fullLegalBusinessName,
			businessType: row.businessType,
			businessTypeOther: row.businessTypeOther,
			address: row.address,
			authorizedRepresentative: row.authorizedRepresentative,
			email: row.email,
			mobile: row.mobile,
			effectiveDate: row.effectiveDate,
			initialTerm: row.initialTerm,
			initialTermOther: row.initialTermOther,
			includeWhiteLabel: row.includeWhiteLabel,
			whiteLabelPreferredDomain: row.whiteLabelPreferredDomain,
			whiteLabelDomainManagement: row.whiteLabelDomainManagement ?? null,
			whiteLabelServiceDescription: row.whiteLabelServiceDescription,
			includeApiIntegration: row.includeApiIntegration,
			apiSystemForIntegration: row.apiSystemForIntegration,
			apiHostingType: row.apiHostingType ?? null,
			apiPreferredDomain: row.apiPreferredDomain,
			apiDomainManagement: row.apiDomainManagement ?? null,
			apiServiceDescription: row.apiServiceDescription,
			status: row.status,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async listPartnerOrders(input: AdminListPartnerOrdersInput) {
		const filters: SQL[] = []

		if (input.status) {
			filters.push(eq(partnerOrders.status, input.status))
		}

		const q = input.q?.trim()
		if (q) {
			const like = `%${q}%`
			filters.push(
				or(
					ilike(partnerOrders.fullLegalBusinessName, like),
					ilike(partnerOrders.authorizedRepresentative, like),
					ilike(partnerOrders.email, like),
					ilike(partnerOrders.mobile, like),
					ilike(partnerOrders.address, like),
					ilike(partnerOrders.whiteLabelPreferredDomain, like),
					ilike(partnerOrders.apiPreferredDomain, like),
					ilike(partnerOrders.apiSystemForIntegration, like)
				)!
			)
		}

		const where = filters.length > 0 ? and(...filters) : undefined

		const [countRow] = await db.select({ n: count() }).from(partnerOrders).where(where)
		const rows = await db
			.select()
			.from(partnerOrders)
			.where(where)
			.orderBy(desc(partnerOrders.createdAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => this.toAdminPartnerOrder(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getPartnerOrder(id: number) {
		const [row] = await db.select().from(partnerOrders).where(eq(partnerOrders.id, id)).limit(1)
		if (!row) {
			throw new NotFoundException(`Partner order ${id} not found`)
		}

		return this.toAdminPartnerOrder(row)
	}

	async updatePartnerOrderStatus(
		id: number,
		status: AdminPartnerOrder["status"],
		actorUserId: string
	) {
		const [existing] = await db
			.select()
			.from(partnerOrders)
			.where(eq(partnerOrders.id, id))
			.limit(1)
		if (!existing) {
			throw new NotFoundException(`Partner order ${id} not found`)
		}

		const [updated] = await db
			.update(partnerOrders)
			.set({ status, updatedAt: new Date() })
			.where(eq(partnerOrders.id, id))
			.returning()

		if (!updated) {
			throw new NotFoundException(`Partner order ${id} not found`)
		}

		await this.insertAudit(
			actorUserId,
			"admin_partner_order_status_updated",
			"partner_orders",
			String(id),
			{
				from: existing.status,
				to: status,
			}
		)

		return this.toAdminPartnerOrder(updated)
	}

	async listSubOrgs(ctx?: QlegalSessionContext | null) {
		const scope = tenantSubOrgIds(ctx)
		if (scope && scope.length === 0) return []
		const rows = await db
			.select()
			.from(subOrgs)
			.where(
				scope
					? and(isNull(subOrgs.deletedAt), inArray(subOrgs.id, scope))
					: isNull(subOrgs.deletedAt)
			)
			.orderBy(subOrgs.name)
		return Promise.all(rows.map(r => this.toSubOrgDto(r)))
	}

	async getDoconchainParentOrg() {
		return this.dc.fetchParentOrganizationOverview()
	}

	async listDoconchainSubOrgs(ctx?: QlegalSessionContext | null) {
		const orgs = await this.dc.fetchSubOrganizations()
		const scope = tenantSubOrgIds(ctx)
		const scopedOrgs = await this.filterDoconchainOrgsForTenant(orgs, scope)
		let credentialsByUuid = new Map<string, StoredDoconchainSubOrgCredential>()
		try {
			credentialsByUuid = await this.doconchainCredentialMap(scopedOrgs)
		} catch (err) {
			this.log.warn(
				`Failed to load stored DocOnChain credentials while listing sub-orgs: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
		return scopedOrgs.map(org =>
			this.toAdminDoconchainSubOrg(org, credentialsByUuid.get(org.uuid) ?? null)
		)
	}

	private async filterDoconchainOrgsForTenant(
		orgs: DoconchainSubOrgFromAdapter[],
		scope: string[] | null
	): Promise<DoconchainSubOrgFromAdapter[]> {
		if (!scope) return orgs
		if (scope.length === 0) return []
		const allowed = await db
			.select({ uuid: doconchainSubOrgInvites.subOrganizationUuid })
			.from(doconchainSubOrgInvites)
			.where(inArray(doconchainSubOrgInvites.qlegalSubOrgId, scope))
		const allowedSet = new Set(allowed.map(r => r.uuid))
		return orgs.filter(org => allowedSet.has(org.uuid))
	}

	async listDoconchainSubOrgTypes() {
		return this.dc.fetchSubOrganizationTypes()
	}

	async createDoconchainSubOrg(
		input: {
			name: string
			address: string
			subOrganizationTypeName: string
			adminName: string
			adminEmail: string
			photo?: { filename: string; contentType: string; base64: string }
		},
		actorUserId: string
	) {
		const adminName = input.adminName.trim()
		const adminEmail = input.adminEmail.trim().toLowerCase()
		if (!adminName || !adminEmail) {
			throw new BadRequestException("Admin name and email are required")
		}

		const [existingUser] = await db
			.select({ id: users.id })
			.from(users)
			.where(sql`lower(${users.email}) = ${adminEmail}`)
			.limit(1)
		if (existingUser) {
			throw new BadRequestException(
				"A user with this email already exists. Choose a unique work email for the sub-org admin."
			)
		}
		if (!env.DATA_ENCRYPTION_KEY?.trim()) {
			throw new BadRequestException(
				"DATA_ENCRYPTION_KEY is required before creating DocOnChain sub-organizations."
			)
		}

		const created = await this.dc.createSubOrganization(input)
		const credential = await this.upsertDoconchainCredential(created)
		const hasClientCredentials = Boolean(credential)
		const { token, tokenHash } = newSubOrgAdminInviteToken()
		const now = new Date()
		const expiresAt = new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS)
		const adminUserId = randomUUID()
		const dcInviteToken = randomBytes(24).toString("base64url")

		const provisioned = await db.transaction(async tx => {
			await tx.insert(users).values({
				id: adminUserId,
				name: adminName,
				email: adminEmail,
				emailVerified: true,
				platformRole: "sub_org_admin",
				createdAt: now,
				updatedAt: now,
			})

			const [firm] = await tx
				.insert(subOrgs)
				.values({
					ownerId: adminUserId,
					name: created.name.trim() || input.name.trim(),
					kind: "firm",
					createdAt: now,
					updatedAt: now,
				})
				.returning()
			if (!firm) throw new Error("Failed to create Quanby firm sub-organization")

			const [existingInvite] = await tx
				.select()
				.from(doconchainSubOrgInvites)
				.where(eq(doconchainSubOrgInvites.subOrganizationUuid, created.uuid))
				.limit(1)

			if (existingInvite) {
				await tx
					.update(doconchainSubOrgInvites)
					.set({
						doconchainOrganizationId: created.id,
						qlegalSubOrgId: firm.id,
						name: created.name,
						token: existingInvite.revokedAt ? dcInviteToken : existingInvite.token,
						createdByUserId: actorUserId,
						updatedAt: now,
						revokedAt: null,
					})
					.where(eq(doconchainSubOrgInvites.id, existingInvite.id))
			} else {
				await tx.insert(doconchainSubOrgInvites).values({
					subOrganizationUuid: created.uuid,
					doconchainOrganizationId: created.id,
					qlegalSubOrgId: firm.id,
					name: created.name,
					token: dcInviteToken,
					createdByUserId: actorUserId,
					createdAt: now,
					updatedAt: now,
				})
			}

			await tx.insert(subOrgAdminInvites).values({
				userId: adminUserId,
				subOrgId: firm.id,
				email: adminEmail,
				tokenHash,
				expiresAt,
				createdAt: now,
				updatedAt: now,
			})

			return { qlegalSubOrgId: firm.id }
		})

		await this.sendSubOrgAdminInviteEmail({
			email: adminEmail,
			name: adminName,
			orgName: created.name,
			token,
		})

		await this.insertAudit(
			actorUserId,
			"admin_doconchain_sub_org_created",
			"doconchain_sub_orgs",
			created.uuid || created.id,
			{
				uuid: created.uuid,
				name: created.name,
				type: created.type,
				hasClientCredentials,
				adminUserId,
				qlegalSubOrgId: provisioned.qlegalSubOrgId,
				inviteEmail: adminEmail,
			}
		)
		return {
			...this.toAdminDoconchainSubOrg(created, credential),
			inviteEmail: adminEmail,
			qlegalSubOrgId: provisioned.qlegalSubOrgId,
			adminUserId,
		}
	}

	async getDoconchainSubOrgCredentials(
		subOrganizationUuid: string,
		ctx?: QlegalSessionContext | null
	) {
		await this.assertDoconchainUuidInTenant(subOrganizationUuid, ctx)
		const row = await this.findDoconchainCredential(subOrganizationUuid)
		return {
			subOrganizationUuid: row.subOrganizationUuid,
			name: row.name,
			clientKey: row.clientKey,
			clientSecretMasked: this.storedDoconchainSecretMask(row.clientSecretLast4),
			hasClientSecret: Boolean(row.clientSecretEncrypted?.trim()),
		}
	}

	async revealDoconchainSubOrgSecret(input: { id: string }, actorUserId: string) {
		const row = await this.findDoconchainCredential(input.id)
		const clientSecret = decryptEnvelopeString(row.clientSecretEncrypted, env.DATA_ENCRYPTION_KEY)
		await this.insertAudit(
			actorUserId,
			"admin_doconchain_sub_org_secret_revealed",
			"doconchain_sub_org_credentials",
			row.subOrganizationUuid,
			{
				doconchainOrganizationId: row.doconchainOrganizationId,
				name: row.name,
				clientKey: row.clientKey,
			}
		)
		return {
			id: row.subOrganizationUuid,
			clientId: row.clientKey || null,
			clientSecret,
		}
	}

	async transferDoconchainCreditsToSubOrg(
		input: { subOrganizationUuid: string; credits: number },
		actorUserId: string
	) {
		const result = await this.dc.transferCreditsToSubOrganization({
			subOrganizationUuid: input.subOrganizationUuid,
			credits: input.credits,
		})
		await this.insertAudit(
			actorUserId,
			"admin_doconchain_credits_transferred_to_sub_org",
			"doconchain_sub_orgs",
			input.subOrganizationUuid,
			{
				subOrganizationUuid: input.subOrganizationUuid,
				credits: input.credits,
				transferredCredits: result.transferredCredits,
				remainingCredits: result.remainingCredits,
				parentOrgUuid: result.parentOrgUuid,
			}
		)
		return result
	}

	async ensureDoconchainSubOrgInvite(
		input: {
			subOrganizationUuid: string
			doconchainOrganizationId: string
			name: string
		},
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	) {
		const uuid = input.subOrganizationUuid.trim()
		const orgId = input.doconchainOrganizationId.trim()
		const name = input.name.trim()
		if (!uuid || !orgId || !name) {
			throw new BadRequestException("Sub-organization uuid, id, and name are required")
		}
		await this.assertDoconchainUuidInTenant(uuid, ctx)

		const [existing] = await db
			.select()
			.from(doconchainSubOrgInvites)
			.where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
			.limit(1)

		if (existing && !existing.revokedAt) {
			const qlegalSubOrgId = await this.ensureQlegalFirmSubOrgForDoconchainInvite(
				name,
				actorUserId,
				existing.qlegalSubOrgId
			)
			if (qlegalSubOrgId !== existing.qlegalSubOrgId) {
				const now = new Date()
				await db
					.update(doconchainSubOrgInvites)
					.set({ qlegalSubOrgId, updatedAt: now })
					.where(eq(doconchainSubOrgInvites.id, existing.id))
			}
			return {
				subOrganizationUuid: existing.subOrganizationUuid,
				doconchainOrganizationId: existing.doconchainOrganizationId,
				name: existing.name,
				token: existing.token,
				inviteUrl: `${publicAppUrl()}/join/dc/${existing.token}`,
				createdAt: existing.createdAt.toISOString(),
			}
		}

		const qlegalSubOrgId = await this.ensureQlegalFirmSubOrgForDoconchainInvite(
			name,
			actorUserId,
			null
		)
		const token = randomBytes(24).toString("base64url")
		const now = new Date()

		if (existing?.revokedAt) {
			const [row] = await db
				.update(doconchainSubOrgInvites)
				.set({
					doconchainOrganizationId: orgId,
					qlegalSubOrgId,
					name,
					token,
					createdByUserId: actorUserId,
					updatedAt: now,
					revokedAt: null,
				})
				.where(eq(doconchainSubOrgInvites.id, existing.id))
				.returning()
			if (!row) throw new Error("Failed to renew invite")
			await this.insertAudit(
				actorUserId,
				"admin_doconchain_sub_org_invite_renewed",
				"doconchain_sub_org_invites",
				row.id,
				{ subOrganizationUuid: uuid }
			)
			return {
				subOrganizationUuid: row.subOrganizationUuid,
				doconchainOrganizationId: row.doconchainOrganizationId,
				name: row.name,
				token: row.token,
				inviteUrl: `${publicAppUrl()}/join/dc/${row.token}`,
				createdAt: row.createdAt.toISOString(),
			}
		}

		const [row] = await db
			.insert(doconchainSubOrgInvites)
			.values({
				subOrganizationUuid: uuid,
				doconchainOrganizationId: orgId,
				qlegalSubOrgId,
				name,
				token,
				createdByUserId: actorUserId,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new Error("Failed to create invite")
		await this.insertAudit(
			actorUserId,
			"admin_doconchain_sub_org_invite_created",
			"doconchain_sub_org_invites",
			row.id,
			{ subOrganizationUuid: uuid }
		)
		return {
			subOrganizationUuid: row.subOrganizationUuid,
			doconchainOrganizationId: row.doconchainOrganizationId,
			name: row.name,
			token: row.token,
			inviteUrl: `${publicAppUrl()}/join/dc/${row.token}`,
			createdAt: row.createdAt.toISOString(),
		}
	}

	async resendSubOrgAdminInvite(
		subOrganizationUuid: string,
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	) {
		const uuid = subOrganizationUuid.trim()
		await this.assertDoconchainUuidInTenant(uuid, ctx)

		const [dcInvite] = await db
			.select()
			.from(doconchainSubOrgInvites)
			.where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
			.limit(1)
		if (!dcInvite?.qlegalSubOrgId) {
			throw new NotFoundException("No Quanby sub-organization is linked to this DocOnChain org")
		}

		const [invite] = await db
			.select()
			.from(subOrgAdminInvites)
			.where(eq(subOrgAdminInvites.subOrgId, dcInvite.qlegalSubOrgId))
			.limit(1)
		if (!invite) {
			throw new NotFoundException("No sub-org admin invite exists for this organization")
		}
		if (invite.acceptedAt) {
			throw new BadRequestException("This invite has already been accepted")
		}

		const [adminUser] = await db.select().from(users).where(eq(users.id, invite.userId)).limit(1)
		if (!adminUser) throw new NotFoundException("Sub-org admin user not found")

		const { token, tokenHash } = newSubOrgAdminInviteToken()
		const now = new Date()
		await db
			.update(subOrgAdminInvites)
			.set({
				tokenHash,
				expiresAt: new Date(now.getTime() + SUB_ORG_ADMIN_INVITE_TTL_MS),
				updatedAt: now,
			})
			.where(eq(subOrgAdminInvites.id, invite.id))

		await this.sendSubOrgAdminInviteEmail({
			email: invite.email,
			name: adminUser.name,
			orgName: dcInvite.name,
			token,
		})
		await this.insertAudit(
			actorUserId,
			"admin_sub_org_admin_invite_resent",
			"sub_org_admin_invites",
			invite.id,
			{ subOrganizationUuid: uuid, email: invite.email }
		)
		return { ok: true as const, inviteEmail: invite.email }
	}

	private async ensureQlegalFirmSubOrgForDoconchainInvite(
		name: string,
		actorUserId: string,
		existingQlegalSubOrgId: string | null
	): Promise<string> {
		if (existingQlegalSubOrgId) {
			const [existing] = await db
				.select()
				.from(subOrgs)
				.where(eq(subOrgs.id, existingQlegalSubOrgId))
				.limit(1)
			if (existing && !existing.deletedAt) return existing.id
		}

		const now = new Date()
		const [row] = await db
			.insert(subOrgs)
			.values({
				ownerId: actorUserId,
				name: name.trim(),
				kind: "firm",
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new Error("Failed to create Quanby firm sub-organization for invite")
		return row.id
	}

	async deleteDoconchainSubOrg(subOrganizationUuid: string, actorUserId: string) {
		const uuid = subOrganizationUuid.trim()
		const result = await this.dc.deleteSubOrganization(uuid)
		await db
			.delete(doconchainSubOrgCredentials)
			.where(eq(doconchainSubOrgCredentials.subOrganizationUuid, uuid))
		await db
			.delete(doconchainSubOrgInvites)
			.where(eq(doconchainSubOrgInvites.subOrganizationUuid, uuid))
		await this.insertAudit(
			actorUserId,
			"admin_doconchain_sub_org_deleted",
			"doconchain_sub_orgs",
			uuid,
			{ uuid, message: result.message }
		)
		return { ok: true as const, message: result.message }
	}

	async listDoconchainSubOrgMembers(
		subOrganizationUuid: string,
		ctx?: QlegalSessionContext | null
	) {
		await this.assertDoconchainUuidInTenant(subOrganizationUuid, ctx)
		const members = await this.dc.fetchSubOrganizationMembers(subOrganizationUuid)
		const parentOrgEmail = doconchainOrgEmailFallback()?.trim().toLowerCase() ?? ""
		const qlegalEmails = await this.qlegalMemberEmailsForDoconchainUuid(subOrganizationUuid)
		// Hide Owner + parent-org service account (they appear when DC nests the creator under the sub-org).
		return members
			.filter(m => {
				const role = (m.role ?? "").trim().toLowerCase()
				if (role === "owner") return false
				const email = (m.email ?? "").trim().toLowerCase()
				if (parentOrgEmail && email === parentOrgEmail) return false
				return true
			})
			.map(m => ({
				...m,
				qlegalMember: qlegalEmails.has((m.email ?? "").trim().toLowerCase()),
			}))
	}

	private async qlegalMemberEmailsForDoconchainUuid(
		subOrganizationUuid: string
	): Promise<Set<string>> {
		try {
			const [invite] = await db
				.select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
				.from(doconchainSubOrgInvites)
				.where(eq(doconchainSubOrgInvites.subOrganizationUuid, subOrganizationUuid.trim()))
				.limit(1)
			if (!invite?.qlegalSubOrgId) return new Set()
			const rows = await db
				.select({ email: users.email })
				.from(enpProfiles)
				.innerJoin(users, eq(enpProfiles.userId, users.id))
				.where(eq(enpProfiles.subOrgId, invite.qlegalSubOrgId))
			return new Set(rows.map(row => row.email.trim().toLowerCase()).filter(Boolean))
		} catch {
			return new Set()
		}
	}

	async deleteDoconchainSubOrgMember(
		input: { subOrganizationUuid: string; subOrgMemberId: string },
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	) {
		await this.assertDoconchainUuidInTenant(input.subOrganizationUuid, ctx)
		const parentOrganizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
		if (!parentOrganizationId) {
			throw new Error("DOCONCHAIN_ORGANIZATION_ID is required to return members to the parent org")
		}
		const members = await this.dc.fetchSubOrganizationMembers(input.subOrganizationUuid)
		const target = members.find(m => m.id === input.subOrgMemberId)
		if (target && (target.role ?? "").trim().toLowerCase() === "owner") {
			throw new Error("Cannot remove the Owner of a DocOnChain sub-organization")
		}
		// Prefer move-to-parent over hard delete so membership returns to Quanby parent org.
		await this.dc.moveOrganizationMember({
			memberId: input.subOrgMemberId,
			organizationId: parentOrganizationId,
			role: "Member",
		})
		await this.insertAudit(
			actorUserId,
			"admin_doconchain_sub_org_member_returned_to_parent",
			"doconchain_org_members",
			input.subOrgMemberId,
			{
				subOrganizationUuid: input.subOrganizationUuid,
				parentOrganizationId,
				email: target?.email ?? null,
			}
		)
		return { ok: true as const }
	}

	async moveDoconchainOrgMember(
		input: { email: string; organizationId: string; role: string },
		actorUserId: string,
		ctx?: QlegalSessionContext | null
	) {
		try {
			await this.assertDoconchainOrgIdInTenant(input.organizationId, ctx)
			const email = input.email.trim().toLowerCase()
			const role = input.role?.trim() || "Member"
			const target = await this.resolveDoconchainSubOrgTarget(input.organizationId)
			if (!target) {
				throw new ORPCError("NOT_FOUND", {
					message: "DocOnChain sub-organization not found",
				})
			}

			try {
				const existing = await this.dc.fetchSubOrganizationMembers(target.uuid)
				const already = existing.find(m => m.email.trim().toLowerCase() === email)
				if (already?.id) {
					return {
						id: already.id,
						organizationId: target.id,
						role: already.role,
						email: already.email,
						name: already.name,
						status: already.status,
					}
				}
			} catch (err) {
				this.log.warn(
					`Could not list members of ${target.uuid} before transfer: ${
						err instanceof Error ? err.message : String(err)
					}`
				)
			}

			const { firstName, lastName } = namesFromEmail(email)
			await this.dc.joinMemberToDoconchainSubOrganization({
				email,
				firstName,
				lastName,
				role,
				doconchainOrganizationId: target.id,
				subOrganizationUuid: target.uuid,
			})

			const members = await this.dc.fetchSubOrganizationMembers(target.uuid).catch(() => [])
			const moved = members.find(m => m.email.trim().toLowerCase() === email)
			const [invite] = await db
				.select({ qlegalSubOrgId: doconchainSubOrgInvites.qlegalSubOrgId })
				.from(doconchainSubOrgInvites)
				.where(eq(doconchainSubOrgInvites.subOrganizationUuid, target.uuid))
				.limit(1)
			if (invite?.qlegalSubOrgId) {
				await this.doconchainInvites.attachExistingEnpByEmail(email, invite.qlegalSubOrgId)
			}
			await this.insertAudit(
				actorUserId,
				"admin_doconchain_member_moved",
				"doconchain_org_members",
				moved?.id ?? email,
				{
					organizationId: target.id,
					subOrganizationUuid: target.uuid,
					role,
					email,
				}
			)
			return {
				id: moved?.id ?? email,
				organizationId: target.id,
				role: moved?.role ?? role,
				email: moved?.email ?? email,
				name: moved?.name ?? null,
				status: moved?.status ?? null,
			}
		} catch (error) {
			if (error instanceof ORPCError) throw error
			if (
				error instanceof BadRequestException ||
				error instanceof ForbiddenException ||
				error instanceof NotFoundException
			) {
				throw error
			}
			const message = error instanceof Error ? error.message : String(error)
			this.log.error(`moveDoconchainOrgMember failed: ${message}`)
			throw new ORPCError("BAD_REQUEST", {
				message: message || "Failed to transfer member",
			})
		}
	}

	private async resolveDoconchainSubOrgTarget(
		organizationId: string
	): Promise<{ id: string; uuid: string; name: string } | null> {
		const id = organizationId.trim()
		if (!id) return null
		try {
			const orgs = await this.dc.fetchSubOrganizations()
			const listed = orgs.find(org => org.id === id || org.uuid === id)
			if (listed) return { id: listed.id, uuid: listed.uuid, name: listed.name }
		} catch (err) {
			this.log.warn(
				`Failed to list DocOnChain sub-orgs while resolving ${id}: ${
					err instanceof Error ? err.message : String(err)
				}`
			)
		}
		const [invite] = await db
			.select({
				id: doconchainSubOrgInvites.doconchainOrganizationId,
				uuid: doconchainSubOrgInvites.subOrganizationUuid,
				name: doconchainSubOrgInvites.name,
			})
			.from(doconchainSubOrgInvites)
			.where(
				or(
					eq(doconchainSubOrgInvites.doconchainOrganizationId, id),
					eq(doconchainSubOrgInvites.subOrganizationUuid, id)
				)
			)
			.limit(1)
		return invite ?? null
	}

	async createSubOrg(
		input: { ownerUserId: string; name: string; kind: "personal" | "firm" },
		actorUserId: string
	) {
		const [owner] = await db.select().from(users).where(eq(users.id, input.ownerUserId)).limit(1)
		if (!owner || owner.deletedAt) throw new NotFoundException("Owner user not found")

		const now = new Date()
		const [row] = await db
			.insert(subOrgs)
			.values({
				ownerId: input.ownerUserId,
				name: input.name,
				kind: input.kind,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create sub-org" })
		await this.insertAudit(actorUserId, "admin_sub_org_created", "sub_orgs", row.id, {
			ownerId: input.ownerUserId,
		})
		return this.toSubOrgDto(row)
	}

	async updateSubOrg(input: { id: string; name?: string }, actorUserId: string) {
		const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.id)).limit(1)
		if (!existing || existing.deletedAt) throw new NotFoundException("Sub-organization not found")
		const now = new Date()
		const patch: Partial<typeof subOrgs.$inferInsert> = { updatedAt: now }
		if (input.name !== undefined) patch.name = input.name
		const [row] = await db.update(subOrgs).set(patch).where(eq(subOrgs.id, input.id)).returning()
		if (!row) throw new NotFoundException("Sub-organization not found")
		await this.insertAudit(actorUserId, "admin_sub_org_updated", "sub_orgs", row.id, {
			name: input.name,
		})
		return this.toSubOrgDto(row)
	}

	async softDeleteSubOrg(subOrgId: string, actorUserId: string) {
		const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, subOrgId)).limit(1)
		if (!existing || existing.deletedAt) throw new NotFoundException("Sub-organization not found")
		const now = new Date()
		await db.update(subOrgs).set({ deletedAt: now, updatedAt: now }).where(eq(subOrgs.id, subOrgId))
		await this.insertAudit(actorUserId, "admin_sub_org_soft_deleted", "sub_orgs", subOrgId, {})
		return { ok: true as const }
	}

	async registryOversight() {
		const acts = await db.select().from(registryActs)
		const byEnp = new Map<
			string,
			{ total: number; pending: number; failed: number; lastActivity: Date | null }
		>()
		for (const a of acts) {
			const cur = byEnp.get(a.enpUserId) ?? {
				total: 0,
				pending: 0,
				failed: 0,
				lastActivity: null,
			}
			cur.total++
			if (!terminalSc.includes(a.scStatus)) cur.pending++
			if (a.scStatus === "sync_failed" || a.scStatus === "rejected") cur.failed++
			const activityAt = a.updatedAt ?? a.executedAt
			if (!cur.lastActivity || activityAt > cur.lastActivity) {
				cur.lastActivity = activityAt
			}
			byEnp.set(a.enpUserId, cur)
		}

		const enpUserIds = [...byEnp.keys()]
		const enpByUserId = new Map<string, typeof enpProfiles.$inferSelect>()
		if (enpUserIds.length > 0) {
			const enpRows = await db
				.select()
				.from(enpProfiles)
				.where(inArray(enpProfiles.userId, enpUserIds))
			for (const row of enpRows) {
				enpByUserId.set(row.userId, row)
			}
		}

		const out = []
		for (const [enpUserId, stats] of byEnp) {
			const [u] = await db
				.select({ name: users.name })
				.from(users)
				.where(eq(users.id, enpUserId))
				.limit(1)
			const enp = enpByUserId.get(enpUserId)
			out.push({
				enpUserId,
				enpName: u?.name ?? "Unknown",
				totalActs: stats.total,
				pendingScActs: stats.pending,
				failedScActs: stats.failed,
				lastActivityAt: stats.lastActivity?.toISOString() ?? null,
				commissionStatus: deriveEnpCommissionRecordStatus(enp),
			})
		}
		return out.sort((a, b) => b.totalActs - a.totalActs)
	}

	async cancellationAnalytics(
		input: AdminCancellationAnalyticsInput
	): Promise<AdminCancellationAnalytics> {
		const from = new Date(input.from)
		const to = new Date(input.to)
		if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
			throw new ORPCError("BAD_REQUEST", { message: "Invalid from/to date range" })
		}
		if (from > to) {
			throw new ORPCError("BAD_REQUEST", { message: "`from` must be on or before `to`" })
		}

		const rangeEnd = new Date(to)
		rangeEnd.setHours(23, 59, 59, 999)

		const filters = [
			eq(appointments.status, "cancelled"),
			gte(appointments.updatedAt, from),
			lte(appointments.updatedAt, rangeEnd),
		]
		if (input.cancelledBy === "client" || input.cancelledBy === "enp") {
			filters.push(eq(appointments.cancelledBy, input.cancelledBy))
		}

		const rows = await db
			.select({
				id: appointments.id,
				title: appointments.title,
				scheduledAt: appointments.scheduledAt,
				updatedAt: appointments.updatedAt,
				cancelledBy: appointments.cancelledBy,
				declineReason: appointments.declineReason,
				cancelReasonCode: appointments.cancelReasonCode,
				clientUserId: appointments.clientUserId,
				enpUserId: appointments.enpUserId,
			})
			.from(appointments)
			.where(and(...filters))
			.orderBy(desc(appointments.updatedAt))

		const totals = { all: 0, client: 0, enp: 0 }
		const breakdownMap = new Map<
			string,
			{ code: string; cancelledBy: "client" | "enp"; count: number }
		>()
		const trendMap = new Map<string, { clientCount: number; enpCount: number }>()

		for (const row of rows) {
			const cancelledBy = row.cancelledBy === "enp" ? "enp" : "client"
			totals.all++
			if (cancelledBy === "client") totals.client++
			else totals.enp++

			const code = resolveCancelReasonCodeFromStored({
				cancelledBy,
				declineReason: row.declineReason,
				cancelReasonCode: row.cancelReasonCode,
			})
			const key = `${cancelledBy}:${code}`
			const cur = breakdownMap.get(key) ?? { code, cancelledBy, count: 0 }
			cur.count++
			breakdownMap.set(key, cur)

			const day = row.updatedAt.toISOString().slice(0, 10)
			const trend = trendMap.get(day) ?? { clientCount: 0, enpCount: 0 }
			if (cancelledBy === "client") trend.clientCount++
			else trend.enpCount++
			trendMap.set(day, trend)
		}

		const reasonBreakdown = [...breakdownMap.values()]
			.map(item => ({
				code: item.code,
				label: labelForCancelReasonCode(item.code, item.cancelledBy),
				cancelledBy: item.cancelledBy,
				count: item.count,
			}))
			.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

		const trend: AdminCancellationAnalytics["trend"] = []
		const cursor = new Date(from)
		cursor.setHours(0, 0, 0, 0)
		const endDay = new Date(to)
		endDay.setHours(0, 0, 0, 0)
		while (cursor <= endDay) {
			const date = cursor.toISOString().slice(0, 10)
			const point = trendMap.get(date) ?? { clientCount: 0, enpCount: 0 }
			trend.push({ date, ...point })
			cursor.setDate(cursor.getDate() + 1)
		}

		const recentRows = rows.slice(0, 25)
		const userIds = [
			...new Set(recentRows.flatMap(r => [r.clientUserId, r.enpUserId].filter(Boolean))),
		]
		const nameById = new Map<string, string>()
		if (userIds.length > 0) {
			const nameRows = await db
				.select({ id: users.id, name: users.name })
				.from(users)
				.where(inArray(users.id, userIds))
			for (const u of nameRows) {
				nameById.set(u.id, u.name)
			}
		}

		const recent = recentRows.map(row => {
			const cancelledBy: "client" | "enp" = row.cancelledBy === "enp" ? "enp" : "client"
			const reasonCode = resolveCancelReasonCodeFromStored({
				cancelledBy,
				declineReason: row.declineReason,
				cancelReasonCode: row.cancelReasonCode,
			})
			return {
				id: row.id,
				title: row.title,
				scheduledAt: row.scheduledAt.toISOString(),
				cancelledAt: row.updatedAt.toISOString(),
				cancelledBy,
				reasonCode,
				reasonLabel: labelForCancelReasonCode(reasonCode, cancelledBy),
				reasonText: row.declineReason ?? null,
				clientName: nameById.get(row.clientUserId) ?? null,
				enpName: nameById.get(row.enpUserId) ?? null,
			}
		})

		return { totals, reasonBreakdown, trend, recent }
	}

	private toChatbotKnowledgeItem(
		row: typeof chatbotKnowledgeItems.$inferSelect
	): ChatbotKnowledgeItem {
		return {
			id: row.id,
			section: row.section,
			kind: row.kind,
			heading: row.heading,
			question: row.question,
			answerText: row.answerText,
			source: row.source,
			isFeatured: row.isFeatured,
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
		}
	}

	async listChatbotKnowledgeItems(input: AdminListChatbotKnowledgeInput) {
		const filters: SQL[] = []

		if (input.section) {
			filters.push(eq(chatbotKnowledgeItems.section, input.section))
		}
		if (input.kind) {
			filters.push(eq(chatbotKnowledgeItems.kind, input.kind))
		}
		const q = input.q?.trim()
		if (q) {
			const like = `%${q}%`
			filters.push(
				or(
					ilike(chatbotKnowledgeItems.heading, like),
					ilike(chatbotKnowledgeItems.answerText, like)
				)!
			)
		}

		const where = filters.length > 0 ? and(...filters) : undefined

		const [countRow] = await db.select({ n: count() }).from(chatbotKnowledgeItems).where(where)
		const rows = await db
			.select()
			.from(chatbotKnowledgeItems)
			.where(where)
			.orderBy(desc(chatbotKnowledgeItems.updatedAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => this.toChatbotKnowledgeItem(row)),
			total: Number(countRow?.n ?? 0),
		}
	}

	async createChatbotKnowledgeItem(
		input: AdminCreateChatbotKnowledgeItemInput,
		actorUserId: string
	) {
		const [row] = await db
			.insert(chatbotKnowledgeItems)
			.values({
				section: input.section,
				kind: input.kind,
				heading: input.heading,
				question: input.question,
				answerText: input.answerText,
				source: "manual",
				createdBy: actorUserId,
				updatedBy: actorUserId,
			})
			.returning()

		await this.chatbotKnowledgeIndex.reembedItem(row!.id)
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_knowledge_created",
			"chatbot_knowledge_items",
			String(row!.id),
			{ section: row!.section, kind: row!.kind, heading: row!.heading }
		)
		return this.toChatbotKnowledgeItem(row!)
	}

	async updateChatbotKnowledgeItem(
		input: AdminUpdateChatbotKnowledgeItemInput,
		actorUserId: string
	) {
		const [existing] = await db
			.select()
			.from(chatbotKnowledgeItems)
			.where(eq(chatbotKnowledgeItems.id, input.id))
			.limit(1)
		if (!existing) {
			throw new NotFoundException(`Chatbot knowledge item ${input.id} not found`)
		}

		const [updated] = await db
			.update(chatbotKnowledgeItems)
			.set({
				section: input.section,
				kind: input.kind,
				heading: input.heading,
				question: input.question,
				answerText: input.answerText,
				updatedBy: actorUserId,
				updatedAt: new Date(),
			})
			.where(eq(chatbotKnowledgeItems.id, input.id))
			.returning()

		await this.chatbotKnowledgeIndex.reembedItem(input.id)
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_knowledge_updated",
			"chatbot_knowledge_items",
			String(input.id),
			{
				section: { from: existing.section, to: updated!.section },
				answerText: { from: existing.answerText, to: updated!.answerText },
			}
		)
		return this.toChatbotKnowledgeItem(updated!)
	}

	async deleteChatbotKnowledgeItem(id: number, actorUserId: string): Promise<void> {
		const [existing] = await db
			.select({ id: chatbotKnowledgeItems.id })
			.from(chatbotKnowledgeItems)
			.where(eq(chatbotKnowledgeItems.id, id))
			.limit(1)
		if (!existing) {
			throw new NotFoundException(`Chatbot knowledge item ${id} not found`)
		}
		await db.delete(chatbotKnowledgeItems).where(eq(chatbotKnowledgeItems.id, id))
		this.chatbotKnowledgeIndex.removeItem(id)
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_knowledge_deleted",
			"chatbot_knowledge_items",
			String(id),
			{}
		)
	}

	async setChatbotKnowledgeItemFeatured(
		input: AdminSetChatbotKnowledgeItemFeaturedInput,
		actorUserId: string
	) {
		const [existing] = await db
			.select()
			.from(chatbotKnowledgeItems)
			.where(eq(chatbotKnowledgeItems.id, input.id))
			.limit(1)
		if (!existing) {
			throw new NotFoundException(`Chatbot knowledge item ${input.id} not found`)
		}

		if (input.isFeatured) {
			if (existing.kind !== "quick_answer") {
				throw new BadRequestException(
					"Only quick_answer items can be featured — they're the ones with a real question to show as a chip."
				)
			}
			if (!existing.isFeatured) {
				const [featuredCountRow] = await db
					.select({ n: count() })
					.from(chatbotKnowledgeItems)
					.where(eq(chatbotKnowledgeItems.isFeatured, true))
				if (Number(featuredCountRow?.n ?? 0) >= CHATBOT_FEATURED_QUESTION_LIMIT) {
					throw new BadRequestException(
						`Only ${CHATBOT_FEATURED_QUESTION_LIMIT} questions can be featured at once — unfeature one first.`
					)
				}
			}
		}

		const [updated] = await db
			.update(chatbotKnowledgeItems)
			.set({ isFeatured: input.isFeatured, updatedBy: actorUserId, updatedAt: new Date() })
			.where(eq(chatbotKnowledgeItems.id, input.id))
			.returning()

		await this.chatbotKnowledgeIndex.reembedItem(input.id)
		await this.insertAudit(
			actorUserId,
			input.isFeatured ? "admin_chatbot_knowledge_featured" : "admin_chatbot_knowledge_unfeatured",
			"chatbot_knowledge_items",
			String(input.id),
			{}
		)
		return this.toChatbotKnowledgeItem(updated!)
	}

	async listChatbotConversations(input: AdminListChatbotConversationsInput) {
		const [countRow] = await db.select({ n: count() }).from(chatbotConversations)
		const rows = await db
			.select({
				id: chatbotConversations.id,
				sessionId: chatbotConversations.sessionId,
				ip: chatbotConversations.ip,
				startedAt: chatbotConversations.startedAt,
				lastMessageAt: chatbotConversations.lastMessageAt,
				messageCount: count(chatbotMessages.id),
			})
			.from(chatbotConversations)
			.leftJoin(chatbotMessages, eq(chatbotMessages.conversationId, chatbotConversations.id))
			.groupBy(chatbotConversations.id)
			.orderBy(desc(chatbotConversations.lastMessageAt))
			.limit(input.limit)
			.offset(input.offset)

		return {
			items: rows.map(row => ({
				id: row.id,
				sessionId: row.sessionId,
				ip: row.ip,
				startedAt: row.startedAt.toISOString(),
				lastMessageAt: row.lastMessageAt.toISOString(),
				messageCount: Number(row.messageCount),
			})),
			total: Number(countRow?.n ?? 0),
		}
	}

	async getChatbotConversation(id: number): Promise<ChatbotConversationDetail> {
		const [conversation] = await db
			.select()
			.from(chatbotConversations)
			.where(eq(chatbotConversations.id, id))
			.limit(1)
		if (!conversation) {
			throw new NotFoundException(`Chatbot conversation ${id} not found`)
		}

		const messages = await db
			.select()
			.from(chatbotMessages)
			.where(eq(chatbotMessages.conversationId, id))
			.orderBy(chatbotMessages.createdAt)

		return {
			id: conversation.id,
			sessionId: conversation.sessionId,
			ip: conversation.ip,
			startedAt: conversation.startedAt.toISOString(),
			lastMessageAt: conversation.lastMessageAt.toISOString(),
			messageCount: messages.length,
			messages: messages.map(m => ({
				id: m.id,
				role: m.role,
				content: m.content,
				section: m.section as ChatbotConversationDetail["messages"][number]["section"],
				matchedVia: m.matchedVia,
				createdAt: m.createdAt.toISOString(),
			})),
		}
	}

	private toChatbotOcrUpload(
		row: Pick<
			typeof chatbotOcrUploads.$inferSelect,
			"id" | "extractedText" | "status" | "createdAt"
		>
	): ChatbotOcrUpload {
		return {
			id: row.id,
			extractedText: row.extractedText,
			status: row.status,
			createdAt: row.createdAt.toISOString(),
		}
	}

	async extractChatbotOcrText(input: AdminChatbotOcrExtractInput): Promise<ChatbotOcrUpload> {
		if (!this.chatbotOpenai.isConfigured()) {
			throw new BadRequestException(
				"OCR extraction is unavailable — CHATBOT_OPENAI_API_KEY is not configured."
			)
		}

		let extractedText: string
		try {
			extractedText = await this.chatbotOpenai.extractTextFromImage(
				input.imageBase64,
				input.mimeType
			)
		} catch (error) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `Could not extract text from image: ${error instanceof Error ? error.message : String(error)}`,
			})
		}

		const [row] = await db
			.insert(chatbotOcrUploads)
			.values({
				imageData: input.imageBase64,
				mimeType: input.mimeType,
				extractedText,
				status: "pending",
			})
			.returning()
		return this.toChatbotOcrUpload(row!)
	}

	async listPendingChatbotOcrUploads(): Promise<ChatbotOcrUpload[]> {
		// Explicit columns only — must NOT select imageData/mimeType here. This query is
		// polled by the admin review UI and must not pull multi-MB image blobs out of
		// Postgres on every request; toChatbotOcrUpload never reads those fields anyway.
		const rows = await db
			.select({
				id: chatbotOcrUploads.id,
				extractedText: chatbotOcrUploads.extractedText,
				status: chatbotOcrUploads.status,
				createdAt: chatbotOcrUploads.createdAt,
			})
			.from(chatbotOcrUploads)
			.where(eq(chatbotOcrUploads.status, "pending"))
			.orderBy(desc(chatbotOcrUploads.createdAt))
		return rows.map(row => this.toChatbotOcrUpload(row))
	}

	async approveChatbotOcrUpload(input: AdminApproveChatbotOcrUploadInput, actorUserId: string) {
		const [upload] = await db
			.select()
			.from(chatbotOcrUploads)
			.where(eq(chatbotOcrUploads.id, input.id))
			.limit(1)
		if (!upload) {
			throw new NotFoundException(`OCR upload ${input.id} not found`)
		}
		if (upload.status !== "pending") {
			throw new BadRequestException(`OCR upload ${input.id} is already ${upload.status}`)
		}

		// Transactional: if the upload-status update fails after the knowledge item
		// insert, a retry would re-pass the pending-status guard above and create a
		// duplicate knowledge item.
		const knowledgeItem = await db.transaction(async tx => {
			const [inserted] = await tx
				.insert(chatbotKnowledgeItems)
				.values({
					section: input.section,
					kind: input.kind,
					heading: input.heading,
					question: input.question,
					answerText: input.editedText,
					source: "ocr",
					createdBy: actorUserId,
					updatedBy: actorUserId,
				})
				.returning()

			await tx
				.update(chatbotOcrUploads)
				.set({
					status: "approved",
					reviewedBy: actorUserId,
					knowledgeItemId: inserted!.id,
					// Source image no longer needed once review is done — only the
					// extracted text and the new knowledge item persist.
					imageData: null,
				})
				.where(eq(chatbotOcrUploads.id, input.id))

			return inserted!
		})

		// Kept outside the transaction — it does its own DB read plus a network call to
		// OpenAI for embeddings, and there's no reason to hold the knowledge-item
		// transaction open across that.
		await this.chatbotKnowledgeIndex.reembedItem(knowledgeItem.id)
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_ocr_approved",
			"chatbot_ocr_uploads",
			String(input.id),
			{ knowledgeItemId: knowledgeItem.id, section: knowledgeItem.section }
		)
		return this.toChatbotKnowledgeItem(knowledgeItem)
	}

	async discardChatbotOcrUpload(id: number, actorUserId: string): Promise<void> {
		const [upload] = await db
			.select({ id: chatbotOcrUploads.id })
			.from(chatbotOcrUploads)
			.where(eq(chatbotOcrUploads.id, id))
			.limit(1)
		if (!upload) {
			throw new NotFoundException(`OCR upload ${id} not found`)
		}
		await db
			.update(chatbotOcrUploads)
			.set({ status: "discarded", reviewedBy: actorUserId, imageData: null })
			.where(eq(chatbotOcrUploads.id, id))
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_ocr_discarded",
			"chatbot_ocr_uploads",
			String(id),
			{}
		)
	}

	private toChatbotDocumentUpload(
		row: Pick<
			typeof chatbotDocumentUploads.$inferSelect,
			"id" | "sourceType" | "fileName" | "extractedText" | "status" | "createdAt"
		>
	): ChatbotDocumentUpload {
		return {
			id: row.id,
			sourceType: row.sourceType,
			fileName: row.fileName,
			extractedText: row.extractedText,
			status: row.status,
			createdAt: row.createdAt.toISOString(),
		}
	}

	async extractChatbotDocumentText(
		input: AdminChatbotDocumentExtractInput
	): Promise<ChatbotDocumentUpload> {
		const sourceType = resolveDocumentSourceType(input.mimeType)
		if (!sourceType) {
			throw new BadRequestException(`Unsupported document MIME type "${input.mimeType}"`)
		}

		let extractedText: string
		try {
			const buffer = Buffer.from(input.fileBase64, "base64")
			extractedText = await extractDocumentText(buffer, sourceType)
		} catch (error) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: `Could not extract text from document: ${error instanceof Error ? error.message : String(error)}`,
			})
		}

		const [row] = await db
			.insert(chatbotDocumentUploads)
			.values({
				sourceType,
				fileName: input.fileName ?? null,
				extractedText,
				status: "pending",
			})
			.returning()
		return this.toChatbotDocumentUpload(row!)
	}

	async listPendingChatbotDocumentUploads(): Promise<ChatbotDocumentUpload[]> {
		const rows = await db
			.select({
				id: chatbotDocumentUploads.id,
				sourceType: chatbotDocumentUploads.sourceType,
				fileName: chatbotDocumentUploads.fileName,
				extractedText: chatbotDocumentUploads.extractedText,
				status: chatbotDocumentUploads.status,
				createdAt: chatbotDocumentUploads.createdAt,
			})
			.from(chatbotDocumentUploads)
			.where(eq(chatbotDocumentUploads.status, "pending"))
			.orderBy(desc(chatbotDocumentUploads.createdAt))
		return rows.map(row => this.toChatbotDocumentUpload(row))
	}

	async approveChatbotDocumentUpload(
		input: AdminApproveChatbotDocumentUploadInput,
		actorUserId: string
	) {
		const [upload] = await db
			.select({ id: chatbotDocumentUploads.id, status: chatbotDocumentUploads.status })
			.from(chatbotDocumentUploads)
			.where(eq(chatbotDocumentUploads.id, input.id))
			.limit(1)
		if (!upload) {
			throw new NotFoundException(`Document upload ${input.id} not found`)
		}
		if (upload.status !== "pending") {
			throw new BadRequestException(`Document upload ${input.id} is already ${upload.status}`)
		}

		const knowledgeItem = await db.transaction(async tx => {
			const [inserted] = await tx
				.insert(chatbotKnowledgeItems)
				.values({
					section: input.section,
					kind: input.kind,
					heading: input.heading,
					question: input.question,
					answerText: input.editedText,
					source: "manual",
					createdBy: actorUserId,
					updatedBy: actorUserId,
				})
				.returning()

			await tx
				.update(chatbotDocumentUploads)
				.set({ status: "approved", reviewedBy: actorUserId, knowledgeItemId: inserted!.id })
				.where(eq(chatbotDocumentUploads.id, input.id))

			return inserted!
		})

		await this.chatbotKnowledgeIndex.reembedItem(knowledgeItem.id)
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_document_approved",
			"chatbot_document_uploads",
			String(input.id),
			{ knowledgeItemId: knowledgeItem.id, section: knowledgeItem.section }
		)
		return this.toChatbotKnowledgeItem(knowledgeItem)
	}

	async discardChatbotDocumentUpload(id: number, actorUserId: string): Promise<void> {
		const [upload] = await db
			.select({ id: chatbotDocumentUploads.id })
			.from(chatbotDocumentUploads)
			.where(eq(chatbotDocumentUploads.id, id))
			.limit(1)
		if (!upload) {
			throw new NotFoundException(`Document upload ${id} not found`)
		}
		await db
			.update(chatbotDocumentUploads)
			.set({ status: "discarded", reviewedBy: actorUserId })
			.where(eq(chatbotDocumentUploads.id, id))
		await this.insertAudit(
			actorUserId,
			"admin_chatbot_document_discarded",
			"chatbot_document_uploads",
			String(id),
			{}
		)
	}
}
