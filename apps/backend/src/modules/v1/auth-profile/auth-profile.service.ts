import { Injectable, NotFoundException } from "@nestjs/common"
import { and, desc, eq, isNull } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs, V1Outputs } from "@/config/contract-types"
import type { QlegalRole } from "@/common/session/qlegal-session.types"

type UserProfileDto = V1Outputs["authProfile"]["me"]
type HypervergeTransactionDto = V1Outputs["authProfile"]["identityHistory"][number]

type UpdateProfileInput = V1Inputs["authProfile"]["update"]

type IdentityStatusApi = UserProfileDto["identityStatus"]
type CertificateStatusApi = UserProfileDto["certificateStatus"]
type OnboardingStepApi = UserProfileDto["onboardingStep"]
type UserRoleApi = UserProfileDto["role"]
type HypervergeStatusApi = HypervergeTransactionDto["status"]

function mapIdentityFromEnp(dbStatus: "pending" | "verified" | "failed"): IdentityStatusApi {
	switch (dbStatus) {
		case "pending":
			return "pending"
		case "verified":
			return "verified"
		case "failed":
			return "rejected"
		default:
			return "unverified"
	}
}

function mapCertificateFromEnp(db: "none" | "certified" | "revoked"): CertificateStatusApi {
	switch (db) {
		case "none":
			return "none"
		case "certified":
			return "active"
		case "revoked":
			return "revoked"
		default:
			return "none"
	}
}

function deriveOnboardingStep(
	enp: typeof enpProfiles.$inferSelect | undefined,
	client: typeof clientProfiles.$inferSelect | undefined
): OnboardingStepApi {
	if (!enp && !client) return "profile"
	if (client) return "complete"
	if (!enp) return "profile"
	if (enp.identityStatus === "pending" || enp.identityStatus === "failed") return "identity_verification"
	if (enp.certificateStatus === "none") return "certificate_upload"
	if (!enp.npnCommissionNo) return "commission_details"
	return "complete"
}

function apiRoleFromSession(role: QlegalRole, hasEnp: boolean, hasClient: boolean): UserRoleApi {
	if (role === "admin") return "admin"
	if (role === "sub_org_admin") return "sub_org_admin"
	if (hasEnp) return "enp"
	if (hasClient) return "client"
	if (role === "enp") return "enp"
	if (role === "client") return "client"
	return "client"
}

function splitDisplayName(name: string): { firstName: string; lastName: string } {
	const trimmed = name.trim()
	const parts = trimmed.split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "User", lastName: "." }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: "." }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

