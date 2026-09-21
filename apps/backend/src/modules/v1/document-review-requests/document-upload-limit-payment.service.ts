import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, desc, eq, inArray, isNull } from "drizzle-orm"

import {
	DOCUMENT_UPLOAD_LIMIT_BASE_MB,
	normalizeDocumentUploadLimitMb,
	resolveUploadLimitUpgradePricePhp,
	uploadLimitUpgradeOptions,
	type CreateUploadLimitPaymentResult,
	type DocumentUploadLimitMb,
	type DocumentUploadLimitTargetMb,
	type PayUploadLimitWithWalletInput,
	type UploadLimitPaymentStatus,
} from "@repo/contracts"
import { paymentIntents } from "@repo/db/schema"

import { trySyncPaymentIntentFromTlpe } from "@/services/tlpe/tlpe-intent-sync"
import { tlpeDevTestSimulateEnabled } from "@/services/tlpe/tlpe.client"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { EventsService } from "@/modules/v1/events/events.service"
import { settlementFieldsForApi } from "@/modules/v1/payments/lib/payment-settlement"
import { assertPaymentsModuleEnabled } from "@/modules/v1/platform-modules/lib/payments-module"
import { WalletService } from "@/modules/v1/wallet/wallet.service"

const PURPOSE = "document_upload_limit" as const

function readTargetLimitMb(meta: Record<string, unknown> | null | undefined): number | null {
	const raw = meta?.targetLimitMb
	return typeof raw === "number" && Number.isFinite(raw) ? Math.floor(raw) : null
}

@Injectable()
export class DocumentUploadLimitPaymentService {
	constructor(
		private readonly events: EventsService,
		private readonly wallet: WalletService
	) {}

	private paymentMetadata(row: typeof paymentIntents.$inferSelect): {
		qrCode: string | null
		checkoutUrl: string | null
		paymentBrandLabel: string | null
		targetLimitMb: number | null
		fromLimitMb: number | null
	} {
		const meta =
			typeof row.metadata === "object" && row.metadata
				? (row.metadata as Record<string, unknown>)
				: {}
		const checkoutUrl =
			typeof meta.checkoutUrl === "string" ? meta.checkoutUrl.trim() || null : null
		const qrCode = typeof meta.qrCode === "string" ? meta.qrCode.trim() || null : null
		const paymentBrandLabel =
			typeof meta.paymentBrandLabel === "string" ? meta.paymentBrandLabel.trim() || null : null
		const fromRaw = meta.fromLimitMb
		return {
			qrCode: qrCode ?? checkoutUrl,
			checkoutUrl,
			paymentBrandLabel,
			targetLimitMb: readTargetLimitMb(meta),
			fromLimitMb:
				typeof fromRaw === "number" && Number.isFinite(fromRaw) ? Math.floor(fromRaw) : null,
		}
	}

	/** Highest unconsumed succeeded upgrade for this user (or free base). */
	async resolveCurrentLimitMb(userId: string): Promise<DocumentUploadLimitMb> {
		const rows = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)
			.orderBy(desc(paymentIntents.paidAt), desc(paymentIntents.createdAt))

