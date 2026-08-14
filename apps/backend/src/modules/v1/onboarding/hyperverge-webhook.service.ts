import {
	BadRequestException,
	Injectable,
	NotFoundException,
	UnauthorizedException,
} from "@nestjs/common"
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import { eq } from "drizzle-orm"

import {
	auditEvents,
	clientProfiles,
	enpProfiles,
	hypervergeTransactions,
	users,
} from "@repo/db/schema"

import { HypervergeKycLogsService } from "@/services/hyperverge/hyperverge-kyc-logs.service"
import {
	mergeTxnRawWithWebhook,
	workflowKindFromTxnRaw,
} from "@/services/hyperverge/hyperverge-workflow"
import { LmsSyncService } from "@/services/lms/lms-sync.service"
import { db } from "@/common/database/database.client"
import { env } from "@/config/env.config"
import { TokensService } from "@/modules/v1/tokens/tokens.service"

import { mapHypervergeStatusToDbStatus } from "./hyperverge-status-mapping"
import {
	identityProfileSetFromUpdate,
	resolveHypervergeIdentityProfileUpdate,
} from "./lib/resolve-hyperverge-identity-profile-update"
import {
	identityKycRequiresToken,
	resolveIdentityKycTarget,
	type IdentityKycTarget,
} from "./lib/resolve-identity-kyc-target"
import { syncGovernmentIdExpiryFromKyc } from "./lib/sync-government-id-expiry-from-kyc"
import { syncPlatformNameFromKyc } from "./lib/sync-platform-name-from-kyc"

function identityKycTargetFromTxnRaw(raw: unknown): IdentityKycTarget | null {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null
	const value = (raw as Record<string, unknown>).identityKycTarget
	return value === "enp" || value === "client" ? value : null
}

function readHeader(headers: Record<string, unknown>, name: string): string | undefined {
	const lower = name.toLowerCase()
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() === lower) {
			if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined
			return typeof v === "string" ? v : undefined
		}
	}
	return undefined
}

function verifySignature(rawBody: Buffer, provided: string, secret: string): boolean {
	const normalized = provided.replace(/^sha256=/i, "").trim()
	const expected = createHmac("sha256", secret).update(rawBody).digest("hex")
	const a = Buffer.from(expected, "utf8")
	const b = Buffer.from(normalized, "utf8")
	if (a.length !== b.length) return false
	return timingSafeEqual(a, b)
}

function extractStatusFromPayload(o: Record<string, unknown>): string {
	const direct = o.status ?? o.applicationStatus
	if (typeof direct === "string" && direct.length > 0) return direct
	const result = o.result
	if (result && typeof result === "object") {
		const r = result as Record<string, unknown>
		if (typeof r.status === "string") return r.status
		if (typeof r.applicationStatus === "string") return r.applicationStatus
	}
	return ""
}

function extractTransactionId(o: Record<string, unknown>): string {
	const id = o.transactionId ?? o.transaction_id ?? o.requestId ?? o.id
	return typeof id === "string" ? id : ""
}

