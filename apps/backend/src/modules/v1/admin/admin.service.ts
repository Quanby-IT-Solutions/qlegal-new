import { ConflictException, Injectable, NotFoundException } from "@nestjs/common"
import { randomBytes, randomUUID } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { hashPassword } from "better-auth/crypto"
import { and, count, desc, eq, gte, inArray, isNull, lte, notInArray, or, sql } from "drizzle-orm"

import {
	labelForCancelReasonCode,
	resolveCancelReasonCodeFromStored,
	type AdminCancellationAnalytics,
	type AdminCancellationAnalyticsInput,
} from "@repo/contracts"
import {
	accounts,
	appointments,
	auditEvents,
	clientProfiles,
	enpProfiles,
	firmWallets,
	hypervergeTransactions,
	paymentIntents,
	registryActs,
	secretaryEnpAssignments,
	subOrgs,
	users,
} from "@repo/db/schema"

import { DoconchainAdapterService } from "@/services/doconchain/doconchain-adapter.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { deriveEnpCommissionRecordStatus } from "@/modules/v1/auth-profile/lib/derive-enp-commission-record-status"
import { normalizeScCommissionStatus } from "@/modules/v1/auth-profile/lib/enp-commission-validation"
import {
	persistEnpScCommissionStatus,
	syncEnpScCommissionStatusFromSc,
} from "@/modules/v1/auth-profile/lib/sync-enp-sc-commission-status"
import { softDeleteUserById } from "@/utils/user-soft-delete"

import {
	PaymentRefundService,
	type RefundExecutionResult,
} from "../payments/payment-refund.service"
import { PaymentsService } from "../payments/payments.service"
import { WalletService } from "../wallet/wallet.service"

function readTxnMeta(raw: unknown): { documentType?: string; reason?: string | null } {
	if (!raw || typeof raw !== "object") return {}
	const o = raw as Record<string, unknown>
	const documentType = typeof o.documentType === "string" ? o.documentType : undefined
	const reason = typeof o.reason === "string" ? o.reason : null
	return { documentType, reason }
}

type HypervergeApiStatus =
	| "not_started"
	| "pending"
	| "in_progress"
	| "approved"
	| "rejected"
	| "needs_review"
	| "expired"