		let maxMb: DocumentUploadLimitMb = DOCUMENT_UPLOAD_LIMIT_BASE_MB
		for (const row of rows) {
			const target = readTargetLimitMb(
				typeof row.metadata === "object" && row.metadata
					? (row.metadata as Record<string, unknown>)
					: null
			)
			if (target == null) continue
			const normalized = normalizeDocumentUploadLimitMb(target)
			if (normalized > maxMb) maxMb = normalized
		}
		return maxMb
	}

	/**
	 * Apply paid upgrade(s) to a new review request: set limit from the given intent
	 * (or highest unconsumed), mark all matching unconsumed intents consumed.
	 */
	async consumeUpgradeForRequest(input: {
		userId: string
		paymentIntentId?: string | null
	}): Promise<DocumentUploadLimitMb> {
		const current = await this.resolveCurrentLimitMb(input.userId)
		if (current === DOCUMENT_UPLOAD_LIMIT_BASE_MB && !input.paymentIntentId?.trim()) {
			return DOCUMENT_UPLOAD_LIMIT_BASE_MB
		}

		let targetMb = current
		if (input.paymentIntentId?.trim()) {
			const [intent] = await db
				.select()
				.from(paymentIntents)
				.where(
					and(
						eq(paymentIntents.id, input.paymentIntentId.trim()),
						eq(paymentIntents.userId, input.userId),
						eq(paymentIntents.purpose, PURPOSE)
					)
				)
				.limit(1)
			if (!intent) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment was not found",
				})
			}
			if (intent.status !== "succeeded") {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment is not completed yet",
				})
			}
			if (intent.consumedAt) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment was already used on another request",
				})
			}
			const metaTarget = readTargetLimitMb(
				typeof intent.metadata === "object" && intent.metadata
					? (intent.metadata as Record<string, unknown>)
					: null
			)
			if (metaTarget == null) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Upload limit payment is missing tier metadata",
				})
			}
			targetMb = normalizeDocumentUploadLimitMb(metaTarget)
		}

		const now = new Date()
		await db
			.update(paymentIntents)
			.set({ consumedAt: now, updatedAt: now })
			.where(
				and(
					eq(paymentIntents.userId, input.userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)

		return targetMb
	}

	private shapeStatus(
		currentLimitMb: DocumentUploadLimitMb,
		intent: typeof paymentIntents.$inferSelect | null
	): UploadLimitPaymentStatus {
		const meta = intent ? this.paymentMetadata(intent) : null
		const targetLimitMb =
			meta?.targetLimitMb != null
				? (normalizeDocumentUploadLimitMb(meta.targetLimitMb) as DocumentUploadLimitTargetMb)
				: null
		const amountPhp = intent?.amount ?? 0
		const paid = intent?.status === "succeeded" && !intent.consumedAt
		return {
			currentLimitMb,
			targetLimitMb:
				paid || intent?.status === "processing" || intent?.status === "pending"
					? targetLimitMb
					: null,
			amountPhp,
			paid,
			paymentIntentId: intent?.id ?? null,
			status: intent?.status ?? null,
			qrCode: meta?.qrCode ?? null,
			checkoutUrl: meta?.checkoutUrl ?? null,
			paymentProvider: intent?.provider === "wallet" ? ("wallet" as const) : ("tlpe" as const),
			tlpeTestMode: tlpeDevTestSimulateEnabled(),
			selectedPaymentBrand: meta?.paymentBrandLabel ?? null,
			upgradeOptions: uploadLimitUpgradeOptions(currentLimitMb),
			...settlementFieldsForApi(intent),
		}
	}

	private async findActiveIntent(userId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					inArray(paymentIntents.status, ["pending", "processing"])
				)
			)
			.orderBy(desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private async findLatestUnconsumedSucceeded(userId: string) {
		const [row] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, PURPOSE),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)
			.orderBy(desc(paymentIntents.paidAt), desc(paymentIntents.createdAt))
			.limit(1)
		return row ?? null
	}

	private emitPaid(userId: string, paymentIntentId: string) {
		this.events.emitToUser(userId, "document-review:upload-limit-payment-updated", {
			paymentIntentId,
			status: "succeeded" as const,
		})
	}

	async getPaymentStatus(
		ctx: QlegalSessionContext | null,
		input?: {
			paymentOptionCode?: string
			tlpeTransactionId?: string
			syncFromRemote?: boolean
		}
	): Promise<UploadLimitPaymentStatus> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		let active = await this.findActiveIntent(ctx.userId)
		if (active && (input?.syncFromRemote || input?.tlpeTransactionId)) {
			const synced = await trySyncPaymentIntentFromTlpe(active, {
				force: Boolean(input.syncFromRemote),
				transactionIdHint: input.tlpeTransactionId,
			})
			if (synced) {
				active = synced
				if (synced.status === "succeeded") {
					this.emitPaid(ctx.userId, synced.id)
				}
			}
		}

		const succeeded = await this.findLatestUnconsumedSucceeded(ctx.userId)
		const currentLimitMb = await this.resolveCurrentLimitMb(ctx.userId)
		const intent = succeeded ?? active
		const availableBalancePhp = await this.wallet.loadAvailableBalancePhp(
			ctx.userId,
			ctx.activeSubOrgId ?? ""
		)
		return {
			...this.shapeStatus(currentLimitMb, intent),
			availableBalancePhp,
		}
	}

	async payWithWallet(
		ctx: QlegalSessionContext | null,
		input: PayUploadLimitWithWalletInput
	): Promise<CreateUploadLimitPaymentResult> {
		if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await assertPaymentsModuleEnabled()

		const currentLimitMb = await this.resolveCurrentLimitMb(ctx.userId)
		const targetLimitMb = normalizeDocumentUploadLimitMb(input.targetLimitMb)
		if (targetLimitMb <= currentLimitMb) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Choose a higher upload limit than your current allowance",
			})
		}
		const amountPhp = resolveUploadLimitUpgradePricePhp(currentLimitMb, targetLimitMb)
		if (amountPhp == null || amountPhp <= 0) {
			throw new ORPCError("BAD_REQUEST", { message: "No upgrade price for this tier" })
		}

		const workspaceSubOrgId = await this.wallet.resolveClientWalletWorkspaceSubOrgId(
			ctx.userId,
			ctx.activeSubOrgId
		)
		const { paymentIntentId } = await this.wallet.debitForUploadLimitUpgrade({
			userId: ctx.userId,
			workspaceSubOrgId,
			amountPhp,
			targetLimitMb,
			fromLimitMb: currentLimitMb,
		})

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(eq(paymentIntents.id, paymentIntentId))
			.limit(1)

		this.emitPaid(ctx.userId, paymentIntentId)
		const nextLimit = await this.resolveCurrentLimitMb(ctx.userId)
		const availableBalancePhp = await this.wallet.loadAvailableBalancePhp(
			ctx.userId,
			workspaceSubOrgId
		)
		return {
			...this.shapeStatus(nextLimit, intent ?? null),
			paymentIntentId,
			status: "succeeded",
			availableBalancePhp,
			paid: true,
		}
	}
}