@Injectable()
export class HypervergeWebhookService {
	constructor(
		private readonly hypervergeKycLogs: HypervergeKycLogsService,
		private readonly tokens: TokensService,
		private readonly lmsSync: LmsSyncService
	) {}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer): void {
		const secret = env.HYPERVERGE_WEBHOOK_SECRET?.trim()
		if (!secret) {
			throw new UnauthorizedException("Hyperverge webhook is not configured")
		}
		const headerName = env.HYPERVERGE_WEBHOOK_SIGNATURE_HEADER?.trim() || "x-hyperverge-signature"
		const sig = readHeader(headers, headerName)
		if (!sig) {
			throw new UnauthorizedException("Missing webhook signature")
		}
		if (!verifySignature(rawBody, sig, secret)) {
			throw new UnauthorizedException("Invalid webhook signature")
		}
	}

	/**
	 * Authoritative identity outcome: updates `hyperverge_transactions`, denormalizes identity on `enp_profiles` or
	 * `client_profiles`, and increments `retake_count` on first-time failed processing per transaction row.
	 */
	async handleVerifiedJsonPayload(json: unknown): Promise<void> {
		if (!json || typeof json !== "object") {
			throw new BadRequestException("Invalid JSON body")
		}
		const o = json as Record<string, unknown>
		const transactionId = extractTransactionId(o)
		if (!transactionId) {
			throw new BadRequestException("Missing transaction id")
		}
		const hyperStatus = extractStatusFromPayload(o)
		if (!hyperStatus) {
			throw new BadRequestException("Missing status")
		}
		const dbStatus = mapHypervergeStatusToDbStatus(hyperStatus)

		const [txn] = await db
			.select()
			.from(hypervergeTransactions)
			.where(eq(hypervergeTransactions.hvTransactionId, transactionId))
			.limit(1)

		if (!txn) {
			throw new NotFoundException("Unknown transaction")
		}

		const now = new Date()
		const workflowKind = workflowKindFromTxnRaw(txn.rawResponseJson)
		const idempotentSkip = txn.webhookReceivedAt !== null && txn.status === dbStatus

		const [userRow] = await db
			.select({ platformRole: users.platformRole })
			.from(users)
			.where(eq(users.id, txn.userId))
			.limit(1)
		const [enpForTarget] = await db
			.select()
			.from(enpProfiles)
			.where(eq(enpProfiles.userId, txn.userId))
			.limit(1)
		const [clientForTarget] = await db
			.select()
			.from(clientProfiles)
			.where(eq(clientProfiles.userId, txn.userId))
			.limit(1)
		const identityKycTarget =
			identityKycTargetFromTxnRaw(txn.rawResponseJson) ??
			resolveIdentityKycTarget(userRow?.platformRole ?? "none", enpForTarget, clientForTarget)
		const shouldChargeKycToken =
			workflowKind !== "liveness" && identityKycRequiresToken(identityKycTarget)

		if (idempotentSkip) {
			if (dbStatus === "success" && workflowKind !== "liveness") {
				if (shouldChargeKycToken) {
					await this.tokens.chargeKycToken({
						userId: txn.userId,
						hypervergeTransactionId: txn.id,
					})
				}
				await syncGovernmentIdExpiryFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
				await syncPlatformNameFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
				if (identityKycTarget === "enp") {
					void this.lmsSync.syncEnpProfileToQlearn(txn.userId)
				}
			}
			return
		}
		const mergedRaw = {
			...mergeTxnRawWithWebhook(txn.rawResponseJson, o, workflowKind),
			identityKycTarget,
		}

		await db.transaction(async tx => {
			await tx
				.update(hypervergeTransactions)
				.set({
					status: dbStatus,
					webhookReceivedAt: now,
					rawResponseJson: mergedRaw,
					updatedAt: now,
				})
				.where(eq(hypervergeTransactions.id, txn.id))

			const [enp] = await tx
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, txn.userId))
				.limit(1)
			const [client] = await tx
				.select()
				.from(clientProfiles)
				.where(eq(clientProfiles.userId, txn.userId))
				.limit(1)

			if (workflowKind === "liveness") {
				const auditSubOrgId = enp?.subOrgId ?? client?.subOrgId ?? null
				await tx.insert(auditEvents).values({
					id: randomUUID(),
					actorUserId: null,
					subOrgId: auditSubOrgId,
					eventType: "hyperverge_liveness_webhook",
					targetTable: "hyperverge_transactions",
					targetId: txn.id,
					payload: { status: dbStatus, transactionId, workflowKind },
					occurredAt: now,
				})
				return
			}

			const profileRow =
				identityKycTarget === "client" ? (client ?? enp) : (enp ?? client)
			if (!profileRow) return

			const profileUpdate = resolveHypervergeIdentityProfileUpdate(hyperStatus, profileRow, {
				workflowKind,
				webhookReceivedAt: txn.webhookReceivedAt,
				sdkCallbackAt: txn.sdkCallbackAt,
				now,
			})

			let auditSubOrgId: string | null = null
			const updateEnp = identityKycTarget === "enp" && enp
			const updateClient = identityKycTarget === "client" && client

			if (updateEnp && enp) {
				if (profileUpdate.apply) {
					await tx
						.update(enpProfiles)
						.set({
							...identityProfileSetFromUpdate(profileUpdate, now),
							latestHypervergeTxnId: txn.id,
							...(profileUpdate.bumpRetake ? { retakeCount: enp.retakeCount + 1 } : {}),
						})
						.where(eq(enpProfiles.userId, txn.userId))
				} else if (profileUpdate.bumpRetake) {
					await tx
						.update(enpProfiles)
						.set({ retakeCount: enp.retakeCount + 1, updatedAt: now })
						.where(eq(enpProfiles.userId, txn.userId))
				}
				auditSubOrgId = enp.subOrgId
			} else if (updateClient && client) {
				if (profileUpdate.apply) {
					await tx
						.update(clientProfiles)
						.set({
							...identityProfileSetFromUpdate(profileUpdate, now),
							latestHypervergeTxnId: txn.id,
							...(profileUpdate.bumpRetake ? { retakeCount: client.retakeCount + 1 } : {}),
						})
						.where(eq(clientProfiles.userId, txn.userId))
				} else if (profileUpdate.bumpRetake) {
					await tx
						.update(clientProfiles)
						.set({ retakeCount: client.retakeCount + 1, updatedAt: now })
						.where(eq(clientProfiles.userId, txn.userId))
				}
				auditSubOrgId = client.subOrgId ?? null
			}

			await tx.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: null,
				subOrgId: auditSubOrgId,
				eventType: "hyperverge_identity_webhook",
				targetTable: "hyperverge_transactions",
				targetId: txn.id,
				payload: {
					status: dbStatus,
					transactionId,
					identityStatus: profileUpdate.apply ? profileUpdate.identityStatus : "preserved",
					identityKycTarget,
				},
				occurredAt: now,
			})
		})

		if (dbStatus === "success" && workflowKind !== "liveness") {
			if (shouldChargeKycToken) {
				await this.tokens.chargeKycToken({
					userId: txn.userId,
					hypervergeTransactionId: txn.id,
				})
			}
			await syncGovernmentIdExpiryFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
			await syncPlatformNameFromKyc(this.hypervergeKycLogs, txn.userId, transactionId)
			if (identityKycTarget === "enp") {
				void this.lmsSync.syncEnpProfileToQlearn(txn.userId)
			}
		}
	}
}