function mapHypervergeToApi(
	db: "started" | "success" | "fail" | "needs_review"
): HypervergeApiStatus {
	switch (db) {
		case "started":
			return "in_progress"
		case "success":
			return "approved"
		case "fail":
			return "rejected"
		case "needs_review":
			return "needs_review"
		default:
			return "pending"
	}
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

function generateTemporaryPassword(): string {
	return `Ql-${randomBytes(9).toString("base64url")}-7a`
}

const terminalSc: Array<(typeof registryActs.$inferSelect)["scStatus"]> = ["synced", "rejected"]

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

@Injectable()
export class AdminService {
	constructor(
		private readonly payments: PaymentsService,
		private readonly paymentRefunds: PaymentRefundService,
		private readonly wallet: WalletService,
		private readonly doconchain: DoconchainAdapterService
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
		const ownerName = await this.ownerDisplayName(row.ownerId)
		const dcUuid = row.doconchainSubOrgUuid?.trim() || null
		let memberCount = await this.subOrgMemberCount(row)
		// Prefer DocOnChain roster when linked — matches the View members dialog.
		if (dcUuid) {
			try {
				const dcMembers = await this.doconchain.listSubOrganizationMembers(dcUuid)
				memberCount = dcMembers.length
			} catch {
				/* keep local tenancy count if DocOnChain is unavailable */
			}
		}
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
			doconchainSubOrgUuid: dcUuid,
			hasDoconchainApiCredentials: Boolean(
				row.doconchainClientKey?.trim() && row.doconchainClientSecret?.trim()
			),
			doconchainClientKey: row.doconchainClientKey?.trim() || null,
			doconchainClientSecret: row.doconchainClientSecret?.trim() || null,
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

	async getDashboardStats() {
		const now = new Date()
		const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

		const [userTotal] = await db.select({ n: count() }).from(users).where(isNull(users.deletedAt))
		const [enpTotal] = await db.select({ n: count() }).from(enpProfiles)
		const [clientTotal] = await db.select({ n: count() }).from(clientProfiles)
		const [hvPending] = await db
			.select({ n: count() })
			.from(hypervergeTransactions)
			.where(
				and(
					isNull(hypervergeTransactions.deletedAt),
					inArray(hypervergeTransactions.status, ["started", "needs_review"])
				)
			)
		const [orgActive] = await db
			.select({ n: count() })
			.from(subOrgs)
			.where(isNull(subOrgs.deletedAt))
		const [payTotal] = await db.select({ n: count() }).from(paymentIntents)
		const succeededPayments = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.status, "succeeded"))
		let revenueThisMonth = 0
		for (const p of succeededPayments) {
			const d = p.paidAt ?? p.createdAt
			if (d >= monthStart) revenueThisMonth += p.amount
		}

		return {
			totalUsers: Number(userTotal?.n ?? 0),
			totalEnps: Number(enpTotal?.n ?? 0),
			totalClients: Number(clientTotal?.n ?? 0),
			pendingVerifications: Number(hvPending?.n ?? 0),
			activeSubOrgs: Number(orgActive?.n ?? 0),
			totalPayments: Number(payTotal?.n ?? 0),
			revenueThisMonth,
		}
	}

	async listUsers() {
		const rows = await db.select().from(users).orderBy(desc(users.createdAt))
		const out: Array<{
			id: string
			email: string
			name: string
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
		}> = []

		for (const u of rows) {
			const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, u.id)).limit(1)
			const [client] = await db
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, u.id))
				.limit(1)
			const role = this.deriveAppRole(u.platformRole ?? "none", Boolean(enp), Boolean(client))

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
			})
		}
		return out
	}

	private async assertSecretaryUser(secretaryUserId: string) {
		const [secretary] = await db.select().from(users).where(eq(users.id, secretaryUserId)).limit(1)
		if (!secretary || secretary.platformRole !== "secretary") {
			throw new ORPCError("BAD_REQUEST", { message: "Secretary user not found" })
		}
		return secretary
	}

	private async assertEnpUser(enpUserId: string) {
		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, enpUserId))
			.limit(1)
		if (!enp) {
			throw new ORPCError("BAD_REQUEST", { message: "Assigned user must be an ENP" })
		}
		const [user] = await db.select().from(users).where(eq(users.id, enpUserId)).limit(1)
		if (!user || user.deletedAt) {
			throw new ORPCError("BAD_REQUEST", { message: "Assigned ENP user is inactive" })
		}
		return user
	}

	private async secretaryDto(secretaryUserId: string) {
		const [secretary] = await db.select().from(users).where(eq(users.id, secretaryUserId)).limit(1)
		if (!secretary || secretary.platformRole !== "secretary") {
			throw new NotFoundException(`Secretary ${secretaryUserId} not found`)
		}

		const rows = await db
			.select({
				id: secretaryEnpAssignments.id,
				enpUserId: secretaryEnpAssignments.enpUserId,
				enpName: users.name,
				enpEmail: users.email,
				deactivatedAt: secretaryEnpAssignments.deactivatedAt,
				createdAt: secretaryEnpAssignments.createdAt,
			})
			.from(secretaryEnpAssignments)
			.innerJoin(users, eq(users.id, secretaryEnpAssignments.enpUserId))
			.where(eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId))
			.orderBy(desc(secretaryEnpAssignments.createdAt))

		return {
			id: secretary.id,
			name: secretary.name,
			email: secretary.email,
			isActive: secretary.deletedAt === null,
			createdAt: secretary.createdAt.toISOString(),
			assignments: rows.map(row => ({
				id: row.id,
				enpUserId: row.enpUserId,
				enpName: row.enpName,
				enpEmail: row.enpEmail,
				active: row.deactivatedAt === null,
				createdAt: row.createdAt.toISOString(),
				deactivatedAt: row.deactivatedAt?.toISOString() ?? null,
			})),
		}
	}

	private enterpriseFirmSubOrgId(): string | null {
		const id = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID?.trim()
		return id || null
	}

	/**
	 * ENPs linked to the enterprise firm via Admin DocOnChain membership audits.
	 * Latest event per email wins.
	 */
	private async resolveFirmEnpUserIds(firmSubOrgId: string): Promise<
		Array<{
			userId: string
			name: string
			email: string
			membershipEvent: "invited" | "joined" | "moved"
			membershipAt: Date
		}>
	> {
		const audits = await db
			.select({
				eventType: auditEvents.eventType,
				occurredAt: auditEvents.occurredAt,
				email: sql<string>`lower(coalesce(${auditEvents.payload}->>'email', ''))`.as("email"),
			})
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.targetId, firmSubOrgId),
					eq(auditEvents.targetTable, "sub_orgs"),
					inArray(auditEvents.eventType, [
						"admin_doconchain_member_moved",
						"admin_doconchain_member_joined",
						"admin_doconchain_member_invited",
						"admin_doconchain_member_moved_to_parent",
					])
				)
			)
			.orderBy(desc(auditEvents.occurredAt))

		const latestByEmail = new Map<
			string,
			{ membershipEvent: "invited" | "joined" | "moved" | "removed"; membershipAt: Date }
		>()
		for (const row of audits) {
			const email = row.email?.trim().toLowerCase()
			if (!email || latestByEmail.has(email)) continue
			const membershipEvent =
				row.eventType === "admin_doconchain_member_moved"
					? "moved"
					: row.eventType === "admin_doconchain_member_joined"
						? "joined"
						: row.eventType === "admin_doconchain_member_invited"
							? "invited"
							: "removed"
			latestByEmail.set(email, { membershipEvent, membershipAt: row.occurredAt })
		}

		if (latestByEmail.size === 0) return []

		const emails = [...latestByEmail.keys()]
		const rows = await db
			.select({
				userId: users.id,
				name: users.name,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(isNull(users.deletedAt))
			.orderBy(users.name)

		const emailSet = new Set(emails)
		const members: Array<{
			userId: string
			name: string
			email: string
			membershipEvent: "invited" | "joined" | "moved"
			membershipAt: Date
		}> = []
		for (const row of rows) {
			const email = row.email.trim().toLowerCase()
			if (!emailSet.has(email)) continue
			const meta = latestByEmail.get(email)
			if (!meta || meta.membershipEvent === "removed") continue
			members.push({
				userId: row.userId,
				name: row.name,
				email: row.email,
				membershipEvent: meta.membershipEvent,
				membershipAt: meta.membershipAt,
			})
		}
		return members
	}

	async listFirmEnps() {
		const firmId = this.enterpriseFirmSubOrgId()
		if (!firmId) return []

		const members = await this.resolveFirmEnpUserIds(firmId)
		if (members.length === 0) return []

		const userIds = members.map(m => m.userId)
		const [aptCounts, actCounts] = await Promise.all([
			db
				.select({ enpUserId: appointments.enpUserId, n: count() })
				.from(appointments)
				.where(inArray(appointments.enpUserId, userIds))
				.groupBy(appointments.enpUserId),
			db
				.select({ enpUserId: registryActs.enpUserId, n: count() })
				.from(registryActs)
				.where(inArray(registryActs.enpUserId, userIds))
				.groupBy(registryActs.enpUserId),
		])
		const aptMap = new Map(aptCounts.map(r => [r.enpUserId, Number(r.n)]))
		const actMap = new Map(actCounts.map(r => [r.enpUserId, Number(r.n)]))

		return members.map(m => ({
			id: m.userId,
			name: m.name,
			email: m.email,
			membershipEvent: m.membershipEvent,
			membershipAt: m.membershipAt.toISOString(),
			appointmentCount: aptMap.get(m.userId) ?? 0,
			registryActCount: actMap.get(m.userId) ?? 0,
		}))
	}

	async getFirmDashboard() {
		const firmId = this.enterpriseFirmSubOrgId()
		if (!firmId) {
			return {
				subOrgId: null,
				subOrgName: null,
				availableCredits: null,
				appointmentsRemaining: 0,
				lowBalance: false,
				firmEnpCount: 0,
				activeSecretaryCount: 0,
				activeAssignmentCount: 0,
				appointmentCount: 0,
				registryActCount: 0,
			}
		}

		const [org] = await db
			.select({ name: subOrgs.name })
			.from(subOrgs)
			.where(eq(subOrgs.id, firmId))
			.limit(1)

		const members = await this.resolveFirmEnpUserIds(firmId)
		const userIds = members.map(m => m.userId)

		const [[wallet], [secCount], [assignCount], aptAgg, actAgg] = await Promise.all([
			db
				.select({
					availableCredits: firmWallets.availableCredits,
					creditsPerAppointment: firmWallets.creditsPerAppointment,
				})
				.from(firmWallets)
				.where(eq(firmWallets.subOrgId, firmId))
				.limit(1),
			db
				.select({ n: count() })
				.from(users)
				.where(and(eq(users.platformRole, "secretary"), isNull(users.deletedAt))),
			db
				.select({ n: count() })
				.from(secretaryEnpAssignments)
				.where(isNull(secretaryEnpAssignments.deactivatedAt)),
			userIds.length === 0
				? Promise.resolve([{ n: 0 }])
				: db
						.select({ n: count() })
						.from(appointments)
						.where(inArray(appointments.enpUserId, userIds)),
			userIds.length === 0
				? Promise.resolve([{ n: 0 }])
				: db
						.select({ n: count() })
						.from(registryActs)
						.where(inArray(registryActs.enpUserId, userIds)),
		])

		const available = wallet?.availableCredits ?? null
		const per = Math.max(1, wallet?.creditsPerAppointment ?? 1)
		const appointmentsRemaining = available === null ? 0 : Math.max(0, Math.floor(available / per))
		const lowBalance = available !== null && available < per

		return {
			subOrgId: firmId,
			subOrgName: org?.name ?? null,
			availableCredits: available,
			appointmentsRemaining,
			lowBalance,
			firmEnpCount: members.length,
			activeSecretaryCount: Number(secCount?.n ?? 0),
			activeAssignmentCount: Number(assignCount?.n ?? 0),
			appointmentCount: Number(aptAgg[0]?.n ?? 0),
			registryActCount: Number(actAgg[0]?.n ?? 0),
		}
	}

	private async assertEnpInFirmForAdmin(enpUserId: string, actorRole: string | null | undefined) {
		if (actorRole !== "admin") return
		const firmId = this.enterpriseFirmSubOrgId()
		if (!firmId) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Enterprise firm is not configured (ENTERPRISE_FIRM_BILLING_SUB_ORG_ID)",
			})
		}
		const members = await this.resolveFirmEnpUserIds(firmId)
		if (!members.some(m => m.userId === enpUserId)) {
			throw new ORPCError("FORBIDDEN", {
				message: "ENP is not a member of this firm",
			})
		}
	}

	async listSecretaries() {
		const rows = await db
			.select({ id: users.id })
			.from(users)
			.where(eq(users.platformRole, "secretary"))
			.orderBy(desc(users.createdAt))
		return Promise.all(rows.map(row => this.secretaryDto(row.id)))
	}

	async listSecretaryAssignableEnps(actorRole?: string | null) {
		const firmScoped = actorRole === "admin"
		const firmId = firmScoped ? this.enterpriseFirmSubOrgId() : null
		const firmMembers = firmId ? await this.resolveFirmEnpUserIds(firmId) : null
		const firmUserIds = firmMembers ? new Set(firmMembers.map(m => m.userId)) : null

		if (firmScoped && !firmId) {
			return []
		}

		const rows = await db
			.select({
				id: users.id,
				name: users.name,
				email: users.email,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(isNull(users.deletedAt))
			.orderBy(users.name)

		const filtered = firmUserIds ? rows.filter(row => firmUserIds.has(row.id)) : rows

		const assignments = await db
			.select({
				enpUserId: secretaryEnpAssignments.enpUserId,
				secretaryUserId: secretaryEnpAssignments.secretaryUserId,
			})
			.from(secretaryEnpAssignments)
			.where(isNull(secretaryEnpAssignments.deactivatedAt))

		const assignedByEnp = new Map<string, string[]>()
		for (const assignment of assignments) {
			const current = assignedByEnp.get(assignment.enpUserId) ?? []
			current.push(assignment.secretaryUserId)
			assignedByEnp.set(assignment.enpUserId, current)
		}

		return filtered.map(row => ({
			id: row.id,
			name: row.name,
			email: row.email,
			assignedSecretaryIds: assignedByEnp.get(row.id) ?? [],
		}))
	}

	async createSecretary(input: { name: string; email: string }, actorUserId: string) {
		const email = input.email.trim().toLowerCase()
		const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1)
		if (existing) {
			throw new ConflictException("A user with this email already exists")
		}

		const temporaryPassword = generateTemporaryPassword()
		const now = new Date()
		const userId = randomUUID()
		await db.transaction(async tx => {
			await tx.insert(users).values({
				id: userId,
				name: input.name.trim(),
				email,
				emailVerified: true,
				image: null,
				platformRole: "secretary",
				createdAt: now,
				updatedAt: now,
			})
			await tx.insert(accounts).values({
				id: randomUUID(),
				accountId: userId,
				providerId: "credential",
				userId,
				password: await hashPassword(temporaryPassword),
				createdAt: now,
				updatedAt: now,
			})
			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: null,
				eventType: "secretary_created",
				targetTable: "users",
				targetId: userId,
				payload: { email },
			})
		})

		return {
			secretary: await this.secretaryDto(userId),
			temporaryPassword,
		}
	}

	async deactivateSecretary(secretaryUserId: string, actorUserId: string) {
		await this.assertSecretaryUser(secretaryUserId)
		const now = new Date()
		await db.transaction(async tx => {
			await tx
				.update(users)
				.set({ deletedAt: now, updatedAt: now })
				.where(eq(users.id, secretaryUserId))
			await tx
				.update(secretaryEnpAssignments)
				.set({ deactivatedAt: now, deactivatedByUserId: actorUserId, updatedAt: now })
				.where(
					and(
						eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
						isNull(secretaryEnpAssignments.deactivatedAt)
					)
				)
			await tx.insert(auditEvents).values({
				actorUserId,
				subOrgId: null,
				eventType: "secretary_deactivated",
				targetTable: "users",
				targetId: secretaryUserId,
				payload: null,
			})
		})
		return this.secretaryDto(secretaryUserId)
	}

	async assignSecretaryEnp(
		secretaryUserId: string,
		enpUserId: string,
		actorUserId: string,
		actorRole?: string | null
	) {
		await this.assertSecretaryUser(secretaryUserId)
		await this.assertEnpUser(enpUserId)
		await this.assertEnpInFirmForAdmin(enpUserId, actorRole)

		const [existing] = await db
			.select()
			.from(secretaryEnpAssignments)
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
					eq(secretaryEnpAssignments.enpUserId, enpUserId),
					isNull(secretaryEnpAssignments.deactivatedAt)
				)
			)
			.limit(1)
		if (!existing) {
			await db.insert(secretaryEnpAssignments).values({
				secretaryUserId,
				enpUserId,
				createdByUserId: actorUserId,
			})
			await this.insertAudit(
				actorUserId,
				"secretary_enp_assigned",
				"secretary_enp_assignments",
				null,
				{
					secretaryUserId,
					enpUserId,
				}
			)
		}
		return this.secretaryDto(secretaryUserId)
	}

	async unassignSecretaryEnp(
		secretaryUserId: string,
		enpUserId: string,
		actorUserId: string,
		actorRole?: string | null
	) {
		await this.assertSecretaryUser(secretaryUserId)
		await this.assertEnpUser(enpUserId)
		await this.assertEnpInFirmForAdmin(enpUserId, actorRole)
		const now = new Date()
		await db
			.update(secretaryEnpAssignments)
			.set({ deactivatedAt: now, deactivatedByUserId: actorUserId, updatedAt: now })
			.where(
				and(
					eq(secretaryEnpAssignments.secretaryUserId, secretaryUserId),
					eq(secretaryEnpAssignments.enpUserId, enpUserId),
					isNull(secretaryEnpAssignments.deactivatedAt)
				)
			)
		await this.insertAudit(
			actorUserId,
			"secretary_enp_unassigned",
			"secretary_enp_assignments",
			null,
			{
				secretaryUserId,
				enpUserId,
			}
		)
		return this.secretaryDto(secretaryUserId)
	}

	async updateUserRole(
		userId: string,
		role: "enp" | "client" | "admin" | "super_admin" | "sub_org_admin" | "secretary",
		actorUserId: string
	) {
		const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!u) throw new NotFoundException(`User ${userId} not found`)

		let platform: "none" | "admin" | "super_admin" | "sub_org_admin" | "secretary" = "none"
		if (
			role === "admin" ||
			role === "super_admin" ||
			role === "sub_org_admin" ||
			role === "secretary"
		) {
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
			const apiStatus = mapHypervergeToApi(t.status)
			const reviewed = t.status === "success" || t.status === "fail"
			out.push({
				id: t.id,
				userId: t.userId,
				userName: u?.name ?? "Unknown",
				userEmail: u?.email ?? "unknown@example.com",
				status: apiStatus,
				documentType: meta.documentType ?? "Identity verification",
				submittedAt: t.createdAt.toISOString(),
				reviewedAt: reviewed ? t.updatedAt.toISOString() : null,
				reviewerNotes: meta.reason ?? null,
			})
		}
		return out
	}

	async reviewIdentity(
		auditId: string,
		decision: "approve" | "reject",
		notes: string | undefined,
		actorUserId: string
	) {
		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.id, auditId))
			.limit(1)
		if (!txn) throw new NotFoundException(`Audit ${auditId} not found`)

		const now = new Date()
		const hvStatus = decision === "approve" ? ("success" as const) : ("fail" as const)
		await db
			.update(hypervergeTransactions)
			.set({
				status: hvStatus,
				updatedAt: now,
				rawResponseJson: {
					...(typeof txn.rawResponseJson === "object" && txn.rawResponseJson !== null
						? txn.rawResponseJson
						: {}),
					reason: notes ?? null,
					adminReviewedAt: now.toISOString(),
				},
			})
			.where(eq(hypervergeTransactions.id, auditId))

		const [enp] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, txn.userId))
			.limit(1)
		if (enp) {
			await db
				.update(enpProfiles)
				.set({
					identityStatus: decision === "approve" ? "verified" : "failed",
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, txn.userId))
		}

		await this.insertAudit(
			actorUserId,
			"admin_identity_reviewed",
			"hyperverge_transactions",
			auditId,
			{
				decision,
				targetUserId: txn.userId,
			}
		)

		const [u] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, txn.userId))
			.limit(1)
		const meta = readTxnMeta(txn.rawResponseJson)
		return {
			id: txn.id,
			userId: txn.userId,
			userName: u?.name ?? "Unknown",
			userEmail: u?.email ?? "unknown@example.com",
			status: decision === "approve" ? ("approved" as const) : ("rejected" as const),
			documentType: meta.documentType ?? "Identity verification",
			submittedAt: txn.createdAt.toISOString(),
			reviewedAt: now.toISOString(),
			reviewerNotes: notes ?? null,
		}
	}

	async grantExamRetake(targetUserId: string, adminActorId: string) {
		const { id } = await this.payments.createAdminRetakeGrant(targetUserId, adminActorId)
		await this.insertAudit(adminActorId, "admin_exam_retake_granted", "payment_intents", id, {
			targetUserId,
		})
		return { paymentIntentId: id }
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
		await softDeleteUserById(targetUserId)
		await this.insertAudit(actorUserId, "admin_user_soft_deleted", "users", targetUserId, {})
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

	async listPayments() {
		return this.payments.findAllForAdmin()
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

	async listSubOrgs() {
		const rows = await db
			.select()
			.from(subOrgs)
			.where(isNull(subOrgs.deletedAt))
			.orderBy(subOrgs.name)
		return Promise.all(rows.map(r => this.toSubOrgDto(r)))
	}

	async createSubOrg(
		input: {
			ownerUserId: string
			name: string
			kind: "personal" | "firm"
			createOnDoconchain?: boolean
			address?: string
			subOrganizationTypeName?: string
			doconchainSubOrgUuid?: string
			photo?: { base64: string; fileName: string; mimeType: string }
		},
		actorUserId: string
	) {
		const [owner] = await db.select().from(users).where(eq(users.id, input.ownerUserId)).limit(1)
		if (!owner || owner.deletedAt) throw new NotFoundException("Owner user not found")

		let doconchainSubOrgUuid = input.doconchainSubOrgUuid?.trim() || null
		let doconchainClientKey: string | null = null
		let doconchainClientSecret: string | null = null

		if (input.createOnDoconchain) {
			const parentOrgUuid =
				env.DOCONCHAIN_ORGANIZATION_UUID?.trim() ||
				(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
					env.DOCONCHAIN_ORGANIZATION_ID?.trim() ?? ""
				)
					? env.DOCONCHAIN_ORGANIZATION_ID!.trim()
					: null)
			if (!parentOrgUuid) {
				throw new ORPCError("BAD_REQUEST", {
					message:
						"Set DOCONCHAIN_ORGANIZATION_UUID to the parent org UUID (e.g. ba2bbc98-…). Numeric DOCONCHAIN_ORGANIZATION_ID alone is not accepted by DocOnChain.",
				})
			}
			const address = input.address?.trim()
			if (!address) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Address is required when creating on DocOnChain",
				})
			}
			try {
				const created = await this.doconchain.createSubOrganization({
					name: input.name.trim(),
					address,
					subOrganizationTypeName: input.subOrganizationTypeName?.trim() || "Department",
					organizationUuid: parentOrgUuid,
					photo: input.photo,
				})
				doconchainSubOrgUuid = created.id
				doconchainClientKey = created.clientKey
				doconchainClientSecret = created.clientSecret
				if (!doconchainClientKey?.trim() || !doconchainClientSecret?.trim()) {
					throw new ORPCError("BAD_REQUEST", {
						message:
							"DocOnChain created the sub-org but did not return client_key/client_secret. " +
							"Save those credentials on the sub-org before minting ENP tokens.",
					})
				}
			} catch (e) {
				if (e instanceof ORPCError) throw e
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("BAD_REQUEST", {
					message: `DocOnChain sub-org create failed: ${msg.slice(0, 300)}`,
				})
			}
		}

		const now = new Date()
		const [row] = await db
			.insert(subOrgs)
			.values({
				ownerId: input.ownerUserId,
				name: input.name,
				kind: input.kind,
				doconchainSubOrgUuid,
				doconchainClientKey,
				doconchainClientSecret,
				createdAt: now,
				updatedAt: now,
			})
			.returning()
		if (!row) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to create sub-org" })
		await this.insertAudit(actorUserId, "admin_sub_org_created", "sub_orgs", row.id, {
			ownerId: input.ownerUserId,
			doconchainSubOrgUuid,
			createOnDoconchain: Boolean(input.createOnDoconchain),
			hasDoconchainApiCredentials: Boolean(doconchainClientKey && doconchainClientSecret),
		})
		return this.toSubOrgDto(row)
	}

	async updateSubOrg(
		input: {
			id: string
			name?: string
			doconchainSubOrgUuid?: string | null
			doconchainClientKey?: string | null
			doconchainClientSecret?: string | null
		},
		actorUserId: string
	) {
		const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.id)).limit(1)
		if (!existing || existing.deletedAt) throw new NotFoundException("Sub-organization not found")
		const now = new Date()
		const patch: Partial<typeof subOrgs.$inferInsert> = { updatedAt: now }
		if (input.name !== undefined) patch.name = input.name
		if (input.doconchainSubOrgUuid !== undefined) {
			patch.doconchainSubOrgUuid = input.doconchainSubOrgUuid
		}
		if (input.doconchainClientKey !== undefined) {
			patch.doconchainClientKey = input.doconchainClientKey
		}
		if (input.doconchainClientSecret !== undefined) {
			patch.doconchainClientSecret = input.doconchainClientSecret
		}
		const [row] = await db.update(subOrgs).set(patch).where(eq(subOrgs.id, input.id)).returning()
		if (!row) throw new NotFoundException("Sub-organization not found")
		await this.insertAudit(actorUserId, "admin_sub_org_updated", "sub_orgs", row.id, {
			name: input.name,
			doconchainSubOrgUuid: input.doconchainSubOrgUuid,
			credentialsUpdated:
				input.doconchainClientKey !== undefined || input.doconchainClientSecret !== undefined,
		})
		return this.toSubOrgDto(row)
	}

	async getDoconchainOrgCredits() {
		return this.doconchain.getOrganizationCredits()
	}

	async transferDoconchainCredits(
		input: { subOrgId: string; credits: number },
		actorUserId: string
	) {
		const [org] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.subOrgId)).limit(1)
		if (!org || org.deletedAt) {
			throw new NotFoundException("Sub-organization not found")
		}
		const dcUuid = org.doconchainSubOrgUuid?.trim()
		if (!dcUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This sub-org has no DocOnChain UUID. Create it with “Also create on DocOnChain”, or link a UUID first.",
			})
		}

		try {
			const result = await this.doconchain.transferOrganizationCredits({
				subOrgUuid: dcUuid,
				credits: input.credits,
			})
			await this.insertAudit(
				actorUserId,
				"admin_doconchain_credits_transferred",
				"sub_orgs",
				org.id,
				{
					doconchainSubOrgUuid: dcUuid,
					credits: input.credits,
					remainingParentCredits: result.remainingCredits,
				}
			)
			return {
				ok: true as const,
				subOrgId: org.id,
				doconchainSubOrgUuid: dcUuid,
				transferredCredits: result.transferredCredits,
				remainingParentCredits: result.remainingCredits,
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", { message: msg.slice(0, 400) })
		}
	}

	private async syncQlegalEnpSubOrgMembership(args: {
		email: string
		subOrgId: string
		actorUserId: string
		doconchainAction: "moved" | "joined" | "invited"
	}): Promise<{
		qlegalMembership: "updated" | "already_in_sub_org" | "not_qlegal_enp"
		qlegalUserId: string | null
		previousSubOrgId: string | null
	}> {
		const email = args.email.trim().toLowerCase()
		const [row] = await db
			.select({
				userId: users.id,
				subOrgId: enpProfiles.subOrgId,
			})
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(and(eq(sql`lower(${users.email})`, email), isNull(users.deletedAt)))
			.limit(1)

		if (!row) {
			return {
				qlegalMembership: "not_qlegal_enp",
				qlegalUserId: null,
				previousSubOrgId: null,
			}
		}

		if (row.subOrgId === args.subOrgId) {
			return {
				qlegalMembership: "already_in_sub_org",
				qlegalUserId: row.userId,
				previousSubOrgId: row.subOrgId,
			}
		}

		await db
			.update(enpProfiles)
			.set({ subOrgId: args.subOrgId })
			.where(eq(enpProfiles.userId, row.userId))
		await this.insertAudit(
			args.actorUserId,
			"admin_qlegal_enp_sub_org_synced",
			"sub_orgs",
			args.subOrgId,
			{
				email,
				enpUserId: row.userId,
				previousSubOrgId: row.subOrgId,
				subOrgId: args.subOrgId,
				doconchainAction: args.doconchainAction,
			}
		)

		return {
			qlegalMembership: "updated",
			qlegalUserId: row.userId,
			previousSubOrgId: row.subOrgId,
		}
	}

	async addDoconchainMember(
		input: {
			subOrgId: string
			email: string
			firstName: string
			lastName: string
			role: "Member" | "Admin"
		},
		actorUserId: string
	) {
		const [org] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.subOrgId)).limit(1)
		if (!org || org.deletedAt) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}
		const dcUuid = org.doconchainSubOrgUuid?.trim()
		if (!dcUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This sub-org has no DocOnChain UUID. Link or create it on DocOnChain first.",
			})
		}

		let organizationId: string | null = null
		try {
			organizationId = await this.doconchain.resolveOrganizationNumericIdByUuid(dcUuid)
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", {
				message: `Could not resolve DocOnChain organization id: ${msg.slice(0, 300)}`,
			})
		}
		if (!organizationId) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Could not find this sub-org’s DocOnChain numeric id. Confirm the UUID is still under the parent org.",
			})
		}

		try {
			const existingOnTarget = await this.doconchain.listSubOrganizationMembers(dcUuid)
			const wantEmail = input.email.trim().toLowerCase()
			const existingMember = existingOnTarget.find(m => m.email.trim().toLowerCase() === wantEmail)

			const result = existingMember
				? {
						action: "joined" as const,
						message:
							"That email is already a DocOnChain member of this sub-organization. QLegal membership was checked.",
					}
				: await this.doconchain.inviteOrMoveMemberToOrganization({
						email: input.email,
						firstName: input.firstName,
						lastName: input.lastName,
						role: input.role,
						organizationId,
					})
			const qlegalSync = await this.syncQlegalEnpSubOrgMembership({
				email: input.email,
				subOrgId: org.id,
				actorUserId,
				doconchainAction: result.action,
			})
			let message = result.message
			if (qlegalSync.qlegalMembership === "updated") {
				message = `Added ${wantEmail} to DocOnChain and moved their QLegal ENP profile into this firm.`
			} else if (qlegalSync.qlegalMembership === "already_in_sub_org") {
				message =
					result.message ??
					`${wantEmail} is already connected to this firm in QLegal and DocOnChain.`
			} else if (result.action === "invited") {
				message =
					result.message ??
					`Invitation sent to ${wantEmail}. QLegal firm membership will apply after this email has an ENP profile.`
			}

			await this.insertAudit(
				actorUserId,
				result.action === "moved"
					? "admin_doconchain_member_moved"
					: result.action === "joined"
						? "admin_doconchain_member_joined"
						: "admin_doconchain_member_invited",
				"sub_orgs",
				org.id,
				{
					doconchainSubOrgUuid: dcUuid,
					doconchainOrganizationId: organizationId,
					email: input.email,
					role: input.role,
					action: result.action,
					qlegalMembership: qlegalSync.qlegalMembership,
					qlegalUserId: qlegalSync.qlegalUserId,
					previousSubOrgId: qlegalSync.previousSubOrgId,
				}
			)
			return {
				ok: true as const,
				subOrgId: org.id,
				doconchainOrganizationId: organizationId,
				email: input.email.trim().toLowerCase(),
				message,
				action: result.action,
				...qlegalSync,
			}
		} catch (e) {
			if (e instanceof ORPCError) throw e
			const msg = e instanceof Error ? e.message : String(e)
			const conflict =
				msg.toLowerCase().includes("already") || msg.toLowerCase().includes("could not be resolved")
			throw new ORPCError(conflict ? "CONFLICT" : "BAD_REQUEST", { message: msg.slice(0, 400) })
		}
	}

	async listDoconchainSubOrgMembers(subOrgId: string) {
		const [org] = await db.select().from(subOrgs).where(eq(subOrgs.id, subOrgId)).limit(1)
		if (!org || org.deletedAt) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}
		const dcUuid = org.doconchainSubOrgUuid?.trim()
		if (!dcUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This sub-org has no DocOnChain UUID. Link or create it on DocOnChain first.",
			})
		}

		try {
			const members = await this.doconchain.listSubOrganizationMembers(dcUuid)
			return {
				subOrgId: org.id,
				doconchainSubOrgUuid: dcUuid,
				members,
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", { message: msg.slice(0, 400) })
		}
	}

	private async restoreQlegalEnpPreviousSubOrg(args: {
		email: string
		subOrgId: string
		actorUserId: string
		memberId: string
	}): Promise<{
		qlegalMembership: "restored_previous_sub_org" | "not_in_firm" | "not_qlegal_enp"
		qlegalUserId: string | null
		restoredSubOrgId: string | null
	}> {
		const email = args.email.trim().toLowerCase()
		if (!email) {
			return { qlegalMembership: "not_qlegal_enp", qlegalUserId: null, restoredSubOrgId: null }
		}

		const [row] = await db
			.select({
				userId: users.id,
				subOrgId: enpProfiles.subOrgId,
			})
			.from(users)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(and(eq(sql`lower(${users.email})`, email), isNull(users.deletedAt)))
			.limit(1)

		if (!row) {
			return { qlegalMembership: "not_qlegal_enp", qlegalUserId: null, restoredSubOrgId: null }
		}

		if (row.subOrgId !== args.subOrgId) {
			return { qlegalMembership: "not_in_firm", qlegalUserId: row.userId, restoredSubOrgId: null }
		}

		const [syncAudit] = await db
			.select({
				previousSubOrgId: sql<string | null>`${auditEvents.payload}->>'previousSubOrgId'`.as(
					"previous_sub_org_id"
				),
			})
			.from(auditEvents)
			.where(
				and(
					eq(auditEvents.targetId, args.subOrgId),
					eq(auditEvents.targetTable, "sub_orgs"),
					eq(auditEvents.eventType, "admin_qlegal_enp_sub_org_synced"),
					eq(sql`${auditEvents.payload}->>'enpUserId'`, row.userId)
				)
			)
			.orderBy(desc(auditEvents.occurredAt))
			.limit(1)

		const previousSubOrgId = syncAudit?.previousSubOrgId?.trim()
		if (!previousSubOrgId || previousSubOrgId === args.subOrgId) {
			return { qlegalMembership: "not_in_firm", qlegalUserId: row.userId, restoredSubOrgId: null }
		}

		const [previousOrg] = await db
			.select({ id: subOrgs.id })
			.from(subOrgs)
			.where(and(eq(subOrgs.id, previousSubOrgId), isNull(subOrgs.deletedAt)))
			.limit(1)
		if (!previousOrg) {
			return { qlegalMembership: "not_in_firm", qlegalUserId: row.userId, restoredSubOrgId: null }
		}

		await db
			.update(enpProfiles)
			.set({ subOrgId: previousSubOrgId })
			.where(eq(enpProfiles.userId, row.userId))
		await this.insertAudit(
			args.actorUserId,
			"admin_qlegal_enp_sub_org_restored",
			"sub_orgs",
			args.subOrgId,
			{
				email,
				enpUserId: row.userId,
				restoredSubOrgId: previousSubOrgId,
				removedFromSubOrgId: args.subOrgId,
				memberId: args.memberId,
			}
		)

		return {
			qlegalMembership: "restored_previous_sub_org",
			qlegalUserId: row.userId,
			restoredSubOrgId: previousSubOrgId,
		}
	}

	/**
	 * Move a DocOnChain member from a firm sub-org back to the parent org
	 * (`PUT …/organization/members/{id}/move` with parent `organization_id`).
	 */
	async moveDoconchainMemberToParent(
		input: {
			subOrgId: string
			memberId: string
			email?: string
			role?: "Member" | "Admin" | "Owner"
		},
		actorUserId: string
	) {
		const [org] = await db.select().from(subOrgs).where(eq(subOrgs.id, input.subOrgId)).limit(1)
		if (!org || org.deletedAt) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}
		const dcUuid = org.doconchainSubOrgUuid?.trim()
		if (!dcUuid) {
			throw new ORPCError("BAD_REQUEST", {
				message: "This sub-org has no DocOnChain UUID. Link or create it on DocOnChain first.",
			})
		}

		const parentOrganizationId = env.DOCONCHAIN_ORGANIZATION_ID?.trim()
		if (!parentOrganizationId || !/^\d+$/.test(parentOrganizationId)) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Set DOCONCHAIN_ORGANIZATION_ID to the parent org numeric id (e.g. 1287) to move members back.",
			})
		}

		const memberId = input.memberId.trim()
		if (!memberId) {
			throw new ORPCError("BAD_REQUEST", { message: "DocOnChain member id is required." })
		}

		const role = input.role?.trim() || "Member"
		if (!["Member", "Admin", "Owner"].includes(role)) {
			throw new ORPCError("BAD_REQUEST", {
				message: 'Role must be "Member", "Admin", or "Owner".',
			})
		}

		try {
			const moved = await this.doconchain.moveOrganizationMember({
				memberId,
				organizationId: parentOrganizationId,
				role,
			})
			const email = input.email?.trim().toLowerCase() || null
			const qlegalSync = email
				? await this.restoreQlegalEnpPreviousSubOrg({
						email,
						subOrgId: org.id,
						actorUserId,
						memberId,
					})
				: {
						qlegalMembership: "not_qlegal_enp" as const,
						qlegalUserId: null,
						restoredSubOrgId: null,
					}
			await this.insertAudit(
				actorUserId,
				"admin_doconchain_member_moved_to_parent",
				"sub_orgs",
				org.id,
				{
					doconchainSubOrgUuid: dcUuid,
					memberId,
					parentOrganizationId,
					role,
					email,
					qlegalMembership: qlegalSync.qlegalMembership,
					qlegalUserId: qlegalSync.qlegalUserId,
					restoredSubOrgId: qlegalSync.restoredSubOrgId,
				}
			)
			return {
				ok: true as const,
				subOrgId: org.id,
				memberId,
				email,
				parentOrganizationId,
				qlegalMembership: qlegalSync.qlegalMembership,
				restoredSubOrgId: qlegalSync.restoredSubOrgId,
				message:
					moved.message ??
					`Moved member ${memberId} from this sub-org back to the parent organization.`,
			}
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			throw new ORPCError("BAD_REQUEST", { message: msg.slice(0, 400) })
		}
	}

	async softDeleteSubOrg(subOrgId: string, actorUserId: string) {
		const [existing] = await db.select().from(subOrgs).where(eq(subOrgs.id, subOrgId)).limit(1)
		if (!existing || existing.deletedAt) {
			throw new ORPCError("NOT_FOUND", { message: "Sub-organization not found" })
		}

		const billingFirmId = env.ENTERPRISE_FIRM_BILLING_SUB_ORG_ID?.trim()
		if (billingFirmId && billingFirmId === subOrgId) {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"This firm is ENTERPRISE_FIRM_BILLING_SUB_ORG_ID (platform-credit billing). " +
					"Update or clear that env var before deleting, or platform credits will stop debiting.",
			})
		}

		const dcUuid = existing.doconchainSubOrgUuid?.trim()
		if (dcUuid) {
			try {
				await this.doconchain.deleteSubOrganization(dcUuid)
			} catch (e) {
				const msg = e instanceof Error ? e.message : String(e)
				throw new ORPCError("BAD_REQUEST", {
					message: `DocOnChain sub-org delete failed: ${msg.slice(0, 400)}`,
				})
			}
		}

		const now = new Date()
		await db.update(subOrgs).set({ deletedAt: now, updatedAt: now }).where(eq(subOrgs.id, subOrgId))
		await this.insertAudit(actorUserId, "admin_sub_org_soft_deleted", "sub_orgs", subOrgId, {
			doconchainSubOrgUuid: dcUuid ?? null,
			deletedOnDoconchain: Boolean(dcUuid),
		})
		return { ok: true as const, subOrgId }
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
}