function mapHypervergeStatus(db: "started" | "success" | "fail" | "needs_review"): HypervergeStatusApi {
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

function readTxnMeta(raw: unknown): { documentType?: string; confidence?: number | null; reason?: string | null } {
	if (!raw || typeof raw !== "object") return {}
	const o = raw as Record<string, unknown>
	const documentType = typeof o.documentType === "string" ? o.documentType : undefined
	const confidence = typeof o.confidence === "number" ? o.confidence : null
	const reason = typeof o.reason === "string" ? o.reason : null
	return { documentType, confidence, reason }
}

@Injectable()
export class AuthProfileService {
	async getProfile(userId: string, qlegalRole: QlegalRole): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

		const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [clientRow] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)

		const role = apiRoleFromSession(qlegalRole, Boolean(enpRow), Boolean(clientRow))

		if (enpRow) {
			return {
				id: userRow.id,
				email: userRow.email,
				name: userRow.name,
				role,
				avatarUrl: userRow.image ?? null,
				phone: enpRow.phoneE164 ?? null,
				identityStatus: mapIdentityFromEnp(enpRow.identityStatus),
				certificateStatus: mapCertificateFromEnp(enpRow.certificateStatus),
				onboardingStep: deriveOnboardingStep(enpRow, clientRow),
				commissionNumber: enpRow.npnCommissionNo ?? null,
				commissionExpiry: enpRow.commissionValidUntil
					? enpRow.commissionValidUntil.toISOString().slice(0, 10)
					: null,
				certificateId: enpRow.certificateId ?? null,
				subOrgId: enpRow.subOrgId,
				createdAt: userRow.createdAt,
				updatedAt: userRow.updatedAt,
			}
		}

		if (clientRow) {
			return {
				id: userRow.id,
				email: userRow.email,
				name: userRow.name,
				role,
				avatarUrl: userRow.image ?? null,
				phone: clientRow.phoneE164 ?? null,
				identityStatus: "unverified",
				certificateStatus: "none",
				onboardingStep: deriveOnboardingStep(undefined, clientRow),
				commissionNumber: null,
				commissionExpiry: null,
				certificateId: null,
				subOrgId: clientRow.subOrgId ?? null,
				createdAt: userRow.createdAt,
				updatedAt: userRow.updatedAt,
			}
		}

		return {
			id: userRow.id,
			email: userRow.email,
			name: userRow.name,
			role,
			avatarUrl: userRow.image ?? null,
			phone: null,
			identityStatus: "unverified",
			certificateStatus: "none",
			onboardingStep: "profile",
			commissionNumber: null,
			commissionExpiry: null,
			certificateId: null,
			subOrgId: null,
			createdAt: userRow.createdAt,
			updatedAt: userRow.updatedAt,
		}
	}

	async updateProfile(userId: string, data: UpdateProfileInput): Promise<UserProfileDto> {
		const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
		if (!userRow || userRow.deletedAt) throw new NotFoundException("User profile not found")

		const now = new Date()
		const userPatch: Partial<typeof users.$inferInsert> = { updatedAt: now }
		if (data.name !== undefined) userPatch.name = data.name
		if (data.avatarUrl !== undefined) userPatch.image = data.avatarUrl

		if (Object.keys(userPatch).length > 1) {
			await db.update(users).set(userPatch).where(eq(users.id, userId))
		}

		const [enpRow] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [clientRow] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)

		if (data.name !== undefined) {
			const { firstName, lastName } = splitDisplayName(data.name)
			if (enpRow) {
				await db
					.update(enpProfiles)
					.set({ firstName, lastName, updatedAt: now })
					.where(eq(enpProfiles.userId, userId))
			}
			if (clientRow) {
				await db
					.update(clientProfiles)
					.set({ firstName, lastName, updatedAt: now })
					.where(eq(clientProfiles.userId, userId))
			}
		}

		if (data.phone !== undefined) {
			if (enpRow) {
				await db
					.update(enpProfiles)
					.set({ phoneE164: data.phone || null, updatedAt: now })
					.where(eq(enpProfiles.userId, userId))
			}
			if (clientRow) {
				await db
					.update(clientProfiles)
					.set({ phoneE164: data.phone || null, updatedAt: now })
					.where(eq(clientProfiles.userId, userId))
			}
		}

		const [enpAfter] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [clientAfter] = await db.select().from(clientProfiles).where(eq(clientProfiles.userId, userId)).limit(1)
		const [uAfter] = await db.select({ platformRole: users.platformRole }).from(users).where(eq(users.id, userId)).limit(1)
		let qRole: QlegalRole = enpAfter ? "enp" : clientAfter ? "client" : "none"
		if (uAfter?.platformRole === "admin") {
			qRole = "admin"
		} else if (uAfter?.platformRole === "sub_org_admin") {
			qRole = "sub_org_admin"
		}

		return this.getProfile(userId, qRole)
	}

	async getIdentityHistory(userId: string): Promise<HypervergeTransactionDto[]> {
		const rows = await db
			.select()
			.from(hypervergeTransactions)
			.where(and(eq(hypervergeTransactions.userId, userId), isNull(hypervergeTransactions.deletedAt)))
			.orderBy(desc(hypervergeTransactions.createdAt))

		return rows.map(row => {
			const meta = readTxnMeta(row.rawResponseJson)
			return {
				id: row.id,
				userId: row.userId,
				status: mapHypervergeStatus(row.status),
				transactionId: row.hvTransactionId ?? row.id,
				documentType: meta.documentType ?? "Identity verification",
				confidence: meta.confidence ?? null,
				reason: meta.reason ?? null,
				createdAt: row.createdAt,
				updatedAt: row.updatedAt,
			}
		})
	}
}
